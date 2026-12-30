// Ảnh người dùng thật gắn vào khối chương trình (chủ shop yêu cầu 30/12/2026). Ảnh ở public/img/nguoi-dung, lấy từ bộ ảnh Hương Chất Kids:
// mỗi ảnh chỉ gắn với đúng sản phẩm người trong ảnh đang cầm. Khối chưa có ảnh thật thì để trống, KHÔNG dùng ảnh minh hoạ thay.
// Thêm ảnh mới: bỏ file .webp 480×640 vào thư mục trên rồi thêm 1 dòng [tên file, tên người] ở đây.
const { KOC } = require('./landing');
const A = (ten, chu, them) => ({ src: `/img/nguoi-dung/${ten}.webp`, ten: chu || '', ...them });
const LOTTE = { tua: 'Hot mom tin dùng', anh: [A('hoa-minzy', 'Hoà Minzy'), A('dong-nhi', 'Đông Nhi'), A('salim', 'Salim'), A('thuy-tien', 'Thủy Tiên'), A('phan-minh-huyen', 'Phan Minh Huyền')] };
const BE_LOTTE = { tua: 'Các bé đang uống Lotte', anh: ['16', '11', '03', '07', '01'].map(x => A('be-lotte-' + x)) };
const CANXI = { tua: 'Gia đình đã dùng', anh: [A('nha-oc-thanh-van', 'Gia đình Ốc Thanh Vân', { rong: true }), ...['hop-mo', '06', '08', '02'].map(x => A('khach-canxi-' + x))] };
const FUWA = { tua: 'Người nổi tiếng tin dùng', anh: [A('phuong-oanh', 'Phương Oanh'), A('manh-truong', 'Mạnh Trường'), A('phuong-pham', 'Phương Phạm')] };
const MIEN = { tua: `${KOC.length} kênh ẩm thực đã ăn thử`, anh: KOC.map(([img, ten, kenh, id]) => ({ src: `/img/koc/${img}.webp`, ten, link: `https://www.tiktok.com/@${kenh}/video/${id}` })) };

// Chọn theo sản phẩm đầu tiên của khối → khối đổi tên, đổi ngày vẫn đúng ảnh
function anhThat(b) {
  const p = b.products[0]; if (!p) return null;
  const ten = `${p.name} ${p.short_desc || ''}`;
  if (p.priority >= 100) return MIEN;
  if (b.id === 'lotte-date') return BE_LOTTE;
  if (/váng sữa/i.test(ten)) return CANXI;
  if (/fuwa/i.test(ten)) return FUWA;
  return /lotte/i.test(ten) && /nước ép/i.test(ten) ? LOTTE : null;
}
module.exports = { anhThat };
