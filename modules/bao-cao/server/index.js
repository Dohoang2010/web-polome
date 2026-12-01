// Cửa vào của gói "Admin: đơn hàng, thống kê, thành viên". Dev Polome chỉ cần import file này.
import { createReportsService } from './service.js';
import { createReportsRouter } from './express-router.js';
import { readSourceCookie } from './routes.js';

/**
 * Tạo module báo cáo quản trị.
 * @param {object} o
 * @param {object} o.store kho của gói (createJsonStore(...) khi thử, kho PostgreSQL khi chạy thật – xem schema.sql)
 * @param {object} o.hooks hook dữ liệu Polome:
 *   listOrders(filter) (bắt buộc), getOrder?(code), updateOrderStatus?(code, status, info), listOrderHistory?(code),
 *   listCustomers?(), listProducts?(), notifyShop?(text) – chi tiết ở README mục "Hook".
 * @param {object} [o.config] ghi đè cấu hình (shop, tiers, paths, adminPath…)
 * @param {() => number} [o.now]
 */
export function createAdminReports(o) {
  const service = createReportsService(o);
  return {
    service,
    /** Router Express: app.use(reports.router({ express, hooks: { isAdmin, can?, adminName?, clientIp? } })) */
    router: (r) => createReportsRouter({ ...r, service }),
    /** HOOK – gọi ngay sau khi lưu đơn mới trong POST /api/orders. Không bao giờ ném lỗi ra ngoài (không làm hỏng việc đặt hàng). */
    async orderCreated(req, order) {
      try { return await service.orderCreated(readSourceCookie(req), order); }
      catch (e) { console.error('[bao-cao] orderCreated', e && e.message); return { ok: false }; }
    },
    /** HOOK – gọi ở chỗ đổi trạng thái đơn NGOÀI trang của gói (admin cũ, đồng bộ hãng ship…) để lịch sử trạng thái đủ. */
    async orderStatusChanged(code, status, opt) {
      try { return await service.orderStatusChanged(code, status, opt); }
      catch (e) { console.error('[bao-cao] orderStatusChanged', e && e.message); return { ok: false }; }
    },
    /** Chạy nền mỗi ngày 1 lần (một tiến trình): dọn sự kiện truy cập quá hạn. */
    runScheduled: () => service.runScheduled(),
    readSourceCookie,
  };
}

export { createReportsService } from './service.js';
export { createReportsRouter } from './express-router.js';
export { createJsonStore } from './store-json.js';
export { buildRoutes, matchRoute, runRoute, readSourceCookie, parseCookies, SOURCE_COOKIE, API } from './routes.js';
export { loadConfig, PERMS } from './config.js';
export * from './statuses.js';
export { normalizeOrder, filterOrders, summarize, counts } from './orders.js';
export { computeOverview, fillSeries, compare, peakHours } from './stats.js';
export { normalizeSource, sanitizeEvent, pickOrderSource, sourceReport, programsOf } from './sources.js';
export { DEFAULT_TIERS, tierFor, nextTier, buildCustomers, filterCustomers, purchaseHistory, inGroup, GROUPS } from './customers.js';
export { resolveRange, previousRange } from './util.js';
