// Tiện ích nhỏ dùng chung – thuần, không I/O.

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const bad = (msg) => new HttpError(400, msg);

/** Thoát ký tự HTML. */
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Chuỗi gọn: bỏ ký tự điều khiển, cắt độ dài. */
export const str = (v, max = 200) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

export const isHex = (s) => /^#[0-9a-f]{6}$/i.test(String(s || ''));
export const hexOr = (s, fallback) => (isHex(s) ? String(s).toUpperCase() : fallback);

export const clampInt = (v, min, max, fallback) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
};

/** Bản sao sâu chỉ gồm dữ liệu JSON. */
export const clone = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));

/** So sánh sâu hai giá trị JSON. */
export const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Ngày giờ kiểu Việt Nam (UTC+7) để hiển thị: 01/12/2026 09:05 */
export function vnDateTime(ms) {
  const d = new Date(ms + 7 * 36e5);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

/** Đường dẫn nội bộ an toàn ('/san-pham', không phải '//x' hay 'javascript:') hoặc link https. Sai → ''. */
export function safeLink(s) {
  const v = String(s || '').trim();
  if (/^\/(?!\/)[A-Za-z0-9\-._~/?=&%#]*$/.test(v)) return v.slice(0, 300);
  if (/^https:\/\/[A-Za-z0-9.-]+(\/[A-Za-z0-9\-._~/?=&%#]*)?$/.test(v)) return v.slice(0, 300);
  return '';
}
