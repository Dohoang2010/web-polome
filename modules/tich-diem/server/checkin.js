// LUẬT ĐIỂM DANH (thuần, không I/O) – chuyển từ phần "ĐIỂM DANH HÀNG NGÀY + VÍ VOUCHER KHÁCH" của shop cũ.
//  - Ngày tính theo giờ Việt Nam, do máy chủ quyết định (không tin giờ máy khách).
//  - Ngày đôi (ngày = tháng: 01/01 … 12/12) → 1 voucher DOUBLE_DATE.
//  - Chuỗi liên tiếp TRONG THÁNG đủ 10 / 20 / 30 ngày → voucher STREAK_10 / 20 / 30, mỗi mốc 1 lần / tháng, cộng dồn.
//    Bỏ lỡ 1 ngày → chuỗi tính lại; sang tháng mới → tính lại từ đầu.
import { addDays, int } from './util.js';
import { STREAKS } from './labels.js';

export const isDoubleDay = (day) => String(day).slice(5, 7) === String(day).slice(8, 10);

/** Chương trình đang chạy vào ngày `day`? (bật + trong khoảng batDau..ketThuc) */
export const inProgram = (cfg, day) => !!cfg.bat && !(cfg.batDau && day < cfg.batDau) && !(cfg.ketThuc && day > cfg.ketThuc);

/** Giá trị voucher (đồng) của một nguồn; 0 = nguồn đang tắt. */
export function voucherValue(cfg, source) {
  if (source === 'DOUBLE_DATE') return cfg.ngayDoi && cfg.ngayDoi.bat ? Math.max(0, int(cfg.ngayDoi.giaTri)) : 0;
  const m = (cfg.moc || {})['m' + String(source).replace('STREAK_', '')];
  return m && m.bat ? Math.max(0, int(m.giaTri)) : 0;
}

/** Chuỗi liên tiếp kết thúc ở ngày `day`, chỉ đếm trong cùng tháng. `days`: Set các ngày đã điểm danh. */
export function streakEnding(days, day) {
  let n = 0; let d = day; const month = String(day).slice(0, 7);
  while (days.has(d) && d.slice(0, 7) === month) { n++; d = addDays(d, -1); }
  return n;
}

/** Chuỗi dài nhất trong danh sách ngày (dùng cho trang tổng quan). */
export function longestStreak(days) {
  let best = 0; let cur = 0; let prev = '';
  [...days].sort().forEach((d) => { cur = prev && addDays(prev, 1) === d ? cur + 1 : 1; best = Math.max(best, cur); prev = d; });
  return best;
}

/** Chuỗi hiện tại nhìn từ hôm nay: đã điểm danh hôm nay → đếm tới hôm nay; chưa → đếm tới hôm qua (vẫn giữ được nếu điểm danh trong ngày). */
export const currentStreak = (days, today) => (days.has(today) ? streakEnding(days, today) : streakEnding(days, addDays(today, -1)));

/** Điểm của lượt điểm danh ngày `day`: ngày đặc biệt (lễ) có điểm riêng, còn lại = diemNgay. */
export function checkinPoints(cfg, day) {
  const sp = (cfg.ngayDacBiet || []).find((x) => x && x.ngay === day && int(x.diem) > 0);
  return sp ? { points: int(sp.diem), special: sp.ten || '' } : { points: Math.max(0, int(cfg.diemNgay)), special: '' };
}

/**
 * Các voucher cần có sau lượt điểm danh (mỗi phần thưởng có "kỳ" để chống cấp trùng):
 * ngày đôi → kỳ = ngày; mốc chuỗi → kỳ = tháng.
 */
export function rewardsFor(day, streak) {
  const out = [];
  if (isDoubleDay(day)) out.push({ source: 'DOUBLE_DATE', period: day });
  for (const m of STREAKS) if (streak >= m) out.push({ source: 'STREAK_' + m, period: day.slice(0, 7) });
  return out;
}

/** Mốc chuỗi sắp đạt trong tháng (chưa nhận, đang bật). */
export function upcomingMilestones(cfg, streak, receivedSources) {
  return STREAKS.filter((m) => !receivedSources.has('STREAK_' + m) && voucherValue(cfg, 'STREAK_' + m))
    .map((m) => ({ milestone: m, value: voucherValue(cfg, 'STREAK_' + m), remaining: Math.max(0, m - streak) }));
}

/** Cấu hình hiển thị cho khách (bỏ phần nội bộ). */
export function publicCheckinConfig(cfg, pointValue = 1) {
  return {
    bat: !!cfg.bat, tuDong: !!cfg.tuDong, ten: cfg.ten, moTa: cfg.moTa, mau: cfg.mau, diemNgay: int(cfg.diemNgay),
    ngayDoi: voucherValue(cfg, 'DOUBLE_DATE'), m10: voucherValue(cfg, 'STREAK_10'), m20: voucherValue(cfg, 'STREAK_20'), m30: voucherValue(cfg, 'STREAK_30'),
    hanNgay: int(cfg.hanNgay), donToiThieu: int(cfg.donToiThieu), phamVi: cfg.phamVi, batDau: cfg.batDau, ketThuc: cfg.ketThuc,
    ketHopHang: !!cfg.ketHopHang, ngayDacBiet: cfg.ngayDacBiet || [], thongBao: cfg.thongBao, theLe: cfg.theLe, giaTriDiem: pointValue,
  };
}

/** Câu báo sau khi điểm danh (mẫu shop cấu hình: {diem}, {voucher}). */
export function checkinMessage(tpl, points, voucherNames) {
  const vc = (voucherNames || []).join(', ');
  return String(tpl || 'Điểm danh thành công! +{diem} điểm{voucher}')
    .replace('{diem}', int(points).toLocaleString('vi-VN')).replace('{voucher}', vc ? ' · Nhận ' + vc : '');
}
