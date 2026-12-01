// Hàm tiện ích dùng chung (thuần, không đọc/ghi gì bên ngoài).
// Giờ Việt Nam: UTC+7, không có giờ mùa hè.
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';

export const MIN_MS = 60e3;
export const VN_OFFSET_MS = 7 * 3600e3;

/** Lỗi có mã HTTP (route trả về đúng mã). */
export class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

/** SĐT Việt Nam về dạng 0xxxxxxxxx (bỏ +84 / 84, dấu cách, dấu chấm). */
export function normPhone(s) {
  let d = String(s ?? '').replace(/\D/g, '');
  if (d.startsWith('84') && d.length === 11) d = '0' + d.slice(2);
  return d;
}
/** 10 số, bắt đầu bằng 0 (như HCK `sdtHopLe`). */
export const phoneOk = (p) => /^0\d{9}$/.test(String(p || ''));
export const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || ''));

/** Cắt chuỗi, bỏ khoảng trắng hai đầu và ký tự điều khiển (giữ xuống dòng). */
export const cut = (x, n) => String(x ?? '').replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').trim().slice(0, n);

export function stripDiacritics(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

/** Mã ngẫu nhiên khó đoán. */
export const randomId = (prefix = '', bytes = 12) => prefix + randomBytes(bytes).toString('hex');

/** So sánh khoá bí mật không lộ thời gian. */
export function safeEqual(a, b) {
  const x = createHash('sha256').update(String(a ?? '')).digest();
  const y = createHash('sha256').update(String(b ?? '')).digest();
  return timingSafeEqual(x, y) && String(a ?? '').length > 0;
}

/** Giờ (0..23) theo giờ Việt Nam. */
export const vnHour = (ts) => new Date(Number(ts) + VN_OFFSET_MS).getUTCHours();
const p2 = (n) => String(n).padStart(2, '0');
/** 'dd/MM/yyyy HH:mm' theo giờ Việt Nam. */
export function vnDateTime(ts) {
  if (!ts) return '';
  const d = new Date(Number(ts) + VN_OFFSET_MS);
  return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`;
}

/** Trong giờ làm việc không (open ≤ giờ < close, giờ Việt Nam). HCK: 8:00 – 22:00. */
export function inWorkingHours(ts, hours = { open: 8, close: 22 }) {
  const h = vnHour(ts);
  return h >= hours.open && h < hours.close;
}

/** Che SĐT: 090••••567 */
export const maskPhone = (p) => { p = String(p || ''); return p.length >= 7 ? p.slice(0, 3) + '••••' + p.slice(-3) : p; };

/** Tìm SĐT khách gõ trong tin nhắn (như HCK: "khách để lại số trong chat"). */
export function phoneInText(text) {
  const m = String(text || '').match(/(?:\+?84|0)\d[\d .]{7,11}\d/);
  if (!m) return '';
  const p = normPhone(m[0]);
  return phoneOk(p) ? p : '';
}
