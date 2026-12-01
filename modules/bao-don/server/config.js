// CẤU HÌNH, NHÃN VÀ BIẾN MÔI TRƯỜNG của gói "Báo đơn mới".
// Số mặc định lấy theo shop cũ (Hương Chất Kids, HCK) khi có; số mới có ghi "mới".

/** Quyền quản trị. hooks.can không có thì ai là admin cũng có quyền này. */
export const PERMS = { MANAGE: 'baodon.manage' };

export const CHANNELS = ['zalo', 'telegram', 'email', 'host'];
export const CHANNEL_LABEL = { zalo: 'Zalo bot', telegram: 'Telegram bot', email: 'Email', host: 'Hook notifyShop của Polome' };

/** Loại yêu cầu (HCK: order.type 'callback' | 'quick' | còn lại là đặt hàng). */
export const ORDER_TYPE_LABEL = { order: 'Đặt hàng', quick: 'Mua nhanh', callback: 'Yêu cầu gọi lại' };

/** HCK TRANG_THAI. Polome có thể đặt tên khác: chủ shop thêm mã riêng ở trang /admin/bao-don. */
export const STATUS_LABEL = {
  pending: 'Chờ xác nhận', confirmed: 'Đã xác nhận', preparing: 'Đang chuẩn bị', shipping: 'Đang giao',
  delivered: 'Đã giao', cancelled: 'Đã huỷ', return_requested: 'Yêu cầu hoàn hàng', returned: 'Đã hoàn hàng',
};

export const DEFAULT_CONFIG = {
  shopName: 'Polome',
  siteUrl: '',                 // gốc web, vd https://polome.vn – để ghép link "Xem đơn"
  adminOrderPath: '/admin/don-hang/{code}',   // đường dẫn trang đơn trong quản trị Polome (dev sửa theo code thật)
  notifyEmail: '',             // email nhận báo đơn (không bí mật)
  enabled: { zalo: true, telegram: true, email: true, host: true },   // tắt tạm 1 kênh mà không xoá khoá
  phoneMode: { zalo: 'full', telegram: 'masked', email: 'full', host: 'full' },   // HCK gửi đủ số qua Zalo; Telegram (máy chủ nước ngoài) mặc định che 09****78 như anSdt()
  notifyTypes: { order: true, quick: true, callback: true },   // HCK báo cả 3 loại
  statusNotify: ['cancelled', 'return_requested', 'returned'],   // HCK báo MỌI lần đổi trạng thái; mới: chủ shop chọn
  daily: { enabled: true, hour: 21, skipIfEmpty: false },   // mới: tổng kết ngày lúc 21:00 giờ Việt Nam
  maxChars: { zalo: 2000, telegram: 4000, email: 20000, host: 4000 },   // mới: tin quá dài thì cắt, kèm link xem đủ
  queue: {
    backoffSec: [30, 120, 600, 1800, 3600, 3 * 3600],   // mới: thử lại sau 30 giây, 2 phút, 10 phút, 30 phút, 1 giờ, 3 giờ
    jitter: 0.1,               // lệch ngẫu nhiên ±10% để không dồn cùng lúc
    minGapMs: { zalo: 1100, telegram: 1100, email: 0, host: 0 },   // mới: Telegram cho ~1 tin/giây mỗi cuộc trò chuyện
    tickMs: 5000,              // máy chạy nền kiểm tra hàng đợi mỗi 5 giây
    perTick: 20,               // tối đa 20 tin mỗi lượt
    timeoutMs: 8000,           // như gói 08: chờ bot tối đa 8 giây
    keepSentDays: 7,           // giữ tin đã gửi 7 ngày để tra lại
    keepKeysDays: 35,          // nhớ mã đơn đã báo 35 ngày (chống báo trùng khi web gửi lại)
    keepOrdersDays: 40,        // giữ tóm tắt đơn (không SĐT, không địa chỉ) 40 ngày cho tổng kết ngày
  },
  testPer10m: 10,              // mới: tối đa 10 lần "Gửi thử" / "Lấy mã chat" mỗi 10 phút
};

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
function merge(base, extra) {
  const out = { ...base };
  for (const k of Object.keys(extra || {})) {
    if (extra[k] === undefined) continue;
    out[k] = isObj(base[k]) && isObj(extra[k]) ? merge(base[k], extra[k]) : extra[k];
  }
  return out;
}

const clampInt = (v, lo, hi, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : d; };
/** Mã trạng thái: chữ thường, số, gạch dưới/ngang, tối đa 40 ký tự. */
export const normStatus = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, '_').replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 40);

/** Ghép cấu hình riêng vào mặc định và kiểm tra giá trị. */
export function normalizeConfig(c = {}) {
  const out = merge(structuredClone(DEFAULT_CONFIG), c);
  out.daily.hour = clampInt(out.daily.hour, 0, 23, 21);
  out.daily.enabled = !!out.daily.enabled; out.daily.skipIfEmpty = !!out.daily.skipIfEmpty;
  for (const ch of CHANNELS) {
    out.enabled[ch] = out.enabled[ch] !== false;
    out.phoneMode[ch] = out.phoneMode[ch] === 'masked' ? 'masked' : 'full';
    out.maxChars[ch] = clampInt(out.maxChars[ch], 200, 50000, DEFAULT_CONFIG.maxChars[ch]);
  }
  for (const t of Object.keys(ORDER_TYPE_LABEL)) out.notifyTypes[t] = out.notifyTypes[t] !== false;
  out.statusNotify = [...new Set((Array.isArray(out.statusNotify) ? out.statusNotify : []).map(normStatus).filter(Boolean))].slice(0, 30);
  if (!Array.isArray(out.queue.backoffSec) || !out.queue.backoffSec.length) out.queue.backoffSec = DEFAULT_CONFIG.queue.backoffSec;
  return out;
}

/** Phần cấu hình chủ shop được sửa ở trang /admin/bao-don (lưu trong kho, không bí mật). */
export const EDITABLE_KEYS = ['enabled', 'phoneMode', 'notifyTypes', 'statusNotify', 'daily'];

/**
 * Đọc giá trị KHÔNG bí mật từ biến môi trường.
 * Email nhận báo: POLOME_BD_NOTIFY_EMAIL; để trống thì dùng POLOME_CSKH_NOTIFY_EMAIL (gói 08).
 */
export function configFromEnv(env = {}) {
  const v = (k) => (env[k] || '').trim() || undefined;
  const hour = v('POLOME_BD_DAILY_HOUR');
  return {
    shopName: v('POLOME_BD_SHOP_NAME') || v('POLOME_CSKH_SHOP_NAME'),
    siteUrl: v('POLOME_BD_SITE_URL') || v('POLOME_CSKH_SITE_URL'),
    notifyEmail: v('POLOME_BD_NOTIFY_EMAIL') || v('POLOME_CSKH_NOTIFY_EMAIL'),
    adminOrderPath: v('POLOME_BD_ADMIN_ORDER_PATH'),
    daily: hour !== undefined ? { hour: Number(hour) } : undefined,
  };
}

/**
 * Đọc khoá BÍ MẬT. Cùng ý nghĩa và cùng dạng với gói 08 (POLOME_CSKH_*).
 * Quy tắc cho mỗi kênh:
 *   1. Có POLOME_BD_..._TOKEN → bot riêng: dùng token BD + chat id BD (không lấy chat id của gói 08, vì chat id gắn với bot).
 *   2. Không có token BD nhưng có token CSKH → dùng chung bot của gói 08; chat id lấy BD nếu có (vd nhóm "Đơn hàng"), không thì CSKH.
 *   3. Không có token nào → kênh tắt.
 * Không bao giờ ghi ra log, không trả về trình duyệt.
 */
export function secretsFromEnv(env = {}) {
  const v = (k) => (env[k] || '').trim();
  const pair = (bdTok, bdChat, csTok, csChat) => {
    if (v(bdTok)) return { token: v(bdTok), chatId: v(bdChat), source: 'POLOME_BD (bot riêng)' };
    if (v(csTok)) return { token: v(csTok), chatId: v(bdChat) || v(csChat), source: v(bdChat) ? 'bot POLOME_CSKH + chat id POLOME_BD' : 'POLOME_CSKH (dùng chung bot gói 08)' };
    return { token: '', chatId: '', source: '' };
  };
  const z = pair('POLOME_BD_ZALO_BOT_TOKEN', 'POLOME_BD_ZALO_BOT_CHAT_ID', 'POLOME_CSKH_ZALO_BOT_TOKEN', 'POLOME_CSKH_ZALO_BOT_CHAT_ID');
  const t = pair('POLOME_BD_TELEGRAM_BOT_TOKEN', 'POLOME_BD_TELEGRAM_CHAT_ID', 'POLOME_CSKH_TELEGRAM_BOT_TOKEN', 'POLOME_CSKH_TELEGRAM_CHAT_ID');
  return {
    zaloBotToken: z.token, zaloChatId: z.chatId, zaloSource: z.source,
    telegramBotToken: t.token, telegramChatId: t.chatId, telegramSource: t.source,
  };
}
