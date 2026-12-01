// Nối gói Đối tác (modules/doi-tac) với Polome: kho SQLite chung shop.db, danh sách sản phẩm, trạng thái đơn.
const { createAffiliate, DEFAULT_CONFIG } = require('../modules/doi-tac/server/index.js');
const { createSqliteStore } = require('../modules/doi-tac/server/store-sqlite.js');
const { db, all } = require('./db');

const store = createSqliteStore(db);
const aff = createAffiliate({
  store,
  siteUrl: process.env.SITE_URL || 'http://160.250.4.124',
  hooks: {
    shopName: 'Polome',
    listProducts: async () => all('SELECT p.id, p.name, p.slug, p.price, p.images, p.active, c.slug cat FROM products p LEFT JOIN categories c ON c.id = p.category_id')
      .map(p => ({ id: p.id, name: p.name, slug: p.slug, price: p.price, category: p.cat || '', image: (JSON.parse(p.images || '[]')[0]) || '', hidden: !p.active })),
  },
});

// Lần đầu: TẮT chương trình cho tới khi chủ shop chốt % hoa hồng (bật trong Quản trị › Đối tác › Cấu hình)
store.getConfig().then(c => { if (!c) return store.saveConfig({ ...DEFAULT_CONFIG, enabled: false }); });

// Trạng thái đơn Polome → mã của gói
const MAP = { done: 'delivered', cancelled: 'cancelled' };
aff.statusChanged = (code, status) => MAP[status] && aff.orderStatusChanged(code, MAP[status]);

module.exports = aff;
