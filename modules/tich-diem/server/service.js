// LÕI NGHIỆP VỤ: ghép các phần (điểm danh, giới thiệu, thanh toán, quản trị) trên cùng một "ngữ cảnh" (kho, hook, đồng hồ).
// Mọi thao tác ghi điểm / voucher / giữ chỗ chạy trong store.withLock → 2 yêu cầu cùng lúc không dùng trùng điểm.
import { checkinConfigOf, referralConfigOf } from './config.js';
import { checkLedgerWrite, walletSummary } from './points.js';
import { releaseTarget } from './voucher.js';
import { createRateLimiter, int, randomId } from './util.js';
import { checkinService } from './svc-checkin.js';
import { referralService } from './svc-referral.js';
import { checkoutService } from './svc-checkout.js';
import { adminService } from './svc-admin.js';

/**
 * @param {object} o
 * @param {object} o.store kho dữ liệu (createJsonStore khi thử; kho PostgreSQL cùng tên hàm khi chạy thật)
 * @param {object} [o.hooks] hook của Polome:
 *   findCustomer(phone) → {exists, name, email?, blocked?, orderCount} | null   (BẮT BUỘC cho giới thiệu)
 *   customerNames?(phones[]) → {phone: name}     (tên khách ở trang quản trị)
 *   listProducts?() → [{id, name, slug, category}] (chọn phạm vi voucher)
 *   sendEmail?({to, subject, text})   notifyShop?(text)
 * @param {string} [o.siteUrl] gốc web, vd 'https://polome.vn' (dùng tạo link giới thiệu)
 * @param {string} [o.shopName]
 * @param {string} [o.referralLandingPath] trang đích của link giới thiệu (mặc định '/')
 * @param {() => number} [o.now]
 */
export function createLoyaltyService({ store, hooks = {}, siteUrl = '', shopName = 'Polome', referralLandingPath = '/', now = () => Date.now() } = {}) {
  if (!store) throw new Error('Thiếu store');
  const ctx = {
    store, hooks, now, siteUrl, shopName, referralLandingPath, rate: createRateLimiter(now),
    async checkinCfg() { return checkinConfigOf(await store.getConfig('checkin')); },
    async referralCfg() { return referralConfigOf(await store.getConfig('referral')); },
    /** Hồ sơ khách từ Polome (null nếu không có hook / lỗi). */
    async customer(phone) {
      if (!hooks.findCustomer) return null;
      try { return (await hooks.findCustomer(phone)) || null; } catch (e) { console.error('[tich-diem] findCustomer', e && e.message); return null; }
    },
    async names(phones) {
      if (!hooks.customerNames || !phones.length) return {};
      try { return (await hooks.customerNames(phones)) || {}; } catch { return {}; }
    },
    async log(kind, who, text) { await store.addLog({ at: now(), kind, who: String(who || ''), text: String(text || '').slice(0, 1000) }); },
    async notify(text) { try { if (hooks.notifyShop) await hooks.notifyShop(text); } catch (e) { console.error('[tich-diem] notifyShop', e && e.message); } },
    async email(m) { try { if (hooks.sendEmail && m.to) await hooks.sendEmail(m); } catch (e) { console.error('[tich-diem] sendEmail', e && e.message); } },
    async wallet(phone) { const [e, h] = await Promise.all([store.listLedger({ phone }), store.listHolds({ phone })]); return walletSummary(e, h); },

    /** Ghi 1 giao dịch điểm (PHẢI gọi trong withLock). Khoá trùng → không ghi, trả dup:true. Không bao giờ để số dư âm. */
    async addPoints(phone, type, points, refType, refId, note, by, key) {
      points = int(points); if (!points) return { ok: true, noop: true };
      if (key) { const ex = await store.findLedgerByKey(key); if (ex) return { ok: true, dup: true, id: ex.id }; }
      const before = walletSummary(await store.listLedger({ phone })).balance;
      const chk = checkLedgerWrite(before, points); if (!chk.ok) return chk;
      const e = { id: randomId('GD', 12), at: now(), phone, type, points, before, after: before + points, refType: refType || '', refId: String(refId || ''), note: String(note || '').slice(0, 300), by: by || 'hệ thống', key: key || '' };
      if (!(await store.insertLedger(e))) return { ok: true, dup: true };
      return { ok: true, id: e.id, balance: e.after };
    },
    /** Đổi trạng thái voucher + ghi lịch sử voucher (trong withLock). */
    async setVoucher(code, status, { orderCode = '', holdId = '', event, by = 'hệ thống', note = '' } = {}) {
      const v = await store.getVoucher(code); if (!v) return false;
      await store.updateVoucher(code, { status, orderCode, holdId, updatedAt: now(), ...(note ? { note } : {}) });
      await store.insertVoucherLog({ at: now(), code, phone: v.phone, event, orderCode, by, note });
      return true;
    },
    /** Trả voucher của 1 đơn (như `vcTraLai_`). Trả trạng thái mới. */
    async releaseVoucher(code, orderCode, reason) {
      const v = await store.getVoucher(code); const tg = releaseTarget(v, orderCode, now());
      if (!tg) return v ? v.status : '';
      await ctx.setVoucher(code, tg.status, { event: tg.event, note: reason }); return tg.status;
    },
  };
  const parts = {};
  Object.assign(parts, checkinService(ctx), referralService(ctx), checkoutService(ctx));
  ctx.linkReferral = parts.linkReferral; ctx.expireVouchers = parts.expireVouchers; ctx.runScheduled = parts.runScheduled;
  Object.assign(parts, adminService(ctx, parts));
  return { ...parts, ctx, getCheckinConfig: ctx.checkinCfg, getReferralConfig: ctx.referralCfg, wallet: ctx.wallet };
}
