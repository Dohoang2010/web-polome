// Kiểm thử: flash sale (giờ thật, khung giờ mỗi ngày như "giờ vàng" HCK), giá gạch ngang thật, combo, mua nhiều, ship, tổng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tinhGio, toPolomeQuote, applyCombos } from '../server/pricing.js';
import { displayPrice, flashActive, flashEndsAt, homeFlash, flashPriceFor, pctPrice } from '../server/flash.js';
import { SP, T, NOW, flash, combo, coupon, ctx } from './_du-lieu.mjs';

const gio = (cart, promo, x) => tinhGio(cart, ctx(promo, x));

test('flash sale: giảm % làm tròn 100đ như HCK; giá cố định; lấy giá thấp nhất khi nhiều đợt', () => {
  assert.equal(pctPrice(123456, 7), Math.round(123456 * 0.93 / 100) * 100);
  const r = gio([{ id: 1, v: 0, q: 2 }], { flashSales: [flash()] });
  assert.equal(r.lines[0].price, 90000); assert.equal(r.lines[0].strikePrice, 100000, 'gạch giá thường ngày thật');
  assert.equal(r.subtotal, 180000);
  const hai = gio([{ id: 1, q: 1 }], { flashSales: [flash(), flash({ id: 'fs2', items: [{ productId: 1, variant: null, pct: null, price: 75000 }] })] });
  assert.equal(hai.lines[0].price, 75000); assert.equal(hai.lines[0].flash.id, 'fs2');
});

test('flash sale: trước giờ bắt đầu / từ giờ kết thúc / đã tắt thì không giảm; giá flash ≥ giá thường bị bỏ qua', () => {
  const f = flash({ start: T('2026-12-05T12:00'), end: T('2026-12-05T14:00') });
  assert.equal(gio([{ id: 1, q: 1 }], { flashSales: [f] }, { now: T('2026-12-05T11:59') }).lines[0].price, 100000);
  assert.equal(gio([{ id: 1, q: 1 }], { flashSales: [f] }, { now: T('2026-12-05T12:00') }).lines[0].price, 90000);
  assert.equal(gio([{ id: 1, q: 1 }], { flashSales: [f] }, { now: T('2026-12-05T14:00') }).lines[0].price, 100000, '14:00 là hết');
  assert.equal(gio([{ id: 1, q: 1 }], { flashSales: [flash({ off: true })] }).lines[0].price, 100000);
  assert.equal(gio([{ id: 1, q: 1 }], { flashSales: [flash({ items: [{ productId: 1, variant: null, price: 120000 }] })] }).lines[0].strikePrice, 0);
});

test('flash sale theo khung giờ mỗi ngày (giờ vàng HCK 20:00–22:00): đúng giờ Việt Nam, data-end = cuối khung hôm nay', () => {
  const f = flash({ start: T('2026-12-01T00:00'), end: T('2026-12-31T00:00'), dailyFrom: '20:00', dailyTo: '22:00' });
  assert.equal(flashActive(f, T('2026-12-05T19:59')), false);
  assert.equal(flashActive(f, T('2026-12-05T20:30')), true);
  assert.equal(flashActive(f, T('2026-12-05T22:00')), false);
  assert.equal(flashEndsAt(f, T('2026-12-05T20:30')), T('2026-12-05T22:00'));
  const h = homeFlash([f], T('2026-12-05T10:00'));
  assert.equal(h.state, 'soon'); assert.equal(h.start, T('2026-12-05T20:00'));
});

test('flash sale theo phân loại: chỉ giảm đúng phân loại đã chọn', () => {
  const f = flash({ items: [{ productId: 2, variant: 1, pct: 10 }] });
  const r = gio([{ id: 2, v: 0, q: 1 }, { id: 2, v: 1, q: 1 }], { flashSales: [f] });
  assert.equal(r.lines[0].price, 15000); assert.equal(r.lines[1].price, 297000);
});

test('giá gạch ngang chỉ là giá thật: không flash thì 0, compareAt admin nhập chỉ hiện khi bật; không bao giờ ×1,25', () => {
  const p1 = SP[0], p3 = SP[2];
  const base = { flashSales: [], events: [], settings: { display: { showCompareAt: false } } };
  assert.deepEqual([displayPrice(p1, 0, base, NOW).price, displayPrice(p1, 0, base, NOW).strike], [100000, 0]);
  assert.equal(displayPrice(p3, 0, base, NOW).strike, 0, 'mặc định không in compareAt (như HCK showOldPrice=false)');
  const bat = { ...base, settings: { display: { showCompareAt: true } } };
  assert.equal(displayPrice(p3, 0, bat, NOW).strike, 55000);
  assert.equal(displayPrice(p1, 0, bat, NOW).strike, 0, 'không có giá trước giảm thật thì không gạch');
  const d = displayPrice(p1, 0, { ...base, flashSales: [flash()] }, NOW);
  assert.deepEqual([d.price, d.strike, d.pctOff], [90000, 100000, 10]);
  assert.equal(d.flash.end, '2026-12-06T00:00:00+07:00', 'data-end có múi giờ +07:00');
  for (const p of SP.filter((x) => !x.hidden)) { const x = displayPrice(p, 0, bat, NOW); assert.notEqual(x.strike, Math.round(x.price * 1.25)); }
});

test('sự kiện "tạm dừng chương trình thường ngày": chỉ flash gắn sự kiện chạy', () => {
  const ev = { id: 'ev1', start: T('2026-12-05T00:00'), end: T('2026-12-06T00:00'), pauseRegular: true };
  const promo = { flashSales: [flash(), flash({ id: 'fs-ev', eventId: 'ev1', items: [{ productId: 3, variant: null, pct: 20 }] })], events: [ev] };
  const r = gio([{ id: 1, q: 1 }, { id: 3, q: 1 }], promo);
  assert.equal(r.lines[0].price, 100000, 'flash thường tạm dừng'); assert.equal(r.lines[1].price, 36000);
  assert.equal(gio([{ id: 1, q: 1 }], { ...promo, events: [{ ...ev, pauseRegular: false }] }).lines[0].price, 90000);
});

test('combo: đủ bộ thì tính giá combo; thiếu món không áp; nhiều bộ; combo hết hạn không áp', () => {
  const r = gio([{ id: 1, q: 1 }, { id: 3, q: 2 }], { combos: [combo()] });
  assert.equal(r.subtotal, 190000); assert.equal(r.comboDiscount, 30000); assert.equal(r.total - r.shipping, 160000);
  assert.deepEqual(r.combos, [{ id: 'cb1', name: 'Combo thử', sets: 1, saving: 30000 }]);
  assert.equal(gio([{ id: 1, q: 1 }, { id: 3, q: 1 }], { combos: [combo()] }).comboDiscount, 0, 'thiếu 1 rong biển');
  const hai = gio([{ id: 1, q: 3 }, { id: 3, q: 4 }], { combos: [combo()] });
  assert.equal(hai.combos[0].sets, 2); assert.equal(hai.lines[0].comboQty, 2); assert.equal(hai.lines[0].eligibleQty, 1);
  assert.equal(gio([{ id: 1, q: 1 }, { id: 3, q: 2 }], { combos: [combo({ end: T('2026-12-01T00:00') })] }).comboDiscount, 0);
});

test('combo không cộng dồn với flash: chỉ áp khi rẻ hơn giá flash; khi áp thì cả bộ đúng giá combo', () => {
  const r = gio([{ id: 1, q: 1 }, { id: 3, q: 2 }], { flashSales: [flash()], combos: [combo()] });
  assert.equal(r.subtotal, 180000); assert.equal(r.comboDiscount, 20000); assert.equal(r.subtotal - r.discount, 160000);
  const re = gio([{ id: 1, q: 1 }, { id: 3, q: 2 }], { flashSales: [flash({ items: [{ productId: 1, variant: null, price: 60000 }] })], combos: [combo()] });
  assert.equal(re.comboDiscount, 0, 'flash đã rẻ hơn combo → giữ giá flash'); assert.equal(re.subtotal, 150000);
});

test('combo chọn bộ lợi nhất trước khi các bộ tranh cùng món', () => {
  const lines = [{ id: 1, v: 0, qty: 1, price: 100000, comboQty: 0 }, { id: 3, v: 0, qty: 2, price: 45000, comboQty: 0 }, { id: 4, v: 0, qty: 1, price: 420000, comboQty: 0 }];
  const res = applyCombos(lines, [combo(), combo({ id: 'cb2', name: 'Combo sữa', items: [{ productId: 1, qty: 1 }, { productId: 4, qty: 1 }], price: 450000 })], NOW);
  assert.deepEqual(res.map((c) => [c.id, c.sets, c.saving]), [['cb2', 1, 70000]]);
});

test('mua nhiều giảm % (HCK "mua từ 2 giảm 3%"): tắt sẵn; bật thì tính theo dòng, phần trong combo không tính', () => {
  assert.equal(gio([{ id: 1, q: 2 }], {}).multiBuyDiscount, 0);
  const s = { multiBuy: { enabled: true, minQty: 2, pct: 3 } };
  assert.equal(gio([{ id: 1, q: 2 }, { id: 4, q: 1 }], { settings: s }).multiBuyDiscount, 6000);
  assert.equal(gio([{ id: 1, q: 1 }, { id: 3, q: 2 }], { settings: s, combos: [combo()] }).multiBuyDiscount, 0);
});

test('giỏ: gộp dòng trùng, bỏ hàng ẩn / hết, giảm số lượng vượt tồn, bỏ phân loại không có', () => {
  const r = gio([{ id: 1, q: 1 }, { id: 1, v: 0, q: 2 }, { id: 6, q: 1 }, { id: 7, q: 1 }, { id: 4, q: 25 }, { id: 2, v: 9, q: 1 }, { id: 999, q: 1 }, { id: 'x', q: 1 }], {});
  assert.deepEqual(r.lines.map((l) => [l.id, l.qty]), [[1, 3], [4, 20]]);
  assert.equal(r.errors.length, 5);
  assert.ok(r.errors.some((e) => /chỉ còn 20/.test(e)));
});

test('phí ship: đủ mức miễn phí (sau giảm); mã freeship; mã freeship công khai tự áp; giỏ trống không thu ship', () => {
  assert.equal(gio([{ id: 1, q: 1 }], {}).shipping, 30000);
  assert.equal(gio([{ id: 1, q: 5 }], {}).freeshipBy, 'threshold');
  assert.equal(gio([{ id: 1, q: 5 }], { coupons: [coupon({ value: 10 })] }, { coupon: 'g10' }).shipping, 30000, '500k − 50k < 500k');
  const ship = coupon({ code: 'FREESHIP', type: 'ship', value: 0 });
  const r = gio([{ id: 1, q: 1 }], { coupons: [ship] }, { coupon: 'freeship' });
  assert.deepEqual([r.shipping, r.freeshipBy, r.coupon, r.couponDiscount], [0, 'coupon', 'FREESHIP', 0]);
  assert.equal(gio([{ id: 1, q: 1 }], { coupons: [coupon({ code: 'SHIP2', type: 'ship', min: 80000 })] }).freeshipBy, 'auto');
  assert.equal(gio([{ id: 1, q: 1 }], { coupons: [coupon({ code: 'SHIPRT', type: 'ship', scope: 'private' })] }).shipping, 30000, 'mã riêng tư không tự áp');
  const trong = gio([], {});
  assert.deepEqual([trong.shipping, trong.total], [0, 0]);
});

test('kết quả đổi được sang dạng /api/quote Polome; tổng = tạm tính − giảm + ship; thiếu now thì báo lỗi', () => {
  const r = gio([{ id: 1, q: 1 }, { id: 3, q: 2 }], { flashSales: [flash()], combos: [combo()], coupons: [coupon({ code: 'BOT10K', type: 'fixed', value: 10000 })] }, { coupon: 'bot10k' });
  assert.equal(r.total, r.subtotal - r.discount + r.shipping);
  const q = toPolomeQuote(r);
  for (const k of ['lines', 'subtotal', 'discount', 'coupon', 'couponMsg', 'shipping', 'total', 'freeshipMin', 'errors']) assert.ok(k in q, k);
  assert.deepEqual(Object.keys(q.lines[0]).sort(), ['id', 'image', 'name', 'oldPrice', 'price', 'qty', 'slug', 'stock', 'v', 'variant'].sort());
  assert.equal(q.km.breakdown.at(-1).amount, r.total);
  assert.throws(() => tinhGio([], {}), /ctx.now/);
  assert.equal(flashPriceFor(SP[0], 0, [flash()], NOW).price, 90000);
});
