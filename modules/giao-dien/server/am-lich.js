// ÂM LỊCH VIỆT NAM + NGÀY THEO GIỜ VIỆT NAM – logic thuần, không I/O.
// Chuyển nguyên từ HCK js/le-hoi.js (bản 20/10/2026).
// - Ngày tính theo giờ Việt Nam (UTC+7, không đổi giờ mùa hè), không phụ thuộc múi giờ máy chủ hay máy khách.
// - Âm lịch tính theo thiên văn (trăng mới và kinh độ mặt trời theo J. Meeus, "Astronomical Algorithms"),
//   quy tắc lịch Việt Nam: múi giờ UTC+7, tháng 11 âm chứa Đông chí, năm nhuận (13 tháng) thì tháng nhuận là
//   tháng đầu tiên không chứa trung khí. Khác lịch Trung Quốc (UTC+8) ở một số năm, vd Tết 1985, 2007, 2030.

export const TZ = 7;
export const NGAY = 864e5;

/* ---------- Ngày dân sự { y, m, d } theo giờ VN ---------- */
export const homNayVN = (ms) => { const d = new Date(ms + TZ * 36e5); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
/** 00:00 giờ VN của ngày (y, m, d), ra mốc thời gian tuyệt đối (ms). */
export const dauNgayVN = (y, m, d) => Date.UTC(y, m - 1, d) - TZ * 36e5;
export const congNgay = (n, k) => { const t = new Date(Date.UTC(n.y, n.m - 1, n.d) + k * NGAY); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; };
/** Thứ trong tuần, 0 = Chủ nhật. */
export const thu = (n) => new Date(Date.UTC(n.y, n.m - 1, n.d)).getUTCDay();
export const chuoi = (n) => n.y + '-' + String(n.m).padStart(2, '0') + '-' + String(n.d).padStart(2, '0');
/** 'YYYY-MM-DD' → { y, m, d } hoặc null nếu sai / ngày không tồn tại. */
export const docChuoi = (s) => { const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); if (!r) return null; const n = { y: +r[1], m: +r[2], d: +r[3] }; return chuoi(congNgay(n, 0)) === s ? n : null; };

/* ---------- Tính thiên văn ---------- */
const PI = Math.PI, INT = Math.floor;
export function jdTuNgay(d, m, y) {
  const a = INT((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  let jd = d + INT((153 * mm + 2) / 5) + 365 * yy + INT(yy / 4) - INT(yy / 100) + INT(yy / 400) - 32045;
  if (jd < 2299161) jd = d + INT((153 * mm + 2) / 5) + 365 * yy + INT(yy / 4) - 32083;
  return jd;
}
export function ngayTuJd(jd) {
  let b, c;
  if (jd > 2299160) { const a = jd + 32044; b = INT((4 * a + 3) / 146097); c = a - INT(b * 146097 / 4); } else { b = 0; c = jd + 32082; }
  const d = INT((4 * c + 3) / 1461), e = c - INT(1461 * d / 4), m = INT((5 * e + 2) / 153);
  return { d: e - INT((153 * m + 2) / 5) + 1, m: m + 3 - 12 * INT(m / 10), y: b * 100 + d - 4800 + INT(m / 10) };
}
function trangMoi(k) {             // thời điểm trăng mới thứ k (tính từ 1/1/1900), ngày Julius
  const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = PI / 180;
  let jd = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  jd += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mp = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let c = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  c += -0.4068 * Math.sin(Mp * dr) + 0.0161 * Math.sin(dr * 2 * Mp) - 0.0004 * Math.sin(dr * 3 * Mp);
  c += 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mp)) - 0.0074 * Math.sin(dr * (M - Mp));
  c += 0.0004 * Math.sin(dr * (2 * F + M)) - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mp));
  c += 0.0010 * Math.sin(dr * (2 * F - Mp)) + 0.0005 * Math.sin(dr * (2 * Mp + M));
  const dt = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3 : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return jd + c - dt;
}
function kinhDoMatTroi(jdn) {      // radian
  const T = (jdn - 2451545.0) / 36525, T2 = T * T, dr = PI / 180;
  const M = 357.52910 + 35999.05030 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  const DL = (1.914600 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M) + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.000290 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr; L -= PI * 2 * INT(L / (PI * 2)); return L;
}
const cungMatTroi = (jd) => INT(kinhDoMatTroi(jd - 0.5 - TZ / 24) / PI * 6);   // 0..11 (mỗi cung 30°)
const ngayTrangMoi = (k) => INT(trangMoi(k) + 0.5 + TZ / 24);
function thang11(y) {               // ngày bắt đầu tháng 11 âm của năm dương y
  const k = INT((jdTuNgay(31, 12, y) - 2415021) / 29.530588853);
  let nm = ngayTrangMoi(k); if (cungMatTroi(nm) >= 9) nm = ngayTrangMoi(k - 1); return nm;
}
function viTriNhuan(a11) {
  const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let cu, i = 1, cung = cungMatTroi(ngayTrangMoi(k + i));
  do { cu = cung; i++; cung = cungMatTroi(ngayTrangMoi(k + i)); } while (cung !== cu && i < 14);
  return i - 1;
}

/** Dương → âm: { d, m, y, nhuan } (nhuan = 1 nếu là tháng nhuận). */
export function duongSangAm(n) {
  const jd = jdTuNgay(n.d, n.m, n.y), k = INT((jd - 2415021.076998695) / 29.530588853);
  let dau = ngayTrangMoi(k + 1); if (dau > jd) dau = ngayTrangMoi(k);
  let a11 = thang11(n.y), b11 = a11, nam;
  if (a11 >= dau) { nam = n.y; a11 = thang11(n.y - 1); } else { nam = n.y + 1; b11 = thang11(n.y + 1); }
  const ngay = jd - dau + 1, lech = INT((dau - a11) / 29); let thang = lech + 11, nhuan = 0;
  if (b11 - a11 > 365) { const v = viTriNhuan(a11); if (lech >= v) { thang = lech + 10; if (lech === v) nhuan = 1; } }
  if (thang > 12) thang -= 12;
  if (thang >= 11 && lech < 4) nam -= 1;
  return { d: ngay, m: thang, y: nam, nhuan };
}
/** Âm → dương. nhuan = 1: tháng nhuận. Trả null nếu năm đó không có tháng nhuận như vậy. */
export function amSangDuong(d, m, y, nhuan) {
  let a11, b11;
  if (m < 11) { a11 = thang11(y - 1); b11 = thang11(y); } else { a11 = thang11(y); b11 = thang11(y + 1); }
  const k = INT(0.5 + (a11 - 2415021.076998695) / 29.530588853);
  let lech = m - 11; if (lech < 0) lech += 12;
  if (b11 - a11 > 365) {
    const v = viTriNhuan(a11); let tn = v - 2; if (tn < 0) tn += 12;
    if (nhuan && m !== tn) return null;
    if (nhuan || lech >= v) lech += 1;
  } else if (nhuan) return null;
  return ngayTuJd(ngayTrangMoi(k + lech) + d - 1);
}
/** Tháng nhuận của năm âm y (0 = không nhuận). */
export function thangNhuan(y) {
  const a11 = thang11(y - 1), b11 = thang11(y); if (b11 - a11 <= 365) return 0;
  let tn = viTriNhuan(a11) - 2; if (tn <= 0) tn += 12; return tn;
}
