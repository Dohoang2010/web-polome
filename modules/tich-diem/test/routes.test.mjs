import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRoutes, matchRoute, runRoute } from '../server/routes.js';
import { setup } from './helpers.mjs';

function call(routes, method, path, { user = null, perms = [], body = {}, query = {} } = {}, rate = () => true) {
  const m = matchRoute(routes, method, path); assert.ok(m, 'không thấy route ' + path);
  return runRoute(m.route, { body, query, params: m.params, user, actor: 'nhân viên thử', can: async (p) => perms.includes(p), rate });
}

test('API khách: chưa đăng nhập → 401; đăng nhập → điểm danh được', async () => {
  const { svc } = setup(); const R = buildRoutes(svc);
  assert.equal((await call(R, 'POST', '/api/tich-diem/diem-danh')).status, 401);
  const r = await call(R, 'POST', '/api/tich-diem/diem-danh', { user: { phone: '0912000002' } });
  assert.equal(r.status, 200); assert.equal(r.json.points, 1000);
  assert.equal((await call(R, 'GET', '/api/tich-diem/diem-danh/cau-hinh')).json.config.diemNgay, 1000);
});

test('API quản trị: thiếu quyền → 403; cộng điểm cần points.adjust; xuất CSV kiểm quyền riêng', async () => {
  const { svc } = setup(); const R = buildRoutes(svc);
  assert.equal((await call(R, 'GET', '/api/tich-diem/admin/diem')).status, 403);
  assert.equal((await call(R, 'POST', '/api/tich-diem/admin/diem/dieu-chinh', { perms: ['points.view'], body: { phone: '0912000002', points: 10, reason: 'abc' } })).status, 403);
  const ok = await call(R, 'POST', '/api/tich-diem/admin/diem/dieu-chinh', { perms: ['points.adjust'], body: { phone: '0912000002', points: 10, reason: 'quà' } });
  assert.equal(ok.status, 200); assert.equal(ok.json.balance, 10);
  assert.equal((await call(R, 'GET', '/api/tich-diem/admin/xuat/vi-diem.csv', { perms: ['points.view'] })).status, 403);
  const f = await call(R, 'GET', '/api/tich-diem/admin/xuat/vi-diem.csv', { perms: ['points.export'] });
  assert.equal(f.status, 200); assert.match(f.file.content, /0912000002/);
  const me = await call(R, 'GET', '/api/tich-diem/admin/me', { perms: ['loyalty.view'] });
  assert.equal(me.json.perms['loyalty.view'], true); assert.equal(me.json.perms['points.adjust'], false);
});

test('giới hạn bấm điểm danh → 429', async () => {
  const { svc } = setup(); const R = buildRoutes(svc);
  const r = await call(R, 'POST', '/api/tich-diem/diem-danh', { user: { phone: '0912000002' } }, () => false);
  assert.equal(r.status, 429);
});
