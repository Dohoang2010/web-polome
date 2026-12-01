// Kiểm thử express-router.js với một "Express giả" (gói không cài Express). Chưa phải Express thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHangQuaRouter } from '../server/express-router.js';

function fakeExpress() {
  const routes = [];
  const Router = () => {
    const r = { stack: routes };
    for (const m of ['get', 'post']) r[m] = (path, ...hs) => routes.push({ method: m.toUpperCase(), path, hs });
    r.use = (path, h) => routes.push({ method: 'USE', path, hs: [h] });
    return r;
  };
  return { Router, json: () => (req, res, next) => next(), static: (dir) => ({ static: dir }), routes };
}
function call(ex, method, path, { user = null, body = {}, type = 'application/json' } = {}) {
  const r = ex.routes.find((x) => x.method === method && x.path === path);
  return new Promise((resolve, reject) => {
    const res = { headers: {}, statusCode: 200, set(k, v) { this.headers[k] = v; return this; }, status(c) { this.statusCode = c; return this; },
      json(o) { resolve({ status: this.statusCode, json: o, headers: this.headers }); } };
    const req = { body, is: (t) => type.includes(t), query: {}, user };
    const h = r.hs.at(-1);
    h(req, res, reject);
  });
}

test('router Express: 2 route + thư mục tĩnh; POST cần JSON; phản hồi không cache; thiếu hook thì báo lỗi ngay', async () => {
  const ex = fakeExpress();
  const service = { myTier: async (u) => ({ ok: true, show: true, loggedIn: !!u, ladder: [], loginUrl: '/dang-nhap' }), cartBox: async (b) => ({ ok: true, note: null, gift: null, html: '', got: b }) };
  createHangQuaRouter({ express: ex, service, hooks: { getCurrentUser: (req) => req.user } });
  assert.deepEqual(ex.routes.map((r) => `${r.method} ${r.path}`), ['GET /api/hang-qua/hang-cua-toi', 'POST /api/hang-qua/gio', 'USE /hang-qua/assets']);
  const a = await call(ex, 'GET', '/api/hang-qua/hang-cua-toi');
  assert.equal(a.status, 200); assert.match(a.json.html, /Đăng nhập xem hạng/); assert.equal(a.headers['Cache-Control'], 'private, no-store');
  const b = await call(ex, 'POST', '/api/hang-qua/gio', { body: { items: [{ id: 1, q: 1 }] } });
  assert.deepEqual(b.json.got, { items: [{ id: 1, q: 1 }] });
  assert.equal((await call(ex, 'POST', '/api/hang-qua/gio', { type: 'text/plain' })).status, 415);
  assert.throws(() => createHangQuaRouter({ express: ex, service, hooks: {} }), /getCurrentUser/);
  assert.throws(() => createHangQuaRouter({ service, hooks: { getCurrentUser() {} } }), /express/);
});
