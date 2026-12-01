// Kiểm thử: trạng thái đơn (giao / huỷ / hoàn), chốt kỳ ngày 10, thuế TNCN.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyStatus, buildPeriod, computeTax, isCloseDue, mapHostStatus, partnerBuckets, periodCutoff } from '../server/payout.js';
import { normalizeConfig } from '../server/config.js';

const DAY = 864e5;
const vn = (y, m, d, h = 9) => Date.UTC(y, m - 1, d, h - 7);   // giờ Việt Nam → mốc UTC
const cfg = normalizeConfig({});
const P = { code: 'MAI', status: 'approved', taxType: 'individual' };
const ord = (o) => ({ code: 'D' + Math.random().toString(36).slice(2, 8), partnerCode: 'MAI', status: 'pending', commission: 0, goodsTotal: 0, rate: 10, periodId: null, deductedIn: null, ...o });

test('đọc trạng thái chữ tự do của Polome (như HCK)', () => {
  assert.equal(mapHostStatus('Đã giao hàng'), 'delivered');
  assert.equal(mapHostStatus('Hoàn tất'), 'delivered');
  assert.equal(mapHostStatus('Đã hủy'), 'cancelled');
  assert.equal(mapHostStatus('Đã huỷ'), 'cancelled');
  assert.equal(mapHostStatus('Đã hoàn hàng'), 'returned');
  assert.equal(mapHostStatus('Yêu cầu trả hàng'), 'return_requested');
  assert.equal(mapHostStatus('Đang giao'), 'shipping');
  assert.equal(mapHostStatus('delivered'), 'delivered');
});

test('Chờ giao → Đã giao; huỷ trước khi giao → Đã huỷ; trạng thái trung gian không đổi gì', () => {
  const o = ord({ commission: 10000, goodsTotal: 100000 });
  assert.deepEqual(applyStatus(o, 'delivered', { at: 5 }), { status: 'delivered', deliveredAt: 5, updatedAt: 5 });
  assert.equal(applyStatus(o, 'Đã huỷ', { at: 5 }).status, 'cancelled');
  assert.equal(applyStatus(o, 'Đang giao', { at: 5 }), null);
  assert.equal(applyStatus(ord({ status: 'cancelled' }), 'delivered', { at: 5 }), null, 'đơn đã huỷ không sống lại');
});

test('hoàn một phần trước khi giao xong → tính lại hoa hồng theo % đã chốt lúc đặt', () => {
  const p = applyStatus(ord({ commission: 10000, goodsTotal: 100000, rate: 10 }), 'delivered', { at: 1, goodsTotal: 70000 });
  assert.equal(p.goodsTotal, 70000); assert.equal(p.commission, 7000);
});

test('hoàn hàng sau khi giao: chưa vào kỳ → bỏ; đã vào kỳ → ghi chú trừ lại kỳ sau', () => {
  const a = applyStatus(ord({ status: 'delivered' }), 'returned', { at: 1 });
  assert.equal(a.status, 'returned'); assert.match(a.note, /không tính/);
  const b = applyStatus(ord({ status: 'delivered', periodId: 'KY261210-MAI' }), 'Đã hoàn hàng', { at: 1 });
  assert.equal(b.status, 'returned'); assert.match(b.note, /trừ lại ở kỳ sau/);
});

test('thuế TNCN: cá nhân từ 2.000.000đ → 10%; dưới ngưỡng, cam kết 08, doanh nghiệp → 0', () => {
  assert.equal(computeTax(2000000, 'individual', cfg).tax, 200000);
  assert.equal(computeTax(1999999, 'individual', cfg).tax, 0);
  assert.equal(computeTax(5000000, 'commit08', cfg).tax, 0);
  assert.equal(computeTax(5000000, 'business', cfg).tax, 0);
  assert.equal(computeTax(3000000, 'individual', normalizeConfig({ taxRate: 5, taxThreshold: 5000000 })).tax, 0, 'ngưỡng / tỉ lệ chỉnh được');
});

test('chốt kỳ ngày 10/12: chỉ gom đơn giao đến hết mốc (10/12 − 7 ngày), chưa vào kỳ', () => {
  const close = vn(2026, 12, 10, 9);
  const cut = periodCutoff(close, 7);
  const orders = [
    ord({ code: 'A', status: 'delivered', deliveredAt: cut, commission: 150000 }),          // đúng mốc → vào kỳ
    ord({ code: 'B', status: 'delivered', deliveredAt: cut + 1, commission: 90000 }),       // sau mốc 1 ms → kỳ sau
    ord({ code: 'C', status: 'delivered', deliveredAt: cut - DAY, commission: 50000, periodId: 'KY261110-MAI' }), // đã vào kỳ trước
    ord({ code: 'D', status: 'pending', commission: 70000 }),
    ord({ code: 'E', status: 'cancelled', commission: 70000 }),
    ord({ code: 'F', status: 'delivered', deliveredAt: cut - DAY, commission: 30000, partnerCode: 'KHAC' }),
  ];
  const b = buildPeriod(P, orders, { closeAt: close, config: cfg });
  assert.deepEqual(b.includeCodes, ['A']);
  assert.equal(b.period.id, 'KY261210-MAI'); assert.equal(b.period.month, '2026-12');
  assert.equal(b.period.gross, 150000); assert.equal(b.period.tax, 0); assert.equal(b.period.net, 150000);
});

test('hoàn hàng sau khi đã trả → trừ vào kỳ sau; tổng ≤ 0 → không lập kỳ (dồn sang tháng sau)', () => {
  const close = vn(2027, 1, 10);
  const returned = ord({ code: 'R', status: 'returned', periodId: 'KY261210-MAI', commission: 100000 });
  const fresh = ord({ code: 'N', status: 'delivered', deliveredAt: close - 10 * DAY, commission: 2500000 });
  const b = buildPeriod(P, [returned, fresh], { closeAt: close, config: cfg });
  assert.equal(b.period.adjustment, -100000); assert.equal(b.period.taxable, 2400000);
  assert.equal(b.period.tax, 240000); assert.equal(b.period.net, 2160000);
  assert.deepEqual(b.deductCodes, ['R']);
  const small = ord({ code: 'S', status: 'delivered', deliveredAt: close - 10 * DAY, commission: 60000 });
  assert.equal(buildPeriod(P, [returned, small], { closeAt: close, config: cfg }), null);
  assert.equal(buildPeriod(P, [ord({ status: 'returned', periodId: null, commission: 9 })], { closeAt: close, config: cfg }), null, 'hoàn trước khi trả: không trừ gì');
});

test('đối tác chờ duyệt / từ chối không lập kỳ; đã khoá vẫn được trả phần đã phát sinh', () => {
  const o = [ord({ status: 'delivered', deliveredAt: 0, commission: 1000 })];
  assert.equal(buildPeriod({ ...P, status: 'pending' }, o, { closeAt: vn(2026, 12, 10), config: cfg }), null);
  assert.ok(buildPeriod({ ...P, status: 'locked' }, o, { closeAt: vn(2026, 12, 10), config: cfg }));
});

test('mã kỳ không trùng khi chốt 2 lần trong ngày', () => {
  const o = [ord({ status: 'delivered', deliveredAt: 0, commission: 1000 })];
  const b = buildPeriod(P, o, { closeAt: vn(2026, 12, 10), config: cfg, takenIds: new Set(['KY261210-MAI']) });
  assert.equal(b.period.id, 'KY261210-MAI-2');
});

test('tự chốt: từ ngày 10 mỗi tháng 1 lần; máy chủ nghỉ ngày 10 thì ngày 11 vẫn chốt; tính theo giờ Việt Nam', () => {
  assert.equal(isCloseDue(vn(2026, 12, 9, 23), 10, '2026-11'), false);
  assert.equal(isCloseDue(vn(2026, 12, 10, 0), 10, '2026-11'), true, '00:xx ngày 10 giờ VN (vẫn là ngày 9 theo UTC)');
  assert.equal(isCloseDue(vn(2026, 12, 11), 10, '2026-11'), true);
  assert.equal(isCloseDue(vn(2026, 12, 20), 10, '2026-12'), false, 'tháng này chốt rồi');
  assert.equal(isCloseDue(vn(2027, 1, 10), 10, '2026-12'), true);
});

test('số liệu bảng điều khiển đối tác', () => {
  const now = vn(2026, 12, 20);
  const orders = [
    ord({ status: 'pending', commission: 1000 }),
    ord({ status: 'delivered', deliveredAt: now - 3 * DAY, commission: 2000 }),
    ord({ status: 'delivered', deliveredAt: now - 8 * DAY, commission: 4000 }),
    ord({ status: 'delivered', deliveredAt: now - 30 * DAY, commission: 8000, periodId: 'K1' }),
    ord({ status: 'cancelled', commission: 16000 }),
  ];
  const periods = [{ status: 'unpaid', net: 8000, tax: 0 }, { status: 'paid', net: 9000, tax: 1000 }];
  assert.deepEqual(partnerBuckets(orders, periods, { now, returnDays: 7 }), { orderCount: 4, pending: 1000, inReturnWindow: 2000, payable: 4000, awaitingTransfer: 8000, paid: 9000, tax: 1000 });
});
