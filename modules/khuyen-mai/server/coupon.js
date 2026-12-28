// MÃ GIẢM GIÁ (thuần) – chuyển từ HCK js/app.js applyCoupon / maShipTuDong / couponsFor. Câu báo lỗi giữ như HCK.
import { inScope, money, normCode } from './util.js';

const findCoupon = (coupons, code) => {
  const c = normCode(code); if (!c) return null;
  if (Array.isArray(coupons)) return coupons.find((x) => x.code === c) || null;
  return (coupons || {})[c] || null;
};

/**
 * Áp 1 mã cho đơn.
 * @param {string} code mã khách nhập (không phân biệt hoa thường)
 * @param {number} base tiền hàng sau combo / mua nhiều, trước mã
 * @param {Array} lines dòng giỏ đã tính giá: { id, eligibleTotal (tiền không nằm trong combo), total }
 * @param {object} o { coupons, now, customer: { phone?, hasOrdered? }, usage: { total, byCustomer } }
 * @returns {{ok:true, code, discount, freeship, name, description} | {ok:false, msg}}
 */
export function applyCoupon(code, base, lines, o = {}) {
  const c = findCoupon(o.coupons, code);
  if (!c || c.off) return { ok: false, msg: 'Mã giảm giá không hợp lệ' };
  const now = o.now ?? Date.now();
  if (c.start != null && now < c.start) return { ok: false, msg: 'Mã chưa đến thời gian sử dụng' };
  if (c.end != null && now >= c.end) return { ok: false, msg: 'Mã đã hết hạn' };
  const cu = o.customer || {};
  if (c.firstOrderOnly && cu.hasOrdered === true) return { ok: false, msg: 'Mã chỉ dành cho khách mua lần đầu' };
  const u = o.usage || {};
  if (c.totalLimit > 0 && Number(u.total) >= c.totalLimit) return { ok: false, msg: 'Mã đã hết lượt sử dụng' };
  if (c.oncePerCustomer && Number(u.byCustomer) > 0) return { ok: false, msg: 'Mã chỉ dùng 1 lần cho mỗi khách – số điện thoại này đã dùng mã rồi' };
  let b = Math.max(0, Number(base) || 0);
  if (c.scope === 'product') {
    const ls = lines || [];
    const tong = ls.reduce((s, l) => s + l.total, 0);
    const tienSP = ls.reduce((s, l) => s + (inScope(c.products, c.productVariants, l) ? (l.eligibleTotal ?? l.total) : 0), 0);
    if (!tienSP) return { ok: false, msg: 'Mã chỉ áp dụng cho một số sản phẩm / phân loại – giỏ hàng chưa có sản phẩm nào trong số đó' };
    b = tong ? Math.round(b * tienSP / tong) : 0;   // HCK: phần tiền của sản phẩm áp dụng (theo tỉ lệ, sau giảm chung)
  }
  if (b < (c.min || 0)) return { ok: false, msg: `Mã áp dụng cho ${c.scope === 'product' ? 'sản phẩm áp dụng' : 'đơn'} từ ${money(c.min)}` };
  let discount = 0, freeship = false;
  if (c.type === 'percent') discount = Math.min(b * c.value / 100, c.max > 0 ? c.max : Infinity);
  else if (c.type === 'fixed') discount = Math.min(c.value, b);
  else if (c.type === 'ship') freeship = true;
  return { ok: true, code: c.code, discount: Math.round(discount), freeship, name: c.name || '', description: c.description || '' };
}

/**
 * Mã miễn phí ship công khai tự áp khi đơn đủ điều kiện (HCK maShipTuDong) – không chiếm chỗ "1 mã / đơn".
 * Chỉ lấy mã không giới hạn lượt (khỏi phải đếm lượt cho mã khách không tự nhập).
 */
export function autoFreeship(base, lines, o = {}) {
  const list = Array.isArray(o.coupons) ? o.coupons : Object.values(o.coupons || {});
  for (const c of list) {
    if (c.type !== 'ship' || c.scope === 'private' || c.off || c.totalLimit > 0 || c.oncePerCustomer || c.firstOrderOnly) continue;
    const r = applyCoupon(c.code, base, lines, { ...o, usage: {} });
    if (r.ok) return r;
  }
  return null;
}

/** Mã hiện công khai (trang chủ, trang sự kiện, trang sản phẩm). Mã riêng tư không bao giờ hiện. */
export function publicCoupons(coupons, now, productId = null) {
  const list = Array.isArray(coupons) ? coupons : Object.values(coupons || {});
  return list.filter((c) => !c.off && c.scope !== 'private' && (c.end == null || now < c.end) && (c.start == null || now >= c.start)
    && (productId == null || c.scope !== 'product' || (c.products || []).map(Number).includes(Number(productId))))
    .map((c) => ({ code: c.code, name: c.name, scope: c.scope, type: c.type, value: c.value, max: c.max, min: c.min, end: c.end, firstOrderOnly: c.firstOrderOnly,
      text: couponText(c), products: c.scope === 'product' ? c.products : [], productVariants: (c.scope === 'product' && c.productVariants) || {} }));
}

/** 'Giảm 10% (tối đa 30.000₫) · đơn từ 500.000₫' */
export function couponText(c) {
  const g = c.type === 'ship' ? 'Miễn phí giao hàng' : c.type === 'percent' ? `Giảm ${c.value}%${c.max ? ` (tối đa ${money(c.max)})` : ''}` : `Giảm ${money(c.value)}`;
  return g + (c.min ? ` · ${c.scope === 'product' ? 'sản phẩm áp dụng' : 'đơn'} từ ${money(c.min)}` : '') + (c.firstOrderOnly ? ' · đơn đầu tiên' : '');
}
