// Mua lại đơn cũ bằng 1 chạm – logic thuần.
// Chuyển từ HCK (dải "Mua lại đơn gần nhất" ở trang chủ và trang tài khoản, khoá mc_last_order, nút data-reorder:
// bỏ từng món vào giỏ rồi chuyển sang trang thanh toán). Polome: giỏ ở localStorage "cart" dạng [{id, v, q}].
import { cleanItems } from './quick-buy.js';

export const LAST_ORDER_KEY = 'pl_last_order';

/** Bản tóm tắt đơn để lưu trên máy (không lưu địa chỉ / SĐT – đã có ở khoá "ship" của Polome). */
export function snapshotOrder({ code, at, total, items, names }) {
  const list = (Array.isArray(items) ? items : []).map((x, i) => ({ c: cleanItems([x])[0], name: (x && x.name) || (names && names[i]) || '' }))
    .filter((x) => x.c).slice(0, 50).map((x) => ({ ...x.c, name: String(x.name).slice(0, 120) }));
  return { code: String(code || ''), at: Number(at) || Date.now(), total: Math.round(Number(total) || 0), items: list };
}

/** Đơn mới hơn giữa bản lưu trên máy và bản máy chủ trả (khách đăng nhập). */
export function pickLatest(...orders) {
  return orders.filter((o) => o && Array.isArray(o.items) && o.items.length).sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0))[0] || null;
}

/**
 * Bỏ các món của đơn cũ vào giỏ hiện tại (cộng dồn món trùng, tối đa 99). Máy chủ Polome (/api/quote) sẽ tự bỏ món hết hàng
 * và hạ số lượng vượt tồn khi khách mở trang thanh toán.
 * @param {Array<{id,v,q}>} cart giỏ hiện tại
 * @param {{items:Array}} order
 * @returns {Array<{id,v,q}>}
 */
export function mergeIntoCart(cart, order) {
  const out = cleanItems(cart).map((x) => ({ ...x }));
  for (const it of cleanItems(order && order.items)) {
    const f = out.find((x) => x.id === it.id && x.v === it.v);
    if (f) f.q = Math.min(99, f.q + it.q); else out.push({ id: it.id, v: it.v, q: it.q });
  }
  return out;
}

/** "Bò khô 200g ×2 và 1 món khác" */
export function summary(order) {
  const items = (order && order.items) || []; if (!items.length) return '';
  const first = items[0]; const more = items.length - 1;
  return `${first.name || 'Sản phẩm'}${first.q > 1 ? ` ×${first.q}` : ''}${more > 0 ? ` và ${more} món khác` : ''}`;
}

/** Ngày đặt dạng 28/11 (giờ Việt Nam). */
export function shortDate(at) {
  const d = new Date((Number(at) || 0) + 7 * 3600 * 1000);
  return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
}

/**
 * Đơn từ máy chủ (hook listOrdersByUser) → dạng dùng cho dải Mua lại. Bỏ đơn đã huỷ/hoàn, bỏ món không còn bán.
 * @param {Array} orders đơn của khách, bất kỳ thứ tự
 * @param {(id:number)=>({name?:string, hidden?:boolean}|null)} productOf tra sản phẩm
 */
export function lastOrderFromHistory(orders, productOf) {
  const ok = (orders || []).filter((o) => o && !['cancelled', 'returned', 'huy', 'hoan'].includes(String(o.status || '').toLowerCase()))
    .sort((a, b) => (Number(new Date(b.createdAt || b.at)) || 0) - (Number(new Date(a.createdAt || a.at)) || 0));
  for (const o of ok) {
    const items = cleanItems(o.items).map((it) => { const p = productOf(it.id); return p && !p.hidden ? { ...it, name: p.name || '' } : null; }).filter(Boolean);
    if (items.length) return { code: String(o.code || ''), at: Number(new Date(o.createdAt || o.at)) || 0, total: Math.round(Number(o.total) || 0), items };
  }
  return null;
}
