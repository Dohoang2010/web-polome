import test from 'node:test';
import assert from 'node:assert/strict';
import { walletSummary, maxRedeemPoints, checkLedgerWrite, effectiveBase, reversal, referralRewardPoints } from '../server/points.js';
import { normalizeReferralConfig, DEFAULT_REFERRAL } from '../server/config.js';
import { setup, order } from './helpers.mjs';

test('ví điểm: số dư = tổng sổ cái, khả dụng = số dư − đang giữ', () => {
  const w = walletSummary([{ type: 'EARN', points: 5000, at: 1 }, { type: 'SPEND', points: -2000, at: 2 }, { type: 'REFUND', points: 500, at: 3 }, { type: 'ADJUSTMENT', points: 100, at: 4 }],
    [{ status: 'held', points: 1000 }, { status: 'used', points: 999 }]);
  assert.equal(w.balance, 3600); assert.equal(w.held, 1000); assert.equal(w.available, 2600);
  assert.equal(w.earned, 5100); assert.equal(w.spent, 1500);
});

test('số dư không bao giờ âm', () => {
  assert.equal(checkLedgerWrite(100, -101).code, 'INSUFFICIENT');
  assert.equal(checkLedgerWrite(100, -100).ok, true);
  assert.equal(checkLedgerWrite(0, 0).noop, true);
});

test('điểm dùng tối đa 10% tiền hàng, không vượt phần còn lại sau các giảm khác, không vượt khả dụng', () => {
  const base = { goodsTotal: 500000, maxPercent: 10, pointValue: 1, available: 1e9, wanted: 1e9 };
  assert.equal(maxRedeemPoints(base), 50000);
  assert.equal(maxRedeemPoints({ ...base, available: 1200 }), 1200);
  assert.equal(maxRedeemPoints({ ...base, referralDiscount: 470000 }), 30000);
  assert.equal(maxRedeemPoints({ ...base, pointValue: 2 }), 25000);
  assert.equal(maxRedeemPoints({ ...base, wanted: 0 }), 0);
});

test('thưởng giới thiệu làm tròn xuống; hoàn một phần trừ phần chênh (> 1.000đ); thu hồi tối đa bằng số dư', () => {
  assert.equal(referralRewardPoints(333333, 5, 1), 16666);
  assert.equal(effectiveBase(400000, 430000, 430000), 400000);
  assert.equal(effectiveBase(400000, 430000, 429500), 400000);   // chênh ≤ 1.000đ: bỏ qua
  assert.equal(effectiveBase(400000, 430000, 330000), 300000);
  assert.deepEqual(reversal(20000, 0, 5000), { take: 5000, need: 20000, partial: true });
  assert.deepEqual(reversal(20000, 15000, 99999), { take: 5000, need: 5000, partial: false });
});

test('cấu hình giới thiệu mặc định như shop cũ và bị kẹp khi sửa', () => {
  assert.deepEqual([DEFAULT_REFERRAL.giam, DEFAULT_REFERRAL.thuong, DEFAULT_REFERRAL.giaTriDiem, DEFAULT_REFERRAL.diemToiDaPhanTram, DEFAULT_REFERRAL.giuChoGio, DEFAULT_REFERRAL.theoDoiNgay], [5, 5, 1, 10, 72, 60]);
  const c = normalizeReferralConfig({ giam: 80, thuong: '', giaTriDiem: 0, bat: '0' }, DEFAULT_REFERRAL);
  assert.equal(c.giam, 50); assert.equal(c.thuong, 5); assert.equal(c.giaTriDiem, 0.01); assert.equal(c.bat, false);
});

test('dùng điểm: cần đăng nhập đúng SĐT; giữ khi đặt, trừ khi lưu đơn, hoàn khi huỷ', async () => {
  const { svc, store, user } = setup();
  await svc.adjustPoints({ phone: '0912000002', points: 80000, reason: 'Quà khai trương' }, 'chủ shop');
  assert.equal((await svc.reserve(null, order('PL1001', '0912000002', 500000, { points: 999999 }))).code, 'REQUIRE_AUTH');
  const r = await svc.reserve(user('0912000002'), order('PL1001', '0912000002', 500000, { points: 999999 }));
  assert.equal(r.points, 50000); assert.equal(r.pointsDiscount, 50000);
  let w = await svc.wallet('0912000002'); assert.equal(w.balance, 80000); assert.equal(w.available, 30000);
  await svc.orderCreated('PL1001');
  w = await svc.wallet('0912000002'); assert.equal(w.balance, 30000); assert.equal(w.held, 0);
  await svc.orderCreated('PL1001');   // gọi lại không trừ 2 lần
  assert.equal((await svc.wallet('0912000002')).balance, 30000);
  await svc.orderStatusChanged('PL1001', 'returned');
  assert.equal((await svc.wallet('0912000002')).balance, 80000);
  const types = (await store.listLedger({ phone: '0912000002' })).map((e) => e.type);
  assert.deepEqual(types, ['ADJUSTMENT', 'SPEND', 'REFUND']);
});

test('lưu đơn lỗi → release trả điểm ngay', async () => {
  const { svc, user } = setup();
  await svc.adjustPoints({ phone: '0912000002', points: 10000, reason: 'thử nghiệm' }, 'chủ shop');
  await svc.reserve(user('0912000002'), order('PL1002', '0912000002', 500000, { points: 10000 }));
  assert.equal((await svc.wallet('0912000002')).available, 0);
  await svc.release('PL1002');
  assert.equal((await svc.wallet('0912000002')).available, 10000);
});

test('cộng / trừ điểm tay: bắt buộc lý do, chống bấm 2 lần, không trừ quá số dư, có nhật ký', async () => {
  const { svc, store } = setup();
  assert.equal((await svc.adjustPoints({ phone: '0912000002', points: 100, reason: '' }, 'a')).code, 'NEED_REASON');
  assert.equal((await svc.adjustPoints({ phone: '0912000002', points: 0, reason: 'abc' }, 'a')).code, 'ZERO');
  assert.equal((await svc.adjustPoints({ phone: '0912000002', points: 2e8, reason: 'abc' }, 'a')).code, 'TOO_BIG');
  assert.equal((await svc.adjustPoints({ phone: '0912000002', points: -1, reason: 'abc' }, 'a')).code, 'INSUFFICIENT');
  const a = await svc.adjustPoints({ phone: '0912000002', points: 500, reason: 'bù lỗi', requestId: 'r1' }, 'nhân viên A');
  const b = await svc.adjustPoints({ phone: '0912000002', points: 500, reason: 'bù lỗi', requestId: 'r1' }, 'nhân viên A');
  assert.equal(a.balance, 500); assert.equal(b.dup, true);
  assert.equal((await svc.wallet('0912000002')).balance, 500);
  const e = (await store.listLedger({}))[0];
  assert.equal(e.by, 'nhân viên A'); assert.equal(e.note, 'bù lỗi'); assert.equal(e.before, 0); assert.equal(e.after, 500);
  assert.match((await store.listLog(5))[0].text, /\+500 điểm – bù lỗi – bởi nhân viên A/);
});

test('2 đơn cùng lúc không dùng trùng điểm', async () => {
  const { svc, user } = setup();
  await svc.adjustPoints({ phone: '0912000002', points: 30000, reason: 'thử nghiệm' }, 'a');
  const u = user('0912000002');
  const [a, b] = await Promise.all([svc.reserve(u, order('PL2001', '0912000002', 500000, { points: 30000 })), svc.reserve(u, order('PL2002', '0912000002', 500000, { points: 30000 }))]);
  assert.equal(a.points + b.points, 30000);
});

test('dòng hàng noPromo (vd hàng cấm khuyến mại) không tính vào tiền được giảm / dùng điểm', async () => {
  const { svc, user } = setup();
  await svc.adjustPoints({ phone: '0912000002', points: 100000, reason: 'thử nghiệm' }, 'a');
  const lines = [{ productId: 'f1', category: 'sua', total: 400000, noPromo: true }, { productId: 'm1', category: 'mien', total: 100000 }];
  const r = await svc.quote(user('0912000002'), { phone: '0912000002', goodsTotal: 500000, lines, points: 999999 });
  assert.equal(r.points, 10000); assert.equal(r.excludedGoods, 400000);
  const g = await svc.quote(null, { phone: '0912000002', goodsTotal: 500000, lines, useReferral: true, referralCode: '0912000001' });
  assert.equal(g.referralDiscount, 5000);
});
