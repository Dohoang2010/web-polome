import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBaoDonService } from '../server/service.js';
import { createJsonStore } from '../server/store-json.js';
import { buildRoutes, matchRoute, runRoute } from '../server/routes.js';
import { secretsFromEnv } from '../server/config.js';

// Token / chat id GIẢ chỉ dùng trong kiểm thử. fetch giả: không gọi mạng thật.
const ENV = { POLOME_BD_ZALO_BOT_TOKEN: '111111:FAKEzaloTOKENxx', POLOME_BD_ZALO_BOT_CHAT_ID: 'zchat-123456', POLOME_BD_TELEGRAM_BOT_TOKEN: '222222:FAKEtgTOKENyyyy', POLOME_BD_TELEGRAM_CHAT_ID: '-100777' };
function fakeFetch(plan = {}) {
  const calls = [];
  const fn = async (url, init) => {
    const ch = url.includes('zapps') ? 'zalo' : 'telegram';
    calls.push({ ch, url, body: init && init.body ? JSON.parse(init.body) : null });
    const q = plan[ch] || []; const step = q.length ? q.shift() : 200;
    if (step === 'net') throw Object.assign(new Error('fetch failed'), { name: 'TypeError' });
    const body = typeof step === 'object' ? step.body : step === 200 ? { ok: true, result: {} } : { ok: false, error_code: step, description: 'giả' };
    const status = typeof step === 'object' ? step.status : step;
    return { status, ok: status < 300, json: async () => body, headers: { get: () => null } };
  };
  fn.calls = calls; return fn;
}
const ORDER = { code: 'PL0001', customer: { name: 'Khách Giả', phone: '0912345678', address: 'Địa chỉ giả' }, items: [{ name: 'Món giả', qty: 2, price: 10000 }], total: 20000, payment: 'cod' };

function setup({ plan, env = ENV, hooks = {}, config = {}, t0 = Date.UTC(2026, 11, 1, 3, 0) } = {}) {
  let t = t0; const logs = [];
  const f = fakeFetch(plan); const store = createJsonStore(null);
  const s = createBaoDonService({ store, secrets: secretsFromEnv(env), hooks, fetch: f, now: () => t, log: (x) => logs.push(x), autoKick: false, rnd: () => 0.5, sleep: async () => {},
    config: { siteUrl: 'https://shop.example', ...config } });
  return { s, store, f, logs, adv: (ms) => { t += ms; }, at: (x) => { t = x; } };
}

test('đơn mới → 1 tin cho mỗi kênh đang bật, đúng chat id, nội dung có mã đơn', async () => {
  const { s, f } = setup();
  const r = await s.notifyNewOrder(ORDER);
  assert.deepEqual(r.queued.sort(), ['telegram', 'zalo']);
  const k = await s.tick();
  assert.equal(k.sent, 2);
  const z = f.calls.find((c) => c.ch === 'zalo');
  assert.match(z.url, /^https:\/\/bot-api\.zapps\.me\/bot111111:FAKEzaloTOKENxx\/sendMessage$/);
  assert.equal(z.body.chat_id, 'zchat-123456');
  assert.match(z.body.text, /🛒 Đặt hàng PL0001/);
  assert.equal(f.calls.find((c) => c.ch === 'telegram').body.chat_id, '-100777');
});

test('chống trùng: cùng mã đơn gửi lại (mạng chập chờn) không báo lần 2', async () => {
  const { s, f } = setup();
  await s.notifyNewOrder(ORDER); await s.tick();
  const r2 = await s.notifyNewOrder({ ...ORDER });
  assert.equal(r2.duplicate, true); assert.equal(r2.queued.length, 0);
  await s.tick();
  assert.equal(f.calls.length, 2);
});

test('lỗi tạm (500, mạng) → thử lại theo giãn cách, rồi gửi được', async () => {
  const { s, f, adv, store } = setup({ plan: { zalo: [500, 'net', 200] }, env: { POLOME_BD_ZALO_BOT_TOKEN: 'z:tok123', POLOME_BD_ZALO_BOT_CHAT_ID: 'c1' } });
  await s.notifyNewOrder(ORDER);
  await s.tick(); assert.equal(f.calls.length, 1);
  await s.tick(); assert.equal(f.calls.length, 1, 'chưa tới giờ thử lại thì không gửi');
  adv(30000); await s.tick(); assert.equal(f.calls.length, 2);
  adv(120000); await s.tick(); assert.equal(f.calls.length, 3);
  const c = await store.countJobs(); assert.equal(c.sent, 1); assert.equal(c.dead || 0, 0);
});

test('hết lượt thử → vào "tin lỗi"; thử lại tay thì gửi được', async () => {
  const { s, f, adv, store, logs } = setup({ plan: { zalo: Array(7).fill(503) }, env: { POLOME_BD_ZALO_BOT_TOKEN: 'z:tok123', POLOME_BD_ZALO_BOT_CHAT_ID: 'c1' } });
  await s.notifyNewOrder(ORDER);
  for (let i = 0; i < 7; i++) { await s.tick(); adv(4 * 3600000); }
  assert.equal(f.calls.length, 7);
  const dead = await store.listJobs({ status: 'dead' });
  assert.equal(dead.length, 1); assert.match(dead[0].lastError, /HTTP 503/);
  assert.ok(logs.some((l) => /KHÔNG gửi được/.test(l)));
  await s.retryJob(dead[0].id); await s.tick();
  assert.equal((await store.countJobs()).sent, 1);
});

test('sai token / chat id (401, 400) → vào tin lỗi ngay, không thử lại vô ích', async () => {
  const { s, f, store } = setup({ plan: { zalo: [401], telegram: [400] } });
  await s.notifyNewOrder(ORDER); await s.tick();
  assert.equal((await store.countJobs()).dead, 2);
  assert.equal(f.calls.length, 2);
});

test('429: tôn trọng retry_after, cả kênh tạm dừng', async () => {
  const { s, f, adv } = setup({ plan: { telegram: [{ status: 429, body: { ok: false, error_code: 429, parameters: { retry_after: 120 } } }] }, env: { POLOME_BD_TELEGRAM_BOT_TOKEN: 't:tok', POLOME_BD_TELEGRAM_CHAT_ID: '5' } });
  await s.notifyNewOrder(ORDER); await s.notifyNewOrder({ ...ORDER, code: 'PL0002' });
  await s.tick();
  assert.equal(f.calls.length, 1, 'đơn thứ 2 không gửi khi kênh đang bị bắt chờ');
  adv(60000); await s.tick(); assert.equal(f.calls.length, 1);
  adv(61000); await s.tick(); assert.equal(f.calls.length, 3);
});

test('không bao giờ làm hỏng việc đặt hàng: kho lỗi → trả ok:false, không ném', async () => {
  const bad = new Proxy({}, { get: () => async () => { throw new Error('DB sập'); } });
  const s = createBaoDonService({ store: bad, secrets: secretsFromEnv(ENV), log: () => {}, autoKick: false });
  const r = await s.notifyNewOrder(ORDER);
  assert.equal(r.ok, false);
  assert.equal((await s.notifyStatusChange({ code: 'X', to: 'cancelled' })).ok, false);
});

test('chưa cài kênh nào → in ra log (SĐT che), không xếp hàng', async () => {
  const { s, logs, store } = setup({ env: {} });
  const r = await s.notifyNewOrder(ORDER);
  assert.equal(r.console, true);
  assert.ok(logs.some((l) => /PL0001/.test(l) && /09\*\*\*\*78/.test(l)));
  assert.ok(!logs.some((l) => /0912345678/.test(l)));
  assert.equal((await store.countJobs()).pending, 0);
});

test('đổi trạng thái: chỉ báo trạng thái chủ shop chọn, mỗi trạng thái 1 lần', async () => {
  const { s, f } = setup({ env: { POLOME_BD_ZALO_BOT_TOKEN: 'z:tok', POLOME_BD_ZALO_BOT_CHAT_ID: 'c1' } });
  assert.equal((await s.notifyStatusChange({ code: 'PL1', from: 'pending', to: 'confirmed' })).skipped, 'status');
  const r = await s.notifyStatusChange({ code: 'PL1', from: 'confirmed', to: 'cancelled', reason: 'Khách huỷ' });
  assert.deepEqual(r.queued, ['zalo']);
  assert.equal((await s.notifyStatusChange({ code: 'PL1', from: 'confirmed', to: 'cancelled' })).duplicate, true);
  await s.tick();
  assert.match(f.calls[0].body.text, /🔄 Đơn PL1: Đã xác nhận → Đã huỷ/);
  await s.saveSettings({ statusNotify: ['delivered'] });
  assert.deepEqual((await s.notifyStatusChange({ code: 'PL2', to: 'delivered' })).queued, ['zalo']);
  assert.equal((await s.notifyStatusChange({ code: 'PL3', to: 'cancelled' })).skipped, 'status');
});

test('che SĐT theo từng kênh; tắt 1 loại yêu cầu', async () => {
  const { s, f } = setup({ config: { phoneMode: { telegram: 'masked' }, notifyTypes: { callback: false } } });
  await s.notifyNewOrder(ORDER); await s.tick();
  assert.match(f.calls.find((c) => c.ch === 'zalo').body.text, /0912345678/);
  assert.match(f.calls.find((c) => c.ch === 'telegram').body.text, /09\*\*\*\*78/);
  assert.equal((await s.notifyNewOrder({ type: 'callback', customer: { phone: '0900000009' } })).skipped, 'type');
});

test('tổng kết ngày: gửi 1 lần sau giờ đã hẹn (giờ VN), đúng số đơn trong ngày', async () => {
  const t0 = Date.UTC(2026, 11, 1, 3, 0);   // 10:00 giờ VN
  const { s, f, at } = setup({ t0, env: { POLOME_BD_TELEGRAM_BOT_TOKEN: 't:tok', POLOME_BD_TELEGRAM_CHAT_ID: '5' }, config: { daily: { hour: 21 } } });
  await s.notifyNewOrder({ ...ORDER, createdAt: new Date(t0).toISOString() });
  await s.notifyNewOrder({ ...ORDER, code: 'PL0002', type: 'quick', total: 50000, createdAt: new Date(t0).toISOString() });
  await s.notifyStatusChange({ code: 'PL0002', to: 'cancelled' });
  await s.tick(); const before = f.calls.length;
  assert.equal((await s.runScheduled()).daily, false, '10:00 chưa tới giờ');
  at(Date.UTC(2026, 11, 1, 14, 5));   // 21:05 giờ VN
  assert.equal((await s.runScheduled()).daily, true);
  assert.equal((await s.runScheduled()).daily, false, 'không gửi 2 lần trong ngày');
  await s.tick();
  const msg = f.calls.slice(before).find((c) => /Tổng kết ngày/.test(c.body.text)).body.text;
  assert.match(msg, /Tổng kết ngày 01\/12\/2026/);
  assert.match(msg, /Đơn đặt hàng: 1 · Mua nhanh: 1/);
  assert.match(msg, /20\.000đ/);
  assert.match(msg, /Đơn huỷ \/ hoàn: 1/);
});

test('tổng kết ngày dùng hook listOrdersBetween của Polome nếu có', async () => {
  let asked = null;
  const { s, f, at } = setup({ env: { POLOME_BD_ZALO_BOT_TOKEN: 'z:tok', POLOME_BD_ZALO_BOT_CHAT_ID: 'c' },
    hooks: { listOrdersBetween: async (q) => { asked = q; return [{ code: 'H1', total: 777000, items: [{ name: 'Món host', qty: 3 }] }]; } } });
  at(Date.UTC(2026, 11, 1, 15, 0)); await s.runScheduled(); await s.tick();
  assert.ok(asked.from instanceof Date);
  assert.equal(asked.from.getTime(), Date.UTC(2026, 10, 30, 17, 0));
  assert.match(f.calls[0].body.text, /777\.000đ/);
});

test('email qua hook sendEmail (SMTP gói 06 / Polome); lỗi email thì thử lại', async () => {
  const mails = []; let fail = 1;
  const { s, adv } = setup({ env: {}, config: { notifyEmail: 'chu-shop@example.com' },
    hooks: { sendEmail: async (m) => { if (fail-- > 0) throw new Error('SMTP bận'); mails.push(m); } } });
  await s.notifyNewOrder(ORDER); await s.tick(); assert.equal(mails.length, 0);
  adv(31000); await s.tick();
  assert.equal(mails.length, 1);
  assert.equal(mails[0].to, 'chu-shop@example.com');
  assert.equal(mails[0].subject, '[Polome] 🛒 Đặt hàng PL0001 – 20.000đ');
});

test('trang quản trị: không lộ token, chỉ 4 số cuối chat id; route cần quyền', async () => {
  const { s } = setup();
  const st = await s.adminState();
  const raw = JSON.stringify(st);
  assert.doesNotMatch(raw, /FAKEzaloTOKEN|FAKEtgTOKEN|zchat-123456/);
  assert.equal(st.channels.find((c) => c.key === 'zalo').chatIdHint, '…3456');
  const routes = buildRoutes(s);
  const m = matchRoute(routes, 'GET', '/api/bao-don/admin/state');
  assert.equal((await runRoute(m.route, { params: m.params, body: {}, can: async () => false })).status, 403);
  assert.equal((await runRoute(m.route, { params: m.params, body: {}, can: async () => true })).status, 200);
});

test('gửi thử và lấy chat id (408 của Zalo = chưa có tin mới, không phải lỗi)', async () => {
  const { s, f } = setup({ plan: { zalo: [200, 408, { status: 200, body: { ok: true, result: [{ message: { chat: { id: 'u-42', display_name: 'Chủ shop' } } }] } }] } });
  assert.equal((await s.testSend('zalo')).ok, true);
  assert.match(f.calls[0].body.text, /Thử báo đơn/);
  const r1 = await s.getChatId('zalo'); assert.equal(r1.ok, true); assert.equal(r1.list.length, 0); assert.match(r1.msg, /nhắn cho bot/);
  const r2 = await s.getChatId('zalo'); assert.deepEqual(r2.list, [{ id: 'u-42', name: 'Chủ shop' }]);
  assert.match(f.calls[1].url, /\/getUpdates$/);
  for (let i = 0; i < 10; i++) await s.testSend('telegram');
  assert.match((await s.testSend('telegram')).msg, /Bấm nhiều quá/);
});
