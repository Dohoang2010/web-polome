// BẢNG ĐƯỜNG DẪN API – không phụ thuộc framework.
// express-router.js (Polome thật) và demo/server.mjs (chạy thử bằng node:http) cùng dùng bảng này.
import { HttpError, normCode } from './util.js';
import { PERMS } from './labels.js';

/** Cookie giữ mã lượt bấm của khách (máy chủ đặt, HttpOnly). Hook tạo đơn đọc lại bằng readClickId(req). */
export const CLICK_COOKIE = 'pl_aff';

export function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((kv) => { const i = kv.indexOf('='); if (i > 0) { const k = kv.slice(0, i).trim(); try { out[k] = decodeURIComponent(kv.slice(i + 1).trim()); } catch { out[k] = ''; } } });
  return out;
}
/** Mã lượt bấm trên máy khách (đọc từ cookie của request). */
export const readClickId = (req) => String(parseCookies(req && req.headers && req.headers.cookie)[CLICK_COOKIE] || '').replace(/[^A-Z0-9]/gi, '').slice(0, 24);

export function cookieString(name, value, maxAgeSec, secure) {
  return `${name}=${encodeURIComponent(value)}; Max-Age=${Math.round(maxAgeSec)}; Path=/; SameSite=Lax; HttpOnly${secure ? '; Secure' : ''}`;
}

const A = '/api/doi-tac';
const q = (ctx, k) => String(ctx.query[k] ?? '').slice(0, 40);

/**
 * @param {ReturnType<import('./service.js').createAffiliateService>} s
 * @returns {Array<{method:string, path:string, auth:string, handler:(ctx)=>Promise<any>}>}
 * auth: 'public' | 'user' (cần đăng nhập tài khoản Polome) | một quyền trong PERMS
 */
export function buildRoutes(s) {
  return [
    // ----- công khai -----
    { method: 'GET', path: `${A}/public`, auth: 'public', handler: () => s.getPublicInfo() },
    { method: 'POST', path: `${A}/click`, auth: 'public', handler: async (ctx) => {
      const r = await s.recordClick({ code: ctx.body.code, vid: ctx.body.vid, page: ctx.body.page, device: ctx.body.device, userPhone: ctx.user && ctx.user.phone });
      if (r.ok) ctx.setCookie(CLICK_COOKIE, r.clickId, r.days * 86400);
      return r;
    } },
    { method: 'POST', path: `${A}/link-phone`, auth: 'public', handler: (ctx) => s.linkPhone({ clickId: ctx.clickId || ctx.body.clickId, phone: ctx.body.phone }) },
    { method: 'GET', path: '/r/:code', auth: 'public', handler: async (ctx) => ({ __redirect: await shortTarget(s, ctx.params.code, '', ctx.query) }) },
    { method: 'GET', path: '/r/:code/:slug', auth: 'public', handler: async (ctx) => ({ __redirect: await shortTarget(s, ctx.params.code, ctx.params.slug, ctx.query) }) },

    // ----- đối tác (tài khoản Polome đang đăng nhập) -----
    { method: 'GET', path: `${A}/me`, auth: 'public', handler: (ctx) => s.getMe(ctx.user) },
    { method: 'POST', path: `${A}/register`, auth: 'user', handler: (ctx) => s.register(ctx.user, ctx.body) },

    // ----- quản trị -----
    { method: 'GET', path: `${A}/admin/me`, auth: PERMS.VIEW, handler: async (ctx) => ({ ok: true, actor: ctx.actor,
      perms: { view: true, update: await ctx.can(PERMS.UPDATE), settings: await ctx.can(PERMS.SETTINGS), pay: await ctx.can(PERMS.PAY) } }) },
    { method: 'GET', path: `${A}/admin/partners`, auth: PERMS.VIEW, handler: async (ctx) => s.adminPartners({ showSensitive: await ctx.can(PERMS.PAY), by: ctx.actor }) },
    { method: 'POST', path: `${A}/admin/partners/:code`, auth: PERMS.UPDATE, handler: (ctx) => s.partnerAction(ctx.params.code, String(ctx.body.action || ''), ctx.body, ctx.actor) },
    { method: 'GET', path: `${A}/admin/orders`, auth: PERMS.VIEW, handler: (ctx) => s.adminOrders({ partner: q(ctx, 'partner'), source: q(ctx, 'source'), status: q(ctx, 'status'), month: q(ctx, 'month') }) },
    { method: 'POST', path: `${A}/admin/orders/manual`, auth: PERMS.UPDATE, handler: (ctx) => s.manualAssign(ctx.body, ctx.actor) },
    { method: 'GET', path: `${A}/admin/rates`, auth: PERMS.VIEW, handler: () => s.adminRates() },
    { method: 'POST', path: `${A}/admin/rates/products`, auth: PERMS.SETTINGS, handler: (ctx) => s.setProductRates(ctx.body, ctx.actor) },
    { method: 'POST', path: `${A}/admin/rates/categories`, auth: PERMS.SETTINGS, handler: (ctx) => s.setCategoryRate(ctx.body, ctx.actor) },
    { method: 'GET', path: `${A}/admin/campaigns`, auth: PERMS.VIEW, handler: () => s.adminCampaigns() },
    { method: 'POST', path: `${A}/admin/campaigns`, auth: PERMS.SETTINGS, handler: (ctx) => s.saveCampaign(ctx.body, ctx.actor) },
    { method: 'POST', path: `${A}/admin/campaigns/:id/status`, auth: PERMS.SETTINGS, handler: (ctx) => s.setCampaignStatus(ctx.params.id, ctx.body.action, ctx.actor) },
    { method: 'POST', path: `${A}/admin/campaigns/:id/delete`, auth: PERMS.SETTINGS, handler: (ctx) => s.deleteCampaign(ctx.params.id, ctx.actor) },
    { method: 'GET', path: `${A}/admin/periods`, auth: PERMS.VIEW, handler: async (ctx) => s.adminPeriods({ month: q(ctx, 'month'), showSensitive: await ctx.can(PERMS.PAY), by: ctx.actor }) },
    { method: 'POST', path: `${A}/admin/periods/close`, auth: PERMS.PAY, handler: (ctx) => s.closePeriods(ctx.actor) },
    { method: 'POST', path: `${A}/admin/periods/:id/pay`, auth: PERMS.PAY, handler: (ctx) => s.payPeriod(ctx.params.id, ctx.body.txnRef, ctx.actor) },
    { method: 'GET', path: `${A}/admin/config`, auth: PERMS.VIEW, handler: () => s.adminConfig() },
    { method: 'POST', path: `${A}/admin/config`, auth: PERMS.SETTINGS, handler: (ctx) => s.saveConfig(ctx.body, ctx.actor) },
    { method: 'GET', path: `${A}/admin/log`, auth: PERMS.VIEW, handler: async () => ({ ok: true, list: await s.listLog(200) }) },
    { method: 'GET', path: `${A}/admin/export/:kind`, auth: PERMS.VIEW, handler: async (ctx) => {
      const f = await s.exportCsv(String(ctx.params.kind).replace(/\.csv$/, ''), { month: q(ctx, 'month'), showSensitive: await ctx.can(PERMS.PAY), by: ctx.actor });
      return { __file: { filename: f.filename, content: f.content, type: 'text/csv; charset=utf-8' } };
    } },
  ];
}

/** Link rút gọn /r/MÃ, /r/MÃ/số-sản-phẩm (ngắn) hoặc /r/MÃ/slug-san-pham (link cũ) → trang thật kèm ?aff=MÃ. Chỉ chuyển trong cùng web. */
// /r/MÃ không kèm sản phẩm: về sản phẩm shop chọn cho đối tác (partner.landing), không chọn thì trang chủ. Giữ fbclid, utm_… để đo quảng cáo.
async function shortTarget(s, code, slug, query = {}) {
  const ma = normCode(code); if (ma.length < 2) return '/';
  let sl = String(slug || '').toLowerCase();
  if (/^\d{1,9}$/.test(sl)) sl = (s.slugById && await s.slugById(sl)) || '';
  if (!slug && s.landingSlug) sl = (await s.landingSlug(ma)) || '';
  const q = new URLSearchParams({ aff: ma });
  for (const [k, v] of Object.entries(query || {})) if (k !== 'aff' && typeof v === 'string' && k.length <= 40 && v.length <= 500) q.set(k, v);
  return (sl && /^[a-z0-9-]{1,150}$/.test(sl) ? `/san-pham/${sl}` : '/') + '?' + q;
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
 * Chạy một route: kiểm tra quyền, bắt lỗi, trả { status, json | redirect | file }.
 * ctx: { body, query, params, user, actor, can(perm), clickId, setCookie(name, value, maxAgeSec) }
 */
export async function runRoute(route, ctx) {
  try {
    if (route.auth === 'user' && !ctx.user) return { status: 401, json: { ok: false, msg: 'Bạn đăng nhập tài khoản trước nhé.' } };
    if (route.auth.startsWith('affiliate.') && !(await ctx.can(route.auth))) return { status: 403, json: { ok: false, msg: 'Không có quyền hoặc phiên quản trị đã hết hạn.' } };
    const r = await route.handler(ctx);
    if (r && r.__redirect) return { status: 302, redirect: r.__redirect };
    if (r && r.__file) return { status: 200, file: r.__file };
    return { status: r && r.ok === false ? 400 : 200, json: r };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, json: { ok: false, msg: e.message } };
    console.error('[doi-tac]', e);
    return { status: 500, json: { ok: false, msg: 'Lỗi máy chủ, thử lại sau.' } };
  }
}
