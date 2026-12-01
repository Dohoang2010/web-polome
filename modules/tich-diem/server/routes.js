// BẢNG ĐƯỜNG DẪN API – không phụ thuộc framework.
// express-router.js (Polome thật) và demo/server.mjs (node:http) cùng dùng bảng này.
import { HttpError, normPhone } from './util.js';
import { PERMS } from './labels.js';

export const API = '/api/tich-diem';
const A = API + '/admin';
const q = (ctx, k, n = 40) => String(ctx.query[k] ?? '').slice(0, n);
const filters = (ctx) => ({ from: q(ctx, 'tu', 10), to: q(ctx, 'den', 10), phone: q(ctx, 'sdt', 15), source: q(ctx, 'nguon', 20), status: q(ctx, 'trangThai', 20), page: q(ctx, 'trang', 6), perPage: q(ctx, 'moiTrang', 4) });
const me = (ctx) => normPhone(ctx.user && ctx.user.phone);

/**
 * @param {ReturnType<import('./service.js').createLoyaltyService>} s
 * auth: 'public' | 'user' (cần đăng nhập tài khoản Polome) | một quyền | mảng quyền (có 1 trong các quyền là được)
 */
export function buildRoutes(s) {
  return [
    // ----- công khai -----
    { method: 'GET', path: `${API}/diem-danh/cau-hinh`, auth: 'public', handler: () => s.checkinPublicConfig() },
    { method: 'GET', path: `${API}/gioi-thieu/cau-hinh`, auth: 'public', handler: () => s.referralPublicConfig() },
    { method: 'POST', path: `${API}/gioi-thieu/kiem-tra`, auth: 'public', handler: (ctx) => s.checkReferralCode(ctx.body.ref, ctx.body.phone || (ctx.user && ctx.user.phone)) },
    // Xem trước ưu đãi ở trang thanh toán (không ghi). Dùng điểm / voucher cần đăng nhập đúng SĐT.
    { method: 'POST', path: `${API}/uu-dai/xem-truoc`, auth: 'public', handler: (ctx) => {
      // Chống dò SĐT qua mã giới thiệu: cùng giới hạn với kiểm tra mã (20 lần / giờ / cặp), và 120 lần / 10 phút mỗi SĐT.
      const p = normPhone(ctx.body.phone); const ref = normPhone(ctx.body.referralCode);
      if (!ctx.rate('xt_' + p, 120, 600) || (ctx.body.useReferral && ref && !ctx.rate(`gtkt_${p}_${ref}`, 20, 3600))) return { ok: false, code: 'RATE_LIMIT', msg: 'Bạn thử lại sau ít phút nhé' };
      return s.quote(ctx.user, ctx.body);
    } },

    // ----- khách đang đăng nhập -----
    { method: 'GET', path: `${API}/diem-danh`, auth: 'user', handler: (ctx) => s.checkinOverview(me(ctx), q(ctx, 'thang', 7)) },
    { method: 'POST', path: `${API}/diem-danh`, auth: 'user', handler: (ctx) => {
      if (!ctx.rate('dd_' + me(ctx), 20, 600)) return { ok: false, code: 'RATE_LIMIT', msg: 'Bạn thao tác nhanh quá, thử lại sau ít phút nhé' };
      return s.checkIn(me(ctx), 'button');
    } },
    { method: 'GET', path: `${API}/voucher`, auth: 'user', handler: (ctx) => s.myVouchers(me(ctx)) },
    { method: 'POST', path: `${API}/voucher/kiem-tra`, auth: 'user', handler: (ctx) => s.validateVoucher(ctx.user, { code: ctx.body.code, goodsTotal: ctx.body.goodsTotal, lines: ctx.body.lines, orderCode: ctx.body.orderCode }) },
    { method: 'GET', path: `${API}/gioi-thieu`, auth: 'user', handler: (ctx) => s.myReferral(me(ctx)) },
    { method: 'GET', path: `${API}/diem`, auth: 'user', handler: (ctx) => s.myPoints(me(ctx)) },

    // ----- quản trị -----
    { method: 'GET', path: `${A}/me`, auth: [PERMS.LOY_VIEW, PERMS.REF_VIEW, PERMS.PTS_VIEW], handler: async (ctx) => {
      const perms = {}; for (const p of Object.values(PERMS)) perms[p] = !!(await ctx.can(p));
      return { ok: true, actor: ctx.actor, perms };
    } },
    { method: 'GET', path: `${A}/diem-danh/tong-quan`, auth: PERMS.LOY_VIEW, handler: (ctx) => s.checkinStats(filters(ctx)) },
    { method: 'GET', path: `${A}/diem-danh/cau-hinh`, auth: PERMS.LOY_VIEW, handler: () => s.checkinConfigAdmin() },
    { method: 'POST', path: `${A}/diem-danh/cau-hinh`, auth: PERMS.LOY_UPDATE, handler: (ctx) => s.saveCheckinConfig(ctx.body, ctx.actor) },
    { method: 'GET', path: `${A}/diem-danh/lich-su`, auth: PERMS.LOY_VIEW, handler: (ctx) => s.checkinHistory(filters(ctx)) },
    { method: 'GET', path: `${A}/voucher`, auth: PERMS.LOY_VIEW, handler: (ctx) => s.voucherList(filters(ctx)) },
    { method: 'POST', path: `${A}/voucher/:code/thu-hoi`, auth: PERMS.LOY_UPDATE, handler: (ctx) => s.revokeVoucher(ctx.params.code, ctx.body.reason, ctx.actor) },
    { method: 'GET', path: `${A}/gioi-thieu`, auth: PERMS.REF_VIEW, handler: () => s.referralOverview() },
    { method: 'GET', path: `${A}/gioi-thieu/cau-hinh`, auth: [PERMS.REFSET_VIEW, PERMS.REF_VIEW], handler: () => s.referralConfigAdmin() },
    { method: 'POST', path: `${A}/gioi-thieu/cau-hinh`, auth: PERMS.REFSET_UPDATE, handler: (ctx) => s.saveReferralConfig(ctx.body, ctx.actor) },
    { method: 'POST', path: `${A}/gioi-thieu/xu-ly`, auth: PERMS.REF_UPDATE, handler: (ctx) => s.runNow(ctx.actor) },
    { method: 'GET', path: `${A}/diem`, auth: PERMS.PTS_VIEW, handler: () => s.wallets() },
    { method: 'GET', path: `${A}/diem/lich-su`, auth: PERMS.PTS_VIEW, handler: (ctx) => s.pointsHistory(q(ctx, 'sdt', 15)) },
    { method: 'POST', path: `${A}/diem/dieu-chinh`, auth: PERMS.PTS_ADJUST, handler: (ctx) => s.adjustPoints(ctx.body, ctx.actor) },
    { method: 'GET', path: `${A}/nhat-ky`, auth: [PERMS.LOY_VIEW, PERMS.REF_VIEW, PERMS.PTS_VIEW], handler: () => s.listLog(300) },
    { method: 'GET', path: `${A}/xuat/:kind`, auth: 'export', handler: async (ctx) => {
      const kind = String(ctx.params.kind).replace(/\.csv$/, '');
      const need = { 'gioi-thieu': PERMS.REF_EXPORT, 'vi-diem': PERMS.PTS_EXPORT, 'giao-dich': PERMS.PTS_EXPORT, 'diem-danh': PERMS.LOY_VIEW, voucher: PERMS.LOY_VIEW }[kind];
      if (!need || !(await ctx.can(need))) throw new HttpError(403, 'Không có quyền xuất báo cáo này');
      const f = await s.exportCsv(kind, filters(ctx));
      return { __file: { filename: f.filename, content: f.content, type: 'text/csv; charset=utf-8' } };
    } },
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
 * Chạy một route: kiểm tra đăng nhập / quyền, bắt lỗi, trả { status, json | file }.
 * ctx: { body, query, params, user, actor, can(perm), rate(key, max, windowSec) }
 */
export async function runRoute(route, ctx) {
  try {
    const a = route.auth;
    if (a === 'user' && !(ctx.user && ctx.user.phone)) return { status: 401, json: { ok: false, code: 'LOGIN', msg: 'Bạn đăng nhập tài khoản trước nhé.' } };
    if (a !== 'public' && a !== 'user' && a !== 'export') {
      const list = Array.isArray(a) ? a : [a]; let ok = false;
      for (const p of list) if (await ctx.can(p)) { ok = true; break; }
      if (!ok) return { status: 403, json: { ok: false, msg: 'Không có quyền hoặc phiên quản trị đã hết hạn.' } };
    }
    const r = await route.handler(ctx);
    if (r && r.__file) return { status: 200, file: r.__file };
    return { status: r && r.ok === false ? (r.code === 'RATE_LIMIT' ? 429 : 400) : 200, json: r };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, json: { ok: false, msg: e.message } };
    console.error('[tich-diem]', e);
    return { status: 500, json: { ok: false, msg: 'Lỗi máy chủ, thử lại sau.' } };
  }
}
