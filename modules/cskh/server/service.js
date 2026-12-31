// GHÉP CÁC PHẦN NGHIỆP VỤ: đánh giá, chat, gọi lại, tải ảnh, báo shop.
import { normalizeConfig, hoursText, REVIEW_STATUS } from './config.js';
import { createMemoryLimiter } from './ratelimit.js';
import { createNotifier } from './notify.js';
import { checkUpload } from './upload.js';
import { conversationIdOk } from './chat.js';
import { randomId, inWorkingHours } from './util.js';
import { reviewService } from './service-reviews.js';
import { chatService } from './service-chat.js';
import { callbackService } from './service-callback.js';

/**
 * @typedef {object} Ctx
 * @property {object} store @property {object} cfg @property {object} hooks @property {() => number} now
 * @property {{hit:Function}} limiter @property {ReturnType<typeof createNotifier>} notifier
 * @property {(id:string)=>Promise<object|null>} productById @property {(p:object)=>string} productUrl
 * @property {() => boolean} hasCatalog @property {(path:string)=>string} adminLink
 */

/**
 * @param {object} o
 * @param {object} o.store kho dữ liệu (createJsonStore khi thử; kho PostgreSQL khi chạy thật – cùng tên hàm)
 * @param {object} [o.config] cấu hình riêng (ghép vào DEFAULT_CONFIG). Có thể lấy từ configFromEnv(process.env)
 * @param {object} [o.secrets] khoá bí mật: secretsFromEnv(process.env)
 * @param {object} [o.hooks] xem README mục "Hook"
 * @param {() => number} [o.now]
 * @param {{hit(key,max,windowMs):boolean}} [o.limiter]
 * @param {typeof fetch} [o.fetch] để kiểm thử kênh báo
 * @param {(s:string)=>void} [o.log]
 */
export function createCskhService({ store, config = {}, secrets = {}, hooks = {}, now = Date.now, limiter, fetch, log } = {}) {
  if (!store) throw new Error('Thiếu store');
  const cfg = normalizeConfig(config);
  limiter = limiter || createMemoryLimiter({ now });
  const notifier = createNotifier({ secrets, cfg, hooks, fetch, log });

  // Danh mục sản phẩm từ hook listProducts, nhớ 60 giây
  let cache = { at: 0, map: null };
  async function productMap() {
    if (typeof hooks.listProducts !== 'function') return null;
    if (cache.map && now() - cache.at < 60e3) return cache.map;
    const list = (await hooks.listProducts()) || [];
    cache = { at: now(), map: new Map(list.filter((p) => p && !p.hidden).map((p) => [String(p.id), p])) };
    return cache.map;
  }
  /** @type {Ctx} */
  const ctx = {
    store, cfg, hooks, now, limiter, notifier,
    hasCatalog: () => typeof hooks.listProducts === 'function',
    productById: async (id) => { const m = await productMap(); return m ? m.get(String(id)) || null : null; },
    productUrl: (p) => (typeof hooks.productUrl === 'function' ? hooks.productUrl(p) : p.url || (p.slug ? `/san-pham/${p.slug}` : '')),
    adminLink: (path) => (cfg.siteUrl ? cfg.siteUrl.replace(/\/+$/, '') + path : path),
  };

  const reviews = reviewService(ctx);
  const chat = chatService(ctx);
  const callbacks = callbackService(ctx);

  return {
    cfg, ctx, reviews, chat, callbacks, notifier,

    /** Cấu hình cho trình duyệt (KHÔNG có khoá bí mật). */
    publicConfig() {
      return { ok: true, shopName: cfg.shopName, hotline: cfg.hotline, zaloLink: cfg.zaloLink, hours: hoursText(cfg), inHours: inWorkingHours(now(), cfg.hours),
        review: { minChars: cfg.review.minChars, maxChars: cfg.review.maxChars, maxPhotos: cfg.review.maxPhotos, photos: typeof hooks.saveUpload === 'function' },
        chat: { maxChars: cfg.chat.maxChars, greeting: cfg.chat.greeting, quickTopics: cfg.chat.quickTopics.map((q) => [q[0], q[1]]),
          pollOpenSec: cfg.chat.pollOpenSec, pollClosedSec: cfg.chat.pollClosedSec, uploads: typeof hooks.saveUpload === 'function', video: cfg.upload.allowVideoInChat,
          orders: typeof hooks.listMyOrders === 'function' },
        callback: { consentText: cfg.callback.consentText.replace('{shop}', cfg.shopName) } };
    },

    /** Sản phẩm cho bảng chọn trong chat (khách và nhân viên). */
    async products(q = '') {
      if (typeof hooks.listProducts !== 'function') return { ok: true, list: [] };
      const k = String(q || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').trim();
      const all = [...((await productMap()) || new Map()).values()];
      const plain = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
      const list = (k ? all.filter((p) => plain(p.name).includes(k)) : all).slice(0, 30)
        .map((p) => ({ id: String(p.id), name: p.name, price: Number(p.price) || 0, image: p.image || '', url: ctx.productUrl(p) }));
      return { ok: true, list };
    },

    /**
     * Nhận tệp (ảnh đánh giá / ảnh, video chat). Kiểm nội dung tệp, rồi giao cho hook saveUpload của Polome lưu.
     * purpose 'review' cần đăng nhập; 'chat' cần mã cuộc chat của chính người gửi.
     * staff=true: nhân viên gửi cho khách (nơi gọi PHẢI kiểm quyền trước) – không bao giờ lấy từ dữ liệu trình duyệt gửi lên.
     */
    async upload(buf, { purpose, user, s, ip = '', staff = false } = {}) {
      if (typeof hooks.saveUpload !== 'function') return { ok: false, status: 501, msg: 'Web chưa bật tải ảnh' };
      let owner = '';
      if (purpose === 'review') {
        if (!user || user.id == null) return { ok: false, status: 401, msg: 'Bạn đăng nhập để gửi ảnh nhé' };
        owner = 'u:' + user.id;
      } else if (purpose === 'chat') {
        const conv = conversationIdOk(s) ? await store.getConversation(s) : null;
        if (!conv || !(staff || chat.canAccess(conv, user))) return { ok: false, status: 403, msg: 'Phiên chat không hợp lệ' };
        owner = 'c:' + conv.id;
      } else return { ok: false, status: 400, msg: 'Thiếu mục đích tải tệp' };
      if (staff ? !limiter.hit('ups:' + owner, cfg.upload.perStaff10m, 600e3) : !limiter.hit('upo:' + owner, cfg.upload.perOwner10m, 600e3) || !limiter.hit('upi:' + ip, cfg.upload.perIp10m, 600e3)) return { ok: false, status: 429, msg: 'Bạn gửi nhiều tệp quá, chờ ít phút rồi gửi tiếp nhé' };
      const chk = checkUpload(buf, purpose, cfg); if (!chk.ok) return chk;
      const saved = await hooks.saveUpload({ buffer: buf, ext: chk.type.ext, mime: chk.type.mime, kind: chk.type.kind, purpose });
      if (!saved || !saved.url) return { ok: false, status: 500, msg: 'Chưa lưu được tệp, thử lại sau' };
      const rec = { id: randomId('up', 10), url: String(saved.url), kind: chk.type.kind, purpose, owner, size: buf.length, createdAt: now() };
      await store.insertUpload(rec);
      return { ok: true, id: rec.id, url: rec.url, kind: rec.kind };
    },

    /** Số việc đang chờ (gắn số đỏ lên menu quản trị). */
    async adminSummary() {
      const [pend, convs, cbs] = await Promise.all([store.listReviews({ status: REVIEW_STATUS.PENDING }), store.listConversations({ limit: 500 }), store.listCallbacks({ status: 'new' })]);
      return { ok: true, pendingReviews: pend.length, unreadChats: convs.filter((x) => x.unreadShop > 0).length, unreadMessages: convs.reduce((s, x) => s + (x.unreadShop || 0), 0), newCallbacks: cbs.length,
        channels: notifier.channels() };
    },
    listLog: (n) => store.listLog(n),
  };
}
