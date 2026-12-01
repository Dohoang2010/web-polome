// BẢNG ĐƯỜNG DẪN API – không phụ thuộc framework. express-router.js (Polome thật) và demo/server.mjs (node:http) dùng chung.
import { HttpError } from './service.js';

export const API = '/api/mua-nhanh';
const s40 = (v) => String(v ?? '').slice(0, 40);

/**
 * @param {ReturnType<import('./service.js').createPayService>} s
 * @returns {Array<{method:string, path:string, handler:(ctx)=>Promise<any>}>}
 * ctx: { body, query, params, user, ip, req }
 */
export function buildRoutes(s) {
  return [
    { method: 'GET', path: `${API}/config`, handler: (ctx) => s.getPublicConfig(ctx.user) },
    { method: 'GET', path: `${API}/product/:id`, handler: (ctx) => s.getProduct(ctx.params.id) },
    { method: 'POST', path: `${API}/orders`, handler: (ctx) => s.placeOrder(ctx.body, { req: ctx.req, ip: ctx.ip }) },
    { method: 'GET', path: `${API}/pay-info`, handler: (ctx) => s.payInfo({ code: s40(ctx.query.ma), phone: s40(ctx.query.sdt), ip: ctx.ip }) },
    { method: 'GET', path: `${API}/last-order`, handler: (ctx) => s.lastOrder(ctx.user) },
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

/** Chạy một route, bắt lỗi. Trả { status, json }. Lỗi nghiệp vụ trả { ok:false, error } (cùng tên trường "error" như /api/orders của Polome). */
export async function runRoute(route, ctx) {
  try {
    const r = await route.handler(ctx);
    return { status: r && r.ok === false ? 400 : 200, json: r };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, json: { ok: false, error: e.message, ...e.extra } };
    console.error('[mua-nhanh]', e);
    return { status: 500, json: { ok: false, error: 'Lỗi máy chủ, thử lại sau.' } };
  }
}

/** IP khách sau nginx: lấy X-Real-IP / phần đầu X-Forwarded-For nếu có, không thì địa chỉ socket. */
export function clientIp(req) {
  const h = (req && req.headers) || {};
  return String(h['x-real-ip'] || String(h['x-forwarded-for'] || '').split(',')[0] || (req && req.socket && req.socket.remoteAddress) || '').trim().slice(0, 64);
}
