// Nghiệp vụ + bảng route: báo giá từ giỏ Polome, kiểm địa chỉ, lọc, quyền quản trị, lưu cấu hình và nhãn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocShipService } from '../server/service.js';
import { createJsonStore } from '../server/store-json.js';
import { buildRoutes, matchRoute, runRoute } from '../server/routes.js';

const PRODUCTS = [   // dữ liệu giả, dạng hooks.listProducts() của Polome
  { id: 10, slug: 'sua-tuoi-tiet-trung-norco-nguyen-kem-noi-dia-uc-1l', name: 'Sữa tươi (giả)', category: 'sua', price: 100000, variants: [{ name: '1 hộp', price: 100000 }, { name: '2 hộp', price: 200000 }] },
  { id: 15, slug: 'vitamin-d3k2-pure-vitality-30ml', name: 'D3K2 (giả)', category: 'vitamin', price: 300000 },
  { id: 99, slug: 'san-pham-moi-chua-nhan', name: 'SP mới (giả)', category: 'dac-san', price: 50000 },
  { id: 98, slug: 'an-di', name: 'Ẩn (giả)', category: 'sua', price: 1, hidden: true },
];
const mk = (env = {}) => createLocShipService({ store: createJsonStore(null), env, hooks: { listProducts: async () => PRODUCTS }, now: () => Date.UTC(2026, 11, 1) });
const call = async (svc, method, path, { body = {}, query = {}, admin = false } = {}) => {
  const m = matchRoute(buildRoutes(svc), method, path); assert.ok(m, `không có route ${method} ${path}`);
  return runRoute(m.route, { body, query, params: m.params, actor: 'Thử', can: async () => admin });
};

test('báo giá từ giỏ Polome [{id, v, q}]: lấy giá phân loại, cân theo file nhãn (Norco 12,5kg/thùng), bỏ hàng ẩn', async () => {
  const s = mk();
  const r = await s.quoteCart({ items: [{ id: 10, v: 0, q: 1 }, { id: 98, v: 0, q: 5 }], province: 'TP. Hồ Chí Minh' });
  assert.equal(r.ok, true); assert.equal(r.grams, 12600); assert.equal(r.zone, 'lienVung');
  // 19.000 + 4×3.500 + 18×5.000 (từ 4kg tới 12,6kg)
  assert.equal(r.fee, 19000 + 4 * 3500 + 18 * 5000);
  const hn = await s.quoteCart({ items: [{ id: 10, v: 1, q: 1 }], province: 'Hà Nội' });
  assert.equal(hn.fee, 30000); assert.equal(hn.grams, 25100, 'phân loại 2 hộp ≈ 2 lần cân');
  const free = await s.quoteCart({ items: [{ id: 15, q: 2 }], province: 'Cà Mau' });
  assert.equal(free.fee, 0, '600.000đ ≥ ngưỡng 500.000đ');
  const giam = await s.quoteCart({ items: [{ id: 15, q: 2 }], province: 'Cà Mau', discount: 150000 });
  assert.equal(giam.fee, 30000, 'sau giảm giá còn 450.000đ → mất freeship');
});

test('quote() cho dev: sản phẩm không có cân riêng lấy theo danh mục; biến môi trường đổi ngưỡng freeship', async () => {
  const s = mk({ POLOME_SHIP_FREESHIP_FROM: '3000000' });
  const r = await s.quote({ province: 'Đà Nẵng', subtotal: 600000, lines: [{ slug: 'san-pham-moi-chua-nhan', category: 'dac-san', qty: 1, price: 50000 }] });
  assert.equal(r.grams, 500); assert.equal(r.fee, 30000); assert.equal(r.freeshipFrom, 3000000); assert.equal(r.text, '30.000₫');
  assert.equal((await s.publicConfig()).freeshipFrom, 3000000);
});

test('route công khai: taxonomy, config, lọc sản phẩm, kiểm địa chỉ', async () => {
  const s = mk();
  const t = await call(s, 'GET', '/api/loc-ship/taxonomy');
  assert.equal(t.status, 200); assert.equal(t.json.ages.length, 6);
  const c = await call(s, 'GET', '/api/loc-ship/config');
  assert.equal(c.json.express.fee, 35000); assert.equal(c.json.shipFrom, 30000);
  const f = await call(s, 'GET', '/api/loc-ship/products', { query: { age: '0-6m' } });
  assert.deepEqual(f.json.slugs, ['vitamin-d3k2-pure-vitality-30ml']);
  const a = await call(s, 'POST', '/api/loc-ship/address/check', { body: { province: 'Hà Nội', ward: 'Phường Hoàn Kiếm', address: '1 Tràng Tiền' } });
  assert.equal(a.json.stored, 'Hà Nội|Phường Hoàn Kiếm|1 Tràng Tiền');
  const bad = await call(s, 'POST', '/api/loc-ship/address/check', { body: { province: 'Hà Nội', ward: 'Xã Không Có', address: '1' } });
  assert.equal(bad.status, 400); assert.equal(bad.json.field, 'ward');
});

test('listing(): trang danh mục lọc theo tuổi, trả HTML nhóm lọc + chip + lời nhắc bé dưới 1 tuổi', async () => {
  const s = mk();
  const r = await s.listing({ products: PRODUCTS, query: { age: '0-6m' }, path: '/san-pham' });
  assert.deepEqual(r.list.map((p) => p.id), [15]); assert.equal(r.title, 'Sản phẩm cho bé 0–6 tháng');
  assert.match(r.html.groups, /lc-groups/); assert.match(r.html.chips, /Xoá lọc/); assert.match(r.html.callout, /Sữa mẹ là thức ăn tốt nhất/);
  const home = await s.homeAgeChooser();
  assert.match(home, /Chọn sản phẩm theo tuổi bé/);
});

test('sữa công thức không hiện ở chặng 0–6 / 6–12 tháng (mặc định); vẫn hiện từ 1 tuổi; tắt được bằng hideInfantFormula: false', async () => {
  const sua = [{ id: 27, slug: 'sua-de-biostime-800g', name: 'Sữa dê (giả)', category: 'sua', price: 500000 }];
  const s = mk();
  assert.equal((await s.listing({ products: sua, query: { age: '0-6m' } })).list.length, 0);
  assert.equal((await s.listing({ products: sua, query: { age: '1-3y' } })).list.length, 1);
  const home = await s.homeAgeChooser({ products: sua });
  assert.match(home, /<span class="lc-age lc-age--off"[^>]*><span class="lc-age__ico" aria-hidden="true">🍼<\/span><b>0–6 tháng/, 'chặng 0–6 tháng: "Sắp có"');
  assert.match(home, /href="\/san-pham\/sua-de-biostime-800g"[^>]*><span class="lc-age__ico" aria-hidden="true">🧸/, 'chặng 1–3 tuổi: link thẳng sản phẩm');
  const s2 = createLocShipService({ store: createJsonStore(null), env: {}, hideInfantFormula: false });
  assert.equal((await s2.listing({ products: sua, query: { age: '0-6m' } })).list.length, 1);
});

test('quản trị: chưa có quyền → 403; lưu cấu hình ghi nhật ký và có hiệu lực ngay; đặt lại về mặc định', async () => {
  const s = mk();
  assert.equal((await call(s, 'GET', '/api/loc-ship/admin/config')).status, 403);
  assert.equal((await call(s, 'POST', '/api/loc-ship/admin/config', { body: { freeshipFrom: 1 } })).status, 403);
  const r = await call(s, 'POST', '/api/loc-ship/admin/config', { admin: true, body: { freeshipFrom: 3000000, express: { fee: 40000 } } });
  assert.equal(r.status, 200); assert.equal(r.json.config.freeshipFrom, 3000000);
  assert.equal((await s.quote({ province: 'Hà Nội', method: 'express', subtotal: 100000, lines: [{ qty: 1 }] })).fee, 40000);
  const log = await call(s, 'GET', '/api/loc-ship/admin/log', { admin: true });
  assert.match(log.json.list[0].detail, /freeshipFrom: 500000 → 3000000/); assert.equal(log.json.list[0].actor, 'Thử');
  await call(s, 'POST', '/api/loc-ship/admin/config/reset', { admin: true });
  assert.equal((await s.getShipConfig()).freeshipFrom, 500000);
});

test('quản trị nhãn: sản phẩm mới chưa có nhãn được đánh dấu; sửa nhãn kiểm mã hợp lệ và đè lên file gốc', async () => {
  const s = mk();
  const m = await call(s, 'GET', '/api/loc-ship/admin/meta', { admin: true });
  const moi = m.json.rows.find((x) => x.slug === 'san-pham-moi-chua-nhan');
  assert.equal(moi.status, 'chua-co-nhan');
  assert.equal(m.json.rows.find((x) => x.id === 15).status, 'theo-shop-cu');
  const bad = await call(s, 'POST', '/api/loc-ship/admin/meta/san-pham-moi-chua-nhan', { admin: true, body: { brand: 'hang-la' } });
  assert.equal(bad.status, 400);
  const ok = await call(s, 'POST', '/api/loc-ship/admin/meta/san-pham-moi-chua-nhan', { admin: true, body: { ages: ['3-6y', 'xx'], needs: ['an-vat'], brand: 'vua-dinh-vi', grams: 300 } });
  assert.equal(ok.status, 200); assert.deepEqual(ok.json.meta.doTuoi, ['3-6y']);
  const f = await s.listing({ products: PRODUCTS, query: { age: '3-6y' } });
  assert.ok(f.list.some((p) => p.id === 99));
  const q = await s.quote({ province: 'Đà Nẵng', subtotal: 1, lines: [{ slug: 'san-pham-moi-chua-nhan', qty: 1 }] });
  assert.equal(q.grams, 400);
  await call(s, 'POST', '/api/loc-ship/admin/meta/san-pham-moi-chua-nhan/reset', { admin: true });
  assert.equal((await s.listing({ products: PRODUCTS, query: { age: '3-6y' } })).list.some((p) => p.id === 99), false);
});
