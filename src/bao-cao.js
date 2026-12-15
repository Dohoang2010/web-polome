// Nối gói 10 "Thống kê bán hàng – Thành viên" (modules/bao-cao) với Polome.
// Dùng: Tổng quan, Nguồn khách, Thành viên (hạng chỉ để xem). Phần Đơn hàng của gói KHÔNG dùng – Polome đã có trang Đơn hàng.
// Chi tiêu khách mua trước đây (CRM đẩy sang qua /api/crm/customers) được cộng vào Thành viên như các "đơn cũ" (ngày 01/01/2000, không vào doanh thu kỳ).
const { createAdminReports, createJsonStore } = require('../modules/bao-cao/server/index.js');
const { all, get } = require('./db');
const { dataFile } = require('./util');

const STATUS = { pending: 'pending', confirmed: 'confirmed', shipping: 'shipping', done: 'delivered', cancelled: 'cancelled' };
const ms = s => new Date(String(s).replace(' ', 'T') + '+07:00').getTime();

// Ưu đãi của đơn (cột promo) → tên chương trình cho "Chương trình ra đơn" + đơn có quà
function promoOf(raw) {
  let p; try { p = JSON.parse(raw || '{}') || {}; } catch { p = {}; }
  const out = [];
  if (p.ctkm && p.ctkm.name) out.push(p.ctkm.name);
  if (Array.isArray(p.flash) && p.flash.length) out.push('Flash sale');
  if (Array.isArray(p.combos) && p.combos.length) out.push('Combo');
  if (p.gift) out.push('Quà tặng');
  if (p.loyalty && p.loyalty.discount) out.push(p.loyalty.voucher ? 'Voucher ' + p.loyalty.voucher : 'Điểm / giới thiệu');
  return { promotions: out, hasGift: !!p.gift || !!(p.ctkm && Array.isArray(p.ctkm.gifts) && p.ctkm.gifts.length) };
}

function listOrders() {
  const items = new Map();
  for (const i of all('SELECT order_id, product_id, name, qty, price FROM order_items')) {
    if (!items.has(i.order_id)) items.set(i.order_id, []);
    items.get(i.order_id).push({ productId: i.product_id, name: i.name, qty: i.qty, price: i.price });
  }
  const orders = all('SELECT * FROM orders').map(o => ({
    code: o.code, createdAt: ms(o.created_at), status: STATUS[o.status] || 'pending',
    customer: { name: o.name, phone: o.phone, email: o.email, userId: o.customer_id ? String(o.customer_id) : '' },
    address: [o.address, o.province].filter(Boolean).join(', '), items: items.get(o.id) || [],
    subtotal: o.subtotal, discount: o.discount, shipping: o.shipping, total: o.total, payment: (o.payment || 'cod').toUpperCase(), coupon: o.coupon, note: o.note,
    ...promoOf(o.promo),
  }));
  // Đơn mua trước đây do CRM báo (chỉ để tính chi tiêu / hạng thành viên)
  for (const c of all('SELECT * FROM crm_customers WHERE spent > 0')) {
    const n = Math.max(1, c.orders || 1);
    for (let k = 0; k < n; k++) orders.push({ code: `CRM-${c.phone}-${k + 1}`, createdAt: Date.UTC(2000, 0, 1) + k, status: 'delivered',
      customer: { name: c.name, phone: c.phone, email: c.email }, address: c.address, items: [],
      subtotal: Math.round(c.spent / n), discount: 0, shipping: 0, total: Math.round(c.spent / n), payment: 'CRM', note: 'Mua trước đây (theo CRM)' });
  }
  return orders;
}

const reports = createAdminReports({
  store: createJsonStore(dataFile('bao-cao')),
  hooks: {
    listOrders: async () => listOrders(),
    getOrder: async code => listOrders().find(o => o.code === code) || null,
    listCustomers: async () => all('SELECT id, phone, name, email, address, created_at, password FROM customers')
      .map(c => ({ id: c.id, phone: c.phone, name: c.name, email: c.email, address: c.address, createdAt: c.password ? ms(c.created_at) : null })).filter(c => c.createdAt),
    // Yêu cầu "Gọi lại cho tôi" (gói cskh) trong kỳ – thẻ "Gọi lại" ở Tổng quan
    countCallbacks: async (since, until) => (await require('./cskh').store.listCallbacks({})).filter(c => c.createdAt >= since && c.createdAt < until).length,
    listProducts: async () => all('SELECT id, slug, name, price, stock, active FROM products').map(p => ({ id: p.id, slug: p.slug, name: p.name, price: p.price, stock: p.stock, hidden: !p.active })),
  },
});
module.exports = reports;
