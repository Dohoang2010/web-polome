// BẢNG ĐƯỜNG DẪN API – không phụ thuộc framework. express-router.js (Polome thật) và demo/server.mjs dùng chung.
import { HttpError } from './util.js';

export const PERMS = Object.freeze({ VIEW: 'locship.view', SETTINGS: 'locship.settings' });
const A = '/api/loc-ship';

/**
 * @param {ReturnType<import('./service.js').createLocShipService>} s
 * @returns {Array<{method:string, path:string, auth:string, handler:(ctx)=>Promise<any>}>}
 * auth: 'public' | một quyền trong PERMS (mặc định = isAdmin)
 */
export function buildRoutes(s) {
  return [
    // ----- công khai (chỉ đọc / chỉ tính toán, không ghi gì) -----
    { method: 'GET', path: `${A}/taxonomy`, auth: 'public', handler: () => s.taxonomy() },
    { method: 'GET', path: `${A}/config`, auth: 'public', handler: () => s.publicConfig() },
    { method: 'GET', path: `${A}/products`, auth: 'public', handler: (ctx) => s.filterApi(ctx.query) },
    { method: 'POST', path: `${A}/quote`, auth: 'public', handler: (ctx) => s.quoteCart(ctx.body) },
    { method: 'POST', path: `${A}/address/check`, auth: 'public', handler: (ctx) => s.checkAddress(ctx.body) },

    // ----- quản trị -----
    { method: 'GET', path: `${A}/admin/config`, auth: PERMS.VIEW, handler: () => s.adminConfig() },
    { method: 'POST', path: `${A}/admin/config`, auth: PERMS.SETTINGS, handler: (ctx) => s.saveConfig(ctx.body, ctx.actor) },
    { method: 'POST', path: `${A}/admin/config/reset`, auth: PERMS.SETTINGS, handler: (ctx) => s.resetConfig(ctx.actor) },
    { method: 'GET', path: `${A}/admin/meta`, auth: PERMS.VIEW, handler: () => s.adminMeta() },
    { method: 'POST', path: `${A}/admin/meta/:slug`, auth: PERMS.SETTINGS, handler: (ctx) => s.saveMeta(ctx.params.slug, ctx.body, ctx.actor) },
    { method: 'POST', path: `${A}/admin/meta/:slug/reset`, auth: PERMS.SETTINGS, handler: (ctx) => s.resetMeta(ctx.params.slug, ctx.actor) },
    { method: 'GET', path: `${A}/admin/log`, auth: PERMS.VIEW, handler: async () => ({ ok: true, list: await s.listLog(200) }) },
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
 * Chạy một route: kiểm quyền, bắt lỗi → { status, json }.
 * ctx: { body, query, params, actor, can(perm) }
 */
export async function runRoute(route, ctx) {
  try {
    if (route.auth !== 'public' && !(await ctx.can(route.auth))) return { status: 403, json: { ok: false, msg: 'Không có quyền hoặc phiên quản trị đã hết hạn.' } };
    const r = await route.handler(ctx);
    return { status: r && r.ok === false ? 400 : 200, json: r };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, json: { ok: false, msg: e.message } };
    console.error('[loc-ship]', e && e.message);
    return { status: 500, json: { ok: false, msg: 'Lỗi máy chủ, thử lại sau.' } };
  }
}
