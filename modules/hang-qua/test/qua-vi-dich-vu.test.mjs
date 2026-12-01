// Kiểm thử quà tặng có chọn vị (như HCK: Hồng – tăng cân / Cam – đề kháng, mặc định vị đầu) và dịch vụ của gói 16
// nối với gói 09 thật (kho JSON trong bộ nhớ). Dữ liệu GIẢ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHangQuaService } from '../server/service.js';
import { giftView, orderGiftText } from '../server/gift-view.js';
import { renderCartBox, renderTierBlock } from '../server/render.js';
import { buildRoutes, matchRoute, runRoute } from '../server/routes.js';
import { createPromoService, createJsonStore, DEFAULT_TIERS } from '../../khuyen-mai/server/index.js';

const HONG = 'Hồng – tăng cân', CAM = 'Cam – đề kháng';
const NOW = Date.parse('2026-12-05T10:00:00+07:00');
const SP = [
  { id: 1, name: 'Nước dinh dưỡng Lotte (giả)', slug: 'lotte', price: 15000, stock: 999, variants: [{ label: 'Gói lẻ', price: 15000 }, { label: 'Thùng 24 gói', price: 330000 }, { label: '2 thùng', price: 650000 }] },
  { id: 2, name: 'Sữa thử', slug: 'sua', price: 600000, stock: 50 },
];
const ORDERS = [
  { code: 'D1', phone: '0912345678', total: 18000000, status: 'Đã giao' }, { code: 'D2', phone: '0912345678', total: 4000000, status: 'Đang giao' },
  { code: 'D3', phone: '0912345678', total: 30000000, status: 'Đã huỷ' }, { code: 'D4', phone: '0987654321', total: 500000, status: 'Đã giao' },
];

async function lap({ requireOtp = false, enabled = true } = {}) {
  let clock = NOW; const calls = [];
  const km = createPromoService({ store: createJsonStore(null), now: () => clock, hooks: { listProducts: async () => SP, customerInfo: (ph, u) => hq.customerInfo(ph, u) } });
  const hq = createHangQuaService({ now: () => clock, config: { requireOtp },
    hooks: { listOrders: async ({ phone }) => { calls.push(phone); return ORDERS.filter((o) => o.phone === phone); },
      getTierSettings: async () => (await km.loadPromo()).settings.tiers, quote: (b, u) => km.quote(b, u) } });
  await km.saveSettings({ tiers: { ...DEFAULT_TIERS, enabled } });
  const g = await km.saveItem('gift', { name: 'Mua thùng Lotte tặng gói', start: '2026-12-01T00:00', end: '2026-12-31T00:00', kind: 'count', scope: 'products', mainProducts: [1],
    unit: 'thùng', keyword: 'thùng', tiers: [{ min: 1, qty: 5 }, { min: 2, qty: 10 }, { min: 3, qty: 20 }], giftName: 'gói nước ép Lotte', giftOptions: [{ label: HONG }, { label: CAM }] });
  return { km, hq, calls, giftId: g.item.id, tick: (ms) => { clock += ms; } };
}
const GOLD = { id: 'u1', phone: '0912345678' };   // 18tr + 4tr = 22tr → Gold 7% (đơn 30tr đã huỷ không tính)

test('quà theo thùng: khách chọn vị ở giỏ, mặc định vị đầu; vị đi vào đơn (summary.gift.text) để tin báo / quản trị đọc', async () => {
  const { km, hq, giftId } = await lap();
  const box = await hq.cartBox({ items: [{ id: 1, v: 2, q: 1 }] }, null);    // "2 thùng" tính 2 thùng → 10 gói
  assert.equal(box.gift.state, 'gift');
  assert.deepEqual(box.gift.items[0], { programmeId: giftId, name: 'gói nước ép Lotte', qty: 10, options: [HONG, CAM], chosen: HONG });
  assert.match(box.html, /Chọn vị cho 10 gói nước ép Lotte/);
  assert.match(box.html, /name="hq-vi" data-ct="[^"]+" value="Hồng – tăng cân" checked/);
  const cam = await hq.cartBox({ items: [{ id: 1, v: 2, q: 1 }], giftOptions: { [giftId]: CAM } }, null);
  assert.equal(cam.gift.items[0].chosen, CAM);
  assert.match(cam.html, /Quà đi kèm đơn: <b>10 gói nước ép Lotte \(Cam – đề kháng\)<\/b>/);
  const k = await km.placeOrder('DH-16-1', { items: [{ id: 1, v: 2, q: 1 }], phone: '0900000001', giftOptions: { [giftId]: CAM } }, null);
  assert.equal(k.ok, true);
  assert.equal(orderGiftText(k.summary), '10 gói nước ép Lotte (Cam – đề kháng)');
  assert.equal(orderGiftText({ gift: { description: '5 gói', chosen: HONG } }), `5 gói – ${HONG}`, 'đơn cũ chưa có gift.text');
  assert.equal(orderGiftText({ gift: null }), '');
  const goi = await hq.cartBox({ items: [{ id: 1, v: 0, q: 3 }] }, null);
  assert.equal(goi.gift, null, 'gói lẻ không có chữ "thùng" → không tính quà, không gợi ý');
});

test('giftView + renderCartBox: gợi ý mua thêm, bị chặn bởi mã, "giảm % thay quà" ẩn chọn vị quà chính; chữ luôn được esc', () => {
  assert.equal(giftView(null), null);
  assert.deepEqual(giftView({ qty: 0, hint: 'Mua thêm 1 thùng nữa để được tặng 5 gói.' }).state, 'hint');
  assert.equal(giftView({ qty: 0, hint: '', blockedReason: 'Mã giảm giá không dùng chung với quà tặng – bỏ mã để nhận quà.' }).state, 'blocked');
  const v = giftView({ qty: 5, programmeId: 'a', name: 'gói', options: ['<b>x</b>', 'y'], chosen: '<b>x</b>', description: '5 gói', reason: 'r', orDiscountPct: 5, orDiscountAmount: 33000, choice: 'giam', extras: [], text: '' });
  const html = renderCartBox({ note: { kind: 'tier', text: '<script>' }, gift: v });
  assert.doesNotMatch(html, /<script>|<b>x<\/b>/);
  assert.match(html, /value="giam" checked/);
  assert.doesNotMatch(html, /name="hq-vi"/, 'chọn giảm thay quà → không hỏi vị quà chính');
  assert.equal(renderCartBox({ note: null, gift: null }), '');
});

test('hạng: tính từ đơn Polome (bỏ đơn huỷ), có bộ nhớ tạm, xoá khi đơn đổi; không lộ hạng của số người khác', async () => {
  const { hq, calls, tick } = await lap();
  assert.deepEqual(await hq.customerInfo('0912345678', GOLD), { spend: 22000000, hasOrdered: true, verified: true });
  await hq.customerInfo('0912345678', GOLD); await hq.myTier(GOLD);
  assert.equal(calls.length, 1, 'trong 5 phút chỉ đọc đơn 1 lần');
  tick(301000); await hq.spendOf('0912345678'); assert.equal(calls.length, 2, 'hết 5 phút đọc lại');
  hq.orderChanged({ phone: '0912345678' }); await hq.spendOf('0912345678'); assert.equal(calls.length, 3, 'đơn đổi → đọc lại ngay');
  await Promise.all([hq.spendOf('0987654321'), hq.spendOf('0987654321')]); assert.equal(calls.length, 4, '2 yêu cầu cùng lúc chỉ đọc 1 lần');
  assert.deepEqual(await hq.customerInfo('0912345678', null), { spend: 0, hasOrdered: true, verified: false }, 'chưa đăng nhập → không trả chi tiêu');
  assert.equal((await hq.customerInfo('0912345678', { id: 'u2', phone: '0987654321' })).spend, 0, 'đăng nhập số khác → không trả');
});

test('giỏ + tài khoản nối gói 09: Gold giảm 7% khi đăng nhập đúng số; chưa đăng nhập không giảm; bật OTP thì cần xác thực', async () => {
  const { hq, km } = await lap();
  const q = await km.quote({ items: [{ id: 2, q: 1 }], phone: '0912345678' }, GOLD);
  assert.deepEqual([q.tier.label, q.tier.applied, q.tier.amount], ['Gold', true, 42000]);
  assert.equal((await km.quote({ items: [{ id: 2, q: 1 }], phone: '0912345678' }, null)).tier.applied, false);
  const box = await hq.cartBox({ items: [{ id: 2, q: 1 }], phone: '0912345678' }, null);
  assert.equal(box.note.kind, 'login');
  assert.equal((await hq.cartBox({ items: [{ id: 2, q: 1 }] }, GOLD)).note.kind, 'tier');
  const acc = await hq.myTier(GOLD);
  assert.deepEqual([acc.verified, acc.progress.current.label, acc.progress.next.label, acc.progress.need, acc.count], [true, 'Gold', 'Diamond', 18000000, 2]);
  const html = renderTierBlock(acc);
  assert.match(html, /Hạng của bạn/); assert.match(html, /22\.000\.000₫/); assert.match(html, /Mua thêm <b>18\.000\.000₫<\/b> để lên hạng <b>Diamond<\/b>/);
  assert.match(renderTierBlock(await hq.myTier(null)), /Đăng nhập xem hạng/);

  const otp = await lap({ requireOtp: true });
  assert.equal((await otp.km.quote({ items: [{ id: 2, q: 1 }] }, GOLD)).tier.applied, false, 'chưa xác thực OTP → gói 09 không giảm');
  assert.equal((await otp.hq.cartBox({ items: [{ id: 2, q: 1 }] }, GOLD)).note.kind, 'otp');
  assert.equal((await otp.hq.myTier(GOLD)).reason, 'otp');
  assert.equal((await otp.km.quote({ items: [{ id: 2, q: 1 }] }, { ...GOLD, verifiedBy: 'otp' })).tier.applied, true);

  const tat = await lap({ enabled: false });
  assert.equal((await tat.hq.cartBox({ items: [{ id: 2, q: 1 }] }, GOLD)).note, null, 'chủ shop chưa bật hạng → không in dòng hạng');
  assert.match(renderTierBlock(await tat.hq.myTier(GOLD)), /Shop chưa bật giảm giá theo hạng/);
});

test('route: GET /api/hang-qua/hang-cua-toi và POST /api/hang-qua/gio; lỗi hook không lộ chi tiết', async () => {
  const { hq } = await lap();
  const routes = buildRoutes(hq);
  const a = await runRoute(matchRoute(routes, 'GET', '/api/hang-qua/hang-cua-toi'), { user: GOLD, body: {}, query: {} });
  assert.equal(a.status, 200); assert.match(a.json.html, /Gold/);
  const b = await runRoute(matchRoute(routes, 'POST', '/api/hang-qua/gio'), { user: null, body: { items: [{ id: 1, v: 1, q: 1 }] }, query: {} });
  assert.equal(b.status, 200); assert.equal(b.json.gift.items[0].qty, 5);
  assert.equal(matchRoute(routes, 'GET', '/api/hang-qua/gio'), null);
  const loi = createHangQuaService({ hooks: { listOrders: async () => { throw new Error('db password=abc'); }, getTierSettings: async () => DEFAULT_TIERS } });
  const orig = console.error; console.error = () => {};
  const c = await runRoute(buildRoutes(loi)[0], { user: GOLD, body: {}, query: {} });
  console.error = orig;
  assert.equal(c.status, 500); assert.doesNotMatch(JSON.stringify(c.json), /password/);
});
