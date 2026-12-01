import test from 'node:test';
import assert from 'node:assert/strict';
import { checkVoucher, eligibleBase, releaseTarget, voucherStatus } from '../server/voucher.js';
import { DAY_MS } from '../server/util.js';
import { setup, vn, order } from './helpers.mjs';

const T = vn('2026-12-10');
const V = (o = {}) => ({ code: 'VCAAAA1111', phone: '0912000002', source: 'STREAK_10', value: 10000, minOrder: 200000, scope: { loai: 'tatca', ds: [] }, startsAt: T - DAY_MS, expiresAt: T + 5 * DAY_MS, status: 'AVAILABLE', orderCode: '', ...o });

test('kiểm tra voucher: chủ sở hữu, trạng thái, hạn, đơn tối thiểu (mã lỗi như shop cũ)', () => {
  const ctx = { phone: '0912000002', goodsBase: 250000, now: T };
  assert.deepEqual(checkVoucher(V(), ctx), { ok: true, discount: 10000, base: 250000 });
  assert.equal(checkVoucher(null, ctx).code, 'VOUCHER_NOT_FOUND');
  assert.equal(checkVoucher(V({ phone: '0912000003' }), ctx).code, 'VOUCHER_NOT_FOUND');
  assert.equal(checkVoucher(V({ expiresAt: T }), ctx).code, 'VOUCHER_EXPIRED');
  assert.equal(checkVoucher(V({ status: 'USED' }), ctx).code, 'VOUCHER_USED');
  assert.equal(checkVoucher(V({ status: 'REVOKED' }), ctx).code, 'VOUCHER_REVOKED');
  assert.equal(checkVoucher(V({ status: 'RESERVED', orderCode: 'PL1' }), ctx).code, 'VOUCHER_RESERVED');
  assert.equal(checkVoucher(V({ status: 'RESERVED', orderCode: 'PL1' }), { ...ctx, orderCode: 'PL1' }).ok, true);   // giữ cho chính đơn này
  assert.equal(checkVoucher(V({ startsAt: T + 1 }), ctx).code, 'VOUCHER_NOT_STARTED');
  assert.equal(checkVoucher(V(), { ...ctx, goodsBase: 199999 }).code, 'VOUCHER_MIN');
  assert.equal(checkVoucher(V({ value: 300000 }), ctx).discount, 250000);   // không giảm quá tiền hàng
});

test('phạm vi danh mục: chỉ tính phần tiền của sản phẩm thuộc danh mục', () => {
  const lines = [{ productId: 'a', category: 'sua', total: 300000 }, { productId: 'b', category: 'mien', total: 100000 }];
  assert.equal(eligibleBase({ loai: 'danhmuc', ds: ['sua'] }, 400000, lines), 300000);
  assert.equal(eligibleBase({ loai: 'danhmuc', ds: ['sua'] }, 200000, lines), 150000);   // tiền hàng sau giảm chia theo tỉ lệ
  assert.equal(eligibleBase({ loai: 'sanpham', ds: ['x'] }, 400000, lines), 0);
  const v = V({ scope: { loai: 'sanpham', ds: ['x'] } });
  assert.equal(checkVoucher(v, { phone: '0912000002', goodsBase: 400000, lines, now: T }).code, 'VOUCHER_SCOPE');
  assert.equal(voucherStatus(V({ expiresAt: T - 1 }), T), 'EXPIRED');
});

test('trả voucher: còn hạn → AVAILABLE, hết hạn → EXPIRED, đã thu hồi / của đơn khác → giữ nguyên', () => {
  assert.deepEqual(releaseTarget(V({ status: 'RESERVED', orderCode: 'PL1' }), 'PL1', T), { status: 'AVAILABLE', event: 'RELEASED' });
  assert.deepEqual(releaseTarget(V({ status: 'USED', orderCode: 'PL1' }), 'PL1', T), { status: 'AVAILABLE', event: 'RESTORED' });
  assert.deepEqual(releaseTarget(V({ status: 'USED', orderCode: 'PL1', expiresAt: T - 1 }), 'PL1', T), { status: 'EXPIRED', event: 'RESTORED' });
  assert.equal(releaseTarget(V({ status: 'REVOKED', orderCode: 'PL1' }), 'PL1', T), null);
  assert.equal(releaseTarget(V({ status: 'USED', orderCode: 'PL2' }), 'PL1', T), null);
});

async function withVoucher() {
  const s = setup({ at: vn('2026-12-12') });
  const r = await s.svc.checkIn('0912000002');   // 12/12 = ngày đôi → voucher 30.000đ
  s.code = r.vouchers[0].code; return s;
}

test('luồng voucher: giữ cho đơn → đã dùng → đơn huỷ trong hạn theo dõi → hoàn lại AVAILABLE', async () => {
  const { svc, store, user, code } = await withVoucher();
  const u = user('0912000002');
  const q = await svc.quote(u, order('', '0912000002', 300000, { voucherCode: code }));
  assert.equal(q.voucherDiscount, 30000); assert.equal((await store.getVoucher(code)).status, 'AVAILABLE');   // xem trước không ghi
  const r = await svc.reserve(u, order('PL0001', '0912000002', 300000, { voucherCode: code }));
  assert.equal(r.ok, true); assert.equal(r.voucherDiscount, 30000);
  assert.equal((await store.getVoucher(code)).status, 'RESERVED');
  const r2 = await svc.reserve(u, order('PL0002', '0912000002', 300000, { voucherCode: code }));
  assert.equal(r2.code, 'VOUCHER_RESERVED');                                      // không dùng 1 voucher cho 2 đơn
  const again = await svc.reserve(u, order('PL0001', '0912000002', 320000, { voucherCode: code }));
  assert.equal(again.ok, true);                                                   // bấm đặt lại cùng đơn: tính lại, không giữ trùng
  assert.equal((await store.listHolds({ status: 'held' })).length, 1);
  await svc.orderCreated('PL0001');
  assert.equal((await store.getVoucher(code)).status, 'USED');
  await svc.orderStatusChanged('PL0001', 'cancelled');
  const v = await store.getVoucher(code);
  assert.equal(v.status, 'AVAILABLE'); assert.equal(v.orderCode, '');
  const events = (await store.listVoucherLog({ code })).map((e) => e.event);
  assert.deepEqual(events, ['ISSUED', 'RESERVED', 'RELEASED', 'RESERVED', 'USED', 'RESTORED']);
});

test('dùng voucher bắt buộc đăng nhập đúng SĐT đặt hàng', async () => {
  const { svc, user, code } = await withVoucher();
  assert.equal((await svc.reserve(null, order('PL0003', '0912000002', 300000, { voucherCode: code }))).code, 'REQUIRE_AUTH_VC');
  assert.equal((await svc.reserve(user('0912000003'), order('PL0003', '0912000002', 300000, { voucherCode: code }))).code, 'REQUIRE_AUTH_VC');
  assert.equal((await svc.validateVoucher(user('0912000003'), { code, goodsTotal: 300000 })).code, 'VOUCHER_NOT_FOUND');
  assert.equal((await svc.validateVoucher(user('0912000002'), { code, goodsTotal: 300000 })).discount, 30000);
});

test('chạy nền: voucher quá hạn → EXPIRED; giữ chỗ quá 72 giờ chưa thấy đơn → trả lại', async () => {
  const { svc, store, clock, user, code } = await withVoucher();
  await svc.reserve(user('0912000002'), order('PL0004', '0912000002', 300000, { voucherCode: code }));
  clock.t += 73 * 3600e3;
  const r = await svc.runScheduled();
  assert.equal(r.released, 1);
  assert.equal((await store.getVoucher(code)).status, 'AVAILABLE');
  clock.t += 31 * 86400e3;
  assert.equal((await svc.runScheduled()).expired, 1);
  assert.equal((await store.getVoucher(code)).status, 'EXPIRED');
});

test('thu hồi voucher: bắt buộc lý do, không thu hồi voucher đã dùng', async () => {
  const { svc, store, user, code } = await withVoucher();
  assert.equal((await svc.revokeVoucher(code, 'x', 'admin')).code, 'NEED_REASON');
  await svc.reserve(user('0912000002'), order('PL0005', '0912000002', 300000, { voucherCode: code }));
  await svc.orderCreated('PL0005');
  assert.equal((await svc.revokeVoucher(code, 'gian lận', 'admin')).code, 'USED');
  const s2 = await withVoucher();
  assert.equal((await s2.svc.revokeVoucher(s2.code, 'tạo nhầm', 'admin')).ok, true);
  assert.equal((await s2.store.getVoucher(s2.code)).status, 'REVOKED');
  await s2.svc.orderStatusChanged('PLX', 'cancelled');
  assert.equal((await s2.store.getVoucher(s2.code)).status, 'REVOKED');   // thu hồi rồi thì không bao giờ tự quay lại
  void store;
});
