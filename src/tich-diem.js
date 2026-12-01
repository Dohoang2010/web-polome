// Nối gói 07 "Điểm danh – Giới thiệu bạn bè – Ví điểm / voucher" (modules/tich-diem) với Polome.
// Lần đầu chạy: cả 2 chương trình đều TẮT (chủ shop bật ở Admin › Điểm danh & Voucher / Giới thiệu & điểm sau khi chốt mức thưởng).
const fs = require('fs');
const path = require('path');
const { createLoyalty, configFromEnv, DEFAULT_CHECKIN, DEFAULT_REFERRAL, createJsonStore } = require('../modules/tich-diem/server/index.js');
const { all, get, settings } = require('./db');
const { dataFile } = require('./util');

const store = createJsonStore(dataFile('tich-diem'));
const loyal = createLoyalty({
  store,
  ...configFromEnv(process.env), siteUrl: process.env.SITE_URL || 'http://160.250.4.124', shopName: settings().name,
  hooks: {
    findCustomer: async phone => {
      const u = get('SELECT name, email, password FROM customers WHERE phone = ?', phone);
      const n = get("SELECT COUNT(*) n FROM orders WHERE phone = ? AND status != 'cancelled'", phone).n;
      return u || n ? { exists: !!(u && u.password), name: (u && u.name) || '', email: (u && u.email) || '', blocked: false, orderCount: n } : null;
    },
    customerNames: async phones => Object.fromEntries(all(`SELECT phone, name FROM customers WHERE phone IN (${phones.map(() => '?').join(',') || "''"})`, ...phones).map(c => [c.phone, c.name])),
  },
});
loyal.ready = (async () => {
  if (!(await store.getConfig('checkin'))) await store.saveConfig('checkin', { ...DEFAULT_CHECKIN, bat: false });
  if (!(await store.getConfig('referral'))) await store.saveConfig('referral', { ...DEFAULT_REFERRAL, bat: false });
})();

// 4 trang khách của gói, bọc header / footer Polome: lấy <main>, CSS và script của trang gốc
const PUB = path.join(__dirname, '..', 'modules', 'tich-diem', 'public');
loyal.pagePart = file => {
  const h = fs.readFileSync(path.join(PUB, file), 'utf8');
  const pick = re => (h.match(re) || [])[0] || '';
  return {
    title: (h.match(/<title>([^<|]+)/) || [])[1]?.trim() || '',
    head: (h.match(/<link rel="stylesheet" href="\/tich-diem[^>]+>/g) || []).join('\n'),
    body: pick(/<main[\s\S]*<\/main>/).replace(/^<main class="td-wrap"/, '<main class="td-wrap td-in-polome"') + '\n' + (h.match(/<script src="\/tich-diem[^>]+><\/script>/g) || []).join('\n'),
  };
};
module.exports = loyal;
