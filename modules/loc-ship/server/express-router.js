// GẮN VÀO EXPRESS CỦA POLOME. Gói không cài Express: Polome truyền `express` của mình vào.
//
//   import express from 'express';
//   import { createLocShip } from './modules/04-loc-dia-chi-ship/server/index.js';
//   const loc = createLocShip({ store, hooks: { listProducts } });
//   app.use(loc.router({ express, hooks: { isAdmin, can, adminName } }));
//
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRoutes, runRoute } from './routes.js';
import { DATA_DIR } from './data.js';

const DEFAULT_PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

/**
 * @param {object} o
 * @param {any} o.express module express của Polome
 * @param {object} o.service kết quả createLocShipService(...)
 * @param {object} o.hooks
 *   isAdmin(req) → boolean                 đang đăng nhập trang quản trị
 *   can?(req, perm) → boolean              perm: locship.view | locship.settings (mặc định = isAdmin)
 *   adminName?(req) → string               tên người thao tác, ghi nhật ký
 *   adminLoginUrl?: string                 mặc định '/admin/login'
 * @param {boolean} [o.pages=true] phục vụ /admin/loc-ship và /loc-ship/assets/*
 */
export function createLocShipRouter({ express, service, hooks, publicDir = DEFAULT_PUBLIC, pages = true }) {
  if (!express || !express.Router) throw new Error('Thiếu tham số express');
  if (!hooks || typeof hooks.isAdmin !== 'function') throw new Error('Cần hooks.isAdmin');
  const can = (req, perm) => (hooks.can ? hooks.can(req, perm) : hooks.isAdmin(req));
  const router = express.Router();
  const json = express.json({ limit: '100kb' });

  for (const r of buildRoutes(service)) {
    const mws = r.method === 'POST' ? [json] : [];
    router[r.method.toLowerCase()](r.path, ...mws, async (req, res, next) => {
      try {
        // Chỉ nhận JSON cho lệnh POST: trình duyệt không gửi JSON chéo trang nếu không qua CORS → chặn CSRF cơ bản
        if (r.method === 'POST' && !req.is('application/json')) return res.status(415).json({ ok: false, msg: 'Cần gửi dữ liệu dạng JSON' });
        const ctx = {
          body: req.body || {}, query: req.query || {}, params: req.params || {},
          actor: hooks.adminName ? String((await hooks.adminName(req)) || 'quản trị') : 'quản trị',
          can: (perm) => can(req, perm),
        };
        const out = await runRoute(r, ctx);
        res.set('Cache-Control', r.auth === 'public' && r.method === 'GET' ? 'public, max-age=60' : 'no-store');
        return res.status(out.status).json(out.json);
      } catch (e) { return next(e); }
    });
  }

  if (pages) {
    router.get('/admin/loc-ship', async (req, res) => {
      if (!(await can(req, 'locship.view'))) return res.redirect(302, hooks.adminLoginUrl || '/admin/login');
      res.set('Cache-Control', 'no-store');
      return res.sendFile(join(publicDir, 'admin-loc-ship.html'));
    });
    // dia-chi.json ~65 KB: trình duyệt giữ 1 ngày (đổi ?v= khi cập nhật danh mục)
    router.get('/loc-ship/assets/dia-chi.json', (req, res) => { res.set('Cache-Control', 'public, max-age=86400'); res.sendFile(join(DATA_DIR, 'dia-chi.json')); });
    router.use('/loc-ship/assets', express.static(publicDir, { index: false, maxAge: '1h' }));
  }
  return router;
}
