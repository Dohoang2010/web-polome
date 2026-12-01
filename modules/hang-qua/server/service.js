// NGHIỆP VỤ: tổng chi tiêu (đọc đơn Polome qua hook, có bộ nhớ tạm), hook customerInfo cho gói 09, khối "Hạng của bạn", khối giỏ hàng.
// Gói KHÔNG có kho dữ liệu riêng: đơn hàng là của Polome, bảng hạng là của gói 09, vị quà nằm trong đơn (summary của gói 09).
import { HttpError, normPhone, phoneOk } from './util.js';
import { DEFAULTS } from './config.js';
import { spendFromOrders, tierProgress, sortLevels, verification, tierCouponNote } from './tier.js';
import { giftView } from './gift-view.js';
import { renderTierBlock, renderCartBox } from './render.js';

/**
 * @param {object} o
 * @param {object} o.hooks
 *   listOrders({ phone }) → [{ code, phone, total, status, type?, createdAt }]  BẮT BUỘC. Đơn của SĐT đó (Polome lọc sẵn càng tốt).
 *       total = số tiền khách trả của đơn; status = trạng thái Polome đang dùng ("Đã huỷ", "Hoàn hàng", "cancelled"…).
 *   getTierSettings() → { enabled, verifiedOnly, levels:[{key,label,min,pct}] }  BẮT BUỘC. Đọc từ gói 09:
 *       async () => (await km.service.loadPromo()).settings.tiers   – bảng hạng chỉ nằm ở gói 09.
 *   quote?(body, user) → kết quả tinhGio của gói 09 (km.service.quote). Cần cho khối giỏ hàng.
 *   isPhoneVerified?(user, phone) → boolean   SĐT tài khoản đã xác thực OTP chưa (gói 06 / Polome). Chỉ dùng khi bật requireOtp.
 * @param {object} [o.config] { cacheSeconds, excludeStatuses, requireOtp, loginUrl, otpUrl } – xem config.js
 * @param {() => number} [o.now]
 */
export function createHangQuaService({ hooks = {}, config = {}, now = Date.now } = {}) {
  if (typeof hooks.listOrders !== 'function') throw new Error('Cần hooks.listOrders');
  if (typeof hooks.getTierSettings !== 'function') throw new Error('Cần hooks.getTierSettings (đọc bảng hạng của gói 09)');
  const cfg = { ...DEFAULTS, loginUrl: '/dang-nhap?back=/tai-khoan', otpUrl: '', ...config };
  const cache = new Map();      // phone → { at, value }
  const inflight = new Map();   // phone → Promise (nhiều yêu cầu cùng lúc chỉ đọc đơn 1 lần)

  /** Tổng chi tiêu (đơn không huỷ/hoàn) của 1 SĐT, giữ trong bộ nhớ cfg.cacheSeconds giây. */
  async function spendOf(phone) {
    const ph = normPhone(phone);
    if (!phoneOk(ph)) return { spend: 0, count: 0, hasOrdered: false, lastAt: null };
    const hit = cache.get(ph);
    if (hit && now() - hit.at < cfg.cacheSeconds * 1000) return hit.value;
    if (inflight.has(ph)) return inflight.get(ph);
    const p = (async () => {
      try {
        const value = spendFromOrders(await hooks.listOrders({ phone: ph }), ph, { excludeStatuses: cfg.excludeStatuses });
        if (cfg.cacheSeconds > 0) {
          cache.delete(ph); cache.set(ph, { at: now(), value });
          while (cache.size > cfg.cacheMax) cache.delete(cache.keys().next().value);   // bỏ số cũ nhất
        }
        return value;
      } finally { inflight.delete(ph); }
    })();
    inflight.set(ph, p);
    return p;
  }

  /** Xoá bộ nhớ tạm của 1 SĐT (không truyền = xoá hết). Gọi khi đặt đơn, đổi trạng thái đơn, sửa đơn. */
  function invalidate(phone) { if (phone == null) cache.clear(); else cache.delete(normPhone(phone)); }

  async function verify(user, phone) {
    const ph = normPhone(phone || (user && user.phone) || '');
    const otp = cfg.requireOtp && user && hooks.isPhoneVerified ? !!(await hooks.isPhoneVerified(user, ph)) : undefined;
    return verification(user, ph, { requireOtp: cfg.requireOtp, otpVerified: otp });
  }

  /**
   * Hook customerInfo cho gói 09: createPromo({ hooks: { customerInfo: hq.customerInfo } }).
   * Không lộ hạng của SĐT người khác: chưa xác thực đúng số thì trả spend 0 (trừ khi chủ shop tắt "chỉ khách đã xác thực" ở gói 09).
   * @returns {{ spend, hasOrdered, verified }}
   */
  async function customerInfo(phone, user = null) {
    const ph = normPhone(phone);
    const [s, t, v] = await Promise.all([spendOf(ph), hooks.getTierSettings(), verify(user, ph)]);
    const show = v.verified || (t && t.verifiedOnly === false);
    return { spend: show ? s.spend : 0, hasOrdered: s.hasOrdered, verified: v.verified };
  }

  /** Dữ liệu khối "Hạng của bạn" (trang /tai-khoan). */
  async function myTier(user) {
    const t = (await hooks.getTierSettings()) || {};
    const ladder = tierProgress(0, t.levels).ladder.map((l) => ({ ...l, reached: false, current: false }));
    const base = { ok: true, show: true, enabled: !!t.enabled, loginUrl: cfg.loginUrl, otpUrl: cfg.otpUrl, ladder };
    if (!sortLevels(t.levels).length) return { ...base, show: false };
    if (!user) return { ...base, loggedIn: false };
    const v = await verify(user, user.phone);
    if (!v.verified || !phoneOk(v.phone)) return { ...base, loggedIn: true, verified: false, reason: v.reason || 'phone' };
    const s = await spendOf(v.phone);
    return { ...base, loggedIn: true, verified: true, count: s.count, progress: tierProgress(s.spend, t.levels) };
  }

  /**
   * Khối giỏ hàng / thanh toán: dòng hạng – mã + quà có chọn vị. Tính bằng gói 09 (cùng body với /api/quote).
   * @param {object} b { items, coupon, phone?, province?, giftChoice?, giftOptions? }
   */
  async function cartBox(b = {}, user = null) {
    if (typeof hooks.quote !== 'function') throw new HttpError(501, 'Chưa nối hooks.quote (gói 09)');
    const r = await hooks.quote(b, user);
    const t = (await hooks.getTierSettings()) || {};
    const v = await verify(user, b.phone);
    const progress = v.verified && r.tier && r.tier.eligible ? tierProgress((await spendOf(v.phone)).spend, t.levels) : null;
    const note = tierCouponNote(r, { verification: v, progress, ladder: tierProgress(0, t.levels).ladder });
    const gift = giftView(r.gift);
    return { ok: true, note, gift, html: renderCartBox({ note, gift }) };
  }

  return {
    spendOf, invalidate, customerInfo, myTier, cartBox,
    accountBlockHtml: async (user) => renderTierBlock(await myTier(user)),
    cartBoxHtml: async (b, user) => (await cartBox(b, user)).html,
    /** Polome gọi sau khi lưu đơn / đổi trạng thái đơn để hạng cập nhật ngay (không chờ hết bộ nhớ tạm). */
    orderChanged: (order) => invalidate(order && order.phone),
  };
}
