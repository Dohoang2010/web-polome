// NGUỒN KHÁCH & PHỄU MUA HÀNG – chép luật từ HCK `apiQtBaoCaoBan`, `tenNguonBC_` (tools/apps-script.gs)
// và `tcNguon`, `tcChoDon` (js/app.js). Thuần, không I/O.
import { cut, rate } from './util.js';
import { counts } from './orders.js';

export const SOURCE_DIRECT = 'Trực tiếp';
export const SOURCE_UNKNOWN = 'Chưa rõ';
export const ATTRIBUTION_DAYS = 30;   // HCK: nguồn gần nhất (không tính vào thẳng) trong 30 ngày được gắn vào đơn

/** Tên nguồn chuẩn – HCK `tenNguonBC_`, thêm Zalo (zarsrc) và TikTok (ttclid) ở phía script. */
const NAMES = [[/facebook|^fb$|fb\.(com|me)$|messenger/, 'Facebook'], [/google/, 'Google'], [/zalo/, 'Zalo'], [/tiktok/, 'TikTok'],
  [/instagram|^ig$/, 'Instagram'], [/youtube|youtu\.be|^yt$/, 'YouTube'], [/shopee/, 'Shopee'], [/coccoc|cốc cốc/, 'Cốc Cốc'], [/bing/, 'Bing'],
  [/^doi-tac$|^đối tác$/, 'Đối tác'], [/^(email|mail)$|mail\./, 'Email'], [/^(qr|in-an)|qr \/ in ấn/, 'QR / in ấn'], [/^sms$/, 'SMS']];
export function normalizeSource(x) {
  const s = String(x ?? '').toLowerCase().trim();
  if (!s) return SOURCE_DIRECT;
  if (s === 'trực tiếp' || s === 'direct') return SOURCE_DIRECT;
  if (s === 'chưa rõ') return SOURCE_UNKNOWN;
  for (const [re, name] of NAMES) if (re.test(s)) return name;
  return String(x).trim().slice(0, 40);
}
/** Tên bài / chiến dịch: chỉ chữ, số, . _ - (HCK cắt 60 ký tự). */
export const normalizeCampaign = (x) => String(x ?? '').replace(/[^\w.-]/g, '').slice(0, 60);

export const EVENT_TYPES = ['view', 'cart'];
const ID_RE = /^[A-Za-z0-9_-]{4,40}$/;
const DEVICES = ['mobile', 'tablet', 'desktop'];

/**
 * Kiểm tra một sự kiện script gửi lên (công khai, không tin dữ liệu). Thời điểm lấy theo giờ máy chủ.
 * Không nhận thông tin cá nhân: chỉ mã khách ngẫu nhiên (vid), mã phiên (sid), trang, mã sản phẩm, nguồn.
 * @returns {object|null} null = bỏ qua
 */
export function sanitizeEvent(b, now) {
  if (!b || typeof b !== 'object') return null;
  const type = String(b.t || b.type || '');
  if (!EVENT_TYPES.includes(type)) return null;
  const vid = String(b.vid || ''), sid = String(b.sid || '');
  if (!ID_RE.test(vid) || !ID_RE.test(sid)) return null;
  let page = String(b.page || '/');
  if (!page.startsWith('/') || page.startsWith('//')) page = '/';
  page = page.split('#')[0].split('?')[0].slice(0, 160);
  const productId = /^[\w-]{1,80}$/.test(String(b.pid || '')) ? String(b.pid) : '';
  if (type === 'cart' && !productId) return null;
  return {
    at: now, type, vid, sid, page, productId,
    source: type === 'view' ? normalizeSource(b.src) : '',
    campaign: type === 'view' ? normalizeCampaign(b.cd) : '',
    device: DEVICES.includes(b.dev) ? b.dev : '',
  };
}

/**
 * Nguồn gắn vào đơn, đọc từ cookie `pl_src` do script theo-doi.js ghi (HCK `tcChoDon`).
 * Cookie: JSON {v: mã khách, s: mã phiên, n: nguồn, c: chiến dịch, l: trang vào, t: lúc ghi nhận nguồn (ms)}.
 * Quá 30 ngày → coi là Trực tiếp.
 */
export function pickOrderSource(cookieValue, now) {
  let o = null;
  try { o = JSON.parse(String(cookieValue || '')); } catch { o = null; }
  if (!o || typeof o !== 'object') return { source: SOURCE_UNKNOWN, campaign: '', landing: '', vid: '', sid: '' };
  const fresh = Number(o.t) > 0 && now - Number(o.t) <= ATTRIBUTION_DAYS * 864e5 && Number(o.t) <= now + 6e4;
  return {
    source: fresh ? normalizeSource(o.n) : SOURCE_DIRECT,
    campaign: fresh ? normalizeCampaign(o.c) : '',
    landing: fresh ? cut(String(o.l || '').replace(/[^\w/.-]/g, ''), 120) : '',
    vid: ID_RE.test(String(o.v || '')) ? String(o.v) : '',
    sid: ID_RE.test(String(o.s || '')) ? String(o.s) : '',
  };
}

/** Chương trình / ưu đãi của một đơn (HCK gom mã giảm giá, voucher, quà, ưu đãi…). Một đơn có thể tính cho nhiều chương trình. */
export function programsOf(o) {
  const out = [];
  if (o.coupon) out.push(['coupon:' + o.coupon.toUpperCase(), 'Mã giảm giá ' + o.coupon.toUpperCase()]);
  for (const p of o.promotions || []) out.push(['promo:' + p, 'Ưu đãi: ' + p]);
  if (!out.length) out.push(['none', 'Không dùng ưu đãi nào']);
  return out;
}

const row = (name) => ({ name, sessions: 0, productViews: 0, carts: 0, checkouts: 0, purchases: 0, orders: 0, revenue: 0 });

/**
 * Báo cáo nguồn khách + phễu (HCK `apiQtBaoCaoBan`).
 * @param {object} a
 * @param {Array} a.events sự kiện trong kỳ ({at, type, vid, sid, page, productId, source, campaign})
 * @param {Array} a.orders đơn đã chuẩn hoá (lọc kỳ ở đây)
 * @param {Object<string, {source, campaign}>} a.orderSources nguồn của từng đơn theo mã đơn
 * @param {{start:number, end:number, from:string, to:string}} a.range
 * @param {Array} [a.products] sản phẩm Polome ({id, slug, name}) để đổi slug trong đường dẫn thành mã sản phẩm
 * @param {{productPrefix?:string, checkoutPaths?:string[]}} [a.paths]
 */
export function sourceReport({ events, orders, orderSources, range, products = [], paths = {} }) {
  const productPrefix = paths.productPrefix || '/san-pham/';
  const checkoutPaths = paths.checkoutPaths || ['/thanh-toan'];
  const bySlug = new Map(products.map((p) => [String(p.slug || ''), String(p.id)]));
  const nameOf = new Map(products.map((p) => [String(p.id), p.name]));
  const pid = (x) => bySlug.get(String(x)) || String(x);

  const total = { ...row('Tổng'), visitors: 0, ordersWithSource: 0 };
  const bySource = {}, byCampaign = {}, byProduct = {}, programs = {}, sessions = {}, visitors = new Set();
  const prod = (id) => byProduct[id] || (byProduct[id] = { id, name: nameOf.get(id) || id, views: 0, carts: 0, orders: 0, qty: 0, revenue: 0 });
  const add = (m, k) => m[k] || (m[k] = row(k));

  // --- Phễu theo phiên: phiên có ít nhất 1 lượt xem; nguồn của phiên = nguồn lượt xem đầu tiên ---
  const evs = events.filter((e) => e.at >= range.start && e.at < range.end).sort((x, y) => x.at - y.at);
  for (const e of evs) {
    const s = sessions[e.sid] || (sessions[e.sid] = { vid: e.vid, source: '', campaign: '', views: 0, products: new Set(), cart: 0, checkout: 0, purchase: 0 });
    if (e.type === 'view') {
      s.views++;
      if (!s.source) s.source = e.source || SOURCE_DIRECT;
      if (!s.campaign && e.campaign) s.campaign = e.campaign;
      if (e.page.startsWith(productPrefix)) s.products.add(pid(e.page.slice(productPrefix.length).split('/')[0]));
      if (checkoutPaths.some((p) => e.page === p || e.page.startsWith(p + '/'))) s.checkout++;
    } else if (e.type === 'cart') { s.cart++; prod(pid(e.productId)).carts++; }
    else if (e.type === 'order') s.purchase++;
  }
  for (const s of Object.values(sessions)) {
    if (!s.views) continue;
    const rows = [total, add(bySource, s.source)];
    if (s.campaign) rows.push(add(byCampaign, s.source + ' · ' + s.campaign));
    for (const x of rows) { x.sessions++; if (s.products.size) x.productViews++; if (s.cart) x.carts++; if (s.checkout) x.checkouts++; if (s.purchase) x.purchases++; }
    for (const id of s.products) prod(id).views++;
    if (s.vid) visitors.add(s.vid);
  }
  total.visitors = visitors.size;

  // --- Đơn trong kỳ (trừ huỷ / hoàn / gọi lại) + nguồn của từng đơn ---
  for (const o of orders) {
    if (!(o.createdAt >= range.start && o.createdAt < range.end) || !counts(o)) continue;
    total.orders++; total.revenue += o.total;
    const src = orderSources[o.code];
    if (src) total.ordersWithSource++;
    const name = src ? normalizeSource(src.source) : SOURCE_UNKNOWN;
    const xs = add(bySource, name); xs.orders++; xs.revenue += o.total;
    if (src && src.campaign) { const xc = add(byCampaign, name + ' · ' + src.campaign); xc.orders++; xc.revenue += o.total; }
    for (const [k, label] of programsOf(o)) { const p = programs[k] || (programs[k] = { name: label, orders: 0, revenue: 0 }); p.orders++; p.revenue += o.total; }
    for (const it of o.items) { const p = prod(pid(it.productId || it.name)); if (it.name && p.name === p.id) p.name = it.name; p.orders++; p.qty += it.qty; p.revenue += it.qty * it.price; }
  }

  const finish = (m) => Object.values(m).map((x) => ({ ...x, rate: rate(x.orders, x.sessions) }))
    .sort((a, b) => b.revenue - a.revenue || b.sessions - a.sessions);
  total.rate = rate(total.orders, total.sessions) ?? 0;
  return {
    from: range.from, to: range.to, total,
    funnel: [
      { key: 'sessions', label: 'Vào web', n: total.sessions },
      { key: 'productViews', label: 'Xem sản phẩm', n: total.productViews },
      { key: 'carts', label: 'Thêm vào giỏ', n: total.carts },
      { key: 'checkouts', label: 'Mở thanh toán', n: total.checkouts },
      { key: 'purchases', label: 'Đặt đơn', n: total.purchases },
    ].map((s) => ({ ...s, pct: rate(s.n, total.sessions) })),
    sources: finish(bySource),
    campaigns: finish(byCampaign).slice(0, 50),
    programs: Object.values(programs).sort((a, b) => b.revenue - a.revenue).map((p) => ({ ...p, share: rate(p.orders, total.orders) })),
    products: Object.values(byProduct).map((p) => ({ ...p, rate: rate(p.orders, p.views) }))
      .sort((a, b) => b.views - a.views || b.orders - a.orders).slice(0, 60),
  };
}
