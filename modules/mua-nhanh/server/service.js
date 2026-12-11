// NGHIỆP VỤ phía máy chủ: đặt đơn chống trùng (qua hook createOrder của Polome), thông tin chuyển khoản theo đơn,
// đơn gần nhất để "Mua lại", thông tin sản phẩm cho bảng Mua nhanh. Không có kho đơn riêng.
import { createHash } from 'node:crypto';
import { publicConfig } from './config.js';
import { transferInfo } from '../public/lib/vietqr.js';
import { validateCustomer, cleanItems, clientIdOk, normPhone } from '../public/lib/quick-buy.js';
import { lastOrderFromHistory } from '../public/lib/reorder.js';

export class HttpError extends Error { constructor(status, msg, extra) { super(msg); this.status = status; this.extra = extra || {}; } }

const CLOSED = ['cancelled', 'returned', 'huy', 'hoan', 'da-huy'];

/** Giới hạn số lần gọi theo IP (bộ nhớ trong tiến trình; nhiều tiến trình thì mỗi tiến trình đếm riêng – vẫn chặn được dò hàng loạt). */
export function createRateLimiter(now = Date.now) {
  const hits = new Map();
  return (key, [max, windowMs]) => {
    const t = now(); const arr = (hits.get(key) || []).filter((x) => t - x < windowMs);
    if (arr.length >= max) { hits.set(key, arr); return false; }
    arr.push(t); hits.set(key, arr);
    if (hits.size > 5000) for (const [k, v] of hits) if (!v.length || t - v[v.length - 1] > windowMs) hits.delete(k);
    return true;
  };
}

/**
 * @param {object} o
 * @param {object} o.store createJsonStore(...) khi thử; kho CSDL cùng tên hàm khi chạy thật
 * @param {object} o.config kết quả loadConfig(...).config
 * @param {object} o.hooks
 *   createOrder(req, body) → {ok:true, code, total, url?} | {ok:false, error, retry?}   BẮT BUỘC
 *   getOrder(code) → {code, phone, name, total, payment, paid?, status?} | null          BẮT BUỘC (tra cứu QR)
 *   getProduct(id) → {id, name, slug, image, price, oldPrice?, stock?, hidden?, variants?[]} | null   BẮT BUỘC (Mua nhanh)
 *   listOrdersByUser?(user, {limit}) → [{code, createdAt, status, total, items:[{id,v,q}]}]   (Mua lại theo tài khoản)
 *   findOrderByClientId?(clientOrderId) → {code, total, url?} | null                       (chống trùng chắc chắn hơn)
 *   notifyShop?(text)                                                                       (báo shop có đơn chuyển khoản)
 * @param {() => number} [o.now]
 */
export function createPayService({ store, config, hooks = {}, now = Date.now }) {
  if (!store) throw new Error('Thiếu store');
  if (!config) throw new Error('Thiếu config (dùng loadConfig)');
  const allow = createRateLimiter(now);
  const need = (name) => { if (typeof hooks[name] !== 'function') throw new HttpError(501, `Chưa nối hook ${name}`); return hooks[name]; };
  const fingerprint = (b) => createHash('sha256').update(JSON.stringify([b.phone, b.items, b.payment, b.coupon])).digest('hex').slice(0, 32);
  const log = (...a) => console.log('[mua-nhanh]', ...a);

  function productOut(p) {
    if (!p || p.hidden) return null;
    const variants = Array.isArray(p.variants) && p.variants.length ? p.variants.map((v) => ({ label: String(v.label || ''), price: Number(v.price) || 0, oldPrice: Number(v.oldPrice) || 0, stock: v.stock == null ? null : Number(v.stock), image: String(v.image || '') })) : [];
    return { id: Number(p.id), name: String(p.name || ''), slug: String(p.slug || ''), image: String(p.image || ''), price: Number(p.price) || (variants[0] ? variants[0].price : 0),
      oldPrice: Number(p.oldPrice) || 0, stock: p.stock == null ? null : Number(p.stock), variants, preorder: !!p.preorder };
  }

  const svc = {
    config,
    /** Cấu hình cho trình duyệt + thông tin khách đang đăng nhập (để điền sẵn). */
    async getPublicConfig(user) {
      return { ok: true, ...publicConfig(config), user: user ? { name: user.name || '', phone: normPhone(user.phone), address: user.address || '', province: user.province || '' } : null };
    },

    async getProduct(id) {
      const n = Number(id); if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, 'Mã sản phẩm không đúng');
      const p = productOut(await need('getProduct')(n));
      if (!p) throw new HttpError(404, 'Sản phẩm không còn bán');
      return { ok: true, product: p };
    },

    /**
     * Đặt đơn (Mua nhanh, trang thanh toán, hoặc gửi lại từ hàng đợi). Cùng clientOrderId → trả lại đúng đơn đã tạo.
     * @param {object} body dạng POST /api/orders của Polome + clientOrderId
     * @param {{req?:any, ip?:string}} ctx
     */
    async placeOrder(body, { req, ip = '' } = {}) {
      const b = body || {};
      const cid = String(b.clientOrderId || '');
      if (!clientIdOk(cid)) throw new HttpError(400, 'Thiếu mã đơn tạm (clientOrderId)');
      if (!allow('o:' + ip, config.rate.order)) throw new HttpError(429, 'Bạn đặt nhiều đơn quá, thử lại sau ít phút nhé');
      const v = validateCustomer(b, config.provinces);
      if (!v.ok) throw new HttpError(400, Object.values(v.errors)[0], { errors: v.errors });
      const items = cleanItems(b.items);
      if (!items.length) throw new HttpError(400, 'Giỏ hàng trống');
      const payment = b.payment === 'bank' ? 'bank' : 'cod';
      if (payment === 'bank' && !config.features.bank) throw new HttpError(400, 'Shop chưa nhận chuyển khoản, bạn chọn thanh toán khi nhận hàng nhé');
      // Polome: giữ thêm phường/xã, cách giao, vị quà (gói 16), ưu đãi (gói 07)
      const extra = {}; for (const k of ['ward', 'shipMethod', 'giftOptions', 'giftChoice', 'giftOption', 'loyalty']) if (b[k] !== undefined) extra[k] = b[k];
      const clean = { ...extra, ...v.value, note: String(b.note || '').slice(0, 500), payment, items, coupon: String(b.coupon || '').toUpperCase().slice(0, 30),
        clientOrderId: cid, source: ['quick', 'checkout', 'reorder'].includes(b.source) ? b.source : 'checkout' };
      const fp = fingerprint(clean);
      const t = now();

      const claim = await store.withLock(async () => {
        const rec = await store.getIdem(cid);
        if (!rec) { await store.insertIdem({ clientId: cid, fp, status: 'pending', result: null, createdAt: t, updatedAt: t }); return { go: true }; }
        if (rec.fp !== fp) return { conflict: true };
        if (rec.status === 'done') return { done: rec.result };
        if (t - rec.updatedAt < config.pendingTimeoutMs) return { busy: true };
        if (hooks.findOrderByClientId) {
          const o = await hooks.findOrderByClientId(cid);
          if (o && o.code) { const result = { code: String(o.code), total: Math.round(Number(o.total) || 0), url: o.url || lookupUrl(o.code, clean.phone), payment, name: clean.name };
            await store.updateIdem(cid, { status: 'done', result, updatedAt: t }); return { done: result }; }
        }
        await store.updateIdem(cid, { updatedAt: t }); return { go: true };
      });
      if (claim.conflict) throw new HttpError(422, 'Mã đơn tạm đã dùng cho một đơn khác');
      if (claim.busy) throw new HttpError(409, 'Đơn đang được xử lý, chờ chút rồi thử lại');
      if (claim.done) return { ok: true, duplicate: true, ...claim.done };

      let r;
      try { r = await need('createOrder')(req, clean); }
      catch (e) { await store.deleteIdem(cid); log('createOrder lỗi', e && e.message); throw new HttpError(503, 'Chưa gửi được đơn, thử lại sau ít phút'); }
      if (!r || !r.ok || !r.code) {
        await store.deleteIdem(cid);
        throw new HttpError(r && r.retry ? 503 : 400, (r && r.error) || 'Đặt hàng chưa thành công');
      }
      const result = { code: String(r.code), total: Math.round(Number(r.total) || 0), url: r.url || lookupUrl(r.code, clean.phone), payment, name: clean.name };
      await store.updateIdem(cid, { status: 'done', result, updatedAt: now() });
      if (payment === 'bank' && hooks.notifyShop) {
        try { await hooks.notifyShop(`Đơn ${result.code} chọn chuyển khoản ${result.total.toLocaleString('vi-VN')}đ – nội dung: ${transferInfo({ name: clean.name, code: result.code }, { format: config.transferFormat, max: config.noteMax })}`); }
        catch (e) { log('notifyShop lỗi', e && e.message); }
      }
      return { ok: true, duplicate: false, ...result };
    },

    /** Thông tin chuyển khoản của 1 đơn (trang tra cứu đơn). Cần đúng mã đơn + SĐT đặt hàng. Không trả tên/địa chỉ. */
    async payInfo({ code, phone, ip = '' }) {
      if (!allow('l:' + ip, config.rate.lookup)) throw new HttpError(429, 'Bạn tra cứu nhiều quá, thử lại sau ít phút nhé');
      const c = String(code || '').trim().toUpperCase();
      if (!/^[A-Z0-9-]{4,30}$/.test(c) || !normPhone(phone)) throw new HttpError(404, 'Không tìm thấy đơn');
      const o = await need('getOrder')(c);
      if (!o || normPhone(o.phone) !== normPhone(phone)) throw new HttpError(404, 'Không tìm thấy đơn');
      const total = Math.round(Number(o.total) || 0);
      const closed = CLOSED.includes(String(o.status || '').toLowerCase());
      const showQr = o.payment === 'bank' && !o.paid && !closed && total > 0 && !!config.features.bank && !!config.bank;
      return { ok: true, code: String(o.code), total, payment: o.payment === 'bank' ? 'bank' : 'cod', paid: !!o.paid, closed, showQr,
        note: showQr ? transferInfo({ name: o.name, code: o.code }, { format: config.transferFormat, max: config.noteMax }) : '' };
    },

    /** Đơn gần nhất của khách đang đăng nhập (để "Mua lại"). Không đăng nhập hoặc chưa nối hook → null. */
    async lastOrder(user) {
      if (!config.features.reorder || !user || typeof hooks.listOrdersByUser !== 'function') return { ok: true, order: null };
      const orders = (await hooks.listOrdersByUser(user, { limit: 10 })) || [];
      const ids = [...new Set(orders.flatMap((o) => cleanItems(o.items).map((x) => x.id)))].slice(0, 60);
      const prods = new Map();
      for (const id of ids) { try { prods.set(id, productOut(await need('getProduct')(id))); } catch { prods.set(id, null); } }
      return { ok: true, order: lastOrderFromHistory(orders, (id) => prods.get(id) || null) };
    },

    /** Chạy nền (mỗi ngày 1 lần là đủ): xoá bản ghi chống trùng cũ. */
    async runScheduled() { return { purged: await store.purgeIdem(now() - config.idemKeepDays * 86400e3) }; },
  };
  return svc;
}

/** Link tra cứu đơn mặc định của Polome (khi createOrder không trả url). */
export const lookupUrl = (code, phone) => `/tra-cuu-don?ma=${encodeURIComponent(code)}&sdt=${encodeURIComponent(phone)}`;
