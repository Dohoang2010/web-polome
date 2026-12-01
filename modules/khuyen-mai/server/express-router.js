// GẮN VÀO EXPRESS CỦA POLOME. Gói không cài Express: Polome truyền `express` của mình vào (gói không có dependency).
//
//   import express from 'express';
//   import { createPromo } from './modules/09-khuyen-mai-su-kien/server/index.js';
//   const km = createPromo({ store, hooks: { listProducts, customerInfo, shippingFor }, siteUrl: process.env.POLOME_KM_SITE_URL });
//   app.use(km.router({ express, hooks: { getCurrentUser, isAdmin, can, adminName, renderPage } }));
//
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRoutes, runRoute } from './routes.js';
import { htmlDocument } from './render.js';

const DEFAULT_PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

/**
 * @param {object} o
 * @param {any} o.express module express của Polome
 * @param {object} o.service kết quả createPromoService(...)
 * @param {object} o.hooks
 *   getCurrentUser(req) → { id, phone, name? } | null     tài khoản khách đang đăng nhập
 *   isAdmin(req) → boolean                                đang đăng nhập trang quản trị
 *   can?(req, perm) → boolean   perm: promo.view | promo.edit (mặc định = isAdmin)
 *   adminName?(req) → string    tên người thao tác, ghi nhật ký
 *   renderPage?({ title, head, body, req }) → string      bọc trang sự kiện bằng header/footer Polome (thiếu → trang đứng riêng)
 *   adminLoginUrl?: string      mặc định '/admin/login'
 * @param {string} [o.publicDir]
 */
export function createPromoRouter({ express, service, hooks, publicDir = DEFAULT_PUBLIC }) {
  if (!express || !express.Router) throw new Error('Thiếu tham số express');
  if (!hooks || typeof hooks.getCurrentUser !== 'function' || typeof hooks.isAdmin !== 'function') throw new Error('Cần hooks.getCurrentUser và hooks.isAdmin');
  const can = (req, perm) => (hooks.can ? hooks.can(req, perm) : hooks.isAdmin(req));
  const router = express.Router();
  const json = express.json({ limit: '300kb' });

  for (const r of buildRoutes(service)) {
    const mws = r.method === 'POST' ? [json] : [];
    router[r.method.toLowerCase()](r.path, ...mws, async (req, res, next) => {
      try {
        // Chỉ nhận JSON cho lệnh ghi: trình duyệt không gửi JSON chéo trang khi không qua CORS → chặn CSRF cơ bản
        if (r.method === 'POST' && !req.is('application/json')) return res.status(415).json({ ok: false, msg: 'Cần gửi dữ liệu dạng JSON' });
        const ctx = {
          body: req.body || {}, query: req.query || {}, params: req.params || {},
          user: await hooks.getCurrentUser(req),
          actor: hooks.adminName ? String((await hooks.adminName(req)) || 'quản trị') : 'quản trị',
          can: (perm) => can(req, perm),
        };
        const out = await runRoute(r, ctx);
        if (out.page) {
          if (out.status === 404) return next();   // để trang 404 chung của Polome xử lý
          const html = hooks.renderPage ? await hooks.renderPage({ ...out.page, req }) : htmlDocument(out.page);
          res.set('Cache-Control', 'public, max-age=60');   // trang sự kiện có đồng hồ / giá: cache ngắn
          return res.status(out.status).type('html').send(html);
        }
        res.set('Cache-Control', 'no-store');
        return res.status(out.status).json(out.json);
      } catch (e) { return next(e); }
    });
  }

  router.get('/admin/khuyen-mai', async (req, res) => {
    if (!(await can(req, 'promo.view'))) return res.redirect(302, hooks.adminLoginUrl || '/admin/login');
    res.set('Cache-Control', 'no-store');
    return res.sendFile(join(publicDir, 'admin-khuyen-mai.html'));
  });
  router.use('/khuyen-mai/assets', express.static(publicDir, { index: false, maxAge: '1h' }));
  return router;
}
