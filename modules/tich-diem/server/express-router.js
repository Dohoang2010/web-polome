// GẮN VÀO EXPRESS CỦA POLOME. Gói không cài Express: Polome truyền `express` của mình vào (gói không có dependency).
//
//   import express from 'express';
//   import { createLoyalty } from './modules/07-diem-danh-gioi-thieu/server/index.js';
//   const loyal = createLoyalty({ store, siteUrl: process.env.POLOME_LOYAL_SITE_URL, hooks: { findCustomer, customerNames, sendEmail, notifyShop } });
//   app.use(loyal.router({ express, hooks: { getCurrentUser, isAdmin, can, adminName } }));
//
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRoutes, runRoute } from './routes.js';

const DEFAULT_PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

/** Trang của gói: đường dẫn → file trong public/. */
export const PAGES = { '/diem-danh': 'diem-danh.html', '/vi-voucher': 'vi-voucher.html', '/gioi-thieu-ban-be': 'gioi-thieu-ban-be.html', '/vi-diem': 'vi-diem.html' };
export const ADMIN_PAGE = '/admin/tich-diem';
export const ASSETS = '/tich-diem/assets';

/**
 * @param {object} o
 * @param {any} o.express module express của Polome
 * @param {object} o.service kết quả createLoyaltyService(...)
 * @param {object} o.hooks
 *   getCurrentUser(req) → {id, phone, name?, email?} | null   (khách đang đăng nhập)
 *   isAdmin(req) → boolean                                    (đang đăng nhập trang quản trị)
 *   can?(req, perm) → boolean   perm: xem labels.js PERMS (mặc định = isAdmin)
 *   adminName?(req) → string    tên người thao tác, ghi vào nhật ký
 *   adminLoginUrl?: string      mặc định '/admin/login'
 * @param {string} [o.publicDir]
 * @param {boolean} [o.pages=true] có phục vụ các trang + /tich-diem/assets/* hay không
 */
export function createLoyaltyRouter({ express, service, hooks, publicDir = DEFAULT_PUBLIC, pages = true }) {
  if (!express || !express.Router) throw new Error('Thiếu tham số express');
  if (!hooks || typeof hooks.getCurrentUser !== 'function' || typeof hooks.isAdmin !== 'function') throw new Error('Cần hooks.getCurrentUser và hooks.isAdmin');
  const can = async (req, perm) => !!(await (hooks.can ? hooks.can(req, perm) : hooks.isAdmin(req)));
  const router = express.Router();
  const json = express.json({ limit: '100kb' });

  for (const r of buildRoutes(service)) {
    const mws = r.method === 'POST' ? [json] : [];
    router[r.method.toLowerCase()](r.path, ...mws, async (req, res, next) => {
      try {
        // Chỉ nhận JSON cho lệnh ghi: trình duyệt không gửi JSON chéo trang nếu không qua CORS → chặn CSRF cơ bản
        if (r.method === 'POST' && !req.is('application/json')) return res.status(415).json({ ok: false, msg: 'Cần gửi dữ liệu dạng JSON' });
        const ctx = {
          body: req.body || {}, query: req.query || {}, params: req.params || {},
          user: await hooks.getCurrentUser(req),
          actor: hooks.adminName ? String((await hooks.adminName(req)) || 'quản trị') : 'quản trị',
          can: (perm) => can(req, perm),
          rate: service.ctx.rate,
        };
        const out = await runRoute(r, ctx);
        res.set('Cache-Control', 'no-store');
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
    for (const [path, file] of Object.entries(PAGES)) router.get(path, (req, res) => res.sendFile(join(publicDir, file)));
    router.get(ADMIN_PAGE, async (req, res) => {
      if (!(await hooks.isAdmin(req))) return res.redirect(302, hooks.adminLoginUrl || '/admin/login');
      res.set('Cache-Control', 'no-store');
      return res.sendFile(join(publicDir, 'admin-tich-diem.html'));
    });
    router.use(ASSETS, express.static(publicDir, { index: false, maxAge: '1h' }));
  }
  return router;
}
