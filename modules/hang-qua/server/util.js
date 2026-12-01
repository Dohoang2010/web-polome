// Hàm tiện ích dùng chung (thuần, không đọc/ghi gì bên ngoài). Cùng cách viết với gói 09 để SĐT / tiền khớp nhau.

export class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

/** Số nguyên đồng (làm tròn). Sai → 0. */
export const int = (x) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? n : 0; };
/** Chuỗi gọn, cắt độ dài. */
export const cut = (x, n) => String(x ?? '').trim().slice(0, n);
/** 1234567 → '1.234.567₫' (giống Polome /js/app.js). */
export const money = (n) => (Math.round(Number(n)) || 0).toLocaleString('vi-VN') + '₫';
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** SĐT Việt Nam về dạng 0xxxxxxxxx (giống gói 09 normPhone). */
export function normPhone(s) {
  let d = String(s ?? '').replace(/\D/g, '');
  if (d.startsWith('84') && d.length === 11) d = '0' + d.slice(2);
  return d;
}
export const phoneOk = (p) => /^0\d{9}$/.test(String(p || ''));

/** Bỏ dấu tiếng Việt, viết thường (so trạng thái đơn "Đã huỷ" / "da huy" / "cancelled"). */
export function plain(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
}
