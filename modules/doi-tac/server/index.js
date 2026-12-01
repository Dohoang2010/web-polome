// Cửa vào của gói. Dev Polome chỉ cần import file này.
import { createAffiliateService } from './service.js';
import { createAffiliateRouter } from './express-router.js';
import { readClickId } from './routes.js';

/**
 * Tạo module đối tác.
 * @param {object} o
 * @param {object} o.store kho dữ liệu (createJsonStore(...) khi thử, kho PostgreSQL khi chạy thật)
 * @param {string} o.siteUrl gốc web, vd 'https://polome.vn'
 * @param {object} [o.hooks] { listProducts, sendEmail?, notifyShop?, shopName? }
 * @param {() => number} [o.now]
 */
export function createAffiliate(o) {
  const service = createAffiliateService(o);
  return {
    service,
    /** Router Express: app.use(aff.router({ express, hooks: { getCurrentUser, isAdmin, can?, adminName? } })) */
    router: (r) => createAffiliateRouter({ ...r, service }),
    /** HOOK 1 – gọi ngay sau khi lưu đơn mới. Không bao giờ ném lỗi ra ngoài (không làm hỏng việc đặt hàng). */
    async orderCreated(req, order) {
      try { return await service.onOrderCreated(order, { clickId: readClickId(req) }); }
      catch (e) { console.error('[doi-tac] orderCreated', e && e.message); return { ok: false }; }
    },
    /** HOOK 2 – gọi mỗi khi trạng thái đơn đổi. */
    async orderStatusChanged(code, status, opt) {
      try { return await service.onOrderStatusChanged(code, status, opt); }
      catch (e) { console.error('[doi-tac] orderStatusChanged', e && e.message); return { ok: false }; }
    },
    /** Chạy nền: gọi mỗi 30 phút (setInterval hoặc cron). Tự chốt kỳ từ ngày trả hằng tháng. */
    runScheduled: () => service.runScheduled(),
    readClickId,
  };
}

export { createAffiliateService } from './service.js';
export { createAffiliateRouter } from './express-router.js';
export { createJsonStore } from './store-json.js';
export { readClickId, CLICK_COOKIE, buildRoutes, matchRoute, runRoute } from './routes.js';
export { DEFAULT_CONFIG, normalizeConfig } from './config.js';
export { computeCommission, resolveRate, splitBase } from './commission.js';
export { attribute, pickClick } from './attribution.js';
export { applyStatus, buildPeriod, computeTax, isCloseDue, mapHostStatus, partnerBuckets } from './payout.js';
export * from './labels.js';
