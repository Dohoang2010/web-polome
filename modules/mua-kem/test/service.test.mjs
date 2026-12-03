// Dịch vụ + HTML + bảng route (dữ liệu mẫu). Đọc file nhãn thật của gói 04 để chắc đường dẫn mặc định đúng.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createMuaKemService, DEFAULT_META_FILE } from '../server/service.js';
import { createJsonStore } from '../server/store-json.js';
import { buildRoutes, matchRoute, runRoute, PERMS } from '../server/routes.js';
import { renderCard, LINE_SUA } from '../server/render.js';

const products = [
  { id: 10, slug: 'sua-tuoi-tiet-trung-norco-uc-1l', name: 'Sữa tươi (mẫu)', price: 50000, stock: 5, image: '/a.jpg', category: 'sua', sold: 3 },
  { id: 17, slug: 'rong-bien-vun-sung-gyung', name: 'Rong biển (mẫu)', price: 60000, stock: 5, image: '/b.jpg', category: 'rong-bien', sold: 9 },
  { id: 23, slug: 'gac-nhung-huou-canxi-sumo', name: 'Gạc nhung <b>hươu</b> (mẫu)', price: 70000, stock: 5, image: '/c.jpg', category: 'vitamin', sold: 8,
    variants: [{ label: '1 hộp', price: 70000 }, { label: '2 hộp', price: 130000 }] },
  { id: 1, slug: 'mien-ga-say-thang-hoa-masterchef-pham-tuan-hai', name: 'Miến gà (mẫu)', price: 40000, stock: 5, image: '/d.jpg', category: 'mien', sold: 1 },
  { id: 99, slug: 'an-di', name: 'Ẩn (mẫu)', price: 1, stock: 5, category: 'sua', hidden: true },
];
const meta = [
  { slug: 'sua-tuoi-tiet-trung-norco-uc-1l', danhMuc: 'sua', doTuoi: ['1-3y'], nhuCau: ['canxi'] },
  { slug: 'rong-bien-vun-sung-gyung', danhMuc: 'rong-bien', doTuoi: ['1-3y'], nhuCau: ['an-dam'] },
  { slug: 'gac-nhung-huou-canxi-sumo', danhMuc: 'vitamin', doTuoi: ['1-3y'], nhuCau: ['canxi'] },
  { slug: 'an-di', danhMuc: 'sua', doTuoi: ['1-3y'], nhuCau: ['canxi'] },
];
const mk = (hooks = {}) => createMuaKemService({ store: createJsonStore(null), env: {}, hooks: { listProducts: async () => products, getProductMeta: async () => meta, ...hooks } });

test('file nhãn của gói 04 có ở đường dẫn mặc định và đọc được', async () => {
  assert.ok(existsSync(DEFAULT_META_FILE), DEFAULT_META_FILE);
  const s = createMuaKemService({ store: createJsonStore(null), env: {}, hooks: { listProducts: async () => products } });
  const all = await s.products();
  assert.deepEqual(all.find((p) => p.id === 17).ages.length > 0, true);
});

test('productBlocks: khối mua kèm theo luật HCK + khối tương tự, không có hàng ẩn', async () => {
  const r = await mk().productBlocks('sua-tuoi-tiet-trung-norco-uc-1l');
  assert.equal(r.ok, true);
  assert.equal(r.bundle.source, 'auto');
  assert.deepEqual(r.bundle.items.map((i) => i.id), [10, 17, 23]);
  assert.match(r.html.bundle, /data-mk-bundle/);
  assert.match(r.html.bundle, /Thêm <span data-mk-count>3<\/span> sản phẩm vào giỏ/);
  assert.doesNotMatch(r.html.bundle, /tiết kiệm \d/);         // không có combo → không có chữ tiết kiệm
  assert.doesNotMatch(r.html.similar, /an-di/);
  assert.match(r.html.similar, /<article class="card">/);
  assert.match(r.html.similar, /Gạc nhung &lt;b&gt;hươu&lt;\/b&gt;/);   // tên được escape
});

test('productBlocks: khớp combo gói 09 → hiện giá combo và tiết kiệm thật', async () => {
  const listCombos = async () => ({ ok: true, list: [{ id: 'cb1', name: 'Bộ 3 (mẫu)', price: 150000, retail: 180000, saving: 30000,
    items: [{ id: 10, v: 0, q: 1 }, { id: 17, v: 0, q: 1 }, { id: 23, v: 0, q: 1 }] }] });
  const r = await mk({ listCombos }).productBlocks(10);
  assert.equal(r.bundle.source, 'combo');
  assert.match(r.html.bundle, /tiết kiệm 30\.000₫/);
  assert.match(r.html.bundle, /<b data-mk-total>150\.000₫<\/b>/);
});

test('listCombos lỗi không làm hỏng trang sản phẩm', async () => {
  const r = await mk({ listCombos: async () => { throw new Error('gói 09 sập'); } }).productBlocks(10);
  assert.equal(r.ok, true); assert.equal(r.bundle.source, 'auto');
});

test('quản trị: đặt bộ riêng, ghim, tắt khối, kiểm dữ liệu sai', async () => {
  const s = mk();
  await assert.rejects(s.saveOverride(10, { companions: [{ productId: 10 }] }), /chính sản phẩm/);
  await assert.rejects(s.saveOverride(10, { companions: [{ productId: 17 }, { productId: 23 }, { productId: 1 }] }), /Tối đa 2/);
  await assert.rejects(s.saveOverride(10, { pins: [555] }), /Không có sản phẩm mã 555/);
  await s.saveOverride(10, { companions: [{ productId: 1 }], pins: [1] }, 'chủ shop');
  let r = await s.productBlocks(10);
  assert.equal(r.bundle.source, 'admin'); assert.deepEqual(r.bundle.items.map((i) => i.id), [10, 1]);
  assert.equal(r.similar[0].id, 1);
  await s.saveOverride(10, { bundleOff: true });
  r = await s.productBlocks(10); assert.equal(r.html.bundle, '');
  await s.resetOverride(10);
  r = await s.productBlocks(10); assert.equal(r.bundle.source, 'auto');
  const log = await s.listLog(); assert.equal(log.length, 3);
  assert.equal(log[2].by, 'chủ shop');
});

test('cấu hình: số thẻ tương tự chỉnh được và bị chặn 1–12', async () => {
  const s = mk();
  await s.saveConfig({ similarMax: 1 }); assert.equal((await s.productBlocks(10)).similar.length, 1);
  assert.equal((await s.saveConfig({ similarMax: 500 })).config.similarMax, 12);
  const env = createMuaKemService({ store: createJsonStore(null), env: { POLOME_MK_SIMILAR_MAX: '3' }, hooks: { listProducts: async () => products } });
  assert.equal((await env.getConfig()).similarMax, 3);
});

test('route: công khai trả 404 khi không có sản phẩm; quản trị cần quyền', async () => {
  const routes = buildRoutes(mk());
  const m = matchRoute(routes, 'GET', '/api/mua-kem/san-pham/khong-co');
  assert.equal((await runRoute(m.route, { params: m.params, can: async () => false })).status, 404);
  const a = matchRoute(routes, 'POST', '/api/mua-kem/admin/config');
  assert.equal(a.route.auth, PERMS.UPDATE);
  assert.equal((await runRoute(a.route, { body: {}, params: {}, can: async () => false })).status, 403);
  assert.equal((await runRoute(a.route, { body: { similarMax: 4 }, params: {}, can: async () => true, actor: 'x' })).status, 200);
});

test('thẻ sản phẩm đúng markup Polome; giá gạch chỉ khi compareAt thật; câu bắt buộc sữa công thức', () => {
  const h = renderCard({ id: 5, slug: 's', name: 'A', price: 80000, compareAt: 100000, image: '/x.jpg' });
  assert.match(h, /<article class="card">\s*<a href="\/san-pham\/s" class="card-img">/);
  assert.match(h, /<span class="tag-off">-20%<\/span>/);
  assert.match(h, /<div class="price"><b>80\.000₫<\/b><s>100\.000₫<\/s><\/div>/);
  assert.match(h, /<div class="card-acts"><button class="btn btn-sm add-cart" data-id="5"/);
  assert.doesNotMatch(renderCard({ id: 5, slug: 's', name: 'A', price: 80000 }), /tag-off|<s>/);
  assert.ok(LINE_SUA.startsWith('Sữa mẹ là thức ăn tốt nhất'));
});

test('freeship: lấy ngưỡng từ hook (gói 04) khi cấu hình để 0; cấu hình > 0 thì cấu hình thắng', async () => {
  const r = await mk({ freeshipFrom: async () => 500000 }).productBlocks(10);
  assert.match(r.html.bundle, /data-freeship="500000"/);
  const s = mk({ freeshipFrom: async () => 500000 }); await s.saveConfig({ freeshipFrom: 300000 });
  assert.match((await s.productBlocks(10)).html.bundle, /data-freeship="300000"/);
});
