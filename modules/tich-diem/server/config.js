// CẤU HÌNH MẶC ĐỊNH – giống hệt shop cũ (DD_MAC_DINH và GT_MAC_DINH trong tools/apps-script.gs, bản 20/10/2026).
// Chủ shop sửa ở trang quản trị; bản đã sửa lưu trong kho (store.getConfig / saveConfig), không sửa code.
import { clampNum, cut, int, isDay } from './util.js';

/** Điểm danh hằng ngày + voucher. */
export const DEFAULT_CHECKIN = Object.freeze({
  bat: true,                  // bật toàn bộ chương trình
  tuDong: true,               // tự điểm danh khi khách đăng nhập thành công
  ten: 'Điểm danh mỗi ngày – nhận quà liền tay',
  moTa: 'Đăng nhập mỗi ngày nhận điểm, ngày đôi và chuỗi ngày liên tiếp nhận voucher.',
  mau: '#E8552B',
  diemNgay: 1000,             // điểm mỗi ngày điểm danh hợp lệ
  ngayDoi: { bat: true, giaTri: 30000 },
  moc: { m10: { bat: true, giaTri: 10000 }, m20: { bat: true, giaTri: 20000 }, m30: { bat: true, giaTri: 30000 } },
  hanNgay: 30,                // voucher dùng được bao nhiêu ngày kể từ lúc nhận
  donToiThieu: 200000,        // đơn tối thiểu để dùng voucher
  phamVi: { loai: 'tatca', ds: [] },   // tatca | danhmuc | sanpham (ds = slug danh mục / id sản phẩm)
  batDau: '', ketThuc: '',    // thời gian hiệu lực (YYYY-MM-DD, trống = không giới hạn)
  ketHopHang: false,          // voucher có cộng dồn với ưu đãi hạng thành viên không (shop cũ: mặc định không)
  ngayDacBiet: [],            // [{ ngay:'YYYY-MM-DD', ten:'20/10', diem:50000 }] – ngày lễ: điểm danh được số điểm riêng
  thongBao: 'Điểm danh thành công! +{diem} điểm{voucher}',
  theLe: 'Mỗi ngày đăng nhập (hoặc bấm Điểm danh) lần đầu nhận {diem} điểm.\nNgày đôi (01/01, 02/02 … 12/12) nhận voucher {ngayDoi}.\nĐăng nhập liên tiếp trong tháng đủ 10 / 20 / 30 ngày nhận voucher {m10} / {m20} / {m30}; bỏ lỡ 1 ngày chuỗi tính lại, sang tháng mới tính lại từ đầu.\nVoucher dùng cho đơn từ {donToiThieu}, hạn {hanNgay} ngày, mỗi đơn 1 voucher.',
});

/** Giới thiệu bạn bè + ví điểm. */
export const DEFAULT_REFERRAL = Object.freeze({
  bat: true,                  // bật chương trình giới thiệu
  giam: 5,                    // % giảm cho người được giới thiệu (đơn đầu)
  thuong: 5,                  // % giá trị đơn thưởng cho người giới thiệu (thành điểm)
  giaTriDiem: 1,              // 1 điểm = bao nhiêu đồng
  diemToiDaPhanTram: 10,      // mỗi đơn dùng điểm tối đa bao nhiêu % tiền hàng
  donToiThieu: 0,             // tiền hàng tối thiểu để được giảm giới thiệu
  canXacThuc: false,          // true = người mới phải đăng nhập đúng SĐT đặt hàng mới được giảm giới thiệu (shop cũ: OTP)
  giuChoGio: 72,              // giữ ưu đãi tối đa bao nhiêu giờ nếu chưa thấy đơn
  theoDoiNgay: 60,            // theo dõi hoàn hàng bao nhiêu ngày sau khi thưởng / dùng điểm
  nhoLinkNgay: 30,            // link ?ref= được nhớ trên máy khách bao nhiêu ngày
  noiDungChiaSe: 'Mua sắm tại {shop} và nhận ưu đãi {giam}% cho đơn hàng đầu tiên. Dùng mã giới thiệu của mình: {ma} {link}',
});

const clone = (x) => JSON.parse(JSON.stringify(x));
/** Gộp sâu (như `gopSau_`): giữ khoá mặc định còn thiếu trong bản đã lưu. */
export function deepMerge(a, b) {
  const o = clone(a);
  for (const k of Object.keys(b || {})) o[k] = (o[k] && typeof o[k] === 'object' && !Array.isArray(o[k]) && b[k] && typeof b[k] === 'object' && !Array.isArray(b[k])) ? deepMerge(o[k], b[k]) : b[k];
  return o;
}
export const checkinConfigOf = (saved) => deepMerge(DEFAULT_CHECKIN, saved || {});
export const referralConfigOf = (saved) => { const c = clone(DEFAULT_REFERRAL); for (const k of Object.keys(c)) if (saved && saved[k] != null) c[k] = saved[k]; return c; };

/** Kiểm tra + chuẩn hoá cấu hình điểm danh do quản trị gửi lên (như `apiQtDdCauHinh`). */
export function normalizeCheckinConfig(d = {}) {
  const tien = (x, max) => { const n = int(x); return n < 0 ? 0 : Math.min(n, max); };
  const day = (x) => (isDay(x) ? String(x) : '');
  const pv = d.phamVi || {}; const loai = ['tatca', 'danhmuc', 'sanpham'].includes(pv.loai) ? pv.loai : 'tatca';
  const moc = d.moc || {}; const m = (k) => ({ bat: !!(moc[k] || {}).bat, giaTri: tien((moc[k] || {}).giaTri, 10000000) });
  const special = (Array.isArray(d.ngayDacBiet) ? d.ngayDacBiet : [])
    .map((x) => ({ ngay: day(x && x.ngay), ten: cut(x && x.ten, 60), diem: tien(x && x.diem, 1000000) }))
    .filter((x) => x.ngay).slice(0, 60);
  return {
    bat: !!d.bat, tuDong: !!d.tuDong, ten: cut(d.ten, 120), moTa: cut(d.moTa, 300),
    mau: /^#[0-9a-fA-F]{6}$/.test(String(d.mau || '')) ? String(d.mau) : DEFAULT_CHECKIN.mau,
    diemNgay: tien(d.diemNgay, 1000000), hanNgay: Math.max(1, Math.min(365, int(d.hanNgay) || 30)), donToiThieu: tien(d.donToiThieu, 100000000),
    ngayDoi: { bat: !!(d.ngayDoi || {}).bat, giaTri: tien((d.ngayDoi || {}).giaTri, 10000000) },
    moc: { m10: m('m10'), m20: m('m20'), m30: m('m30') },
    phamVi: { loai, ds: loai === 'tatca' ? [] : (Array.isArray(pv.ds) ? pv.ds : []).map((x) => cut(x, 40)).filter(Boolean).slice(0, 200) },
    batDau: day(d.batDau), ketThuc: day(d.ketThuc), ketHopHang: !!d.ketHopHang, ngayDacBiet: special,
    thongBao: cut(d.thongBao, 300), theLe: String(d.theLe ?? '').slice(0, 3000),
  };
}

/** Kiểm tra + chuẩn hoá cấu hình giới thiệu (như `apiQtGtCauHinh`): trường bỏ trống giữ giá trị cũ, số bị kẹp trong khoảng. */
export function normalizeReferralConfig(p = {}, cur = DEFAULT_REFERRAL) {
  const so = (k, min, max) => clampNum(p[k], min, max, cur[k]);
  const bool = (k) => (p[k] == null ? !!cur[k] : p[k] === true || String(p[k]) === '1' || String(p[k]) === 'true');
  return {
    bat: bool('bat'), canXacThuc: bool('canXacThuc'),
    giam: so('giam', 0, 50), thuong: so('thuong', 0, 50), giaTriDiem: so('giaTriDiem', 0.01, 100000),
    diemToiDaPhanTram: so('diemToiDaPhanTram', 0, 100), donToiThieu: so('donToiThieu', 0, 1e9),
    giuChoGio: so('giuChoGio', 1, 720), theoDoiNgay: so('theoDoiNgay', 1, 365), nhoLinkNgay: so('nhoLinkNgay', 1, 365),
    noiDungChiaSe: p.noiDungChiaSe != null ? String(p.noiDungChiaSe).slice(0, 300) : cur.noiDungChiaSe,
  };
}
