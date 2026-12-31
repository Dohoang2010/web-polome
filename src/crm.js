// CỔNG KẾT NỐI CRM – chuẩn chung, chưa gắn với CRM cụ thể nào. Tài liệu cho bên CRM: docs/CRM-API.md
// 1. API (CRM tự lấy dữ liệu): /api/crm/* – cần khoá API (Admin › Kết nối CRM). Chưa tạo khoá = cổng đóng.
// 2. Webhook (web tự báo CRM): đơn mới, đổi trạng thái, sửa thông tin, xoá đơn → POST JSON tới địa chỉ CRM, có chữ ký HMAC.
const crypto = require('crypto');
const fs = require('fs');
const express = require('express');
const { all, get, run, settings } = require('./db');
const { dataFile, int } = require('./util');

const FILE = dataFile('crm');
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return {}; } };
const save = c => fs.writeFileSync(FILE, JSON.stringify(c, null, 1));
const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const rand = () => crypto.randomBytes(24).toString('base64url');

// Đơn hàng dạng gửi cho CRM
function orderJson(o) {
  if (!o) return null;
  const promo = JSON.parse(o.promo || '{}');
  return {
    code: o.code, status: o.status, created_at: o.created_at, updated_at: o.updated_at,
    customer: { name: o.name, phone: o.phone, email: o.email, customer_id: o.customer_id },
    shipping_address: { province: o.province, address: o.address },
    note: o.note, admin_note: o.admin_note, payment: o.payment,
    subtotal: o.subtotal, discount: o.discount, shipping: o.shipping, total: o.total, coupon: o.coupon,
    gift: promo.gift ? promo.gift.text || '' : '',
    items: all('SELECT i.product_id, p.sku, i.name, i.variant, i.price, i.qty FROM order_items i LEFT JOIN products p ON p.id = i.product_id WHERE i.order_id = ? ORDER BY i.id', o.id)
      .map(i => { const g = (promo.goc || []).find(x => x.id === i.product_id && x.variant === i.variant); return { ...i, list_price: g && g.gia > i.price ? g.gia : i.price }; }), // list_price = giá trước giảm
    history: all('SELECT status, note, by_user, created_at FROM order_logs WHERE order_id = ? ORDER BY id', o.id),
  };
}
const orderByCode = code => get('SELECT * FROM orders WHERE code = ?', String(code || '').toUpperCase());

// ----- Webhook: gửi lại 3 lần nếu lỗi (sau 5 giây, 1 phút, 10 phút) -----
async function send(event, payload, attempt = 0) {
  const c = load(); if (!c.webhook) return;
  const body = JSON.stringify({ event, at: new Date().toISOString(), ...payload });
  let ok = false, status = 0;
  try {
    const r = await fetch(c.webhook, { method: 'POST', body, signal: AbortSignal.timeout(8000), headers: {
      'content-type': 'application/json', 'x-polome-event': event,
      'x-polome-signature': 'sha256=' + crypto.createHmac('sha256', c.secret || '').update(body).digest('hex') } });
    status = r.status; ok = r.ok;
  } catch { status = 0; }
  const cur = load(); cur.last = { at: new Date().toISOString(), event, code: payload.order ? payload.order.code : payload.code || '', ok, status, attempt: attempt + 1 }; save(cur);
  if (!ok && attempt < 3) setTimeout(() => send(event, payload, attempt + 1), [5e3, 60e3, 600e3][attempt]).unref();
}
/** Gọi khi đơn thay đổi. event: order.created | order.status | order.updated | order.deleted */
function notify(event, code) {
  if (!load().webhook) return;
  const payload = event === 'order.deleted' ? { code } : { order: orderJson(orderByCode(code)) };
  send(event, payload).catch(() => {});
}

// ----- API cho CRM -----
const api = express.Router();
api.use((req, res, next) => {
  const c = load();
  if (!c.keyHash) return res.status(503).json({ ok: false, error: 'Cổng CRM chưa bật' });
  const key = String(req.get('x-api-key') || (req.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  const a = Buffer.from(sha(key)), b = Buffer.from(c.keyHash);
  if (!key || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ ok: false, error: 'Sai khoá API' });
  res.set('Cache-Control', 'no-store');
  next();
});
// Đơn thay đổi từ mốc `since` (theo updated_at, giờ VN "YYYY-MM-DD HH:MM:SS"). CRM lưu `next` để lần sau lấy tiếp.
api.get('/orders', (req, res) => {
  const since = String(req.query.since || '1970-01-01 00:00:00'), limit = Math.min(500, Math.max(1, int(req.query.limit, 100)));
  const w = ['updated_at > ?'], a = [since];
  if (req.query.status) { w.push('status = ?'); a.push(String(req.query.status)); }
  const rows = all(`SELECT * FROM orders WHERE ${w.join(' AND ')} ORDER BY updated_at, id LIMIT ?`, ...a, limit);
  res.json({ ok: true, count: rows.length, next: rows.length ? rows[rows.length - 1].updated_at : since, orders: rows.map(orderJson) });
});
api.get('/orders/:code', (req, res) => {
  const o = orderByCode(req.params.code);
  o ? res.json({ ok: true, order: orderJson(o) }) : res.status(404).json({ ok: false, error: 'Không có đơn này' });
});
// CRM cập nhật trạng thái đơn (vd đã giao, đã huỷ). Không gửi lại webhook cho chính CRM.
api.post('/orders/:code/status', (req, res) => {
  const o = orderByCode(req.params.code); if (!o) return res.status(404).json({ ok: false, error: 'Không có đơn này' });
  try { require('./shop').setOrderStatus(o.id, String(req.body.status || ''), String(req.body.note || '').slice(0, 500), 'CRM'); }
  catch (e) { return res.status(400).json({ ok: false, error: e.message }); }
  res.json({ ok: true, order: orderJson(orderByCode(o.code)) });
});
api.get('/customers', (req, res) => {
  const since = String(req.query.since || '1970-01-01 00:00:00'), limit = Math.min(500, Math.max(1, int(req.query.limit, 100)));
  const rows = all(`SELECT c.id, c.name, c.phone, c.email, c.address, c.province, c.created_at,
    (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id AND o.status != 'cancelled') orders,
    (SELECT COALESCE(SUM(total), 0) FROM orders o WHERE o.customer_id = c.id AND o.status != 'cancelled') spent
    FROM customers c WHERE c.created_at > ? ORDER BY c.created_at, c.id LIMIT ?`, since, limit);
  res.json({ ok: true, count: rows.length, next: rows.length ? rows[rows.length - 1].created_at : since, customers: rows });
});
// CRM đẩy khách hàng (kể cả chi tiêu / số đơn mua trước khi có web) → cộng vào Thành viên & hạng
api.post('/customers', (req, res) => {
  const list = Array.isArray(req.body.customers) ? req.body.customers : [req.body];
  let n = 0; const bad = [];
  for (const c of list.slice(0, 1000)) {
    const phone = String(c.phone || '').replace(/\D/g, '').replace(/^84(?=\d{9}$)/, '0');
    if (!/^0\d{9}$/.test(phone)) { bad.push(c.phone); continue; }
    run(`INSERT INTO crm_customers (phone, name, email, address, spent, orders, note) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(phone) DO UPDATE SET name = excluded.name, email = excluded.email, address = excluded.address, spent = excluded.spent, orders = excluded.orders, note = excluded.note, updated_at = datetime('now','localtime')`,
      phone, String(c.name || '').slice(0, 100), String(c.email || '').slice(0, 100), String(c.address || '').slice(0, 300),
      Math.max(0, Math.round(Number(c.spent) || 0)), Math.max(0, Math.round(Number(c.orders) || 0)), String(c.note || '').slice(0, 300));
    n++;
  }
  res.json({ ok: true, saved: n, invalid_phones: bad });
});
// ?day-du=1: thêm nội dung giới thiệu (CRM nhập vào Kho kiến thức AI dưới dạng nháp)
api.get('/products', (req, res) => {
  const them = req.query['day-du'] === '1' ? ', short_desc, brand, origin, unit, ages, needs, description, highlights, usage, responsible' : '';
  res.json({ ok: true, products: all(`SELECT id, sku, name, slug, price, stock, sold, active, variants${them} FROM products ORDER BY id`)
    .map(p => ({ ...p, active: !!p.active, variants: JSON.parse(p.variants || '[]').map(v => ({ label: v.label, price: v.price })) })) });
});
// Tài khoản nhận tiền (Admin › Cài đặt) – CRM dùng chung đúng tài khoản này. Chưa nhập = null.
api.get('/bank', (req, res) => {
  const s = settings(), account = String(s.pay_bank_account || '').replace(/\s/g, '');
  res.json({ ok: true, bank: account ? { name: s.pay_bank_name || '', bin: s.pay_bank_bin || '', account, holder: s.pay_bank_holder || '' } : null });
});
// CRM / kho đồng bộ tồn kho
api.post('/products/:id/stock', (req, res) => {
  const stock = Number(req.body.stock);
  if (!Number.isInteger(stock) || stock < 0) return res.status(400).json({ ok: false, error: 'stock phải là số nguyên ≥ 0' });
  if (!run('UPDATE products SET stock = ? WHERE id = ?', stock, int(req.params.id)).changes) return res.status(404).json({ ok: false, error: 'Không có sản phẩm này' });
  res.json({ ok: true, id: int(req.params.id), stock });
});
api.use((req, res) => res.status(404).json({ ok: false, error: 'Không có đường dẫn này' }));

// ----- Quản trị -----
const admin = {
  info: () => { const c = load(); return { on: !!c.keyHash, keyHint: c.keyHint || '', keyAt: c.keyAt || '', webhook: c.webhook || '', secret: c.secret || '', last: c.last || null }; },
  newKey: () => { const key = 'plm_' + rand(), c = load(); Object.assign(c, { keyHash: sha(key), keyHint: key.slice(-4), keyAt: new Date().toISOString() }); if (!c.secret) c.secret = rand(); save(c); return key; },
  off: () => { const c = load(); delete c.keyHash; delete c.keyHint; save(c); },
  setWebhook: url => {
    url = String(url || '').trim();
    if (url && !/^https?:\/\/[^\s]+$/i.test(url)) throw new Error('Địa chỉ webhook phải bắt đầu bằng http:// hoặc https://');
    const c = load(); c.webhook = url; if (!c.secret) c.secret = rand(); save(c);
  },
  newSecret: () => { const c = load(); c.secret = rand(); save(c); },
  test: () => send('ping', { code: 'TEST', message: 'Thử kết nối từ Polome' }),
};

module.exports = { api, notify, admin, orderJson };
