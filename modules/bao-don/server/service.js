// NGHIỆP VỤ "BÁO ĐƠN MỚI": nhận đơn → soạn tin → xếp hàng theo từng kênh → máy chạy nền gửi, thử lại, chuyển "tin lỗi".
// Không bao giờ ném lỗi ra ngoài cho việc đặt hàng: lỗi chỉ ghi log (không có token, SĐT che bớt).
import { normalizeConfig, EDITABLE_KEYS, CHANNELS, CHANNEL_LABEL, STATUS_LABEL, ORDER_TYPE_LABEL, normStatus } from './config.js';
import { formatOrderMessage, formatStatusMessage, formatDailyMessage, summarizeDay, fitText, orderDigest, orderType, vnParts, vnDayStart, maskPhone, normPhone } from './format.js';
import { nextDelayMs, jobKey, scrub } from './queue.js';
import { createChannels } from './channels.js';

const DAY = 86400000;
const fnv = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o && o[k] !== undefined).map((k) => [k, o[k]]));
const realSleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * @param {object} o
 * @param {object} o.store kho (createJsonStore khi thử, kho PostgreSQL khi chạy thật)
 * @param {object} [o.config] cấu hình không bí mật (configFromEnv + chỗ dev muốn đặt)
 * @param {object} [o.secrets] secretsFromEnv(process.env)
 * @param {object} [o.hooks] { sendEmail?, notifyShop?, listOrdersBetween? }
 * @param {typeof fetch} [o.fetch] @param {() => number} [o.now] @param {(s:string)=>void} [o.log]
 * @param {boolean} [o.autoKick=true] gửi ngay sau khi xếp hàng (tắt trong kiểm thử để tự gọi tick)
 */
export function createBaoDonService({ store, config = {}, secrets = {}, hooks = {}, fetch, now = Date.now, log = (s) => console.log(s), rnd = Math.random, sleep = realSleep, autoKick = true }) {
  let cfg = normalizeConfig(config); let loaded = false;
  const hide = [secrets.zaloBotToken, secrets.telegramBotToken, secrets.zaloChatId, secrets.telegramChatId];
  const say = (s) => { try { log(scrub(s, hide)); } catch { /* không để log làm hỏng đơn */ } };
  const loadCfg = async () => {
    if (!loaded) { const saved = await store.getConfig(); cfg = normalizeConfig({ ...config, ...pick(saved || {}, EDITABLE_KEYS) }); loaded = true; }
    return cfg;
  };
  const ch = createChannels({ secrets, getCfg: () => cfg, hooks, fetch });
  const lastSendAt = {};   // giãn cách theo kênh (bộ nhớ)
  let running = false; let kickTimer = null;

  const kick = () => { if (!autoKick || kickTimer) return; kickTimer = setTimeout(() => { kickTimer = null; tick().catch((e) => say('[bao-don] tick lỗi: ' + (e && e.message))); }, 0); if (kickTimer.unref) kickTimer.unref(); };

  /** Xếp 1 việc vào hàng đợi cho mọi kênh đang bật; mỗi kênh soạn tin riêng (che SĐT, cắt độ dài). */
  async function enqueue(kind, ref, build, { dedupe = true, link = '' } = {}) {
    const active = ch.active(); const t = now(); const queued = []; let duplicate = false;
    if (!active.length) {
      const key = jobKey(kind, ref, 'console');
      if (dedupe && (await store.hasKey(key))) return { queued, duplicate: true };
      if (dedupe) await store.addKey(key, t);
      const m = build('masked');
      say(`[bao-don][chưa cài kênh nào – chỉ in ra đây] ${m.text.replace(/\n/g, ' | ')}`);
      return { queued, duplicate: false, console: true };
    }
    await store.withLock(async () => {
      for (const c of active) {
        const key = jobKey(kind, ref, c);
        if (dedupe && (await store.hasKey(key))) { duplicate = true; continue; }
        if (dedupe) await store.addKey(key, t);
        const m = build(cfg.phoneMode[c]);
        await store.addJob({ kind, ref: String(ref), channel: c, key, title: m.title, subject: m.subject, text: fitText(m.text, cfg.maxChars[c]), link,
          status: 'pending', attempts: 0, nextAt: t, createdAt: t, lastError: '' });
        queued.push(c);
      }
    });
    if (queued.length) kick();
    return { queued, duplicate: duplicate && !queued.length };
  }

  /** Mã đơn để chống trùng. Đơn không có mã (vd yêu cầu gọi lại) → băm loại + SĐT + món + khung 10 phút. */
  const refOf = (o) => (o.code ? String(o.code).trim().slice(0, 60) : 'x' + fnv([orderType(o), normPhone(o.customer && o.customer.phone), JSON.stringify(o.items || []), Math.floor(now() / 600000)].join('|')));

  /**
   * HOOK CHÍNH – Polome gọi ngay sau khi lưu đơn (cả mua nhanh và yêu cầu gọi lại). Không bao giờ ném lỗi.
   * Cùng mã đơn gọi lại lần nữa (web gửi lại khi mạng chập chờn, như HCK donDaNhan_) → không báo lần 2.
   */
  async function notifyNewOrder(order) {
    try {
      if (!order || typeof order !== 'object') return { ok: false, msg: 'Thiếu đơn' };
      await loadCfg();
      const type = orderType(order); const ref = refOf(order);
      if (!cfg.notifyTypes[type]) return { ok: true, skipped: 'type', queued: [] };
      try { if (order.code) await store.addDigest(orderDigest(order, now())); } catch (e) { say('[bao-don] lưu tóm tắt lỗi: ' + (e && e.message)); }
      const r = await enqueue('order', ref, (mode) => formatOrderMessage(order, cfg, { phone: mode }));
      return { ok: true, ref, ...r };
    } catch (e) { say('[bao-don] notifyNewOrder lỗi: ' + (e && e.message)); return { ok: false, msg: 'lỗi nội bộ (đã ghi log)' }; }
  }

  /**
   * HOOK 2 – Polome gọi mỗi khi đổi trạng thái đơn: { code, from, to, by?, reason?, total?, adminUrl? }.
   * Chỉ báo khi `to` nằm trong danh sách chủ shop chọn. Mỗi đơn báo 1 lần cho mỗi trạng thái.
   */
  async function notifyStatusChange(ev) {
    try {
      if (!ev || !ev.code || !ev.to) return { ok: false, msg: 'Thiếu mã đơn hoặc trạng thái mới' };
      await loadCfg();
      const to = normStatus(ev.to); const from = normStatus(ev.from);
      try { await store.setDigestStatus(String(ev.code), to); } catch { /* bỏ qua */ }
      if (from && from === to) return { ok: true, skipped: 'same', queued: [] };
      if (!cfg.statusNotify.includes(to)) return { ok: true, skipped: 'status', queued: [] };
      const r = await enqueue('status', `${String(ev.code).slice(0, 60)}:${to}`, () => formatStatusMessage(ev, cfg));
      return { ok: true, ...r };
    } catch (e) { say('[bao-don] notifyStatusChange lỗi: ' + (e && e.message)); return { ok: false, msg: 'lỗi nội bộ (đã ghi log)' }; }
  }

  /** Đơn trong khoảng [from, to): hook của Polome nếu có (chính xác hơn), không thì tóm tắt gói tự giữ. */
  async function ordersBetween(from, to) {
    if (typeof hooks.listOrdersBetween === 'function') {
      try { const list = await hooks.listOrdersBetween({ from: new Date(from), to: new Date(to) }); if (Array.isArray(list)) return list; }
      catch (e) { say('[bao-don] listOrdersBetween lỗi, dùng dữ liệu riêng: ' + (e && e.message)); }
    }
    return store.digestsBetween(from, to);
  }

  async function buildDaily(t) {
    const day = vnParts(t).date; const rows = await ordersBetween(vnDayStart(t), t + 1);
    const s = summarizeDay(rows); return { day, rows, s, msg: formatDailyMessage(day, s, cfg) };
  }

  /** Chạy nền mỗi phút: tổng kết ngày đúng giờ (giờ Việt Nam) + dọn dữ liệu cũ. */
  async function runScheduled() {
    try {
      await loadCfg(); const t = now(); const p = vnParts(t); const out = { daily: false };
      if (cfg.daily.enabled && p.h >= cfg.daily.hour && (await store.getMeta('lastDaily')) !== p.date) {
        await store.setMeta('lastDaily', p.date);   // đánh dấu trước: lỗi giữa chừng cũng không gửi 2 lần
        const d = await buildDaily(t);
        if (!(cfg.daily.skipIfEmpty && !d.rows.length)) { await enqueue('daily', d.day, () => d.msg); out.daily = true; }
      }
      const lastPrune = Number(await store.getMeta('lastPrune')) || 0;
      if (t - lastPrune > 3600000) {
        await store.setMeta('lastPrune', t);
        await store.pruneKeys(t - cfg.queue.keepKeysDays * DAY);
        await store.pruneSent(t - cfg.queue.keepSentDays * DAY);
        await store.pruneDigests(t - cfg.queue.keepOrdersDays * DAY);
      }
      return out;
    } catch (e) { say('[bao-don] runScheduled lỗi: ' + (e && e.message)); return { daily: false, error: true }; }
  }

  const label = (j) => `${j.kind === 'order' ? 'đơn' : j.kind === 'status' ? 'trạng thái' : j.kind} ${j.ref}`;
  const fmtWait = (ms) => (ms >= 3600000 ? `${Math.round(ms / 360000) / 10} giờ` : ms >= 60000 ? `${Math.round(ms / 60000)} phút` : `${Math.round(ms / 1000)} giây`);

  /** Gửi các tin đến hạn. Gọi mỗi vài giây (start()) hoặc tự chạy ngay sau khi xếp hàng. Chỉ 1 lượt chạy cùng lúc. */
  async function tick() {
    if (running) return { sent: 0, busy: true };
    running = true; let sent = 0, failed = 0, dead = 0;
    try {
      await loadCfg();
      const jobs = await store.dueJobs(now(), cfg.queue.perTick);
      for (const j of jobs) {
        const c = j.channel;
        const pausedUntil = Number(await store.getMeta('pause:' + c)) || 0;
        if (pausedUntil > now()) { await store.updateJob(j.id, { nextAt: pausedUntil }); continue; }   // bot bắt chờ (429): dời cả kênh
        if (!ch.active().includes(c)) { await store.updateJob(j.id, { status: 'dead', lastError: 'kênh đang tắt hoặc chưa cài khoá', deadAt: now() }); dead++; continue; }
        const gap = cfg.queue.minGapMs[c] || 0; const wait = (lastSendAt[c] || 0) + gap - Date.now();
        if (wait > 0) await sleep(Math.min(wait, 2000));
        lastSendAt[c] = Date.now();
        const r = await ch.send(c, j);
        const attempts = (j.attempts || 0) + 1; const t = now();
        if (r.ok) {
          await store.updateJob(j.id, { status: 'sent', attempts, sentAt: t, lastError: '' }); sent++;
          await store.setMeta('last:' + c, { ok: true, at: t });
          continue;
        }
        await store.setMeta('last:' + c, { ok: false, at: t, error: r.error });
        if (r.retryAfterMs) await store.setMeta('pause:' + c, t + r.retryAfterMs);
        const delay = r.retryable ? nextDelayMs(attempts, cfg.queue, r.retryAfterMs, rnd) : null;
        if (delay == null) {
          await store.updateJob(j.id, { status: 'dead', attempts, lastError: r.error, deadAt: t }); dead++;
          say(`[bao-don] ${CHANNEL_LABEL[c]}: KHÔNG gửi được ${label(j)} sau ${attempts} lần (${r.error}). Xem /admin/bao-don → Tin lỗi.`);
        } else {
          await store.updateJob(j.id, { attempts, lastError: r.error, nextAt: t + delay }); failed++;
          say(`[bao-don] ${CHANNEL_LABEL[c]}: chưa gửi được ${label(j)} (${r.error}), thử lại sau ${fmtWait(delay)}.`);
        }
      }
      return { sent, failed, dead };
    } finally { running = false; }
  }

  // ----- giới hạn nút "Gửi thử" / "Lấy mã chat" (bộ nhớ) -----
  const hits = [];
  const allowTest = () => { const t = Date.now(); while (hits.length && hits[0] < t - 600000) hits.shift(); if (hits.length >= cfg.testPer10m) return false; hits.push(t); return true; };

  /** Gửi thử ngay 1 tin qua 1 kênh (không qua hàng đợi) để chủ shop thấy kết quả liền. */
  async function testSend(c, by = 'quản trị') {
    await loadCfg();
    if (!CHANNELS.includes(c)) return { ok: false, msg: 'Kênh không có' };
    if (!allowTest()) return { ok: false, msg: 'Bấm nhiều quá, chờ 10 phút rồi thử lại.' };
    if (!ch.configured()[c]) return { ok: false, msg: c === 'email' ? 'Chưa có email nhận (POLOME_BD_NOTIFY_EMAIL) hoặc Polome chưa truyền hook sendEmail.' : c === 'host' ? 'Polome chưa truyền hook notifyShop.' : 'Chưa đặt token hoặc chat id trong biến môi trường.' };
    const title = `✅ Thử báo đơn – ${cfg.shopName}`;
    const r = await ch.send(c, { kind: 'test', title, subject: title, text: `${title}\nNếu đọc được tin này, kênh ${CHANNEL_LABEL[c]} đã chạy.\nNgười bấm: ${String(by).slice(0, 60)} · ${vnParts(now()).text}` });
    await store.setMeta('last:' + c, r.ok ? { ok: true, at: now() } : { ok: false, at: now(), error: r.error });
    return r.ok ? { ok: true, msg: `Đã gửi thử qua ${CHANNEL_LABEL[c]}.` } : { ok: false, msg: `Gửi không được: ${r.error}` };
  }

  async function getChatId(c) {
    if (c !== 'zalo' && c !== 'telegram') return { ok: false, msg: 'Chỉ Zalo hoặc Telegram' };
    if (!allowTest()) return { ok: false, msg: 'Bấm nhiều quá, chờ 10 phút rồi thử lại.' };
    return ch.getChatIds(c);
  }

  const hint = (id) => (id ? '…' + String(id).slice(-4) : '');
  async function adminState() {
    await loadCfg(); const conf = ch.configured();
    const channels = [];
    for (const c of CHANNELS) {
      channels.push({ key: c, label: CHANNEL_LABEL[c], configured: conf[c], enabled: cfg.enabled[c], phoneMode: cfg.phoneMode[c],
        source: c === 'zalo' ? secrets.zaloSource || '' : c === 'telegram' ? secrets.telegramSource || '' : c === 'email' ? (cfg.notifyEmail ? 'gửi tới ' + cfg.notifyEmail.replace(/^(.).*(@.*)$/, '$1***$2') : '') : '',
        chatIdHint: c === 'zalo' ? hint(secrets.zaloChatId) : c === 'telegram' ? hint(secrets.telegramChatId) : '',
        hasToken: c === 'zalo' ? !!secrets.zaloBotToken : c === 'telegram' ? !!secrets.telegramBotToken : undefined,
        last: (await store.getMeta('last:' + c)) || null, pausedUntil: Number(await store.getMeta('pause:' + c)) || 0 });
    }
    const p = vnParts(now());
    return { ok: true, now: now(), channels, counts: await store.countJobs(),
      dead: await store.listJobs({ status: 'dead', limit: 100 }), pending: await store.listJobs({ status: 'pending', limit: 50 }), sent: await store.listJobs({ status: 'sent', limit: 30 }),
      settings: pick(cfg, EDITABLE_KEYS), statusLabels: { ...STATUS_LABEL, ...(cfg.statusLabels || {}) }, typeLabels: ORDER_TYPE_LABEL,
      daily: { lastSent: (await store.getMeta('lastDaily')) || '', today: p.date, hour: cfg.daily.hour } };
  }

  async function retryJob(id) {
    const j = await store.getJob(id); if (!j) return { ok: false, msg: 'Không thấy tin' };
    if (j.status === 'sent') return { ok: false, msg: 'Tin này đã gửi rồi' };
    await store.updateJob(id, { status: 'pending', attempts: 0, nextAt: now(), lastError: j.lastError ? 'thử lại tay – lỗi trước: ' + j.lastError : '' });
    kick(); return { ok: true };
  }
  async function retryAllDead() { const list = await store.listJobs({ status: 'dead', limit: 500 }); for (const j of list) await store.updateJob(j.id, { status: 'pending', attempts: 0, nextAt: now() }); kick(); return { ok: true, count: list.length }; }
  async function deleteJob(id) { const j = await store.getJob(id); if (!j) return { ok: false, msg: 'Không thấy tin' }; if (j.status === 'sent') return { ok: false, msg: 'Tin đã gửi tự xoá sau ' + cfg.queue.keepSentDays + ' ngày' }; await store.deleteJob(id); return { ok: true }; }

  async function saveSettings(body = {}) {
    await loadCfg();
    const next = normalizeConfig({ ...config, ...pick(cfg, EDITABLE_KEYS), ...pick(body, EDITABLE_KEYS) });
    await store.saveConfig(pick(next, EDITABLE_KEYS)); cfg = next;
    return { ok: true, settings: pick(cfg, EDITABLE_KEYS) };
  }

  /** Gửi ngay tổng kết từ 0 giờ hôm nay đến giờ này (nút trên trang quản trị). Không đánh dấu ngày đã gửi. */
  async function sendDailyNow() {
    await loadCfg(); const d = await buildDaily(now());
    const r = await enqueue('daily', `${d.day}-tay-${now()}`, () => d.msg, { dedupe: false });
    return { ok: true, ...r, text: d.msg.text };
  }

  /** Xem trước tin báo (trang quản trị / kiểm thử), không gửi. */
  async function preview(order) { await loadCfg(); return { ok: true, full: formatOrderMessage(order, cfg, { phone: 'full' }).text, masked: formatOrderMessage(order, cfg, { phone: 'masked' }).text }; }

  return { notifyNewOrder, notifyStatusChange, runScheduled, tick, testSend, getChatId, adminState, retryJob, retryAllDead, deleteJob, saveSettings, sendDailyNow, preview,
    channels: ch, getConfig: async () => loadCfg(), maskPhone };
}
