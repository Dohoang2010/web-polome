// Cửa vào của gói "Điểm danh, ví voucher, giới thiệu bạn bè, ví điểm". Dev Polome chỉ cần import file này.
import { createLoyaltyService } from './service.js';
import { createLoyaltyRouter } from './express-router.js';

const safe = (name, fn) => async (...a) => {
  try { return await fn(...a); } catch (e) { console.error('[tich-diem] ' + name, e && e.message); return { ok: false, code: 'ERROR', msg: 'Chưa xử lý được ưu đãi, thử lại sau.' }; }
};

/**
 * Đọc cấu hình triển khai từ biến môi trường POLOME_LOYAL_* (không có bí mật nào – xem .env.example).
 * @returns {{siteUrl:string, shopName:string, referralLandingPath:string}}
 */
export function configFromEnv(env = process.env) {
  return {
    siteUrl: String(env.POLOME_LOYAL_SITE_URL || '').replace(/\/+$/, ''),
    shopName: env.POLOME_LOYAL_SHOP_NAME || 'Polome',
    referralLandingPath: env.POLOME_LOYAL_REF_LANDING || '/',
  };
}

/**
 * Tạo module.
 * @param {object} o
 * @param {object} o.store kho dữ liệu (createJsonStore(...) khi thử, kho PostgreSQL khi chạy thật)
 * @param {string} [o.siteUrl] gốc web (POLOME_LOYAL_SITE_URL), vd 'https://polome.vn'
 * @param {string} [o.shopName]
 * @param {string} [o.referralLandingPath] trang đích link giới thiệu, mặc định '/'
 * @param {object} o.hooks { findCustomer, customerNames?, listProducts?, sendEmail?, notifyShop? }
 * @param {() => number} [o.now]
 */
export function createLoyalty(o) {
  const service = createLoyaltyService(o);
  return {
    service,
    /** Router Express: app.use(loyal.router({ express, hooks: { getCurrentUser, isAdmin, can?, adminName? } })) */
    router: (r) => createLoyaltyRouter({ ...r, service }),

    /** Sau khi khách đăng nhập thành công: tự điểm danh (nếu bật). Không bao giờ ném lỗi. Trả kết quả để hiện thông báo, hoặc null. */
    afterLogin: (user) => service.afterLogin(user),
    /** Sau khi tạo tài khoản mới có mã giới thiệu (ô nhập hoặc ?ref= đã nhớ). Không ném lỗi. */
    afterSignup: (user, ref) => service.linkOnSignup(user && user.phone, ref),

    /** Thanh toán – xem trước ưu đãi (không ghi): gọi trong /api/quote. */
    quote: safe('quote', (user, input) => service.quote(user, input)),
    /** Thanh toán – giữ chỗ ưu đãi trong POST /api/orders, TRƯỚC khi lưu đơn. Trả số tiền giảm để trừ vào đơn. */
    reserve: safe('reserve', (user, input) => service.reserve(user, input)),
    /** HOOK 1 – ngay sau khi lưu đơn thành công. */
    orderCreated: safe('orderCreated', (code) => service.orderCreated(code)),
    /** Lưu đơn thất bại sau khi đã reserve: trả lại ngay điểm / voucher / ưu đãi giới thiệu. */
    release: safe('release', (code, reason) => service.release(code, reason)),
    /** HOOK 2 – mỗi khi trạng thái đơn đổi: 'confirmed' | 'delivered' | 'cancelled' | 'returned'. opt.finalTotal khi hoàn một phần. */
    orderStatusChanged: safe('orderStatusChanged', (code, status, opt) => service.orderStatusChanged(code, status, opt)),
    /** Kiểm tra voucher cho giỏ (dùng được ở bất kỳ đâu trong checkout của Polome). */
    validateVoucher: (user, input) => service.validateVoucher(user, input),
    /** Chạy nền mỗi 30 phút, MỘT tiến trình. */
    runScheduled: () => service.runScheduled(),
  };
}

export { createLoyaltyService } from './service.js';
export { createLoyaltyRouter, PAGES, ADMIN_PAGE, ASSETS } from './express-router.js';
export { createJsonStore } from './store-json.js';
export { buildRoutes, matchRoute, runRoute, API } from './routes.js';
export { DEFAULT_CHECKIN, DEFAULT_REFERRAL, normalizeCheckinConfig, normalizeReferralConfig } from './config.js';
export * from './checkin.js';
export * from './voucher.js';
export * from './points.js';
export * from './referral.js';
export * from './labels.js';
