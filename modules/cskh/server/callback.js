// LUẬT "GỌI LẠI CHO TÔI" – hàm thuần (HCK js/app.js openCallback + doPost type 'callback').
// HCK: chỉ cần SĐT (10 số, bắt đầu bằng 0), kèm sản phẩm đang xem nếu có; báo shop qua email + Zalo bot; không tạo hồ sơ khách.
import { CALLBACK_STATUS } from './config.js';
import { cleanPage } from './chat.js';
import { cut, normPhone, phoneOk } from './util.js';
import { productIdOk } from './reviews.js';

/** Kiểm tra form: chỉ SĐT là bắt buộc. */
export function validateCallback(body) {
  const phone = normPhone(body?.phone);
  if (!phoneOk(phone)) return { ok: false, msg: 'Số điện thoại chưa đúng (10 số, bắt đầu bằng 0)' };
  const productId = productIdOk(body?.productId) ? String(body.productId) : '';
  return { ok: true, value: { phone, productId, page: cleanPage(body?.page) } };
}

/** Đổi trạng thái hợp lệ không (mọi trạng thái đổi qua lại được, trừ giữ nguyên). */
export const statusOk = (s) => CALLBACK_STATUS.includes(String(s));

/** Yêu cầu còn mở (chưa xử lý xong) – dùng để không tạo trùng khi khách bấm nhiều lần. */
export const isOpen = (c) => c.status === 'new' || c.status === 'no_answer';

/** Bản gửi cho trang quản trị. */
export function callbackRow(c) {
  return { id: c.id, phone: c.phone, productId: c.productId || '', productName: c.productName || '', page: c.page || '',
    status: c.status, note: c.note || '', createdAt: c.createdAt, updatedAt: c.updatedAt || c.createdAt,
    handledBy: c.handledBy || '', userId: c.userId ?? null, consentVersion: c.consentVersion || '', repeat: c.repeat || 0 };
}

export const noteClean = (s) => cut(s, 500);
