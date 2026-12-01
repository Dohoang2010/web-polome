// BẢNG ĐƯỜNG DẪN – không phụ thuộc framework. express-router.js (Polome thật) và demo/server.mjs (node:http) cùng dùng.
import { HttpError, str } from './util.js';
import { hienThi, lichNam, CHU_DE, HIEU_UNG, QUY_TAC, TRANG_HIEU_UNG } from './le-hoi.js';
import { COLORS, PRESETS, FONTS, HOME_BLOCKS } from './theme.js';
import { homNayVN } from './am-lich.js';

/** Cookie giữ link xem thử sau khi mở ?xem=… (để bấm sang trang khác vẫn thấy bản xem thử). HttpOnly, hết hạn theo link. */
export const PREVIEW_COOKIE = 'pl_xem';
export const PERMS = { VIEW: 'giao-dien.view', EDIT: 'giao-dien.edit', PUBLISH: 'giao-dien.publish' };

export function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((kv) => { const i = kv.indexOf('='); if (i > 0) { try { out[kv.slice(0, i).trim()] = decodeURIComponent(kv.slice(i + 1).trim()); } catch { /* bỏ */ } } });
  return out;
}
/** Tham số query của request (Express: req.query; node:http: đọc từ req.url). */
export function queryOf(req) {
  if (req && req.query && typeof req.query === 'object') return req.query;
  try { return Object.fromEntries(new URL((req && req.url) || '/', 'http://x').searchParams); } catch { return {}; }
}
export function cookieString(name, value, maxAgeSec, secure) {
  return `${name}=${encodeURIComponent(value)}; Max-Age=${Math.max(0, Math.round(maxAgeSec))}; Path=/; SameSite=Lax; HttpOnly${secure ? '; Secure' : ''}`;
}

const A = '/api/giao-dien';
const KEY_AUTH = { 'key:view': 'view', 'key:edit': 'edit', 'key:publish': 'publish' };

/**
 * @param {{settings:any, themeCss:(req:any)=>Promise<any>, now:()=>number, shopName:string}} api
 * auth: 'public' | 'perm:<quyền>' | 'key:view' | 'key:edit' | 'key:publish' (quyền lấy theo khoá :key đã đăng ký)
 */
export function buildRoutes(api) {
  const s = api.settings;
  return [
    // ----- công khai -----
    { method: 'GET', path: '/giao-dien/theme.css', auth: 'public', handler: async (ctx) => {
      const r = await api.themeCss(ctx.req);
      return { __css: r.css, cache: r.preview ? 'no-store' : (ctx.query.v === r.hash ? 'public, max-age=31536000, immutable' : 'public, max-age=300') };
    } },
    { method: 'GET', path: `${A}/le-hoi`, auth: 'public', handler: async (ctx) => {
      const ov = await ctx.overrides();
      const cfg = ov && ov.data && ov.data['le-hoi'] !== undefined ? ov.data['le-hoi'] : (await s.getPublished('le-hoi')).data;
      const xem = ov && ov.data ? { xemId: str(ctx.query.le, 40), xemNgay: str(ctx.query.le_ngay, 10) } : {};   // chọn ngày / chiến dịch chỉ khi đang xem thử
      const r = hienThi(cfg, api.now(), { path: str(ctx.query.path || '/', 200), shopName: api.shopName, ...xem });
      return { ok: true, ...r, __cache: ov ? 'no-store' : 'public, max-age=300' };
    } },

    // ----- quản trị -----
    { method: 'GET', path: `${A}/admin/me`, auth: `perm:${PERMS.VIEW}`, handler: async (ctx) => {
      const keys = [];
      for (const k of s.keys()) keys.push({ key: k.key, label: k.label, view: await ctx.can(k.perms.view), edit: await ctx.can(k.perms.edit), publish: await ctx.can(k.perms.publish) });
      return { ok: true, actor: ctx.actor, keys: keys.filter((k) => k.view) };
    } },
    { method: 'GET', path: `${A}/admin/thong-tin`, auth: `perm:${PERMS.VIEW}`, handler: () => ({ ok: true, colors: COLORS, presets: PRESETS, fonts: Object.keys(FONTS), homeBlocks: HOME_BLOCKS,
      chuDe: CHU_DE, hieuUng: HIEU_UNG, quyTac: QUY_TAC, trangHieuUng: TRANG_HIEU_UNG, namNay: homNayVN(api.now()).y }) },
    { method: 'GET', path: `${A}/admin/cai-dat/:key`, auth: 'key:view', handler: (ctx) => s.getEditing(ctx.params.key) },
    { method: 'GET', path: `${A}/admin/cai-dat/:key/mac-dinh`, auth: 'key:view', handler: (ctx) => s.getDefaults(ctx.params.key) },
    { method: 'POST', path: `${A}/admin/cai-dat/:key/nhap`, auth: 'key:edit', handler: (ctx) => s.saveDraft(ctx.params.key, ctx.body.data, ctx.actor) },
    { method: 'POST', path: `${A}/admin/cai-dat/:key/bo-nhap`, auth: 'key:edit', handler: (ctx) => s.discardDraft(ctx.params.key, ctx.actor) },
    { method: 'POST', path: `${A}/admin/cai-dat/:key/xuat-ban`, auth: 'key:publish', handler: (ctx) => s.publish(ctx.params.key, ctx.actor, ctx.body.note) },
    { method: 'GET', path: `${A}/admin/cai-dat/:key/lich-su`, auth: 'key:view', handler: (ctx) => s.history(ctx.params.key, Number(ctx.query.limit) || 50) },
    { method: 'GET', path: `${A}/admin/cai-dat/:key/so-sanh`, auth: 'key:view', handler: (ctx) => s.compare(ctx.params.key, str(ctx.query.tu || 'published', 20), str(ctx.query.den || 'draft', 20)) },
    { method: 'POST', path: `${A}/admin/cai-dat/:key/khoi-phuc`, auth: 'key:edit', handler: (ctx) => s.restore(ctx.params.key, ctx.body.version, ctx.actor) },
    { method: 'GET', path: `${A}/admin/xem-thu`, auth: `perm:${PERMS.VIEW}`, handler: () => s.listPreviews() },
    { method: 'POST', path: `${A}/admin/xem-thu`, auth: `perm:${PERMS.EDIT}`, handler: (ctx) => s.createPreview(ctx.body.keys, ctx.actor, ctx.body.hours) },
    { method: 'POST', path: `${A}/admin/xem-thu/:id/thu-hoi`, auth: `perm:${PERMS.EDIT}`, handler: (ctx) => s.revokePreview(ctx.params.id, ctx.actor) },
    { method: 'GET', path: `${A}/admin/le-hoi/lich`, auth: `perm:${PERMS.VIEW}`, handler: async (ctx) => {
      const nam = Math.max(2000, Math.min(2100, Number(ctx.query.nam) || homNayVN(api.now()).y));
      const cfg = (await s.getEditing('le-hoi')).data;
      const dang = hienThi(cfg, api.now(), { path: '/' });
      return { ok: true, nam, lich: lichNam(cfg, nam), dangChay: dang.cd ? { id: dang.cd.id, ten: dang.cd.ten, bd: dang.cd.bd, kt: dang.cd.kt } : null };
    } },
    { method: 'GET', path: `${A}/admin/nhat-ky`, auth: `perm:${PERMS.VIEW}`, handler: async () => ({ ok: true, list: await s.listLog(200) }) },
  ];
}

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
 * Chạy một route: kiểm quyền, bắt lỗi. Trả { status, json } | { status, css, cache }.
 * ctx: { req, body, query, params, actor, can(perm), overrides(), keyPerms(key) }
 */
export async function runRoute(route, ctx) {
  try {
    let perm = null;
    if (route.auth.startsWith('perm:')) perm = route.auth.slice(5);
    else if (KEY_AUTH[route.auth]) { const k = ctx.keyPerms(ctx.params.key); if (!k) throw new HttpError(404, 'Không có mục cấu hình này'); perm = k[KEY_AUTH[route.auth]]; }
    if (perm && !(await ctx.can(perm))) return { status: 403, json: { ok: false, msg: 'Không có quyền hoặc phiên quản trị đã hết hạn.' } };
    const r = await route.handler(ctx);
    if (r && r.__css !== undefined) return { status: 200, css: r.__css, cache: r.cache };
    const cache = r && r.__cache; if (r) delete r.__cache;
    return { status: r && r.ok === false ? 400 : 200, json: r, cache: cache || 'no-store' };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, json: { ok: false, msg: e.message } };
    console.error('[giao-dien]', e);
    return { status: 500, json: { ok: false, msg: 'Lỗi máy chủ, thử lại sau.' } };
  }
}
