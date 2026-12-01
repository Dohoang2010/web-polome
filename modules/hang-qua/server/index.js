// Cửa vào của gói 16 "Hạng khách & quà tặng". Dev Polome chỉ cần import file này.
import { createHangQuaService } from './service.js';
import { createHangQuaRouter } from './express-router.js';

/**
 * @param {object} o
 * @param {object} o.hooks { listOrders, getTierSettings, quote?, isPhoneVerified? } – xem service.js
 * @param {object} [o.config] configFromEnv() + { loginUrl?, otpUrl? }
 * @param {() => number} [o.now]
 */
export function createHangQua(o) {
  const service = createHangQuaService(o);
  return {
    service,
    /** app.use(hq.router({ express, hooks: { getCurrentUser } })) */
    router: (r) => createHangQuaRouter({ ...r, service }),
    /** Hook cho gói 09: createPromo({ hooks: { customerInfo: hq.customerInfo } }) */
    customerInfo: (phone, user) => service.customerInfo(phone, user),
    /** HTML khối "Hạng của bạn" để in thẳng vào trang /tai-khoan render phía máy chủ. */
    accountBlockHtml: (user) => service.accountBlockHtml(user),
    /** Gọi sau khi lưu đơn mới và ở MỌI chỗ đổi trạng thái đơn: hq.orderChanged({ phone }). */
    orderChanged: (order) => service.orderChanged(order),
  };
}

export { createHangQuaService } from './service.js';
export { createHangQuaRouter } from './express-router.js';
export { buildRoutes, matchRoute, runRoute, API } from './routes.js';
export { spendFromOrders, isCountedOrder, tierProgress, verification, tierCouponNote } from './tier.js';
export { giftView, orderGiftText } from './gift-view.js';
export { renderTierBlock, renderCartBox } from './render.js';
export { configFromEnv, DEFAULTS, DEFAULT_EXCLUDE } from './config.js';
