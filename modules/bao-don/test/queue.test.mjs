import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyResponse, nextDelayMs, jobKey, scrub } from '../server/queue.js';
import { normalizeConfig, secretsFromEnv, configFromEnv } from '../server/config.js';

const Q = normalizeConfig().queue;

test('phân loại phản hồi bot: 2xx ok; 429/5xx/408 thử lại; 400/401/403 bỏ', () => {
  assert.equal(classifyResponse({ status: 200, body: { ok: true } }).ok, true);
  assert.equal(classifyResponse({ status: 200, body: { ok: false, error_code: 400, description: 'chat not found' } }).ok, false);
  for (const s of [408, 429, 500, 502, 503]) assert.equal(classifyResponse({ status: s }).retryable, true, 'HTTP ' + s);
  for (const s of [400, 401, 403, 404]) assert.equal(classifyResponse({ status: s }).retryable, false, 'HTTP ' + s);
  assert.match(classifyResponse({ status: 401 }).error, /sai token/);
});

test('429: đọc retry_after của Telegram hoặc header Retry-After', () => {
  assert.equal(classifyResponse({ status: 429, body: { ok: false, error_code: 429, parameters: { retry_after: 17 } } }).retryAfterMs, 17000);
  assert.equal(classifyResponse({ status: 429, body: null, retryAfterHeader: '5' }).retryAfterMs, 5000);
});

test('giãn cách thử lại: 30s, 2 phút, 10 phút… rồi hết lượt', () => {
  const r = () => 0.5;   // không lệch
  assert.equal(nextDelayMs(1, Q, 0, r), 30000);
  assert.equal(nextDelayMs(2, Q, 0, r), 120000);
  assert.equal(nextDelayMs(6, Q, 0, r), 3 * 3600000);
  assert.equal(nextDelayMs(7, Q, 0, r), null);
  assert.equal(nextDelayMs(1, Q, 90000, r), 90000, 'bot bắt chờ lâu hơn thì chờ theo bot');
  const d = nextDelayMs(1, Q, 0, () => 1); assert.ok(d <= 33000 && d >= 30000);
});

test('khoá chống trùng theo việc + mã + kênh', () => {
  assert.equal(jobKey('order', 'PL1', 'zalo'), 'order:PL1:zalo');
  assert.notEqual(jobKey('order', 'PL1', 'zalo'), jobKey('order', 'PL1', 'telegram'));
});

test('không để lộ token trong chuỗi lỗi', () => {
  const tok = '123456789:ABCdefGhIJKlmnoPQRstuVWXyz';
  assert.doesNotMatch(scrub(`lỗi gọi https://api.telegram.org/bot${tok}/sendMessage`, [tok]), /ABCdef/);
  assert.doesNotMatch(scrub(`https://x/bot${tok}/y`, []), /ABCdef/);
});

test('biến môi trường: POLOME_BD_* riêng, không có thì dùng chung bot gói 08 (POLOME_CSKH_*)', () => {
  const cs = { POLOME_CSKH_ZALO_BOT_TOKEN: 'cs-zalo-token', POLOME_CSKH_ZALO_BOT_CHAT_ID: 'cs-chat', POLOME_CSKH_NOTIFY_EMAIL: 'a@b.vn' };
  let s = secretsFromEnv(cs);
  assert.equal(s.zaloBotToken, 'cs-zalo-token'); assert.equal(s.zaloChatId, 'cs-chat'); assert.match(s.zaloSource, /CSKH/);
  // cùng bot gói 08, nhưng báo đơn vào cuộc trò chuyện khác
  s = secretsFromEnv({ ...cs, POLOME_BD_ZALO_BOT_CHAT_ID: 'bd-chat' });
  assert.equal(s.zaloBotToken, 'cs-zalo-token'); assert.equal(s.zaloChatId, 'bd-chat');
  // bot riêng: KHÔNG lấy chat id của bot khác
  s = secretsFromEnv({ ...cs, POLOME_BD_ZALO_BOT_TOKEN: 'bd-token' });
  assert.equal(s.zaloBotToken, 'bd-token'); assert.equal(s.zaloChatId, '');
  assert.equal(secretsFromEnv({}).telegramBotToken, '');
  assert.equal(configFromEnv(cs).notifyEmail, 'a@b.vn');
  assert.equal(configFromEnv({ ...cs, POLOME_BD_NOTIFY_EMAIL: 'don@b.vn' }).notifyEmail, 'don@b.vn');
  assert.equal(normalizeConfig(configFromEnv({ POLOME_BD_DAILY_HOUR: '7' })).daily.hour, 7);
  assert.equal(normalizeConfig({ daily: { hour: 99 } }).daily.hour, 21);
});
