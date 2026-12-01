import test from 'node:test';
import assert from 'node:assert/strict';
import { checkReferral, referralLink, shareText } from '../server/referral.js';
import { DEFAULT_REFERRAL } from '../server/config.js';
import { setup, order, CUSTOMERS } from './helpers.mjs';
import { normPhone } from '../server/util.js';

const cfg = { ...DEFAULT_REFERRAL };
const chk = (o) => checkReferral({ cfg, referrer: CUSTOMERS[normPhone(o.ref)] || null, referee: CUSTOMERS[o.phone] || null, ...o });

test('mã giới thiệu = SĐT người giới thiệu; các lỗi như shop cũ', () => {
  assert.equal(chk({ ref: '0912000001', phone: '0912000002' }).ok, true);
  assert.equal(chk({ ref: '0912000001', phone: '0912000002' }).discountPercent, 5);
  assert.equal(chk({ ref: '0912000001', phone: '0912000002' }).referrerMasked, 'K*** G*** Một');
  assert.equal(chk({ ref: '12345', phone: '0912000002' }).code, 'INVALID_REFERRAL_CODE');
  assert.equal(chk({ ref: '0912000002', phone: '0912000002' }).code, 'SELF_REFERRAL');
  assert.equal(chk({ ref: '0987654321', phone: '0912000002' }).code, 'INVALID_REFERRAL_CODE');   // chưa là khách của shop
  assert.equal(chk({ ref: '0912000004', phone: '0912000002' }).code, 'REFERRER_BLOCKED');
  assert.equal(chk({ ref: '0912000001', phone: '0912000005' }).code, 'CUSTOMER_NOT_ELIGIBLE');   // đã từng mua
  assert.equal(chk({ ref: '0912000001', phone: '0912000002', cfg: { ...cfg, bat: false } }).code, 'REFERRAL_DISABLED');
  assert.equal(chk({ ref: '0912000001', phone: '0912000002', link: { referrer: '0912000005', status: 'linked' } }).code, 'REFERRAL_ALREADY_USED');
  assert.equal(chk({ ref: '0912000001', phone: '0912000002', link: { referrer: '0912000001', status: 'rewarded' } }).code, 'REFERRAL_ALREADY_USED');
  assert.equal(chk({ ref: '0912000001', phone: '0912000002', link: { referrer: '0912000001', status: 'pending', orderCode: 'A1' }, orderCode: 'B2' }).code, 'REFERRAL_ALREADY_USED');
  assert.equal(chk({ ref: '+84912000001', phone: '0912000002' }).ok, true);   // +84 tự đổi về 0
});

test('link và câu chia sẻ: ?ref=SĐT (khác hẳn ?aff= của gói đối tác)', () => {
  const link = referralLink('https://polome.vn/', '/', '0912000001');
  assert.equal(link, 'https://polome.vn/?ref=0912000001');
  assert.equal(shareText(cfg, { phone: '0912000001', link, shopName: 'Polome' }), 'Mua sắm tại Polome và nhận ưu đãi 5% cho đơn hàng đầu tiên. Dùng mã giới thiệu của mình: 0912000001 https://polome.vn/?ref=0912000001');
});

test('đơn đầu giảm 5%; giao xong người giới thiệu nhận 5% thành điểm; báo shop + email', async () => {
  const { svc, store, mails, notes } = setup();
  const r = await svc.reserve(null, order('PL3001', '0912000002', 400000, { useReferral: true, referralCode: '0912000001' }));
  assert.equal(r.ok, true); assert.equal(r.referralDiscount, 20000); assert.equal(r.referralPercent, 5);
  assert.equal((await store.getReferral('0912000002')).status, 'pending');
  await svc.orderCreated('PL3001');
  await svc.orderStatusChanged('PL3001', 'delivered');
  const g = await store.getReferral('0912000002');
  assert.equal(g.status, 'rewarded'); assert.equal(g.rewardPoints, 20000);
  assert.equal((await svc.wallet('0912000001')).balance, 20000);
  await svc.orderStatusChanged('PL3001', 'delivered');   // báo 2 lần không cộng 2 lần
  assert.equal((await svc.wallet('0912000001')).balance, 20000);
  assert.equal(mails.length, 1); assert.equal(notes.length, 1);
  const again = await svc.reserve(null, order('PL3002', '0912000002', 400000, { useReferral: true, referralCode: '0912000001' }));
  assert.equal(again.code, 'REFERRAL_ALREADY_USED');   // chỉ 1 lần cho đơn đầu tiên
});

test('huỷ trước khi giao → quay lại "Đã liên kết", đơn đầu sau vẫn được giảm', async () => {
  const { svc, store } = setup();
  await svc.reserve(null, order('PL3101', '0912000002', 300000, { useReferral: true, referralCode: '0912000001' }));
  const blocked = await svc.reserve(null, order('PL3102', '0912000002', 300000, { useReferral: true, referralCode: '0912000001' }));
  assert.equal(blocked.code, 'REFERRAL_ALREADY_USED');   // đang chờ giao ở đơn khác
  await svc.orderCreated('PL3101');
  await svc.orderStatusChanged('PL3101', 'cancelled');
  const g = await store.getReferral('0912000002');
  assert.equal(g.status, 'linked'); assert.match(g.note, /ưu đãi được dùng lại/);
  const r = await svc.reserve(null, order('PL3103', '0912000002', 300000, { useReferral: true }));   // không cần nhập lại mã
  assert.equal(r.ok, true); assert.equal(r.referralDiscount, 15000);
});

test('đã thưởng rồi hoàn hàng → thu hồi điểm; hoàn một phần → thu hồi phần chênh', async () => {
  const { svc, store } = setup();
  await svc.reserve(null, order('PL3201', '0912000002', 400000, { useReferral: true, referralCode: '0912000001', orderTotal: 430000 }));
  await svc.orderStatusChanged('PL3201', 'delivered');   // chưa gọi orderCreated: tự xác nhận
  assert.equal((await svc.wallet('0912000001')).balance, 20000);
  await svc.orderStatusChanged('PL3201', 'delivered', { finalTotal: 330000 });   // hoàn 100.000đ
  assert.equal((await store.getReferral('0912000002')).rewardPoints, 15000);
  assert.equal((await svc.wallet('0912000001')).balance, 15000);
  await svc.orderStatusChanged('PL3201', 'returned');
  const g = await store.getReferral('0912000002');
  assert.equal(g.status, 'revoked'); assert.equal(g.rewardPoints, 0);
  assert.equal((await svc.wallet('0912000001')).balance, 0);
});

test('thu hồi chỉ tới số dư còn lại khi người giới thiệu đã dùng bớt điểm', async () => {
  const { svc, store, user } = setup();
  await svc.reserve(null, order('PL3301', '0912000002', 400000, { useReferral: true, referralCode: '0912000001' }));
  await svc.orderStatusChanged('PL3301', 'delivered');
  await svc.reserve(user('0912000001'), order('PL3302', '0912000001', 500000, { points: 20000 }));
  await svc.orderCreated('PL3302');
  assert.equal((await svc.wallet('0912000001')).balance, 0);
  await svc.orderStatusChanged('PL3301', 'returned');
  const g = await store.getReferral('0912000002');
  assert.match(g.note, /Chỉ thu hồi được 0\/20000/);
  assert.equal((await svc.wallet('0912000001')).balance, 0);
});

test('đăng ký kèm mã → liên kết; đơn đầu có "canXacThuc" thì phải đăng nhập; đơn tối thiểu', async () => {
  const { svc, store, user } = setup();
  assert.equal((await svc.linkOnSignup('0912000003', '0912000001')).ok, true);
  assert.equal((await store.getReferral('0912000003')).source, 'Đăng ký');
  assert.equal((await svc.linkOnSignup('0912000003', '0912000005')).code, 'REFERRAL_ALREADY_USED');
  await store.saveConfig('referral', { canXacThuc: true, donToiThieu: 200000 });
  assert.equal((await svc.reserve(null, order('PL3401', '0912000003', 300000, { useReferral: true }))).code, 'REQUIRE_LOGIN');
  assert.equal((await svc.reserve(user('0912000003'), order('PL3401', '0912000003', 150000, { useReferral: true }))).code, 'MIN_ORDER');
  assert.equal((await svc.reserve(user('0912000003'), order('PL3401', '0912000003', 300000, { useReferral: true }))).referralDiscount, 15000);
});

test('kiểm tra mã bị giới hạn 20 lần / giờ cho mỗi cặp SĐT – mã', async () => {
  const { svc } = setup();
  for (let i = 0; i < 20; i++) assert.equal((await svc.checkReferralCode('0912000001', '0912000002')).ok, true);
  assert.equal((await svc.checkReferralCode('0912000001', '0912000002')).code, 'RATE_LIMIT');
});

test('giữ chỗ giới thiệu quá hạn (chưa thấy đơn) → chạy nền trả về "Đã liên kết"', async () => {
  const { svc, store, clock } = setup();
  await svc.reserve(null, order('PL3501', '0912000002', 300000, { useReferral: true, referralCode: '0912000001' }));
  clock.t += 73 * 3600e3;
  const r = await svc.runScheduled();
  assert.equal(r.released, 1); assert.equal(r.relinked, 1);
  assert.equal((await store.getReferral('0912000002')).status, 'linked');
});

test('trang giới thiệu của khách che SĐT người được giới thiệu', async () => {
  const { svc } = setup();
  await svc.reserve(null, order('PL3601', '0912000002', 400000, { useReferral: true, referralCode: '0912000001' }));
  await svc.orderStatusChanged('PL3601', 'delivered');
  const m = await svc.myReferral('0912000001');
  assert.equal(m.code, '0912000001'); assert.equal(m.link, 'http://127.0.0.1:5204/?ref=0912000001');
  assert.equal(m.count, 1); assert.equal(m.bought, 1); assert.equal(m.totalPoints, 20000);
  assert.equal(m.list[0].customer, '09****02');
  const p = await svc.myPoints('0912000001');
  assert.equal(p.balance, 20000); assert.equal(p.history[0].typeLabel, 'Nhận điểm');
});
