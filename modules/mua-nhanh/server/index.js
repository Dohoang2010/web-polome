// Cửa vào của gói. Dev Polome chỉ cần import file này.
import { createPayService } from './service.js';
import { createPayRouter } from './express-router.js';
import { loadConfig } from './config.js';

/**
 * Tạo module Mua nhanh + VietQR + Mua lại + Hàng đợi đơn.
 * @param {object} o
 * @param {object} o.store kho chống trùng (createJsonStore khi thử, kho CSDL bảng pay_idem khi chạy thật)
 * @param {object} [o.env] biến môi trường (thường là process.env) – đọc các biến POLOME_PAY_*
 * @param {object} [o.config] ghi đè cấu hình (bản thử truyền ngân hàng giả ở đây)
 * @param {object} o.hooks { createOrder, getOrder, getProduct, listOrdersByUser?, findOrderByClientId?, notifyShop? } – xem service.js
 * @param {() => number} [o.now]
 */
export function createMuaNhanh({ store, env = {}, config: overrides = {}, hooks = {}, now } = {}) {
  const { config, warnings } = loadConfig(env, overrides);
  warnings.forEach((w) => console.warn('[mua-nhanh] ' + w));
  const service = createPayService({ store, config, hooks, now });
  return {
    service,
    config,
    warnings,
    /** Router Express: app.use(pay.router({ express, hooks: { getCurrentUser } })) – gắn TRƯỚC route 404. */
    router: (r) => createPayRouter({ ...r, service }),
    placeOrder: service.placeOrder,
    payInfo: service.payInfo,
    lastOrder: service.lastOrder,
    /** Chạy nền mỗi ngày: dọn bảng chống trùng. */
    runScheduled: () => service.runScheduled(),
  };
}

export { createPayService, HttpError, createRateLimiter, lookupUrl } from './service.js';
export { createPayRouter } from './express-router.js';
export { createJsonStore } from './store-json.js';
export { buildRoutes, matchRoute, runRoute, clientIp, API } from './routes.js';
export { loadConfig, publicConfig, ENV_VARS, DEFAULT_CONFIG } from './config.js';
export * from '../public/lib/vietqr.js';
export { PROVINCES, normPhone, phoneOk, guessProvince, validateCustomer, cleanItems, buildOrderBody, clientIdOk } from '../public/lib/quick-buy.js';
export { mergeIntoCart, lastOrderFromHistory } from '../public/lib/reorder.js';
