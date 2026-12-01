// Hàm tiện ích dùng chung (thuần, không đọc/ghi gì bên ngoài).
import { randomBytes } from 'node:crypto';

export const VN_OFFSET_MS = 7 * 3600e3;   // giờ Việt Nam UTC+7, không có giờ mùa hè

/** Lỗi có mã HTTP, để lớp router trả đúng mã. */
export class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

/** Escape cho nội dung chữ và giá trị thuộc tính HTML. */
export function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function stripDiacritics(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

/** Đường dẫn đẹp: chữ thường không dấu, nối bằng gạch ngang (như HCK `slug`). */
export function slugify(s, max = 80) {
  return stripDiacritics(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, '');
}
export const slugOk = (s) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(s || '')) && String(s).length <= 100;

export const cut = (x, n) => String(x ?? '').trim().slice(0, n);
export const oneLine = (x, n) => String(x ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, n);

export function clampInt(v, min, max, def) {
  if (v === '' || v == null) return def;
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def;
}

/** Mã ngẫu nhiên khó đoán. */
export const randomId = (prefix = '', len = 12) => prefix + randomBytes(len).toString('hex').slice(0, len);

/** Màu dạng #RRGGBB (hoặc #RGB). Sai → giá trị mặc định. */
export function colorOk(c, def = '') {
  const s = String(c || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toUpperCase();
  return def;
}

/** Bỏ thẻ HTML, gộp khoảng trắng (dùng cho mô tả SEO, tóm tắt). */
export function plainText(html) {
  return String(html ?? '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ').trim();
}

/** Cắt ở chỗ hết một từ, không vượt n ký tự (như HCK seo.js `cat`). */
export function cutWords(s, n) {
  s = plainText(s);
  if (s.length <= n) return s;
  let t = s.slice(0, n - 1);
  const k = t.lastIndexOf(' ');
  if (k > n * 0.6) t = t.slice(0, k);
  return t.replace(/[\s,;:–-]+$/, '') + '…';
}

const p2 = (n) => String(n).padStart(2, '0');
const vn = (ts) => new Date(Number(ts) + VN_OFFSET_MS);
/** 'dd/MM/yyyy' theo giờ Việt Nam. */
export const vnDate = (ts) => { if (!ts) return ''; const d = vn(ts); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
export const vnDateTime = (ts) => { if (!ts) return ''; const d = vn(ts); return `${vnDate(ts)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
/** 'YYYY-MM-DD' theo giờ Việt Nam (cho sitemap lastmod, JSON-LD). */
export const vnISODate = (ts) => { const d = vn(ts); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; };
/** 'YYYY-MM-DDTHH:mm' (ô datetime-local) theo giờ Việt Nam. */
export const vnLocalInput = (ts) => { if (!ts) return ''; const d = vn(ts); return `${vnISODate(ts)}T${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };

/** Đọc 'YYYY-MM-DD[THH:mm]' (giờ Việt Nam) hoặc số ms → mốc thời gian (ms). Rỗng → null. Sai → NaN. */
export function parseVnTime(s) {
  if (s === '' || s == null) return null;
  if (typeof s === 'number') return Number.isFinite(s) ? s : NaN;
  const m = String(s).trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/);
  if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) - VN_OFFSET_MS;
}

/**
 * Link do quản trị nhập (banner, menu). Chỉ nhận:
 *  - đường dẫn trong web: '/san-pham/abc', '/danh-muc/sua?sale=1', '#muc'
 *  - http(s) tuyệt đối (link ngoài)
 * Trả chuỗi đã chuẩn hoá hoặc '' nếu không hợp lệ (javascript:, data:, //host…).
 */
export function safeLink(u) {
  const s = String(u ?? '').replace(/[\u0000-\u001F\u007F\s]+/g, '').slice(0, 500);
  if (!s) return '';
  if (s.startsWith('//') || s.startsWith('/\\') || s.includes('\\')) return '';
  if (s.startsWith('/') || s.startsWith('#') || s.startsWith('?')) return s;
  if (/^https?:\/\/[^/?#]+/i.test(s)) return s;
  return '';
}
