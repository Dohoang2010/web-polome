// TỔNG QUAN DOANH THU – chép luật từ HCK `apiThongKe` (tools/apps-script.gs) và biểu đồ của js/admin/m-dashboard.js.
// Thuần: nhận danh sách đơn đã chuẩn hoá (orders.js), không đọc/ghi gì.
import { addDays, daysBetween, vnDayKey, vnHour, toMs, changePct } from './util.js';
import { counts } from './orders.js';
import { isExcluded, statusLabel } from './statuses.js';

export const TOP_PRODUCTS = 12;     // HCK: topSP 12 dòng
export const RECENT_ORDERS = 15;    // HCK: donMoi 15 đơn
export const LOW_STOCK = 5;         // HCK: "Sắp hết hàng" khi còn ≤ 5

/**
 * @param {import('./orders.js').Order[]} orders toàn bộ đơn (cần cả đơn trước kỳ để biết khách mới)
 * @param {{start:number, end:number, from:string, to:string, days:number}} range
 * @param {{products?:Array, accounts?:Array}} [extra] sản phẩm (đếm sắp hết hàng), tài khoản khách (đếm đăng ký mới)
 */
export function computeOverview(orders, range, extra = {}) {
  const r = { from: range.from, to: range.to, days: range.days,
    revenue: 0, orders: 0, aov: 0, buyers: 0, newBuyers: 0, cancelled: 0, cancelledAmount: 0, callbacks: 0, giftOrders: 0,
    byHour: Array(24).fill(0), byDay: {}, topProducts: [], recent: [] };
  const buyers = new Set(), before = new Set(), products = new Map(), recent = [];
  for (const o of orders) {
    const t = o.createdAt; if (!Number.isFinite(t)) continue;
    if (t < range.start) { if (o.customer.phone && !o.isCallback) before.add(o.customer.phone); continue; }   // khách đã từng đặt trước kỳ
    if (t >= range.end) continue;
    if (o.isCallback) { r.callbacks++; continue; }
    recent.push(o);
    if (isExcluded(o.status)) { r.cancelled++; r.cancelledAmount += o.total; continue; }
    r.revenue += o.total; r.orders++; if (o.hasGift) r.giftOrders++;
    if (o.customer.phone) buyers.add(o.customer.phone);
    const k = vnDayKey(t); const d = r.byDay[k] || (r.byDay[k] = { day: k, revenue: 0, orders: 0 }); d.revenue += o.total; d.orders++;
    r.byHour[vnHour(t)]++;
    for (const it of o.items) {
      const id = it.productId || it.name; if (!id) continue;
      const p = products.get(id) || { id, name: it.name || id, qty: 0, orders: 0, revenue: 0 };
      p.qty += it.qty; p.orders++; p.revenue += it.qty * it.price; products.set(id, p);
    }
  }
  r.buyers = buyers.size;
  for (const p of buyers) if (!before.has(p)) r.newBuyers++;
  r.aov = r.orders ? Math.round(r.revenue / r.orders) : 0;
  r.topProducts = [...products.values()].sort((a, b) => b.qty - a.qty || b.revenue - a.revenue).slice(0, TOP_PRODUCTS);
  r.recent = recent.sort((a, b) => b.createdAt - a.createdAt).slice(0, RECENT_ORDERS).map((o) => ({
    code: o.code, createdAt: o.createdAt, name: o.customer.name, phone: o.customer.phone, total: o.total, status: o.status, statusLabel: statusLabel(o.status) }));
  r.series = fillSeries(Object.values(r.byDay), range.from, range.to);
  delete r.byDay;
  r.busiestHour = r.byHour.some(Boolean) ? r.byHour.indexOf(Math.max(...r.byHour)) : null;
  if (extra.accounts) r.newAccounts = extra.accounts.filter((a) => { const t = toMs(a.createdAt); return t >= range.start && t < range.end; }).length;
  if (extra.products) {
    const shown = extra.products.filter((p) => !p.hidden);
    r.productsActive = shown.length; r.productsHidden = extra.products.length - shown.length;
    r.lowStock = shown.filter((p) => p.stock != null && Number(p.stock) <= LOW_STOCK)
      .map((p) => ({ id: p.id, name: p.name, stock: Number(p.stock) })).sort((a, b) => a.stock - b.stock);
  }
  return r;
}

/**
 * Điền đủ mọi ngày (ngày không có đơn = 0) rồi gộp theo độ dài kỳ – HCK `dayDu`:
 * tới 62 ngày theo ngày, tới 200 ngày theo tuần (7 ngày tính từ ngày đầu kỳ), dài hơn theo tháng.
 * @returns {{unit:'day'|'week'|'month', points:Array<{key:string, from:string, to:string, revenue:number, orders:number}>}}
 */
export function fillSeries(days, from, to) {
  const map = new Map(days.map((d) => [d.day, d]));
  const n = daysBetween(from, to); const all = [];
  for (let i = 0; i < n; i++) { const k = addDays(from, i); const d = map.get(k); all.push({ key: k, from: k, to: k, revenue: d ? d.revenue : 0, orders: d ? d.orders : 0 }); }
  const unit = n <= 62 ? 'day' : n <= 200 ? 'week' : 'month';
  if (unit === 'day') return { unit, points: all };
  const groups = [];
  all.forEach((x, i) => {
    const k = unit === 'week' ? String(Math.floor(i / 7)) : x.key.slice(0, 7);
    let g = groups[groups.length - 1];
    if (!g || g.k !== k) { g = { k, key: unit === 'month' ? x.key.slice(0, 7) : x.key, from: x.key, to: x.key, revenue: 0, orders: 0 }; groups.push(g); }
    g.to = x.key; g.revenue += x.revenue; g.orders += x.orders;
  });
  return { unit, points: groups.map(({ k, ...g }) => g) };
}

/** So với kỳ trước: % thay đổi của các số chính (null = kỳ trước bằng 0). */
export function compare(cur, prev) {
  const keys = ['revenue', 'orders', 'aov', 'buyers', 'newBuyers', 'cancelled'];
  const out = { from: prev.from, to: prev.to };
  for (const k of keys) out[k] = { prev: prev[k], pct: changePct(cur[k], prev[k]) };
  return out;
}

/** Câu tóm tắt giờ đông đơn (HCK `gioCao`): 3 giờ nhiều đơn nhất. */
export function peakHours(byHour) {
  return byHour.map((v, h) => ({ h, v })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v || a.h - b.h).slice(0, 3);
}

/** Dùng lại ở các bảng khác: đơn được tính doanh thu trong khoảng. */
export const countedInRange = (orders, range) => orders.filter((o) => counts(o) && o.createdAt >= range.start && o.createdAt < range.end);
