// Nối gói 15 "Báo đơn mới" (modules/bao-don) với Polome.
// Báo qua Telegram / Zalo bot (mã bot nhập ở Admin › Bảo mật hệ thống, lưu trong data/bot-secrets.json – quyền 600, không vào git).
// Chưa nhập mã thì gói vẫn xếp hàng nhưng không gửi được (xem "Tin lỗi" ở Admin › Báo đơn mới).
const fs = require('fs');
const { createBaoDon, createJsonStore } = require('../modules/bao-don/server/index.js');
const { all, get } = require('./db');
const { dataFile } = require('./util');

const store = createJsonStore(dataFile('bao-don'));
const SECRET_FILE = dataFile('bot-secrets');
const KEYS = ['POLOME_BD_TELEGRAM_BOT_TOKEN', 'POLOME_BD_TELEGRAM_CHAT_ID', 'POLOME_BD_ZALO_BOT_TOKEN', 'POLOME_BD_ZALO_BOT_CHAT_ID', 'POLOME_BD_NOTIFY_EMAIL', 'POLOME_SMTP_USER', 'POLOME_SMTP_PASS'];
const NOTIFY_EMAIL = 'polome.website@gmail.com'; // mặc định nhận email báo đơn
const readSecrets = () => { try { return JSON.parse(fs.readFileSync(SECRET_FILE, 'utf8')); } catch { return {}; } };
const STATUS = { pending: 'pending', confirmed: 'confirmed', shipping: 'shipping', done: 'delivered', cancelled: 'cancelled' };

let inst = null, started = false;
function bd() {
  if (inst) return inst;
  const sec = readSecrets();
  inst = createBaoDon({
    store, env: { POLOME_BD_NOTIFY_EMAIL: NOTIFY_EMAIL, ...process.env, ...sec },
    config: { adminOrderPath: '/admin/don/{code}', siteUrl: process.env.SITE_URL || 'https://polome.vn', statusLabels: { done: 'Hoàn thành' } },
    hooks: {
      // Email báo đơn: gửi bằng Gmail (tài khoản + mật khẩu ứng dụng ở Admin › Bảo mật); chưa đặt thì kênh email báo lỗi, các kênh khác vẫn chạy
      sendEmail: ({ to, subject, text }) => require('./mail').send({ user: sec.POLOME_SMTP_USER, pass: sec.POLOME_SMTP_PASS, to, subject, text }),
      listOrdersBetween: async ({ from, to }) => all('SELECT code FROM orders WHERE created_at >= ? AND created_at < ?',
        new Date(from).toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }), new Date(to).toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' })).map(o => toOrder(o.code)),
    },
  });
  if (started) inst.start();
  return inst;
}

/** Đơn Polome → dạng tin báo của gói */
function toOrder(code) {
  const o = get('SELECT * FROM orders WHERE code = ?', code); if (!o) return null;
  const pr = JSON.parse(o.promo || '{}');
  return { code: o.code, type: 'order', createdAt: new Date(o.created_at.replace(' ', 'T') + '+07:00').toISOString(), status: STATUS[o.status] || o.status,
    customer: { name: o.name, phone: o.phone, address: [o.address, o.province].filter(Boolean).join(', '), email: o.email },
    items: all('SELECT name, variant, qty, price FROM order_items WHERE order_id = ?', o.id), gifts: pr.gift && pr.gift.text ? [{ name: pr.gift.text, qty: 1 }] : [],
    subtotal: o.subtotal, discount: o.discount, coupon: o.coupon, ship: o.shipping, total: o.total, payment: o.payment || 'cod', note: o.note };
}

module.exports = {
  get: bd,
  start() { started = true; bd().start(); },
  notifyNewOrder: code => { try { const o = toOrder(code); if (o) bd().notifyNewOrder(o); } catch (e) { console.error('[bao-don]', e.message); } },
  notifyStatusChange: (code, from, to, by) => { try { const o = get('SELECT total FROM orders WHERE code = ?', code); bd().notifyStatusChange({ code, from: STATUS[from] || from, to: STATUS[to] || to, by, total: o && o.total }); } catch (e) { console.error('[bao-don]', e.message); } },
  /** Mã bot: hiện 4 ký tự cuối để biết đã đặt chưa */
  secretHints: () => { const s = readSecrets(); return Object.fromEntries(KEYS.map(k => [k, !s[k] ? '' : /EMAIL|SMTP_USER/.test(k) ? s[k] : '••••' + String(s[k]).slice(-4)])); },
  saveSecrets(input) {
    const cur = readSecrets();
    for (const k of KEYS) { const v = String(input[k] ?? '').trim(); if (v === '-') delete cur[k]; else if (v) cur[k] = v.slice(0, 200); }
    fs.writeFileSync(SECRET_FILE, JSON.stringify(cur), { mode: 0o600 });
    if (inst) inst.stop(); inst = null; bd(); // dựng lại với mã mới
  },
};
