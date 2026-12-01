// BẢNG ĐƯỜNG DẪN – không phụ thuộc framework. express-router.js (Polome thật) và demo/server.mjs (node:http) cùng dùng.
import { HttpError, cut } from './util.js';
import { PERMS } from './service.js';

const A = '/api/khuyen-mai';
const KIND = /^(flash|combo|coupon|gift|event)$/;

/**
 * @param {ReturnType<import('./service.js').createPromoService>} s
 * @returns {Array<{method, path, auth, handler(ctx)}>}  auth: 'public' | một quyền trong PERMS
 */
export function buildRoutes(s) {
  const kind = (ctx) => { if (!KIND.test(ctx.params.kind)) throw new HttpError(404, 'Không có mục này'); return ctx.params.kind; };
  return [
    // ----- công khai -----
    { method: 'GET', path: `${A}/flash-sale`, auth: 'public', handler: () => s.publicFlash() },
    { method: 'GET', path: `${A}/gia`, auth: 'public', handler: (ctx) => s.prices(cut(ctx.query.ids, 800)) },
    { method: 'GET', path: `${A}/ma`, auth: 'public', handler: (ctx) => s.coupons(cut(ctx.query.sp, 12)) },
    { method: 'GET', path: `${A}/combo`, auth: 'public', handler: () => s.combos() },
    // Báo giá giỏ: trả đúng dạng /api/quote Polome (+ khối km). Polome có thể gọi s.quotePolome ngay trong /api/quote thay vì route này.
    { method: 'POST', path: `${A}/tinh-gio`, auth: 'public', handler: (ctx) => s.quotePolome(ctx.body, ctx.user) },
    { method: 'GET', path: '/su-kien/:slug', auth: 'public', handler: async (ctx) => {
      const preview = String(ctx.query['xem-thu'] || '') === '1' && (await ctx.can(PERMS.VIEW));
      const page = await s.eventPage(ctx.params.slug, { preview });
      return { __page: page };
    } },

    // ----- quản trị -----
    { method: 'GET', path: `${A}/admin/all`, auth: PERMS.VIEW, handler: async (ctx) => ({ ...(await s.adminAll()), canEdit: await ctx.can(PERMS.EDIT), actor: ctx.actor }) },
    { method: 'POST', path: `${A}/admin/settings`, auth: PERMS.EDIT, handler: (ctx) => s.saveSettings(ctx.body, ctx.actor) },
    { method: 'POST', path: `${A}/admin/thu`, auth: PERMS.VIEW, handler: (ctx) => s.adminTry(ctx.body) },
    { method: 'GET', path: `${A}/admin/log`, auth: PERMS.VIEW, handler: async () => ({ ok: true, list: await s.listLog(200) }) },
    { method: 'POST', path: `${A}/admin/:kind`, auth: PERMS.EDIT, handler: (ctx) => s.saveItem(kind(ctx), ctx.body, ctx.actor) },
    { method: 'POST', path: `${A}/admin/:kind/:id/delete`, auth: PERMS.EDIT, handler: (ctx) => s.deleteItem(kind(ctx), ctx.params.id, ctx.actor) },
    { method: 'POST', path: `${A}/admin/:kind/:id/off`, auth: PERMS.EDIT, handler: (ctx) => s.setOff(kind(ctx), ctx.params.id, !!ctx.body.off, ctx.actor) },
  ];
}

/** Tìm route khớp method + đường dẫn (route cố định đứng trước route có :tham số trong bảng). */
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
 * Chạy 1 route: kiểm quyền, bắt lỗi. Trả { status, json } hoặc { status, page:{status,title,head,body} }.
 * ctx: { body, query, params, user, actor, can(perm) }
 */
export async function runRoute(route, ctx) {
  try {
    if (route.auth !== 'public' && !(await ctx.can(route.auth))) return { status: 403, json: { ok: false, msg: 'Không có quyền hoặc phiên quản trị đã hết hạn.' } };
    const r = await route.handler(ctx);
    if (r && r.__page) return { status: r.__page.status, page: r.__page };
    return { status: r && r.ok === false ? 400 : 200, json: r };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, json: { ok: false, msg: e.message } };
    console.error('[khuyen-mai]', e);
    return { status: 500, json: { ok: false, msg: 'Lỗi máy chủ, thử lại sau.' } };
  }
}
