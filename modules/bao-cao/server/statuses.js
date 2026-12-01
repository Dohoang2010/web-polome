// TRẠNG THÁI ĐƠN – chép từ HCK (tools/apps-script.gs: TRANG_THAI, LUONG, ttTuCRM; js/admin/m-orders.js).
// Gói dùng mã tiếng Anh ngắn bên trong; nhãn tiếng Việt giữ đúng chữ của HCK.

export const STATUS = Object.freeze({
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  preparing: 'Đang chuẩn bị',
  shipping: 'Đang giao',
  delivered: 'Đã giao',
  cancelled: 'Đã huỷ',
  return_requested: 'Yêu cầu hoàn hàng',
  returned: 'Đã hoàn hàng',
});
export const STATUS_KEYS = Object.freeze(Object.keys(STATUS));
/** Thanh tiến trình ở trang chi tiết đơn (HCK `LUONG` phía giao diện). */
export const MAIN_FLOW = Object.freeze(['pending', 'confirmed', 'preparing', 'shipping', 'delivered']);

/**
 * Bước tiếp theo GỢI Ý cho từng trạng thái (nút ở trang chi tiết). Như HCK: quản trị vẫn chọn được mọi trạng thái
 * (để sửa khi bấm nhầm), danh sách này chỉ để hiện nút nhanh.
 */
export const NEXT = Object.freeze({
  pending: ['confirmed', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['shipping', 'cancelled'],
  shipping: ['delivered', 'return_requested'],
  delivered: ['return_requested'],
  return_requested: ['returned', 'delivered'],
  cancelled: ['pending'],   // khôi phục đơn huỷ nhầm
  returned: ['delivered'],  // khôi phục khi đánh dấu hoàn nhầm
});

/**
 * Đơn KHÔNG tính doanh thu, không tính vào tổng chi tiêu / hạng của khách.
 * HCK lọc bằng regex /huỷ|huy|hoàn|hoan/ trên tên trạng thái, nên cả "Yêu cầu hoàn hàng" cũng bị loại. Giữ nguyên luật đó.
 */
export const EXCLUDED = Object.freeze(['cancelled', 'return_requested', 'returned']);
export const isExcluded = (status) => EXCLUDED.includes(status);
export const isValidStatus = (s) => STATUS_KEYS.includes(s);
export const statusLabel = (s) => STATUS[s] || String(s || '');
export const nextOf = (s) => NEXT[s] || [];

/**
 * Quy chữ trạng thái bất kỳ (của Polome, tiếng Việt hoặc tiếng Anh) về mã của gói. Theo HCK `ttTuCRM` + thứ tự kiểm tra của nó.
 * Không nhận ra → 'pending' (HCK `chuanTT`: ô trống = Chờ xác nhận) – dev Polome nên truyền mã chuẩn để khỏi đoán.
 */
export function mapHostStatus(raw) {
  const t = String(raw ?? '').toLowerCase().trim();
  if (!t) return 'pending';
  if (STATUS_KEYS.includes(t)) return t;
  if (/huỷ|hủy|\bhuy\b|cancel/.test(t)) return 'cancelled';   // không dùng "huy" trần: "chuyển" có chứa "huy"
  if (/yêu cầu hoàn|yeu cau hoan|return_requested|return requested|refund requested/.test(t)) return 'return_requested';
  if (/đã hoàn hàng|hoàn hàng thành công|đã trả hàng|returned|refunded/.test(t)) return 'returned';
  if (/hoàn tất|thành công|đã giao|giao xong|đã nhận|success|delivered|completed|done/.test(t)) return 'delivered';
  if (/hoàn|trả hàng|return/.test(t)) return 'return_requested';
  if (/đang giao|vận chuyển|đang chuyển|đã gửi|bàn giao|shipping|shipped|in transit|giao hàng/.test(t)) return 'shipping';
  if (/đóng gói|chuẩn bị|đang xử lý|đã xử lý|chờ lấy|chờ giao|packing|processing|preparing/.test(t)) return 'preparing';
  if (/chờ xác nhận|^chờ|mới|tiếp nhận|new|pending/.test(t)) return 'pending';
  if (/xác nhận|confirmed/.test(t)) return 'confirmed';
  return 'pending';
}
