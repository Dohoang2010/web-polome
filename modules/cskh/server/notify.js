// BÁO SHOP KHI CÓ VIỆC MỚI: Zalo bot (như HCK zaloBotGuiTin), Telegram bot, email (qua hook của Polome), hook notifyShop của Polome.
// Mọi kênh đều TUỲ CHỌN: thiếu khoá thì kênh đó tắt. Không kênh nào bật → in ra console (bản thử, máy dev).
// Không bao giờ ghi token / URL có token ra log. Lỗi gửi không làm hỏng việc của khách.

export const ZALO_BOT_API = 'https://bot-api.zapps.me/bot';    // HCK: ZALO_BOT_API
export const TELEGRAM_API = 'https://api.telegram.org/bot';

/**
 * @param {object} o
 * @param {ReturnType<import('./config.js').secretsFromEnv>} o.secrets
 * @param {object} o.cfg cấu hình đã chuẩn hoá
 * @param {object} [o.hooks] { sendEmail?({to, subject, text}), notifyShop?({kind, title, text, link}) }
 * @param {typeof fetch} [o.fetch]
 * @param {(line:string)=>void} [o.log]
 */
export function createNotifier({ secrets = {}, cfg, hooks = {}, fetch: f = globalThis.fetch, log = (s) => console.log(s) }) {
  const post = async (name, url, body) => {
    try {
      const r = await f(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
      if (!r.ok) log(`[cskh] ${name}: gửi không được (HTTP ${r.status})`);
      return r.ok;
    } catch (e) { log(`[cskh] ${name}: gửi không được (${e && e.name === 'TimeoutError' ? 'quá 8 giây' : 'lỗi mạng'})`); return false; }
  };
  const channels = () => ({
    zalo: !!(secrets.zaloBotToken && secrets.zaloChatId),
    telegram: !!(secrets.telegramBotToken && secrets.telegramChatId),
    email: !!(cfg.notifyEmail && hooks.sendEmail),
    host: typeof hooks.notifyShop === 'function',
    webhook: /^https:\/\//.test(secrets.chatWebhook || ''),
  });

  return {
    channels,
    /**
     * Báo shop. kind: 'review' | 'chat' | 'callback'.
     * @returns {Promise<string[]>} các kênh đã gửi được
     */
    async shop({ kind, title, text, link }) {
      const ch = channels(); const sent = [];
      const full = `${title}\n${text}${link ? `\n${link}` : ''}`.slice(0, 1800);
      const jobs = [];
      if (ch.zalo) jobs.push(post('Zalo bot', `${ZALO_BOT_API}${secrets.zaloBotToken}/sendMessage`, { chat_id: secrets.zaloChatId, text: full }).then((ok) => ok && sent.push('zalo')));
      if (ch.telegram) jobs.push(post('Telegram', `${TELEGRAM_API}${secrets.telegramBotToken}/sendMessage`, { chat_id: secrets.telegramChatId, text: full, disable_web_page_preview: true }).then((ok) => ok && sent.push('telegram')));
      if (ch.email) jobs.push(Promise.resolve().then(() => hooks.sendEmail({ to: cfg.notifyEmail, subject: `[${cfg.shopName}] ${title}`, text: full }))
        .then(() => sent.push('email'), () => log('[cskh] email: gửi không được')));
      if (ch.host) jobs.push(Promise.resolve().then(() => hooks.notifyShop({ kind, title, text, link }))
        .then(() => sent.push('host'), () => log('[cskh] notifyShop: lỗi')));
      await Promise.all(jobs);
      if (!ch.zalo && !ch.telegram && !ch.email && !ch.host) log(`[cskh][báo shop – chưa cài kênh nào] ${full.replace(/\n/g, ' | ')}`);
      return sent;
    },
    /** Đẩy tin chat mới của khách sang phần mềm chat ngoài (HCK CHAT_WEBHOOK). Chỉ nhận URL https. */
    async chatWebhook(payload) {
      if (!channels().webhook) return false;
      return post('Chat webhook', secrets.chatWebhook, payload);
    },
  };
}
