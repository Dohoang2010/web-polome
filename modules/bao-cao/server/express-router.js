// GẮN VÀO EXPRESS CỦA POLOME. Gói không cài Express: Polome truyền `express` của mình vào (gói không có dependency).
//
//   import express from 'express';
//   import { createAdminReports } from './modules/10-admin-don-hang-thong-ke/server/index.js';
//   const reports = createAdminReports({ store, hooks: { listOrders, getOrder, updateOrderStatus, listCustomers, listProducts } });
//   app.use(reports.router({ express, hooks: { isAdmin, can, adminName } }));
//
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRoutes, runRoute } from './routes.js';

const DEFAULT_PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
/** Trang quản trị của gói: /admin/bao-cao (Tổng quan, Nguồn khách, Đơn hàng, Thành viên) và /admin/bao-cao/in (in phiếu). */
const PAGES = { '': 'admin-bao-cao.html', '/in': 'admin-in-phieu.html' };

/**
 * @param {object} o
 * @param {any} o.express module express của Polome
 * @param {object} o.service kết quả createReportsService(...)
 * @param {object} o.hooks
 *   isAdmin(req) → boolean            đang đăng nhập trang quản trị Polome
 *   can?(req, perm) → boolean         perm: dashboard.view | order.view | order.update | customer.view (mặc định = isAdmin)
 *   adminName?(req) → string          tên người thao tác, ghi vào lịch sử trạng thái / nhật ký
 *   clientIp?(req) → string           IP thật của khách sau nginx (mặc định req.ip) – chỉ để giới hạn tần suất
 * @param {string} [o.publicDir]
 * @param {boolean} [o.pages=true] có phục vụ trang /admin/bao-cao và /bao-cao/assets/* không
 */
export function createReportsRouter({ express, service, hooks, publicDir = DEFAULT_PUBLIC, pages = true }) {
  if (!express || !express.Router) throw new Error('Thiếu tham số express');
  if (!hooks || typeof hooks.isAdmin !== 'function') throw new Error('Cần hooks.isAdmin');
  const can = (req, perm) => (hooks.can ? hooks.can(req, perm) : hooks.isAdmin(req));
  const router = express.Router();
  const json = express.json({ limit: '20kb' });
  const cfg = service.config;

  for (const r of buildRoutes(service)) {
    const mws = r.method === 'POST' ? [json] : [];
    router[r.method.toLowerCase()](r.path, ...mws, async (req, res, next) => {
      try {
        // Lệnh ghi chỉ nhận JSON: trình duyệt không gửi JSON chéo trang nếu không qua CORS → chặn CSRF cơ bản
        if (r.method === 'POST' && !req.is('application/json')) return res.status(415).json({ ok: false, msg: 'Cần gửi dữ liệu dạng JSON' });
        const ctx = {
          body: req.body || {}, query: req.query || {}, params: req.params || {},
          actor: hooks.adminName ? String((await hooks.adminName(req)) || 'quản trị') : 'quản trị',
          ip: hooks.clientIp ? hooks.clientIp(req) : req.ip,
          can: (perm) => can(req, perm),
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
    for (const [sub, file] of Object.entries(PAGES)) {
      router.get(cfg.adminPath + sub, async (req, res) => {
        if (!(await hooks.isAdmin(req))) return res.redirect(302, cfg.adminLoginUrl);
        res.set('Cache-Control', 'no-store');
        res.set('X-Frame-Options', 'SAMEORIGIN'); // Polome: hiện trong khung admin chung
        return res.sendFile(join(publicDir, file));
      });
    }
    // Script theo dõi cho layout khách + JS/CSS của trang quản trị (không chứa dữ liệu)
    router.use('/bao-cao/assets', express.static(publicDir, { index: false, maxAge: '1h' }));
  }
  return router;
}
