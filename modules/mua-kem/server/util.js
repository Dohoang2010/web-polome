// Tiện ích nhỏ dùng chung – hàm thuần, không I/O.

/** Lỗi có mã HTTP, route trả về { ok:false, msg } với mã này. */
export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Tiền kiểu Polome: 339.000₫ */
export const money = (n) => Math.round(Number(n) || 0).toLocaleString('vi-VN').replace(/,/g, '.') + '₫';
export const cut = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
export const int = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? n : 0; };
export const clampNum = (v, min, max, d) => { const n = Number(v); return v === '' || v == null || !Number.isFinite(n) ? d : Math.min(max, Math.max(min, n)); };
export const bool = (v, d = false) => (v == null || v === '' ? d : v === true || v === 1 || v === '1' || v === 'true' || v === 'on');
/** Id sản phẩm Polome là số nguyên dương. */
export const pid = (v) => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : 0; };
export const uniq = (a) => [...new Set(a)];
