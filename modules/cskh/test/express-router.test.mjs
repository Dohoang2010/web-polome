// Bộ gắn Express: chạy với một "express giả" (máy làm gói không cài Express). Kiểm tra cách nhận dữ liệu, quyền, trang quản trị.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCskh, createJsonStore } from '../server/index.js';

function fakeExpress() {
  const routes = [];
  const Router = () => {
    const r = {};
    for (const m of ['get', 'post']) r[m] = (path, ...fns) => routes.push({ method: m.toUpperCase(), path, fns });
    r.use = (path, fn) => routes.push({ method: 'USE', path, fns: [fn] });
    return r;
  };
  return { Router, json: () => 'json-mw', raw: () => 'raw-mw', static: () => 'static-mw', routes };
}
function fakeRes() {
  return { code: 200, headers: {}, status(c) { this.code = c; return this; }, json(o) { this.body = o; return this; }, set(k, v) { this.headers[k] = v; return this; },
    redirect(c, u) { this.code = c; this.location = u; return this; }, sendFile(p) { this.file = p; return this; } };
}
const req = (o = {}) => ({ body: {}, query: {}, params: {}, ip: '1.2.3.4', is: (t) => (o.type || 'application/json').includes(t.split('/')[1]), get: (h) => (o.headers || {})[h.toLowerCase()], ...o });

test('express: gắn đủ route, chặn sai kiểu dữ liệu, kiểm quyền, trang admin chuyển về đăng nhập', async () => {
  const ex = fakeExpress();
  const cskh = createCskh({ store: createJsonStore(null), hooks: { listProducts: async () => [{ id: 'p1', name: 'Miến', slug: 'mien', price: 1 }] }, secrets: { chatApiKey: 'k-123456' } });
  cskh.router({ express: ex, hooks: { getCurrentUser: async (r) => r.user || null, isAdmin: async (r) => !!r.admin, adminName: () => 'NV Test' } });
  const find = (m, p) => ex.routes.find((r) => r.method === m && r.path === p);
  const run = async (m, p, o) => { const r = find(m, p); const res = fakeRes(); await r.fns[r.fns.length - 1](req(o), res, (e) => { throw e; }); return res; };

  assert.ok(find('POST', '/api/cskh/upload').fns.includes('raw-mw'));
  assert.ok(find('POST', '/api/cskh/callback').fns.includes('json-mw'));
  assert.ok(ex.routes.some((r) => r.method === 'USE' && r.path === '/cskh/assets'));

  let res = await run('POST', '/api/cskh/callback', { body: { phone: '0901234567' } });
  assert.equal(res.code, 200); assert.equal(res.body.ok, true); assert.equal(res.headers['Cache-Control'], 'no-store');
  res = await run('POST', '/api/cskh/callback', { type: 'application/x-www-form-urlencoded', body: { phone: '0901234567' } });
  assert.equal(res.code, 415);
  res = await run('POST', '/api/cskh/upload', { type: 'application/json' });
  assert.equal(res.code, 415);
  res = await run('GET', '/api/cskh/admin/callbacks');
  assert.equal(res.code, 403);
  res = await run('GET', '/api/cskh/admin/callbacks', { admin: true });
  assert.equal(res.code, 200); assert.equal(res.body.list.length, 1);
  res = await run('GET', '/api/cskh/ext/chats', { headers: { 'x-api-key': 'k-123456' } });
  assert.equal(res.code, 200);
  res = await run('GET', '/admin/chat');
  assert.equal(res.code, 302); assert.equal(res.location, '/admin/login');
  res = await run('GET', '/admin/chat', { admin: true });
  assert.match(res.file, /admin-cskh\.html$/);
  const html = await cskh.renderReviewBlock({ id: 'p1', name: 'Miến' });
  assert.match(html, /id="cskhReviews"/); assert.ok(!html.includes('ld+json'));
  assert.equal(await cskh.aggregateRating({ id: 'p1', name: 'Miến' }), null);
});
