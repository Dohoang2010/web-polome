// Mã trạng thái (lưu trong dữ liệu) và nhãn tiếng Việt (hiển thị, xuất CSV).
// Nhãn giống hệ thống cũ của Hương Chất Kids để chủ shop quen tay.

export const PARTNER_STATUS = { PENDING: 'pending', APPROVED: 'approved', REJECTED: 'rejected', LOCKED: 'locked' };
export const PARTNER_STATUS_LABEL = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối', locked: 'Đã khoá' };

export const ORDER_STATUS = { PENDING: 'pending', DELIVERED: 'delivered', CANCELLED: 'cancelled', RETURNED: 'returned', NOT_COUNTED: 'not_counted' };
export const ORDER_STATUS_LABEL = { pending: 'Chờ giao', delivered: 'Đã giao', cancelled: 'Đã huỷ', returned: 'Hoàn hàng', not_counted: 'Không tính' };

/** Nguồn đơn. `self` = đối tác tự mua (không tính hoa hồng). */
export const SOURCES = ['link', 'other_device', 'zalo', 'manual', 'self'];
export const SOURCE_LABEL = { link: 'Qua link', other_device: 'Qua link – khác máy', zalo: 'Zalo có mã đối tác', manual: 'Gán tay', self: 'Tự mua' };

export const PERIOD_STATUS = { UNPAID: 'unpaid', PAID: 'paid' };
export const PERIOD_STATUS_LABEL = { unpaid: 'Chờ trả', paid: 'Đã trả' };

/** Hình thức nhận thu nhập (quyết định có khấu trừ thuế TNCN hay không). */
export const TAX_TYPES = ['individual', 'commit08', 'business'];
export const TAX_TYPE_LABEL = {
  individual: 'Cá nhân – khấu trừ thuế TNCN',
  commit08: 'Cá nhân đã nộp cam kết 08/CK-TNCN',
  business: 'Doanh nghiệp / hộ kinh doanh (xuất hoá đơn)',
};

export const CAMPAIGN_STATUS = { RUNNING: 'running', STOPPED: 'stopped' };

/** Quyền quản trị (giống HCK: xem / cập nhật / cấu hình / thanh toán). */
export const PERMS = { VIEW: 'affiliate.view', UPDATE: 'affiliate.update', SETTINGS: 'affiliate.settings', PAY: 'affiliate.pay' };
