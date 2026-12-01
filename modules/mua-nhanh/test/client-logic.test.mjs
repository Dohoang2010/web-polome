// Kiểm thử logic phía khách: Mua nhanh (3 ô, đoán tỉnh, SĐT), hàng đợi đơn mất mạng, Mua lại đơn cũ.
import test from 'node:test';
import assert from 'node:assert/strict';
import { normPhone, phoneOk, guessProvince, validateCustomer, isComplete, buildOrderBody, cleanItems, newClientOrderId, clientIdOk, money } from '../public/lib/quick-buy.js';
import { createOrderQueue, classify, memoryStorage, tryLock, unlock, QUEUE_KEY } from '../public/lib/order-queue.js';
import { mergeIntoCart, pickLatest, snapshotOrder, summary, lastOrderFromHistory, shortDate } from '../public/lib/reorder.js';

// ---------- Mua nhanh ----------
test('SĐT: chuẩn hoá +84 / dấu cách, chỉ nhận di động 10 số (luật HCK)', () => {
  assert.equal(normPhone('+84 912.345.678'), '0912345678');
  assert.equal(normPhone('84912345678'), '0912345678');
  assert.ok(phoneOk('0912 345 678'));
  assert.ok(phoneOk('+84387654321'));
  assert.ok(!phoneOk('0212345678'));   // số bàn
  assert.ok(!phoneOk('091234567'));
});

test('Đoán tỉnh từ địa chỉ: lấy tên đứng sau cùng, hiểu HN / HCM / Sài Gòn', () => {
  assert.equal(guessProvince('12 phố Huế, Hai Bà Trưng, Hà Nội'), 'Hà Nội');
  assert.equal(guessProvince('45 Lê Lợi, P. Bến Nghé, Q1, TP HCM'), 'TP. Hồ Chí Minh');
  assert.equal(guessProvince('88 Nguyễn Trãi, Sài Gòn'), 'TP. Hồ Chí Minh');
  assert.equal(guessProvince('Thôn 3, xã Ea Kao, Đắk Lắk'), 'Đắk Lắk');
  assert.equal(guessProvince('tp hue'), 'Huế');
  assert.equal(guessProvince('khu tập thể nhà máy, ngõ 5'), '');
});

test('3 ô Mua nhanh: báo lỗi đúng ô; tỉnh tự đoán, đoán không ra thì hỏi thêm', () => {
  const bad = validateCustomer({ name: ' ', phone: '123', address: 'ngắn' });
  assert.deepEqual(Object.keys(bad.errors).sort(), ['address', 'name', 'phone']);
  const ok = validateCustomer({ name: ' Nguyễn  Thị Mai ', phone: '0912 345 678', address: '12 Trần Phú, Ba Đình, Hà Nội' });
  assert.ok(ok.ok); assert.equal(ok.value.name, 'Nguyễn Thị Mai'); assert.equal(ok.value.province, 'Hà Nội'); assert.equal(ok.value.phone, '0912345678');
  const noProv = validateCustomer({ name: 'Mai', phone: '0912345678', address: 'số 5 ngõ 12 đường Láng' });
  assert.ok(!noProv.ok); assert.ok(noProv.needProvince); assert.ok(noProv.errors.province);
  assert.ok(validateCustomer({ name: 'Mai', phone: '0912345678', address: 'số 5 ngõ 12 đường Láng', province: 'Hà Nội' }).ok);
});

test('Lần 2 mua 2 chạm: thông tin đã lưu đủ thì không cần nhập lại', () => {
  assert.ok(isComplete({ name: 'Mai', phone: '0912345678', address: '12 Trần Phú, Ba Đình', province: 'Hà Nội' }));
  assert.ok(!isComplete({ name: 'Mai', phone: '0912345678', address: '12 Trần Phú', province: '' }));
  assert.ok(!isComplete(null));
});

test('Thân đơn đúng dạng POST /api/orders của Polome + clientOrderId', () => {
  const b = buildOrderBody({ customer: { name: 'Mai', phone: '+84912345678', province: 'Hà Nội', address: '12 Trần Phú, Ba Đình' },
    items: [{ id: '7', v: '1', q: 2 }, { id: 'x', q: 1 }, { id: 3, q: 0 }], payment: 'bank', coupon: 'giam10', clientOrderId: 'pl-abc-123456' });
  assert.deepEqual(b, { name: 'Mai', phone: '0912345678', email: '', province: 'Hà Nội', address: '12 Trần Phú, Ba Đình', note: '', payment: 'bank',
    items: [{ id: 7, v: 1, q: 2 }], coupon: 'GIAM10', clientOrderId: 'pl-abc-123456', source: 'quick' });
  assert.equal(buildOrderBody({ customer: {}, items: [], payment: 'chuyen-khoan', clientOrderId: 'x' }).payment, 'cod');
  assert.equal(cleanItems([{ id: 1, q: 120 }]).length, 0);
});

test('Mã đơn tạm: đúng dạng, khác nhau mỗi lần', () => {
  const a = newClientOrderId(), b = newClientOrderId();
  assert.ok(clientIdOk(a) && clientIdOk(b)); assert.notEqual(a, b);
  assert.ok(!clientIdOk('A B')); assert.equal(money(1339000), '1.339.000₫');
});

// ---------- Hàng đợi ----------
test('Xếp loại kết quả gửi: mất mạng/5xx/409/429 thử lại, 400 bỏ, có mã đơn là xong', () => {
  assert.equal(classify(null, null), 'retry');
  assert.equal(classify(503, { ok: false }), 'retry');
  assert.equal(classify(409, { ok: false }), 'retry');
  assert.equal(classify(429, {}), 'retry');
  assert.equal(classify(400, { ok: false, error: 'Hết hàng' }), 'reject');
  assert.equal(classify(200, { ok: true, code: 'DH1' }), 'ok');
  assert.equal(classify(200, { ok: true }), 'retry');
});

function fakeServer() {
  // Máy chủ giả có chống trùng theo clientOrderId; "online" bật/tắt được
  const orders = new Map(); let online = true; let n = 0;
  return {
    orders, setOnline: (v) => { online = v; },
    async send(e) {
      if (!online) throw new TypeError('Failed to fetch');
      if (!e.body.items.length) return { status: 400, json: { ok: false, error: 'Giỏ trống' } };
      const id = e.clientOrderId;
      if (!orders.has(id)) orders.set(id, 'DH' + (++n));
      return { status: 200, json: { ok: true, code: orders.get(id), duplicate: n > 0 && orders.size < n } };
    },
  };
}

test('Mất mạng lúc đặt: đơn nằm lại; lần mở sau tự gửi; gửi lại nhiều lần vẫn chỉ 1 đơn', async () => {
  const storage = memoryStorage(); const srv = fakeServer();
  const q = createOrderQueue({ storage, send: (e) => srv.send(e) });
  q.add({ clientOrderId: 'pl-a-0000000001', body: { items: [{ id: 1, v: 0, q: 1 }] } });
  srv.setOnline(false);
  const r1 = await q.sendOne('pl-a-0000000001');
  assert.equal(r1.kind, 'retry'); assert.equal(q.size(), 1); assert.equal(q.list()[0].tries, 1);
  // "lần mở web sau": hàng đợi mới đọc lại từ cùng storage
  srv.setOnline(true);
  const q2 = createOrderQueue({ storage, send: (e) => srv.send(e) });
  const r2 = await q2.flush();
  assert.equal(r2.sent.length, 1); assert.equal(q2.size(), 0); assert.equal(srv.orders.size, 1);
  // Giả sử lần trước thật ra máy chủ đã nhận (mất mạng lúc nhận trả lời) – gửi lại cùng mã: vẫn 1 đơn
  q2.add({ clientOrderId: 'pl-a-0000000001', body: { items: [{ id: 1, v: 0, q: 1 }] } });
  const r3 = await q2.flush();
  assert.equal(r3.sent[0].result.code, 'DH1'); assert.equal(srv.orders.size, 1);
});

test('Đơn bị từ chối hẳn thì bỏ khỏi hàng đợi và báo lý do; đơn quá 72 giờ thì bỏ', async () => {
  const storage = memoryStorage(); const srv = fakeServer(); let t = 1_000_000;
  const q = createOrderQueue({ storage, send: (e) => srv.send(e), now: () => t });
  q.add({ clientOrderId: 'pl-b-0000000001', body: { items: [] } });
  q.add({ clientOrderId: 'pl-b-0000000002', body: { items: [{ id: 2, v: 0, q: 1 }] }, createdAt: t - 73 * 3600e3 });
  const r = await q.flush();
  assert.equal(r.rejected.length, 1); assert.equal(r.rejected[0].error, 'Giỏ trống');
  assert.equal(r.expired.length, 1); assert.equal(q.size(), 0); assert.equal(srv.orders.size, 0);
});

test('Vẫn mất mạng khi gửi lại: dừng sớm, giữ đủ các đơn', async () => {
  const storage = memoryStorage(); const srv = fakeServer(); srv.setOnline(false); let calls = 0;
  const q = createOrderQueue({ storage, send: (e) => { calls++; return srv.send(e); } });
  for (let i = 1; i <= 3; i++) q.add({ clientOrderId: `pl-c-000000000${i}`, body: { items: [{ id: i, v: 0, q: 1 }] } });
  const r = await q.flush();
  assert.equal(calls, 1); assert.equal(r.kept.length, 3); assert.equal(q.size(), 3);
});

test('Hàng đợi chịu được dữ liệu hỏng và giới hạn 10 đơn', () => {
  const storage = memoryStorage({ [QUEUE_KEY]: '{hỏng' });
  const q = createOrderQueue({ storage, send: async () => ({ status: 200, json: {} }) });
  assert.equal(q.size(), 0);
  for (let i = 0; i < 12; i++) q.add({ clientOrderId: `pl-d-${String(i).padStart(10, '0')}`, body: {} });
  assert.equal(q.size(), 10);
});

test('Khoá giữa các tab: tab khác không lấy được khoá khi còn hạn', () => {
  const s = memoryStorage(); let t = 0; const now = () => t;
  assert.ok(tryLock(s, 'tabA', now)); assert.ok(!tryLock(s, 'tabB', now));
  t = 31000; assert.ok(tryLock(s, 'tabB', now)); unlock(s, 'tabB'); assert.ok(tryLock(s, 'tabA', now));
});

// ---------- Mua lại ----------
test('Mua lại: cộng vào giỏ hiện tại, món trùng cộng dồn tối đa 99', () => {
  const cart = [{ id: 1, v: 0, q: 98 }, { id: 5, v: 0, q: 1 }];
  const order = { items: [{ id: 1, v: 0, q: 3, name: 'A' }, { id: 2, v: 1, q: 2, name: 'B' }] };
  assert.deepEqual(mergeIntoCart(cart, order), [{ id: 1, v: 0, q: 99 }, { id: 5, v: 0, q: 1 }, { id: 2, v: 1, q: 2 }]);
  assert.deepEqual(mergeIntoCart([], order), [{ id: 1, v: 0, q: 3 }, { id: 2, v: 1, q: 2 }]);
});

test('Mua lại: chọn đơn mới nhất giữa máy khách và máy chủ; tóm tắt dễ đọc', () => {
  const local = snapshotOrder({ code: 'DH1', at: 1000, total: 100, items: [{ id: 1, v: 0, q: 2, name: 'Bò khô 200g' }, { id: 2, v: 0, q: 1, name: 'Miến gà' }] });
  const server = { code: 'DH2', at: 2000, items: [{ id: 3, v: 0, q: 1, name: 'Sữa' }] };
  assert.equal(pickLatest(local, server).code, 'DH2');
  assert.equal(pickLatest(local, null).code, 'DH1');
  assert.equal(pickLatest(null, { items: [] }), null);
  assert.equal(summary(local), 'Bò khô 200g ×2 và 1 món khác');
  assert.equal(shortDate(Date.UTC(2026, 10, 27, 20, 0)), '28/11'); // 20:00 UTC = 03:00 sáng 28/11 giờ VN
});

test('Mua lại từ lịch sử đơn máy chủ: bỏ đơn huỷ và món đã ẩn', () => {
  const products = { 1: { name: 'Bò khô' }, 2: { name: 'Hết bán', hidden: true }, 3: { name: 'Miến' } };
  const orders = [
    { code: 'DH3', createdAt: '2026-11-30T10:00:00Z', status: 'cancelled', items: [{ id: 1, v: 0, q: 1 }] },
    { code: 'DH2', createdAt: '2026-11-20T10:00:00Z', status: 'delivered', items: [{ id: 2, v: 0, q: 1 }, { id: 3, v: 1, q: 2 }] },
    { code: 'DH1', createdAt: '2026-11-01T10:00:00Z', status: 'delivered', items: [{ id: 1, v: 0, q: 1 }] },
  ];
  const r = lastOrderFromHistory(orders, (id) => products[id] || null);
  assert.equal(r.code, 'DH2'); assert.deepEqual(r.items, [{ id: 3, v: 1, q: 2, name: 'Miến' }]);
  assert.equal(lastOrderFromHistory([], () => null), null);
});
