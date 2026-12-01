// GIAO DIỆN NGÀY LỄ – lịch chiến dịch theo mùa. Logic thuần, không I/O.
// Chuyển từ HCK js/le-hoi.js (bản 20/10/2026). Chỉ là LỚP TRANG TRÍ (dải chào mừng, màu viền, hiệu ứng nhẹ):
// không có gì ở đây đụng tới giá, giỏ hàng, mã giảm giá hay đơn hàng.
// - Mỗi năm tự tính lại: ngày cố định (dương lịch), âm lịch Việt Nam, quy tắc (Chủ nhật thứ 2 tháng 5…).
// - Hiển thị từ 00:00 ngày (sự kiện − truoc ngày, mặc định 3) đến hết ngày kết thúc (giờ VN). Trùng nhau → uuTien cao hơn thắng,
//   bằng nhau → chiến dịch đứng trước trong danh sách.
import { homNayVN, dauNgayVN, congNgay, thu, chuoi, docChuoi, amSangDuong, NGAY } from './am-lich.js';
import { bad, str, clampInt, hexOr, isHex, safeLink } from './util.js';
import { datTuongPhan } from './theme.js';

/* Ngày đã đối chiếu với lịch Việt Nam công bố. Kết quả tính khác bảng → KHÔNG bật chiến dịch âm lịch năm đó
   (trang quản trị báo lỗi để kiểm tra / nhập tay). Ngoài bảng: dùng kết quả tính, trừ khi chiDungNgayDoiChieu = true. */
export const DOI_CHIEU = {
  'am-1-1': { 2024: '2024-02-10', 2025: '2025-01-29', 2026: '2026-02-17', 2027: '2027-02-06', 2028: '2028-01-26', 2029: '2029-02-13', 2030: '2030-02-02', 2031: '2031-01-23', 2032: '2032-02-11', 2033: '2033-01-31', 2034: '2034-02-19', 2035: '2035-02-08' },
  'am-3-10': { 2023: '2023-04-29', 2024: '2024-04-18', 2025: '2025-04-07', 2026: '2026-04-26', 2027: '2027-04-16', 2028: '2028-04-04' },
  'am-8-15': { 2023: '2023-09-29', 2024: '2024-09-17', 2025: '2025-10-06', 2026: '2026-09-25', 2027: '2027-09-15', 2028: '2028-10-03', 2029: '2029-09-22', 2030: '2030-09-12' },
};

/* ---------- Ngày sự kiện trong năm ---------- */
function ngayThu(y, m, thuTrongTuan, lan) {         // lần thứ `lan` (1..5) của thứ `thuTrongTuan` trong tháng m
  const dau = { y, m, d: 1 }; return congNgay(dau, (thuTrongTuan - thu(dau) + 7) % 7 + (lan - 1) * 7);
}
export const QUY_TAC = { 'ngay-cua-me': 'Chủ nhật thứ 2 tháng 5', 'ngay-cua-cha': 'Chủ nhật thứ 3 tháng 6', 'black-friday': 'Thứ Sáu sau Lễ Tạ ơn' };
/** lich: { loai:'duong', ngay:'MM-DD' } | { loai:'am', thang, ngay } | { loai:'quytac', ma } */
export function ngaySuKien(lich, y) {
  if (!lich) return { loi: 'thiếu lịch' };
  if (lich.loai === 'duong') {
    const r = /^(\d{2})-(\d{2})$/.exec(lich.ngay || ''); if (!r) return { loi: 'ngày dương sai' };
    const n = { y, m: +r[1], d: +r[2] }; if (chuoi(congNgay(n, 0)) !== chuoi(n)) return { loi: 'ngày không tồn tại' }; return { n };
  }
  if (lich.loai === 'am') {
    const n = amSangDuong(+lich.ngay, +lich.thang, y, 0); if (!n) return { loi: 'không đổi được ngày âm' };
    const k = 'am-' + (+lich.thang) + '-' + (+lich.ngay), bang = DOI_CHIEU[k] && DOI_CHIEU[k][y];
    if (bang && bang !== chuoi(n)) return { n, loi: 'lệch bảng đối chiếu (' + chuoi(n) + ' ≠ ' + bang + ')', chan: true };
    return { n, doiChieu: !!bang, am: true };
  }
  if (lich.loai === 'quytac') {
    if (lich.ma === 'ngay-cua-me') return { n: ngayThu(y, 5, 0, 2) };
    if (lich.ma === 'ngay-cua-cha') return { n: ngayThu(y, 6, 0, 3) };
    if (lich.ma === 'black-friday') return { n: congNgay(ngayThu(y, 11, 4, 4), 1) };   // thứ Sáu sau Lễ Tạ ơn (thứ Năm thứ 4)
    return { loi: 'quy tắc lạ: ' + lich.ma };
  }
  return { loi: 'loại lịch lạ' };
}

/** Khoảng hiển thị của chiến dịch cho năm y: { bd, kt, suKien } (ngày dân sự VN, kt tính trọn ngày). */
export function khoang(cd, y, cfg) {
  const ghi = (cd.ghiDe || {})[y];                   // quản trị nhập tay cho riêng năm đó
  if (ghi && docChuoi(ghi.bd) && docChuoi(ghi.kt)) return { bd: docChuoi(ghi.bd), kt: docChuoi(ghi.kt), suKien: docChuoi(ghi.suKien || ghi.bd), tay: true };
  const r = ngaySuKien(cd.lich, y); if (!r.n || r.chan) return { loi: r.loi || 'không tính được' };
  if (r.am && !r.doiChieu && cfg && cfg.chiDungNgayDoiChieu) return { loi: 'năm ' + y + ' chưa có ngày đối chiếu', n: r.n };
  const truoc = Number.isFinite(+cd.truoc) && cd.truoc !== '' ? Math.max(0, Math.min(30, +cd.truoc)) : 3;
  const soNgay = Math.max(1, Math.min(60, +cd.soNgay || 1));
  let kt = congNgay(r.n, soNgay - 1);
  if (cd.denNgay && /^\d{2}-\d{2}$/.test(cd.denNgay)) { const [mm, dd] = cd.denNgay.split('-').map(Number); let k = { y, m: mm, d: dd }; if (chuoi(k) < chuoi(r.n)) k = { y: y + 1, m: mm, d: dd }; kt = k; }
  return { bd: congNgay(r.n, -truoc), kt, suKien: r.n, canhBao: r.loi };
}
const trongKhoang = (k, ms) => k && k.bd && ms >= dauNgayVN(k.bd.y, k.bd.m, k.bd.d) && ms < dauNgayVN(k.kt.y, k.kt.m, k.kt.d) + NGAY;

/** Cấu hình dùng được (thiếu / hỏng → mặc định). Không ném lỗi. */
export function cauHinh(goc) {
  const c = goc && typeof goc === 'object' && Array.isArray(goc.ds) ? goc : MAC_DINH;
  return { bat: c.bat !== false, hieuUng: c.hieuUng !== false, chiDungNgayDoiChieu: !!c.chiDungNgayDoiChieu, ds: c.ds.filter((x) => x && x.id && x.lich) };
}

/** Chiến dịch đang chạy lúc ms (null nếu không có / đã tắt). Xét năm trước, năm nay, năm sau (lễ vắt qua năm). */
export function chon(goc, ms) {
  const cfg = cauHinh(goc); if (!cfg.bat) return null;
  const y = homNayVN(ms).y; let tot = null;
  cfg.ds.forEach((cd, i) => {
    if (cd.bat === false) return;
    [y - 1, y, y + 1].forEach((nam) => {
      const k = khoang(cd, nam, cfg); if (!trongKhoang(k, ms)) return;
      const uu = +cd.uuTien || 0;
      if (!tot || uu > tot.uu || (uu === tot.uu && i < tot.i)) tot = { cd, k, uu, i, nam };
    });
  });
  return tot ? { ...tot.cd, khoang: tot.k, nam: tot.nam } : null;
}

/** Mốc thời gian kế tiếp (bắt đầu / kết thúc một chiến dịch) sau ms – để trang tự đổi đúng lúc, không cần tải lại. */
export function mocKeTiep(goc, ms) {
  const cfg = cauHinh(goc), y = homNayVN(ms).y; let tot = Infinity;
  cfg.ds.forEach((cd) => {
    if (cd.bat === false) return;
    [y, y + 1].forEach((nam) => {
      const k = khoang(cd, nam, cfg); if (!k.bd) return;
      [dauNgayVN(k.bd.y, k.bd.m, k.bd.d), dauNgayVN(k.kt.y, k.kt.m, k.kt.d) + NGAY].forEach((t) => { if (t > ms && t < tot) tot = t; });
    });
  });
  return tot;
}

/** Lịch cả năm (cho trang quản trị và kiểm thử). */
export function lichNam(goc, y) {
  const cfg = cauHinh(goc);
  return cfg.ds.map((cd) => {
    const k = khoang(cd, y, cfg);
    return { id: cd.id, ten: cd.ten, bat: cd.bat !== false, uuTien: +cd.uuTien || 0, chuDe: cd.chuDe || '',
      bd: k.bd ? chuoi(k.bd) : '', kt: k.kt ? chuoi(k.kt) : '', suKien: k.suKien ? chuoi(k.suKien) : '', loi: k.loi || '', canhBao: k.canhBao || '', tay: !!k.tay };
  });
}

export { CHU_DE, HIEU_UNG, MAC_DINH, TRANG_HIEU_UNG } from './le-hoi-mac-dinh.js';
import { CHU_DE, HIEU_UNG, MAC_DINH } from './le-hoi-mac-dinh.js';

/* ---------- Trang nào hiện ---------- */
/** '*' = mọi trang; '/' = chỉ trang chủ; '/san-pham' = trang đó và mọi trang con. Trang quản trị không bao giờ trang trí. */
export function hopTrang(ds, path) {
  const p = String(path || '/').split('?')[0] || '/';
  return Array.isArray(ds) && ds.some((x) => x === '*' || (x === '/' ? p === '/' : (p === x || p.startsWith(x + '/'))));
}

/**
 * Gói dữ liệu cho script trang trí ở trình duyệt (public/le-hoi.js) hoặc cho máy chủ dựng sẵn dải chào mừng.
 * @param {object} goc cấu hình LE_HOI đã xuất bản (hoặc bản nháp khi xem thử)
 * @param {number} ms thời điểm (giờ máy chủ)
 * @param {{path?:string, shopName?:string, xemId?:string, xemNgay?:string}} o xemId/xemNgay: chỉ dùng khi xem thử
 */
export function hienThi(goc, ms, o = {}) {
  const path = o.path || '/';
  if (/^\/admin(\/|$)/.test(path)) return { cd: null, moc: null };
  const cfg = cauHinh(goc);
  let t = ms;
  if (o.xemNgay && docChuoi(o.xemNgay)) { const n = docChuoi(o.xemNgay); t = dauNgayVN(n.y, n.m, n.d) + 12 * 36e5; }
  let cd = null;
  if (o.xemId) { const c0 = cfg.ds.find((x) => x.id === o.xemId); if (c0) cd = { ...c0, khoang: khoang(c0, homNayVN(t).y, cfg), nam: homNayVN(t).y }; }
  else cd = chon(cfg, t);
  const moc = mocKeTiep(cfg, ms);
  if (!cd || !hopTrang(cd.trang || ['*'], path) || hopTrang(cd.truTrang || [], path)) return { cd: null, moc: Number.isFinite(moc) ? moc : null };
  const cd0 = CHU_DE[cd.chuDe] || CHU_DE['hoa-hong'], m = cd.mau || {};
  const shop = str(o.shopName || 'Polome', 60);
  const hu = cd.hieuUng == null ? cd0.hieuUng : cd.hieuUng;
  const hat = (Array.isArray(cd.hat) && cd.hat.length ? cd.hat : cd0.hat).slice(0, 6);
  return {
    cd: {
      id: cd.id, nam: cd.nam, ten: cd.ten, chuDe: String(cd.chuDe || 'hoa-hong').replace(/[^a-z0-9-]/g, ''),
      m1: hexOr(m.m1, cd0.m1), m2: hexOr(m.m2, cd0.m2), chu: hexOr(m.chu, cd0.chu),
      // nền dải chào: màu 1, làm đậm thêm nếu chữ trắng chưa đủ tương phản 4.5:1 (WCAG AA)
      nen: hexOr(m.chu, cd0.chu) === '#FFFFFF' ? datTuongPhan(hexOr(m.m1, cd0.m1), 4.6) : hexOr(m.m1, cd0.m1),
      dai: String(cd.dai || '').replaceAll('{shop}', shop), nut: cd.nut || '', link: safeLink(cd.link),
      sticker: String(cd.sticker || cd0.sticker || ''),
      hieuUng: cfg.hieuUng && hopTrang(cd.hieuUngTrang || [], path) ? (hu || '') : '', hat,
      bd: cd.khoang && cd.khoang.bd ? chuoi(cd.khoang.bd) : '', kt: cd.khoang && cd.khoang.kt ? chuoi(cd.khoang.kt) : '',
    },
    moc: Number.isFinite(moc) ? moc : null,
  };
}

/* ---------- Kiểm tra dữ liệu quản trị gửi lên (lưu bản nháp) ---------- */
const PATH_RE = /^(\*|\/[a-z0-9\-/]*)$/;
const paths = (v, def) => (Array.isArray(v) ? v.map((x) => str(x, 80)).filter((x) => PATH_RE.test(x)).slice(0, 20) : def);
function normLich(l) {
  if (!l || typeof l !== 'object') throw bad('Thiếu kiểu lịch');
  if (l.loai === 'duong') { if (!/^\d{2}-\d{2}$/.test(String(l.ngay || ''))) throw bad('Ngày dương lịch phải dạng MM-DD'); return { loai: 'duong', ngay: l.ngay }; }
  if (l.loai === 'am') return { loai: 'am', thang: clampInt(l.thang, 1, 12, 1), ngay: clampInt(l.ngay, 1, 30, 1) };
  if (l.loai === 'quytac') { if (!QUY_TAC[l.ma]) throw bad('Quy tắc ngày không có: ' + str(l.ma, 30)); return { loai: 'quytac', ma: l.ma }; }
  throw bad('Kiểu lịch phải là duong, am hoặc quytac');
}
/** Chuẩn hoá cấu hình ngày lễ trước khi lưu. Sai → ném HttpError 400 với câu tiếng Việt. */
export function normalizeLeHoi(input) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.ds)) throw bad('Cấu hình ngày lễ cần có danh sách ds');
  if (input.ds.length > 60) throw bad('Tối đa 60 chiến dịch');
  const ids = new Set();
  const ds = input.ds.map((c) => {
    if (!c || typeof c !== 'object') throw bad('Chiến dịch hỏng');
    const id = str(c.id, 40).toLowerCase();
    if (!/^[a-z0-9-]{2,40}$/.test(id)) throw bad('Mã chiến dịch chỉ gồm chữ thường không dấu, số, gạch ngang');
    if (ids.has(id)) throw bad('Trùng mã chiến dịch: ' + id); ids.add(id);
    const ghiDe = {};
    Object.entries(c.ghiDe && typeof c.ghiDe === 'object' ? c.ghiDe : {}).forEach(([y, g]) => {
      if (!/^\d{4}$/.test(y) || !g || !docChuoi(g.bd) || !docChuoi(g.kt)) return;
      if (g.kt < g.bd) throw bad(`Năm ${y}: ngày kết thúc trước ngày bắt đầu`);
      ghiDe[y] = { bd: g.bd, kt: g.kt, ...(docChuoi(g.suKien) ? { suKien: g.suKien } : {}) };
    });
    const mau = {}; ['m1', 'm2', 'chu'].forEach((k) => { if (c.mau && isHex(c.mau[k])) mau[k] = c.mau[k].toUpperCase(); });
    return {
      id, ten: str(c.ten, 80) || id, lich: normLich(c.lich), bat: c.bat !== false, uuTien: clampInt(c.uuTien, 0, 1000, 10),
      truoc: clampInt(c.truoc, 0, 30, 3), soNgay: clampInt(c.soNgay, 1, 60, 1),
      ...(/^\d{2}-\d{2}$/.test(String(c.denNgay || '')) ? { denNgay: c.denNgay } : {}),
      chuDe: CHU_DE[c.chuDe] ? c.chuDe : 'hoa-hong', hieuUng: c.hieuUng == null || c.hieuUng === 'mac-dinh' ? null : (HIEU_UNG[c.hieuUng] !== undefined ? c.hieuUng : null),
      ...(Object.keys(mau).length ? { mau } : {}),
      dai: str(c.dai, 200), nut: str(c.nut, 30), link: safeLink(c.link), moTa: str(c.moTa, 120),
      trang: paths(c.trang, ['*']), truTrang: paths(c.truTrang, ['/thanh-toan']), hieuUngTrang: paths(c.hieuUngTrang, []),
      ghiDe,
    };
  });
  return { bat: input.bat !== false, hieuUng: input.hieuUng !== false, chiDungNgayDoiChieu: !!input.chiDungNgayDoiChieu, ds };
}
