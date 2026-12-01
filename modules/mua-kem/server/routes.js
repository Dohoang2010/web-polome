// BẢNG ĐƯỜNG DẪN API – không phụ thuộc framework.
// express-router.js (Polome thật) và demo/server.mjs (node:http) cùng dùng bảng này.
import { HttpError } from './util.js';

export const PERMS = Object.freeze({ VIEW: 'mua-kem.view', UPDATE: 'mua-kem.update' });
const A = '/api/mua-kem';

/**
 * @param {ReturnType<import('./service.js').createMuaKemService>} s
 * auth: 'public' | một quyền trong PERMS
 */
export function buildRoutes(s) {
  return [
    // Công khai: 2 khối của 1 sản phẩm (dùng khi template chưa chèn sẵn HTML – trình duyệt tự tải)
    { method: 'GET', path: `${A}/san-pham/:key`, auth: 'public', handler: async (ctx) => {
      const r = await s.productBlocks(ctx.params.key);
      return r.ok ? r : { __status: 404, ok: false, msg: 'Không có sản phẩm này' };
    } },
    // Quản trị
    { method: 'GET', path: `${A}/admin/data`, auth: PERMS.VIEW, handler: async (ctx) => ({ ...(await s.adminData()), canEdit: !!(await ctx.can(PERMS.UPDATE)), actor: ctx.actor }) },
    { method: 'POST', path: `${A}/admin/san-pham/:id`, auth: PERMS.UPDATE, handler: (ctx) => s.saveOverride(ctx.params.id, ctx.body, ctx.actor) },
    { method: 'POST', path: `${A}/admin/san-pham/:id/reset`, auth: PERMS.UPDATE, handler: (ctx) => s.resetOverride(ctx.params.id, ctx.actor) },
    { method: 'POST', path: `${A}/admin/config`, auth: PERMS.UPDATE, handler: (ctx) => s.saveConfig(ctx.body, ctx.actor) },
    { method: 'POST', path: `${A}/admin/config/reset`, auth: PERMS.UPDATE, handler: (ctx) => s.resetConfig(ctx.actor) },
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
      if (ps[i].startsWith(':')) { try { params[ps[i].slice(1)] = decodeURIComponent(segs[i]).slice(0, 160); } catch { ok = false; break; } }
      else if (ps[i] !== segs[i]) { ok = false; break; }
    }
    if (ok) return { route: r, params };
  }
  return null;
}

/**
 * Chạy một route: kiểm quyền, bắt lỗi, trả { status, json }.
 * ctx: { body, query, params, actor, can(perm) }
 */
export async function runRoute(route, ctx) {
  try {
    if (route.auth !== 'public' && !(await ctx.can(route.auth))) return { status: 403, json: { ok: false, msg: 'Không có quyền hoặc phiên quản trị đã hết hạn.' } };
    const r = await route.handler(ctx);
    if (r && r.__status) { const { __status, ...rest } = r; return { status: __status, json: rest }; }
    return { status: r && r.ok === false ? 400 : 200, json: r };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, json: { ok: false, msg: e.message } };
    console.error('[mua-kem]', e);
    return { status: 500, json: { ok: false, msg: 'Lỗi máy chủ, thử lại sau.' } };
  }
}
