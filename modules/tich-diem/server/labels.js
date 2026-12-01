// Mã trạng thái (lưu trong dữ liệu, tiếng Anh như shop cũ) và nhãn tiếng Việt (hiển thị, xuất CSV).

/** Trạng thái voucher – y như shop cũ: AVAILABLE → RESERVED → USED; EXPIRED / REVOKED không bao giờ tự quay lại. */
export const VC = { AVAILABLE: 'AVAILABLE', RESERVED: 'RESERVED', USED: 'USED', EXPIRED: 'EXPIRED', REVOKED: 'REVOKED' };
export const VC_LABEL = { AVAILABLE: 'Chưa dùng', RESERVED: 'Đang giữ', USED: 'Đã dùng', EXPIRED: 'Hết hạn', REVOKED: 'Đã thu hồi' };

/** Nguồn voucher điểm danh. */
export const VC_SOURCE = { DOUBLE_DATE: 'Ngày đôi', STREAK_10: 'Chuỗi 10 ngày', STREAK_20: 'Chuỗi 20 ngày', STREAK_30: 'Chuỗi 30 ngày' };
export const STREAKS = [10, 20, 30];

/** Sự kiện trong lịch sử voucher. */
export const VC_EVENT_LABEL = { ISSUED: 'Cấp', RESERVED: 'Giữ cho đơn', USED: 'Đã dùng', RELEASED: 'Trả lại', RESTORED: 'Hoàn lại', EXPIRED: 'Hết hạn', REVOKED: 'Thu hồi' };

/** Loại giao dịch trong sổ điểm (sổ cái: số dư = tổng cột điểm). */
export const LEDGER = { EARN: 'EARN', SPEND: 'SPEND', REFUND: 'REFUND', REVERSE: 'REVERSE', ADJUSTMENT: 'ADJUSTMENT' };
export const LEDGER_LABEL = { EARN: 'Nhận điểm', SPEND: 'Dùng điểm', REFUND: 'Hoàn điểm', REVERSE: 'Thu hồi', ADJUSTMENT: 'Điều chỉnh' };
export const LEDGER_REF_LABEL = { CHECKIN: 'Điểm danh', ORDER: 'Đơn hàng', ADMIN: 'Quản trị' };

/** Quan hệ giới thiệu. */
export const REF = { LINKED: 'linked', PENDING: 'pending', REWARDED: 'rewarded', REVOKED: 'revoked' };
export const REF_LABEL = { linked: 'Đã liên kết', pending: 'Chờ giao', rewarded: 'Đã thưởng', revoked: 'Đã thu hồi' };

/** Giữ chỗ ưu đãi của 1 đơn (điểm, giảm giới thiệu, voucher). */
export const HOLD = { HELD: 'held', USED: 'used', RELEASED: 'released', REFUNDED: 'refunded' };
export const HOLD_LABEL = { held: 'Đang giữ', used: 'Đã dùng', released: 'Đã trả lại', refunded: 'Đã hoàn điểm' };

/** Trạng thái đơn mà Polome báo cho gói (hook orderStatusChanged). */
export const ORDER_STATUSES = ['confirmed', 'delivered', 'cancelled', 'returned'];

export const CHECKIN_SOURCE_LABEL = { login: 'Đăng nhập', button: 'Bấm điểm danh' };

/** Quyền quản trị – cùng tên với shop cũ để chủ shop quen tay. */
export const PERMS = {
  REF_VIEW: 'referral.view', REF_UPDATE: 'referral.update', REF_EXPORT: 'referral.export',
  PTS_VIEW: 'points.view', PTS_ADJUST: 'points.adjust', PTS_EXPORT: 'points.export',
  REFSET_VIEW: 'referral_settings.view', REFSET_UPDATE: 'referral_settings.update',
  LOY_VIEW: 'loyalty.view', LOY_UPDATE: 'loyalty.update',
};
export const PERM_LABEL = {
  'referral.view': 'Xem giới thiệu', 'referral.update': 'Xử lý giới thiệu / điểm', 'referral.export': 'Xuất báo cáo giới thiệu',
  'points.view': 'Xem ví điểm', 'points.adjust': 'Cộng / trừ điểm', 'points.export': 'Xuất báo cáo điểm',
  'referral_settings.view': 'Xem cấu hình giới thiệu', 'referral_settings.update': 'Sửa cấu hình giới thiệu',
  'loyalty.view': 'Xem điểm danh, voucher đã cấp, thống kê', 'loyalty.update': 'Sửa cấu hình điểm danh, thu hồi voucher',
};
