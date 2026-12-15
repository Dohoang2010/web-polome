// BẢNG ĐƯỜNG DẪN API – không phụ thuộc framework.
// express-router.js (Polome thật) và demo/server.mjs (node:http) cùng dùng bảng này.
import { HttpError } from './util.js';
import { PERMS } from './config.js';

/** Cookie script theo-doi.js ghi: nguồn khách để gắn vào đơn (không chứa thông tin cá nhân). */
export const SOURCE_COOKIE = 'pl_src';
export function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((kv) => { const i = kv.indexOf('='); if (i > 0) { const k = kv.slice(0, i).trim(); try { out[k] = decodeURIComponent(kv.slice(i + 1).trim()); } catch { out[k] = ''; } } });
  return out;
}
/** Giá trị cookie nguồn khách của request (dùng trong hook orderCreated). */
export const readSourceCookie = (req) => String(parseCookies(req && req.headers && req.headers.cookie)[SOURCE_COOKIE] || '').slice(0, 600);

export const API = '/api/admin-bao-cao';
const q = (ctx) => {
  const g = (k, n = 40) => String(ctx.query[k] ?? '').slice(0, n);
  return { preset: g('preset', 10), from: g('from', 10), to: g('to', 10), status: g('status', 20), q: g('q', 80), page: g('page', 6), group: g('group', 20), sort: g('sort', 20) };
};

/**
 * @param {ReturnType<import('./service.js').createReportsService>} s
 * auth: 'public' | một quyền trong PERMS
 */
export function buildRoutes(s) {
  return [
    // ----- công khai: script theo-doi.js gửi lượt xem / thêm giỏ -----
    { method: 'POST', path: `${API}/su-kien`, auth: 'public', handler: (ctx) => s.trackEvent(ctx.body, ctx.ip) },

    // ----- quản trị -----
    { method: 'GET', path: `${API}/me`, auth: PERMS.DASHBOARD, anyOf: Object.values(PERMS), handler: async (ctx) => ({ ...s.meta(), actor: ctx.actor,
      perms: Object.fromEntries(await Promise.all(Object.values(PERMS).map(async (p) => [p, !!(await ctx.can(p))]))) }) },
    { method: 'GET', path: `${API}/tong-quan`, auth: PERMS.DASHBOARD, handler: async (ctx) => s.overview(q(ctx), { withRecent: !!(await ctx.can(PERMS.ORDER_VIEW)) }) },
    { method: 'GET', path: `${API}/nguon-khach`, auth: PERMS.DASHBOARD, handler: (ctx) => s.sources(q(ctx)) },
    { method: 'GET', path: `${API}/truy-cap`, auth: PERMS.DASHBOARD, handler: (ctx) => s.visits(q(ctx)) },
    { method: 'GET', path: `${API}/don-hang`, auth: PERMS.ORDER_VIEW, handler: (ctx) => s.listOrders(q(ctx)) },
    { method: 'GET', path: `${API}/don-hang.csv`, auth: PERMS.ORDER_VIEW, handler: async (ctx) => {
      const f = await s.ordersCsv(q(ctx)); await s.logAction('Xuất CSV đơn hàng', ctx.actor);
      return { __file: { filename: f.filename, content: f.content, type: 'text/csv; charset=utf-8' } };
    } },
    { method: 'GET', path: `${API}/don-hang/:code`, auth: PERMS.ORDER_VIEW, handler: async (ctx) => ({ ...(await s.getOrder(ctx.params.code)), canUpdate: !!(await ctx.can(PERMS.ORDER_UPDATE)) }) },
    { method: 'POST', path: `${API}/don-hang/:code/trang-thai`, auth: PERMS.ORDER_UPDATE, handler: (ctx) => s.changeStatus(ctx.params.code, String(ctx.body.status || ''), { by: ctx.actor, note: String(ctx.body.note || '') }) },
    { method: 'GET', path: `${API}/khach-hang`, auth: PERMS.CUSTOMER_VIEW, handler: (ctx) => s.customers(q(ctx)) },
    { method: 'GET', path: `${API}/khach-hang.csv`, auth: PERMS.CUSTOMER_VIEW, handler: async (ctx) => {
      const f = await s.customersCsv(q(ctx)); await s.logAction('Xuất CSV khách hàng', ctx.actor);
      return { __file: { filename: f.filename, content: f.content, type: 'text/csv; charset=utf-8' } };
    } },
    { method: 'GET', path: `${API}/khach-hang/:phone`, auth: PERMS.CUSTOMER_VIEW, handler: (ctx) => s.customer(ctx.params.phone) },
    { method: 'GET', path: `${API}/nhat-ky`, auth: PERMS.ORDER_UPDATE, handler: async () => ({ ok: true, list: await s.listLog(200) }) },
  ];
}

/** Tìm route khớp method + đường dẫn. Trả { route, params } hoặc null. */
export function matchRoute(routes, method, pathname) {
  const segs = pathname.split('/').filter(Boolean);
  for (const r of routes) {
    if (r.method !== method) continue;
    const ps = r.path.split('/').filter(Boolean); if (ps.length !== segs.length) continue;
    const params = {}; let ok = true;
    for (let i = 0; i < ps.length; i++) {
      if (ps[i].startsWith(':')) { try { params[ps[i].slice(1)] = decodeURIComponent(segs[i]); } catch { ok = false; break; } }
      else if (ps[i] !== segs[i]) { ok = false; break; }
    }
    if (ok) return { route: r, params };
  }
  return null;
}

/**
 * Chạy một route: kiểm tra quyền, bắt lỗi, trả { status, json | file }.
 * ctx: { body, query, params, actor, ip, can(perm) }
 */
export async function runRoute(route, ctx) {
  try {
    if (route.auth !== 'public') {
      const perms = route.anyOf || [route.auth];
      let ok = false; for (const p of perms) if (await ctx.can(p)) { ok = true; break; }
      if (!ok) return { status: 403, json: { ok: false, msg: 'Không có quyền hoặc phiên quản trị đã hết hạn.' } };
    }
    const r = await route.handler(ctx);
    if (r && r.__file) return { status: 200, file: r.__file };
    return { status: r && r.ok === false ? 400 : 200, json: r };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, json: { ok: false, msg: e.message } };
    console.error('[bao-cao]', e && e.message);
    return { status: 500, json: { ok: false, msg: 'Lỗi máy chủ, thử lại sau.' } };
  }
}
