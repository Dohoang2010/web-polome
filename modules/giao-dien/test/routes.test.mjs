// Kiểm thử phần gắn vào Polome: createGiaoDien (thẻ <head>, xem thử, bản nháp) và bảng route (quyền, cache).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGiaoDien, createJsonStore } from '../server/index.js';
import { buildRoutes, matchRoute, runRoute } from '../server/routes.js';
import { DEFAULT_THEME } from '../server/theme.js';

const PERMS = { qt: ['giao-dien.view', 'giao-dien.edit', 'giao-dien.publish'], bt: ['giao-dien.view', 'giao-dien.edit'] };
const req = (url, who) => ({ url, headers: { cookie: who ? 'u=' + who : '' } });
const whoOf = (r) => (/u=(\w+)/.exec(r.headers.cookie || '') || [])[1];
const can = (r, p) => (PERMS[whoOf(r)] || []).includes(p);

function make(t = Date.parse('2026-12-24T10:00:00+07:00')) {
  const gd = createGiaoDien({ store: createJsonStore(null), now: () => t, config: { previewSecret: 'x'.repeat(40), siteUrl: 'https://polome.test' },
    hooks: { isAdmin: (r) => can(r, 'giao-dien.view'), can } });
  const routes = buildRoutes({ settings: gd.settings, themeCss: gd.themeCss, now: () => t, shopName: 'Polome' });
  const call = async (method, url, who, body = {}) => {
    const u = new URL(url, 'http://x'); const m = matchRoute(routes, method, u.pathname); assert.ok(m, 'không thấy route ' + url);
    const r = req(url, who);
    return runRoute(m.route, { req: r, body, query: Object.fromEntries(u.searchParams), params: m.params, actor: who || 'khách', can: async (p) => can(r, p),
      keyPerms: (k) => (gd.settings.keys().find((x) => x.key === k) || {}).perms || null, overrides: () => gd.readOverrides(r) });
  };
  return { gd, call };
}
const blue = { ...DEFAULT_THEME, mau: { ...DEFAULT_THEME.mau, primary: '#2F6FDB' } };

test('Thẻ <head>: phông Google (display=swap), file CSS có ?v=, script trang trí ngày lễ; không noindex khi xem bản thật', async () => {
  const { gd } = make();
  const h = await gd.headTags(req('/'));
  assert.match(h, /fonts\.googleapis\.com\/css2\?family=Be\+Vietnam\+Pro/);
  assert.match(h, /\/giao-dien\/theme\.css\?v=[a-z0-9]+/);
  assert.match(h, /le-hoi\.js\?v=1" defer/);
  assert.ok(!/noindex/.test(h));
  assert.equal(await gd.bodyTop(req('/')), '');
});

test('Bản nháp ?nhap=1 chỉ quản trị thấy; khách thường thấy bản thật', async () => {
  const { gd } = make();
  await gd.settings.saveDraft('giao-dien', blue, 'qt');
  assert.equal(await gd.readOverrides(req('/?nhap=1')), null);
  const ov = await gd.readOverrides(req('/?nhap=1', 'qt'));
  assert.equal(ov.source, 'nhap');
  assert.match((await gd.themeCss(req('/?nhap=1', 'qt'))).css, /--primary: #2F6FDB/);
  assert.match((await gd.themeCss(req('/?nhap=1'))).css, /--primary: #E8552B/);
  assert.match(await gd.bodyTop(req('/?nhap=1', 'qt')), /BẢN NHÁP/);
});

test('Link xem thử: ?xem= hoặc cookie pl_xem → bản xem thử + noindex; ?xem=thoat → bản thật', async () => {
  const { gd } = make();
  await gd.settings.saveDraft('giao-dien', blue, 'qt');
  const l = await gd.settings.createPreview(['giao-dien'], 'qt', 24);
  assert.match(await gd.headTags(req('/?xem=' + l.token)), /noindex/);
  assert.match(await gd.bodyTop(req('/?xem=' + l.token)), /BẢN XEM THỬ – CHƯA XUẤT BẢN/);
  const viaCookie = { url: '/san-pham', headers: { cookie: 'pl_xem=' + encodeURIComponent(l.token) } };
  assert.match((await gd.themeCss(viaCookie)).css, /#2F6FDB/);
  assert.deepEqual(await gd.pageHeaders(viaCookie), { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' });
  assert.equal(await gd.readOverrides({ url: '/?xem=thoat', headers: viaCookie.headers }), null);
  assert.match(await gd.bodyTop(req('/?xem=abc.def.ghi')), /không đúng – đang hiện bản thật/);
});

test('Quyền: người không có giao-dien.publish không xuất bản được; chưa đăng nhập không vào được API quản trị', async () => {
  const { call } = make();
  assert.equal((await call('GET', '/api/giao-dien/admin/me')).status, 403);
  assert.equal((await call('POST', '/api/giao-dien/admin/cai-dat/giao-dien/nhap', 'bt', { data: blue })).status, 200);
  assert.equal((await call('POST', '/api/giao-dien/admin/cai-dat/giao-dien/xuat-ban', 'bt')).status, 403);
  assert.equal((await call('POST', '/api/giao-dien/admin/cai-dat/giao-dien/xuat-ban', 'qt')).status, 200);
  assert.equal((await call('GET', '/api/giao-dien/admin/cai-dat/khong-co', 'qt')).status, 404);
  const me = (await call('GET', '/api/giao-dien/admin/me', 'bt')).json;
  assert.deepEqual(me.keys.map((k) => [k.key, k.publish]), [['giao-dien', false], ['le-hoi', false]]);
});

test('CSS: ?v= đúng → cache 1 năm; xem thử → không cache', async () => {
  const { gd, call } = make();
  const hash = (await gd.themeCss(req('/'))).hash;
  assert.match((await call('GET', '/giao-dien/theme.css?v=' + hash)).cache, /immutable/);
  assert.equal((await call('GET', '/giao-dien/theme.css?v=cu')).cache, 'public, max-age=300');
  assert.equal((await call('GET', '/giao-dien/theme.css?nhap=1', 'qt')).cache, 'no-store');
});

test('API ngày lễ: khách không tự chọn ngày/chiến dịch được (chỉ khi xem thử)', async () => {
  const { call } = make();
  const thuong = (await call('GET', '/api/giao-dien/le-hoi?path=/&le=trung-thu&le_ngay=2027-09-15')).json;
  assert.equal(thuong.cd.id, 'giang-sinh');                        // đồng hồ giả 24/12
  const qt = (await call('GET', '/api/giao-dien/le-hoi?path=/&nhap=1&le=trung-thu&le_ngay=2027-09-15', 'qt')).json;
  assert.equal(qt.cd.id, 'trung-thu');
  assert.equal((await call('GET', '/api/giao-dien/le-hoi?path=/thanh-toan')).json.cd, null);
});

test('Lớp <html>, thứ tự khối trang chủ, ngày lễ phía máy chủ', async () => {
  const { gd } = make();
  await gd.settings.saveDraft('giao-dien', { ...DEFAULT_THEME, boCuc: { ...DEFAULT_THEME.boCuc, header: { ...DEFAULT_THEME.boCuc.header, hienGioHang: false } } }, 'qt');
  await gd.settings.publish('giao-dien', 'qt');
  assert.equal(await gd.htmlClass(req('/')), 'pl-an-gio');
  assert.equal((await gd.homeBlocks(req('/')))[0], 'banner');
  assert.equal((await gd.holiday(req('/'), '/')).cd.id, 'giang-sinh');
});
