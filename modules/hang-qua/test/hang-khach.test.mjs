// Kiểm thử luật hạng khách (thuần). Dữ liệu GIẢ. Bảng hạng lấy từ gói 09 (DEFAULT_TIERS) – không chép.
// Luật HCK: tổng chi tiêu bỏ đơn huỷ/hoàn và dòng "gọi lại" (tinhChiTieu); Silver 5tr 5% → Platinum 100tr 12%;
// chỉ giảm khi khách xác thực đúng SĐT; hạng và mã không cộng dồn, lấy mức lợi hơn, bằng nhau giữ hạng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spendFromOrders, isCountedOrder, tierProgress, verification, tierCouponNote } from '../server/tier.js';
import { configFromEnv } from '../server/config.js';
import { DEFAULT_TIERS, tierOf, tinhGio } from '../../khuyen-mai/server/index.js';

const L = DEFAULT_TIERS.levels;
const don = (total, status = 'Đã giao', x = {}) => ({ code: 'DH' + total, phone: '0912345678', total, status, createdAt: '2026-11-20T10:00:00+07:00', ...x });

test('tổng chi tiêu: bỏ đơn huỷ / hoàn / gọi lại (có dấu, không dấu, tiếng Anh), bỏ đơn của số khác', () => {
  const orders = [don(3000000), don(2500000, 'Đang giao'), don(9000000, 'Đã huỷ'), don(8000000, 'Đã hủy'), don(7000000, 'Đã hoàn hàng'),
    don(6000000, 'Yêu cầu hoàn hàng'), don(5000000, 'cancelled'), don(4000000, 'returned'), don(1000000, '', { type: 'Yêu cầu gọi lại' }),
    don(500000, 'Chờ xác nhận', { phone: '+84 912 345 678' }), don(99000000, 'Đã giao', { phone: '0987654321' }), don(1, 'Đã giao', { cancelled: true })];
  assert.deepEqual(spendFromOrders(orders, '0912345678'), { spend: 6000000, count: 3, hasOrdered: true, lastAt: Date.parse('2026-11-20T10:00:00+07:00') });
  assert.deepEqual(spendFromOrders([], '0912345678'), { spend: 0, count: 0, hasOrdered: false, lastAt: null });
  assert.equal(isCountedOrder({ total: 1, status: 'Hoàn tất' }), false, 'chữ "hoàn" bị loại như HCK /hoàn/ – chủ shop đổi danh sách nếu Polome có trạng thái "Hoàn tất"');
  assert.equal(isCountedOrder({ total: 1, status: 'Hoàn tất' }, ['huy', 'hoan hang']), true);
  const env = configFromEnv({ POLOME_HQ_EXCLUDE_STATUSES: 'huy, hoan hang', POLOME_HQ_CACHE_SECONDS: '0', POLOME_HQ_REQUIRE_OTP: '1' });
  assert.deepEqual(env, { cacheSeconds: 0, excludeStatuses: ['huy', 'hoan hang'], requireOtp: true });
  assert.deepEqual(configFromEnv({}), { cacheSeconds: 300, excludeStatuses: configFromEnv({}).excludeStatuses, requireOtp: false });
});

test('hạng + tiến độ: cùng kết quả với tierOf của gói 09 ở mọi mốc; % tiến độ và số tiền còn thiếu', () => {
  for (const s of [0, 1, 4999999, 5000000, 19999999, 20000000, 39999999, 40000000, 99999999, 100000000, 5e8]) assert.equal(tierProgress(s, L).current.key, tierOf(s, L).key, `chi ${s}`);
  const p = tierProgress(12500000, L);
  assert.deepEqual([p.current.label, p.next.label, p.need, p.percent], ['Silver', 'Gold', 7500000, 50]);
  const top = tierProgress(150000000, L);
  assert.deepEqual([top.current.label, top.next, top.need, top.percent], ['Platinum', null, 0, 100]);
  assert.deepEqual(tierProgress(0, L).ladder.map((l) => l.current), [true, false, false, false, false]);
  assert.equal(tierProgress(6e6, [...L].reverse()).current.label, 'Silver', 'bảng hạng không xếp sẵn vẫn đúng');
});

test('xác thực: phải đăng nhập, đúng số tài khoản; bật requireOtp thì cần SĐT đã xác thực OTP (gói 06)', () => {
  assert.deepEqual(verification(null, '0912345678'), { verified: false, reason: 'login', phone: '0912345678' });
  const u = { id: 'u1', phone: '0912 345 678' };
  assert.equal(verification(u, '0912345678').verified, true);
  assert.equal(verification(u, '').verified, true, 'không nhập số → dùng số tài khoản');
  assert.equal(verification(u, '0987654321').reason, 'phone');
  assert.equal(verification(u, '0912345678', { requireOtp: true }).reason, 'otp');
  assert.equal(verification({ ...u, verifiedBy: 'otp' }, '0912345678', { requireOtp: true }).verified, true);
  assert.equal(verification(u, '0912345678', { requireOtp: true, otpVerified: true }).verified, true);
});

const SP = [{ id: 1, name: 'Miến thử', slug: 'mien', price: 1000000, stock: 99 }];
const COUPON = (value) => ({ code: 'GIAM', name: '', scope: 'shop', type: 'fixed', value, max: 0, min: 0, start: null, end: null, products: [], firstOrderOnly: false, totalLimit: 0, oncePerCustomer: false, off: false });
const gio = (customer, coupon, x = {}) => tinhGio([{ id: 1, q: 2 }], { now: Date.parse('2026-12-05T10:00:00+07:00'), products: SP, shipping: { fee: 0, freeshipMin: 0 },
  promo: { coupons: coupon ? [COUPON(coupon)] : [], settings: { tiers: { ...DEFAULT_TIERS, enabled: true } }, ...x }, coupon: coupon ? 'GIAM' : '', customer });

test('dòng giải thích hạng – mã ở giỏ: lấy mức lợi hơn, bằng nhau giữ hạng, chưa đăng nhập / khác số / chưa OTP', () => {
  const gold = { phone: '0912345678', verified: true, spend: 25000000 };   // Gold 7% của 2.000.000 = 140.000
  const ok = { verified: true, reason: '' };
  assert.equal(tierCouponNote(gio(gold, 0), { verification: ok }).kind, 'tier');
  const thua = gio(gold, 100000);
  assert.deepEqual([thua.tier.applied, thua.couponDiscount, tierCouponNote(thua, { verification: ok }).kind], [true, 0, 'tier-wins']);
  const bang = gio(gold, 140000);
  assert.equal(tierCouponNote(bang, { verification: ok }).kind, 'tier-wins', 'bằng nhau giữ hạng (HCK)');
  const ma = gio(gold, 300000);
  const n = tierCouponNote(ma, { verification: ok });
  assert.equal(n.kind, 'coupon-wins'); assert.match(n.text, /Mã GIAM giảm 300\.000₫, nhiều hơn ưu đãi hạng Gold \(−7%\)/);
  const cong = gio(gold, 100000, { settings: { tiers: { ...DEFAULT_TIERS, enabled: true }, rules: { tierWithCoupon: true } } });
  assert.equal(tierCouponNote(cong, { verification: ok }).kind, 'both');
  const ladder = tierProgress(0, L).ladder;
  const khach = tierCouponNote(gio({ phone: '0912345678', verified: false, spend: 0 }, 0), { verification: { verified: false, reason: 'login' }, ladder });
  assert.equal(khach.kind, 'login'); assert.match(khach.text, /Silver → Platinum, giảm 5–12%/);
  assert.equal(tierCouponNote(gio({ phone: '0987654321', verified: false, spend: 0 }, 0), { verification: { verified: false, reason: 'phone' } }).kind, 'phone');
  assert.equal(tierCouponNote(gio({ phone: '0912345678', verified: false, spend: 0 }, 0), { verification: { verified: false, reason: 'otp' } }).kind, 'otp');
  const moi = tierCouponNote(gio({ phone: '0912345678', verified: true, spend: 1000000 }, 0), { verification: ok, progress: tierProgress(1000000, L) });
  assert.match(moi.text, /hạng Khách mới\. Mua thêm 4\.000\.000₫ để lên hạng Silver – giảm 5% mọi đơn/);
  const tat = tinhGio([{ id: 1, q: 1 }], { now: Date.parse('2026-12-05T10:00:00+07:00'), products: SP, promo: {}, customer: gold });
  assert.equal(tierCouponNote(tat, { verification: ok }), null, 'gói 09 tắt hạng → không in dòng nào');
});
