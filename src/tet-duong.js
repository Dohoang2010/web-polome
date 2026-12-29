// Tab Tết Dương lịch (29/12/2026): https://polome.vn/tet-duong-lich – đếm ngược tới hết 01/01/2027.
// TỰ liệt kê chương trình đang chạy và sắp mở (tới hết 1/1) cài trong quản trị: thêm chương trình mới là trang tự hiện, không phải sửa ở đây.
// Không có luật giá riêng: giá / quà do máy chủ tính lúc vào giỏ. Hết 1/1 tab, dải đếm ngược và trang tự tắt (301 sang trang giảm giá).
const express = require('express');
const ev = require('./su-kien-1212');
const ctkm = require('./ctkm');
const noel = require('./noel');
const shop = require('./shop');
const { all } = require('./db');
const { money } = require('./util');

const URL = '/tet-duong-lich';
const NGAY = '2027-01-01'; // ngày cuối của tab
const END = Date.parse(NGAY + 'T23:59:59+07:00');
const dangMo = (now = Date.now()) => (now <= END ? new Date(END).toISOString() : '');

// { dang: chương trình chạy lúc này, sap: chương trình sẽ mở từ giờ tới hết 1/1 }
async function khoi(now = Date.now()) {
  const dang = await ev.blocks(now, { s: now, e: now, ngaySale: false });
  const homNay = new Date(now + 7 * 36e5).toISOString().slice(0, 10);
  const r = ctkm.raw(), dot = r.on && r.dot && r.dot.from > homNay && r.dot.from <= NGAY ? { ...r, ...r.dot } : null;
  const co = new Set(dang.map(b => b.id));
  const sap = (await ev.blocks(now, { s: now, e: END, ngaySale: false, ctkm: dot })).filter(b => b.id && !co.has(b.id));
  return { dang: [...dang, ...noel.chan().map(b => ({ ...b, tag: 'Chăn ấm mùa đông' }))], sap };
}

// Miến gà (sản phẩm chủ lực): luôn có 1 thẻ giá thường ở đầu nhóm đồ ăn, không gắn ưu đãi
function mien() {
  return all('SELECT p.*, c.slug cat_slug, c.name cat_name FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.active = 1 AND p.stock > 0 ORDER BY p.priority DESC, p.id LIMIT 1').map(shop.prep).map(p => ({
    id: 'mien', icon: '🍜', tag: 'Món chủ lực', title: p.short_desc || p.name, head: money(p.variants.length ? p.variants[0].price : p.price) + (p.variants.length ? '/' + (/^\d+\s+(\S+)/.exec(p.variants[0].label) || [, 'sản phẩm'])[1] : ''),
    lines: [p.deal ? `Mua ${p.deal.n} ${p.deal.unit}: chỉ ${money(p.deal.each)}/${p.deal.unit}` : '', 'Kiểm tra hàng rồi mới trả tiền'].filter(Boolean), products: [{ ...p, minPrice: p.variants.length ? p.variants[0].price : p.price, motGia: true }] })); // giá khớp với giá lớn trên thẻ
}

// Chia chương trình theo danh mục của sản phẩm đầu tiên; miến đứng đầu, rồi tới hàng cho bé, đồ ăn khác (chủ shop chọn thứ tự này), quà theo giá trị đơn đứng cuối
const NHOM = [['mien', '🍜', 'Miến gà'], ['cho-be', '🍼', 'Cho bé'], ['food', '🍘', 'Đồ ăn'], ['my-pham', '💄', 'Mỹ phẩm'], ['thoi-trang', '🧣', 'Chăn ấm & thời trang'], ['khac', '🎁', 'Ưu đãi khác']];
function chiaNhom(dang) {
  const ds = [...(dang.some(b => b.products.some(p => p.priority >= 100)) ? [] : mien()), ...dang];
  const cua = b => { const p = b.products[0] || {}, s = (p.priority >= 100 ? 'mien' : p.cat_slug) || (b.id === 'chan' ? 'thoi-trang' : ''); return NHOM.some(n => n[0] === s) ? s : 'khac'; };
  return NHOM.map(([id, icon, ten]) => ({ id: 'uu-dai-' + id, icon, ten, blocks: ds.filter(b => cua(b) === id) })).filter(g => g.blocks.length);
}

const SU = { URL, END, ck: 'vtet27', han: 12 * 36e5 }; // vào trang chủ → đưa sang tab này, mỗi khách 1 lần trong 12 giờ

const router = express.Router();
router.get('/1-1', (req, res) => res.redirect(302, URL));
router.get(URL, async (req, res, next) => {
  try {
    const now = Date.now();
    if (ev.hetHan(req, res, now, END)) return;
    const { dang, sap } = await khoi(now);
    res.render('tet-duong', { title: 'Ưu đãi Tết Dương lịch 2027', desc: 'Ưu đãi Tết Dương lịch 1/1 tại Polome: tổng hợp quà tặng và giảm giá đang chạy – đồ ăn, đồ cho bé, mỹ phẩm, chăn ấm.',
      end: dangMo(now), nhom: chiaNhom(dang), sap, extraCss: ['/css/tet-duong.css?v=7'] });
  } catch (e) { next(e); }
});

module.exports = { router, dangMo, khoi, chiaNhom, URL, END, SU };
