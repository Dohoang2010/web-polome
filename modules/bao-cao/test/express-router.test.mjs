// Gắn router với một "express giả" (máy làm gói không cài Express): kiểm tra đủ route, chặn POST không phải JSON, chặn trang khi chưa đăng nhập admin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAdminReports, createJsonStore } from '../server/index.js';

function fakeExpress() {
  const routes = [];
  const Router = () => {
    const r = { stack: routes };
    for (const m of ['get', 'post']) r[m] = (path, ...h) => { routes.push({ method: m.toUpperCase(), path, h }); return r; };
    r.use = (path, ...h) => { routes.push({ method: 'USE', path, h }); return r; };
    return r;
  };
  return { Router, json: () => 'json-mw', static: () => 'static-mw', routes };
}
function fakeRes() {
  const res = { statusCode: 200, headers: {}, body: null, redirectTo: null, file: null };
  res.status = (c) => { res.statusCode = c; return res; };
  res.set = (k, v) => { res.headers[k] = v; return res; };
  res.json = (b) => { res.body = b; return res; };
  res.send = (b) => { res.body = b; return res; };
  res.redirect = (c, to) => { res.statusCode = c; res.redirectTo = to; return res; };
  res.sendFile = (f) => { res.file = f; return res; };
  return res;
}
const order = { code: 'PL1', createdAt: Date.now() - 1000, status: 'pending', customer: { name: 'A [GIẢ]', phone: '0901000001' }, items: [], total: 1000 };

test('router: đủ route API + trang, POST phải là JSON, trang cần admin', async () => {
  const ex = fakeExpress();
  const reports = createAdminReports({ store: createJsonStore(null), hooks: { listOrders: async () => [order], updateOrderStatus: async () => ({ ok: true }) } });
  let admin = false;
  reports.router({ express: ex, hooks: { isAdmin: async () => admin, adminName: () => 'NV [GIẢ]' } });
  const find = (m, p) => ex.routes.find((r) => r.method === m && r.path === p);
  assert.ok(find('GET', '/api/admin-bao-cao/tong-quan')); assert.ok(find('POST', '/api/admin-bao-cao/don-hang/:code/trang-thai'));
  assert.ok(find('GET', '/admin/bao-cao')); assert.ok(find('GET', '/admin/bao-cao/in')); assert.ok(find('USE', '/bao-cao/assets'));

  const st = find('POST', '/api/admin-bao-cao/don-hang/:code/trang-thai');
  assert.equal(st.h[0], 'json-mw');
  const handler = st.h[st.h.length - 1];
  let res = fakeRes();
  await handler({ is: () => false, body: {}, params: { code: 'PL1' }, query: {} }, res, (e) => { throw e; });
  assert.equal(res.statusCode, 415);
  res = fakeRes();
  await handler({ is: () => true, body: { status: 'confirmed' }, params: { code: 'PL1' }, query: {} }, res, (e) => { throw e; });
  assert.equal(res.statusCode, 403, 'chưa đăng nhập admin');
  admin = true; res = fakeRes();
  await handler({ is: () => true, body: { status: 'confirmed' }, params: { code: 'PL1' }, query: {} }, res, (e) => { throw e; });
  assert.equal(res.statusCode, 200); assert.equal(res.body.label, 'Đã xác nhận'); assert.equal(res.headers['Cache-Control'], 'no-store');

  admin = false; res = fakeRes();
  await find('GET', '/admin/bao-cao').h[0]({}, res);
  assert.equal(res.redirectTo, '/admin/login');
  admin = true; res = fakeRes();
  await find('GET', '/admin/bao-cao').h[0]({}, res);
  assert.match(res.file, /admin-bao-cao\.html$/); assert.equal(res.headers['X-Frame-Options'], 'SAMEORIGIN');

  const csv = find('GET', '/api/admin-bao-cao/don-hang.csv').h[0]; res = fakeRes();
  await csv({ query: { preset: 'all' }, params: {}, body: {} }, res, (e) => { throw e; });
  assert.match(res.headers['Content-Disposition'], /attachment; filename="don-hang-/);
});

test('orderCreated không bao giờ ném lỗi ra ngoài (không làm hỏng việc đặt hàng)', async () => {
  const bad = { addLog: async () => {}, upsertOrderSource: async () => { throw new Error('CSDL lỗi'); } };
  const reports = createAdminReports({ store: bad, hooks: { listOrders: async () => [] } });
  const err = console.error; console.error = () => {};
  try { assert.deepEqual(await reports.orderCreated({ headers: { cookie: 'pl_src=%7B%7D' } }, { code: 'PL9' }), { ok: false }); }
  finally { console.error = err; }
});
