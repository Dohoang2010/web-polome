// Service + bảng route: đổi trạng thái qua hook Polome, lịch sử, quyền, sự kiện công khai, nguồn đơn, CSV.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createReportsService } from '../server/service.js';
import { createJsonStore } from '../server/store-json.js';
import { buildRoutes, matchRoute, runRoute, readSourceCookie } from '../server/routes.js';

const NOW = Date.parse('2026-12-10T12:00:00+07:00');
function setup(extraHooks = {}) {
  const db = [   // "đơn Polome" giả, dạng thô như Polome có thể trả
    { code: 'PL1', createdAt: NOW - 3600e3, status: 'pending', customer: { name: 'Chị A [GIẢ]', phone: '0901000001' }, items: [{ productId: 'P1', name: 'Miến', qty: 1, price: 100000 }], total: 130000 },
    { code: 'PL2', createdAt: NOW - 2 * 864e5, status: 'delivered', customer: { name: 'Anh B [GIẢ]', phone: '0901000002' }, items: [{ productId: 'P2', name: '=cmd|calc', qty: 2, price: 50000 }], total: 100000 },
  ];
  const calls = [];
  const hooks = {
    listOrders: async () => db,
    updateOrderStatus: async (code, status, info) => { calls.push([code, status, info.from, info.by]); const o = db.find((x) => x.code === code); o.status = status; return { ok: true }; },
    listCustomers: async () => [{ id: 1, phone: '0901000001', name: 'Chị A [GIẢ]', createdAt: NOW - 864e5 }],
    listProducts: async () => [{ id: 'P1', slug: 'mien', name: 'Miến [GIẢ]', stock: 2 }],
    ...extraHooks,
  };
  const store = createJsonStore(null);
  return { s: createReportsService({ store, hooks, now: () => NOW }), db, calls, store };
}
async function call(s, method, path, { body = {}, query = {}, perms = ['*'], ip = '1.1.1.1' } = {}) {
  const m = matchRoute(buildRoutes(s), method, path); assert.ok(m, 'không có route ' + path);
  return runRoute(m.route, { body, query, params: m.params, actor: 'NV Test', ip, can: async (p) => perms.includes('*') || perms.includes(p) });
}

test('đổi trạng thái: gọi hook Polome, ghi lịch sử + nhật ký; trạng thái sai / đơn không có bị chặn', async () => {
  const { s, calls } = setup();
  const r = await call(s, 'POST', '/api/admin-bao-cao/don-hang/PL1/trang-thai', { body: { status: 'confirmed', note: 'gọi khách rồi' } });
  assert.equal(r.status, 200); assert.equal(r.json.label, 'Đã xác nhận'); assert.deepEqual(r.json.next, ['preparing', 'cancelled']);
  assert.deepEqual(calls[0], ['PL1', 'confirmed', 'pending', 'NV Test']);
  const d = await call(s, 'GET', '/api/admin-bao-cao/don-hang/PL1');
  assert.deepEqual(d.json.history.map((h) => [h.label, h.by]), [['Chờ xác nhận', 'Khách đặt hàng'], ['Đã xác nhận', 'NV Test']]);
  assert.equal(d.json.history[1].note, 'gọi khách rồi');
  assert.equal(d.json.canUpdate, true);
  assert.equal((await call(s, 'POST', '/api/admin-bao-cao/don-hang/PL1/trang-thai', { body: { status: 'bay' } })).status, 400);
  assert.equal((await call(s, 'POST', '/api/admin-bao-cao/don-hang/NOPE/trang-thai', { body: { status: 'confirmed' } })).status, 404);
  const same = await call(s, 'POST', '/api/admin-bao-cao/don-hang/PL1/trang-thai', { body: { status: 'confirmed' } });
  assert.equal(same.json.changed, false); assert.equal(calls.length, 1, 'cùng trạng thái → không gọi Polome');
  assert.match((await s.listLog(5))[0].detail, /PL1: Chờ xác nhận → Đã xác nhận/);
});

test('Polome từ chối đổi (ví dụ đơn vừa bị người khác đổi) → báo lỗi, không ghi lịch sử', async () => {
  const { s } = setup({ updateOrderStatus: async () => ({ ok: false, msg: 'Đơn đã đổi ở máy khác' }) });
  const r = await call(s, 'POST', '/api/admin-bao-cao/don-hang/PL1/trang-thai', { body: { status: 'cancelled' } });
  assert.equal(r.status, 409); assert.equal(r.json.msg, 'Đơn đã đổi ở máy khác');
  assert.equal((await s.getOrder('PL1')).history.length, 1);
});

test('thiếu hook updateOrderStatus → 501, trang vẫn xem được', async () => {
  const { s } = setup({ updateOrderStatus: undefined });
  assert.equal((await call(s, 'POST', '/api/admin-bao-cao/don-hang/PL1/trang-thai', { body: { status: 'confirmed' } })).status, 501);
  assert.equal((await call(s, 'GET', '/api/admin-bao-cao/don-hang')).json.total, 2);
});

test('hook orderStatusChanged của Polome không ghi trùng khi chính trang này vừa đổi', async () => {
  const { s } = setup();
  await s.changeStatus('PL1', 'confirmed', { by: 'NV' });
  assert.equal((await s.orderStatusChanged('PL1', 'Đã xác nhận', { by: 'Polome' })).duplicate, true);
  await s.orderStatusChanged('PL1', 'Đang giao', { from: 'Đã xác nhận', by: 'GHN' });
  assert.deepEqual((await s.getOrder('PL1')).history.map((h) => h.to), ['pending', 'confirmed', 'shipping']);
});

test('quyền: nhân viên đơn không xem được Tổng quan / Thành viên; người chỉ xem không đổi được trạng thái', async () => {
  const { s } = setup();
  const staff = ['order.view', 'order.update'];
  assert.equal((await call(s, 'GET', '/api/admin-bao-cao/tong-quan', { perms: staff })).status, 403);
  assert.equal((await call(s, 'GET', '/api/admin-bao-cao/khach-hang', { perms: staff })).status, 403);
  assert.equal((await call(s, 'GET', '/api/admin-bao-cao/don-hang', { perms: staff })).status, 200);
  assert.equal((await call(s, 'GET', '/api/admin-bao-cao/me', { perms: staff })).status, 200, 'trang chung mở được nếu có ít nhất 1 quyền');
  assert.equal((await call(s, 'GET', '/api/admin-bao-cao/me', { perms: [] })).status, 403);
  assert.equal((await call(s, 'POST', '/api/admin-bao-cao/don-hang/PL1/trang-thai', { perms: ['order.view'], body: { status: 'confirmed' } })).status, 403);
  const ov = await call(s, 'GET', '/api/admin-bao-cao/tong-quan', { perms: ['dashboard.view'] });
  assert.equal(ov.json.recent, undefined, 'không có quyền xem đơn → không lộ đơn gần đây (tên, SĐT)');
});

test('sự kiện công khai: lưu đúng, giới hạn mỗi IP mỗi phút; đơn mới nhận nguồn từ cookie → báo cáo nguồn', async () => {
  const { s } = setup();
  const ev = { t: 'view', vid: 'vabcd1234', sid: 'sabcd1234', page: '/san-pham/mien', src: 'zalo', cd: 'nhom-me' };
  assert.equal((await call(s, 'POST', '/api/admin-bao-cao/su-kien', { body: { events: [ev, { ...ev, t: 'cart', pid: 'P1' }, { t: 'xau' }] }, perms: [] })).json.n, 2);
  for (let i = 0; i < 130; i++) await s.trackEvent({ ...ev, src: 'google', sid: 's' + String(i).padStart(8, '0') }, '9.9.9.9');
  const cookie = 'pl_src=' + encodeURIComponent(JSON.stringify({ v: 'vabcd1234', s: 'sabcd1234', n: 'zalo', c: 'nhom-me', l: '/san-pham/mien', t: NOW - 864e5 }));
  const req = { headers: { cookie: 'a=1; ' + cookie } };
  assert.equal((await s.orderCreated(readSourceCookie(req), { code: 'PL1' })).source, 'Zalo');
  const rep = (await call(s, 'GET', '/api/admin-bao-cao/nguon-khach', { query: { preset: '7' } })).json;
  const zalo = rep.sources.find((x) => x.name === 'Zalo');
  assert.equal(zalo.orders, 1); assert.equal(zalo.revenue, 130000);
  assert.equal(rep.total.sessions, 121, 'IP 9.9.9.9 bị chặn sau 120 lần gửi/phút');
  assert.equal(rep.funnel[4].n, 1, 'đơn ghi bước "Đặt đơn" cho phiên của khách');
  assert.equal(rep.campaigns[0].name, 'Zalo · nhom-me');
});

test('CSV đơn hàng chặn công thức Excel; chi tiết thành viên có hạng kế tiếp; tổng quan đọc sắp hết hàng', async () => {
  const { s } = setup();
  const f = await call(s, 'GET', '/api/admin-bao-cao/don-hang.csv', { query: { preset: 'all' } });
  assert.match(f.file.filename, /^don-hang-2026-12-10\.csv$/);
  assert.ok(f.file.content.includes(`"'=cmd|calc × 2"`));
  const c = (await call(s, 'GET', '/api/admin-bao-cao/khach-hang/0901000001')).json;
  assert.equal(c.customer.hasAccount, true); assert.equal(c.next.key, 'silver'); assert.equal(c.history.length, 1);
  assert.equal((await call(s, 'GET', '/api/admin-bao-cao/khach-hang/abc')).status, 400);
  const ov = (await call(s, 'GET', '/api/admin-bao-cao/tong-quan', { query: { preset: '7' } })).json;
  assert.equal(ov.revenue, 230000); assert.equal(ov.orders, 2); assert.equal(ov.lowStock.length, 1); assert.equal(ov.newAccounts, 1);
  const kh = (await call(s, 'GET', '/api/admin-bao-cao/khach-hang', { query: { group: 'none' } })).json;
  assert.equal(kh.totals.customers, 2); assert.equal(kh.total, 0);
});

test('dọn sự kiện quá hạn giữ', async () => {
  const { s, store } = setup();
  await store.insertEvent({ at: NOW - 500 * 864e5, type: 'view', vid: 'vold12345', sid: 'sold12345', page: '/', source: 'Trực tiếp' });
  await s.trackEvent({ t: 'view', vid: 'vnew12345', sid: 'snew12345', page: '/' }, '2.2.2.2');
  assert.equal((await s.runScheduled()).removed, 1);
  assert.equal((await store.listEvents()).length, 1);
});
