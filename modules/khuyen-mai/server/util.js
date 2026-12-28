// Hàm tiện ích dùng chung (thuần, không đọc/ghi gì bên ngoài).
// Giờ Việt Nam: UTC+7, không có giờ mùa hè, nên cộng cố định 7 giờ là đủ.
import { randomBytes } from 'node:crypto';

export const VN_OFFSET_MS = 7 * 3600e3;
export const DAY_MS = 864e5;

export class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

/** Số nguyên đồng (làm tròn). Sai → 0. */
export const int = (x) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? n : 0; };
/** Chuỗi gọn, cắt độ dài. */
export const cut = (x, n) => String(x ?? '').trim().slice(0, n);
/** Ép số trong khoảng; rỗng / sai → mặc định. */
export function clampNum(v, min, max, def) {
  if (v === '' || v == null) return def;
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, n));
}

/** 1234567 → '1.234.567₫' (giống Polome /js/app.js). */
export const money = (n) => (Math.round(Number(n)) || 0).toLocaleString('vi-VN') + '₫';
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Mã giảm giá: chữ in hoa + số, tối đa 20 ký tự (khách gõ thường vẫn nhận). */
export const normCode = (s) => String(s ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
/** Đường dẫn trang sự kiện: chữ thường không dấu, số, gạch ngang. */
export function slugify(s) {
  return stripDiacritics(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}
export const slugOk = (s) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(s || '')) && String(s).length <= 80;
export function stripDiacritics(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}
/** SĐT Việt Nam về dạng 0xxxxxxxxx. */
export function normPhone(s) {
  let d = String(s ?? '').replace(/\D/g, '');
  if (d.startsWith('84') && d.length === 11) d = '0' + d.slice(2);
  return d;
}
export const phoneOk = (p) => /^0\d{9}$/.test(String(p || ''));
export const newId = (prefix) => `${prefix}-${Date.now().toString(36)}${randomBytes(3).toString('hex')}`;

/**
 * Đọc mốc thời gian admin nhập. Nhận:
 *  - 'YYYY-MM-DDTHH:mm' (ô datetime-local, KHÔNG có múi giờ) → hiểu là giờ Việt Nam;
 *  - chuỗi ISO có múi giờ ('...+07:00', '...Z');
 *  - số mili giây.
 * Rỗng / sai → null.
 */
export function parseTime(v) {
  if (v === '' || v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - VN_OFFSET_MS;
  const t = Date.parse(s);
  return Number.isFinite(t) ? t : null;
}

const p2 = (n) => String(n).padStart(2, '0');
const vn = (ts) => new Date(Number(ts) + VN_OFFSET_MS);
/** ISO giờ Việt Nam có múi giờ, dùng cho data-end: '2026-12-15T23:59:59+07:00'. */
export function isoVN(ts) {
  if (ts == null || !Number.isFinite(Number(ts))) return '';
  const d = vn(ts);
  return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}T${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}+07:00`;
}
/** 'YYYY-MM-DDTHH:mm' giờ Việt Nam (giá trị cho ô datetime-local). */
export function localInputVN(ts) { return ts == null ? '' : isoVN(ts).slice(0, 16); }
/** 'HH:mm dd/MM/yyyy' */
export function vnDateTime(ts) {
  if (ts == null) return '';
  const d = vn(ts);
  return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())} ${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}
/** Phút trong ngày theo giờ Việt Nam (0..1439). */
export const vnMinuteOfDay = (ts) => Math.floor((Number(ts) + VN_OFFSET_MS) / 60000) % 1440;
/** 'HH:mm' → số phút; sai → null. */
export function hhmm(t) {
  const m = String(t || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!m || +m[1] > 24 || +m[2] > 59) return null;
  return Math.min(1440, +m[1] * 60 + +m[2]);
}

/** Tên phân loại để so khớp (bỏ khoảng trắng thừa, không phân biệt hoa thường). */
export const plKey = (s) => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
/** Phân loại được chọn riêng { idSP: [tên phân loại] }. SP không có trong bảng = mọi phân loại. Lưu theo TÊN: đổi thứ tự / xoá phân loại khác không làm ưu đãi nhảy nhầm. */
export function variantMap(m, ids) {
  const out = {};
  for (const [k, v] of Object.entries(m && typeof m === 'object' && !Array.isArray(m) ? m : {})) {
    const ls = [...new Set((Array.isArray(v) ? v : []).map((x) => cut(x, 200)).filter(Boolean))].slice(0, 200);
    if (ids.includes(Number(k)) && ls.length) out[Number(k)] = ls;
  }
  return out;
}
/** Dòng giỏ { id, variant } có thuộc danh sách sản phẩm (và phân loại đã chọn riêng) không. */
export function inScope(ids, map, line) {
  if (!(ids || []).map(Number).includes(Number(line.id))) return false;
  const ls = (map || {})[line.id];
  return !ls || ls.some((x) => plKey(x) === plKey(line.variant));
}
