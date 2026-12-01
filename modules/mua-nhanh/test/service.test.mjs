// Kiểm thử phía máy chủ: đặt đơn chống trùng qua hook, thông tin chuyển khoản theo đơn, mua lại, cấu hình từ biến môi trường.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMuaNhanh, createJsonStore, loadConfig, buildRoutes, matchRoute, runRoute, readPayload, vietqrPayload } from '../server/index.js';

const FAKE_BANK = { bin: '970436', account: '0011001234567', holder: 'POLOME DEMO' }; // giả
const BODY = (over = {}) => ({ name: 'Nguyễn Thị Mai', phone: '0912345678', province: '', address: '12 Trần Phú, Ba Đình, Hà Nội', payment: 'cod',
  items: [{ id: 1, v: 0, q: 2 }], coupon: '', clientOrderId: 'pl-test-0000000001', source: 'quick', ...over });

function setup({ hooks = {}, config = {}, now } = {}) {
  const polome = [];   // "bảng đơn của Polome" giả
  let seq = 0; const calls = { create: 0 };
  const base = {
    async createOrder(req, b) {
      calls.create++;
      if (b.items.some((x) => x.id === 99)) return { ok: false, error: 'Sản phẩm đã hết hàng' };
      const code = 'DH261201' + String(++seq).padStart(4, '0');
      polome.push({ code, phone: b.phone, name: b.name, total: 339000 * b.items[0].q + 30000, payment: b.payment, status: 'new', paid: false, createdAt: new Date(2026, 10, seq).toISOString(), items: b.items, clientOrderId: b.clientOrderId });
      return { ok: true, code, total: polome.at(-1).total };
    },
    async getOrder(code) { return polome.find((o) => o.code === code) || null; },
    async getProduct(id) { return { 1: { id: 1, name: 'Bò khô 200g', price: 339000 }, 2: { id: 2, name: 'Ẩn', price: 1, hidden: true } }[id] || null; },
    async listOrdersByUser(u) { return polome.filter((o) => o.phone === u.phone); },
  };
  const pay = createMuaNhanh({ store: createJsonStore(null), config: { bank: FAKE_BANK, ...config }, hooks: { ...base, ...hooks }, now });
  return { pay, polome, calls };
}

test('Đặt đơn qua hook createOrder: đúng dạng /api/orders, tỉnh tự đoán, trả mã + tổng tiền của Polome', async () => {
  const { pay, polome } = setup();
  const r = await pay.placeOrder(BODY());
  assert.equal(r.ok, true); assert.equal(r.code, 'DH2612010001'); assert.equal(r.total, 708000); assert.equal(r.duplicate, false);
  assert.equal(r.url, '/tra-cuu-don?ma=DH2612010001&sdt=0912345678');
  assert.equal(polome[0].clientOrderId, 'pl-test-0000000001');
  assert.equal(polome[0].phone, '0912345678');
});

test('Gửi lại cùng clientOrderId (hàng đợi, bấm 2 lần) → không tạo đơn thứ hai', async () => {
  const { pay, polome, calls } = setup();
  const a = await pay.placeOrder(BODY());
  const b = await pay.placeOrder(BODY());
  const [c, d] = await Promise.allSettled([pay.placeOrder(BODY({ clientOrderId: 'pl-test-0000000002' })), pay.placeOrder(BODY({ clientOrderId: 'pl-test-0000000002' }))]);
  assert.equal(b.duplicate, true); assert.equal(b.code, a.code);
  assert.equal(polome.length, 2); assert.equal(calls.create, 2);
  // 2 lần gửi đồng thời: 1 lần tạo đơn, lần kia hoặc nhận lại mã cũ hoặc 409 "đang xử lý" (khách tự thử lại)
  const codes = [c, d].filter((x) => x.status === 'fulfilled').map((x) => x.value.code);
  assert.ok(codes.length >= 1); assert.ok(codes.every((k) => k === codes[0]));
  const rej = [c, d].filter((x) => x.status === 'rejected'); rej.forEach((x) => assert.equal(x.reason.status, 409));
});

test('Cùng clientOrderId nhưng nội dung khác → từ chối (422), không tạo đơn', async () => {
  const { pay, polome } = setup();
  await pay.placeOrder(BODY());
  await assert.rejects(pay.placeOrder(BODY({ items: [{ id: 1, v: 0, q: 5 }] })), (e) => e.status === 422);
  assert.equal(polome.length, 1);
});

test('Polome từ chối (hết hàng) → 400 và gỡ khoá chống trùng; hook lỗi tạm → 503 cho gửi lại', async () => {
  const { pay } = setup();
  await assert.rejects(pay.placeOrder(BODY({ items: [{ id: 99, v: 0, q: 1 }] })), (e) => e.status === 400 && /hết hàng/.test(e.message));
  let fail = true;
  const s2 = setup({ hooks: { async createOrder() { if (fail) throw new Error('DB timeout'); return { ok: true, code: 'DH9', total: 1000 }; } } });
  await assert.rejects(s2.pay.placeOrder(BODY()), (e) => e.status === 503);
  fail = false;
  assert.equal((await s2.pay.placeOrder(BODY())).code, 'DH9');
});

test('Đơn "đang xử lý" bị treo quá 2 phút: tìm lại đơn thật bằng findOrderByClientId, không tạo trùng', async () => {
  let t = 1_000_000; let hang = true;
  const found = { code: 'DH-CU', total: 5000 };
  const s = setup({ now: () => t, hooks: { async createOrder() { if (hang) return new Promise(() => {}); return { ok: true, code: 'DH-MOI', total: 1 }; }, async findOrderByClientId(id) { return id === 'pl-test-0000000001' ? found : null; } } });
  s.pay.placeOrder(BODY());                         // lần 1 treo mãi (máy chủ chết giữa chừng)
  await new Promise((r) => setImmediate(r));
  await assert.rejects(s.pay.placeOrder(BODY()), (e) => e.status === 409);
  t += 121_000; hang = false;
  const r = await s.pay.placeOrder(BODY());
  assert.equal(r.code, 'DH-CU'); assert.equal(r.duplicate, true);
});

test('Kiểm tra dữ liệu: SĐT sai, không tỉnh, giỏ trống, thiếu clientOrderId, chọn chuyển khoản khi shop chưa bật', async () => {
  const { pay } = setup();
  await assert.rejects(pay.placeOrder(BODY({ phone: '12345' })), (e) => e.status === 400 && !!e.extra.errors.phone);
  await assert.rejects(pay.placeOrder(BODY({ address: 'số 5 ngõ 12 đường Láng' })), (e) => e.status === 400 && !!e.extra.errors.province);
  await assert.rejects(pay.placeOrder(BODY({ items: [] })), (e) => e.status === 400);
  await assert.rejects(pay.placeOrder(BODY({ clientOrderId: '' })), (e) => e.status === 400);
  const noBank = setup({ config: { bank: null } });
  await assert.rejects(noBank.pay.placeOrder(BODY({ payment: 'bank' })), (e) => e.status === 400);
});

test('Giới hạn số lần đặt đơn theo IP', async () => {
  const { pay } = setup({ config: { rate: { order: [2, 60000], lookup: [2, 60000] } } });
  await pay.placeOrder(BODY({ clientOrderId: 'pl-rate-0000000001' }), { ip: '1.2.3.4' });
  await pay.placeOrder(BODY({ clientOrderId: 'pl-rate-0000000002' }), { ip: '1.2.3.4' });
  await assert.rejects(pay.placeOrder(BODY({ clientOrderId: 'pl-rate-0000000003' }), { ip: '1.2.3.4' }), (e) => e.status === 429);
  await pay.placeOrder(BODY({ clientOrderId: 'pl-rate-0000000004' }), { ip: '5.6.7.8' });
});

test('Tra cứu chuyển khoản: cần đúng mã + SĐT; trả nội dung CK, không trả tên/địa chỉ; trình duyệt dựng được QR', async () => {
  const { pay, polome } = setup();
  const r = await pay.placeOrder(BODY({ payment: 'bank' }));
  await assert.rejects(pay.payInfo({ code: r.code, phone: '0999999999' }), (e) => e.status === 404);
  const info = await pay.payInfo({ code: r.code.toLowerCase(), phone: '+84 912 345 678' });
  assert.deepEqual(info, { ok: true, code: r.code, total: 708000, payment: 'bank', paid: false, closed: false, showQr: true, note: `NGUYEN THI MAI_thanhtoan_${r.code}` });
  const qr = readPayload(vietqrPayload({ bin: pay.config.bank.bin, account: pay.config.bank.account, amount: info.total, info: info.note }));
  assert.deepEqual([qr.amount, qr.info, qr.bin, qr.crcOk], [708000, info.note, '970436', true]);
  polome[0].paid = true;
  assert.equal((await pay.payInfo({ code: r.code, phone: '0912345678' })).showQr, false);
  const cod = await pay.placeOrder(BODY({ clientOrderId: 'pl-test-cod0000001' }));
  assert.equal((await pay.payInfo({ code: cod.code, phone: '0912345678' })).showQr, false);
});

test('Mua lại theo tài khoản: đơn gần nhất, bỏ món ẩn; không đăng nhập thì null', async () => {
  const { pay } = setup();
  await pay.placeOrder(BODY({ clientOrderId: 'pl-re-00000000001', items: [{ id: 1, v: 0, q: 1 }] }));
  await pay.placeOrder(BODY({ clientOrderId: 'pl-re-00000000002', items: [{ id: 1, v: 0, q: 3 }, { id: 2, v: 0, q: 1 }] }));
  const r = await pay.lastOrder({ id: 7, phone: '0912345678' });
  assert.equal(r.order.code, 'DH2612010002'); assert.deepEqual(r.order.items, [{ id: 1, v: 0, q: 3, name: 'Bò khô 200g' }]);
  assert.equal((await pay.lastOrder(null)).order, null);
});

test('Cấu hình từ biến môi trường POLOME_PAY_*: thiếu/sai ngân hàng thì tự tắt chuyển khoản', () => {
  const ok = loadConfig({ POLOME_PAY_BANK_BIN: '970422', POLOME_PAY_BANK_ACCOUNT: '0123 456 789', POLOME_PAY_BANK_HOLDER: 'cong ty polome', POLOME_PAY_NOTE_MAX: '25' });
  assert.deepEqual(ok.config.bank, { bin: '970422', account: '0123456789', holder: 'CONG TY POLOME', name: 'MB Bank' });
  assert.equal(ok.config.features.bank, true); assert.equal(ok.config.noteMax, 25); assert.equal(ok.warnings.length, 0);
  const none = loadConfig({});
  assert.equal(none.config.bank, null); assert.equal(none.config.features.bank, false); assert.equal(none.warnings.length, 1);
  const bad = loadConfig({ POLOME_PAY_BANK_BIN: '9704', POLOME_PAY_BANK_ACCOUNT: '123456' });
  assert.equal(bad.config.features.bank, false); assert.match(bad.warnings[0], /BIN/);
  assert.deepEqual(loadConfig({ POLOME_PAY_FEATURES: 'quick, queue' }).config.features, { quick: true, bank: false, reorder: false, queue: true });
});

test('Bảng route: khớp đường dẫn, lỗi trả {ok:false, error} đúng mã HTTP', async () => {
  const { pay } = setup();
  const routes = buildRoutes(pay.service);
  const m = matchRoute(routes, 'GET', '/api/mua-nhanh/product/2');
  assert.deepEqual(m.params, { id: '2' });
  const out = await runRoute(m.route, { params: m.params, query: {}, body: {} });
  assert.equal(out.status, 404); assert.equal(out.json.ok, false);
  const cfg = await runRoute(matchRoute(routes, 'GET', '/api/mua-nhanh/config').route, { user: null });
  assert.equal(cfg.json.bank.account, '0011001234567'); assert.equal(cfg.json.transferFormat, '{name}_thanhtoan_{code}');
  assert.equal(matchRoute(routes, 'DELETE', '/api/mua-nhanh/orders'), null);
});
