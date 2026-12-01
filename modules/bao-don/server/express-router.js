// GẮN VÀO EXPRESS CỦA POLOME. Gói không cài Express: Polome truyền `express` của mình vào.
//
//   import express from 'express';
//   import { createBaoDon } from './modules/15-bao-don-moi/server/index.js';
//   const bd = createBaoDon({ store, env: process.env, hooks: { sendEmail, notifyShop, listOrdersBetween } });
//   app.use(bd.router({ express, hooks: { isAdmin, can, adminName } }));
//   bd.start();   // máy chạy nền: gửi hàng đợi + tổng kết ngày (chỉ 1 tiến trình)
//
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRoutes, runRoute } from './routes.js';

const DEFAULT_PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

/**
 * @param {object} o
 * @param {any} o.express module express của Polome
 * @param {object} o.service kết quả createBaoDonService(...)
 * @param {object} o.hooks
 *   isAdmin(req) → boolean              đang đăng nhập trang quản trị
 *   can?(req, perm) → boolean           perm: 'baodon.manage' (mặc định = isAdmin)
 *   adminName?(req) → string            tên người bấm "Gửi thử"
 *   adminLoginUrl?: string              mặc định '/admin/login'
 */
export function createBaoDonRouter({ express, service, hooks, publicDir = DEFAULT_PUBLIC, pages = true }) {
  if (!express || !express.Router) throw new Error('Thiếu tham số express');
  if (!hooks || typeof hooks.isAdmin !== 'function') throw new Error('Cần hooks.isAdmin');
  const can = async (req, perm) => (hooks.can ? !!(await hooks.can(req, perm)) : !!(await hooks.isAdmin(req)));
  const router = express.Router();
  const json = express.json({ limit: '50kb' });

  for (const r of buildRoutes(service)) {
    const mws = r.method === 'POST' ? [json] : [];
    router[r.method.toLowerCase()](r.path, ...mws, async (req, res, next) => {
      try {
        // Lệnh ghi chỉ nhận JSON: trình duyệt không gửi JSON chéo trang nếu không qua CORS → chặn CSRF cơ bản
        if (r.method === 'POST' && !req.is('application/json')) return res.status(415).json({ ok: false, msg: 'Cần gửi dữ liệu dạng JSON' });
        const ctx = { body: req.body || {}, query: req.query || {}, params: req.params || {},
          actor: hooks.adminName ? String((await hooks.adminName(req)) || 'quản trị') : 'quản trị',
          can: (perm) => can(req, perm) };
        const out = await runRoute(r, ctx);
        res.set('Cache-Control', 'no-store');
        return res.status(out.status).json(out.json);
      } catch (e) { return next(e); }
    });
  }

  if (pages) {
    router.get('/admin/bao-don', async (req, res) => {
      if (!(await can(req, 'baodon.manage'))) return res.redirect(302, hooks.adminLoginUrl || '/admin/login');
      res.set('Cache-Control', 'no-store');
      return res.sendFile(join(publicDir, 'admin-bao-don.html'));
    });
    router.use('/admin/bao-don/assets', express.static(publicDir, { index: false, maxAge: '1h' }));
  }
  return router;
}
