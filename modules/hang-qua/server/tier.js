// HẠNG KHÁCH (thuần, không I/O) – chuyển từ HCK: tinhChiTieu (tools/apps-script.gs), tierOf / tierNext / thangHang (js/app.js, account.html),
// luật "chỉ giảm khi khách đã xác thực đúng SĐT" (README HCK) và luật "hạng không cộng dồn với mã, lấy mức lợi hơn" (checkout.html calc).
// Bảng hạng (mốc, %) KHÔNG khai báo ở đây: truyền vào từ gói 09 (settings.tiers.levels).
import { int, money, normPhone, plain } from './util.js';
import { DEFAULT_EXCLUDE } from './config.js';

/** Đơn có được tính vào tổng chi tiêu không. Bỏ đơn huỷ / hoàn / "gọi lại" (HCK: /huỷ|huy|hoàn|hoan/i và loại "gọi lại"). */
export function isCountedOrder(o, exclude = DEFAULT_EXCLUDE) {
  if (!o || o.cancelled === true || o.returned === true) return false;
  const st = plain(`${o.status ?? ''} ${o.type ?? ''}`);
  return !exclude.some((w) => w && st.includes(plain(w)));
}

/**
 * Tổng chi tiêu của 1 SĐT từ danh sách đơn của Polome.
 * @param {Array<{code?, phone?, total, status?, type?, createdAt?, cancelled?, returned?}>} orders
 * @returns {{ spend:number, count:number, hasOrdered:boolean, lastAt:number|null }}
 *   hasOrdered = đã có ít nhất 1 đơn được tính (dùng cho mã "chỉ đơn đầu" của gói 09).
 */
export function spendFromOrders(orders, phone, { excludeStatuses = DEFAULT_EXCLUDE } = {}) {
  const ph = normPhone(phone);
  let spend = 0, count = 0, lastAt = null;
  for (const o of Array.isArray(orders) ? orders : []) {
    if (o && o.phone != null && normPhone(o.phone) !== ph) continue;   // phòng khi hook trả cả đơn của số khác
    if (!isCountedOrder(o, excludeStatuses)) continue;
    spend += Math.max(0, int(o.total)); count++;
    const t = Number(new Date(o.createdAt ?? NaN)); if (Number.isFinite(t) && (lastAt == null || t > lastAt)) lastAt = t;
  }
  return { spend, count, hasOrdered: count > 0, lastAt };
}

/** Hạng hợp lệ, xếp theo mốc tăng dần (cùng luật gói 09 tierOf). */
export function sortLevels(levels) {
  return (Array.isArray(levels) ? levels : []).filter((l) => l && Number.isFinite(Number(l.min)))
    .map((l) => ({ key: String(l.key || ''), label: String(l.label || ''), min: Math.max(0, int(l.min)), pct: Number(l.pct) || 0 }))
    .sort((a, b) => a.min - b.min);
}

/**
 * Hạng hiện tại + tiến độ lên hạng sau (HCK account.html thangHang / theThanhVien).
 * @returns {{ spend, current, next|null, need, percent, ladder:[{key,label,min,pct,reached,current}] }}
 */
export function tierProgress(spend, levels) {
  const ls = sortLevels(levels);
  const s = Math.max(0, int(spend));
  let current = ls[0] || { key: 'new', label: 'Khách mới', min: 0, pct: 0 };
  for (const l of ls) if (s >= l.min) current = l;
  const next = ls.find((l) => l.min > s && l.min > current.min) || null;
  const need = next ? next.min - s : 0;
  const span = next ? next.min - current.min : 0;
  const percent = next ? Math.max(0, Math.min(100, Math.floor(((s - current.min) / (span || 1)) * 100))) : 100;
  return { spend: s, current, next, need, percent, ladder: ls.map((l) => ({ ...l, reached: s >= l.min, current: l.key === current.key && l.min === current.min })) };
}

/**
 * Luật xác thực (README HCK: ưu đãi hạng chỉ tính khi khách đã xác thực đúng SĐT đặt hàng).
 * Polome: khách đăng nhập (gói 06) và SĐT tài khoản = SĐT đặt hàng. requireOtp = thêm điều kiện SĐT tài khoản đã xác thực OTP.
 * @param {object|null} user tài khoản đang đăng nhập { phone, phoneVerified?, verifiedBy? }
 * @param {string} phone SĐT đặt hàng (trống = dùng SĐT tài khoản)
 * @param {{ requireOtp?:boolean, otpVerified?:boolean }} o otpVerified = kết quả hook isPhoneVerified của Polome / gói 06 (nếu có)
 * @returns {{ verified:boolean, reason:''|'login'|'phone'|'otp', phone:string }}
 */
export function verification(user, phone, { requireOtp = false, otpVerified } = {}) {
  const ph = normPhone(phone || (user && user.phone) || '');
  if (!user || !user.phone) return { verified: false, reason: 'login', phone: ph };
  if (normPhone(user.phone) !== ph) return { verified: false, reason: 'phone', phone: ph };
  const otp = otpVerified === true || user.phoneVerified === true || user.verifiedBy === 'otp';
  if (requireOtp && !otp) return { verified: false, reason: 'otp', phone: ph };
  return { verified: true, reason: '', phone: ph };
}

const range = (ladder) => { const paid = (ladder || []).filter((l) => l.pct > 0); return paid.length ? `${paid[0].label} → ${paid.at(-1).label}, giảm ${paid[0].pct}–${paid.at(-1).pct}%` : ''; };

/**
 * Dòng giải thích ở giỏ / thanh toán: hạng hay mã, vì sao (HCK: hạng và mã KHÔNG cộng dồn, lấy mức lợi hơn, bằng nhau giữ hạng).
 * @param {object} r kết quả tinhGio của gói 09 (km.service.quote): { lines, tier, coupon, couponDiscount, couponReplaced }
 * @param {object} o { verification: kết quả verification(), progress?: kết quả tierProgress() khi đã xác thực, ladder?: bậc hạng để giới thiệu }
 * @returns {{ kind:string, text:string } | null}
 */
export function tierCouponNote(r, { verification: v = null, progress = null, ladder = null } = {}) {
  if (!r || !r.tier || !r.tier.enabled || !(r.lines || []).length) return null;
  const t = r.tier;
  if (t.applied && r.couponDiscount > 0) return { kind: 'both', text: `Đơn được giảm ${t.pct}% theo hạng ${t.label} và cộng thêm mã ${r.coupon}.` };
  if (t.applied && r.couponReplaced) return { kind: 'tier-wins', text: `Đơn được giảm ${t.pct}% theo hạng ${t.label}. Mã bạn nhập giảm ít hơn nên không áp – ưu đãi hạng và mã giảm giá không cộng dồn, web giữ mức có lợi hơn cho bạn.` };
  if (t.applied) return { kind: 'tier', text: `Đơn được giảm ${t.pct}% theo hạng ${t.label}. Ưu đãi hạng không cộng dồn với mã giảm giá: nếu bạn nhập mã, web tự giữ mức có lợi hơn.` };
  if (t.eligible && t.pct > 0 && r.couponDiscount > 0) return { kind: 'coupon-wins', text: `Mã ${r.coupon} giảm ${money(r.couponDiscount)}, nhiều hơn ưu đãi hạng ${t.label} (−${t.pct}%), nên đơn dùng mã. Hai ưu đãi không cộng dồn.` };
  if (t.eligible) {
    const p = progress;
    return { kind: 'new', text: p && p.next ? `Bạn đang ở hạng ${t.label}. Mua thêm ${money(p.need)} để lên hạng ${p.next.label} – giảm ${p.next.pct}% mọi đơn.` : `Bạn đang ở hạng ${t.label}.` };
  }
  const why = v ? v.reason : 'login', ds = range(ladder || (progress && progress.ladder));
  if (why === 'phone') return { kind: 'phone', text: 'Ưu đãi hạng chỉ tính cho đúng số điện thoại của tài khoản đang đăng nhập. Số đặt hàng đang khác số tài khoản.' };
  if (why === 'otp') return { kind: 'otp', text: 'Xác thực số điện thoại bằng mã OTP để được tính ưu đãi hạng cho đơn này.' };
  return { kind: 'login', text: `Khách thân thiết được giảm theo hạng${ds ? ` (${ds})` : ''}. Đăng nhập bằng số điện thoại đặt hàng để được tính ưu đãi hạng.` };
}
