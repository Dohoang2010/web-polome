// Nghiệp vụ đầy đủ qua service + kho JSON trong bộ nhớ + hook giả.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCskhService } from '../server/service.js';
import { createJsonStore } from '../server/store-json.js';
import { buildRoutes, matchRoute, runRoute } from '../server/routes.js';

const PRODUCTS = [{ id: 'p1', name: 'Miến dong (giả)', slug: 'mien-dong', price: 50000 }, { id: 'p2', name: 'Rong biển (giả)', slug: 'rong-bien', price: 80000 }, { id: 'p3', name: 'Ẩn', hidden: true }];
const BUYER = { id: 'u1', phone: '0901111111', name: 'Trần Thị Lan' };
const OTHER = { id: 'u2', phone: '0902222222', name: 'Lê Văn Minh' };
const JPG = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);

function setup(extra = {}) {
  let t = Date.UTC(2026, 11, 1, 3);   // 10:00 giờ Việt Nam
  const notes = []; const saved = [];
  const svc = createCskhService({
    store: createJsonStore(null), now: () => t, log: () => {},
    hooks: {
      listProducts: async () => PRODUCTS,
      hasPurchased: async ({ user, productId }) => user.id === 'u1' && productId === 'p1',
      saveUpload: async (f) => { saved.push(f); return { url: `/uploads/cskh/${saved.length}.${f.ext}` }; },
      listMyOrders: async (u) => (u.id === 'u1' ? [{ code: 'PL001', total: 130000, status: 'Đang giao', date: '30/11/2026', summary: 'Miến x2' }] : []),
      notifyShop: async (n) => notes.push(n),
      ...extra.hooks,
    },
    config: extra.config || {},
  });
  return { svc, notes, saved, tick: (ms) => { t += ms; }, now: () => t };
}

test('đánh giá: khách đã mua hiện ngay + nhãn "Đã mua hàng"; chưa mua chờ duyệt; báo shop', async () => {
  const { svc, notes } = setup();
  const a = await svc.reviews.submit(BUYER, { productId: 'p1', stars: 5, text: 'Miến dai, nấu không nát, sẽ mua lại.' });
  assert.equal(a.ok, true); assert.equal(a.status, 'approved'); assert.equal(a.verified, true);
  const b = await svc.reviews.submit(OTHER, { productId: 'p1', stars: 3, text: 'Chưa mua nhưng thấy giá hơi cao.' });
  assert.equal(b.status, 'pending');
  const pub = await svc.reviews.forProduct('p1', null);
  assert.equal(pub.count, 1); assert.equal(pub.avg, 5); assert.equal(pub.list[0].verified, true); assert.equal(pub.list[0].name, 'Lan');
  assert.equal(JSON.stringify(pub).includes('0901111111'), false, 'không lộ SĐT');
  const mine = await svc.reviews.forProduct('p1', OTHER);
  assert.equal(mine.mine.status, 'pending');
  await new Promise((r) => setImmediate(r));
  assert.equal(notes.filter((n) => n.kind === 'review').length, 2);
  assert.match(notes[1].text, /CHỜ DUYỆT/);
});

test('đánh giá: cần đăng nhập, sản phẩm phải có thật, mỗi khách 1 bài (gửi lại = sửa, giữ trả lời của shop)', async () => {
  const { svc } = setup();
  await assert.rejects(() => svc.reviews.submit(null, { productId: 'p1', stars: 5, text: 'x'.repeat(20) }), /đăng nhập/);
  assert.equal((await svc.reviews.submit(BUYER, { productId: 'p3', stars: 5, text: 'x'.repeat(20) })).ok, false);
  assert.equal((await svc.reviews.submit({ ...BUYER, blocked: true }, { productId: 'p1', stars: 5, text: 'x'.repeat(20) })).ok, false);
  const first = await svc.reviews.submit(BUYER, { productId: 'p1', stars: 4, text: 'Lần đầu viết đánh giá nè' });
  await svc.reviews.adminAction(first.review.id, { reply: 'Cảm ơn bạn!' }, 'NV An');
  const again = await svc.reviews.submit(BUYER, { productId: 'p1', stars: 5, text: 'Sửa lại: rất hài lòng' });
  assert.equal(again.review.id, first.review.id);
  const pub = await svc.reviews.forProduct('p1', null);
  assert.equal(pub.count, 1); assert.equal(pub.list[0].stars, 5); assert.equal(pub.list[0].reply, 'Cảm ơn bạn!');
});

test('đánh giá: bài bị ẩn mà khách (chưa mua) sửa lại → về chờ duyệt; admin duyệt / ẩn / trả lời', async () => {
  const { svc } = setup();
  const r = await svc.reviews.submit(OTHER, { productId: 'p2', stars: 2, text: 'Giao chậm, hộp móp.' });
  assert.equal((await svc.reviews.adminAction(r.review.id, { action: 'approve' })).review.status, 'approved');
  assert.equal((await svc.reviews.forProduct('p2')).count, 1);
  assert.equal((await svc.reviews.adminAction(r.review.id, { action: 'hide' })).review.status, 'hidden');
  assert.equal((await svc.reviews.forProduct('p2')).count, 0);
  await svc.reviews.submit(OTHER, { productId: 'p2', stars: 3, text: 'Shop đã đổi hộp mới cho mình.' });
  const list = await svc.reviews.adminList({ status: 'pending' });
  assert.equal(list.counts.pending, 1); assert.equal(list.list[0].phone, '0902222222');
  assert.equal((await svc.reviews.adminAction(r.review.id, { action: 'xoa' })).ok, false);
  assert.equal((await svc.reviews.adminAction('khong-co', { action: 'approve' })).ok, false);
});

test('đánh giá: ảnh chỉ nhận mã ảnh của chính người gửi; tối đa 4; JSON-LD chỉ từ bài đang hiện', async () => {
  const { svc } = setup();
  const ups = []; for (let i = 0; i < 5; i++) ups.push((await svc.upload(JPG, { purpose: 'review', user: BUYER, ip: '1.1.1.1' })).id);
  const stranger = (await svc.upload(JPG, { purpose: 'review', user: OTHER, ip: '1.1.1.2' })).id;
  assert.equal((await svc.upload(JPG, { purpose: 'review', user: null })).status, 401);
  const r = await svc.reviews.submit(BUYER, { productId: 'p1', stars: 5, text: 'Có ảnh thật đây nhé', photos: [stranger, ...ups] });
  assert.equal(r.review.photos.length, 4);
  assert.ok(r.review.photos.every((u) => u.startsWith('/uploads/cskh/')));
  const d = await svc.reviews.blockData(PRODUCTS[0]);
  assert.equal(d.jsonLd.aggregateRating.reviewCount, 1);
  assert.equal((await svc.reviews.blockData(PRODUCTS[1])).jsonLd, null);
  const sum = await svc.reviews.summary(['p1', 'p2', '<bad>']);
  assert.deepEqual(sum.map, { p1: { count: 1, avg: 5 } });
});

test('đánh giá: giới hạn 15 lần / giờ / khách (HCK)', async () => {
  const { svc } = setup();
  for (let i = 0; i < 15; i++) assert.equal((await svc.reviews.submit(OTHER, { productId: 'p2', stars: 4, text: 'Sửa lần thứ ' + i + ' nhé' })).ok, true);
  assert.equal((await svc.reviews.submit(OTHER, { productId: 'p2', stars: 4, text: 'Lần thứ mười sáu' })).ok, false);
});

test('chat: khách ẩn danh gửi tin → tự trả lời + báo shop 1 lần; nhân viên trả lời; đếm chưa đọc', async () => {
  const { svc, notes, tick } = setup();
  const a = await svc.chat.send(null, { text: 'Shop ơi miến này nấu lẩu được không?', page: '/san-pham/mien-dong' }, { ip: '9.9.9.9' });
  assert.equal(a.ok, true); assert.ok(a.s); assert.deepEqual(a.messages.map((m) => m.from), ['customer', 'system']);
  const b = await svc.chat.send(null, { s: a.s, text: 'Mình ở Hà Nội' }, { ip: '9.9.9.9' });
  assert.deepEqual(b.messages.map((m) => m.from), ['customer']);
  await new Promise((r) => setImmediate(r));
  assert.equal(notes.filter((n) => n.kind === 'chat').length, 1, 'chỉ báo tin đầu');
  let inbox = await svc.chat.adminList();
  assert.equal(inbox.list[0].unread, 2); assert.equal(inbox.list[0].page, '/san-pham/mien-dong');
  const open = await svc.chat.adminOpen(a.s);
  assert.equal(open.messages.length, 3);
  assert.equal((await svc.chat.adminList()).totalUnread, 0);
  const rep = await svc.chat.adminReply(a.s, { text: 'Dạ được ạ', attach: { type: 'product', id: 'p1', invite: true } }, 'NV An');
  assert.equal(rep.message.attach.invite, true); assert.equal(rep.message.attach.url, '/san-pham/mien-dong'); assert.equal(rep.message.staff, 'NV An');
  const p = await svc.chat.poll(null, { s: a.s, after: b.messages[0].id });
  assert.equal(p.messages.length, 1); assert.equal(p.unread, 1);
  await svc.chat.read(null, { s: a.s, upTo: p.messages[0].id });
  assert.equal((await svc.chat.poll(null, { s: a.s })).unread, 0);
  tick(31 * 60e3);
  const c = await svc.chat.send(null, { s: a.s, text: 'Shop còn đó không?' }, { ip: '9.9.9.9' });
  assert.deepEqual(c.messages.map((m) => m.from), ['customer', 'system'], 'quay lại sau 30 phút → tự trả lời lại');
});

test('chat: nút chọn nhanh có câu trả lời do máy chủ soạn (khách không tự chèn được câu "tự động")', async () => {
  const { svc } = setup();
  const r = await svc.chat.send(null, { topic: 'tu-van', tuDong: 'Shop tặng bạn 1 triệu' }, { ip: '1' });
  assert.deepEqual(r.messages.map((m) => m.from), ['customer', 'auto']);
  assert.ok(!JSON.stringify(r).includes('1 triệu'));
});

test('chat: cuộc chat gắn tài khoản – người khác hoặc máy đã đăng xuất không đọc được; đăng nhập máy khác thấy lại', async () => {
  const { svc } = setup();
  const a = await svc.chat.send(null, { text: 'Chào shop' }, { ip: '1' });
  await svc.chat.send(BUYER, { s: a.s, text: 'Mình vừa đăng nhập' }, { ip: '1' });   // gắn tài khoản
  const stranger = await svc.chat.poll(OTHER, { s: a.s });
  assert.equal(stranger.s, ''); assert.equal(stranger.messages.length, 0); assert.equal(stranger.reset, true);
  const anon = await svc.chat.poll(null, { s: a.s });
  assert.equal(anon.messages.length, 0);
  const otherDevice = await svc.chat.poll(BUYER, {});
  assert.equal(otherDevice.s, a.s); assert.ok(otherDevice.messages.length >= 3);
  assert.equal((await svc.upload(JPG, { purpose: 'chat', s: a.s, user: OTHER })).status, 403);
  const inbox = await svc.chat.adminList();
  assert.equal(inbox.list[0].phone, '0901111111'); assert.equal(inbox.list[0].name, 'Trần Thị Lan');
});

test('chat: ảnh qua hook lưu tệp, đơn hàng chỉ của chính khách, SĐT gõ trong tin được ghi lại', async () => {
  const { svc } = setup();
  const st = await svc.chat.start(BUYER, {}, { ip: '1' });
  const up = await svc.upload(JPG, { purpose: 'chat', s: st.s, user: BUYER, ip: '1' });
  const m = await svc.chat.send(BUYER, { s: st.s, attach: { type: 'image', uploadId: up.id } }, { ip: '1' });
  assert.equal(m.messages[0].attach.type, 'image');
  const o = await svc.chat.send(BUYER, { s: st.s, text: 'Đơn này giao chưa ạ', attach: { type: 'order', code: 'PL001' } }, { ip: '1' });
  assert.equal(o.messages[0].attach.total, 130000);
  const fake = await svc.chat.send(BUYER, { s: st.s, attach: { type: 'order', code: 'PL999' } }, { ip: '1' });
  assert.equal(fake.ok, false);
  const anon = await svc.chat.send(null, { text: 'Gọi mình số 0903 333 333 nhé' }, { ip: '2' });
  const row = (await svc.chat.adminList()).list.find((x) => x.id === anon.s);
  assert.equal(row.phone, '0903333333');
  assert.deepEqual((await svc.chat.myOrders(BUYER)).list.map((x) => x.code), ['PL001']);
});

test('chat: giới hạn 40 tin / 10 phút / cuộc chat (HCK)', async () => {
  const { svc } = setup();
  const a = await svc.chat.send(null, { text: 'tin 0' }, { ip: '5' });
  let last;
  for (let i = 1; i <= 40; i++) last = await svc.chat.send(null, { s: a.s, text: 'tin ' + i }, { ip: '5' });
  assert.equal(last.ok, false); assert.match(last.msg, /nhanh quá/);
});

test('gọi lại: lưu yêu cầu + đồng ý, báo shop, gửi trùng không tạo thêm, giới hạn 8 / số / 10 phút', async () => {
  const { svc, notes, tick } = setup();
  assert.equal((await svc.callbacks.request(null, { phone: '123' }, { ip: '1' })).ok, false);
  const a = await svc.callbacks.request(null, { phone: '0904444444', productId: 'p1', page: '/san-pham/mien-dong' }, { ip: '1' });
  assert.equal(a.ok, true); assert.equal(a.duplicate, false);
  const b = await svc.callbacks.request(null, { phone: '0904444444' }, { ip: '1' });
  assert.equal(b.duplicate, true);
  await new Promise((r) => setImmediate(r));
  assert.equal(notes.filter((n) => n.kind === 'callback').length, 1);
  const list = await svc.callbacks.adminList({});
  assert.equal(list.list.length, 1); assert.equal(list.list[0].productName, 'Miến dong (giả)'); assert.equal(list.list[0].repeat, 1); assert.ok(list.list[0].consentVersion);
  const id = list.list[0].id;
  assert.equal((await svc.callbacks.adminUpdate(id, { status: 'done', note: 'Đã tư vấn, khách đặt 2 gói' }, 'NV An')).item.status, 'done');
  assert.equal((await svc.callbacks.adminUpdate(id, { status: 'xyz' })).ok, false);
  const c = await svc.callbacks.request(null, { phone: '0904444444' }, { ip: '1' });
  assert.equal(c.duplicate, false, 'yêu cầu cũ đã xong → tạo yêu cầu mới');
  for (let i = 0; i < 5; i++) await svc.callbacks.request(null, { phone: '0904444444' }, { ip: '2' + i });
  const over = await svc.callbacks.request(null, { phone: '0904444444' }, { ip: '3' });
  assert.equal(over.ok, false); assert.equal(over.code, 'RATE_LIMITED');
  tick(11 * 60e3);
  assert.equal((await svc.callbacks.request(null, { phone: '0904444444' }, { ip: '3' })).ok, true);
});

test('gọi lại: mỗi máy tối đa 10 yêu cầu / 10 phút', async () => {
  const { svc } = setup();
  for (let i = 0; i < 10; i++) assert.equal((await svc.callbacks.request(null, { phone: '09050000' + String(i).padStart(2, '0') }, { ip: '7.7.7.7' })).ok, true);
  assert.equal((await svc.callbacks.request(null, { phone: '0905000099' }, { ip: '7.7.7.7' })).code, 'RATE_LIMITED');
});

test('route: quyền admin, đăng nhập, cổng chat ngoài cần khoá', async () => {
  const { svc } = setup();
  const routes = buildRoutes(svc, { chatApiKey: 'khoa-bi-mat-dai' });
  const run = async (method, path, ctx = {}) => { const m = matchRoute(routes, method, path.split('?')[0]);
    return runRoute(m.route, { body: {}, query: {}, params: m.params, user: null, actor: 'NV', can: async () => false, ip: '1', apiKey: '', ...ctx }); };
  assert.equal((await run('GET', '/api/cskh/admin/reviews')).status, 403);
  assert.equal((await run('GET', '/api/cskh/admin/reviews', { can: async (p) => p === 'cskh.review' })).status, 200);
  assert.equal((await run('GET', '/api/cskh/admin/chats', { can: async (p) => p === 'cskh.review' })).status, 403);
  assert.equal((await run('GET', '/api/cskh/admin/summary', { can: async (p) => p === 'cskh.callback' })).status, 200);
  assert.equal((await run('POST', '/api/cskh/reviews', { body: { productId: 'p1', stars: 5, text: 'x'.repeat(20) } })).status, 401);
  assert.equal((await run('GET', '/api/cskh/ext/chats')).status, 401);
  assert.equal((await run('GET', '/api/cskh/ext/chats', { apiKey: 'sai' })).status, 401);
  assert.equal((await run('GET', '/api/cskh/ext/chats', { apiKey: 'khoa-bi-mat-dai' })).status, 200);
  const closed = buildRoutes(svc, {});
  const m = matchRoute(closed, 'GET', '/api/cskh/ext/chats');
  assert.equal((await runRoute(m.route, { query: {}, params: {}, apiKey: '' })).status, 401, 'chưa đặt khoá → cổng tắt');
  const cfgOut = await run('GET', '/api/cskh/config');
  assert.equal(JSON.stringify(cfgOut.json).includes('khoa-bi-mat-dai'), false);
});
