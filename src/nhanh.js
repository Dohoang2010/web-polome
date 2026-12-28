// KẾT NỐI NHANH.VN (Open API v3) – Admin › Kết nối CRM
// 1. Đơn mới trên web → tự tạo đơn bên Nhanh.  2. Tồn kho Nhanh → web (15 phút/lần + nút bấm).
// Sản phẩm 2 bên khớp theo MÃ: PLM001 (không phân loại) hoặc PLM001-1, PLM001-2… (phân loại thứ 1, 2…) – đúng mã trong file Excel đã xuất.
// Khoá (App ID, Secret Key, Access token) lưu ở data/nhanh.json – không đưa lên git.
const fs = require('fs');
const { all, get, run } = require('./db');
const { dataFile, unaccent } = require('./util');

const API = 'https://pos.open.nhanh.vn/v3.0';
const FILE = dataFile('nhanh');
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return {}; } };
const save = c => fs.writeFileSync(FILE, JSON.stringify(c, null, 1));
const patch = o => { const c = { ...load(), ...o }; save(c); return c; };
const ready = (c = load()) => !!(c.appId && c.accessToken && c.businessId);
const code = (pid, vi, n) => 'PLM' + String(pid).padStart(3, '0') + (n ? '-' + (vi + 1) : '');
const norm = s => unaccent(String(s || '')).toLowerCase().replace(/^(tinh|thanh pho|tp\.?|phuong|xa|thi tran|dac khu)\s+/, '').replace(/[^a-z0-9]/g, '');

async function call(path, body, c = load()) {
  const r = await fetch(`${API}/${path}?appId=${c.appId}&businessId=${c.businessId}`, { method: 'POST', signal: AbortSignal.timeout(20000),
    headers: { 'content-type': 'application/json', authorization: c.accessToken }, body: JSON.stringify(body || {}) });
  const j = await r.json().catch(() => ({}));
  if (j.code !== 1) throw new Error([j.errorCode, typeof j.messages === 'string' ? j.messages : JSON.stringify(j.messages || '')].filter(Boolean).join(' ') || 'HTTP ' + r.status);
  return j;
}

// ----- Đăng nhập Nhanh (OAuth) -----
const authUrl = returnLink => `https://nhanh.vn/oauth?appId=${encodeURIComponent(load().appId)}&returnLink=${encodeURIComponent(returnLink)}`;
async function getToken(accessCode) {
  const c = load();
  const r = await fetch(`${API}/app/getaccesstoken?appId=${c.appId}`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ accessCode, secretKey: c.secretKey }), signal: AbortSignal.timeout(20000) });
  const j = await r.json().catch(() => ({}));
  if (j.code !== 1 || !j.data) throw new Error('Nhanh từ chối: ' + (j.errorCode || '') + ' ' + JSON.stringify(j.messages || ''));
  const d = j.data;
  patch({ accessToken: d.accessToken, businessId: d.businessId, expiredAt: d.expiredAt, depotIds: d.depotIds || [], connectedAt: new Date().toISOString() });
  syncStock().catch(() => {});
}

// ----- Bảng mã: lấy toàn bộ sản phẩm Nhanh (100 SP/lần) -----
async function nhanhProducts() {
  const out = []; let next;
  for (let i = 0; i < 100; i++) {
    const j = await call('product/list', { paginator: { size: 100, ...(next ? { next } : {}) } });
    out.push(...(j.data || [])); next = j.paginator && j.paginator.next;
    if (!next) break;
  }
  return out;
}

// Tồn kho Nhanh → web. Web giữ 1 số tồn / sản phẩm = cộng "có thể bán" của các mã PLMxxx-*
async function syncStock() {
  if (!ready()) return { ok: false, msg: 'Chưa kết nối' };
  try {
    const list = await nhanhProducts(), ids = {}, stock = {};
    for (const p of list) {
      const m = /^PLM(\d+)(?:-(\d+))?$/i.exec(String(p.code || '').trim()); if (!m) continue;
      ids[p.code.toUpperCase()] = p.id;
      stock[+m[1]] = (stock[+m[1]] || 0) + Math.max(0, Math.floor((p.inventory && p.inventory.available) || 0));
    }
    let n = 0;
    if (load().stockOn) for (const [pid, s] of Object.entries(stock)) n += run('UPDATE products SET stock = ? WHERE id = ?', s, +pid).changes;
    const last = { at: new Date().toISOString(), ok: true, msg: `Nhanh có ${list.length} mã, khớp ${Object.keys(ids).length} mã PLM` + (load().stockOn ? ` · đã cập nhật tồn ${n} sản phẩm` : ' · chưa bật lấy tồn kho') };
    patch({ ids, lastStock: last }); return last;
  } catch (e) { const last = { at: new Date().toISOString(), ok: false, msg: e.message }; patch({ lastStock: last }); return last; }
}

// ----- Địa chỉ: tên tỉnh / phường → mã của Nhanh (2 cấp, nhớ 1 ngày) -----
const locCache = {};
async function locId(type, name, parentId) {
  if (!name) return 0;
  const k = type + (parentId || '');
  if (!locCache[k] || locCache[k].t < Date.now() - 864e5) {
    const j = await call('shipping/location', { filters: { locationVersion: 'v2', type, ...(parentId ? { parentId } : {}) } });
    locCache[k] = { t: Date.now(), list: j.data || [] };
  }
  const n = norm(name);
  const hit = locCache[k].list.find(x => norm(x.name) === n || norm(x.otherName) === n);
  return hit ? hit.id : 0;
}

// Đơn web → body tạo đơn Nhanh
function orderBody(o, items, ids) {
  const miss = [];
  const products = items.map(it => {
    const p = get('SELECT variants FROM products WHERE id = ?', it.product_id) || {};
    const vs = JSON.parse(p.variants || '[]'), vi = Math.max(0, vs.findIndex(v => v.label === it.variant));
    const c = code(it.product_id, vi, vs.length > 0 && (vs.length > 1 || vs[0].label));
    if (!ids[c]) miss.push(c);
    return { id: ids[c], price: it.price, quantity: it.qty };
  });
  const c = load();
  return { miss, body: {
    info: { ...(c.depotIds && c.depotIds.length === 1 ? { depotId: c.depotIds[0] } : {}), description: o.note || '',
      privateDescription: `Đơn web polome.vn ${o.code} · ${o.payment === 'bank' ? 'Chuyển khoản' : 'COD'}${o.coupon ? ' · mã ' + o.coupon : ''}` },
    channel: { appOrderId: o.code, sourceName: 'polome.vn' },
    shippingAddress: { name: o.name, mobile: o.phone, email: o.email || undefined, address: o.address },
    carrier: { customerShipFee: o.shipping || 0 },
    products,
    payment: { ...(o.discount ? { discountAmount: o.discount, discountType: 'cash' } : {}), ...(o.coupon && !require('./hop-qua').tim(o.coupon) ? { couponCode: o.coupon } : {}) },
  } };
}

// Đẩy 1 đơn sang Nhanh (gọi ngầm khi khách đặt; lỗi thì ghi lại để bấm "Gửi lại")
async function pushOrder(orderCode) {
  const c = load(); if (!ready(c)) return;
  const o = get('SELECT * FROM orders WHERE code = ?', orderCode); if (!o) return;
  const log = (ok, msg) => { const cur = load(); cur.orders = { ...(cur.orders || {}), [o.code]: { ok, msg, at: new Date().toISOString() } };
    const keys = Object.keys(cur.orders); for (const k of keys.slice(0, Math.max(0, keys.length - 200))) delete cur.orders[k]; save(cur); };
  try {
    let ids = c.ids || {};
    const items = all('SELECT * FROM order_items WHERE order_id = ?', o.id);
    let r = orderBody(o, items, ids);
    if (r.miss.length) { await syncStock(); ids = load().ids || {}; r = orderBody(o, items, ids); }
    if (r.miss.length) return log(false, 'Nhanh chưa có mã ' + r.miss.join(', '));
    const a = r.body.shippingAddress, xa = String(o.address || '').split(',').pop().trim();
    try { const city = await locId('CITY', o.province); if (city) { a.cityId = city; a.locationVersion = 'v2'; const w = await locId('WARD', xa, city); if (w) a.wardId = w; } } catch { /* thiếu mã địa chỉ vẫn tạo đơn */ }
    const j = await call('order/add', r.body, c);
    log(true, 'Đơn Nhanh #' + (j.data && j.data.id));
  } catch (e) { log(false, e.message); }
}
const retryFailed = async () => { for (const [k, v] of Object.entries(load().orders || {})) if (!v.ok) await pushOrder(k); };

function info() {
  const c = load();
  const orders = Object.entries(c.orders || {}).reverse().slice(0, 15).map(([k, v]) => ({ code: k, ...v }));
  return { appId: c.appId || '', hasSecret: !!c.secretKey, connected: ready(c), businessId: c.businessId, expiredAt: c.expiredAt,
    lastStock: c.lastStock, stockOn: !!c.stockOn, orders, failed: Object.values(c.orders || {}).filter(v => !v.ok).length };
}
const setKeys = (appId, secretKey) => patch({ appId: String(appId || '').trim(), ...(secretKey ? { secretKey: String(secretKey).trim() } : {}) });
const setStockOn = on => patch({ stockOn: !!on });
const disconnect = () => patch({ accessToken: '', businessId: '' });

if (process.env.NODE_ENV !== 'test' && !process.env.DB_FILE) setInterval(() => syncStock().catch(() => {}), 15 * 60e3).unref();

module.exports = { pushOrder, syncStock, getToken, authUrl, info, setKeys, disconnect, retryFailed, setStockOn, orderBody, code };
