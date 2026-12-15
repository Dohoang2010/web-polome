// Hàm tiện ích dùng chung (thuần, không đọc/ghi gì bên ngoài).
// Giờ Việt Nam: UTC+7, không có giờ mùa hè, nên cộng cố định 7 giờ là đủ (như HCK dùng 'Asia/Ho_Chi_Minh').

export const DAY_MS = 864e5;
export const VN_OFFSET_MS = 7 * 3600e3;
const p2 = (n) => String(n).padStart(2, '0');
const vn = (ts) => new Date(Number(ts) + VN_OFFSET_MS);

export class HttpError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

/** SĐT Việt Nam về dạng 0xxxxxxxxx (bỏ +84 / 84, bỏ dấu cách, chấm) – như HCK `chuanSdt`. */
export function normPhone(s) {
  let d = String(s ?? '').replace(/\D/g, '');
  if (d.startsWith('84') && d.length === 11) d = '0' + d.slice(2);
  return d;
}
export const cut = (x, n) => String(x ?? '').trim().slice(0, n);
export const int = (x) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? n : 0; };
export function stripDiacritics(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}
/** Chuỗi tìm kiếm: bỏ dấu, chữ thường. */
export const fold = (s) => stripDiacritics(s).toLowerCase();

/** Thời điểm (ms) từ số, chuỗi ISO hoặc Date. Sai → NaN. */
export function toMs(x) {
  if (x == null || x === '') return NaN;
  if (typeof x === 'number') return x;
  if (x instanceof Date) return x.getTime();
  return Date.parse(String(x));
}

/** 'YYYY-MM-DD' theo giờ Việt Nam. */
export const vnDayKey = (ts) => { const d = vn(ts); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; };
/** Giờ trong ngày (0..23) theo giờ Việt Nam. */
export const vnHour = (ts) => vn(ts).getUTCHours();
/** 'dd/MM/yyyy' và 'dd/MM/yyyy HH:mm' theo giờ Việt Nam. */
export const vnDate = (ts) => { if (!ts || !Number.isFinite(Number(ts))) return ''; const d = vn(ts); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
export const vnDateTime = (ts) => { if (!ts || !Number.isFinite(Number(ts))) return ''; const d = vn(ts); return `${vnDate(ts)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const isDayKey = (s) => DAY_RE.test(String(s || '')) && !Number.isNaN(Date.parse(s + 'T00:00:00+07:00'));
/** Đầu ngày (00:00 giờ VN) của 'YYYY-MM-DD', tính bằng ms. */
export const vnDayStart = (key) => Date.parse(key + 'T00:00:00+07:00');
/** Cộng n ngày vào 'YYYY-MM-DD'. */
export const addDays = (key, n) => vnDayKey(vnDayStart(key) + n * DAY_MS);
/** Số ngày của khoảng [from, to] (tính cả hai đầu). */
export const daysBetween = (from, to) => Math.round((vnDayStart(to) - vnDayStart(from)) / DAY_MS) + 1;

export const MAX_RANGE_DAYS = 400;
export const PRESETS = ['today', '7', '30', '90', '180', '365', 'month', 'custom'];

/**
 * Khoảng ngày theo giờ Việt Nam (như HCK `datKhoang`): hôm nay / 7 / 30 / 90 ngày gần nhất (tính cả hôm nay) / tháng này / tự chọn.
 * @returns {{preset, from:'YYYY-MM-DD', to:'YYYY-MM-DD', start:number, end:number, days:number}} end là mốc LOẠI TRỪ (00:00 ngày sau `to`)
 */
export function resolveRange({ preset = '30', from, to } = {}, now = Date.now()) {
  const today = vnDayKey(now);
  let f, t = today, p = PRESETS.includes(String(preset)) ? String(preset) : '30';
  if (p === 'custom') {
    if (!isDayKey(from) || !isDayKey(to)) throw new HttpError(400, 'Chọn ngày bắt đầu và ngày kết thúc.');
    [f, t] = from <= to ? [from, to] : [to, from];
    if (daysBetween(f, t) > MAX_RANGE_DAYS) throw new HttpError(400, `Khoảng tự chọn tối đa ${MAX_RANGE_DAYS} ngày.`);
  } else if (p === 'today') f = today;
  else if (p === 'month') f = today.slice(0, 8) + '01';
  else f = addDays(today, -(Number(p) - 1));
  return { preset: p, from: f, to: t, start: vnDayStart(f), end: vnDayStart(t) + DAY_MS, days: daysBetween(f, t) };
}

/** Kỳ trước cùng độ dài, ngay trước kỳ đang xem (HCK: so 7 ngày này với 7 ngày trước đó). */
export function previousRange(r) {
  const to = addDays(r.from, -1), from = addDays(to, -(r.days - 1));
  return { preset: 'custom', from, to, start: vnDayStart(from), end: vnDayStart(to) + DAY_MS, days: r.days };
}

/** % thay đổi so với kỳ trước; kỳ trước = 0 → null (giao diện ghi "mới"). */
export const changePct = (cur, prev) => (prev ? Math.round((cur - prev) / prev * 100) : null);
/** Tỉ lệ % 1 chữ số thập phân (HCK: Math.round(a/b*1000)/10). */
export const rate = (a, b) => (b ? Math.round(a / b * 1000) / 10 : null);

/** Ô CSV: bọc ngoặc kép, chặn công thức Excel (=, +, -, @, tab) để file mở ra không chạy lệnh. */
export function csvCell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""').replace(/\r?\n/g, ' | ') + '"';
}
/** File CSV có BOM để Excel đọc đúng tiếng Việt. */
export const toCsv = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
