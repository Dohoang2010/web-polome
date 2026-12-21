// Nối gói 08 "Đánh giá – Chat – Gọi lại" (modules/cskh) với Polome.
// Đánh giá sản phẩm, "Gọi lại cho tôi", chat với shop (tin chat nối sang CRM qua src/chat-crm.js).
// Chỉ ảnh đánh giá được tải lên.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createCskh, createJsonStore, configFromEnv, secretsFromEnv } = require('../modules/cskh/server/index.js');
const { all, get, settings } = require('./db');
const { dataFile, imgV } = require('./util');
const { STATUS, quoteFull } = require('./shop');

const UP = path.join(__dirname, '..', 'public', 'uploads', 'danh-gia');

// Mỗi tin chat mới → đẩy sang CRM (src/chat-crm.js)
const store = createJsonStore(dataFile('cskh'));
const insert = store.insertMessage;
store.insertMessage = async m => { const r = await insert(m); require('./chat-crm').push(r); return r; };

// Đơn hàng để khách gửi vào chat
const donChat = o => o && { code: o.code, total: o.total, status: STATUS[o.status] || o.status, date: String(o.created_at).slice(0, 10).split('-').reverse().join('/'),
  summary: all('SELECT name, variant, qty FROM order_items WHERE order_id = ?', o.id).map(i => `${i.name}${i.variant ? ' (' + i.variant + ')' : ''} x${i.qty}`).join(', ') };

module.exports = createCskh({
  store,
  config: { ...configFromEnv(process.env), shopName: settings().name, hotline: settings().hotline },
  secrets: secretsFromEnv(process.env),
  hooks: {
    listProducts: async () => all('SELECT id, name, slug, price, images, active FROM products')
      .map(p => ({ id: p.id, name: p.name, slug: p.slug, price: p.price, image: imgV(JSON.parse(p.images || '[]')[0] || ''), hidden: !p.active })),
    // Đã mua = có đơn không huỷ (cùng tài khoản hoặc cùng SĐT) chứa sản phẩm
    hasPurchased: async ({ user, productId }) => !!get(`SELECT 1 FROM orders o JOIN order_items i ON i.order_id = o.id
      WHERE i.product_id = ? AND o.status != 'cancelled' AND (o.customer_id = ? OR o.phone = ?) LIMIT 1`, Number(productId), user.id, user.phone || ''),
    listMyOrders: async u => all('SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC LIMIT 200', u.id).map(donChat),
    findOrder: async (code, phone) => donChat(get('SELECT * FROM orders WHERE code = ? AND phone = ?', code.trim().toUpperCase(), phone)),
    quoteCart: async (b, user) => { // tạm tính, chưa gồm phí ship (chưa biết khách ở tỉnh nào)
      const q = await quoteFull(b, user);
      return { discount: q.discount, total: Math.max(0, q.subtotal - q.discount), lines: q.lines.map(l => ({ ...l, url: '/san-pham/' + l.slug })) };
    },
    saveUpload: async ({ buffer, ext, purpose }) => {
      if (purpose !== 'review') throw new Error('Chưa bật tải tệp cho chat');
      fs.mkdirSync(UP, { recursive: true });
      const name = Date.now().toString(36) + crypto.randomBytes(4).toString('hex') + '.' + String(ext).replace(/[^a-z0-9]/gi, '');
      fs.writeFileSync(path.join(UP, name), buffer);
      return { url: '/uploads/danh-gia/' + name };
    },
  },
});
module.exports.store = store;
