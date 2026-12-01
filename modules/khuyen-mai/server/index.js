// Cửa vào của gói. Dev Polome chỉ cần import file này.
import { createPromoService } from './service.js';
import { createPromoRouter } from './express-router.js';

/**
 * Tạo module Khuyến mãi & sự kiện.
 * @param {object} o
 * @param {object} o.store kho dữ liệu (createJsonStore(...) khi thử, kho PostgreSQL khi chạy thật)
 * @param {object} o.hooks { listProducts, customerInfo?, shippingFor? } – xem service.js
 * @param {string} [o.siteUrl] gốc web (biến POLOME_KM_SITE_URL), vd 'https://polome.vn' – dùng cho canonical / og:url
 * @param {string} [o.shopName] mặc định 'Polome'
 * @param {{fee:number, freeshipMin:number}} [o.shipping] phí ship dự phòng khi chưa có hooks.shippingFor
 * @param {() => number} [o.now]
 */
export function createPromo(o) {
  const service = createPromoService(o);
  return {
    service,
    /** Router Express: app.use(km.router({ express, hooks: { getCurrentUser, isAdmin, can?, adminName?, renderPage? } })) */
    router: (r) => createPromoRouter({ ...r, service }),
    /** Thay phần tính tiền trong POST /api/quote: trả đúng dạng Polome đang dùng. */
    quote: (body, user) => service.quotePolome(body, user),
    /** Gọi trong POST /api/orders TRƯỚC khi lưu đơn: tính lại giá + giữ lượt dùng mã. ok:false → báo khách, không lưu đơn. */
    placeOrder: (orderCode, body, user) => service.placeOrder(orderCode, body, user),
    /** Gọi ở MỌI chỗ đổi trạng thái đơn ('cancelled' | 'returned' trả lại lượt dùng mã). Không ném lỗi. */
    orderStatusChanged: (code, status) => service.orderStatusChanged(code, status),
    /** Template trang chủ: { 'data-end': ISO } của đợt flash đang chạy, hoặc null (ẩn đồng hồ). */
    countdownAttr: () => service.countdownAttr(),
    /** Template trang chủ: HTML cả khối flash sale (đã có data-end thật), '' nếu không có đợt nào. */
    flashBlockHtml: () => service.flashBlockHtml(),
    /** Template thẻ / trang sản phẩm: giá hiển thị + giá gạch thật. */
    displayPrices: (ids) => service.prices(Array.isArray(ids) ? ids.join(',') : ids),
    /** sitemap.xml: [{ loc, lastmod }] các trang sự kiện được phép index. */
    sitemap: () => service.sitemap(),
  };
}

export { createPromoService, PERMS, orderSummary, giftOptionMap } from './service.js';
export { createPromoRouter } from './express-router.js';
export { createJsonStore } from './store-json.js';
export { buildRoutes, matchRoute, runRoute } from './routes.js';
export { tinhGio, toPolomeQuote, tierOf, applyCombos } from './pricing.js';
export { applyCoupon, publicCoupons } from './coupon.js';
export { pickGift, activeGifts } from './gift.js';
export { displayPrice, flashActive, flashEndsAt, homeFlash } from './flash.js';
export { renderEventPage, renderFlashBlock, flashCountdownAttr, htmlDocument, eventState, productCard } from './render.js';
export * from './config.js';
