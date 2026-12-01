// GẮN VÀO EXPRESS CỦA POLOME. Gói không cài Express: Polome truyền `express` của mình vào (gói không có dependency).
//
//   import express from 'express';
//   import { createMuaNhanh, createJsonStore } from './modules/05-mua-nhanh-vietqr/server/index.js';
//   const pay = createMuaNhanh({ store, env: process.env, hooks: { createOrder, getOrder, getProduct, listOrdersByUser } });
//   app.use(pay.router({ express, hooks: { getCurrentUser } }));
//
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRoutes, runRoute, clientIp } from './routes.js';

const DEFAULT_PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

/**
 * @param {object} o
 * @param {any} o.express module express của Polome
 * @param {object} o.service kết quả createPayService(...)
 * @param {object} [o.hooks]
 *   getCurrentUser?(req) → {id, phone, name?, address?, province?} | null   (khách đang đăng nhập; không có thì bỏ qua phần điền sẵn / mua lại theo tài khoản)
 *   clientIp?(req) → string   (mặc định đọc X-Real-IP / X-Forwarded-For – đặt app.set('trust proxy', 1) sau nginx)
 * @param {string} [o.publicDir]
 */
export function createPayRouter({ express, service, hooks = {}, publicDir = DEFAULT_PUBLIC }) {
  if (!express || !express.Router) throw new Error('Thiếu tham số express');
  const router = express.Router();
  const json = express.json({ limit: '50kb' });

  for (const r of buildRoutes(service)) {
    const mws = r.method === 'POST' ? [json] : [];
    router[r.method.toLowerCase()](r.path, ...mws, async (req, res, next) => {
      try {
        // Lệnh ghi chỉ nhận JSON: trình duyệt không gửi JSON chéo trang khi không có CORS → chặn CSRF cơ bản
        if (r.method === 'POST' && !req.is('application/json')) return res.status(415).json({ ok: false, error: 'Cần gửi dữ liệu dạng JSON' });
        const ctx = {
          body: req.body || {}, query: req.query || {}, params: req.params || {}, req,
          user: hooks.getCurrentUser ? await hooks.getCurrentUser(req) : null,
          ip: hooks.clientIp ? String(await hooks.clientIp(req)) : clientIp(req),
        };
        const out = await runRoute(r, ctx);
        res.set('Cache-Control', 'no-store');
        return res.status(out.status).json(out.json);
      } catch (e) { return next(e); }
    });
  }
  // JS/CSS của gói. lib/*.js là ES module (import lẫn nhau) → giữ đúng đường dẫn tương đối.
  router.use('/mua-nhanh/assets', express.static(publicDir, { index: false, maxAge: '1h' }));
  return router;
}
