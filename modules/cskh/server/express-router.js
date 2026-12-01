// GẮN VÀO EXPRESS CỦA POLOME. Gói không cài Express: Polome truyền `express` của mình vào.
//
//   import express from 'express';
//   import { createCskh, createJsonStore, configFromEnv, secretsFromEnv } from './modules/08-danh-gia-chat-goi-lai/server/index.js';
//   const cskh = createCskh({ store, config: configFromEnv(process.env), secrets: secretsFromEnv(process.env), hooks: { listProducts, hasPurchased, saveUpload, sendEmail } });
//   app.use(cskh.router({ express, hooks: { getCurrentUser, isAdmin, can, adminName, clientIp } }));
//
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRoutes, runRoute } from './routes.js';

const DEFAULT_PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
/** Trang quản trị của gói (cùng 1 file HTML, tab chọn theo đường dẫn). */
export const ADMIN_PAGES = ['/admin/danh-gia', '/admin/chat', '/admin/goi-lai'];

/**
 * @param {object} o
 * @param {any} o.express module express của Polome
 * @param {object} o.service kết quả createCskhService(...)
 * @param {object} [o.secrets] { chatApiKey } – cổng phần mềm chat ngoài
 * @param {object} o.hooks
 *   getCurrentUser(req) → {id, phone, name?, blocked?} | null   tài khoản khách đang đăng nhập
 *   isAdmin(req) → boolean                                      đang đăng nhập trang quản trị
 *   can?(req, perm) → boolean   perm: cskh.review | cskh.chat | cskh.callback (mặc định = isAdmin)
 *   adminName?(req) → string    tên nhân viên (hiện dưới tin trả lời, ghi nhật ký)
 *   clientIp?(req) → string     IP khách thật sau nginx (mặc định req.ip – nhớ app.set('trust proxy', 1))
 *   adminLoginUrl?: string      mặc định '/admin/login'
 * @param {string} [o.publicDir]
 * @param {boolean} [o.pages=true] phục vụ /admin/danh-gia, /admin/chat, /admin/goi-lai và /cskh/assets/*
 */
export function createCskhRouter({ express, service, secrets = {}, hooks, publicDir = DEFAULT_PUBLIC, pages = true }) {
  if (!express || !express.Router) throw new Error('Thiếu tham số express');
  if (!hooks || typeof hooks.getCurrentUser !== 'function' || typeof hooks.isAdmin !== 'function') throw new Error('Cần hooks.getCurrentUser và hooks.isAdmin');
  const can = (req, perm) => (hooks.can ? hooks.can(req, perm) : hooks.isAdmin(req));
  const router = express.Router();
  const json = express.json({ limit: '100kb' });
  const raw = express.raw({ type: 'application/octet-stream', limit: Math.max(service.cfg.upload.maxImageBytes, service.cfg.upload.maxVideoBytes) + 1024 });

  for (const r of buildRoutes(service, secrets)) {
    const mws = r.method === 'POST' ? [r.raw ? raw : json] : [];
    router[r.method.toLowerCase()](r.path, ...mws, async (req, res, next) => {
      try {
        // Chỉ nhận JSON / octet-stream cho lệnh ghi: trình duyệt không gửi 2 loại này chéo trang nếu không qua CORS → chặn CSRF cơ bản
        if (r.method === 'POST' && !r.raw && !req.is('application/json')) return res.status(415).json({ ok: false, msg: 'Cần gửi dữ liệu dạng JSON' });
        if (r.method === 'POST' && r.raw && !req.is('application/octet-stream')) return res.status(415).json({ ok: false, msg: 'Cần gửi tệp dạng application/octet-stream' });
        const ctx = {
          body: (!r.raw && req.body) || {}, query: req.query || {}, params: req.params || {},
          raw: r.raw && Buffer.isBuffer(req.body) ? req.body : null,
          user: await hooks.getCurrentUser(req),
          actor: hooks.adminName ? String((await hooks.adminName(req)) || 'Nhân viên') : 'Nhân viên',
          can: (perm) => can(req, perm),
          ip: String((hooks.clientIp ? hooks.clientIp(req) : req.ip) || ''),
          apiKey: String(req.get('x-api-key') || ''),
        };
        const out = await runRoute(r, ctx);
        res.set('Cache-Control', 'no-store');
        return res.status(out.status).json(out.json);
      } catch (e) { return next(e); }
    });
  }

  if (pages) {
    for (const p of ADMIN_PAGES) {
      router.get(p, async (req, res) => {
        if (!(await hooks.isAdmin(req))) return res.redirect(302, hooks.adminLoginUrl || '/admin/login');
        res.set('Cache-Control', 'no-store');
        return res.sendFile(join(publicDir, 'admin-cskh.html'));
      });
    }
    router.use('/cskh/assets', express.static(publicDir, { index: false, maxAge: '1h' }));
  }
  return router;
}
