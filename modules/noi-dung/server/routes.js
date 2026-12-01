// BẢNG ĐƯỜNG DẪN – không phụ thuộc framework. express-router.js (Polome thật) và demo/server.mjs (node:http) cùng dùng bảng này.
import { HttpError } from './util.js';
import { PERMS } from './config.js';

const A = '/api/noi-dung';
const ADM = `${A}/admin`;
const q = (ctx, k, n = 80) => String(ctx.query[k] ?? '').slice(0, n);

/**
 * @param {object} s createContentService(...)
 * @param {object} c createCoverService(...)
 * @returns {Array<{method:string, path:string, auth:string, big?:boolean, handler:(ctx)=>Promise<any>}>}
 * auth: 'public' | một quyền trong PERMS. big = nhận JSON lớn (ảnh base64).
 */
export function buildRoutes(s, c) {
  return [
    // ----- công khai (JSON) -----
    { method: 'GET', path: `${A}/banners`, auth: 'public', handler: () => s.publicBanners() },
    { method: 'GET', path: `${A}/menu`, auth: 'public', handler: (ctx) => s.publicMenu(q(ctx, 'path', 200)) },

    // ----- quản trị -----
    { method: 'GET', path: `${ADM}/me`, auth: PERMS.VIEW, handler: async (ctx) => {
      const perms = {}; for (const [k, v] of Object.entries(PERMS)) perms[k.toLowerCase()] = await ctx.can(v);
      return { ok: true, actor: ctx.actor, perms };
    } },
    { method: 'GET', path: `${ADM}/banners`, auth: PERMS.VIEW, handler: () => s.listBannersAdmin() },
    { method: 'POST', path: `${ADM}/banners`, auth: PERMS.BANNER, handler: (ctx) => s.saveBanner(ctx.body, ctx.actor) },
    { method: 'POST', path: `${ADM}/banners/reorder`, auth: PERMS.BANNER, handler: (ctx) => s.reorderBanners(ctx.body.ids, ctx.actor) },
    { method: 'POST', path: `${ADM}/banners/:id/delete`, auth: PERMS.BANNER, handler: (ctx) => s.deleteBanner(ctx.params.id, ctx.actor) },

    { method: 'GET', path: `${ADM}/media`, auth: PERMS.VIEW, handler: (ctx) => s.listMediaAdmin({ q: q(ctx, 'q') }) },
    { method: 'POST', path: `${ADM}/media`, auth: PERMS.MEDIA, big: true, handler: (ctx) => s.uploadMedia(ctx.body, ctx.actor) },
    { method: 'POST', path: `${ADM}/media/:id`, auth: PERMS.MEDIA, handler: (ctx) => s.updateMedia(ctx.params.id, ctx.body, ctx.actor) },
    { method: 'POST', path: `${ADM}/media/:id/delete`, auth: PERMS.MEDIA, handler: (ctx) => s.deleteMedia(ctx.params.id, ctx.actor) },

    { method: 'GET', path: `${ADM}/posts`, auth: PERMS.VIEW, handler: (ctx) => s.listPostsAdmin({ kind: q(ctx, 'kind', 10), q: q(ctx, 'q') }) },
    { method: 'GET', path: `${ADM}/posts/:id`, auth: PERMS.VIEW, handler: (ctx) => s.getPostAdmin(ctx.params.id) },
    { method: 'POST', path: `${ADM}/posts`, auth: PERMS.CONTENT, big: true, handler: (ctx) => s.savePost(ctx.body, ctx.actor) },
    { method: 'POST', path: `${ADM}/posts/:id/delete`, auth: PERMS.CONTENT, handler: (ctx) => s.deletePost(ctx.params.id, ctx.actor) },
    { method: 'POST', path: `${ADM}/sanitize`, auth: PERMS.CONTENT, big: true, handler: (ctx) => s.previewHtml(ctx.body.html) },

    { method: 'GET', path: `${ADM}/menu`, auth: PERMS.VIEW, handler: () => s.getMenuAdmin() },
    { method: 'POST', path: `${ADM}/menu`, auth: PERMS.MENU, handler: (ctx) => s.saveMenu(ctx.body.menu, ctx.actor) },

    { method: 'GET', path: `${ADM}/seo`, auth: PERMS.VIEW, handler: () => s.listSeoAdmin() },
    { method: 'POST', path: `${ADM}/seo`, auth: PERMS.SEO, handler: (ctx) => s.saveSeo(ctx.body, ctx.actor) },
    { method: 'POST', path: `${ADM}/seo/delete`, auth: PERMS.SEO, handler: (ctx) => s.deleteSeo(ctx.body.path, ctx.actor) },
    { method: 'GET', path: `${ADM}/sitemap`, auth: PERMS.VIEW, handler: async () => ({ ok: true, ...(await s.sitemap()) }) },

    { method: 'GET', path: `${ADM}/products`, auth: PERMS.VIEW, handler: () => s.productsForAdmin() },
    { method: 'GET', path: `${ADM}/log`, auth: PERMS.VIEW, handler: async () => ({ ok: true, list: await s.listLog(200) }) },

    { method: 'GET', path: `${ADM}/cover`, auth: PERMS.COVER, handler: () => c.status() },
    { method: 'POST', path: `${ADM}/cover`, auth: PERMS.COVER, big: true, handler: (ctx) => c.start(ctx.body, ctx.actor) },
    { method: 'GET', path: `${ADM}/cover/:id`, auth: PERMS.COVER, handler: (ctx) => c.job(ctx.params.id) },
    { method: 'POST', path: `${ADM}/cover/:id/use`, auth: PERMS.COVER, handler: (ctx) => c.use(ctx.params.id, ctx.body, ctx.actor) },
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
 * Chạy một route: kiểm quyền, bắt lỗi, trả { status, json }.
 * ctx: { body, query, params, actor, can(perm) }
 */
export async function runRoute(route, ctx) {
  try {
    if (route.auth !== 'public' && !(await ctx.can(route.auth))) return { status: 403, json: { ok: false, msg: 'Không có quyền hoặc phiên quản trị đã hết hạn.' } };
    const r = await route.handler(ctx);
    return { status: r && r.ok === false ? 400 : 200, json: r };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, json: { ok: false, msg: e.message } };
    console.error('[noi-dung]', e);
    return { status: 500, json: { ok: false, msg: 'Lỗi máy chủ, thử lại sau.' } };
  }
}
