// BẢNG ĐƯỜNG DẪN API – không phụ thuộc framework.
// express-router.js (Polome thật) và demo/server.mjs (node:http) cùng dùng bảng này.
import { PERMS } from './config.js';
import { HttpError, safeEqual } from './util.js';

export const API = '/api/cskh';
const A = API;
const q = (ctx, k, n = 80) => String(ctx.query[k] ?? '').slice(0, n);

/**
 * @param {ReturnType<import('./service.js').createCskhService>} s
 * @param {{chatApiKey?:string}} [secrets] khoá cho phần mềm chat ngoài (để trống = tắt cổng /ext)
 * @returns {Array<{method:string, path:string, auth:string, raw?:boolean, handler:(ctx)=>Promise<any>}>}
 * auth: 'public' | 'user' (cần đăng nhập tài khoản khách) | 'admin' (có ít nhất 1 quyền cskh.*) | một quyền trong PERMS | 'apikey'
 */
export function buildRoutes(s, secrets = {}) {
  const ext = (ctx) => { if (!secrets.chatApiKey || !safeEqual(ctx.apiKey, secrets.chatApiKey)) throw new HttpError(401, 'Sai hoặc chưa cấu hình khoá API chat'); };
  return [
    // ----- công khai / khách -----
    { method: 'GET', path: `${A}/config`, auth: 'public', handler: async () => s.publicConfig() },
    { method: 'GET', path: `${A}/reviews`, auth: 'public', handler: (ctx) => s.reviews.forProduct(q(ctx, 'productId'), ctx.user) },
    { method: 'GET', path: `${A}/reviews/summary`, auth: 'public', handler: (ctx) => s.reviews.summary(q(ctx, 'ids', 4000).split(',').map((x) => x.trim()).filter(Boolean)) },
    { method: 'POST', path: `${A}/reviews`, auth: 'user', handler: (ctx) => s.reviews.submit(ctx.user, ctx.body) },
    { method: 'POST', path: `${A}/upload`, auth: 'public', raw: true, handler: async (ctx) => {
      const r = await s.upload(ctx.raw, { purpose: q(ctx, 'for', 10), s: q(ctx, 's', 40), user: ctx.user, ip: ctx.ip });
      if (!r.ok && r.status) throw new HttpError(r.status, r.msg);
      return r;
    } },
    { method: 'GET', path: `${A}/products`, auth: 'public', handler: (ctx) => s.products(q(ctx, 'q')) },
    { method: 'POST', path: `${A}/chat/start`, auth: 'public', handler: (ctx) => s.chat.start(ctx.user, ctx.body, { ip: ctx.ip }) },
    { method: 'POST', path: `${A}/chat/send`, auth: 'public', handler: (ctx) => s.chat.send(ctx.user, ctx.body, { ip: ctx.ip }) },
    { method: 'GET', path: `${A}/chat/poll`, auth: 'public', handler: (ctx) => s.chat.poll(ctx.user, { s: q(ctx, 's', 40), after: q(ctx, 'after', 20) }) },
    { method: 'POST', path: `${A}/chat/read`, auth: 'public', handler: (ctx) => s.chat.read(ctx.user, ctx.body) },
    { method: 'POST', path: `${A}/chat/orders`, auth: 'public', handler: (ctx) => s.chat.orderPicker(ctx.user, ctx.body, { ip: ctx.ip }) },
    { method: 'GET', path: `${A}/chat/my-orders`, auth: 'user', handler: (ctx) => s.chat.myOrders(ctx.user) },
    { method: 'POST', path: `${A}/callback`, auth: 'public', handler: (ctx) => s.callbacks.request(ctx.user, ctx.body, { ip: ctx.ip }) },

    // ----- quản trị -----
    { method: 'GET', path: `${A}/admin/summary`, auth: 'admin', handler: async (ctx) => ({ ...(await s.adminSummary()), actor: ctx.actor,
      perms: { review: await ctx.can(PERMS.REVIEW), chat: await ctx.can(PERMS.CHAT), callback: await ctx.can(PERMS.CALLBACK) },
      templates: s.cfg.chat.staffTemplates, adminPollSec: s.cfg.chat.adminPollSec }) },
    { method: 'GET', path: `${A}/admin/reviews`, auth: PERMS.REVIEW, handler: (ctx) => s.reviews.adminList({ status: q(ctx, 'status', 20) }) },
    { method: 'POST', path: `${A}/admin/reviews/:id`, auth: PERMS.REVIEW, handler: (ctx) => s.reviews.adminAction(ctx.params.id, { action: ctx.body.action, reply: ctx.body.reply }, ctx.actor) },
    { method: 'GET', path: `${A}/admin/chats`, auth: PERMS.CHAT, handler: () => s.chat.adminList() },
    { method: 'GET', path: `${A}/admin/chats/:id`, auth: PERMS.CHAT, handler: (ctx) => s.chat.adminOpen(ctx.params.id, { after: q(ctx, 'after', 20) }) },
    { method: 'POST', path: `${A}/admin/chats/:id/reply`, auth: PERMS.CHAT, handler: (ctx) => s.chat.adminReply(ctx.params.id, ctx.body, ctx.actor) },
    { method: 'POST', path: `${A}/admin/chats/:id/upload`, auth: PERMS.CHAT, raw: true, handler: async (ctx) => {
      const r = await s.upload(ctx.raw, { purpose: 'chat', s: ctx.params.id, staff: true });
      if (!r.ok && r.status) throw new HttpError(r.status, r.msg);
      return r;
    } },
    { method: 'GET', path: `${A}/admin/products`, auth: PERMS.CHAT, handler: (ctx) => s.products(q(ctx, 'q')) },
    { method: 'GET', path: `${A}/admin/callbacks`, auth: PERMS.CALLBACK, handler: (ctx) => s.callbacks.adminList({ status: q(ctx, 'status', 20) }) },
    { method: 'POST', path: `${A}/admin/callbacks/:id`, auth: PERMS.CALLBACK, handler: (ctx) => s.callbacks.adminUpdate(ctx.params.id, ctx.body, ctx.actor) },
    { method: 'GET', path: `${A}/admin/log`, auth: 'admin', handler: async () => ({ ok: true, list: await s.listLog(200) }) },

    // ----- phần mềm chat ngoài (HCK chatApi: ds / xem / traLoi). Khoá gửi ở header X-Api-Key, không để trong URL. -----
    { method: 'GET', path: `${A}/ext/chats`, auth: 'apikey', handler: (ctx) => { ext(ctx); return s.chat.adminList(); } },
    { method: 'GET', path: `${A}/ext/chats/:id`, auth: 'apikey', handler: (ctx) => { ext(ctx); return s.chat.adminOpen(ctx.params.id, { after: q(ctx, 'after', 20) }); } },
    { method: 'POST', path: `${A}/ext/chats/:id/reply`, auth: 'apikey', handler: (ctx) => { ext(ctx); return s.chat.adminReply(ctx.params.id, ctx.body, String(ctx.body.staff || 'Phần mềm chat').slice(0, 40)); } },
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
 * Chạy một route: kiểm tra quyền, bắt lỗi, trả { status, json }.
 * ctx: { body, query, params, user, actor, can(perm), ip, raw?, apiKey? }
 */
export async function runRoute(route, ctx) {
  try {
    if (route.auth === 'user' && !ctx.user) return { status: 401, json: { ok: false, msg: 'Bạn đăng nhập tài khoản trước nhé.' } };
    if (route.auth === 'admin') {
      const any = (await ctx.can(PERMS.REVIEW)) || (await ctx.can(PERMS.CHAT)) || (await ctx.can(PERMS.CALLBACK));
      if (!any) return { status: 403, json: { ok: false, msg: 'Không có quyền hoặc phiên quản trị đã hết hạn.' } };
    }
    if (route.auth.startsWith('cskh.') && !(await ctx.can(route.auth))) return { status: 403, json: { ok: false, msg: 'Không có quyền hoặc phiên quản trị đã hết hạn.' } };
    const r = await route.handler(ctx);
    return { status: r && r.ok === false ? (r.code === 'RATE_LIMITED' ? 429 : 400) : 200, json: r };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, json: { ok: false, msg: e.message } };
    console.error('[cskh]', e);
    return { status: 500, json: { ok: false, msg: 'Lỗi máy chủ, thử lại sau.' } };
  }
}
