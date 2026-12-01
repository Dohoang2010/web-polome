// Luật thuần: đánh giá, chat, gọi lại, nhận diện tệp, giới hạn, báo shop.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig } from '../server/config.js';
import { validateReview, publicName, decideStatus, sortPublic, summarize, productJsonLd, jsonForScript } from '../server/reviews.js';
import { isFreshStart, autoGreeting, conversationPatch, conversationIdOk, newConversationId, describeAttach, cleanPage } from '../server/chat.js';
import { validateCallback, isOpen } from '../server/callback.js';
import { sniffFile, checkUpload } from '../server/upload.js';
import { createMemoryLimiter } from '../server/ratelimit.js';
import { createNotifier } from '../server/notify.js';
import { inWorkingHours, phoneInText, normPhone } from '../server/util.js';
import { reviewBlockHtml } from '../server/render.js';

const cfg = normalizeConfig();
const VN = (h, m = 0) => Date.UTC(2026, 11, 1, h - 7, m);   // giờ Việt Nam → ms

test('đánh giá: 1–5 sao, ít nhất 10 ký tự, mã sản phẩm hợp lệ (HCK apiDgGui)', () => {
  assert.equal(validateReview({ productId: 'sp-1', stars: 0, text: 'x'.repeat(20) }, cfg).ok, false);
  assert.equal(validateReview({ productId: 'sp-1', stars: 6, text: 'x'.repeat(20) }, cfg).ok, false);
  assert.equal(validateReview({ productId: 'sp-1', stars: 5, text: 'ngắn quá' }, cfg).ok, false);
  assert.equal(validateReview({ productId: '../x', stars: 5, text: 'x'.repeat(20) }, cfg).ok, false);
  const ok = validateReview({ productId: 'sp-1', stars: '4', text: '  Ngon, giao nhanh, đóng gói kỹ  ' }, cfg);
  assert.equal(ok.ok, true); assert.equal(ok.value.stars, 4); assert.equal(ok.value.text, 'Ngon, giao nhanh, đóng gói kỹ');
  assert.equal(validateReview({ productId: 'sp-1', stars: 5, text: 'x'.repeat(5000) }, cfg).value.text.length, 1500);
});

test('tên công khai: lấy tên gọi, không lộ SĐT (HCK dgTenAn_)', () => {
  assert.equal(publicName('Nguyễn Thu Hà', '0901234567'), 'Hà');
  assert.equal(publicName('Nguyễn Thu Hà', '0901234567', 'Mẹ'), 'Mẹ Hà');
  assert.equal(publicName('', '0901234567'), 'Khách 090••••567');
});

test('khách đã mua → hiện ngay; chưa mua → chờ duyệt; tắt tự duyệt → luôn chờ', () => {
  assert.equal(decideStatus({ verified: true, autoApproveVerified: true }), 'approved');
  assert.equal(decideStatus({ verified: false, autoApproveVerified: true }), 'pending');
  assert.equal(decideStatus({ verified: true, autoApproveVerified: false }), 'pending');
});

test('điểm trung bình chỉ tính bài đang hiện; thứ tự: đã mua, có ảnh, mới trước', () => {
  const l = [
    { id: 'a', status: 'approved', stars: 5, verified: false, photos: [], createdAt: 3 },
    { id: 'b', status: 'approved', stars: 4, verified: true, photos: [], createdAt: 1 },
    { id: 'c', status: 'approved', stars: 4, verified: false, photos: [{ url: '/x.jpg' }], createdAt: 2 },
    { id: 'd', status: 'pending', stars: 1, verified: false, photos: [], createdAt: 9 },
    { id: 'e', status: 'hidden', stars: 1, verified: true, photos: [], createdAt: 9 },
  ];
  const s = summarize(l);
  assert.deepEqual(s, { count: 3, avg: 4.3, hist: [0, 0, 0, 2, 1] });
  assert.deepEqual(sortPublic(l.filter((x) => x.status === 'approved')).map((x) => x.id), ['b', 'c', 'a']);
});

test('JSON-LD AggregateRating chỉ có khi có đánh giá thật đang hiện', () => {
  assert.equal(productJsonLd({ id: 1, name: 'Miến' }, []), null);
  assert.equal(productJsonLd({ id: 1, name: 'Miến' }, [{ status: 'pending', stars: 5, createdAt: 1 }]), null);
  const ld = productJsonLd({ id: 1, name: 'Miến' }, [{ status: 'approved', stars: 5, text: 'ngon', displayName: 'Hà', createdAt: Date.UTC(2026, 10, 1) }]);
  assert.equal(ld['@type'], 'Product'); assert.equal(ld.aggregateRating.ratingValue, 5); assert.equal(ld.aggregateRating.reviewCount, 1);
  assert.equal(ld.review[0].datePublished, '2026-11-01');
  assert.ok(!jsonForScript({ t: '</script><b>' }).includes('</script>'));
  const html = reviewBlockHtml({ summary: summarize([]), list: [], jsonLd: null }, { id: 1, name: 'Miến' });
  assert.ok(!html.includes('application/ld+json'));
  assert.ok(html.includes('Chưa có đánh giá'));
});

test('chat: mã cuộc chat do máy chủ tạo, khó đoán', () => {
  const id = newConversationId();
  assert.ok(conversationIdOk(id)); assert.notEqual(id, newConversationId());
  assert.equal(conversationIdOk('c123'), false); assert.equal(conversationIdOk("c' or 1=1"), false);
});

test('chat: tự trả lời khi bắt đầu hoặc quay lại sau 30 phút; theo giờ làm việc 8–22 (HCK)', () => {
  const now = VN(10);
  assert.equal(isFreshStart({ msgCount: 0 }, now, 30), true);
  assert.equal(isFreshStart({ msgCount: 3, lastAt: now - 10 * 60e3 }, now, 30), false);
  assert.equal(isFreshStart({ msgCount: 3, lastAt: now - 31 * 60e3 }, now, 30), true);
  assert.equal(inWorkingHours(VN(7, 59)), false); assert.equal(inWorkingHours(VN(8)), true); assert.equal(inWorkingHours(VN(21, 59)), true); assert.equal(inWorkingHours(VN(22)), false);
  assert.equal(autoGreeting({ fresh: true, topicReply: false, inHours: true, cfg, hoursLabel: '8:00 – 22:00' }), cfg.chat.autoReplyOpen);
  assert.match(autoGreeting({ fresh: true, topicReply: false, inHours: false, cfg, hoursLabel: '8:00 – 22:00' }), /ngoài giờ làm việc \(8:00 – 22:00\)/);
  assert.equal(autoGreeting({ fresh: true, topicReply: true, inHours: true, cfg, hoursLabel: '' }), '');
  assert.equal(autoGreeting({ fresh: false, topicReply: false, inHours: true, cfg, hoursLabel: '' }), '');
});

test('chat: đếm chưa đọc hai phía, mô tả đính kèm, trang chỉ nhận đường dẫn trong web', () => {
  let conv = { msgCount: 0, unreadShop: 0, unreadCustomer: 0 };
  conv = { ...conv, ...conversationPatch(conv, { from: 'customer', text: 'chào shop', at: 1 }) };
  conv = { ...conv, ...conversationPatch(conv, { from: 'system', text: 'tự động', at: 2 }) };
  conv = { ...conv, ...conversationPatch(conv, { from: 'shop', text: 'dạ', at: 3 }) };
  assert.equal(conv.unreadShop, 1); assert.equal(conv.unreadCustomer, 2); assert.equal(conv.lastText, 'dạ'); assert.equal(conv.msgCount, 3);
  assert.equal(describeAttach({ type: 'product', id: '1', name: 'Miến', invite: true }), '[Mời đặt: Miến]');
  assert.equal(cleanPage('/san-pham/mien?x=1'), '/san-pham/mien?x=1'); assert.equal(cleanPage('https://evil.example'), ''); assert.equal(cleanPage('//evil.example'), ''); assert.equal(cleanPage('/\\evil.example'), ''); assert.equal(cleanPage('/"><script>'), '');
  assert.equal(phoneInText('số mình 0901 234 567 nhé'), '0901234567'); assert.equal(phoneInText('mã đơn 12345'), '');
});

test('gọi lại: chỉ cần SĐT hợp lệ; +84 đổi về 0', () => {
  assert.equal(validateCallback({ phone: '12345' }).ok, false);
  assert.equal(validateCallback({ phone: '+84 901 234 567' }).value.phone, '0901234567');
  assert.equal(normPhone('84901234567'), '0901234567');
  assert.equal(validateCallback({ phone: '0901234567', productId: '<x>' }).value.productId, '');
  assert.equal(isOpen({ status: 'new' }), true); assert.equal(isOpen({ status: 'done' }), false);
});

test('tệp: nhận diện theo nội dung, đánh giá chỉ nhận ảnh, giới hạn dung lượng', () => {
  const jpg = Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(8)]);
  const heic = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic'), Buffer.alloc(8)]);
  const html = Buffer.from('<html><script>alert(1)</script></html>');
  assert.equal(sniffFile(jpg).ext, 'jpg'); assert.equal(sniffFile(mp4).kind, 'video'); assert.equal(sniffFile(heic), null); assert.equal(sniffFile(html), null);
  assert.equal(checkUpload(jpg, 'review', cfg).ok, true);
  assert.equal(checkUpload(mp4, 'review', cfg).ok, false);
  assert.equal(checkUpload(mp4, 'chat', cfg).ok, true);
  const small = normalizeConfig({ upload: { maxImageBytes: 10 } });
  assert.equal(checkUpload(jpg, 'chat', small).status, 413);
});

test('giới hạn số lần: cửa sổ trượt', () => {
  let t = 0; const lim = createMemoryLimiter({ now: () => t });
  assert.equal(lim.hit('k', 2, 1000), true); assert.equal(lim.hit('k', 2, 1000), true); assert.equal(lim.hit('k', 2, 1000), false);
  t = 1001; assert.equal(lim.hit('k', 2, 1000), true);
});

test('báo shop: Zalo + Telegram + email khi có khoá; không lộ token trong log; không có kênh → in console', async () => {
  const calls = []; const logs = [];
  const fetch = async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); return { ok: url.includes('zapps'), status: url.includes('zapps') ? 200 : 401 }; };
  const emails = [];
  const n = createNotifier({ cfg: normalizeConfig({ notifyEmail: 'shop@example.com' }), fetch, log: (s) => logs.push(s),
    secrets: { zaloBotToken: 'ZTOKEN', zaloChatId: '111', telegramBotToken: 'TTOKEN', telegramChatId: '222' }, hooks: { sendEmail: async (m) => emails.push(m) } });
  const sent = await n.shop({ kind: 'callback', title: 'Yêu cầu gọi lại', text: '0901234567' });
  assert.deepEqual(sent.sort(), ['email', 'zalo']);
  assert.equal(calls.find((c) => c.url.includes('zapps')).url, 'https://bot-api.zapps.me/botZTOKEN/sendMessage');
  assert.equal(calls.find((c) => c.url.includes('telegram')).body.chat_id, '222');
  assert.equal(emails[0].to, 'shop@example.com');
  assert.ok(logs.length && logs.every((l) => !l.includes('TTOKEN') && !l.includes('ZTOKEN')));
  const logs2 = []; const none = createNotifier({ cfg, log: (s) => logs2.push(s) });
  assert.deepEqual(await none.shop({ kind: 'chat', title: 'Khách chat', text: 'xin chào' }), []);
  assert.match(logs2[0], /chưa cài kênh nào/);
  assert.equal(await none.chatWebhook({}), false);
});
