// CẤU HÌNH CỦA GÓI 16 (thuần). Gói KHÔNG có bí mật. Bảng hạng (mốc, %) KHÔNG nằm ở đây: đọc từ gói 09 (settings.tiers).
import { cut } from './util.js';

/**
 * Trạng thái đơn KHÔNG tính vào tổng chi tiêu. HCK tinhChiTieu (tools/apps-script.gs): bỏ đơn có trạng thái chứa "huỷ" hoặc "hoàn"
 * (/huỷ|huy|hoàn|hoan/i) và bỏ dòng "gọi lại" (yêu cầu gọi lại, không phải đơn). So sánh sau khi bỏ dấu, viết thường.
 */
export const DEFAULT_EXCLUDE = ['huy', 'hoan', 'cancel', 'return', 'refund', 'goi lai', 'callback'];

export const DEFAULTS = Object.freeze({
  cacheSeconds: 300,        // giữ tổng chi tiêu trong bộ nhớ 5 phút; đặt đơn / đổi trạng thái thì xoá ngay
  cacheMax: 5000,           // tối đa 5.000 SĐT trong bộ nhớ tạm
  excludeStatuses: DEFAULT_EXCLUDE,
  requireOtp: false,        // true = chỉ tài khoản đã xác thực SĐT bằng OTP (gói 06) mới được ưu đãi hạng
});

/**
 * Đọc biến môi trường (không có bí mật – chỉ lựa chọn của shop). Thiếu / sai → mặc định.
 *   POLOME_HQ_CACHE_SECONDS     số giây giữ tổng chi tiêu trong bộ nhớ (0 = không giữ, tính lại mỗi lần)
 *   POLOME_HQ_EXCLUDE_STATUSES  danh sách chữ (cách nhau dấu phẩy) – trạng thái đơn chứa chữ này thì không tính chi tiêu
 *   POLOME_HQ_REQUIRE_OTP       1 = chỉ tài khoản đã xác thực SĐT bằng OTP mới được giảm theo hạng
 */
export function configFromEnv(env = process.env) {
  const n = Number(env.POLOME_HQ_CACHE_SECONDS);
  const list = String(env.POLOME_HQ_EXCLUDE_STATUSES || '').split(',').map((x) => cut(x, 40)).filter(Boolean);
  return {
    cacheSeconds: env.POLOME_HQ_CACHE_SECONDS !== undefined && env.POLOME_HQ_CACHE_SECONDS !== '' && Number.isFinite(n) && n >= 0 ? Math.min(Math.round(n), 86400) : DEFAULTS.cacheSeconds,
    excludeStatuses: list.length ? list : DEFAULTS.excludeStatuses,
    requireOtp: ['1', 'true', 'yes', 'on'].includes(String(env.POLOME_HQ_REQUIRE_OTP || '').trim().toLowerCase()),
  };
}
