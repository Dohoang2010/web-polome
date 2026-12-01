// Kiểm thử mã giảm giá – các trường hợp chép từ HCK tools/kiem-thu/gia-gio-hang.test.js ("mã giảm giá: %, có trần, …") + thêm lượt dùng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyCoupon, publicCoupons, couponText } from '../server/coupon.js';
import { tinhGio } from '../server/pricing.js';
import { T, NOW, coupon, ctx } from './_du-lieu.mjs';

const C = [
  coupon({ code: 'G10', value: 10, min: 500000 }),
  coupon({ code: 'G10TRAN', value: 10, max: 30000 }),
  coupon({ code: 'BOT50', type: 'fixed', value: 50000 }),
  coupon({ code: 'SHIP', type: 'ship', value: 0 }),
  coupon({ code: 'CU', type: 'fixed', value: 50000, end: T('2026-11-01T00:00') }),
  coupon({ code: 'SAP', type: 'fixed', value: 50000, start: T('2026-12-10T00:00') }),
  coupon({ code: 'SUA15', scope: 'product', value: 15, products: [4] }),
  coupon({ code: 'RIENG', scope: 'private', type: 'fixed', value: 20000 }),
];
const ap = (code, base, lines, x = {}) => applyCoupon(code, base, lines, { coupons: C, now: NOW, ...x });

test('mã giảm giá như HCK: sai mã, không phân biệt hoa thường, đơn tối thiểu, trần, không giảm quá tiền hàng, freeship', () => {
  assert.equal(ap('KHONGCO', 1000000).ok, false);
  assert.equal(ap('KHONGCO', 1000000).msg, 'Mã giảm giá không hợp lệ');
  assert.deepEqual([ap('g10', 1000000).ok, ap('g10', 1000000).discount], [true, 100000]);
  assert.equal(ap('G10', 400000).ok, false);
  assert.match(ap('G10', 400000).msg, /từ 500\.000/);
  assert.equal(ap('G10TRAN', 1000000).discount, 30000);
  assert.equal(ap('BOT50', 30000).discount, 30000);
  assert.equal(ap('SHIP', 200000).freeship, true);
  assert.match(ap('CU', 1000000).msg, /hết hạn/);
  assert.match(ap('SAP', 1000000).msg, /chưa đến/);
  assert.equal(ap('G10', 1000000, [], { now: T('2026-11-01T00:00') }).ok, true);
  assert.equal(ap('CU', 1000000, [], { now: T('2026-10-31T23:59') }).ok, true, 'trước giờ hết hạn vẫn dùng được');
});

test('mã theo sản phẩm: chỉ tính trên tiền sản phẩm áp dụng; giỏ không có sản phẩm đó thì báo; phần trong combo không tính', () => {
  const ls = [{ id: 4, total: 840000 }, { id: 1, total: 100000 }];
  assert.equal(ap('SUA15', 940000, ls).discount, Math.round(840000 * 0.15));
  assert.match(ap('SUA15', 100000, [{ id: 1, total: 100000 }]).msg, /chưa có sản phẩm/);
  assert.equal(ap('SUA15', 940000, [{ id: 4, total: 840000, eligibleTotal: 420000 }, { id: 1, total: 100000 }]).discount, Math.round(940000 * 420000 / 940000 * 0.15));
  const sauGiam = ap('SUA15', 470000, ls);   // base đã giảm chung 50% → phần sản phẩm theo tỉ lệ
  assert.equal(sauGiam.discount, Math.round(Math.round(470000 * 840000 / 940000) * 0.15));
});

test('mã: chỉ đơn đầu, hết tổng lượt, mỗi SĐT 1 lần (câu báo như HCK)', () => {
  const D = [coupon({ code: 'DAU', firstOrderOnly: true }), coupon({ code: 'GH', totalLimit: 100 }), coupon({ code: 'MOT', oncePerCustomer: true })];
  const a = (code, x) => applyCoupon(code, 500000, [], { coupons: D, now: NOW, ...x });
  assert.equal(a('DAU', { customer: { hasOrdered: false } }).ok, true);
  assert.equal(a('DAU', { customer: { hasOrdered: true } }).msg, 'Mã chỉ dành cho khách mua lần đầu');
  assert.equal(a('GH', { usage: { total: 99 } }).ok, true);
  assert.equal(a('GH', { usage: { total: 100 } }).msg, 'Mã đã hết lượt sử dụng');
  assert.equal(a('MOT', { usage: { byCustomer: 0 } }).ok, true);
  assert.match(a('MOT', { usage: { byCustomer: 1 } }).msg, /1 lần cho mỗi khách/);
  assert.equal(applyCoupon('G10', 900000, [], { coupons: [coupon({ off: true })], now: NOW }).ok, false, 'mã đã tắt');
});

test('mã riêng tư: dùng được khi gõ đúng nhưng không bao giờ hiện công khai; danh sách công khai lọc theo sản phẩm và thời gian', () => {
  assert.equal(ap('rieng', 100000).discount, 20000);
  const pub = publicCoupons(C, NOW).map((c) => c.code);
  assert.ok(!pub.includes('RIENG')); assert.ok(!pub.includes('CU')); assert.ok(!pub.includes('SAP'));
  assert.ok(pub.includes('G10') && pub.includes('SUA15'));
  assert.ok(!publicCoupons(C, NOW, 1).map((c) => c.code).includes('SUA15'), 'mã sữa không hiện ở sản phẩm khác');
  assert.equal(couponText(C[1]), 'Giảm 10% (tối đa 30.000₫)');
  assert.equal(couponText(C[0]), 'Giảm 10% · đơn từ 500.000₫');
});

test('tinhGio: mỗi đơn 1 mã; mã sai trả câu báo và không giảm; mã bị thay bằng ưu đãi tốt hơn thì báo rõ', () => {
  const r = tinhGio([{ id: 1, q: 6 }], ctx({ coupons: C }, { coupon: 'g10' }));
  assert.deepEqual([r.coupon, r.couponDiscount, r.discount], ['G10', 60000, 60000]);
  const sai = tinhGio([{ id: 1, q: 1 }], ctx({ coupons: C }, { coupon: 'ABC' }));
  assert.deepEqual([sai.coupon, sai.couponDiscount, sai.couponMsg], ['', 0, 'Mã giảm giá không hợp lệ']);
  const tier = { enabled: true, verifiedOnly: true, levels: [{ key: 'new', label: 'Khách mới', min: 0, pct: 0 }, { key: 'gold', label: 'Gold', min: 1, pct: 12 }] };
  const thay = tinhGio([{ id: 1, q: 6 }], ctx({ coupons: C, settings: { tiers: tier } }, { coupon: 'G10', customer: { verified: true, spend: 5 } }));
  assert.equal(thay.coupon, ''); assert.match(thay.couponMsg, /có lợi hơn mã G10/);
});
