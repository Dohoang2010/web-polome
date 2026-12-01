// BẢNG ĐƯỜNG DẪN API – không phụ thuộc framework. express-router.js và demo/server.mjs cùng dùng.
// Mọi đường dẫn đều là quản trị (cần quyền baodon.manage). Khách không gọi gì ở gói này.
import { PERMS } from './config.js';

const A = '/api/bao-don/admin';

/**
 * @param {ReturnType<import('./service.js').createBaoDonService>} s
 * @returns {Array<{method:string, path:string, auth:string, handler:(ctx)=>Promise<any>}>}
 */
export function buildRoutes(s) {
  const M = PERMS.MANAGE;
  return [
    { method: 'GET', path: `${A}/state`, auth: M, handler: () => s.adminState() },
    { method: 'POST', path: `${A}/test/:channel`, auth: M, handler: (ctx) => s.testSend(String(ctx.params.channel), ctx.actor) },
    { method: 'POST', path: `${A}/chat-id/:channel`, auth: M, handler: (ctx) => s.getChatId(String(ctx.params.channel)) },
    { method: 'POST', path: `${A}/settings`, auth: M, handler: (ctx) => s.saveSettings(ctx.body) },
    { method: 'POST', path: `${A}/jobs/:id/retry`, auth: M, handler: (ctx) => s.retryJob(Number(ctx.params.id)) },
    { method: 'POST', path: `${A}/jobs/:id/delete`, auth: M, handler: (ctx) => s.deleteJob(Number(ctx.params.id)) },
    { method: 'POST', path: `${A}/dead/retry-all`, auth: M, handler: () => s.retryAllDead() },
    { method: 'POST', path: `${A}/daily-now`, auth: M, handler: () => s.sendDailyNow() },
    { method: 'POST', path: `${A}/tick`, auth: M, handler: () => s.tick() },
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
 * Chạy 1 route: kiểm quyền, bắt lỗi. ctx: { body, query, params, actor, can(perm) }.
 * @returns {Promise<{status:number, json:any}>}
 */
export async function runRoute(route, ctx) {
  try {
    if (route.auth !== 'public' && !(await ctx.can(route.auth))) return { status: 403, json: { ok: false, msg: 'Không có quyền hoặc phiên quản trị đã hết hạn.' } };
    const r = await route.handler(ctx);
    return { status: r && r.ok === false ? 400 : 200, json: r };
  } catch (e) {
    console.error('[bao-don]', e && e.message);
    return { status: 500, json: { ok: false, msg: 'Lỗi máy chủ, thử lại sau.' } };
  }
}
