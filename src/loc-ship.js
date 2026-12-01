// Nối gói 04 "Lọc theo tuổi – Địa chỉ 2 cấp – Phí ship" (modules/loc-ship) với Polome.
// Phí ship do gói này tính (Admin › Phí ship & nhãn lọc). Lần đầu chạy: giữ đúng cách tính cũ của Polome
// (đồng giá theo Cài đặt, freeship theo Cài đặt, chưa bật hoả tốc, chưa tính theo cân nặng / vùng).
const { createLocShip, createJsonStore } = require('../modules/loc-ship/server/index.js');
const { all, settings } = require('./db');
const { dataFile } = require('./util');

const store = createJsonStore(dataFile('loc-ship'));
const loc = createLocShip({
  store,
  hooks: {
    listProducts: async () => all('SELECT id, slug, name, price, variants, active, brand FROM products')
      .map(p => ({ id: p.id, slug: p.slug, name: p.name, price: p.price, hidden: !p.active, category: '', variants: JSON.parse(p.variants || '[]').map(v => ({ name: v.label, price: v.price })) })),
  },
});

const ready = store.getConfig().then(c => {
  if (c) return;
  const s = settings(), fee = Number(s.ship_fee) || 30000, zero = { base: 0, per500: 0, per500Heavy: 0 };
  return store.saveConfig({ freeshipFrom: Number(s.freeship_min) || 0, homeFixedFee: fee, minFee: fee, rates: { noiTinh: zero, noiVung: zero, lienVung: zero }, express: { enabled: false } });
});
loc.config = async () => { await ready; return loc.service.getShipConfig(); };

module.exports = loc;
