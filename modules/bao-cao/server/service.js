// NGHIỆP VỤ: ghép dữ liệu Polome (qua hook) với phần gói tự lưu (store), gọi các hàm thuần.
import { HttpError, resolveRange, previousRange, toCsv, vnDayKey, cut, normPhone, DAY_MS } from './util.js';
import { normalizeOrder, filterOrders, summarize, ordersCsvRows } from './orders.js';
import { computeOverview, compare, peakHours } from './stats.js';
import { sanitizeEvent, pickOrderSource, sourceReport } from './sources.js';
import { visitReport, visitSince } from './visits.js';
import { buildCustomers, filterCustomers, purchaseHistory, favouriteProducts, customersCsvRows, nextTier, GROUPS } from './customers.js';
import { STATUS, STATUS_KEYS, NEXT, MAIN_FLOW, isValidStatus, statusLabel, nextOf, mapHostStatus } from './statuses.js';
import { loadConfig } from './config.js';

const PAGE_SIZE = 50;

/**
 * @param {object} o
 * @param {object} o.store kho của gói (createJsonStore khi thử, kho PostgreSQL khi chạy thật)
 * @param {object} o.hooks hook dữ liệu của Polome – xem README mục "Hook"
 * @param {object} [o.config] ghi đè cấu hình (shop, tiers, paths…)
 * @param {() => number} [o.now]
 */
export function createReportsService({ store, hooks = {}, config, now = () => Date.now() }) {
  if (!store) throw new Error('Thiếu store');
  if (typeof hooks.listOrders !== 'function') throw new Error('Cần hooks.listOrders');
  const cfg = loadConfig(config);
  const log = (what, by, detail) => store.addLog({ at: now(), what, by: by || 'hệ thống', detail: cut(detail, 500) }).catch(() => {});

  async function allOrders(filter = {}) {
    const raw = await hooks.listOrders(filter);
    return (Array.isArray(raw) ? raw : []).map(normalizeOrder).filter((x) => x.code && Number.isFinite(x.createdAt));
  }
  const products = async () => (hooks.listProducts ? (await hooks.listProducts()) || [] : []);
  const accounts = async () => (hooks.listCustomers ? (await hooks.listCustomers()) || [] : []);
  async function findOrder(code) {
    const c = cut(code, 40); if (!c) return null;
    if (hooks.getOrder) { const r = await hooks.getOrder(c); return r ? normalizeOrder(r) : null; }
    return (await allOrders({ code: c })).find((x) => x.code === c) || null;
  }
  const range = (q) => resolveRange({ preset: q.preset, from: q.from, to: q.to }, now());

  // ---------- 1. Tổng quan doanh thu ----------
  async function overview(q = {}, { withRecent = true } = {}) {
    const r = range(q), prev = previousRange(r);
    const [orders, prods, accs] = await Promise.all([allOrders({ until: r.end }), products(), accounts()]);
    const cur = computeOverview(orders, r, { products: prods, accounts: hooks.listCustomers ? accs : null });
    const before = computeOverview(orders, prev);
    if (!withRecent) delete cur.recent;
    if (hooks.countCallbacks) { try { cur.callbackRequests = Number(await hooks.countCallbacks(r.start, r.end)) || 0; } catch { cur.callbackRequests = null; } }
    return { ok: true, range: { preset: r.preset, from: r.from, to: r.to, days: r.days }, ...cur, compare: compare(cur, before), peakHours: peakHours(cur.byHour) };
  }

  // ---------- 2. Nguồn khách, phễu ----------
  async function sources(q = {}) {
    const r = range(q);
    const [orders, events, prods] = await Promise.all([allOrders({ since: r.start, until: r.end }), store.listEvents({ since: r.start, until: r.end }), products()]);
    const codes = orders.filter((o) => o.createdAt >= r.start && o.createdAt < r.end).map((o) => o.code);
    const orderSources = await store.mapOrderSources(codes);
    return { ok: true, tracking: cfg.tracking, range: { preset: r.preset, from: r.from, to: r.to, days: r.days },
      ...sourceReport({ events, orders, orderSources, range: r, products: prods, paths: cfg.paths }) };
  }

  /** Khách truy cập website: đang online + lượt xem / phiên trong kỳ (hôm nay theo giờ, dài hơn theo ngày). */
  async function visits(q = {}) {
    const r = range(q), t = now();
    const events = await store.listEvents({ since: visitSince(r, t), until: t + 1 });
    return { ok: true, tracking: cfg.tracking, range: { preset: r.preset, from: r.from, to: r.to }, ...visitReport(events, r, { now: t, checkoutPaths: cfg.paths.checkoutPaths }) };
  }

  /** Sự kiện từ script theo-doi.js (công khai). ip chỉ dùng để giới hạn tần suất, không lưu. */
  const hits = new Map();
  async function trackEvent(body, ip = '') {
    if (!cfg.tracking) return { ok: true, skipped: true };
    const t = now(), key = String(ip || '-'), h = hits.get(key);
    if (!h || t - h.start > 60e3) hits.set(key, { start: t, n: 1 });
    else if (++h.n > cfg.eventRateLimit) return { ok: true, skipped: true };
    if (hits.size > 5000) for (const [k, v] of hits) if (t - v.start > 60e3) hits.delete(k);
    const list = (Array.isArray(body && body.events) ? body.events : [body]).slice(0, 10).map((b) => sanitizeEvent(b, t)).filter(Boolean);
    if (list.length) await store.insertEvents(list);
    return { ok: true, n: list.length };
  }

  /**
   * HOOK cho Polome: gọi ngay sau khi lưu đơn mới (trong POST /api/orders). Ghi nguồn của đơn + bước "Đặt đơn" của phễu.
   * @param {string} cookieValue giá trị cookie `pl_src` của request (readSourceCookie(req))
   * @param {{code:string}} order
   */
  async function orderCreated(cookieValue, order) {
    const code = cut(order && (order.code ?? order.id), 40); if (!code) return { ok: false };
    const s = pickOrderSource(cookieValue, now());
    await store.upsertOrderSource(code, { ...s, at: now() });
    if (cfg.tracking && s.sid && s.vid) await store.insertEvent({ at: now(), type: 'order', vid: s.vid, sid: s.sid, page: '', productId: '', source: '', campaign: '', device: '' });
    return { ok: true, source: s.source, campaign: s.campaign };
  }

  // ---------- 3. Đơn hàng ----------
  async function listOrders(q = {}) {
    let start = null, end = null, r = null;
    if (q.preset && q.preset !== 'all') { r = range(q); start = r.start; end = r.end; }
    const status = isValidStatus(q.status) ? q.status : '';
    const orders = await allOrders(r ? { since: start, until: end } : {});
    const inRange = filterOrders(orders, { start, end, q: q.q });
    const list = status ? inRange.filter((o) => o.status === status) : inRange;
    const page = Math.max(1, Math.floor(Number(q.page) || 1)), pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    return { ok: true, range: r ? { from: r.from, to: r.to } : null, summary: summarize(inRange), total: list.length, page: Math.min(page, pages), pages,
      list: list.slice((Math.min(page, pages) - 1) * PAGE_SIZE, Math.min(page, pages) * PAGE_SIZE).map(brief) };
  }
  const brief = (o) => ({ code: o.code, createdAt: o.createdAt, name: o.customer.name, phone: o.customer.phone, address: o.address,
    items: o.items.map((it) => `${it.name} × ${it.qty}`).join('; '), itemCount: o.items.reduce((s, it) => s + it.qty, 0), total: o.total,
    payment: o.payment, status: o.status, statusLabel: statusLabel(o.status), next: nextOf(o.status) });

  async function history(o) {
    const extra = hooks.listOrderHistory ? ((await hooks.listOrderHistory(o.code)) || []).map((h) => ({ ...h, to: mapHostStatus(h.to ?? h.status), via: 'polome' })) : [];
    const own = await store.listStatusHistory(o.code);
    return [{ to: 'pending', at: o.createdAt, by: 'Khách đặt hàng', via: 'order' }, ...extra, ...own]
      .sort((a, b) => a.at - b.at).map((h) => ({ ...h, label: statusLabel(h.to), fromLabel: h.from ? statusLabel(h.from) : '' }));
  }
  async function getOrder(code) {
    const o = await findOrder(code); if (!o) throw new HttpError(404, 'Không tìm thấy đơn.');
    const [hist, src] = await Promise.all([history(o), store.getOrderSource(o.code)]);
    return { ok: true, order: { ...o, statusLabel: statusLabel(o.status), next: nextOf(o.status) }, history: hist, source: src, shop: cfg.shop };
  }

  /** Đổi trạng thái: gọi hook Polome ghi thật, rồi ghi lịch sử + nhật ký. Như HCK: chọn được mọi trạng thái (sửa khi bấm nhầm). */
  async function changeStatus(code, status, { by = 'quản trị', note = '' } = {}) {
    if (!isValidStatus(status)) throw new HttpError(400, 'Trạng thái không hợp lệ.');
    if (typeof hooks.updateOrderStatus !== 'function') throw new HttpError(501, 'Chưa nối hook updateOrderStatus của Polome.');
    const o = await findOrder(code); if (!o) throw new HttpError(404, 'Không tìm thấy đơn.');
    if (o.status === status) return { ok: true, changed: false, status, label: statusLabel(status), next: nextOf(status) };
    const r = await hooks.updateOrderStatus(o.code, status, { from: o.status, label: statusLabel(status), by, note: cut(note, 300) });
    if (r && r.ok === false) throw new HttpError(409, r.msg || 'Polome không đổi được trạng thái đơn này.');
    const at = now();
    await store.insertStatusHistory({ code: o.code, from: o.status, to: status, at, by: cut(by, 80), note: cut(note, 300), via: 'admin' });
    log('Đổi trạng thái đơn', by, `${o.code}: ${statusLabel(o.status)} → ${statusLabel(status)}${note ? ' – ' + note : ''}`);
    if (hooks.notifyShop) Promise.resolve(hooks.notifyShop(`Đơn ${o.code}: ${statusLabel(o.status)} → ${statusLabel(status)} (${by})`)).catch(() => {});
    return { ok: true, changed: true, status, label: statusLabel(status), next: nextOf(status) };
  }

  /** HOOK cho Polome: gọi ở chỗ đổi trạng thái KHÁC trang này (admin cũ của Polome, đồng bộ hãng ship…) để lịch sử đủ. */
  async function orderStatusChanged(code, to, { from = '', by = 'Polome', at } = {}) {
    const c = cut(code, 40), key = mapHostStatus(to); if (!c) return { ok: false };
    const t = Number(at) || now();
    const last = (await store.listStatusHistory(c)).pop();
    if (last && last.to === key && Math.abs(t - last.at) < 15e3) return { ok: true, duplicate: true };   // chính trang này vừa đổi
    await store.insertStatusHistory({ code: c, from: from ? mapHostStatus(from) : '', to: key, at: t, by: cut(by, 80), note: '', via: 'polome' });
    return { ok: true };
  }

  async function ordersCsv(q = {}) {
    const r = q.preset && q.preset !== 'all' ? range(q) : null;
    const status = isValidStatus(q.status) ? q.status : '';
    const list = filterOrders(await allOrders(r ? { since: r.start, until: r.end } : {}), { start: r && r.start, end: r && r.end, q: q.q, status });
    return { filename: `don-hang-${vnDayKey(now())}.csv`, content: toCsv(ordersCsvRows(list)) };
  }

  // ---------- 4. Thành viên ----------
  async function customerList() { const [accs, orders] = await Promise.all([accounts(), allOrders({})]); return { list: buildCustomers(accs, orders, cfg.tiers), orders }; }
  async function customers(q = {}) {
    const { list } = await customerList();
    const out = filterCustomers(list, { group: q.group, q: q.q, sort: q.sort }, now(), cfg.tiers);
    const page = Math.max(1, Math.floor(Number(q.page) || 1)), pages = Math.max(1, Math.ceil(out.length / PAGE_SIZE)), p = Math.min(page, pages);
    const spent = list.reduce((s, c) => s + c.spent, 0);
    const byTier = Object.fromEntries(cfg.tiers.map((t) => [t.key, list.filter((c) => c.tier === t.key).length]));
    return { ok: true, totals: { customers: list.length, withAccount: list.filter((c) => c.hasAccount).length, buyers: list.filter((c) => c.orders > 0).length,
      spent, avgSpent: list.length ? Math.round(spent / list.length) : 0, byTier }, total: out.length, page: p, pages, list: out.slice((p - 1) * PAGE_SIZE, p * PAGE_SIZE) };
  }
  async function customer(phone) {
    const p = normPhone(phone); if (!/^0\d{9}$/.test(p)) throw new HttpError(400, 'Số điện thoại chưa đúng.');
    const { list, orders } = await customerList();
    const c = list.find((x) => x.phone === p); if (!c) throw new HttpError(404, 'Không tìm thấy khách.');
    return { ok: true, customer: c, next: nextTier(c.spent, cfg.tiers), history: purchaseHistory(orders, p), favourites: favouriteProducts(orders, p),
      avgOrder: c.orders ? Math.round(c.spent / c.orders) : 0 };
  }
  async function customersCsv(q = {}) {
    const { list } = await customerList();
    return { filename: `khach-hang-${vnDayKey(now())}.csv`, content: toCsv(customersCsvRows(filterCustomers(list, { group: q.group, q: q.q, sort: q.sort }, now(), cfg.tiers))) };
  }

  // ---------- Chung ----------
  const meta = () => ({ ok: true, statuses: STATUS_KEYS.map((k) => ({ key: k, label: STATUS[k], next: NEXT[k] })), mainFlow: MAIN_FLOW,
    groups: GROUPS, tiers: cfg.tiers, shop: cfg.shop, tracking: cfg.tracking, today: vnDayKey(now()) });

  /** Chạy nền mỗi ngày: xoá sự kiện truy cập quá hạn giữ. */
  async function runScheduled() {
    const removed = await store.deleteEventsBefore(now() - cfg.eventRetentionDays * DAY_MS);
    if (removed) log('Dọn sự kiện truy cập cũ', 'hệ thống', `${removed} dòng (giữ ${cfg.eventRetentionDays} ngày)`);
    return { ok: true, removed };
  }

  return { config: cfg, overview, sources, visits, trackEvent, orderCreated, listOrders, getOrder, changeStatus, orderStatusChanged, ordersCsv,
    customers, customer, customersCsv, meta, runScheduled, listLog: (n) => store.listLog(n), logAction: (what, by, detail) => log(what, by, detail) };
}
