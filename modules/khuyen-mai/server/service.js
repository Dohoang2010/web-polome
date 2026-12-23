// NGHIỆP VỤ CÓ ĐỌC/GHI KHO: quản trị khuyến mãi, báo giá giỏ, giữ lượt dùng mã khi đặt đơn, trang sự kiện.
import { HttpError, cut, int, isoVN, newId, normCode, normPhone, parseTime, phoneOk } from './util.js';
import { DEFAULT_SETTINGS, NORMALIZERS, normalizeSettings } from './config.js';
import { KINDS } from './store-json.js';
import { tinhGio, toPolomeQuote, comboActive } from './pricing.js';
import { displayPrice, homeFlash, regularPrice } from './flash.js';
import { publicCoupons } from './coupon.js';
import { renderEventPage, renderFlashBlock, flashCountdownAttr, eventSitemap, eventState } from './render.js';

export const PERMS = { VIEW: 'promo.view', EDIT: 'promo.edit' };
export const KIND_LABEL = { flash: 'Flash sale', combo: 'Combo', coupon: 'Mã giảm giá', gift: 'Quà tặng', event: 'Trang sự kiện' };

/**
 * @param {object} o
 * @param {object} o.store kho (createJsonStore khi thử; kho PostgreSQL khi chạy thật)
 * @param {object} o.hooks
 *   listProducts() → [{ id, name, slug, price, image, stock?, hidden?, compareAt?, variants?: [{label, price, oos?, compareAt?}] }]  BẮT BUỘC
 *   customerInfo?(phone) → { spend, hasOrdered }   tổng chi tiêu (đơn không huỷ/hoàn) + đã từng đặt đơn chưa. Thiếu → coi như khách mới.
 *   shippingFor?({ items, province, subtotal }) → { fee, freeshipMin }   phí ship Polome. Thiếu → dùng o.shipping.
 * @param {{fee:number, freeshipMin:number}} [o.shipping] phí ship dự phòng
 * @param {() => number} [o.now]
 * @param {string} [o.siteUrl] @param {string} [o.shopName]
 */
export function createPromoService({ store, hooks = {}, now = Date.now, shipping = { fee: 30000, freeshipMin: 500000 }, siteUrl = '', shopName = 'Polome' }) {
  if (!store) throw new Error('Thiếu store');
  if (typeof hooks.listProducts !== 'function') throw new Error('Cần hooks.listProducts');
  let cache = null;   // cấu hình khuyến mãi đọc 1 lần, ghi gì thì xoá
  const drop = () => { cache = null; };

  async function loadPromo() {
    if (cache) return cache;
    const [flashSales, combos, coupons, gifts, events, s] = await Promise.all([...KINDS.map((k) => store.listItems(k)), store.getSettings()]);
    const D = DEFAULT_SETTINGS();
    const settings = s ? { tiers: { ...D.tiers, ...s.tiers }, rules: { ...D.rules, ...s.rules }, multiBuy: { ...D.multiBuy, ...s.multiBuy }, display: { ...D.display, ...s.display } } : D;
    cache = { flashSales, combos, coupons, gifts, events, settings };
    return cache;
  }
  const products = async () => (await hooks.listProducts()) || [];
  const log = (action, detail, by) => store.addLog({ at: now(), action, detail: cut(detail, 300), by: cut(by || 'quản trị', 60) });

  async function customerCtx(phone, user) {
    const ph = normPhone(phone || (user && user.phone) || '');
    if (!phoneOk(ph)) return null;
    // Thêm cho gói 16: hook nhận thêm user (tham số thứ 2) và có thể trả verified:false để siết luật xác thực (vd bắt buộc OTP). Không trả verified → như cũ.
    const info = hooks.customerInfo ? (await hooks.customerInfo(ph, user || null)) || {} : {};
    return { phone: ph, verified: !!(user && normPhone(user.phone) === ph) && info.verified !== false, spend: int(info.spend), hasOrdered: info.hasOrdered === true ? true : info.hasOrdered === false ? false : undefined };
  }
  async function shipCtx(items, province, subtotalHint) {
    if (hooks.shippingFor) { const s = await hooks.shippingFor({ items, province, subtotal: subtotalHint }); if (s) return { fee: int(s.fee), freeshipMin: int(s.freeshipMin) }; }
    return shipping;
  }

  /**
   * Báo giá giỏ (thay phần tính tiền của POST /api/quote Polome).
   * @param {object} b { items:[{id,v,q}], coupon, phone?, province?, giftChoice?, giftOption?, giftOptions?: { [programmeId]: nhãn } }
   * @param {object|null} user tài khoản khách đang đăng nhập (getCurrentUser)
   */
  async function quote(b = {}, user = null) {
    const promo = await loadPromo();
    const code = normCode(b.coupon);
    const customer = await customerCtx(b.phone, user);
    const usage = code ? await store.countCouponUses(code, customer && customer.phone) : {};
    const items = Array.isArray(b.items) ? b.items.slice(0, 100) : [];
    return tinhGio(items, { now: now(), products: await products(), promo, coupon: code, customer, couponUsage: usage,
      shipping: await shipCtx(items, b.province), giftChoice: b.giftChoice === 'giam' ? 'giam' : 'qua', giftOption: cut(b.giftOption, 80), giftOptions: giftOptionMap(b.giftOptions) });
  }

  /**
   * Đặt đơn: tính lại giá trên máy chủ + giữ lượt dùng mã, trong 1 khoá (không vượt tổng lượt / 1 lần mỗi SĐT khi nhiều người đặt cùng lúc).
   * Gọi TRƯỚC khi lưu đơn. Mã khách gửi mà không dùng được → { ok:false, msg } để Polome báo khách (không tự bỏ mã rồi thu tiền khác).
   * Lưu đơn lỗi sau đó → gọi orderStatusChanged(code, 'cancelled') để trả lượt.
   */
  function placeOrder(orderCode, b = {}, user = null) {
    return store.withLock(async () => {
      const code = cut(orderCode, 40); if (!code) throw new HttpError(400, 'Thiếu mã đơn');
      const ph = normPhone(b.phone);
      if (!phoneOk(ph)) return { ok: false, msg: 'Số điện thoại chưa đúng (10 số, bắt đầu bằng 0)' };
      const r = await quote({ ...b, phone: ph }, user);
      if (!r.lines.length) return { ok: false, msg: 'Giỏ hàng đang trống' };
      if (normCode(b.coupon) && !r.coupon && !r.couponReplaced) return { ok: false, msg: r.couponMsg || 'Mã giảm giá không dùng được', quote: r };
      if (r.coupon) await store.insertCouponUse({ code: r.coupon, phone: ph, orderCode: code, at: now(), status: 'used', discount: r.couponDiscount });
      return { ok: true, quote: r, summary: orderSummary(r) };
    });
  }

  /** Đơn huỷ / hoàn / lưu lỗi → trả lượt dùng mã. Không ném lỗi ra ngoài. */
  async function orderStatusChanged(orderCode, status) {
    try {
      if (!['cancelled', 'returned'].includes(status)) return { ok: true, changed: 0 };
      return { ok: true, changed: await store.updateCouponUsesByOrder(cut(orderCode, 40), { status: 'released', releasedAt: now() }) };
    } catch (e) { console.error('[khuyen-mai] orderStatusChanged', e && e.message); return { ok: false }; }
  }

  // ----- Công khai -----
  async function publicFlash() {
    const promo = await loadPromo(), t = now(), h = homeFlash(promo.flashSales, t, promo.events); if (!h) return { ok: true, flash: null };
    const ps = await products(), byId = new Map(ps.map((p) => [Number(p.id), p]));
    const items = [...new Set(h.flash.items.map((i) => i.productId))].map((id) => byId.get(Number(id))).filter((p) => p && !p.hidden && !p.noPromo)
      .map((p) => ({ id: p.id, name: p.name, slug: p.slug, image: p.image, ...displayPrice(p, 0, promo, Math.max(t, h.start || t)) }));
    return { ok: true, flash: { state: h.state, id: h.flash.id, name: h.flash.name, start: isoVN(h.state === 'live' ? h.flash.start : h.start), end: isoVN(h.state === 'live' ? h.end : h.flash.end), dataEnd: h.state === 'live' ? isoVN(h.end) : '', items } };
  }
  async function prices(ids) {
    const promo = await loadPromo(), t = now(), ps = await products(), want = new Set(String(ids || '').split(',').map(Number).filter(Boolean).slice(0, 100));
    const out = {}; ps.filter((p) => want.has(Number(p.id)) && !p.hidden).forEach((p) => { out[p.id] = displayPrice(p, 0, promo, t); });
    return { ok: true, prices: out };
  }
  async function coupons(productId) { const promo = await loadPromo(); if (productId && (await products()).some((p) => Number(p.id) === Number(productId) && p.noPromo)) return { ok: true, list: [] }; return { ok: true, list: publicCoupons(promo.coupons, now(), productId ? Number(productId) : null) }; }
  async function combos() {
    const promo = await loadPromo(), t = now(), ps = await products(), byId = new Map(ps.map((p) => [Number(p.id), p]));
    const list = promo.combos.filter((c) => comboActive(c, t)).map((c) => {
      const items = c.items.map((it) => { const p = byId.get(Number(it.productId)); return p && !p.hidden ? { id: p.id, v: it.variant ?? 0, q: it.qty, name: p.name, slug: p.slug, image: p.image, price: regularPrice(p, it.variant ?? 0) } : null; });
      if (items.some((x) => !x || x.price == null)) return null;
      const retail = items.reduce((s, x) => s + x.price * x.q, 0);
      return { id: c.id, name: c.name, note: c.note, price: c.price, retail, saving: Math.max(0, retail - c.price), items };   // retail = tổng giá bán lẻ thật → được phép gạch
    }).filter((c) => c && c.saving > 0);
    return { ok: true, list };
  }
  async function eventPage(slug, { preview = false } = {}) {
    const promo = await loadPromo(); const ev = promo.events.find((e) => e.slug === String(slug || '').toLowerCase());
    if (!ev) return { status: 404 };
    return renderEventPage(ev, { products: await products(), promo, now: now(), siteUrl, shopName, preview });
  }
  async function flashBlockHtml() { return renderFlashBlock(await loadPromo(), await products(), now()); }
  async function countdownAttr() { return flashCountdownAttr(await loadPromo(), now()); }
  async function sitemap() { return eventSitemap((await loadPromo()).events, now(), siteUrl); }

  // ----- Quản trị -----
  async function adminAll() {
    const promo = await loadPromo(), t = now(), uses = await store.couponUseTotals();
    const ps = (await products()).map((p) => ({ id: p.id, name: p.name, short: p.short_desc || '', slug: p.slug, price: p.price, image: p.image || '', hidden: !!p.hidden, variants: (p.variants || []).map((v) => ({ label: v.label, price: v.price })) }));
    return { ok: true, now: t, nowIso: isoVN(t), products: ps, settings: promo.settings, flash: promo.flashSales, combo: promo.combos,
      coupon: promo.coupons.map((c) => ({ ...c, used: uses[c.code] || 0 })), gift: promo.gifts,
      event: promo.events.map((e) => ({ ...e, state: eventState(e, t) })) };
  }
  async function saveItem(kind, input, by = 'quản trị') {
    if (!KINDS.includes(kind)) throw new HttpError(404, 'Không có mục này');
    const { rec, errors } = NORMALIZERS[kind](input || {});
    if (errors.length) return { ok: false, msg: errors.join('. ') };
    return store.withLock(async () => {
      const isNew = kind === 'coupon' ? !(await store.getItem('coupon', rec.code)) : !rec.id;
      if (kind !== 'coupon' && !rec.id) rec.id = newId(kind);
      if (kind === 'event') {
        const dup = (await store.listItems('event')).find((e) => e.slug === rec.slug && e.id !== rec.id);
        if (dup) return { ok: false, msg: `Đường dẫn /su-kien/${rec.slug} đã có sự kiện "${dup.title}" dùng` };
      }
      rec.updatedAt = now();
      await store.upsertItem(kind, rec); drop();
      await log(isNew ? 'tạo' : 'sửa', `${KIND_LABEL[kind]} ${kind === 'coupon' ? rec.code : rec.name || rec.title}`, by);
      return { ok: true, item: rec };
    });
  }
  async function deleteItem(kind, id, by) {
    if (!KINDS.includes(kind)) throw new HttpError(404, 'Không có mục này');
    const r = await store.getItem(kind, cut(id, 40)); if (!r) return { ok: false, msg: 'Không thấy mục cần xoá' };
    await store.deleteItem(kind, cut(id, 40)); drop();
    await log('xoá', `${KIND_LABEL[kind]} ${kind === 'coupon' ? r.code : r.name || r.title}`, by);
    return { ok: true };
  }
  async function setOff(kind, id, off, by) {
    if (!KINDS.includes(kind)) throw new HttpError(404, 'Không có mục này');
    const r = await store.getItem(kind, cut(id, 40)); if (!r) return { ok: false, msg: 'Không thấy mục' };
    const field = kind === 'event' ? 'hidden' : 'off';
    r[field] = !!off; r.updatedAt = now(); await store.upsertItem(kind, r); drop();
    await log(off ? 'tắt' : 'bật', `${KIND_LABEL[kind]} ${kind === 'coupon' ? r.code : r.name || r.title}`, by);
    return { ok: true, item: r };
  }
  async function saveSettings(input, by) {
    const prev = (await loadPromo()).settings;
    const { rec, errors } = normalizeSettings(input || {}, prev);
    if (errors.length) return { ok: false, msg: errors.join('. ') };
    await store.saveSettings(rec); drop();
    await log('cài đặt', `Hạng khách ${rec.tiers.enabled ? 'BẬT' : 'tắt'}; quy tắc: ${JSON.stringify(rec.rules)}`, by);
    return { ok: true, settings: rec };
  }
  /** "Tính thử" ở trang quản trị: tính giỏ như một khách bất kỳ, tại một thời điểm bất kỳ, kể cả xem hạng khi đang tắt. */
  async function adminTry(b = {}) {
    const promo = await loadPromo();
    const at = parseTime(b.at) ?? now();
    const customer = b.spend != null || b.verified ? { phone: '', verified: !!b.verified, spend: int(b.spend), hasOrdered: !!b.hasOrdered } : null;
    return { ok: true, result: tinhGio(Array.isArray(b.items) ? b.items.slice(0, 50) : [], { now: at, products: await products(), promo, coupon: normCode(b.coupon), customer,
      couponUsage: {}, shipping, giftChoice: b.giftChoice === 'giam' ? 'giam' : 'qua', giftOption: cut(b.giftOption, 80), giftOptions: giftOptionMap(b.giftOptions) }) };
  }

  return { loadPromo, quote, quotePolome: async (b, u) => toPolomeQuote(await quote(b, u)), placeOrder, orderStatusChanged,
    publicFlash, prices, coupons, combos, eventPage, flashBlockHtml, countdownAttr, sitemap,
    adminAll, saveItem, deleteItem, setOff, saveSettings, adminTry, listLog: (n) => store.listLog(n) };
}

/** Vị quà khách gửi lên { programmeId: nhãn } → bản sạch (tối đa 10 chương trình, nhãn ≤ 80 ký tự). Thêm cho gói 16. */
export function giftOptionMap(m) {
  const out = {};
  if (!m || typeof m !== 'object' || Array.isArray(m)) return out;
  for (const [k, v] of Object.entries(m).slice(0, 10)) { const id = cut(k, 40), lab = cut(v, 80); if (id && lab && !['__proto__', 'constructor', 'prototype'].includes(id)) out[id] = lab; }
  return out;
}

/** Tóm tắt khuyến mãi để Polome lưu kèm đơn (cột ghi chú / bảng đơn). */
export function orderSummary(r) {
  return { subtotal: r.subtotal, discount: r.discount, shipping: r.shipping, total: r.total, coupon: r.coupon,
    lines: r.breakdown.filter((b) => b.amount < 0).map((b) => `${b.label}: ${b.amount}`),
    // text + lines thêm cho gói 16: "5 gói nước ép Lotte (Hồng – tăng cân)" → in vào tin báo đơn / cột "Quà tặng" ở quản trị đơn.
    gift: r.gift && r.gift.qty ? { description: r.gift.description, chosen: r.gift.chosen || '', choice: r.gift.choice, programmeIds: r.gift.programmeIds,
      text: r.gift.text || '', lines: r.gift.lines || [] } : null,
    combos: r.combos, flash: r.lines.filter((l) => l.flash).map((l) => ({ id: l.id, v: l.v, flash: l.flash.id, price: l.price })) };
}
