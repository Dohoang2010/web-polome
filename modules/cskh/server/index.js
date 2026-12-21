// Cửa vào của gói "Đánh giá – Chat – Gọi lại" (CSKH). Dev Polome chỉ cần import file này.
import { createCskhService } from './service.js';
import { createCskhRouter } from './express-router.js';
import { reviewBlockHtml } from './render.js';

/**
 * @param {object} o
 * @param {object} o.store kho dữ liệu (createJsonStore khi thử, kho PostgreSQL khi chạy thật)
 * @param {object} [o.config] configFromEnv(process.env) + chỉnh riêng
 * @param {object} [o.secrets] secretsFromEnv(process.env)
 * @param {object} [o.hooks] { listProducts, hasPurchased, saveUpload, listMyOrders?, findOrder?, quoteCart?, productUrl?, sendEmail?, notifyShop? }
 * @param {() => number} [o.now]
 * @param {object} [o.limiter] bộ đếm giới hạn dùng chung khi chạy nhiều tiến trình
 */
export function createCskh(o) {
  const service = createCskhService(o);
  return {
    service,
    /** Router Express: app.use(cskh.router({ express, hooks: { getCurrentUser, isAdmin, can?, adminName?, clientIp? } })) */
    router: (r) => createCskhRouter({ ...r, service, secrets: o.secrets || {} }),
    /**
     * HTML khối đánh giá render sẵn cho trang /san-pham/<slug> (đặt dưới mô tả sản phẩm).
     * Không bao giờ ném lỗi: lỗi thì trả chuỗi rỗng để trang sản phẩm vẫn hiện.
     * @param {{id, name, url?, image?}} product
     * @param {{withJsonLd?:boolean}} [opt]
     */
    async renderReviewBlock(product, opt = {}) {
      try { return reviewBlockHtml(await service.reviews.blockData(product), product, { shopName: service.cfg.shopName, ...opt }); }
      catch (e) { console.error('[cskh] renderReviewBlock', e && e.message); return ''; }
    },
    /** Chỉ phần aggregateRating (gộp vào JSON-LD Product sẵn có của Polome). null khi chưa có đánh giá thật. */
    async aggregateRating(product) {
      try { const d = await service.reviews.blockData(product); return d.jsonLd ? d.jsonLd.aggregateRating : null; }
      catch { return null; }
    },
  };
}

export { createCskhService } from './service.js';
export { createCskhRouter, ADMIN_PAGES } from './express-router.js';
export { createJsonStore } from './store-json.js';
export { createMemoryLimiter } from './ratelimit.js';
export { createNotifier } from './notify.js';
export { buildRoutes, matchRoute, runRoute, API } from './routes.js';
export { DEFAULT_CONFIG, normalizeConfig, configFromEnv, secretsFromEnv, PERMS, REVIEW_STATUS, REVIEW_STATUS_LABEL, CALLBACK_STATUS, CALLBACK_STATUS_LABEL } from './config.js';
export { reviewBlockHtml, esc } from './render.js';
export * from './reviews.js';
export { sniffFile, checkUpload } from './upload.js';
