// GẮN VÀO EXPRESS CỦA POLOME. Gói không cài Express: Polome truyền `express` của mình vào.
//
//   import express from 'express';
//   import { createNoiDungAnh } from './modules/12-admin-noi-dung-anh/server/index.js';
//   const nd = await createNoiDungAnh({ store, hooks: { listProducts, onContentChanged } });
//   app.use(nd.router({ express, hooks: { isAdmin, can, adminName, renderLayout } }));
//
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRoutes, runRoute } from './routes.js';
import { esc } from './util.js';

const DEFAULT_PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

/** Khung trang tối thiểu khi Polome chưa truyền hooks.renderLayout (chỉ để thử; Polome nên bọc bằng header/footer thật). */
export function basicLayout({ title, headHtml, bodyHtml }) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${headHtml || `<title>${esc(title)}</title>`}
<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;600;700&family=Lora:wght@600;700&display=swap" rel="stylesheet">
<style>:root{--primary:#E8552B}body{margin:0;font-family:'Be Vietnam Pro',system-ui,sans-serif;color:#2b1a12;background:#FFFBF8}a{color:#B23A17}.wrap{max-width:1180px;margin:0 auto}</style></head>
<body><main>${bodyHtml}</main></body></html>`;
}

/**
 * @param {object} o
 * @param {any} o.express module express của Polome
 * @param {object} o.service  createContentService(...)
 * @param {object} o.cover    createCoverService(...)
 * @param {object} o.config   loadConfig(...)
 * @param {object} o.hooks
 *   isAdmin(req) → boolean                    (đang đăng nhập trang quản trị Polome)
 *   can?(req, perm) → boolean                 perm: content.view | banner.update | content.update | seo.update | product.update (mặc định = isAdmin)
 *   adminName?(req) → string                  tên người thao tác, ghi nhật ký
 *   renderLayout?({req, status, title, headHtml, bodyHtml}) → string   bọc trang Cẩm nang bằng header/footer Polome
 *   adminLoginUrl?: string                    mặc định '/admin/login'
 * @param {string} [o.publicDir]
 * @param {boolean} [o.pages=true]   phục vụ trang Cẩm nang + /admin/noi-dung + /noi-dung/assets/*
 * @param {boolean} [o.serveMedia=false] để Node phục vụ ảnh ở config.mediaUrl (nên để nginx làm, xem README)
 */
export function createNoiDungRouter({ express, service, cover, config: cfg, hooks, publicDir = DEFAULT_PUBLIC, pages = true, serveMedia = false }) {
  if (!express || !express.Router) throw new Error('Thiếu tham số express');
  if (!hooks || typeof hooks.isAdmin !== 'function') throw new Error('Cần hooks.isAdmin');
  const can = async (req, perm) => (hooks.can ? !!(await hooks.can(req, perm)) : !!(await hooks.isAdmin(req)));
  const router = express.Router();
  const small = express.json({ limit: '300kb' });
  const big = express.json({ limit: `${Math.ceil(cfg.maxUploadMB * 1.4) + 1}mb` });

  for (const r of buildRoutes(service, cover)) {
    const mws = r.method === 'POST' ? [r.big ? big : small] : [];
    router[r.method.toLowerCase()](r.path, ...mws, async (req, res, next) => {
      try {
        // Lệnh ghi chỉ nhận JSON: trang khác không gửi được JSON chéo trang nếu không qua CORS → chặn CSRF cơ bản.
        if (r.method === 'POST' && !req.is('application/json')) return res.status(415).json({ ok: false, msg: 'Cần gửi dữ liệu dạng JSON' });
        const ctx = { body: req.body || {}, query: req.query || {}, params: req.params || {},
          actor: hooks.adminName ? String((await hooks.adminName(req)) || 'quản trị') : 'quản trị', can: (perm) => can(req, perm) };
        const out = await runRoute(r, ctx);
        res.set('Cache-Control', r.auth === 'public' ? 'public, max-age=60' : 'no-store');
        return res.status(out.status).json(out.json);
      } catch (e) { return next(e); }
    });
  }

  if (pages) {
    const layout = hooks.renderLayout || basicLayout;
    const send = async (req, res, page) => { res.status(page.status); res.set('Content-Type', 'text/html; charset=utf-8'); res.send(await layout({ req, ...page })); };
    router.get(cfg.articlePath, async (req, res, next) => { try { await send(req, res, await service.articleListPage({ category: String(req.query.cm || '').slice(0, 40), page: req.query.trang })); } catch (e) { next(e); } });
    router.get(`${cfg.articlePath}/:slug`, async (req, res, next) => { try { await send(req, res, await service.articlePage(req.params.slug)); } catch (e) { next(e); } });
    if (cfg.servePages) router.get(`${cfg.pagePath}/:slug`, async (req, res, next) => {
      try { const p = await service.pagePage(req.params.slug); if (p.status === 404) return next(); await send(req, res, p); } catch (e) { next(e); }   // không có thì để Polome xử lý /trang/<slug> cũ
    });
    router.get('/admin/noi-dung', async (req, res) => {
      if (!(await hooks.isAdmin(req))) return res.redirect(302, hooks.adminLoginUrl || '/admin/login');
      res.set('Cache-Control', 'no-store');
      return res.sendFile(join(publicDir, 'admin-noi-dung.html'));
    });
    router.use('/noi-dung/assets', express.static(publicDir, { index: false, maxAge: '1h' }));
  }
  if (serveMedia) {
    router.use(cfg.mediaUrl, express.static(cfg.mediaDir, { index: false, maxAge: '30d', immutable: true, dotfiles: 'deny',
      setHeaders: (res, p) => { res.set('X-Content-Type-Options', 'nosniff'); if (p.endsWith('.svg')) res.set('Content-Security-Policy', "default-src 'none'; img-src data:; style-src 'unsafe-inline'"); } }));
  }
  return router;
}
