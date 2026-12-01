// Tổng quan doanh thu + khoảng ngày giờ Việt Nam (luật HCK apiThongKe / m-dashboard.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveRange, previousRange, vnDayKey, vnHour, toCsv, csvCell } from '../server/util.js';
import { normalizeOrder } from '../server/orders.js';
import { computeOverview, fillSeries, compare, peakHours } from '../server/stats.js';

const T = (iso) => Date.parse(iso);   // iso có +07:00
const ord = (code, at, phone, total, status = 'delivered', extra = {}) => normalizeOrder({ code, createdAt: at, status, customer: { name: 'Khách ' + code, phone },
  items: [{ productId: 'p1', name: 'Mì gạo [GIẢ]', qty: 2, price: Math.round(total / 2) }], total, ...extra });

test('khoảng ngày tính theo giờ Việt Nam (23:30 giờ UTC đã là ngày hôm sau ở VN)', () => {
  const now = T('2026-12-01T00:30:00+07:00');          // = 30/11 17:30 UTC
  assert.equal(vnDayKey(now), '2026-12-01');
  const r = resolveRange({ preset: 'today' }, now);
  assert.equal(r.from, '2026-12-01'); assert.equal(r.to, '2026-12-01');
  assert.equal(r.start, T('2026-12-01T00:00:00+07:00')); assert.equal(r.end, T('2026-12-02T00:00:00+07:00'));
  assert.equal(vnHour(T('2026-12-01T23:10:00+07:00')), 23);
});

test('các mốc: 7 / 30 / 90 ngày tính cả hôm nay, tháng này, tự chọn, kỳ trước cùng độ dài', () => {
  const now = T('2026-12-15T10:00:00+07:00');
  assert.deepEqual([resolveRange({ preset: '7' }, now).from, resolveRange({ preset: '7' }, now).days], ['2026-12-09', 7]);
  assert.equal(resolveRange({ preset: '30' }, now).from, '2026-11-16');
  assert.equal(resolveRange({ preset: '90' }, now).days, 90);
  assert.equal(resolveRange({ preset: 'month' }, now).from, '2026-12-01');
  const c = resolveRange({ preset: 'custom', from: '2026-12-10', to: '2026-12-01' }, now);   // đảo ngược thì tự đổi chỗ
  assert.deepEqual([c.from, c.to, c.days], ['2026-12-01', '2026-12-10', 10]);
  assert.throws(() => resolveRange({ preset: 'custom', from: '2025-01-01', to: '2026-12-01' }, now), /tối đa/);
  assert.throws(() => resolveRange({ preset: 'custom', from: 'abc', to: '2026-12-01' }, now));
  assert.equal(resolveRange({ preset: 'xyz' }, now).preset, '30');
  const p = previousRange(resolveRange({ preset: '7' }, now));
  assert.deepEqual([p.from, p.to, p.days], ['2026-12-02', '2026-12-08', 7]);
});

test('doanh thu bỏ đơn huỷ / hoàn / yêu cầu hoàn và yêu cầu gọi lại; đếm huỷ riêng; giá trị TB/đơn làm tròn', () => {
  const now = T('2026-12-10T12:00:00+07:00'); const r = resolveRange({ preset: '7' }, now);
  const orders = [
    ord('A1', T('2026-12-05T09:00:00+07:00'), '0901000001', 300000),
    ord('A2', T('2026-12-06T21:00:00+07:00'), '0901000002', 200001),
    ord('A3', T('2026-12-07T10:00:00+07:00'), '0901000003', 500000, 'Đã huỷ'),
    ord('A4', T('2026-12-07T11:00:00+07:00'), '0901000004', 400000, 'Yêu cầu hoàn hàng'),
    ord('A5', T('2026-12-08T11:00:00+07:00'), '0901000005', 100000, 'returned'),
    ord('CB', T('2026-12-08T12:00:00+07:00'), '0901000006', 0, 'pending', { type: 'callback' }),
    ord('OLD', T('2026-11-01T12:00:00+07:00'), '0901000001', 999999),   // trước kỳ
    ord('LATE', T('2026-12-11T00:00:01+07:00'), '0901000009', 777777),  // sau kỳ
  ];
  const o = computeOverview(orders, r);
  assert.equal(o.revenue, 500001); assert.equal(o.orders, 2); assert.equal(o.aov, 250001);
  assert.equal(o.cancelled, 3); assert.equal(o.cancelledAmount, 1000000); assert.equal(o.callbacks, 1);
  assert.equal(o.buyers, 2);
  assert.equal(o.newBuyers, 1, 'khách 0901000001 đã mua trước kỳ → không phải khách mới');
  assert.equal(o.byHour[9], 1); assert.equal(o.byHour[21], 1);
  assert.equal(o.topProducts[0].qty, 4);
  assert.equal(o.series.unit, 'day'); assert.equal(o.series.points.length, 7);
  assert.equal(o.series.points.find((x) => x.key === '2026-12-05').revenue, 300000);
  assert.equal(o.series.points.find((x) => x.key === '2026-12-04').revenue, 0, 'ngày không có đơn = 0');
  assert.equal(o.recent.length, 5, 'đơn gần đây gồm cả đơn huỷ, không gồm gọi lại');
  assert.equal(o.recent[0].code, 'A5');
});

test('biểu đồ: ≤ 62 ngày theo ngày, ≤ 200 ngày theo tuần, dài hơn theo tháng', () => {
  assert.equal(fillSeries([], '2026-01-01', '2026-03-03').unit, 'day');      // 62 ngày
  const w = fillSeries([{ day: '2026-01-08', revenue: 5, orders: 1 }], '2026-01-01', '2026-03-04');
  assert.equal(w.unit, 'week'); assert.equal(w.points.length, 9); assert.equal(w.points[1].revenue, 5); assert.equal(w.points[1].from, '2026-01-08');
  const m = fillSeries([{ day: '2026-02-10', revenue: 7, orders: 1 }], '2026-01-01', '2026-12-31');
  assert.equal(m.unit, 'month'); assert.equal(m.points.length, 12); assert.equal(m.points[1].key, '2026-02'); assert.equal(m.points[1].revenue, 7);
});

test('so với kỳ trước: % thay đổi, kỳ trước 0 → null; giờ cao điểm', () => {
  const c = compare({ revenue: 150, orders: 3, aov: 50, buyers: 3, newBuyers: 0, cancelled: 1 }, { from: 'a', to: 'b', revenue: 100, orders: 0, aov: 50, buyers: 4, newBuyers: 0, cancelled: 2 });
  assert.equal(c.revenue.pct, 50); assert.equal(c.orders.pct, null); assert.equal(c.buyers.pct, -25); assert.equal(c.aov.pct, 0);
  const byHour = Array(24).fill(0); byHour[20] = 5; byHour[9] = 5; byHour[12] = 2;
  assert.deepEqual(peakHours(byHour).map((x) => x.h), [9, 20, 12]);
});

test('sản phẩm sắp hết (≤ 5, không tính hàng ẩn) và tài khoản mới đăng ký trong kỳ', () => {
  const now = T('2026-12-10T12:00:00+07:00'); const r = resolveRange({ preset: 'today' }, now);
  const o = computeOverview([], r, { products: [{ id: 1, name: 'A', stock: 3 }, { id: 2, name: 'B', stock: 9 }, { id: 3, name: 'C', stock: 0, hidden: true }, { id: 4, name: 'D' }],
    accounts: [{ phone: '0901', createdAt: '2026-12-10T08:00:00+07:00' }, { phone: '0902', createdAt: '2026-12-09T08:00:00+07:00' }] });
  assert.deepEqual(o.lowStock.map((x) => x.id), [1]); assert.equal(o.productsHidden, 1); assert.equal(o.newAccounts, 1);
});

test('CSV: có BOM, chặn công thức Excel, giữ số âm', () => {
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell('+84901'), `"'+84901"`);
  assert.equal(csvCell(-5000), '"-5000"');
  assert.ok(toCsv([['a', 'b']]).startsWith('﻿"a","b"'));
});
