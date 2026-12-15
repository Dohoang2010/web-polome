// Kiểm thử trọn luồng với kho JSON trong bộ nhớ và đồng hồ giả:
// đăng ký → duyệt → bấm link → đặt đơn → giao → hết hạn đổi trả → tự chốt kỳ ngày 10 → trả tiền → hoàn hàng trừ kỳ sau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAffiliateService } from '../server/service.js';
import { createSqliteStore } from '../server/store-sqlite.js'; import { DatabaseSync } from 'node:sqlite'; const createJsonStore = () => createSqliteStore(new DatabaseSync(':memory:'));
import { buildRoutes, matchRoute, runRoute } from '../server/routes.js';

const DAY = 864e5;
const vn = (y, m, d, h = 9) => Date.UTC(y, m - 1, d, h - 7);
const PRODUCTS = [
  { id: 1, name: 'Miến gà (mẫu)', slug: 'mien-ga-mau', price: 300000, category: 'mien' },
  { id: 2, name: 'Bò khô (mẫu)', slug: 'bo-kho-mau', price: 100000, category: 'dac-san' },
  { id: 3, name: 'Sữa hạt (mẫu)', slug: 'sua-hat-mau', price: 200000, category: 'sua' },
];

function setup() {
  let t = vn(2026, 12, 1);
  const mails = [];
  const svc = createAffiliateService({ store: createJsonStore(null), now: () => t, siteUrl: 'http://shop.test',
    hooks: { listProducts: async () => PRODUCTS, sendEmail: async (m) => mails.push(m) } });
  return { svc, mails, clock: { get: () => t, set: (v) => { t = v; }, add: (ms) => { t += ms; } } };
}
const USER_P = { id: 'u-p', phone: '0900000201', name: 'Đối Tác Thử', email: 'doitac.thu@example.com' };
const FORM = { name: 'Đối Tác Thử', email: 'doitac.thu@example.com', code: 'THUNGHIEM', bankName: 'Ngân hàng Thử', bankAccount: '000111222333', idNumber: '000000000001', taxType: 'individual', agree: true, consent: true };

test('trọn luồng: đăng ký, duyệt, link, đơn, giao, chốt kỳ, trả, hoàn hàng trừ kỳ sau', async () => {
  const { svc, mails, clock } = setup();
  await svc.setProductRates({ ids: ['1', '2'], action: 'set', rate: 10 });
  await svc.setCategoryRate({ category: 'sua', action: 'set', rate: 6 });

  // Đăng ký: phải đăng nhập
  await assert.rejects(() => svc.register(null, FORM), /đăng nhập/);
  const reg = await svc.register(USER_P, FORM);
  assert.equal(reg.ok, true); assert.equal(reg.code, 'THUNGHIEM');
  assert.equal((await svc.register(USER_P, FORM)).ok, false, 'không đăng ký 2 lần');
  assert.equal((await svc.getMe(USER_P)).partner.status, 'pending');

  // Chưa duyệt → link chưa chạy
  assert.equal((await svc.recordClick({ code: 'thunghiem', vid: 'may1' })).ok, false);
  assert.equal((await svc.partnerAction('THUNGHIEM', 'approve', {}, 'Quản trị thử')).ok, true);
  assert.equal(mails.length, 1); assert.match(mails[0].subject, /Chào mừng/);

  // Khách bấm link, gõ SĐT, đặt đơn trên máy khác
  const c = await svc.recordClick({ code: 'THUNGHIEM', vid: 'may1', page: '/san-pham/mien-ga-mau' });
  assert.equal(c.ok, true); assert.equal(c.days, 7);
  assert.equal((await svc.linkPhone({ clickId: c.clickId, phone: '0900000101' })).ok, true);
  clock.add(2 * DAY);
  const o1 = await svc.onOrderCreated({ code: 'PL0001', phone: '0900000101', items: [{ productId: 1, qty: 1, price: 300000 }, { productId: 3, qty: 1, price: 200000 }], orderTotal: 530000, shipping: 30000 }, { clickId: '' });
  assert.equal(o1.source, 'other_device');
  assert.equal(o1.commission, 30000 + 12000, 'SP1 10% của 300k + nhóm sữa 6% của 200k');
  assert.equal((await svc.onOrderCreated({ code: 'PL0001', phone: '0900000101' }, {})).duplicate, true, 'gọi lại không tạo trùng');

  // Đơn cùng máy, rồi bị huỷ
  const o2 = await svc.onOrderCreated({ code: 'PL0002', phone: '0900000102', items: [{ productId: 2, qty: 2, price: 100000 }], goodsTotal: 200000 }, { clickId: c.clickId });
  assert.equal(o2.source, 'link'); assert.equal(o2.commission, 20000);
  await svc.onOrderStatusChanged('PL0002', 'Đã huỷ');

  // Đơn không qua link → không tính; đối tác tự mua → 0
  assert.equal((await svc.onOrderCreated({ code: 'PL0003', phone: '0900000999', items: [], goodsTotal: 100000 }, {})).attributed, false);
  const self = await svc.onOrderCreated({ code: 'PL0004', phone: '0900000201', items: [{ productId: 1, price: 300000 }], goodsTotal: 300000 }, { clickId: c.clickId });
  assert.equal(self.source, 'self'); assert.equal(self.commission, 0);

  // Giao ngày 03/12 → hết đổi trả 10/12 → vào kỳ 10/12
  await svc.onOrderStatusChanged('PL0001', 'delivered', { at: vn(2026, 12, 3, 8) });
  clock.set(vn(2026, 12, 9, 12));
  assert.equal((await svc.runScheduled()).closed, 0, 'chưa tới ngày 10');
  let me = await svc.getMe(USER_P);
  assert.equal(me.dashboard.totals.inReturnWindow, 42000, "giao 03/12 08:00, còn hạn đổi trả tới 10/12 08:00"); assert.equal(me.dashboard.totals.payable, 0);
  assert.equal(me.dashboard.products.length, 3, 'SP1, SP2 (% riêng) và SP3 (nhóm sữa)');
  assert.equal(me.dashboard.products.find((p) => p.id === '1').link, 'http://shop.test/san-pham/mien-ga-mau?aff=THUNGHIEM');

  clock.set(vn(2026, 12, 10, 8));
  const run = await svc.runScheduled();
  assert.equal(run.closed, 1); assert.deepEqual(run.periods, ['KY261210-THUNGHIEM']);
  assert.equal((await svc.runScheduled()).closed, 0, 'mỗi tháng chỉ tự chốt 1 lần');
  const per = await svc.adminPeriods({ month: '2026-12' });
  assert.equal(per.list[0].gross, 42000); assert.equal(per.list[0].tax, 0, 'dưới 2 triệu không khấu trừ');
  assert.equal(per.list[0].idNumber, '••••001', 'không có quyền thanh toán thì CCCD bị che');

  assert.equal((await svc.payPeriod('KY261210-THUNGHIEM', 'x')).ok, false, 'phải có mã giao dịch');
  assert.equal((await svc.payPeriod('KY261210-THUNGHIEM', 'FT26121000001', 'Kế toán thử')).ok, true);
  assert.equal((await svc.payPeriod('KY261210-THUNGHIEM', 'FT26121000001')).ok, false, 'không trả 2 lần');
  me = await svc.getMe(USER_P);
  assert.equal(me.dashboard.totals.paid, 42000);

  // Hoàn hàng sau khi đã trả → trừ ở kỳ sau cùng đơn mới
  await svc.onOrderStatusChanged('PL0001', 'Đã hoàn hàng');
  clock.set(vn(2026, 12, 20));
  const c2 = await svc.recordClick({ code: 'THUNGHIEM', vid: 'may2' });
  await svc.onOrderCreated({ code: 'PL0005', phone: '0900000105', items: [], goodsTotal: 0, userId: 'x' }, { clickId: c2.clickId });
  const big = await svc.manualAssign({ orderCode: 'ZL0006', phone: '0900000106', partnerCode: 'THUNGHIEM', goodsTotal: 30000000, source: 'zalo', reason: 'Khách nhắn Zalo kèm mã' }, 'Quản trị thử');
  assert.equal(big.commission, 2400000, 'Zalo 8% mặc định');
  await svc.onOrderStatusChanged('ZL0006', 'delivered', { at: vn(2026, 12, 21) });
  clock.set(vn(2027, 1, 10, 7));
  const run2 = await svc.runScheduled();
  assert.equal(run2.closed, 1);
  const k = (await svc.adminPeriods({ month: '2027-01' })).list[0];
  assert.equal(k.adjustment, -42000); assert.equal(k.taxable, 2358000); assert.equal(k.tax, 235800); assert.equal(k.net, 2122200);
});

test('chương trình tắt: không ghi nhận lượt bấm / đơn mới, đơn cũ vẫn xử lý', async () => {
  const { svc } = setup();
  await svc.register(USER_P, FORM); await svc.partnerAction('THUNGHIEM', 'approve');
  const c = await svc.recordClick({ code: 'THUNGHIEM', vid: 'a' });
  await svc.onOrderCreated({ code: 'PL1', phone: '0900000101', items: [], goodsTotal: 100000 }, { clickId: c.clickId });
  await svc.saveConfig({ enabled: false });
  assert.equal((await svc.recordClick({ code: 'THUNGHIEM', vid: 'b' })).ok, false);
  assert.equal((await svc.onOrderCreated({ code: 'PL2', phone: '0900000101', items: [], goodsTotal: 100000 }, { clickId: c.clickId })).attributed, false);
  assert.equal((await svc.onOrderStatusChanged('PL1', 'delivered')).status, 'delivered');
});

test('khoá đối tác: link ngừng ghi nhận, kỳ vẫn chốt phần đã phát sinh', async () => {
  const { svc, clock } = setup();
  await svc.register(USER_P, FORM); await svc.partnerAction('THUNGHIEM', 'approve');
  await svc.saveConfig({ onlyListedProducts: false });
  const c = await svc.recordClick({ code: 'THUNGHIEM', vid: 'a' });
  await svc.onOrderCreated({ code: 'PL1', phone: '0900000101', items: [{ productId: 2, price: 100000 }], goodsTotal: 100000 }, { clickId: c.clickId });
  await svc.onOrderStatusChanged('PL1', 'delivered');
  assert.equal((await svc.partnerAction('THUNGHIEM', 'lock')).ok, true);
  assert.equal((await svc.recordClick({ code: 'THUNGHIEM', vid: 'c' })).ok, false);
  assert.equal((await svc.onOrderCreated({ code: 'PL2', phone: '0900000102', items: [], goodsTotal: 100000 }, { clickId: c.clickId })).attributed, false);
  clock.set(vn(2026, 12, 10));
  assert.equal((await svc.runScheduled()).closed, 1);
  assert.equal((await svc.partnerAction('THUNGHIEM', 'lock')).ok, false, 'không khoá 2 lần');
});

test('mã đối tác tự sinh từ tên khi để trống; chống trùng', async () => {
  const { svc } = setup();
  const a = await svc.register({ id: 1, phone: '0900000301' }, { ...FORM, name: 'Nguyễn Thị Hằng', code: '' });
  const b = await svc.register({ id: 2, phone: '0900000302' }, { ...FORM, name: 'Trần Hằng', code: '' });
  assert.equal(a.code, 'HANG'); assert.equal(b.code, 'HANG2');
  assert.equal((await svc.register({ id: 3, phone: '0900000303' }, { ...FORM, code: 'hang' })).ok, false);
  assert.equal((await svc.register({ id: 4, phone: '0900000304' }, { ...FORM, code: 'AB' })).ok, false, 'mã quá ngắn');
  assert.equal((await svc.register({ id: 5, phone: '0900000305' }, { ...FORM, code: 'OKMA', consent: false })).ok, false, 'phải đồng ý xử lý dữ liệu');
});

test('chiến dịch riêng: tạo, chống bấm 2 lần, áp cho đơn, dừng', async () => {
  const { svc } = setup();
  await svc.register(USER_P, FORM); await svc.partnerAction('THUNGHIEM', 'approve');
  await svc.setProductRates({ ids: ['1'], action: 'set', rate: 10 });
  const r1 = await svc.saveCampaign({ name: 'Thử tháng 12', partners: ['THUNGHIEM'], allProducts: false, rates: { 1: 15 }, formId: 'f1' });
  const r2 = await svc.saveCampaign({ name: 'Thử tháng 12', partners: ['THUNGHIEM'], allProducts: false, rates: { 1: 15 }, formId: 'f1' });
  assert.equal(r1.id, r2.id); assert.equal((await svc.adminCampaigns()).list.length, 1);
  const c = await svc.recordClick({ code: 'THUNGHIEM', vid: 'a' });
  assert.equal((await svc.onOrderCreated({ code: 'PL1', phone: '0900000101', items: [{ productId: 1, price: 100000 }], goodsTotal: 100000 }, { clickId: c.clickId })).commission, 15000);
  await svc.setCampaignStatus(r1.id, 'stop');
  assert.equal((await svc.onOrderCreated({ code: 'PL2', phone: '0900000101', items: [{ productId: 1, price: 100000 }], goodsTotal: 100000 }, { clickId: c.clickId })).commission, 10000);
  assert.equal((await svc.saveCampaign({ name: 'Sai giờ', partners: ['THUNGHIEM'], allProducts: true, allRate: 5, start: '2026-12-10T10:00', end: '2026-12-01T10:00' })).ok, false);
});

test('CSV: có BOM, chặn chèn công thức Excel', async () => {
  const { svc } = setup();
  await svc.register(USER_P, { ...FORM, name: '=HYPERLINK("x")', channel: '+cmd' });
  const f = await svc.exportCsv('partners', {});
  assert.ok(f.content.startsWith('﻿'));
  assert.match(f.content, /"'=HYPERLINK\(""x""\)"/);
  assert.match(f.content, /"'\+cmd"/);
});

test('API: quyền, chuyển hướng link rút gọn an toàn, cookie lượt bấm', async () => {
  const { svc } = setup();
  await svc.register(USER_P, FORM); await svc.partnerAction('THUNGHIEM', 'approve');
  const routes = buildRoutes(svc);
  const call = async (method, path, { body = {}, user = null, perms = [], clickId = '' } = {}) => {
    const [p, qs] = path.split('?'); const m = matchRoute(routes, method, p); assert.ok(m, path);
    const cookies = [];
    const out = await runRoute(m.route, { body, query: Object.fromEntries(new URLSearchParams(qs || '')), params: m.params, user, actor: 'thử',
      can: async (x) => perms.includes(x), clickId, setCookie: (n, v, a) => cookies.push(`${n}=${v}; Max-Age=${a}`) });
    return { ...out, cookies };
  };
  assert.equal((await call('GET', '/api/doi-tac/admin/partners')).status, 403);
  assert.equal((await call('POST', '/api/doi-tac/admin/periods/close', { perms: ['affiliate.view'] })).status, 403, 'chốt kỳ cần quyền thanh toán');
  assert.equal((await call('GET', '/api/doi-tac/admin/partners', { perms: ['affiliate.view'] })).status, 200);
  assert.equal((await call('POST', '/api/doi-tac/register', { body: FORM })).status, 401);
  assert.equal((await call('GET', '/r/thunghiem/mien-ga-mau')).redirect, '/san-pham/mien-ga-mau?aff=THUNGHIEM');
  assert.equal((await call('GET', '/r/THUNGHIEM/..%2F..%2Fevil.com')).redirect, '/?aff=THUNGHIEM', 'slug lạ → về trang chủ, không chuyển ra ngoài');
  assert.equal((await call('GET', '/r/THUNGHIEM/999999')).redirect, '/?aff=THUNGHIEM', 'số sản phẩm không có → về trang chủ');
  const c = await call('POST', '/api/doi-tac/click', { body: { code: 'THUNGHIEM', vid: 'v1' } });
  assert.equal(c.status, 200); assert.match(c.cookies[0], /^pl_aff=LB[0-9A-F]{16}; Max-Age=604800/);
});
