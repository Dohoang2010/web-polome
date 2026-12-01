// Cửa vào của gói. Dev Polome chỉ cần import file này.
import { loadConfig } from './config.js';
import { createContentService } from './service.js';
import { createCoverService } from './cover-service.js';
import { createJobQueue } from './queue.js';
import { createDiskFiles } from './files-disk.js';
import { detectImageLib } from './image-pipeline.js';
import { createImglyAdapter } from './adapters/imgly-child.js';
import { createNoiDungRouter } from './express-router.js';

/**
 * Tạo gói "Nội dung & ảnh".
 * @param {object} o
 * @param {object} o.store kho dữ liệu (createJsonStore(...) khi thử; kho CSDL khi chạy thật – xem schema.sql)
 * @param {object} [o.config] ghi đè cấu hình (mặc định đọc biến môi trường POLOME_ND_*)
 * @param {object} [o.hooks]
 *   listProducts?() → [{id, name, slug, price, oldPrice?, category, image, hidden?}]   (thẻ sản phẩm trong bài, tên trên ảnh bìa)
 *   files?: { save({key, buffer, mime}) → {url}, read(key) → Buffer|null, remove(key) }  (kho ảnh của Polome; mặc định lưu ổ đĩa)
 *   imageLib?: sharp | null | 'auto'   (mặc định 'auto': có sharp thì dùng)
 *   bgAdapter?: adapter tách nền tự viết (mặc định: imgly nếu POLOME_ND_BG_REMOVAL=imgly, không thì tắt)
 *   setProductCover?(productId, {url, mediaId, alt})   (gắn ảnh bìa vào sản phẩm của Polome)
 *   onContentChanged?(kind)   kind: banner | media | article | page | menu | seo  (xoá cache trang chủ…)
 * @param {() => number} [o.now]
 */
export async function createNoiDungAnh(o) {
  const config = loadConfig(process.env, o.config || {});
  const hooks = o.hooks || {};
  const now = o.now || Date.now;
  const imageLib = hooks.imageLib === undefined || hooks.imageLib === 'auto' ? await detectImageLib() : hooks.imageLib;
  const files = hooks.files || createDiskFiles({ dir: config.mediaDir, urlPrefix: config.mediaUrl });
  const adapter = hooks.bgAdapter !== undefined ? hooks.bgAdapter
    : config.bgRemoval === 'imgly' ? createImglyAdapter({ cwd: config.bgCwd, model: config.bgModel, minFreeMB: config.bgMinFreeMB, tmpDir: config.tmpDir || undefined }) : null;
  const queue = createJobQueue({ timeoutMs: config.bgTimeoutSec * 1000, maxQueue: config.bgMaxQueue, now });
  const service = createContentService({ store: o.store, files, config, hooks, imageLib, now });
  const cover = createCoverService({ config, store: o.store, files, content: service, queue, adapter, imageLib, hooks });
  return {
    config, service, cover, queue, files, imageLib,
    /** Router Express: app.use(nd.router({ express, hooks: { isAdmin, can?, adminName?, renderLayout? } })) – gắn TRƯỚC route 404. */
    router: (r) => createNoiDungRouter({ ...r, service, cover, config }),
    /** Banner đang chạy + HTML slider theo markup Polome. */
    publicBanners: () => service.publicBanners(),
    /** Menu do quản trị sửa (menu = null nghĩa là chưa sửa → giữ menu cũ của Polome). */
    publicMenu: (path) => service.publicMenu(path),
    /** Thẻ <head> SEO cho một đường dẫn. */
    seoFor: (path, opt) => service.seoFor(path, opt),
    /** Sitemap: truyền existingXml = sitemap Polome đang tạo để chèn thêm các bài Cẩm nang. */
    sitemap: (opt) => service.sitemap(opt),
  };
}

export { loadConfig, PERMS, DEFAULT_NOTICES } from './config.js';
export { createJsonStore } from './store-json.js';
export { createDiskFiles } from './files-disk.js';
export { createContentService, fromBase64 } from './service.js';
export { createCoverService, COVER_MODES } from './cover-service.js';
export { createJobQueue } from './queue.js';
export { createImglyAdapter, IMGLY_PACKAGE, IMGLY_VERSION } from './adapters/imgly-child.js';
export { createNoiDungRouter, basicLayout } from './express-router.js';
export { buildRoutes, matchRoute, runRoute } from './routes.js';
export { sanitizeHtml, safeUrl, linesToHtml } from './sanitize.js';
export { renderSlider, renderMenuLinks, renderArticle, renderArticleList, productCard, ARTICLE_CSS } from './render.js';
export { renderHeadTags, resolveSeo, renderSitemap, mergeSitemap, articleJsonLd } from './seo.js';
export { composeCoverSvg } from './cover.js';
export { sniffImage, altError } from './media.js';
