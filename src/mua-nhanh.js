// Nối gói 05 "Mua nhanh – VietQR – Mua lại – Đơn mất mạng tự gửi lại" (modules/mua-nhanh) với Polome.
// Tài khoản nhận chuyển khoản nhập ở Admin › Cài đặt cửa hàng; chưa nhập thì lựa chọn chuyển khoản tự ẩn (chỉ COD).
const { createMuaNhanh, createJsonStore } = require('../modules/mua-nhanh/server/index.js');
const { all, get, settings } = require('./db');
const { dataFile } = require('./util');
const shop = require('./shop');

const store = createJsonStore(dataFile('mua-nhanh'));
const STATUS = { cancelled: 'cancelled', done: 'delivered' };
let inst = null;
const envFromSettings = () => {
  const s = settings();
  return { ...process.env, POLOME_PAY_BANK_BIN: s.pay_bank_bin || '', POLOME_PAY_BANK_ACCOUNT: s.pay_bank_account || '', POLOME_PAY_BANK_HOLDER: s.pay_bank_holder || '',
    POLOME_PAY_BANK_NAME: s.pay_bank_name || '', POLOME_PAY_HOTLINE: s.hotline || '', POLOME_PAY_SHOP_NAME: s.name || 'Polome' };
};
function build() {
  return createMuaNhanh({
    store, env: envFromSettings(),
    hooks: {
      createOrder: (req, body) => require('./routes-shop').placeOrder(req, body),
      getOrder: async code => {
        const o = get('SELECT * FROM orders WHERE code = ?', String(code || '').toUpperCase());
        return o && { code: o.code, phone: o.phone, name: o.name, total: o.total, payment: o.payment, paid: !!o.paid_at, status: STATUS[o.status] || o.status };
      },
      getProduct: async id => {
        const p = shop.prep(get('SELECT * FROM products WHERE id = ?', Number(id))); if (!p) return null;
        return { id: p.id, name: p.short_desc || p.name, slug: p.slug, image: p.image, price: p.price, oldPrice: p.old_price || 0, stock: p.stock, hidden: !p.active, preorder: !!p.preorder,
          variants: p.variants.map(v => ({ label: v.label, price: v.price, oldPrice: v.old_price || 0, stock: v.oos ? 0 : p.stock, image: v.image || '' })) };
      },
      listOrdersByUser: async (user, { limit = 5 } = {}) => all('SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC LIMIT ?', user.id, limit).map(o => ({
        code: o.code, createdAt: new Date(o.created_at.replace(' ', 'T') + '+07:00').toISOString(), status: STATUS[o.status] || o.status, total: o.total,
        items: all('SELECT i.product_id, i.variant, i.qty, p.variants FROM order_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.order_id = ?', o.id)
          .map(i => ({ id: i.product_id, v: Math.max(0, JSON.parse(i.variants || '[]').findIndex(v => v.label === i.variant)), q: i.qty })),
      })),
      findOrderByClientId: async id => { const o = get('SELECT code, total, phone FROM orders WHERE client_order_id = ?', String(id)); return o && { code: o.code, total: o.total, url: `/don-hang/${o.code}?sdt=${o.phone}` }; },
    },
  });
}
module.exports = { get: () => inst || (inst = build()), rebuild: () => { inst = build(); } };
