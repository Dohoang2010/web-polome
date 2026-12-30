// Nối gói 14 "Mua kèm tiết kiệm – Sản phẩm tương tự" (modules/mua-kem) với Polome.
// Nhãn độ tuổi / nhu cầu / nhóm hàng lấy từ gói 04 (modules/loc-ship/data/san-pham-meta.json).
const { createMuaKem, createJsonStore } = require('../modules/mua-kem/server/index.js');
const { all } = require('./db');
const { prep } = require('./shop');
const { dataFile, imgNho } = require('./util');

const listProducts = async () => all('SELECT * FROM products').map(prep).map(p => ({
  id: p.id, slug: p.slug, name: p.short_desc || p.name, image: imgNho(p.image), price: p.price, compareAt: p.old_price,
  stock: p.stock, hidden: !p.active, sold: p.sold, ban: p.ban, category: '', cat: p.category_id, tag: require('./card-tag')(p.slug), // '' → dùng nhóm hàng chi tiết trong file nhãn (sữa, vitamin…)
  variants: p.variants.map(v => ({ label: v.label, price: v.price, compareAt: v.old_price, oos: !!v.oos })),
}));

module.exports = createMuaKem({ store: createJsonStore(dataFile('mua-kem')), hooks: { listProducts } });
