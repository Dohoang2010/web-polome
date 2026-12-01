// BẢNG ĐƯỜNG DẪN – không phụ thuộc framework. express-router.js (Polome thật) và demo/server.mjs (node:http) cùng dùng.
import { HttpError } from './util.js';
import { renderTierBlock } from './render.js';

export const API = '/api/hang-qua';

/**
 * @param {ReturnType<import('./service.js').createHangQuaService>} s
 * @returns {Array<{ method, path, handler(ctx) }>}  ctx: { body, query, user }
 */
export function buildRoutes(s) {
  return [
    // Khối "Hạng của bạn" ở /tai-khoan. Chưa đăng nhập vẫn trả khối giới thiệu (bậc hạng + nút đăng nhập), không lộ gì của ai.
    { method: 'GET', path: `${API}/hang-cua-toi`, handler: async (ctx) => { const v = await s.myTier(ctx.user); return { ok: true, html: renderTierBlock(v), data: v }; } },
    // Khối giỏ hàng / thanh toán: cùng body với /api/quote của Polome (+ giftChoice, giftOptions).
    { method: 'POST', path: `${API}/gio`, handler: (ctx) => s.cartBox(ctx.body || {}, ctx.user) },
  ];
}

export function matchRoute(routes, method, pathname) {
  return routes.find((r) => r.method === method && r.path === pathname) || null;
}

/** Chạy 1 route, bắt lỗi. Trả { status, json }. */
export async function runRoute(route, ctx) {
  try {
    const r = await route.handler(ctx);
    return { status: r && r.ok === false ? 400 : 200, json: r };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, json: { ok: false, msg: e.message } };
    console.error('[hang-qua]', e && e.message);
    return { status: 500, json: { ok: false, msg: 'Lỗi máy chủ, thử lại sau.' } };
  }
}
