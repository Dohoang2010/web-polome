// Luật gợi ý chuyển từ HCK product.html (dữ liệu mẫu, không phải sản phẩm thật).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enrichProducts, autoCompanions, pickBundle, similarProducts, matchCombo, bundleTotals, isAvailable, isComboProduct } from '../server/goi-y.js';
import { normalizeConfig } from '../server/config.js';

const P = (id, o) => ({ id, slug: `sp-${id}`, name: `SP ${id}`, price: 100000 * id, image: '', stock: 10, category: 'x', sold: 0, ...o });
const meta = [
  { slug: 'sp-1', danhMuc: 'sua', doTuoi: ['1-3y', '3-6y'], nhuCau: ['canxi'] },
  { slug: 'sp-2', danhMuc: 'vitamin', doTuoi: ['1-3y'], nhuCau: ['canxi'] },
  { slug: 'sp-3', danhMuc: 'rong-bien', doTuoi: ['3-6y'], nhuCau: ['an-dam'] },
  { slug: 'sp-4', danhMuc: 'sua', doTuoi: ['1-3y'], nhuCau: ['sua-tuoi'] },
  { slug: 'sp-5', danhMuc: 'do-uong', doTuoi: ['6-12y'], nhuCau: ['canxi'] },
  { slug: 'sp-6', danhMuc: 'vitamin', doTuoi: ['3-6y'], nhuCau: [] },
  { slug: 'sp-7', danhMuc: 'sua', doTuoi: ['0-6m', '1-3y'], nhuCau: ['sua-cong-thuc'] },
];
const base = () => enrichProducts([
  P(1, { category: 'sua', sold: 50 }), P(2, { category: 'vitamin', sold: 10 }), P(3, { category: 'rong-bien', sold: 90 }),
  P(4, { category: 'sua', sold: 99 }), P(5, { category: 'do-uong', sold: 5 }), P(6, { category: 'vitamin', sold: 70 }),
  P(7, { category: 'sua', sold: 1 }),
], meta);
const cfg = normalizeConfig({});

test('enrich: lấy độ tuổi/nhu cầu theo slug, sữa công thức bỏ chặng 0–12 tháng (như gói 04)', () => {
  const all = base();
  assert.deepEqual(all[0].ages, ['1-3y', '3-6y']);
  assert.deepEqual(all[6].ages, ['1-3y']);
  assert.equal(all[0].category, 'sua');
});

test('mua kèm tự động (HCK): cùng độ tuổi, khác danh mục, bán chạy nhất, tối đa 2', () => {
  const all = base(); const p = all[0];
  const r = autoCompanions(p, all, 2).map((x) => x.id);
  // sp-3 (rong-bien, 90) và sp-6 (vitamin, 70) – sp-4 cùng danh mục sữa bị loại, sp-5 khác tuổi bị loại
  assert.deepEqual(r, [3, 6]);
});

test('mua kèm tự động: bỏ combo, hàng ẩn, hàng hết, phân loại hết sạch', () => {
  const all = base();
  all[2].hidden = true;                         // sp-3 ẩn
  all[5].stock = 0;                             // sp-6 hết
  all[1].variants = [{ label: 'a', price: 1, oos: true }];   // sp-2 hết mọi phân loại
  assert.deepEqual(autoCompanions(all[0], all, 2).map((x) => x.id), []);
  assert.equal(isAvailable(all[1]), false);
  assert.equal(isComboProduct({ slug: 'combo-vang-sua' }), true);
  assert.equal(isComboProduct({ slug: 'combo-x', isCombo: false }), false);
});

test('pickBundle: bộ shop đặt đứng trước combo và luật tự động', () => {
  const all = base(); const p = all[0];
  const b = pickBundle(p, all, { override: { companions: [{ productId: 5 }, { productId: 99 }, { productId: 1 }] }, combos: [], cfg });
  assert.equal(b.source, 'admin');
  assert.deepEqual(b.items.map((i) => i.id), [1, 5]);   // bỏ mã không có và chính nó
  assert.equal(b.items[0].main, true);
});

test('pickBundle: shop tắt khối → null; bộ shop đặt toàn hàng hết → rơi về luật tự động', () => {
  const all = base(); const p = all[0];
  assert.equal(pickBundle(p, all, { override: { bundleOff: true }, cfg }), null);
  all[4].stock = 0;
  const b = pickBundle(p, all, { override: { companions: [{ productId: 5 }] }, cfg });
  assert.equal(b.source, 'auto');
});

test('pickBundle: dùng combo đang bán (gói 09) có chứa sản phẩm khi shop chưa đặt bộ', () => {
  const all = base(); const p = all[0];
  const combos = [{ id: 'c1', name: 'Bộ canxi', price: 250000, saving: 50000, items: [{ productId: 1, variant: null, qty: 1 }, { productId: 2, variant: null, qty: 1 }] }];
  const b = pickBundle(p, all, { combos, cfg });
  assert.equal(b.source, 'combo'); assert.equal(b.comboId, 'c1');
  assert.deepEqual(b.items.map((i) => i.id), [1, 2]);
  assert.equal(pickBundle(p, all, { combos, cfg: { ...cfg, useCombos: false } }).source, 'auto');
});

test('pickBundle: không có món hợp → không hiện khối (như HCK)', () => {
  const all = enrichProducts([P(1, { category: 'mien' }), P(2, { category: 'dac-san' })], []);
  assert.equal(pickBundle(all[0], all, { cfg }), null);
});

test('tiết kiệm chỉ hiện khi khớp ĐÚNG combo và giá combo rẻ hơn – không bao giờ tự bịa', () => {
  const combos = [{ id: 'c1', name: 'Bộ canxi', price: 250000, items: [{ productId: 1, variant: null, qty: 1 }, { productId: 2, variant: null, qty: 1 }] }];
  const sel = [{ id: 1, v: 1, q: 1, price: 100000 }, { id: 2, v: 0, q: 1, price: 200000 }];
  assert.deepEqual(bundleTotals(sel, combos).combo, { id: 'c1', name: 'Bộ canxi', price: 250000, saving: 50000 });
  assert.equal(bundleTotals([...sel, { id: 3, v: 0, q: 1, price: 1 }], combos).combo, null);   // thừa món
  assert.equal(bundleTotals([sel[0]], combos).combo, null);                                   // thiếu món
  assert.equal(bundleTotals(sel, []).combo, null);                                            // không có combo
  assert.equal(bundleTotals(sel, [{ ...combos[0], price: 400000 }]).combo, null);             // combo đắt hơn mua lẻ
  assert.equal(bundleTotals(sel, combos).total, 300000);
});

test('matchCombo: phân loại cố định phải khớp; dạng công khai {id,v,q} của gói 09 cũng nhận', () => {
  const fixed = [{ id: 'c2', name: 'x', price: 10, items: [{ productId: 1, variant: 1, qty: 2 }, { productId: 2, variant: null, qty: 1 }] }];
  assert.ok(matchCombo([{ id: 1, v: 1, q: 2 }, { id: 2, v: 3, q: 1 }], fixed));
  assert.equal(matchCombo([{ id: 1, v: 0, q: 2 }, { id: 2, v: 0, q: 1 }], fixed), null);
  assert.equal(matchCombo([{ id: 1, v: 1, q: 1 }, { id: 2, v: 0, q: 1 }], fixed), null);
  const pub = [{ id: 'c3', name: 'y', price: 5, items: [{ id: 1, v: 0, q: 1 }, { id: 2, v: 0, q: 1 }] }];
  assert.ok(matchCombo([{ id: 2, v: 0, q: 1 }, { id: 1, v: 0, q: 1 }], pub));
});

test('tương tự (HCK): cùng danh mục HOẶC cùng nhu cầu, bán chạy, bỏ chính nó/ẩn/hết, tối đa N', () => {
  const all = base(); const p = all[0];   // sua, canxi
  assert.deepEqual(similarProducts(p, all, { max: 5, fillByAge: false }).map((x) => x.id), [4, 2, 5, 7]);
  assert.deepEqual(similarProducts(p, all, { max: 2, fillByAge: false }).map((x) => x.id), [4, 2]);
  all[3].hidden = true; all[1].stock = 0;
  assert.deepEqual(similarProducts(p, all, { max: 5, fillByAge: false }).map((x) => x.id), [5, 7]);
});

test('tương tự: ghim của shop lên đầu, bù bằng cùng độ tuổi khi thiếu', () => {
  const all = base(); const p = all[0];
  const r = similarProducts(p, all, { max: 6, pins: [6, 6, 99, 1], fillByAge: true }).map((x) => x.id);
  assert.equal(r[0], 6);                  // ghim trước (bỏ trùng, bỏ mã không có, bỏ chính nó)
  assert.ok(r.includes(3));               // sp-3 khác danh mục/nhu cầu nhưng cùng tuổi 3-6y → bù vào
  assert.equal(new Set(r).size, r.length);
});
