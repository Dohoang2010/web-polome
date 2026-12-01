// CÁC KÊNH GỬI: Zalo bot (như HCK zaloBotGuiTin), Telegram bot, email (hook sendEmail của Polome), hook notifyShop.
// Cùng cách gọi với gói 08 (server/notify.js) để chủ shop dùng chung 1 bot.
// Mỗi lần gửi trả về kết quả đã phân loại (queue.js) để hàng đợi biết nên thử lại hay bỏ. Không ghi token ra log.
import { classifyResponse, networkError, scrub } from './queue.js';

export const ZALO_BOT_API = 'https://bot-api.zapps.me/bot';    // HCK: ZALO_BOT_API
export const TELEGRAM_API = 'https://api.telegram.org/bot';

/**
 * @param {object} o
 * @param {ReturnType<import('./config.js').secretsFromEnv>} o.secrets
 * @param {() => object} o.getCfg trả cấu hình đã chuẩn hoá (đọc mỗi lần gửi – đổi ở trang quản trị có hiệu lực ngay)
 * @param {object} [o.hooks] { sendEmail?({to, subject, text}), notifyShop?({kind, title, text, link}) }
 * @param {typeof fetch} [o.fetch]
 */
export function createChannels({ secrets = {}, getCfg, hooks = {}, fetch: f = globalThis.fetch }) {
  const hide = [secrets.zaloBotToken, secrets.telegramBotToken];
  const call = async (url, init, timeoutMs) => {
    try {
      const r = await f(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
      let body = null; try { body = await r.json(); } catch { body = null; }
      return { status: r.status, body, retryAfterHeader: r.headers && r.headers.get ? r.headers.get('retry-after') : null };
    } catch (e) { return { error: networkError(e) }; }
  };
  const postJson = (url, payload, ms) => call(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }, ms);

  /** Kênh nào đã có đủ khoá (chưa xét bật/tắt). */
  const configured = () => ({
    zalo: !!(secrets.zaloBotToken && secrets.zaloChatId),
    telegram: !!(secrets.telegramBotToken && secrets.telegramChatId),
    email: !!(getCfg().notifyEmail && typeof hooks.sendEmail === 'function'),
    host: typeof hooks.notifyShop === 'function',
  });
  /** Kênh sẽ dùng để báo = đủ khoá + chủ shop đang bật. */
  const active = () => { const c = configured(); const en = getCfg().enabled; return Object.keys(c).filter((k) => c[k] && en[k] !== false); };

  return {
    configured, active,
    /**
     * Gửi 1 tin qua 1 kênh.
     * @param {'zalo'|'telegram'|'email'|'host'} ch
     * @param {{title:string, text:string, subject?:string, kind?:string, link?:string}} msg
     * @returns {Promise<{ok:boolean, retryable:boolean, retryAfterMs:number, error:string}>}
     */
    async send(ch, msg) {
      const cfg = getCfg(); const ms = cfg.queue.timeoutMs;
      if (ch === 'zalo' || ch === 'telegram') {
        if (!configured()[ch]) return { ok: false, retryable: false, retryAfterMs: 0, error: 'chưa cài token / chat id' };
        const r = ch === 'zalo'
          ? await postJson(`${ZALO_BOT_API}${secrets.zaloBotToken}/sendMessage`, { chat_id: secrets.zaloChatId, text: msg.text }, ms)
          : await postJson(`${TELEGRAM_API}${secrets.telegramBotToken}/sendMessage`, { chat_id: secrets.telegramChatId, text: msg.text, disable_web_page_preview: true }, ms);
        const out = r.error || classifyResponse(r);
        return { ...out, error: scrub(out.error, hide) };
      }
      if (ch === 'email') {
        if (!configured().email) return { ok: false, retryable: false, retryAfterMs: 0, error: 'chưa có email nhận hoặc hook sendEmail' };
        try { await hooks.sendEmail({ to: cfg.notifyEmail, subject: `[${cfg.shopName}] ${msg.subject || msg.title}`, text: msg.text }); return { ok: true, retryable: false, retryAfterMs: 0, error: '' }; }
        catch (e) { return { ok: false, retryable: true, retryAfterMs: 0, error: 'email lỗi: ' + scrub(String(e && e.message || e).slice(0, 160), hide) }; }
      }
      if (ch === 'host') {
        if (!configured().host) return { ok: false, retryable: false, retryAfterMs: 0, error: 'Polome chưa truyền hook notifyShop' };
        try { await hooks.notifyShop({ kind: msg.kind || 'order', title: msg.title, text: msg.text, link: msg.link || '' }); return { ok: true, retryable: false, retryAfterMs: 0, error: '' }; }
        catch (e) { return { ok: false, retryable: true, retryAfterMs: 0, error: 'notifyShop lỗi: ' + scrub(String(e && e.message || e).slice(0, 160), hide) }; }
      }
      return { ok: false, retryable: false, retryAfterMs: 0, error: 'kênh không có' };
    },

    /**
     * Lấy mã cuộc trò chuyện (HCK zaloBotLayChatId). Chủ shop nhắn cho bot 1 tin trước.
     * Zalo bot trả HTTP 408 khi chưa có tin mới – bình thường, không phải lỗi.
     * @returns {Promise<{ok:boolean, list?:Array<{id:string, name:string}>, msg?:string}>}
     */
    async getChatIds(ch) {
      const tok = ch === 'zalo' ? secrets.zaloBotToken : ch === 'telegram' ? secrets.telegramBotToken : '';
      if (!tok) return { ok: false, msg: `Chưa đặt token ${ch === 'zalo' ? 'Zalo' : 'Telegram'} trong biến môi trường.` };
      const r = ch === 'zalo'
        ? await postJson(`${ZALO_BOT_API}${tok}/getUpdates`, { timeout: 5 }, 12000)
        : await call(`${TELEGRAM_API}${tok}/getUpdates?timeout=0&limit=50`, { method: 'GET' }, 12000);
      if (r.error) return { ok: false, msg: 'Không gọi được máy chủ bot (mạng?). Thử lại sau.' };
      if (r.status === 408) return { ok: true, list: [], msg: 'Chưa có tin mới. Mở Zalo, nhắn cho bot 1 tin rồi bấm lại.' };
      if (r.status === 409) return { ok: false, msg: 'Bot đang dùng webhook nên không đọc được tin. Tắt webhook (deleteWebhook) rồi thử lại.' };
      if (r.status === 401 || r.status === 404) return { ok: false, msg: 'Token sai hoặc bot đã bị xoá.' };
      if (r.status < 200 || r.status >= 300 || !r.body) return { ok: false, msg: `Bot trả lỗi HTTP ${r.status}.` };
      const raw = Array.isArray(r.body.result) ? r.body.result : r.body.result ? [r.body.result] : [];
      const found = new Map();
      for (const u of raw) {
        const m = u && (u.message || u.edited_message || u.channel_post || u.my_chat_member);
        if (m && m.chat && m.chat.id != null) found.set(String(m.chat.id), String(m.chat.title || m.chat.display_name || m.chat.first_name || (m.from && (m.from.display_name || m.from.first_name)) || '').slice(0, 60));
      }
      const list = [...found].map(([id, name]) => ({ id, name }));
      return { ok: true, list, msg: list.length ? 'Chép mã vào biến môi trường rồi khởi động lại web.' : `Chưa thấy tin nào. Nhắn cho bot 1 tin${ch === 'telegram' ? ' (hoặc thêm bot vào nhóm rồi nhắn trong nhóm)' : ''} rồi bấm lại.` };
    },
  };
}
