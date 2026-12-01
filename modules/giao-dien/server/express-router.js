// GẮN VÀO EXPRESS CỦA POLOME. Gói không cài Express: Polome truyền `express` của mình vào.
//   const gd = createGiaoDien({ store, hooks: { isAdmin, can, adminName } });
//   app.use(gd.router({ express }));          // đặt TRƯỚC các route trang của Polome để cookie xem thử được đặt kịp
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRoutes, matchRoute, runRoute, cookieString, PREVIEW_COOKIE } from './routes.js';

const DEFAULT_PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

/**
 * @param {object} o
 * @param {any} o.express module express của Polome
 * @param {object} o.api phần nội bộ do createGiaoDien truyền vào
 * @param {string} [o.publicDir]
 * hooks (truyền ở createGiaoDien hoặc router):
 *   isAdmin(req) → boolean          đang đăng nhập trang quản trị
 *   can?(req, perm) → boolean       perm: giao-dien.view | giao-dien.edit | giao-dien.publish (+ quyền riêng của gói khác). Mặc định = isAdmin
 *   adminName?(req) → string        tên người thao tác, ghi vào lịch sử phiên bản
 *   adminLoginUrl?: string          mặc định '/admin/login'
 */
export function createGiaoDienRouter({ express, api, publicDir = DEFAULT_PUBLIC }) {
  if (!express || !express.Router) throw new Error('Thiếu tham số express');
  const hooks = api.hooks || {};
  if (typeof hooks.isAdmin !== 'function') throw new Error('Cần hooks.isAdmin');
  const can = (req, perm) => (hooks.can ? hooks.can(req, perm) : hooks.isAdmin(req));
  const routes = buildRoutes(api);
  const keyPerms = (key) => (api.settings.keys().find((k) => k.key === key) || {}).perms || null;
  const router = express.Router();
  const json = express.json({ limit: '300kb' });

  // Mở link xem thử: đặt cookie để bấm sang trang khác vẫn xem thử; ?xem=thoat để thoát.
  router.use(async (req, res, next) => {
    try {
      const t = req.method === 'GET' && req.query && req.query.xem;
      if (t === 'thoat') res.append('Set-Cookie', cookieString(PREVIEW_COOKIE, '', 0, req.secure));
      else if (t) { const r = await api.settings.resolvePreview(String(t)); if (r.ok) res.append('Set-Cookie', cookieString(PREVIEW_COOKIE, String(t), (r.exp - api.now()) / 1000, req.secure)); }
      next();
    } catch (e) { next(e); }
  });

  for (const r of routes) {
    const mws = r.method === 'POST' ? [json] : [];
    router[r.method.toLowerCase()](r.path, ...mws, async (req, res, next) => {
      try {
        // Lệnh ghi chỉ nhận JSON: trình duyệt không gửi JSON chéo trang nếu không qua CORS → chặn CSRF cơ bản
        if (r.method === 'POST' && !req.is('application/json')) return res.status(415).json({ ok: false, msg: 'Cần gửi dữ liệu dạng JSON' });
        const ctx = {
          req, body: req.body || {}, query: req.query || {}, params: req.params || {},
          actor: hooks.adminName ? String((await hooks.adminName(req)) || 'quản trị') : 'quản trị',
          can: (perm) => can(req, perm), keyPerms, overrides: () => api.readOverrides(req),
        };
        const out = await runRoute(r, ctx);
        if (out.css !== undefined) { res.set('Content-Type', 'text/css; charset=utf-8'); res.set('Cache-Control', out.cache); return res.status(200).send(out.css); }
        res.set('Cache-Control', out.cache || 'no-store');
        return res.status(out.status).json(out.json);
      } catch (e) { return next(e); }
    });
  }

  router.get('/admin/giao-dien', async (req, res) => {
    if (!(await can(req, 'giao-dien.view'))) return res.redirect(302, hooks.adminLoginUrl || '/admin/login');
    res.set('Cache-Control', 'no-store');
    return res.sendFile(join(publicDir, 'admin-giao-dien.html'));
  });
  router.use('/giao-dien/assets', express.static(publicDir, { index: false, maxAge: '1h' }));
  return router;
}
