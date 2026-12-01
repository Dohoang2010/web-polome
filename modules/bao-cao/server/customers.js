// THÀNH VIÊN – tổng chi tiêu, số đơn, hạng (chỉ hiển thị), nhóm khách. Chép luật từ HCK
// `tinhChiTieu`, `hangTheoTien`, bảng HANG (tools/apps-script.gs) và nhóm lọc của js/admin/m-customers.js. Thuần, không I/O.
import { normPhone, toMs, fold, vnDateTime, DAY_MS } from './util.js';
import { counts } from './orders.js';
import { statusLabel } from './statuses.js';

/**
 * Bảng hạng mặc định = bảng HCK (ngưỡng theo tổng chi tiêu, đồng). Gói CHỈ HIỂN THỊ hạng, không giảm giá.
 * Chủ shop Polome chưa quyết có dùng hạng hay không (CLAUDE.md mục 6) → truyền `config.tiers` để đổi.
 */
export const DEFAULT_TIERS = Object.freeze([
  { key: 'new', label: 'Khách mới', min: 0 },
  { key: 'silver', label: 'Silver', min: 5000000 },
  { key: 'gold', label: 'Gold', min: 20000000 },
  { key: 'diamond', label: 'Diamond', min: 40000000 },
  { key: 'platinum', label: 'Platinum', min: 100000000 },
]);
export const INACTIVE_DAYS = 90;   // HCK: "Lâu không mua (>90 ngày)"
export const HISTORY_LIMIT = 30;   // HCK: lịch sử 30 đơn gần nhất

/** Kiểm tra / sắp xếp bảng hạng; sai → bảng mặc định. */
export function normalizeTiers(t) {
  if (!Array.isArray(t) || !t.length) return DEFAULT_TIERS;
  const list = t.map((x) => ({ key: String(x.key || '').slice(0, 20), label: String(x.label || x.key || '').slice(0, 40), min: Math.max(0, Math.round(Number(x.min) || 0)) }))
    .filter((x) => x.key).sort((a, b) => a.min - b.min);
  if (!list.length) return DEFAULT_TIERS;
  list[0].min = 0;
  return list;
}

/** Hạng theo tổng chi tiêu (HCK `hangTheoTien`): hạng cao nhất có ngưỡng ≤ số tiền. */
export function tierFor(spent, tiers = DEFAULT_TIERS) {
  let h = tiers[0];
  for (const t of tiers) if ((spent || 0) >= t.min) h = t;
  return h;
}
/** Hạng kế tiếp và số tiền còn thiếu; đã ở hạng cao nhất → null. */
export function nextTier(spent, tiers = DEFAULT_TIERS) {
  const n = tiers.find((t) => t.min > (spent || 0));
  return n ? { ...n, missing: n.min - (spent || 0) } : null;
}

/**
 * Gộp tài khoản Polome với đơn hàng theo SĐT (HCK khoá khách bằng SĐT, nên khách đặt không đăng nhập vẫn có hồ sơ).
 * Tổng chi tiêu / số đơn: bỏ đơn huỷ, hoàn, yêu cầu gọi lại (HCK `tinhChiTieu`).
 */
export function buildCustomers(accounts, orders, tiers = DEFAULT_TIERS) {
  const map = new Map();
  const get = (phone) => map.get(phone) || map.set(phone, { phone, name: '', email: '', userId: '', registeredAt: null, hasAccount: false,
    locked: false, orders: 0, spent: 0, allOrders: 0, cancelled: 0, firstOrderAt: null, lastOrderAt: null, address: '' }).get(phone);
  for (const a of accounts || []) {
    const phone = normPhone(a.phone); if (!phone) continue;
    const c = get(phone);
    Object.assign(c, { name: a.name || c.name, email: a.email || c.email, userId: String(a.id ?? ''), registeredAt: toMs(a.createdAt) || null, hasAccount: true, locked: !!a.locked });
    if (a.address) c.address = String(a.address).slice(0, 300);
  }
  const sorted = [...orders].filter((o) => !o.isCallback && o.customer.phone).sort((x, y) => x.createdAt - y.createdAt);
  for (const o of sorted) {
    const c = get(o.customer.phone);
    c.allOrders++;
    if (!c.name) c.name = o.customer.name;
    if (!c.email && o.customer.email) c.email = o.customer.email;
    if (o.address) c.address = o.address;   // địa chỉ của đơn mới nhất
    if (!counts(o)) { c.cancelled++; continue; }
    c.orders++; c.spent += o.total;
    if (!c.firstOrderAt) c.firstOrderAt = o.createdAt;
    c.lastOrderAt = o.createdAt;
  }
  return [...map.values()].map((c) => { const t = tierFor(c.spent, tiers); return { ...c, tier: t.key, tierLabel: t.label }; });
}

export const GROUPS = [
  { key: '', label: 'Tất cả khách' },
  { key: 'none', label: 'Chưa mua' },
  { key: 'regular', label: 'Khách thường (1–2 đơn)' },
  { key: 'loyal', label: 'Mua từ 3 đơn' },
  { key: 'tiered', label: 'Đã lên hạng' },
  { key: 'inactive', label: `Lâu không mua (>${INACTIVE_DAYS} ngày)` },
];
/** Khách thuộc nhóm nào (HCK `thuocNhom`, thêm nhóm "Mua từ 3 đơn"). */
export function inGroup(key, c, now, tiers = DEFAULT_TIERS) {
  if (!key) return true;
  if (key === 'none') return c.orders === 0;
  if (key === 'regular') return c.orders >= 1 && c.orders <= 2;
  if (key === 'loyal') return c.orders >= 3;
  if (key === 'tiered') return c.tier !== tiers[0].key;
  if (key === 'inactive') return !!c.lastOrderAt && now - c.lastOrderAt > INACTIVE_DAYS * DAY_MS;
  return true;
}

/** Lọc + tìm + sắp xếp danh sách khách. sort: spent | orders | last | registered | name */
export function filterCustomers(list, { group = '', q = '', sort = 'spent' } = {}, now = Date.now(), tiers = DEFAULT_TIERS) {
  const s = fold(q).trim(); const digits = s.replace(/\D/g, '');
  const out = list.filter((c) => inGroup(group, c, now, tiers) && (!s
    || fold(`${c.name} ${c.email} ${c.address}`).includes(s) || (digits.length >= 3 && c.phone.includes(digits))));
  const by = {
    spent: (a, b) => b.spent - a.spent || b.orders - a.orders,
    orders: (a, b) => b.orders - a.orders || b.spent - a.spent,
    last: (a, b) => (b.lastOrderAt || 0) - (a.lastOrderAt || 0),
    registered: (a, b) => (b.registeredAt || 0) - (a.registeredAt || 0),
    name: (a, b) => a.name.localeCompare(b.name, 'vi'),
  }[sort] || ((a, b) => b.spent - a.spent);
  return out.sort(by);
}

/** Lịch sử mua của một khách: mọi đơn (cả huỷ / hoàn, có đánh dấu), mới nhất trước, tối đa 30 (HCK). */
export function purchaseHistory(orders, phone, limit = HISTORY_LIMIT) {
  const p = normPhone(phone);
  return orders.filter((o) => !o.isCallback && o.customer.phone === p).sort((a, b) => b.createdAt - a.createdAt).slice(0, limit)
    .map((o) => ({ code: o.code, createdAt: o.createdAt, items: o.items.map((it) => `${it.name} × ${it.qty}`).join('; '), total: o.total,
      payment: o.payment, status: o.status, statusLabel: statusLabel(o.status), counted: counts(o) }));
}

/** Sản phẩm khách hay mua (theo số lượng, chỉ đơn được tính). */
export function favouriteProducts(orders, phone, limit = 5) {
  const p = normPhone(phone); const m = new Map();
  for (const o of orders) {
    if (o.customer.phone !== p || !counts(o)) continue;
    for (const it of o.items) { const k = it.productId || it.name; const x = m.get(k) || { name: it.name || k, qty: 0 }; x.qty += it.qty; m.set(k, x); }
  }
  return [...m.values()].sort((a, b) => b.qty - a.qty).slice(0, limit);
}

export function customersCsvRows(list) {
  const head = ['Khách', 'Điện thoại', 'Email', 'Địa chỉ', 'Có tài khoản', 'Ngày đăng ký', 'Số đơn', 'Đã chi tiêu', 'Đơn huỷ/hoàn', 'Hạng', 'Đơn đầu', 'Đơn gần nhất'];
  return [head, ...list.map((c) => [c.name, c.phone, c.email, c.address, c.hasAccount ? 'Có' : 'Không', vnDateTime(c.registeredAt), c.orders, c.spent,
    c.cancelled, c.tierLabel, vnDateTime(c.firstOrderAt), vnDateTime(c.lastOrderAt)])];
}
