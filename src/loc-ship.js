// Nối gói 04 "Lọc theo tuổi – Địa chỉ 2 cấp – Phí ship" (modules/loc-ship) với Polome.
// Phí ship do gói này tính (Admin › Phí ship & nhãn lọc). Lần đầu chạy: giữ đúng cách tính cũ của Polome
// Từ 17/12/2026 (chủ shop): như Nhanh.vn – tối thiểu 30.000đ/đơn rồi tính theo cân (cân thật hoặc quy đổi theo kích thước),
// Hà Nội cũng theo cân, KHÔNG freeship. Cấu hình đang lưu được đổi bằng scripts/ship-theo-can.js.
const { createLocShip, createJsonStore } = require('../modules/loc-ship/server/index.js');
const { all, settings } = require('./db');
const { dataFile } = require('./util');

const store = createJsonStore(dataFile('loc-ship'));
const SHIP_THEO_CAN = { freeshipFrom: 0, homeFixedFee: 0, minFee: 30000, express: { enabled: false } }; // bảng giá theo cân = mặc định GHN của gói 04
const loc = createLocShip({
  store,
  hooks: {
    listProducts: async () => all('SELECT id, slug, name, price, variants, active, brand FROM products')
      .map(p => ({ id: p.id, slug: p.slug, name: p.name, price: p.price, hidden: !p.active, category: '', variants: JSON.parse(p.variants || '[]').map(v => ({ name: v.label, price: v.price })) })),
  },
});

const ready = store.getConfig().then(c => {
  if (c) return;
  return store.saveConfig(SHIP_THEO_CAN);
});
loc.config = async () => { await ready; return loc.service.getShipConfig(); };

loc.SHIP_THEO_CAN = SHIP_THEO_CAN;
module.exports = loc;
