// GẮN VÀO EXPRESS CỦA POLOME. Gói không cài Express: Polome truyền `express` của mình vào (gói không có dependency).
//
//   import express from 'express';
//   import { createMuaKem } from './modules/14-mua-kem-tuong-tu/server/index.js';
//   const mk = createMuaKem({ store, hooks: { listProducts, listCombos, getProductMeta } });
//   app.use(mk.router({ express, hooks: { isAdmin, can, adminName } }));
//
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRoutes, runRoute } from './routes.js';

const DEFAULT_PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

/**
 * @param {object} o
 * @param {any} o.express module express của Polome
 * @param {object} o.service kết quả createMuaKemService(...)
 * @param {object} o.hooks
 *   isAdmin(req) → boolean                      đang đăng nhập trang quản trị
 *   can?(req, perm) → boolean   perm: mua-kem.view | mua-kem.update (mặc định = isAdmin)
 *   adminName?(req) → string                    tên người sửa, ghi vào nhật ký
 *   adminLoginUrl?: string                      mặc định '/admin/login'
 * @param {string} [o.publicDir] @param {boolean} [o.pages=true] phục vụ /admin/mua-kem và /mua-kem/assets/*
 */
export function createMuaKemRouter({ express, service, hooks, publicDir = DEFAULT_PUBLIC, pages = true }) {
  if (!express || !express.Router) throw new Error('Thiếu tham số express');
  if (!hooks || typeof hooks.isAdmin !== 'function') throw new Error('Cần hooks.isAdmin');
  const can = async (req, perm) => !!(hooks.can ? await hooks.can(req, perm) : await hooks.isAdmin(req));
  const router = express.Router();
  const json = express.json({ limit: '50kb' });

  for (const r of buildRoutes(service)) {
    const mws = r.method === 'POST' ? [json] : [];
    router[r.method.toLowerCase()](r.path, ...mws, async (req, res, next) => {
      try {
        // Chỉ nhận JSON cho lệnh ghi: chặn CSRF cơ bản (form trang khác không gửi được application/json)
        if (r.method === 'POST' && !req.is('application/json')) return res.status(415).json({ ok: false, msg: 'Cần gửi dữ liệu dạng JSON' });
        const ctx = {
          body: req.body || {}, query: req.query || {}, params: req.params || {},
          actor: hooks.adminName ? String((await hooks.adminName(req)) || 'quản trị') : 'quản trị',
          can: (perm) => can(req, perm),
        };
        const out = await runRoute(r, ctx);
        res.set('Cache-Control', r.auth === 'public' ? 'public, max-age=60' : 'no-store');
        return res.status(out.status).json(out.json);
      } catch (e) { return next(e); }
    });
  }

  if (pages) {
    router.get('/admin/mua-kem', async (req, res) => {
      if (!(await hooks.isAdmin(req))) return res.redirect(302, hooks.adminLoginUrl || '/admin/login');
      res.set('Cache-Control', 'no-store');
      return res.sendFile(join(publicDir, 'admin-mua-kem.html'));
    });
    router.use('/mua-kem/assets', express.static(publicDir, { index: false, maxAge: '1h' }));
  }
  return router;
}
