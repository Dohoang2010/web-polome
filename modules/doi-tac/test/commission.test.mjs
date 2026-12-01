// Kiểm thử: tính hoa hồng theo sản phẩm / nhóm hàng / chiến dịch / nguồn.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeCommission, resolveRate, splitBase, activeCampaigns } from '../server/commission.js';
import { normalizeConfig } from '../server/config.js';

const T = Date.UTC(2026, 11, 1, 3);   // 01/12/2026 10:00 giờ VN
const cfg = normalizeConfig({});
const ctx = (o = {}) => ({ config: cfg, productRates: {}, categoryRates: {}, campaigns: [], ...o });

test('sản phẩm chưa thêm vào chương trình → 0% (mặc định chỉ sản phẩm đã thêm)', () => {
  const r = computeCommission({ items: [{ productId: 1, qty: 1, price: 100000 }], goodsTotal: 100000, source: 'link', partnerCode: 'A', ts: T }, ctx());
  assert.equal(r.commission, 0); assert.equal(r.lines[0].basis, 'not_listed');
});

test('tắt "chỉ sản phẩm đã thêm" → dùng % mặc định theo nguồn', () => {
  const c = ctx({ config: normalizeConfig({ onlyListedProducts: false }) });
  assert.equal(computeCommission({ items: [{ productId: 1, price: 100000 }], goodsTotal: 100000, source: 'link', partnerCode: 'A', ts: T }, c).commission, 10000);
  assert.equal(computeCommission({ items: [{ productId: 1, price: 100000 }], goodsTotal: 100000, source: 'zalo', partnerCode: 'A', ts: T }, c).commission, 8000);
});

test('% riêng sản phẩm; % trống = mức mặc định của nguồn; loại bỏ = 0', () => {
  const pr = { 1: { rate: 12 }, 2: { rate: null }, 3: { rate: 15, excluded: true } };
  assert.equal(resolveRate({ productId: '1', source: 'link' }, ctx({ productRates: pr })).rate, 12);
  assert.equal(resolveRate({ productId: '2', source: 'other_device' }, ctx({ productRates: pr })).rate, 10);
  assert.deepEqual(resolveRate({ productId: '3', source: 'link' }, ctx({ productRates: pr })), { rate: 0, basis: 'product_excluded', campaign: '' });
});

test('nhóm hàng (bổ sung Polome): áp khi sản phẩm không có mức riêng; sản phẩm riêng thắng nhóm', () => {
  const c = ctx({ productRates: { 5: { rate: 4 } }, categoryRates: { sua: { rate: 6 }, 'thoi-trang': { excluded: true } } });
  assert.equal(resolveRate({ productId: '9', category: 'sua', source: 'link' }, c).rate, 6);
  assert.equal(resolveRate({ productId: '5', category: 'sua', source: 'link' }, c).rate, 4);
  assert.equal(resolveRate({ productId: '7', category: 'thoi-trang', source: 'link' }, c).basis, 'category_excluded');
});

test('chiến dịch riêng thắng % sản phẩm; nhiều chiến dịch → mức cao nhất; hết hạn / dừng / đối tác khác → không áp', () => {
  const camps = [
    { id: 'C1', status: 'running', partners: ['A'], allProducts: false, rates: { 1: 15 }, start: T - 1000, end: null },
    { id: 'C2', status: 'running', partners: ['A'], allProducts: true, allRate: 13, start: T - 1000, end: null },
    { id: 'C3', status: 'stopped', partners: ['A'], allProducts: true, allRate: 40, start: 0, end: null },
    { id: 'C4', status: 'running', partners: ['A'], allProducts: true, allRate: 30, start: 0, end: T - 1 },
    { id: 'C5', status: 'running', partners: ['B'], allProducts: true, allRate: 45, start: 0, end: null },
  ];
  const c = ctx({ productRates: { 1: { rate: 12 }, 2: { rate: 5, excluded: true } }, campaigns: camps });
  assert.deepEqual(activeCampaigns(camps, 'A', T).map((x) => x.id), ['C1', 'C2']);
  const r = computeCommission({ items: [{ productId: 1, price: 100000 }, { productId: 2, price: 100000 }], goodsTotal: 200000, source: 'link', partnerCode: 'A', ts: T }, c);
  assert.equal(r.lines[0].rate, 15); assert.equal(r.lines[0].campaign, 'C1');
  assert.equal(r.lines[1].rate, 13, 'chiến dịch "toàn bộ SP" thắng cả sản phẩm bị loại bỏ');
  assert.equal(r.commission, 15000 + 13000);
  assert.deepEqual(r.campaigns.sort(), ['C1', 'C2']);
});

test('tiền tính HH chia theo giá × SL, dòng cuối nhận phần dư; tổng khớp tuyệt đối', () => {
  const s = splitBase([{ qty: 1, price: 100000 }, { qty: 2, price: 50000 }, { qty: 1, price: 33333 }], 200000);
  assert.equal(s.reduce((a, b) => a + b, 0), 200000);
  assert.deepEqual(s, [85714, 85714, 28572]);
  assert.deepEqual(splitBase([{ price: 0 }, { price: 0 }], 1001), [501, 500], 'giá 0 → chia đều');
});

test('hoa hồng tính trên tiền khách trả sau giảm giá (không ship), % bình quân 2 chữ số', () => {
  const c = ctx({ productRates: { 1: { rate: 10 }, 2: { rate: 5 } } });
  const r = computeCommission({ items: [{ productId: 1, qty: 1, price: 300000 }, { productId: 2, qty: 1, price: 100000 }], goodsTotal: 360000, source: 'link', partnerCode: 'A', ts: T }, c);
  assert.deepEqual(r.lines.map((l) => l.base), [270000, 90000]);
  assert.equal(r.commission, 27000 + 4500);
  assert.equal(r.rate, 8.75);
});

test('đơn gán tay không có sản phẩm: dòng "*" dùng % nguồn hoặc chiến dịch toàn bộ SP', () => {
  assert.equal(computeCommission({ items: [], goodsTotal: 500000, source: 'zalo', partnerCode: 'A', ts: T }, ctx()).commission, 40000);
  assert.equal(computeCommission({ items: [], goodsTotal: 500000, source: 'manual', partnerCode: 'A', ts: T }, ctx()).commission, 25000);
  const camps = [{ id: 'C', status: 'running', partners: ['A'], allProducts: true, allRate: 20, start: 0 }];
  assert.equal(computeCommission({ items: [], goodsTotal: 500000, source: 'manual', partnerCode: 'A', ts: T }, ctx({ campaigns: camps })).commission, 100000);
});

test('đối tác tự mua → 0', () => {
  const r = computeCommission({ items: [{ productId: 1, price: 100000 }], goodsTotal: 100000, source: 'self', partnerCode: 'A', ts: T }, ctx({ productRates: { 1: { rate: 20 } } }));
  assert.equal(r.commission, 0);
});

test('cấu hình ép số về khoảng hợp lệ', () => {
  const c = normalizeConfig({ windowDays: 500, payDay: 31, rates: { link: 99, zalo: -3 }, taxRate: 'x' });
  assert.equal(c.windowDays, 90); assert.equal(c.payDay, 28); assert.equal(c.rates.link, 50); assert.equal(c.rates.zalo, 0); assert.equal(c.taxRate, 10);
});
