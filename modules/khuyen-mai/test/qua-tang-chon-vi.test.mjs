// Kiểm thử phần THÊM ngày 01/12/2026 cho gói 16 (hạng khách & quà tặng): khách chọn vị quà, vị mặc định,
// vị đi vào dòng quà của đơn (gift.lines / gift.text / orderSummary), hook customerInfo nhận user và có thể trả verified:false.
// Như HCK: "Khách chọn vị (Hồng – tăng cân / Cam – đề kháng) ngay ở giỏ hàng, quà tự đi kèm vào đơn" (README HCK), mặc định vi[0].
import test from 'node:test';
import assert from 'node:assert/strict';
import { tinhGio } from '../server/pricing.js';
import { normalizeGift, DEFAULT_TIERS } from '../server/config.js';
import { createPromoService, orderSummary, giftOptionMap } from '../server/service.js';
import { createJsonStore } from '../server/store-json.js';
import { SP, NOW, gift, coupon, ctx } from './_du-lieu.mjs';

const HONG = 'Hồng – tăng cân', CAM = 'Cam – đề kháng';
const lotte = (x = {}) => gift({ id: 'qt-lotte', giftName: 'gói nước ép', tiers: [{ min: 1000000, qty: 5 }], giftOptions: [{ label: HONG }, { label: CAM }], ...x });
const sot = gift({ id: 'qt-sot', giftName: 'gói sốt', stack: true, tiers: [{ min: 1, qty: 1 }], mainProducts: [1], giftOptions: [{ label: 'Sốt cay' }, { label: 'Sốt ngọt' }] });

test('vị quà: chưa chọn → vị mặc định (không đánh dấu thì vị đầu); chọn đúng nhãn thì giữ; nhãn lạ → mặc định', () => {
  const g0 = tinhGio([{ id: 4, q: 3 }], ctx({ gifts: [lotte()] })).gift;
  assert.equal(g0.chosen, HONG);
  assert.equal(g0.defaultOption, HONG);
  const promo = { gifts: [lotte({ giftOptions: [{ label: HONG }, { label: CAM, isDefault: true }] })] };
  assert.equal(tinhGio([{ id: 4, q: 3 }], ctx(promo)).gift.chosen, CAM, 'admin đánh dấu Cam là mặc định');
  assert.equal(tinhGio([{ id: 4, q: 3 }], ctx(promo, { giftOption: HONG })).gift.chosen, HONG);
  assert.equal(tinhGio([{ id: 4, q: 3 }], ctx(promo, { giftOption: 'Vị lạ <script>' })).gift.chosen, CAM);
  assert.equal(tinhGio([{ id: 4, q: 3 }], ctx(promo, { giftOptions: { 'qt-lotte': HONG }, giftOption: CAM })).gift.chosen, HONG, 'chọn theo chương trình ưu tiên hơn giftOption');
});

test('vị quà đi vào dòng quà: gift.lines + gift.text; quà cộng dồn chọn vị riêng; "giảm % thay quà" bỏ quà chính', () => {
  const promo = { gifts: [lotte({ orDiscountPct: 5 }), sot] };
  const g = tinhGio([{ id: 4, q: 3 }, { id: 1, q: 1 }], ctx(promo, { giftOptions: { 'qt-lotte': CAM, 'qt-sot': 'Sốt ngọt' } })).gift;
  assert.deepEqual(g.lines, [
    { programmeId: 'qt-lotte', name: 'gói nước ép', qty: 5, option: CAM },
    { programmeId: 'qt-sot', name: 'gói sốt', qty: 1, option: 'Sốt ngọt' },
  ]);
  assert.equal(g.text, `5 gói nước ép (${CAM}) + 1 gói sốt (Sốt ngọt)`);
  assert.equal(g.extras[0].chosen, 'Sốt ngọt');
  const macDinh = tinhGio([{ id: 4, q: 3 }, { id: 1, q: 1 }], ctx(promo)).gift;
  assert.equal(macDinh.extras[0].chosen, 'Sốt cay', 'quà cộng dồn chưa chọn → vị đầu');
  const giam = tinhGio([{ id: 4, q: 3 }, { id: 1, q: 1 }], ctx(promo, { giftChoice: 'giam' }));
  assert.equal(giam.gift.choice, 'giam');
  assert.deepEqual(giam.gift.lines.map((l) => l.programmeId), ['qt-sot'], 'chọn giảm % thì chỉ còn quà cộng dồn');
  const chan = tinhGio([{ id: 4, q: 3 }], ctx({ gifts: [lotte()], coupons: [coupon()] }, { coupon: 'G10' })).gift;
  assert.equal(chan.qty, 0); assert.equal(chan.lines, undefined, 'mã giảm tiền chặn quà → không có dòng quà');
});

test('quản trị: normalizeGift giữ cờ "Mặc định"; giftOptionMap làm sạch dữ liệu khách gửi', () => {
  const { rec, errors } = normalizeGift({ end: '2026-12-31T00:00', mainProducts: [4], tiers: [{ min: 1000000, qty: 5 }], giftOptions: [{ label: HONG }, { label: CAM, isDefault: 'on' }] });
  assert.deepEqual(errors, []);
  assert.deepEqual(rec.giftOptions.map((o) => o.isDefault), [false, true]);
  assert.deepEqual(giftOptionMap({ 'qt-lotte': '  ' + CAM + '  ', '': 'x', __proto__: { a: 1 }, 'qt-2': '' }), { 'qt-lotte': CAM });
  assert.deepEqual(giftOptionMap('qt-lotte'), {}); assert.deepEqual(giftOptionMap(['a']), {});
});

test('dịch vụ: vị quà khách chọn có trong orderSummary (đơn lưu, tin báo); customerInfo nhận user, verified:false chặn ưu đãi hạng', async () => {
  const calls = [];
  const s = createPromoService({ store: createJsonStore(null), now: () => NOW, hooks: { listProducts: async () => SP,
    customerInfo: async (ph, user) => { calls.push([ph, user && user.id]); return { spend: 30000000, hasOrdered: true, verified: !(user && user.chuaOtp) }; } } });
  const r = await s.saveItem('gift', { name: 'Tặng nước ép Lotte', start: '2026-12-01T00:00', end: '2026-12-31T00:00', kind: 'amount', scope: 'products', mainProducts: [4],
    tiers: [{ min: 1000000, qty: 5 }], giftName: 'gói nước ép Lotte', giftOptions: [{ label: HONG }, { label: CAM }] });
  assert.equal(r.ok, true);
  const id = r.item.id;
  const k = await s.placeOrder('DH-THU-1', { items: [{ id: 4, q: 3 }], phone: '0912345678', giftOptions: { [id]: CAM } }, null);
  assert.equal(k.ok, true);
  assert.equal(k.summary.gift.chosen, CAM);
  assert.equal(k.summary.gift.text, `5 gói nước ép Lotte (${CAM})`);
  assert.deepEqual(k.summary.gift.lines, [{ programmeId: id, name: 'gói nước ép Lotte', qty: 5, option: CAM }]);
  await s.saveSettings({ tiers: { ...DEFAULT_TIERS, enabled: true } });
  const user = { id: 'u1', phone: '0912345678' };
  const q1 = await s.quote({ items: [{ id: 1, q: 1 }], phone: '0912345678' }, user);
  assert.deepEqual([q1.tier.label, q1.tier.applied], ['Gold', true], 'đăng nhập đúng số → được hạng');
  const q2 = await s.quote({ items: [{ id: 1, q: 1 }], phone: '0912345678' }, { ...user, chuaOtp: true });
  assert.deepEqual([q2.tier.eligible, q2.tier.applied], [false, false], 'hook trả verified:false → không giảm hạng');
  assert.deepEqual(calls.at(-1), ['0912345678', 'u1'], 'hook nhận cả user');
  const q3 = await s.quote({ items: [{ id: 1, q: 1 }], phone: '0912345678' }, null);
  assert.equal(q3.tier.applied, false, 'chưa đăng nhập → không giảm hạng (như cũ)');
  assert.equal(orderSummary(q3).gift, null);
});
