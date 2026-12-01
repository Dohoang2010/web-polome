// Bộ chủ đề và 19 chiến dịch ngày lễ mặc định (giống HCK, đã bỏ tên / khuyến mãi riêng của shop cũ).
// {shop} trong lời chào được thay bằng tên shop (cấu hình shopName, mặc định "Polome").
// Màu chủ đề chỉ dùng cho lớp trang trí (--le-1, --le-2, --le-chu), không đè màu chữ, nút hay giá của web.

export const CHU_DE = {
  'nam-moi':   { ten: 'Năm mới', m1: '#1B2A6B', m2: '#E6B422', chu: '#FFFFFF', sticker: '🎆', hieuUng: 'phao-hoa', hat: ['✨', '🎉', '⭐'] },
  'tet':       { ten: 'Tết', m1: '#C8102E', m2: '#F6B800', chu: '#FFFFFF', sticker: '🧧', hieuUng: 'hoa', hat: ['🌸', '🌼', '🧧'] },
  'tinh-yeu':  { ten: 'Tình yêu', m1: '#E0245E', m2: '#FF8FB1', chu: '#FFFFFF', sticker: '💝', hieuUng: 'tim', hat: ['💗', '💖', '🌹'] },
  'hoa-hong':  { ten: 'Hoa hồng', m1: '#E8436E', m2: '#FF9BB5', chu: '#FFFFFF', sticker: '💐', hieuUng: 'hoa', hat: ['🌸', '🌷', '🌺', '💮'] },
  'hoa-tim':   { ten: 'Hoa tím', m1: '#8E44AD', m2: '#F06292', chu: '#FFFFFF', sticker: '💐', hieuUng: 'hoa', hat: ['🌸', '🌷', '💜'] },
  'trang-trong': { ten: 'Trang trọng', m1: '#B71C1C', m2: '#F9A825', chu: '#FFFFFF', sticker: '🇻🇳', hieuUng: 'sao-vang', hat: ['⭐', '🌟', '🇻🇳'] },
  'gia-dinh':  { ten: 'Gia đình', m1: '#E07A5F', m2: '#F2CC8F', chu: '#FFFFFF', sticker: '💐', hieuUng: 'hoa', hat: ['🌸', '🌷', '💗'] },
  'thieu-nhi': { ten: 'Thiếu nhi', m1: '#2E86DE', m2: '#FF9F43', chu: '#FFFFFF', sticker: '🎈', hieuUng: 'bong-bay', hat: ['🎈', '🎈', '⭐', '🧸'] },
  'am-ap':     { ten: 'Ấm áp', m1: '#2C3E50', m2: '#D4A373', chu: '#FFFFFF', sticker: '👔', hieuUng: 'am-ap', hat: ['💙', '👔', '⭐', '🤍'] },
  'tuu-truong': { ten: 'Tựu trường', m1: '#1E88E5', m2: '#FDD835', chu: '#FFFFFF', sticker: '🎒', hieuUng: 'hoc-cu', hat: ['📚', '✏️', '🎒', '📐', '⭐'] },
  'trung-thu': { ten: 'Trung Thu', m1: '#1A237E', m2: '#FFB300', chu: '#FFFFFF', sticker: '🏮', hieuUng: 'den-long', hat: ['🏮', '🌕', '⭐'] },
  'halloween': { ten: 'Halloween', m1: '#3D1E6D', m2: '#FF7518', chu: '#FFFFFF', sticker: '🎃', hieuUng: 'halloween', hat: ['🎃', '🦇', '👻', '🍬'] },
  'sale':      { ten: 'Mùa mua sắm', m1: '#E53935', m2: '#FF7043', chu: '#FFFFFF', sticker: '🛍️', hieuUng: 'qua-sale', hat: ['🛍️', '🎁', '🏷️', '✨'] },
  'tri-an':    { ten: 'Tri ân', m1: '#00796B', m2: '#E57373', chu: '#FFFFFF', sticker: '📚', hieuUng: 'hoa', hat: ['🌷', '🌸'] },
  'sale-den':  { ten: 'Black Friday', m1: '#111111', m2: '#FFC107', chu: '#FFFFFF', sticker: '🏷️', hieuUng: 'the-gia', hat: ['🏷️', '💥', '✨', '🖤'] },
  'giang-sinh': { ten: 'Giáng sinh', m1: '#1B5E20', m2: '#C62828', chu: '#FFFFFF', sticker: '🎄', hieuUng: 'tuyet', hat: ['❄', '❅', '❆'] },
};

export const HIEU_UNG = { '': 'Không có', hoa: 'Cánh hoa rơi', tim: 'Trái tim bay', 'phao-hoa': 'Lấp lánh năm mới', 'bong-bay': 'Bóng bay', 'den-long': 'Đèn lồng',
  halloween: 'Bí ngô & dơi vui nhộn', tuyet: 'Tuyết nhẹ', 'sao-vang': 'Sao vàng bay nhẹ', 'am-ap': 'Lời chúc ấm áp', 'hoc-cu': 'Sách vở, bút chì',
  'qua-sale': 'Túi quà, nhãn giá', 'the-gia': 'Nhãn giá Black Friday' };

/** Trang có hiệu ứng rơi (trang chủ, danh sách, sản phẩm, trang nội dung). Giỏ hàng / thanh toán / tài khoản: chỉ dải chào. */
export const TRANG_HIEU_UNG = ['/', '/san-pham', '/danh-muc', '/trang'];

const C = (id, ten, lich, x) => Object.assign({ id, ten, lich, bat: true, uuTien: 10, truoc: 3, soNgay: 1, chuDe: 'hoa-hong', hieuUng: null, dai: '', nut: '', link: '', moTa: '',
  trang: ['*'], truTrang: ['/thanh-toan'], hieuUngTrang: TRANG_HIEU_UNG.slice(), ghiDe: {} }, x);

export const MAC_DINH = { bat: true, hieuUng: true, chiDungNgayDoiChieu: false, ds: [
  C('tet-duong-lich', 'Tết Dương lịch', { loai: 'duong', ngay: '01-01' }, { chuDe: 'nam-moi', uuTien: 20, dai: '🎆 {shop} chúc cả nhà năm mới an khang, mạnh khoẻ, nhiều niềm vui!', moTa: 'Năm mới, pháo hoa, lời chúc' }),
  C('tet-nguyen-dan', 'Tết Nguyên Đán', { loai: 'am', thang: 1, ngay: 1 }, { chuDe: 'tet', soNgay: 3, uuTien: 100, dai: '🧧 Chúc Mừng Năm Mới – {shop} chúc cả nhà an khang thịnh vượng, sum vầy đầm ấm!', moTa: 'Mùng 1–3 Tết âm lịch: hoa đào, hoa mai, lì xì' }),
  C('valentine', 'Valentine', { loai: 'duong', ngay: '02-14' }, { chuDe: 'tinh-yeu', dai: '💝 Valentine ngọt ngào – yêu thương bắt đầu từ những món ngon chọn lọc', moTa: 'Trái tim, quà tặng, hoa' }),
  C('quoc-te-phu-nu', 'Ngày Quốc tế Phụ nữ 8/3', { loai: 'duong', ngay: '03-08' }, { chuDe: 'hoa-tim', uuTien: 30, dai: '💐 Chúc mừng ngày Quốc tế Phụ nữ 8/3 – chúc chị em luôn xinh đẹp, hạnh phúc và được yêu thương', moTa: 'Hoa, quà tặng, lời chúc phụ nữ' }),
  C('gio-to', 'Giỗ Tổ Hùng Vương', { loai: 'am', thang: 3, ngay: 10 }, { chuDe: 'trang-trong', uuTien: 40, dai: '🇻🇳 Dù ai đi ngược về xuôi, nhớ ngày Giỗ Tổ mùng mười tháng ba', moTa: 'Trang trọng, văn hoá Việt – sao vàng bay nhẹ' }),
  C('30-4-1-5', 'Giải phóng miền Nam & Quốc tế Lao động', { loai: 'duong', ngay: '04-30' }, { chuDe: 'trang-trong', soNgay: 2, uuTien: 40, dai: '🇻🇳 Chào mừng 30/4 – 1/5 · Chúc cả nhà kỳ nghỉ lễ vui vẻ, an toàn', moTa: '30/4 và 1/5 – trang trọng' }),
  C('ngay-cua-me', 'Ngày của Mẹ', { loai: 'quytac', ma: 'ngay-cua-me' }, { chuDe: 'gia-dinh', uuTien: 30, dai: '💐 Ngày của Mẹ – cảm ơn mẹ vì tất cả. {shop} chúc mẹ luôn khoẻ và hạnh phúc', moTa: 'Chủ nhật thứ 2 của tháng 5' }),
  C('thieu-nhi', 'Quốc tế Thiếu nhi 1/6', { loai: 'duong', ngay: '06-01' }, { chuDe: 'thieu-nhi', uuTien: 30, dai: '🎈 Chúc mừng ngày Quốc tế Thiếu nhi 1/6 – chúc các bé luôn vui khoẻ, mau lớn!', moTa: 'Bóng bay, màu sắc vui tươi' }),
  C('ngay-cua-cha', 'Ngày của Cha', { loai: 'quytac', ma: 'ngay-cua-cha' }, { chuDe: 'am-ap', uuTien: 30, dai: '👔 Ngày của Cha – gửi lời cảm ơn tới những người bố tuyệt vời', moTa: 'Chủ nhật thứ 3 của tháng 6' }),
  C('tuu-truong', 'Mùa tựu trường', { loai: 'duong', ngay: '08-01' }, { chuDe: 'tuu-truong', uuTien: 5, denNgay: '09-10', dai: '🎒 Mùa tựu trường – chuẩn bị bữa sáng đủ chất cho cả nhà vào năm học mới', moTa: 'Từ 01/8 đến 10/9 (sửa được)' }),
  C('quoc-khanh', 'Quốc khánh 2/9', { loai: 'duong', ngay: '09-02' }, { chuDe: 'trang-trong', uuTien: 50, dai: '🇻🇳 Chào mừng Quốc khánh 2/9 – chúc cả nhà kỳ nghỉ lễ vui vẻ, bình an', moTa: 'Đỏ, vàng, trang trọng' }),
  C('trung-thu', 'Tết Trung Thu', { loai: 'am', thang: 8, ngay: 15 }, { chuDe: 'trung-thu', uuTien: 60, dai: '🏮 Trung Thu đoàn viên – chúc các bé một mùa trăng thật vui, cả nhà sum vầy', moTa: 'Rằm tháng 8 âm lịch: trăng, đèn lồng' }),
  C('phu-nu-viet-nam', 'Ngày Phụ nữ Việt Nam 20/10', { loai: 'duong', ngay: '10-20' }, { chuDe: 'hoa-hong', uuTien: 60, dai: '🌷 Chào mừng 20/10 – {shop} chúc chị em luôn xinh đẹp, hạnh phúc', moTa: 'Hoa, quà tặng, lời chúc' }),
  C('halloween', 'Halloween', { loai: 'duong', ngay: '10-31' }, { chuDe: 'halloween', uuTien: 20, dai: '🎃 Happy Halloween – bé vui hết nấc, mẹ yên tâm với đồ ăn vặt chọn lọc', moTa: 'Bí ngô, dơi, ma vui nhộn' }),
  C('sale-11-11', 'Mùa mua sắm 11.11', { loai: 'duong', ngay: '11-11' }, { chuDe: 'sale', uuTien: 30, dai: '🛍️ Mùa mua sắm 11.11 – xem các ưu đãi đang có trên web', nut: 'Xem ưu đãi', link: '/san-pham', moTa: 'Mua sắm (chỉ trang trí, không đổi giá)' }),
  C('nha-giao', 'Ngày Nhà giáo Việt Nam 20/11', { loai: 'duong', ngay: '11-20' }, { chuDe: 'tri-an', uuTien: 40, dai: '📚 Tri ân thầy cô nhân ngày Nhà giáo Việt Nam 20/11', moTa: 'Hoa, sách, lời tri ân' }),
  C('black-friday', 'Black Friday & Cyber Monday', { loai: 'quytac', ma: 'black-friday' }, { chuDe: 'sale-den', soNgay: 4, uuTien: 35, dai: '🏷️ Black Friday – Cyber Monday: xem các ưu đãi cuối tháng 11', nut: 'Xem ưu đãi', link: '/san-pham', moTa: 'Thứ Sáu sau Lễ Tạ ơn → Cyber Monday' }),
  C('sale-12-12', 'Mùa mua sắm 12.12', { loai: 'duong', ngay: '12-12' }, { chuDe: 'sale', uuTien: 30, dai: '🛍️ Mùa mua sắm 12.12 – ưu đãi cuối năm cho cả nhà', nut: 'Xem ưu đãi', link: '/san-pham', moTa: 'Ngày đôi cuối năm' }),
  C('giang-sinh', 'Giáng sinh', { loai: 'duong', ngay: '12-24' }, { chuDe: 'giang-sinh', soNgay: 2, uuTien: 50, dai: '🎄 Merry Christmas – {shop} chúc cả nhà Giáng sinh an lành, ấm áp', moTa: '24–25/12: cây thông, tuyết nhẹ' }),
] };
