// Thử express-router.js với một "express giả" (máy làm gói không cài Express): đăng ký route, chặn quyền, 415, trang Cẩm nang qua renderLayout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createNoiDungAnh, createJsonStore } from '../server/index.js';
import { encodePng, solid } from '../server/png.js';

function fakeExpress() {
  return {
    Router() { const routes = []; const add = (m) => (p, ...h) => routes.push({ m, p, h }); return { routes, get: add('GET'), post: add('POST'), use: add('USE') }; },
    json: () => (req, res, next) => next(),
    static: (dir) => Object.assign(() => {}, { dir }),
  };
}
const match = (pattern, path) => {
  const a = pattern.split('/').filter(Boolean), b = path.split('/').filter(Boolean); if (a.length !== b.length) return null;
  const params = {}; for (let i = 0; i < a.length; i++) { if (a[i].startsWith(':')) params[a[i].slice(1)] = b[i]; else if (a[i] !== b[i]) return null; } return params;
};
async function call(router, method, path, { body, json = true, query = {} } = {}) {
  const r = router.routes.find((x) => x.m === method && match(x.p, path)); if (!r) return null;
  const req = { method, path, params: match(r.p, path), query, body, headers: { 'content-type': json ? 'application/json' : 'text/plain' }, is: (t) => (json && t === 'application/json') };
  const res = { statusCode: 200, headers: {}, status(c) { this.statusCode = c; return this; }, json(o) { this.body = o; return this; }, set(k, v) { this.headers[k] = v; return this; },
    send(b) { this.body = b; return this; }, redirect(c, u) { this.statusCode = c; this.location = u; return this; }, sendFile(f) { this.file = f; return this; } };
  let i = 0; const next = async (e) => { if (e) throw e; const h = r.h[i++]; if (h) await h(req, res, next); };
  await next(); return res;
}

async function setup(admin) {
  const dir = mkdtempSync(join(tmpdir(), 'nd-ex-'));
  const nd = await createNoiDungAnh({ store: createJsonStore(null), config: { siteUrl: 'http://160.250.4.124', siteHost: '160.250.4.124', articlePath: '/cam-nang', servePages: false, mediaDir: join(dir, 'm'), bgRemoval: 'off' }, hooks: { imageLib: null, bgAdapter: null, listProducts: async () => [] } });
  const layouts = [];
  const router = nd.router({ express: fakeExpress(), hooks: { isAdmin: async () => admin, adminName: () => 'Thử', renderLayout: (p) => { layouts.push(p); return `<html>${p.headHtml}${p.bodyHtml}</html>`; } } });
  return { nd, router, layouts, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test('express: thiếu express / isAdmin thì báo lỗi rõ', async () => {
  const s = await setup(true);
  assert.throws(() => s.nd.router({ hooks: { isAdmin: () => true } }), /express/);
  assert.throws(() => s.nd.router({ express: fakeExpress(), hooks: {} }), /isAdmin/);
  s.done();
});

test('express: lệnh ghi không phải JSON → 415; không phải admin → 403; admin → 200', async () => {
  const no = await setup(false);
  assert.equal((await call(no.router, 'POST', '/api/noi-dung/admin/banners', { body: { title: 'x', link: '/' }, json: false })).statusCode, 415);
  assert.equal((await call(no.router, 'GET', '/api/noi-dung/admin/banners')).statusCode, 403);
  const pub = await call(no.router, 'GET', '/api/noi-dung/banners');
  assert.equal(pub.statusCode, 200); assert.match(pub.headers['Cache-Control'], /public/);
  no.done();
  const yes = await setup(true);
  const r = await call(yes.router, 'POST', '/api/noi-dung/admin/banners', { body: { title: 'Sale', link: '/san-pham' } });
  assert.equal(r.statusCode, 200, JSON.stringify(r.body)); assert.equal(r.headers['Cache-Control'], 'no-store');
  yes.done();
});

test('express: /admin/noi-dung chặn người ngoài, /cam-nang bọc bằng renderLayout, /trang/* để Polome xử lý', async () => {
  const no = await setup(false);
  const a = await call(no.router, 'GET', '/admin/noi-dung'); assert.equal(a.statusCode, 302); assert.equal(a.location, '/admin/login');
  no.done();
  const s = await setup(true);
  assert.match((await call(s.router, 'GET', '/admin/noi-dung')).file, /admin-noi-dung\.html$/);
  const list = await call(s.router, 'GET', '/cam-nang'); assert.equal(list.statusCode, 200); assert.match(list.body, /Chưa có bài viết nào/);
  const miss = await call(s.router, 'GET', '/cam-nang/khong-co'); assert.equal(miss.statusCode, 404);
  assert.equal(s.layouts.length, 2); assert.ok(s.layouts[0].req);
  assert.equal(s.router.routes.some((r) => r.p.startsWith('/trang')), false);
  assert.equal(s.router.routes.some((r) => r.m === 'USE' && r.p === '/noi-dung/assets'), true);
  s.done();
});

test('Cẩm nang: 12 bài mỗi trang, có ảnh đại diện trong danh sách', async () => {
  const s = await setup(true);
  const up = await s.nd.service.uploadMedia({ filename: 'a.png', alt: 'Ảnh đại diện thử', data: encodePng(solid(500, 300, [200, 100, 50])).toString('base64') }, 'Thử');
  for (let i = 1; i <= 13; i++) await s.nd.service.savePost({ title: `Bài thử số ${i}`, status: 'published', publishAt: Date.now() - (20 - i) * 6e4, html: '<p>x</p>', coverId: i === 13 ? up.media.id : '' }, 'Thử');
  const p1 = await s.nd.service.articleListPage(); const p2 = await s.nd.service.articleListPage({ page: 2 });
  assert.equal((p1.bodyHtml.match(/class="nd-post"/g) || []).length, 12);
  assert.match(p1.bodyHtml, /Bài thử số 13/); assert.match(p1.bodyHtml, /<img src="\/media\/nd\//);
  assert.match(p1.bodyHtml, /href="\/cam-nang\?trang=2" rel="next"/);
  assert.equal((p2.bodyHtml.match(/class="nd-post"/g) || []).length, 1);
  assert.match(p2.headHtml, /<link rel="canonical" href="http:\/\/160\.250\.4\.124\/cam-nang\?trang=2">/);
  s.done();
});
