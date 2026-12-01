// Hàm tiện ích dùng chung (thuần, không đọc/ghi gì bên ngoài).
// Giờ Việt Nam: UTC+7, không có giờ mùa hè, nên cộng cố định 7 giờ là đủ.
import { randomBytes } from 'node:crypto';

export const DAY_MS = 864e5;
export const VN_OFFSET_MS = 7 * 3600e3;

/** SĐT về dạng 0xxxxxxxxx (bỏ +84 / 84, dấu cách, chấm, gạch) – như `chuanSdt` của shop cũ. */
export function normPhone(v) {
  let s = String(v ?? '').replace(/[\s.()\-']/g, '');
  if (s.startsWith('+84')) s = '0' + s.slice(3);
  else if (s.startsWith('84') && s.length === 11) s = '0' + s.slice(2);
  if (s.length === 9 && s[0] !== '0') s = '0' + s;
  return s;
}
/** SĐT di động Việt Nam hợp lệ (đầu 03/05/07/08/09, 10 số) – như `sdtHopLe` của shop cũ. */
export const phoneOk = (s) => /^0(3|5|7|8|9)\d{8}$/.test(normPhone(s));

/** Che SĐT: 0912345678 → 09****78 (như `anSdt`). */
export const maskPhone = (s) => { s = normPhone(s); return s.length >= 9 ? s.slice(0, 2) + '****' + s.slice(-2) : s; };
/** Che tên: "Nguyễn Văn An" → "N*** V*** An" (như `anTen`). */
export function maskName(name) {
  const t = String(name || '').trim(); if (!t) return '';
  return t.split(/\s+/).map((w, i, a) => (i === a.length - 1 ? w : w[0] + '***')).join(' ');
}

export const cut = (x, n) => String(x ?? '').trim().slice(0, n);
/** Số nguyên (làm tròn); sai → 0 (như `soNguyen`). */
export const int = (x) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? n : 0; };
/** Ép số trong [min, max]; rỗng / sai → def. */
export function clampNum(v, min, max, def) {
  if (v === '' || v == null) return def;
  const n = Number(v);
  if (!Number.isFinite(n)) return def;
  return Math.max(min, Math.min(max, n));
}
export const money = (n) => int(n).toLocaleString('vi-VN') + 'đ';
export const num = (n) => int(n).toLocaleString('vi-VN');

const vn = (ts) => new Date(Number(ts) + VN_OFFSET_MS);
const p2 = (n) => String(n).padStart(2, '0');
/** 'YYYY-MM-DD' theo giờ Việt Nam. */
export const vnDayStr = (ts) => { const d = vn(ts); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; };
/** 'YYYY-MM' theo giờ Việt Nam. */
export const vnMonth = (ts) => vnDayStr(ts).slice(0, 7);
/** Cộng n ngày lịch vào 'YYYY-MM-DD'. */
export function addDays(day, n) {
  const t = Date.parse(day + 'T12:00:00Z'); if (!Number.isFinite(t)) return '';
  return new Date(t + n * DAY_MS).toISOString().slice(0, 10);
}
export const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && addDays(String(s), 0) === String(s);
export const isMonth = (s) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(s || ''));
/** 'dd/MM/yyyy' */
export const vnDate = (ts) => { if (!ts) return ''; const d = vn(ts); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
/** 'dd/MM/yyyy HH:mm' */
export const vnDateTime = (ts) => { if (!ts) return ''; const d = vn(ts); return `${vnDate(ts)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
/** 'HH:mm' */
export const vnTime = (ts) => { if (!ts) return ''; const d = vn(ts); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
/** 'YYYY-MM-DD' → 'dd/MM/yyyy' */
export const dayVN = (day) => String(day || '').split('-').reverse().join('/');

/** Mã ngẫu nhiên khó đoán (chữ in hoa + số). */
export const randomId = (prefix = '', len = 10) => prefix + randomBytes(len).toString('hex').toUpperCase().slice(0, len);

// ----- CSV (mở được bằng Excel: có BOM UTF-8, chống chèn công thức) -----
export function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}
export const toCsv = (header, rows) => '﻿' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';

/** Lỗi có mã HTTP, để lớp router trả đúng mã. */
export class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

/** Kết quả lỗi nghiệp vụ có mã (giống `gtLoi` của shop cũ). */
export const fail = (code, msg, extra = {}) => ({ ok: false, code, msg, ...extra });

/** Bộ đếm giới hạn số lần (trong bộ nhớ, như `demGioiHan`). Nhiều tiến trình thì dev thay bằng Redis / bảng. */
export function createRateLimiter(now = () => Date.now()) {
  const m = new Map();
  return function hit(key, max, windowSec) {
    const t = now(); const e = m.get(key);
    if (!e || e.until <= t) { m.set(key, { n: 1, until: t + windowSec * 1000 }); if (m.size > 5000) for (const [k, v] of m) if (v.until <= t) m.delete(k); return true; }
    if (e.n >= max) return false;
    e.n++; return true;
  };
}
