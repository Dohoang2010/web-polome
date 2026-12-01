// Lọc theo tuổi / nhu cầu / thương hiệu như HCK (collections.html, js/app.js ageRange, index.html "Hành trình lớn lên").
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFilterQuery, enrichProducts, filterProducts, facetCounts, filterTitle, toggleUrl, clearUrl, renderFilterGroups, renderActiveChips, renderBabyCallout, renderAgeChip, renderAgeChooser } from '../server/filter.js';
import { ageRange, AGES, NEEDS, BRANDS } from '../server/taxonomy.js';
import { loadProductMeta } from '../server/data.js';

const META = new Map([
  ['nuoc-ep', { doTuoi: ['1-3y', '3-6y'], nhuCau: ['tang-can', 'organic'], thuongHieu: 'lotte', gram: 1100 }],
  ['d3k2', { doTuoi: ['0-6m', '6-12m', '1-3y'], nhuCau: ['d3k2', 'canxi'], thuongHieu: 'purevitality', gram: 150 }],
  ['kem', { doTuoi: [], nhuCau: ['cho-me', 'lam-dep'], thuongHieu: 'rvblab', gram: null }],
]);
const P = enrichProducts([{ id: 1, slug: 'nuoc-ep', name: 'Nước ép' }, { id: 2, slug: 'd3k2', name: 'D3K2' }, { id: 3, slug: 'kem', name: 'Kem' }, { id: 4, slug: 'moi', name: 'SP mới chưa nhãn' }], META);

test('đọc URL: nhận ?age=a&age=b và ?age=a,b; bỏ giá trị lạ / mã độc', () => {
  assert.deepEqual(parseFilterQuery({ age: ['1-3y', '3-6y,0-6m', 'x"><script>'], need: 'canxi', brand: 'lotte,khong-co' }), { age: ['1-3y', '3-6y', '0-6m'], need: ['canxi'], brand: ['lotte'] });
  assert.deepEqual(parseFilterQuery(new URLSearchParams('age=6-12y&age=6-12y')), { age: ['6-12y'], need: [], brand: [] });
});

test('trong một nhóm là "hoặc", giữa các nhóm là "và"; sản phẩm chưa có nhãn chỉ hiện khi không lọc', () => {
  const ids = (s) => filterProducts(P, { age: [], need: [], brand: [], ...s }).map((p) => p.id);
  assert.deepEqual(ids({}), [1, 2, 3, 4]);
  assert.deepEqual(ids({ age: ['0-6m', '3-6y'] }), [1, 2]);
  assert.deepEqual(ids({ age: ['1-3y'], need: ['canxi'] }), [2]);
  assert.deepEqual(ids({ age: ['1-3y'], brand: ['lotte'] }), [1]);
  assert.deepEqual(ids({ need: ['lam-dep'] }), [3]);
  assert.equal(P[3].brand, ''); assert.deepEqual(P[3].ages, []);
});

test('đếm số sản phẩm cho từng lựa chọn; tiêu đề theo bộ lọc đơn', () => {
  const c = facetCounts(P);
  assert.equal(c.age['1-3y'], 2); assert.equal(c.need.canxi, 1); assert.equal(c.brand.lotte, 1); assert.equal(c.age['12-18y'], undefined);
  assert.equal(filterTitle({ age: ['1-3y'], need: [], brand: [] }), 'Sản phẩm cho bé 1–3 tuổi');
  assert.equal(filterTitle({ age: [], need: ['canxi'], brand: [] }), 'Bổ sung canxi');
  assert.equal(filterTitle({ age: [], need: [], brand: ['lotte'] }), 'Thương hiệu Lotte Foods');
  assert.equal(filterTitle({ age: ['1-3y'], need: ['canxi'], brand: [] }), '');
});

test('dải tuổi gộp như HCK: "6 tháng – 6 tuổi", "0–12 tháng", "Sơ sinh – 3 tuổi"', () => {
  assert.equal(ageRange(['6-12m', '1-3y', '3-6y']), '6 tháng – 6 tuổi');
  assert.equal(ageRange(['0-6m', '6-12m']), '0–12 tháng');
  assert.equal(ageRange(['1-3y', '0-6m']), 'Sơ sinh – 3 tuổi');
  assert.equal(ageRange(['3-6y', '6-12y', '12-18y']), '3–18 tuổi');
  assert.equal(ageRange(['1-3y']), '1–3 tuổi');
  assert.equal(ageRange([]), '');
  assert.match(renderAgeChip(P[0]), /🧸 1–6 tuổi/);
  assert.equal(renderAgeChip(P[2]), '');
});

test('link bật/tắt lọc giữ tham số khác của Polome (sort, min, max, q), bỏ page', () => {
  const q = { sort: 'best', min: '200000', page: '3', age: '1-3y' };
  assert.equal(toggleUrl('/san-pham', q, 'age', '3-6y'), '/san-pham?sort=best&min=200000&age=1-3y&age=3-6y');
  assert.equal(toggleUrl('/san-pham', q, 'age', '1-3y'), '/san-pham?sort=best&min=200000');
  assert.equal(toggleUrl('/danh-muc/sua', {}, 'brand', 'lotte'), '/danh-muc/sua?brand=lotte');
  assert.equal(clearUrl('/san-pham', { age: '1-3y', need: 'canxi', q: 'sữa' }), '/san-pham?q=s%E1%BB%AFa');
});

test('HTML nhóm lọc: chỉ hiện lựa chọn có hàng, đánh dấu đang chọn, có chip bỏ lọc; không chèn được mã từ URL', () => {
  const state = parseFilterQuery({ age: '1-3y' });
  const html = renderFilterGroups({ path: '/san-pham', query: { age: '1-3y', q: '"><img src=x onerror=alert(1)>' }, state, counts: facetCounts(P) });
  assert.match(html, /Độ tuổi của bé/); assert.match(html, /class="lc-opt on"/);
  assert.ok(!html.includes('12–18 tuổi'), 'tuổi không có hàng bị ẩn');
  assert.ok(!html.includes('Biostime'), 'hãng không có hàng bị ẩn');
  assert.ok(!html.includes('<img src=x'), 'giá trị từ URL được mã hoá');
  const chips = renderActiveChips({ path: '/san-pham', query: { age: '1-3y' }, state });
  assert.match(chips, /1–3 tuổi/); assert.match(chips, /Xoá lọc/);
  assert.equal(renderActiveChips({ path: '/san-pham', query: {}, state: parseFilterQuery({}) }), '');
});

test('lọc bé dưới 1 tuổi: hiện lời nhắc hỏi chuyên gia + câu bắt buộc về sữa mẹ; nút gọi chỉ khi có hotline', () => {
  const s = parseFilterQuery({ age: '6-12m' });
  const h = renderBabyCallout(s, {});
  assert.match(h, /Sữa mẹ là thức ăn tốt nhất cho sức khỏe và sự phát triển toàn diện của trẻ nhỏ\./);
  assert.ok(!h.includes('tel:'));
  assert.match(renderBabyCallout(s, { hotline: '0900 000 000' }), /href="tel:0900000000"/);
  assert.equal(renderBabyCallout(parseFilterQuery({ age: '1-3y' }), {}), '');
});

test('khối "Chọn sản phẩm theo tuổi bé": 6 chặng + trạm mẹ; 1 sản phẩm → link thẳng; 0 → "Sắp có"', () => {
  const h = renderAgeChooser({ products: P, mom: { href: '/danh-muc/cho-me', count: 1 } });
  assert.equal((h.match(/class="lc-age[ "]/g) || []).length, 7);
  assert.match(h, /href="\/san-pham\?age=1-3y"/);
  assert.match(h, /href="\/san-pham\/d3k2"/, '0–6 tháng chỉ có 1 sản phẩm');
  assert.match(h, /lc-age--off[^>]*>.*12–18 tuổi/);
  assert.match(h, /Chọn sản phẩm theo tuổi bé/);
});

test('file nhãn 69 sản phẩm Polome: mã tuổi / nhu cầu / thương hiệu đều hợp lệ, mỗi slug một dòng', () => {
  const M = loadProductMeta();
  assert.equal(M.length, 69);
  assert.equal(new Set(M.map((m) => m.slug)).size, 69);
  const A = AGES.map((a) => a.key), N = NEEDS.map((n) => n.key), B = BRANDS.map((b) => b.key);
  for (const m of M) {
    assert.ok(B.includes(m.thuongHieu), `${m.slug}: thương hiệu ${m.thuongHieu}`);
    m.doTuoi.forEach((a) => assert.ok(A.includes(a), `${m.slug}: tuổi ${a}`));
    m.nhuCau.forEach((n) => assert.ok(N.includes(n), `${m.slug}: nhu cầu ${n}`));
    assert.ok(['theo-shop-cu', 'can-chu-shop-xac-nhan'].includes(m.trangThai));
    if (m.trangThai === 'theo-shop-cu') assert.match(m.nguon, /^shop-cu:/); else assert.ok(m.ghiChu, `${m.slug} cần ghi chú lý do`);
  }
  assert.equal(M.filter((m) => m.trangThai === 'theo-shop-cu').length, 53);
});
