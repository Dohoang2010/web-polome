// Hàm tiện ích dùng chung (thuần, không đọc/ghi gì bên ngoài).
// Giờ Việt Nam: UTC+7, không có giờ mùa hè, nên cộng cố định 7 giờ là đủ.
import { randomBytes } from 'node:crypto';

export const DAY_MS = 864e5;
export const VN_OFFSET_MS = 7 * 3600e3;

/** Mã đối tác: chữ in hoa + số, tối đa 16 ký tự (như HCK `chuanMaDT`). */
export function normCode(s) {
  return String(s ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
}

/** SĐT Việt Nam về dạng 0xxxxxxxxx (bỏ +84 / 84). */
export function normPhone(s) {
  let d = String(s ?? '').replace(/\D/g, '');
  if (d.startsWith('84') && d.length === 11) d = '0' + d.slice(2);
  return d;
}
export const phoneOk = (p) => /^0\d{9}$/.test(String(p || ''));
export const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e || ''));

export function stripDiacritics(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

/** Chuỗi ngắn gọn, cắt độ dài. */
export const cut = (x, n) => String(x ?? '').trim().slice(0, n);

/** Số nguyên đồng (làm tròn). */
export const int = (x) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? n : 0; };

/** Ép số trong khoảng [min, max]; rỗng / sai → giá trị mặc định. */
export function clampNum(v, min, max, def) {
  if (v === '' || v == null) return def;
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, n));
}

/** Tỉ lệ % hợp lệ (0..max), làm tròn 2 chữ số; sai → null. */
export function pct(v, max = 50) {
  if (v === '' || v == null) return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > max) return null;
  return Math.round(n * 100) / 100;
}

function vn(ts) { return new Date(Number(ts) + VN_OFFSET_MS); }
const p2 = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM' theo giờ Việt Nam. */
export const vnMonth = (ts) => { const d = vn(ts); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}`; };
/** Ngày trong tháng (1..31) theo giờ Việt Nam. */
export const vnDay = (ts) => vn(ts).getUTCDate();
/** 'dd/MM/yyyy' */
export const vnDate = (ts) => { if (!ts) return ''; const d = vn(ts); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
/** 'dd/MM/yyyy HH:mm' */
export const vnDateTime = (ts) => { if (!ts) return ''; const d = vn(ts); return `${vnDate(ts)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
/** 'yyMMdd' dùng trong mã kỳ. */
export const vnYYMMDD = (ts) => { const d = vn(ts); return `${String(d.getUTCFullYear()).slice(2)}${p2(d.getUTCMonth() + 1)}${p2(d.getUTCDate())}`; };
/** 'dd/MM' cho biểu đồ. */
export const vnDDMM = (ts) => { const d = vn(ts); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}`; };
/** 'YYYY-MM-DDTHH:mm' (ô datetime-local) theo giờ Việt Nam. */
export const vnLocalInput = (ts) => { if (!ts) return ''; const d = vn(ts); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}T${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };

/** Đọc 'YYYY-MM-DDTHH:mm' (giờ Việt Nam) → mốc thời gian (ms). Sai → NaN. */
export function parseVnLocal(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?$/);
  if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) - VN_OFFSET_MS;
}

/** Mã ngẫu nhiên khó đoán (chữ in hoa + số). */
export function randomId(prefix = '', len = 16) {
  return prefix + randomBytes(len).toString('hex').toUpperCase().slice(0, len);
}

// ----- Che thông tin nhạy cảm -----
export const maskTail = (s, keep = 4) => { s = String(s || ''); return s.length > keep ? '••••' + s.slice(-keep) : s; };
export const maskPhone = (p) => { p = String(p || ''); return p.length >= 7 ? p.slice(0, 3) + '••••' + p.slice(-3) : p; };
export const maskEmail = (e) => { e = String(e || ''); const i = e.indexOf('@'); return i > 1 ? e.slice(0, 2) + '•••' + e.slice(i) : e; };

// ----- CSV (mở được bằng Excel: có BOM UTF-8, chống chèn công thức) -----
export function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;   // chặn công thức Excel, giữ số âm
  return '"' + s.replace(/"/g, '""') + '"';
}
export function toCsv(header, rows) {
  return '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** Lỗi có mã HTTP, để lớp router trả đúng mã. */
export class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}
