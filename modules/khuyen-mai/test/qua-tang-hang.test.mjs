// Kiểm thử quà tặng (theo tiền / theo thùng / cả đơn), quy tắc dùng chung mã + quà + hạng, hạng khách (tắt sẵn).
// Các trường hợp quà chép từ HCK gia-gio-hang.test.js ("quà tặng: đủ mức mới tặng…", "quà tặng: hoặc giảm %…") và README HCK.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tinhGio, tierOf } from '../server/pricing.js';
import { leadNumber } from '../server/gift.js';
import { DEFAULT_TIERS, normalizeCoupon, normalizeGift } from '../server/config.js';
import { T, gift, coupon, combo, flash, ctx } from './_du-lieu.mjs';

const qua = (cart, promo, x) => tinhGio(cart, ctx(promo, x)).gift;
const so = (g) => (g && g.qty) || 0;
const TIERS_ON = { ...DEFAULT_TIERS, enabled: true };

test('quà theo tiền: đủ mức mới tặng, bậc cao tặng nhiều hơn, gợi ý mua thêm; ngoài ngày / tắt / sản phẩm ngoài chương trình thì không', () => {
  const g0 = qua([{ id: 4, q: 1 }], { gifts: [gift()] });
  assert.equal(so(g0), 0); assert.match(g0.hint, /Mua thêm 580\.000₫ sản phẩm chương trình để được tặng 1 hộp quà thử/);
  const g1 = qua([{ id: 4, q: 3 }], { gifts: [gift()] });
  assert.deepEqual([g1.qty, g1.programmeId, g1.description], [1, 'qt1', '1 hộp quà thử']);
  assert.match(g1.hint, /để được tặng 2 hộp quà thử/);
  assert.equal(so(qua([{ id: 4, q: 5 }], { gifts: [gift()] })), 2);
  assert.equal(qua([{ id: 1, q: 30 }], { gifts: [gift()] }), null, 'sản phẩm ngoài chương trình');
  assert.equal(so(qua([{ id: 4, q: 5 }], { gifts: [gift()] }, { now: T('2026-12-31T00:00') })), 0, 'hết hạn');
  assert.equal(so(qua([{ id: 4, q: 5 }], { gifts: [gift({ off: true })] })), 0, 'đã tắt');
  assert.equal(so(qua([{ id: 4, q: 5 }], { gifts: [gift({ giftOptions: [{ label: '', productId: 7 }] })] })), 0, 'quà là sản phẩm đã hết hàng');
});

test('"hoặc giảm %" thay quà; quà cộng dồn ghép thêm; khách chọn quà trong danh sách', () => {
  const ct2 = gift({ id: 'qt-cong', giftName: 'gói sốt', stack: true, tiers: [{ min: 1, qty: 1 }], mainProducts: [1], giftOptions: [{ label: 'gói sốt', productId: null }] });
  const promo = { gifts: [gift({ orDiscountPct: 5, giftOptions: [{ label: 'Vị cam' }, { label: 'Vị dâu' }] }), ct2] };
  const g = qua([{ id: 4, q: 3 }], promo);
  assert.deepEqual([g.orDiscountPct, g.orDiscountAmount], [5, Math.round(1260000 * 0.05)]);
  assert.deepEqual(g.options, ['Vị cam', 'Vị dâu']); assert.equal(g.chosen, 'Vị cam');
  assert.equal(qua([{ id: 4, q: 3 }], promo, { giftOption: 'Vị dâu' }).chosen, 'Vị dâu');
  const giam = tinhGio([{ id: 4, q: 3 }], ctx(promo, { giftChoice: 'giam' }));
  assert.deepEqual([giam.giftDiscount, giam.gift.choice], [63000, 'giam']);
  assert.equal(giam.total, 1260000 - 63000 + 0);
  const gop = qua([{ id: 4, q: 3 }, { id: 1, q: 1 }], promo);
  assert.equal(gop.description, '1 hộp quà thử + 1 gói sốt');
  assert.deepEqual(gop.programmeIds, ['qt1', 'qt-cong']);
  const chiCong = qua([{ id: 1, q: 1 }], promo);
  assert.deepEqual([chiCong.qty, chiCong.name], [1, 'gói sốt'], 'chỉ có quà cộng dồn thì nó làm quà chính');
});

test('mã giảm tiền chặn quà (như HCK), mã chỉ freeship vẫn được quà, shop bật "cho dùng chung" thì giữ cả hai', () => {
  const promo = { gifts: [gift()], coupons: [coupon({ code: 'BOT50', type: 'fixed', value: 50000 }), coupon({ code: 'SHIP', type: 'ship' })] };
  const r = tinhGio([{ id: 4, q: 3 }], ctx(promo, { coupon: 'BOT50' }));
  assert.equal(so(r.gift), 0); assert.match(r.gift.blockedReason, /không dùng chung với quà/); assert.equal(r.couponDiscount, 50000);
  assert.equal(so(qua([{ id: 4, q: 3 }], promo, { coupon: 'SHIP' })), 1);
  assert.equal(so(qua([{ id: 4, q: 3 }], { ...promo, settings: { rules: { giftWithCoupon: true } } }, { coupon: 'BOT50' })), 1);
  assert.equal(so(qua([{ id: 4, q: 3 }], { ...promo, settings: { rules: { giftWithFreeship: false } } }, { coupon: 'SHIP' })), 0);
  assert.equal(so(qua([{ id: 4, q: 3 }], promo, { coupon: 'SAIMA' })), 1, 'mã sai không chặn quà');
});

test('quà theo thùng như HCK (1 thùng → 5 gói, 2 → 10, từ 3 → 20): chỉ đếm phân loại có chữ "thùng", "2 thùng" tính 2', () => {
  assert.equal(leadNumber('2 thùng', 'thùng'), 2); assert.equal(leadNumber('Thùng 24 gói', 'thùng'), 1); assert.equal(leadNumber('3 hộp', 'thùng'), 1);
  const thung = gift({ id: 'thung', kind: 'count', unit: 'thùng', keyword: 'thùng', mainProducts: [2], giftName: 'gói nước',
    tiers: [{ min: 1, qty: 5 }, { min: 2, qty: 10 }, { min: 3, qty: 20 }] });
  assert.equal(so(qua([{ id: 2, v: 1, q: 1 }], { gifts: [thung] })), 5);
  assert.equal(so(qua([{ id: 2, v: 2, q: 1 }], { gifts: [thung] })), 10);
  assert.equal(so(qua([{ id: 2, v: 1, q: 1 }, { id: 2, v: 2, q: 1 }], { gifts: [thung] })), 20);
  assert.equal(qua([{ id: 2, v: 0, q: 48 }], { gifts: [thung] }), null, 'gói lẻ không tính thùng');
  assert.match(qua([{ id: 2, v: 1, q: 1 }], { gifts: [thung] }).hint, /Mua thêm 1 thùng nữa để được tặng 10 gói nước/);
  assert.equal(so(qua([{ id: 2, v: 1, q: 1 }], { gifts: [{ ...thung, factors: { '2:1': 2 } }] })), 10, 'hệ số admin đặt');
});

test('chương trình cả đơn trừ hàng loại trừ (HCK: đơn từ 1 triệu không tính nước Lotte, chỉ khách mới); không cộng dồn: lấy chương trình nhiều quà hơn', () => {
  const don = gift({ id: 'don', scope: 'order', exclude: [2], mainProducts: [], tiers: [{ min: 1000000, qty: 5 }], giftName: 'gói nước', newCustomersOnly: true });
  const thung = gift({ id: 'thung', kind: 'count', unit: 'thùng', keyword: 'thùng', mainProducts: [2], giftName: 'gói nước', tiers: [{ min: 1, qty: 5 }, { min: 2, qty: 10 }] });
  const g = qua([{ id: 4, q: 2 }, { id: 2, v: 1, q: 1 }], { gifts: [don] });
  assert.equal(so(g), 0); assert.match(g.hint, /Mua thêm 160\.000₫ để được tặng 5 gói nước/);
  assert.equal(qua([{ id: 4, q: 3 }, { id: 2, v: 1, q: 2 }], { gifts: [don, thung] }).programmeId, 'thung');
  assert.equal(qua([{ id: 4, q: 3 }, { id: 2, v: 1, q: 1 }], { gifts: [don, thung] }).qty, 5);
  const vip = { customer: { verified: true, spend: 6000000 } };
  assert.equal(so(qua([{ id: 4, q: 3 }], { gifts: [don], settings: { tiers: TIERS_ON } }, vip)), 0, 'khách đã lên hạng nhận chiết khấu thay quà');
  assert.equal(so(qua([{ id: 4, q: 3 }], { gifts: [don] }, vip)), 5, 'hạng đang tắt thì ai cũng là khách mới');
});

test('combo không tính quà; hàng flash tính theo giá flash', () => {
  const g = gift({ mainProducts: [1, 3], tiers: [{ min: 180000, qty: 1 }] });
  assert.equal(qua([{ id: 1, q: 1 }, { id: 3, q: 2 }], { gifts: [g], combos: [combo()] }), null);
  assert.equal(so(qua([{ id: 1, q: 1 }, { id: 3, q: 2 }], { gifts: [g] })), 1);
  assert.equal(so(qua([{ id: 1, q: 2 }], { gifts: [gift({ mainProducts: [1], tiers: [{ min: 200000, qty: 1 }] })], flashSales: [flash()] })), 0, '2 × 90.000 < 200.000');
});

test('hạng khách: mốc như HCK; TẮT SẴN (chỉ tính thử, không giảm); bật thì chỉ khách đã xác thực', () => {
  const L = DEFAULT_TIERS.levels;
  assert.deepEqual([0, 4999999, 5000000, 20000000, 40000000, 99999999, 100000000].map((s) => tierOf(s, L).key), ['new', 'new', 'silver', 'gold', 'diamond', 'diamond', 'platinum']);
  const tat = tinhGio([{ id: 4, q: 1 }], ctx({}, { customer: { verified: true, spend: 25000000 } }));
  assert.deepEqual([tat.tier.label, tat.tier.pct, tat.tier.applied, tat.discount], ['Gold', 7, false, 0]);
  const bat = tinhGio([{ id: 4, q: 1 }], ctx({ settings: { tiers: TIERS_ON } }, { customer: { verified: true, spend: 25000000 } }));
  assert.deepEqual([bat.tier.applied, bat.tier.amount, bat.discount], [true, 29400, 29400]);
  assert.equal(tinhGio([{ id: 4, q: 1 }], ctx({ settings: { tiers: TIERS_ON } }, { customer: { verified: false, spend: 25000000 } })).discount, 0);
  assert.equal(tinhGio([{ id: 4, q: 1 }], ctx({ settings: { tiers: { ...TIERS_ON, verifiedOnly: false } } }, { customer: { verified: false, spend: 25000000 } })).discount, 29400);
});

test('hạng + mã không cộng dồn: lấy mức lợi hơn, bằng nhau giữ hạng; bật cộng dồn thì cả hai; tắt "quà cho khách có hạng" thì chặn quà', () => {
  const cu = { customer: { verified: true, spend: 25000000 } };   // Gold 7%
  const promo = (rules = {}) => ({ settings: { tiers: TIERS_ON, rules }, coupons: [coupon({ code: 'G10', value: 10 }), coupon({ code: 'G5', value: 5 }), coupon({ code: 'G7', value: 7 })], gifts: [gift()] });
  const ma = tinhGio([{ id: 4, q: 3 }], ctx(promo(), { ...cu, coupon: 'G10' }));
  assert.deepEqual([ma.tier.applied, ma.couponDiscount, ma.discount], [false, 126000, 126000]);
  const hang = tinhGio([{ id: 4, q: 3 }], ctx(promo(), { ...cu, coupon: 'G5' }));
  assert.deepEqual([hang.tier.applied, hang.couponDiscount, hang.discount, hang.coupon], [true, 0, 88200, '']);
  assert.equal(so(hang.gift), 1, 'mã bị hạng thay thì không chặn quà');
  assert.equal(tinhGio([{ id: 4, q: 3 }], ctx(promo(), { ...cu, coupon: 'G7' })).tier.applied, true, 'bằng nhau giữ hạng');
  assert.equal(tinhGio([{ id: 4, q: 3 }], ctx(promo({ tierWithCoupon: true }), { ...cu, coupon: 'G10' })).discount, 126000 + 88200);
  const chan = tinhGio([{ id: 4, q: 3 }], ctx(promo({ giftWithTier: false }), cu));
  assert.equal(so(chan.gift), 0); assert.match(chan.gift.blockedReason, /Hạng Gold/);
});

test('ưu đãi theo phân loại: quà tặng, loại trừ, mã giảm giá chỉ tính đúng phân loại đã tích; quà là 1 phân loại', () => {
  const co = (v, g) => so(qua([{ id: 2, v, q: 4 }], { gifts: [gift(g)] }));
  const chi = { mainProducts: [2], mainVariants: { 2: ['thùng  24 gói'] } }; // khác hoa thường / khoảng trắng vẫn khớp
  assert.deepEqual([co(1, chi), co(2, chi), co(2, { mainProducts: [2] })], [1, 0, 2]);
  const don = { scope: 'order', mainProducts: [], exclude: [2], excludeVariants: { 2: ['2 thùng'] } };
  assert.deepEqual([co(1, don), co(2, don)], [1, 0]);
  const ma = coupon({ scope: 'product', products: [2], productVariants: { 2: ['Thùng 24 gói'] } });
  const r = tinhGio([{ id: 2, v: 1, q: 1 }, { id: 2, v: 2, q: 1 }], ctx({ coupons: [ma] }, { coupon: 'G10' }));
  assert.equal(r.couponDiscount, 33000, 'chỉ 10% của thùng 24 gói');
  assert.match(tinhGio([{ id: 2, v: 2, q: 1 }], ctx({ coupons: [ma] }, { coupon: 'G10' })).couponMsg, /phân loại/);
  const q = (o) => qua([{ id: 4, q: 3 }], { gifts: [gift({ giftOptions: [{ label: '', productId: 2, ...o }] })] });
  assert.equal(q({ variant: 'Gói lẻ' }).chosen, 'Nước dinh dưỡng thử – Gói lẻ');
  assert.equal(so(q({ variant: 'Không còn' })), 0, 'phân loại làm quà không còn → không tặng');
  // Lưu: bỏ phân loại của sản phẩm không chọn, giữ đúng tên
  const n = normalizeGift({ ...gift({ mainProducts: [2] }), mainVariants: { 2: ['Gói lẻ', 'Gói lẻ', ''], 9: ['x'], 4: [] }, giftOptions: [{ label: 'a', productId: 2, variant: 'Gói lẻ' }] }).rec;
  assert.deepEqual([n.mainVariants, n.giftOptions[0].variant], [{ 2: ['Gói lẻ'] }, 'Gói lẻ']);
  assert.deepEqual(normalizeCoupon({ code: 'ABC', value: 5, scope: 'product', products: [2], productVariants: { 2: ['2 thùng'] } }).rec.productVariants, { 2: ['2 thùng'] });
});
