// GẮN VÀO EXPRESS CỦA POLOME. Gói không cài Express: Polome truyền `express` của mình vào (gói không có dependency).
//
//   import express from 'express';
//   import { createAffiliate } from './modules/01-doi-tac-affiliate/server/index.js';
//   const aff = createAffiliate({ store, siteUrl: 'https://polome.vn', hooks: { listProducts, sendEmail } });
//   app.use(aff.router({ express, hooks: { getCurrentUser, isAdmin, can, adminName } }));
//
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRoutes, cookieString, readClickId, runRoute } from './routes.js';

const DEFAULT_PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

/**
 * @param {object} o
 * @param {any} o.express module express của Polome
 * @param {object} o.service kết quả createAffiliateService(...)
 * @param {object} o.hooks
 *   getCurrentUser(req) → {id, phone, name?, email?} | null   (tài khoản khách đang đăng nhập)
 *   isAdmin(req) → boolean                                    (đang đăng nhập trang quản trị)
 *   can?(req, perm) → boolean   perm: affiliate.view | affiliate.update | affiliate.settings | affiliate.pay (mặc định = isAdmin)
 *   adminName?(req) → string    tên người thao tác, ghi vào nhật ký
 *   adminLoginUrl?: string      mặc định '/admin/login'
 * @param {string} [o.publicDir] thư mục public/ của gói
 * @param {boolean} [o.pages=true] có phục vụ trang /doi-tac, /admin/doi-tac và /doi-tac/assets/* hay không
 */
export function createAffiliateRouter({ express, service, hooks, publicDir = DEFAULT_PUBLIC, pages = true }) {
  if (!express || !express.Router) throw new Error('Thiếu tham số express');
  if (!hooks || typeof hooks.getCurrentUser !== 'function' || typeof hooks.isAdmin !== 'function') throw new Error('Cần hooks.getCurrentUser và hooks.isAdmin');
  const can = (req, perm) => (hooks.can ? hooks.can(req, perm) : hooks.isAdmin(req));
  const router = express.Router();
  const json = express.json({ limit: '200kb' });

  for (const r of buildRoutes(service)) {
    const mws = r.method === 'POST' ? [json] : [];
    router[r.method.toLowerCase()](r.path, ...mws, async (req, res, next) => {
      try {
        // Chỉ nhận JSON cho lệnh ghi: trình duyệt không gửi JSON chéo trang nếu không qua CORS → chặn CSRF cơ bản
        if (r.method === 'POST' && !req.is('application/json')) return res.status(415).json({ ok: false, msg: 'Cần gửi dữ liệu dạng JSON' });
        const cookies = [];
        const ctx = {
          body: req.body || {}, query: req.query || {}, params: req.params || {},
          user: await hooks.getCurrentUser(req),
          actor: hooks.adminName ? String((await hooks.adminName(req)) || 'quản trị') : 'quản trị',
          can: (perm) => can(req, perm),
          clickId: readClickId(req),
          setCookie: (n, v, age) => cookies.push(cookieString(n, v, age, req.secure)),
        };
        const out = await runRoute(r, ctx);
        if (cookies.length) res.append('Set-Cookie', cookies);
        res.set('Cache-Control', 'no-store');
        if (out.redirect) return res.redirect(302, out.redirect);
        if (out.file) {
          res.set('Content-Type', out.file.type);
          res.set('Content-Disposition', `attachment; filename="${out.file.filename}"`);
          return res.status(200).send(out.file.content);
        }
        return res.status(out.status).json(out.json);
      } catch (e) { return next(e); }
    });
  }

  if (pages) {
    router.get('/doi-tac', (req, res) => res.sendFile(join(publicDir, 'doi-tac.html')));
    router.get('/admin/doi-tac', async (req, res) => {
      if (!(await hooks.isAdmin(req))) return res.redirect(302, hooks.adminLoginUrl || '/admin/login');
      res.set('Cache-Control', 'no-store');
      return res.sendFile(join(publicDir, 'admin-doi-tac.html'));
    });
    router.use('/doi-tac/assets', express.static(publicDir, { index: false, maxAge: '1h' }));
  }
  return router;
}
