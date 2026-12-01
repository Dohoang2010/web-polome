// Kiểm thử: API công khai (flash sale, combo, giá), sitemap, biến môi trường, và router Express chạy với một "express giả" tối thiểu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPromo } from '../server/index.js';
import { createJsonStore } from '../server/store-json.js';
import { configFromEnv } from '../server/config.js';
import { SP, T, NOW } from './_du-lieu.mjs';

const make = (t = NOW) => createPromo({ store: createJsonStore(null), now: () => t, siteUrl: 'https://vd.test', hooks: { listProducts: async () => SP } });

test('API công khai: flash đang chạy có dataEnd thật; combo chỉ hiện khi rẻ hơn tổng giá lẻ; giá hiển thị; sitemap bỏ trang noindex', async () => {
  const km = make();
  const s = km.service;
  await s.saveItem('flash', { name: 'F', start: '2026-12-05T08:00', end: '2026-12-05T20:00', items: [{ productId: 1, pct: 10 }] });
  const f = (await s.publicFlash()).flash;
  assert.deepEqual([f.state, f.start, f.end, f.dataEnd], ['live', '2026-12-05T08:00:00+07:00', '2026-12-05T20:00:00+07:00', '2026-12-05T20:00:00+07:00']);
  assert.deepEqual([f.items[0].price, f.items[0].strike], [90000, 100000]);
  assert.deepEqual(await km.countdownAttr(), { 'data-end': '2026-12-05T20:00:00+07:00' });
  await s.saveItem('combo', { name: 'Đắt hơn lẻ', price: 300000, items: [{ productId: 1, qty: 1 }, { productId: 3, qty: 1 }] });
  await s.saveItem('combo', { name: 'Rẻ', price: 130000, items: [{ productId: 1, qty: 1 }, { productId: 3, qty: 1 }] });
  const cb = (await s.combos()).list;
  assert.deepEqual(cb.map((c) => [c.name, c.retail, c.saving]), [['Rẻ', 145000, 15000]]);
  const pr = (await km.displayPrices([1, 3, 6])).prices;
  assert.deepEqual([pr[1].price, pr[1].strike, pr[3].strike], [90000, 100000, 0]); assert.equal(pr[6], undefined, 'hàng ẩn không trả giá');
  await s.saveItem('event', { title: 'Mở', slug: 'mo', start: '2026-12-01T00:00', end: '2026-12-20T00:00', noindex: false });
  await s.saveItem('event', { title: 'Kín', slug: 'kin', start: '2026-12-01T00:00', end: '2026-12-20T00:00', noindex: true });
  assert.deepEqual((await km.sitemap()).map((x) => x.loc), ['https://vd.test/su-kien/mo']);
});

test('biến môi trường: trống dùng mặc định; URL sai bị bỏ; số sai bị bỏ', () => {
  assert.deepEqual(configFromEnv({}), { siteUrl: '', shopName: 'Polome', shipping: { fee: 30000, freeshipMin: 500000 } });
  const c = configFromEnv({ POLOME_KM_SITE_URL: 'https://polome.vn/', POLOME_KM_SHOP_NAME: 'Shop X', POLOME_KM_SHIP_FEE: '25000', POLOME_KM_FREESHIP_MIN: 'abc' });
  assert.deepEqual(c, { siteUrl: 'https://polome.vn', shopName: 'Shop X', shipping: { fee: 25000, freeshipMin: 500000 } });
  assert.equal(configFromEnv({ POLOME_KM_SITE_URL: 'javascript:alert(1)' }).siteUrl, '');
});

/** Express giả: đủ Router().get/post/use, express.json(), express.static() để chạy createPromoRouter. */
function fakeExpress() {
  const routes = [];
  const Router = () => ({ get: (p, ...h) => routes.push(['GET', p, h]), post: (p, ...h) => routes.push(['POST', p, h]), use: (p, ...h) => routes.push(['USE', p, h]) });
  const express = { Router, json: () => (req, res, next) => next(), static: () => (req, res, next) => next() };
  async function call(method, path, { body = {}, query = {}, json = true, admin = false } = {}) {
    for (const [m, p, hs] of routes) {
      if (m !== method) continue;
      const ps = p.split('/').filter(Boolean), ss = path.split('/').filter(Boolean); if (ps.length !== ss.length) continue;
      const params = {}; if (!ps.every((x, i) => (x.startsWith(':') ? ((params[x.slice(1)] = ss[i]), true) : x === ss[i]))) continue;
      const out = { status: 200, headers: {} };
      const res = { status(c) { out.status = c; return this; }, json(o) { out.json = o; return this; }, send(b) { out.body = b; return this; }, type(t) { out.type = t; return this; },
        set(k, v) { out.headers[k] = v; return this; }, redirect(c, u) { out.status = c; out.location = u; return this; }, sendFile(f) { out.file = f; return this; } };
      const req = { method, body, query, params, admin, is: () => json };
      let i = 0, nextCalled = false; const next = (e) => { if (e) throw e; i++; if (i < hs.length) return hs[i](req, res, next); nextCalled = true; };
      await hs[0](req, res, next);
      if (nextCalled) out.next = true;
      return out;
    }
    return { status: 404, notFound: true };
  }
  return { express, call };
}

test('router Express: JSON bắt buộc cho lệnh ghi, quyền admin, trang sự kiện bọc layout Polome, 404 nhường cho Polome', async () => {
  const km = make();
  await km.service.saveItem('event', { title: 'Hội <thử>', slug: 'hoi-thu', start: '2026-12-01T00:00', end: '2026-12-20T00:00' });
  const { express, call } = fakeExpress();
  km.router({ express, hooks: { getCurrentUser: () => null, isAdmin: (req) => req.admin, renderPage: ({ title, body }) => `<LAYOUT title="${title}">${body}</LAYOUT>` } });
  assert.equal((await call('POST', '/api/khuyen-mai/tinh-gio', { json: false })).status, 415);
  const q = await call('POST', '/api/khuyen-mai/tinh-gio', { body: { items: [{ id: 1, v: 0, q: 1 }] } });
  assert.deepEqual([q.status, q.json.total, q.headers['Cache-Control']], [200, 130000, 'no-store']);
  assert.equal((await call('GET', '/api/khuyen-mai/admin/all')).status, 403);
  assert.equal((await call('GET', '/api/khuyen-mai/admin/all', { admin: true })).status, 200);
  const page = await call('GET', '/su-kien/hoi-thu');
  assert.equal(page.status, 200); assert.match(page.body, /^<LAYOUT title="Hội <thử> – Polome">/); assert.match(page.body, /Hội &lt;thử&gt;/);
  assert.equal((await call('GET', '/su-kien/khong-co')).next, true, 'không có sự kiện → next() cho trang 404 của Polome');
  assert.equal((await call('GET', '/admin/khuyen-mai')).location, '/admin/login');
  assert.match((await call('GET', '/admin/khuyen-mai', { admin: true })).file, /admin-khuyen-mai\.html$/);
});
