// LUẬT VOUCHER (thuần, không I/O) – như `vcXet_`, `vcTraLai_`, `ttVc_`, `vcRa_` của shop cũ.
import { DAY_MS, int, money } from './util.js';
import { VC, VC_LABEL, VC_SOURCE } from './labels.js';

export const VOUCHER_CODE_RE = /^VC[A-Z0-9]{6,20}$/;
export const normVoucherCode = (s) => String(s ?? '').trim().toUpperCase().slice(0, 24);

/** Trạng thái hiển thị: AVAILABLE đã quá hạn → EXPIRED (kể cả khi chạy nền chưa kịp ghi). */
export function voucherStatus(v, now) {
  if (v.status === VC.AVAILABLE && Number(v.expiresAt) <= now) return VC.EXPIRED;
  return v.status;
}

/**
 * Tiền hàng áp dụng voucher.
 * - Phạm vi "tatca": toàn bộ `goodsBase` (tiền hàng sau các giảm trước đó).
 * - Phạm vi danh mục / sản phẩm: chia `goodsBase` theo tỉ lệ tiền của các dòng hàng thuộc phạm vi (như js/app.js của shop cũ).
 * lines: [{ productId, category, total }] do máy chủ Polome tính từ giỏ (không lấy số từ trình duyệt).
 */
export function eligibleBase(scope, goodsBase, lines) {
  const pv = scope || {};
  if (!pv.loai || pv.loai === 'tatca') return Math.max(0, int(goodsBase));
  const ds = new Set((pv.ds || []).map(String)); const ls = Array.isArray(lines) ? lines : [];
  const key = (l) => String(pv.loai === 'danhmuc' ? l.category : l.productId);
  const tong = ls.reduce((t, l) => t + Math.max(0, int(l.total)), 0);
  const ap = ls.reduce((t, l) => t + (ds.has(key(l)) ? Math.max(0, int(l.total)) : 0), 0);
  return tong ? Math.round(Math.max(0, int(goodsBase)) * ap / tong) : 0;
}

/**
 * Voucher có dùng được cho đơn này không (như `vcXet_`).
 * @returns {{ok:true, discount:number, base:number} | {ok:false, code:string, msg:string}}
 */
export function checkVoucher(v, { phone, orderCode = '', goodsBase, lines, now }) {
  if (!v) return { ok: false, code: 'VOUCHER_NOT_FOUND', msg: 'Không tìm thấy voucher' };
  if (v.phone !== phone) return { ok: false, code: 'VOUCHER_NOT_FOUND', msg: 'Voucher không thuộc tài khoản này' };
  let st = voucherStatus(v, now);
  if (st === VC.RESERVED && orderCode && v.orderCode === orderCode) st = VC.AVAILABLE;   // đang giữ cho chính đơn này (khách bấm lại)
  if (st === VC.EXPIRED) return { ok: false, code: 'VOUCHER_EXPIRED', msg: 'Voucher đã hết hạn' };
  if (st === VC.USED) return { ok: false, code: 'VOUCHER_USED', msg: 'Voucher đã được sử dụng' };
  if (st === VC.REVOKED) return { ok: false, code: 'VOUCHER_REVOKED', msg: 'Voucher đã bị thu hồi' };
  if (st === VC.RESERVED) return { ok: false, code: 'VOUCHER_RESERVED', msg: 'Voucher đang được giữ cho đơn ' + v.orderCode };
  if (Number(v.startsAt) > now) return { ok: false, code: 'VOUCHER_NOT_STARTED', msg: 'Voucher chưa đến thời gian sử dụng' };
  const scoped = v.scope && v.scope.loai && v.scope.loai !== 'tatca';
  const base = eligibleBase(v.scope, goodsBase, lines);
  if (scoped && !base) return { ok: false, code: 'VOUCHER_SCOPE', msg: 'Giỏ hàng chưa có sản phẩm áp dụng voucher' };
  if (base < int(v.minOrder)) return { ok: false, code: 'VOUCHER_MIN', msg: `Voucher áp dụng cho ${scoped ? 'sản phẩm áp dụng' : 'đơn'} từ ${money(v.minOrder)}` };
  return { ok: true, discount: Math.min(int(v.value), base), base };
}

/**
 * Trả voucher của một đơn bị huỷ / quá hạn giữ chỗ (như `vcTraLai_`):
 * còn hạn → AVAILABLE; hết hạn → EXPIRED; đã thu hồi / hết hạn / đang dùng cho đơn khác → giữ nguyên (trả null).
 * @returns {{status:string, event:'RELEASED'|'RESTORED'} | null}
 */
export function releaseTarget(v, orderCode, now) {
  if (!v) return null;
  if (v.status === VC.REVOKED || v.status === VC.EXPIRED) return null;
  if ((v.status === VC.RESERVED || v.status === VC.USED) && v.orderCode !== orderCode) return null;
  if (v.status === VC.AVAILABLE) return null;
  return { status: Number(v.expiresAt) > now ? VC.AVAILABLE : VC.EXPIRED, event: v.status === VC.USED ? 'RESTORED' : 'RELEASED' };
}

/** Bản ghi voucher mới (cấp từ điểm danh). */
export function newVoucher({ code, phone, source, period, cfg, value, now }) {
  return {
    code, phone, source, period, name: `Giảm ${money(value)} – ${VC_SOURCE[source] || source}`, kind: 'fixed', value: int(value),
    minOrder: Math.max(0, int(cfg.donToiThieu)), scope: cfg.phamVi || { loai: 'tatca', ds: [] },
    startsAt: now, expiresAt: now + Math.max(1, int(cfg.hanNgay) || 30) * DAY_MS,
    status: VC.AVAILABLE, orderCode: '', holdId: '', issuedAt: now, updatedAt: now, key: `${source}:${phone}:${period}`, note: '',
  };
}

/** Dạng gửi cho trình duyệt (ví voucher của khách). sapHet = còn dưới 3 ngày. */
export function voucherView(v, now) {
  const st = voucherStatus(v, now);
  return {
    code: v.code, source: v.source, sourceLabel: VC_SOURCE[v.source] || v.source, period: v.period, name: v.name, kind: v.kind,
    value: int(v.value), minOrder: int(v.minOrder), scope: v.scope, startsAt: v.startsAt, expiresAt: v.expiresAt,
    status: st, statusLabel: VC_LABEL[st] || st, orderCode: v.orderCode || '', issuedAt: v.issuedAt,
    expiringSoon: st === VC.AVAILABLE && Number(v.expiresAt) - now < 3 * DAY_MS,
  };
}
