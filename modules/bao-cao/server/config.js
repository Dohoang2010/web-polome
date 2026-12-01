// CẤU HÌNH – đọc từ biến môi trường POLOME_ADMIN_* (xem .env.example). Gói KHÔNG có bí mật nào:
// các biến dưới đây là thông tin của shop (in lên phiếu) và công tắc, đều "không bí mật".
import { normalizeTiers } from './customers.js';

export const PERMS = Object.freeze({
  DASHBOARD: 'dashboard.view',     // Tổng quan + Nguồn khách (HCK: dashboard.view)
  ORDER_VIEW: 'order.view',        // Xem đơn, in phiếu, xuất CSV
  ORDER_UPDATE: 'order.update',    // Đổi trạng thái đơn
  CUSTOMER_VIEW: 'customer.view',  // Xem thành viên, lịch sử mua, xuất CSV
});

const env = (k, d = '') => { const v = process.env['POLOME_ADMIN_' + k]; return v == null || v === '' ? d : String(v).trim(); };
const onOff = (v, d) => (v === '' ? d : !/^(0|off|false|tat|tắt|no)$/i.test(v));

/**
 * Cấu hình mặc định + biến môi trường + `override` (truyền khi gọi createAdminReports).
 * @param {object} [override]
 */
export function loadConfig(override = {}) {
  const o = override || {};
  const shop = {
    name: env('SHOP_NAME', 'Polome'),
    tagline: env('SHOP_TAGLINE', 'Đặc sản ngon – thực phẩm sạch cho cả nhà'),
    hotline: env('SHOP_HOTLINE', ''),
    email: env('SHOP_EMAIL', ''),
    address: env('SHOP_ADDRESS', ''),
    website: env('SHOP_WEBSITE', ''),
    ...(o.shop || {}),
  };
  return {
    shop,
    /** Có nhận sự kiện từ script theo dõi không (tắt: trang Nguồn khách chỉ còn phần đơn). */
    tracking: o.tracking ?? onOff(env('TRACKING', ''), true),
    /** Giữ sự kiện truy cập bao nhiêu ngày (dọn bằng runScheduled). */
    eventRetentionDays: Math.max(30, Math.min(1000, Number(o.eventRetentionDays ?? env('EVENT_RETENTION_DAYS', '400')) || 400)),
    /** Bảng hạng hiển thị (mặc định = HCK). */
    tiers: normalizeTiers(o.tiers),
    /** Đường dẫn trang sản phẩm / thanh toán của Polome (để nhận ra "xem sản phẩm", "mở thanh toán"). */
    paths: { productPrefix: '/san-pham/', checkoutPaths: ['/thanh-toan'], ...(o.paths || {}) },
    /** Đường dẫn trang quản trị của gói và đăng nhập admin của Polome. */
    adminPath: o.adminPath || '/admin/bao-cao',
    adminLoginUrl: o.adminLoginUrl || '/admin/login',
    /** Giới hạn sự kiện mỗi IP mỗi phút (chống spam endpoint công khai). */
    eventRateLimit: Number(o.eventRateLimit) || 120,
  };
}
