// ĐƠN HÀNG – chuẩn hoá đơn của Polome, lọc, tìm, xuất CSV (thuần, không I/O).
import { cut, int, normPhone, toMs, fold, vnDateTime } from './util.js';
import { mapHostStatus, isExcluded, statusLabel } from './statuses.js';

/**
 * Đơn chuẩn của gói. Hook `listOrders` của Polome nên trả đúng dạng này; trường thiếu được đoán từ tên hay gặp.
 * @typedef {object} Order
 * @property {string} code mã đơn
 * @property {number} createdAt thời điểm đặt (ms)
 * @property {string} status mã trạng thái (xem statuses.js)
 * @property {{name:string, phone:string, email:string, userId:string}} customer
 * @property {string} address
 * @property {Array<{productId:string, name:string, qty:number, price:number}>} items
 * @property {number} subtotal tiền hàng trước giảm
 * @property {number} discount tiền giảm
 * @property {number} shipping phí ship
 * @property {number} total khách phải trả
 * @property {string} payment 'COD'…
 * @property {string} coupon mã giảm giá đã dùng
 * @property {string[]} promotions tên chương trình / ưu đãi khác đã áp (quà tặng, giảm theo hạng…)
 * @property {string} note ghi chú của khách
 * @property {boolean} isCallback yêu cầu "gọi lại cho tôi" (không phải đơn mua – HCK loại khỏi doanh thu)
 */
export function normalizeOrder(o) {
  const x = o || {};
  const c = x.customer || {};
  const items = (Array.isArray(x.items) ? x.items : []).slice(0, 100).map((it) => ({
    productId: cut(it.productId ?? it.product_id ?? it.id, 60),
    name: cut(it.name ?? it.productName ?? it.title, 200),
    qty: Math.max(1, int(it.qty ?? it.quantity ?? 1)),
    price: Math.max(0, int(it.price ?? it.unitPrice ?? 0)),
  }));
  const subtotal = int(x.subtotal ?? x.goodsTotal ?? items.reduce((s, it) => s + it.qty * it.price, 0));
  const shipping = int(x.shipping ?? x.shippingFee ?? x.ship ?? 0);
  const discount = int(x.discount ?? x.discountTotal ?? 0);
  const total = int(x.total ?? x.grandTotal ?? (subtotal - discount + shipping));
  return {
    code: cut(x.code ?? x.orderCode ?? x.id, 40),
    createdAt: toMs(x.createdAt ?? x.created_at ?? x.date),
    status: mapHostStatus(x.status),
    customer: {
      name: cut(c.name ?? x.customerName ?? x.name, 100),
      phone: normPhone(c.phone ?? x.phone),
      email: cut(c.email ?? x.email, 120),
      userId: cut(c.userId ?? c.id ?? x.userId, 60),
    },
    address: cut(x.address ?? c.address, 300),
    items, subtotal, discount, shipping, total,
    payment: cut(x.payment ?? x.paymentMethod ?? 'COD', 40),
    coupon: cut(x.coupon ?? x.couponCode, 40),
    promotions: (Array.isArray(x.promotions) ? x.promotions : []).map((p) => cut(p, 60)).filter(Boolean).slice(0, 10),
    note: cut(x.note, 500),
    isCallback: !!(x.isCallback || x.type === 'callback'),
    hasGift: !!x.hasGift,
  };
}

/** Đơn có tính vào doanh thu / chi tiêu không (HCK: bỏ yêu cầu gọi lại và đơn huỷ / hoàn). */
export const counts = (o) => !o.isCallback && !isExcluded(o.status);

/**
 * Lọc danh sách đơn cho trang Đơn hàng.
 * @param {Order[]} list
 * @param {{start?:number, end?:number, status?:string, q?:string}} f end là mốc loại trừ
 */
export function filterOrders(list, f = {}) {
  const q = fold(f.q || '').trim();
  const qDigits = q.replace(/\D/g, '');
  return list.filter((o) => {
    if (o.isCallback) return false;
    if (f.start != null && !(o.createdAt >= f.start)) return false;
    if (f.end != null && !(o.createdAt < f.end)) return false;
    if (f.status && o.status !== f.status) return false;
    if (q) {
      const hay = fold(`${o.code} ${o.customer.name} ${o.customer.email} ${o.address}`);
      if (!hay.includes(q) && !(qDigits.length >= 3 && o.customer.phone.includes(qDigits))) return false;
    }
    return true;
  }).sort((a, b) => b.createdAt - a.createdAt);
}

/** Số đơn theo trạng thái + doanh thu (trừ huỷ / hoàn) của một danh sách. */
export function summarize(list) {
  const byStatus = {}; let revenue = 0;
  for (const o of list) { byStatus[o.status] = (byStatus[o.status] || 0) + 1; if (counts(o)) revenue += o.total; }
  return { count: list.length, revenue, byStatus };
}

/** Các dòng CSV đơn hàng (HCK `xuat` ở m-orders.js, thêm vài cột). */
export function ordersCsvRows(list) {
  const head = ['Mã đơn', 'Thời gian', 'Khách', 'Điện thoại', 'Email', 'Địa chỉ', 'Sản phẩm', 'Tiền hàng', 'Giảm', 'Ship', 'Tổng', 'Thanh toán', 'Mã giảm giá', 'Ghi chú', 'Trạng thái'];
  const rows = list.map((o) => [o.code, vnDateTime(o.createdAt), o.customer.name, o.customer.phone, o.customer.email, o.address,
    o.items.map((it) => `${it.name} × ${it.qty}`).join(' | '), o.subtotal, o.discount, o.shipping, o.total, o.payment, o.coupon, o.note, statusLabel(o.status)]);
  return [head, ...rows];
}
