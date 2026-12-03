// Kiểm thử: trang sự kiện /su-kien/<slug> (giờ, noindex, giá gạch thật, data-end), kiểm tra dữ liệu admin, báo giá, giữ lượt dùng mã, quyền.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPromoService } from '../server/service.js';
import { createJsonStore } from '../server/store-json.js';
import { buildRoutes, matchRoute, runRoute } from '../server/routes.js';
import { normalizeEvent, normalizeFlash, normalizeCoupon, normalizeGift, normalizeCombo } from '../server/config.js';
import { renderEventPage, eventState, renderFlashBlock, flashCountdownAttr } from '../server/render.js';
import { SP, T, NOW, flash } from './_du-lieu.mjs';

const ev = (x = {}) => normalizeEvent({ title: 'Ngày hội thử 12.12', slug: 'ngay-hoi-thu', tagline: 'Ưu đãi thử', banner: '/img/su-kien/thu.jpg',
  showFrom: '2026-12-01T00:00', start: '2026-12-12T00:00', end: '2026-12-13T00:00', products: [1, 3], rules: 'Không cộng dồn\nMỗi đơn 1 mã', ...x }).rec;
const promo = (x = {}) => ({ flashSales: [], combos: [], coupons: [], gifts: [], events: [], settings: undefined, ...x });

test('trạng thái trang sự kiện: chưa tới ngày hiện → 404; sắp diễn ra; đang diễn ra; hết → 410 có noindex; ẩn → 404', () => {
  const e = { ...ev(), id: 'ev1' };
  assert.equal(eventState(e, T('2026-11-30T23:59')), 'not-yet');
  assert.equal(renderEventPage(e, { products: SP, promo: promo(), now: T('2026-11-30T23:59') }).status, 404);
  assert.equal(renderEventPage(e, { products: SP, promo: promo(), now: T('2026-11-30T23:59'), preview: true }).status, 200, 'admin xem thử');
  const sap = renderEventPage(e, { products: SP, promo: promo(), now: T('2026-12-05T10:00'), siteUrl: 'https://vd.test' });
  assert.equal(sap.status, 200); assert.match(sap.body, /Sắp diễn ra/); assert.match(sap.body, /Bắt đầu sau/);
  assert.match(sap.body, /data-end="2026-12-12T00:00:00\+07:00"/, 'đếm ngược tới giờ bắt đầu thật');
  assert.match(sap.head, /<link rel="canonical" href="https:\/\/vd.test\/su-kien\/ngay-hoi-thu">/);
  assert.match(sap.head, /noindex/, 'mặc định noindex như trang 20/10 HCK');
  const dang = renderEventPage({ ...e, noindex: false }, { products: SP, promo: promo(), now: T('2026-12-12T08:00') });
  assert.doesNotMatch(dang.head, /noindex/); assert.match(dang.body, /Đang diễn ra/); assert.match(dang.body, /data-end="2026-12-13T00:00:00\+07:00"/);
  const het = renderEventPage({ ...e, noindex: false }, { products: SP, promo: promo(), now: T('2026-12-13T00:00') });
  assert.equal(het.status, 410); assert.match(het.head, /noindex/); assert.match(het.body, /đã kết thúc/);
  assert.equal(renderEventPage({ ...e, hidden: true }, { products: SP, promo: promo(), now: T('2026-12-12T08:00') }).status, 404);
});

test('trang sự kiện: thẻ sản phẩm đúng markup Polome, không in "Đã bán"/sao, giá gạch chỉ khi có giá thật, chữ được thoát HTML', () => {
  const e = { ...ev({ title: 'Sale <b>thử</b>', blocks: [{ title: 'Khối 1', lines: 'Dòng a', products: [4] }] }), id: 'ev1' };
  const fs = flash({ id: 'fs-ev', eventId: 'ev1', start: T('2026-12-12T00:00'), end: T('2026-12-13T00:00'), items: [{ productId: 1, variant: null, pct: 10 }] });
  const p = renderEventPage(e, { products: SP, promo: promo({ flashSales: [fs] }), now: T('2026-12-12T09:00') });
  assert.match(p.body, /<article class="card"><a class="card-img" href="\/san-pham\/mien-ga-thu">/);
  assert.match(p.body, /<div class="card-acts"><button class="btn btn-sm add-cart" type="button" data-id="1" aria-label="Thêm vào giỏ"/);
  assert.doesNotMatch(p.body, /card-meta|Đã bán|★/);
  assert.match(p.body, /<b>90\.000₫<\/b> <s>100\.000₫<\/s>/, 'miến đang flash: gạch giá thường ngày');
  assert.doesNotMatch(p.body, /<s>55\.000₫<\/s>/, 'rong biển: compareAt không in khi chưa bật');
  assert.doesNotMatch(p.body, /<s>56\.250₫<\/s>|×1,25/);
  assert.match(p.body, /Sale &lt;b&gt;thử&lt;\/b&gt;/);
  assert.match(p.body, /Khối 1/); assert.match(p.body, /data-id="4"/);
});

test('khối flash trang chủ: có data-end thật khi đang chạy; sắp chạy thì ghi giờ bắt đầu, không đếm ngược; không có đợt → rỗng', () => {
  assert.equal(renderFlashBlock(promo(), SP, NOW), '');
  assert.equal(flashCountdownAttr(promo(), NOW), null);
  const p = promo({ flashSales: [flash()] });
  assert.match(renderFlashBlock(p, SP, NOW), /data-countdown data-end="2026-12-06T00:00:00\+07:00"><b>00<\/b>:<b>00<\/b>:<b>00<\/b>/);
  assert.deepEqual(flashCountdownAttr(p, NOW), { 'data-end': '2026-12-06T00:00:00+07:00' });
  const sap = renderFlashBlock(promo({ flashSales: [flash({ start: T('2026-12-07T09:00'), end: T('2026-12-07T12:00') })] }), SP, NOW);
  assert.match(sap, /Bắt đầu lúc 09:00 07\/12\/2026/); assert.doesNotMatch(sap, /data-end/);
});

test('kiểm tra dữ liệu admin: flash cần giờ kết thúc thật, kết thúc sau bắt đầu; mã 3+ ký tự; combo ≥ 2 món; quà cần mốc và quà; slug hợp lệ', () => {
  assert.match(normalizeFlash({ items: [{ productId: 1, pct: 10 }] }).errors.join(), /giờ kết thúc thật/);
  assert.match(normalizeFlash({ start: '2026-12-05T10:00', end: '2026-12-05T09:00', items: [{ productId: 1, pct: 10 }] }).errors.join(), /phải sau/);
  assert.match(normalizeFlash({ end: '2026-12-05T10:00', dailyFrom: '22:00', dailyTo: '20:00', items: [{ productId: 1, pct: 10 }] }).errors.join(), /Khung giờ/);
  assert.equal(normalizeFlash({ end: '2026-12-05T10:00', items: [{ productId: 1, pct: 10 }] }).rec.end, T('2026-12-05T10:00'), 'giờ admin nhập hiểu là giờ Việt Nam');
  assert.equal(normalizeCoupon({ code: 'ab', value: 5 }).errors.length > 0, true);
  assert.equal(normalizeCoupon({ code: ' giam-10 ', value: 10 }).rec.code, 'GIAM10');
  assert.match(normalizeCoupon({ code: 'SPX', scope: 'product', value: 5 }).errors.join(), /chọn sản phẩm/);
  assert.match(normalizeCombo({ items: [{ productId: 1, qty: 1 }], price: 1000 }).errors.join(), /ít nhất 2/);
  assert.equal(normalizeCombo({ items: [{ productId: 1, qty: 2 }], price: 150000 }).errors.length, 0);
  const g = normalizeGift({ end: '2026-12-31T00:00', mainProducts: '4, 5', tiers: [], giftOptions: [] });
  assert.equal(g.errors.length, 2); assert.deepEqual(g.rec.mainProducts, [4, 5]);
  assert.equal(normalizeEvent({ title: 'Tết Nguyên Đán', start: '2027-01-20T00:00', end: '2027-02-01T00:00' }).rec.slug, 'tet-nguyen-dan');
  assert.match(normalizeEvent({ title: 'x', slug: '../admin', start: '2027-01-20T00:00', end: '2027-02-01T00:00' }).rec.slug, /^[a-z0-9-]+$/);
  assert.equal(normalizeEvent({ title: 'x', banner: 'javascript:alert(1)', start: '2027-01-20T00:00', end: '2027-02-01T00:00' }).rec.banner, '');
});

function svc(t = NOW) {
  let clock = t;
  const s = createPromoService({ store: createJsonStore(null), now: () => clock, hooks: { listProducts: async () => SP, customerInfo: async (ph) => (ph === '0912345678' ? { spend: 30000000, hasOrdered: true } : { spend: 0, hasOrdered: false }) } });
  return { s, set: (x) => { clock = x; } };
}

test('dịch vụ: lưu và đọc lại; trùng đường dẫn sự kiện bị chặn; tắt/bật; xoá; nhật ký', async () => {
  const { s } = svc();
  const a = await s.saveItem('event', { title: 'Sự kiện A', slug: 'su-kien-a', start: '2026-12-10T00:00', end: '2026-12-11T00:00' }, 'Chủ shop');
  assert.equal(a.ok, true); assert.ok(a.item.id);
  const b = await s.saveItem('event', { title: 'Sự kiện B', slug: 'su-kien-a', start: '2026-12-10T00:00', end: '2026-12-11T00:00' });
  assert.equal(b.ok, false); assert.match(b.msg, /đã có sự kiện/);
  assert.equal((await s.saveItem('coupon', { code: 'TET10', type: 'percent', value: 10 })).ok, true);
  assert.equal((await s.setOff('coupon', 'TET10', true)).item.off, true);
  assert.equal((await s.quote({ items: [{ id: 1, q: 1 }], coupon: 'tet10' })).couponMsg, 'Mã giảm giá không hợp lệ', 'mã đã tắt');
  assert.equal((await s.deleteItem('event', a.item.id)).ok, true);
  assert.equal((await s.saveItem('khac', {}).catch((e) => e.status)), 404);
  const log = await s.listLog(10);
  assert.ok(log.length >= 4); assert.equal(log.at(-1).by, 'Chủ shop');
});

test('đặt đơn: tính lại giá + giữ lượt mã trong 1 khoá; hết lượt / 1 lần mỗi SĐT; đơn huỷ trả lượt; mã sai thì không cho đặt', async () => {
  const { s } = svc();
  await s.saveItem('coupon', { code: 'MOT', type: 'fixed', value: 10000, oncePerCustomer: true, totalLimit: 2 });
  const b = (phone) => ({ items: [{ id: 1, v: 0, q: 1 }], coupon: 'MOT', phone });
  const [r1, r2] = await Promise.all([s.placeOrder('DH1', b('0900000001')), s.placeOrder('DH2', b('0900000001'))]);
  assert.equal(r1.ok, true); assert.equal(r1.quote.couponDiscount, 10000);
  assert.equal(r2.ok, false); assert.match(r2.msg, /1 lần cho mỗi khách/);
  assert.equal((await s.placeOrder('DH3', b('0900000002'))).ok, true);
  assert.match((await s.placeOrder('DH4', b('0900000003'))).msg, /hết lượt/);
  assert.equal((await s.orderStatusChanged('DH3', 'cancelled')).changed, 1);
  assert.equal((await s.placeOrder('DH5', b('0900000003'))).ok, true, 'đơn huỷ trả lại lượt');
  assert.equal((await s.placeOrder('DH6', { items: [{ id: 1, q: 1 }], phone: '123' })).ok, false);
  assert.equal((await s.placeOrder('DH7', { items: [], phone: '0900000009' })).ok, false);
  const ok = await s.placeOrder('DH8', { items: [{ id: 1, q: 1 }], phone: '0900000009' });
  assert.equal(ok.summary.total, ok.quote.total);
});

test('báo giá: khách đăng nhập đúng SĐT mới "đã xác thực" (hạng), khách đã mua không dùng mã đơn đầu, ship dự phòng', async () => {
  const { s } = svc();
  await s.saveSettings({ tiers: { enabled: true, verifiedOnly: true } });
  await s.saveItem('coupon', { code: 'DAU', type: 'fixed', value: 20000, firstOrderOnly: true });
  await s.saveItem('coupon', { code: 'NHO5K', type: 'fixed', value: 5000 });
  const thay = await s.placeOrder('DH-HANG', { items: [{ id: 4, q: 1 }], phone: '0912345678', coupon: 'NHO5K' }, { id: 9, phone: '0912345678' });
  assert.deepEqual([thay.ok, thay.quote.couponReplaced, thay.quote.tier.applied], [true, true, true], 'mã bị hạng thay thì vẫn cho đặt, không trừ lượt mã');
  const login = await s.quote({ items: [{ id: 4, q: 1 }], phone: '0912345678' }, { id: 9, phone: '+84912345678' });
  assert.deepEqual([login.tier.label, login.tier.applied, login.tier.amount], ['Gold', true, 29400]);
  const khach = await s.quote({ items: [{ id: 4, q: 1 }], phone: '0912345678' }, null);
  assert.equal(khach.tier.applied, false, 'không đăng nhập thì không giảm hạng');
  assert.match((await s.quote({ items: [{ id: 4, q: 1 }], phone: '0912345678', coupon: 'DAU' })).couponMsg, /lần đầu/);
  assert.equal((await s.quote({ items: [{ id: 4, q: 1 }], phone: '0900000001', coupon: 'DAU' })).couponDiscount, 20000);
  assert.equal((await s.quote({ items: [{ id: 1, q: 1 }] })).shipping, 30000);
  const q = await s.quotePolome({ items: [{ id: 1, q: 1 }] });
  assert.equal(q.freeshipMin, 500000); assert.ok(Array.isArray(q.km.breakdown));
});

test('route: quản trị cần quyền; công khai không cần; trang sự kiện trả HTML; mã riêng tư không lộ qua API công khai', async () => {
  const { s, set } = svc();
  await s.saveItem('coupon', { code: 'RIENG1', scope: 'private', type: 'fixed', value: 5000 });
  await s.saveItem('coupon', { code: 'CONGKHAI', type: 'fixed', value: 5000 });
  await s.saveItem('event', { title: 'Hội thử', slug: 'hoi-thu', start: '2026-12-05T00:00', end: '2026-12-06T00:00', products: [1] });
  const routes = buildRoutes(s);
  const call = async (method, path, x = {}) => { const m = matchRoute(routes, method, path); return runRoute(m.route, { body: {}, query: {}, params: m.params, user: null, actor: 'thử', can: async () => false, ...x }); };
  assert.equal((await call('GET', '/api/khuyen-mai/admin/all')).status, 403);
  assert.equal((await call('POST', '/api/khuyen-mai/admin/coupon', { body: { code: 'XXX', value: 1 } })).status, 403);
  assert.equal((await call('GET', '/api/khuyen-mai/admin/all', { can: async () => true })).status, 200);
  const ma = (await call('GET', '/api/khuyen-mai/ma')).json.list.map((c) => c.code);
  assert.deepEqual(ma, ['CONGKHAI']);
  const page = await call('GET', '/su-kien/hoi-thu');
  assert.equal(page.status, 200); assert.match(page.page.body, /Hội thử/);
  assert.equal((await call('GET', '/su-kien/khong-co')).status, 404);
  set(T('2026-12-07T00:00'));
  assert.equal((await call('GET', '/su-kien/hoi-thu')).status, 410);
  assert.equal((await call('POST', '/api/khuyen-mai/admin/khac', { can: async () => true })).status, 404);
});
