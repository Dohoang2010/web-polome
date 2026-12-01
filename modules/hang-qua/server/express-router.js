// GẮN VÀO EXPRESS CỦA POLOME. Gói không cài Express: Polome truyền `express` của mình vào (gói không có dependency).
//
//   app.use(hq.router({ express, hooks: { getCurrentUser } }));
//
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRoutes, runRoute } from './routes.js';

const DEFAULT_PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

/**
 * @param {object} o
 * @param {any} o.express module express của Polome
 * @param {object} o.service kết quả createHangQuaService(...)
 * @param {object} o.hooks getCurrentUser(req) → { id, phone, phoneVerified?, verifiedBy? } | null  (tài khoản khách – gói 06 / Polome)
 * @param {string} [o.publicDir]
 */
export function createHangQuaRouter({ express, service, hooks, publicDir = DEFAULT_PUBLIC }) {
  if (!express || !express.Router) throw new Error('Thiếu tham số express');
  if (!hooks || typeof hooks.getCurrentUser !== 'function') throw new Error('Cần hooks.getCurrentUser');
  const router = express.Router();
  const json = express.json({ limit: '100kb' });
  for (const r of buildRoutes(service)) {
    const mws = r.method === 'POST' ? [json] : [];
    router[r.method.toLowerCase()](r.path, ...mws, async (req, res, next) => {
      try {
        // Chỉ nhận JSON cho POST: trình duyệt không gửi JSON chéo trang khi không qua CORS → chặn CSRF cơ bản
        if (r.method === 'POST' && !req.is('application/json')) return res.status(415).json({ ok: false, msg: 'Cần gửi dữ liệu dạng JSON' });
        const out = await runRoute(r, { body: req.body || {}, query: req.query || {}, user: (await hooks.getCurrentUser(req)) || null });
        res.set('Cache-Control', 'private, no-store');   // dữ liệu riêng của từng khách
        return res.status(out.status).json(out.json);
      } catch (e) { return next(e); }
    });
  }
  router.use('/hang-qua/assets', express.static(publicDir, { index: false, maxAge: '1h' }));
  return router;
}
