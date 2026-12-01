// LUẬT MÃ GIỚI THIỆU (thuần, không I/O) – như `gtXetMa`, `gtXetDong`, `gtXetNguoiMoi` của shop cũ.
// Mã giới thiệu = SĐT 10 số của người giới thiệu. Khác hẳn mã đối tác affiliate (gói 01: ?aff=MÃ, hoa hồng tiền).
import { maskName, maskPhone, normPhone, phoneOk } from './util.js';
import { REF } from './labels.js';

export const refFail = (code, msg) => ({ ok: false, valid: false, code, msg });

/**
 * Kiểm tra quan hệ giới thiệu đã có của người mới (chỉ dựa trên dữ liệu của gói, dùng được trong khoá).
 * link: bản ghi giới thiệu của người mới (hoặc null).
 */
export function checkLink(link, ref, orderCode = '') {
  if (!link) return null;
  if (link.referrer !== ref) return refFail('REFERRAL_ALREADY_USED', `Số điện thoại này đã được liên kết với mã giới thiệu khác (${maskPhone(link.referrer)}).`);
  if (link.status === REF.REWARDED || link.status === REF.REVOKED) return refFail('REFERRAL_ALREADY_USED', 'Ưu đãi giới thiệu chỉ dùng 1 lần cho đơn đầu tiên.');
  if (link.status === REF.PENDING && String(link.orderCode) !== String(orderCode || '')) return refFail('REFERRAL_ALREADY_USED', `Ưu đãi giới thiệu đã được dùng cho đơn ${link.orderCode} đang chờ giao.`);
  return null;
}

/**
 * Kiểm tra mã giới thiệu đầy đủ (không ghi gì).
 * @param {object} o
 * @param {object} o.cfg cấu hình giới thiệu
 * @param {string} o.ref mã (SĐT người giới thiệu)
 * @param {string} [o.phone] SĐT người nhập mã (trống khi chưa nhập)
 * @param {string} [o.orderCode]
 * @param {object|null} [o.link] quan hệ giới thiệu sẵn có của người nhập
 * @param {object|null} o.referrer kết quả hook findCustomer(ref): {exists, name, blocked, orderCount}
 * @param {object|null} [o.referee] kết quả hook findCustomer(phone)
 */
export function checkReferral({ cfg, ref, phone, orderCode = '', link = null, referrer, referee }) {
  if (!cfg.bat) return refFail('REFERRAL_DISABLED', 'Chương trình giới thiệu đang tạm dừng.');
  ref = normPhone(ref); phone = phone ? normPhone(phone) : '';
  if (!phoneOk(ref)) return refFail('INVALID_REFERRAL_CODE', 'Mã giới thiệu không hợp lệ. Mã là số điện thoại 10 số của người giới thiệu.');
  if (phone && phone === ref) return refFail('SELF_REFERRAL', 'Bạn không thể sử dụng mã giới thiệu của chính mình.');
  if (phone) {
    const e = checkLink(link, ref, orderCode); if (e) return e;
    const pendingThisOrder = link && link.status === REF.PENDING;   // chính đơn đang giữ chỗ: đơn có thể đã được lưu
    if (!pendingThisOrder) {
      if (referee && Number(referee.orderCount) > 0) return refFail('CUSTOMER_NOT_ELIGIBLE', 'Ưu đãi giới thiệu chỉ dành cho khách mới chưa từng mua hàng.');
      if (referee && referee.blocked) return refFail('CUSTOMER_NOT_ELIGIBLE', 'Tài khoản này đang bị khoá.');
    }
  }
  if (!referrer || !(referrer.exists || referrer.name || Number(referrer.orderCount) > 0)) return refFail('INVALID_REFERRAL_CODE', 'Mã giới thiệu không tồn tại: số này chưa là khách hàng của shop.');
  if (referrer.blocked) return refFail('REFERRER_BLOCKED', 'Mã giới thiệu này đang bị khoá.');
  return { ok: true, valid: true, code: 'OK', referrerMasked: maskName(referrer.name) || maskPhone(ref), discountPercent: Number(cfg.giam), minOrder: Number(cfg.donToiThieu) || 0, msg: 'Mã giới thiệu hợp lệ' };
}

/** Link giới thiệu: trang đích + ?ref=SĐT. */
export function referralLink(siteUrl, landingPath, phone) {
  const base = String(siteUrl || '').replace(/\/+$/, ''); const path = String(landingPath || '/');
  return `${base}${path.startsWith('/') ? path : '/' + path}${path.includes('?') ? '&' : '?'}ref=${normPhone(phone)}`;
}

/** Câu chia sẻ: thay {giam}, {ma}, {link}, {shop}. */
export function shareText(cfg, { phone, link, shopName }) {
  return String(cfg.noiDungChiaSe || 'Dùng mã giới thiệu của mình: {ma} {link}')
    .replace('{giam}', String(cfg.giam ?? 5)).replace('{ma}', normPhone(phone)).replace('{link}', link).replace('{shop}', shopName || 'Polome').trim();
}

/** Cấu hình công khai (như `apiGtCauHinh`). */
export function publicReferralConfig(c) {
  return { bat: !!c.bat, giam: Number(c.giam), thuong: Number(c.thuong), giaTriDiem: Number(c.giaTriDiem) || 1, diemToiDaPhanTram: Number(c.diemToiDaPhanTram),
    donToiThieu: Number(c.donToiThieu) || 0, canXacThuc: !!c.canXacThuc, nhoLinkNgay: Number(c.nhoLinkNgay) || 30, noiDungChiaSe: String(c.noiDungChiaSe || '') };
}
