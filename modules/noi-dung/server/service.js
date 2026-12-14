// NGHIỆP VỤ – banner, thư viện ảnh, bài viết / trang, menu, SEO. Đọc/ghi qua `store` và `files`, nối Polome qua `hooks`.
import { HttpError, oneLine, randomId, stripDiacritics, vnISODate, cutWords } from './util.js';
import { normalizeBanner, bannerStatus, sortBanners, liveBanners, reorder, MAX_BANNERS } from './banners.js';
import { checkUpload, fileBase, findUsages, altError, pickVariant } from './media.js';
import { makeVariants } from './image-pipeline.js';
import { normalizePost, isPublic, postStatus, sortPostsAdmin, publicPosts, normalizeMenu, visibleMenu, claimWarnings } from './content.js';
import { normalizeSeoEntry, resolveSeo, renderHeadTags, articleJsonLd, sitemapEntries, renderSitemap, mergeSitemap } from './seo.js';
import { sanitizeHtml } from './sanitize.js';
import { renderSlider, renderMenuLinks, renderArticleList, renderArticle, noticesFor, ARTICLE_CSS, imgTag } from './render.js';

const norm = (s) => stripDiacritics(s).toLowerCase();
const PER_PAGE = 12;   // số bài mỗi trang Cẩm nang
const MB = 1048576;

/** Giải mã ảnh base64 (có hoặc không có tiền tố data:...;base64,). */
export function fromBase64(s, maxBytes) {
  const str = String(s || '').replace(/^data:[^,]{0,100},/, '');
  if (str.length > Math.ceil(maxBytes * 4 / 3) + 8) throw new HttpError(413, `Ảnh nặng quá (tối đa ${Math.round(maxBytes / MB)} MB).`);
  if (/[^A-Za-z0-9+/=\s_-]/.test(str)) throw new HttpError(400, 'Dữ liệu ảnh hỏng.');
  return Buffer.from(str, 'base64');
}

/**
 * @param {object} o
 * @param {object} o.store   kho dữ liệu (store-json.js khi thử)
 * @param {object} o.files   kho file ảnh { save({key, buffer, mime}) → {url}, read(key) → Buffer|null, remove(key) }
 * @param {object} o.config  loadConfig()
 * @param {object} [o.hooks] { listProducts?() → [{id, name, slug, price, oldPrice?, category, image, hidden?}], onContentChanged?(kind) }
 * @param {any} [o.imageLib] sharp (nếu có)
 * @param {() => number} [o.now]
 */
export function createContentService({ store, files, config: cfg, hooks = {}, imageLib = null, now = Date.now }) {
  const log = (actor, action, detail) => store.addLog({ at: now(), actor: actor || 'quản trị', action, detail: String(detail || '').slice(0, 300) });
  const changed = async (kind) => { try { if (hooks.onContentChanged) await hooks.onContentChanged(kind); } catch (e) { console.error('[noi-dung] onContentChanged', e && e.message); } };
  const products = async () => { try { return hooks.listProducts ? (await hooks.listProducts()) || [] : []; } catch (e) { console.error('[noi-dung] listProducts', e && e.message); return []; } };
  const mediaMap = async (ids) => {
    const out = {}; for (const id of [...new Set(ids.filter(Boolean))]) { const m = await store.getMedia(id); if (m) out[id] = m; } return out;
  };

  // =============================== BANNER ===============================
  async function listBannersAdmin() {
    const list = sortBanners(await store.listBanners()); const mm = await mediaMap(list.flatMap((b) => [b.imageId, b.imageMobileId]));
    return { ok: true, list: list.map((b) => ({ ...b, status: bannerStatus(b, now()), imageUrl: mm[b.imageId] ? pickVariant(mm[b.imageId], 400).url : '', imageMobileUrl: mm[b.imageMobileId] ? pickVariant(mm[b.imageMobileId], 400).url : '' })), max: MAX_BANNERS };
  }
  async function saveBanner(body, actor) {
    return store.withLock(async () => {
      const existing = body.id ? await store.getBanner(String(body.id)) : null;
      if (body.id && !existing) throw new HttpError(404, 'Không thấy banner.');
      if (!existing && (await store.listBanners()).length >= MAX_BANNERS) return { ok: false, msg: `Tối đa ${MAX_BANNERS} banner. Xoá bớt banner cũ trước.` };
      if (body.imageId && !String(body.alt || '').trim()) { const m = await store.getMedia(String(body.imageId)); if (m) body = { ...body, alt: m.alt }; }   // lấy mô tả từ thư viện
      const { banner, errors } = normalizeBanner(body, existing);
      for (const k of ['imageId', 'imageMobileId']) if (banner[k] && !(await store.getMedia(banner[k]))) errors.push('Ảnh đã chọn không còn trong thư viện.');
      if (errors.length) return { ok: false, msg: errors.join(' '), errors };
      if (!banner.createdAt) banner.createdAt = now();
      banner.updatedAt = now(); banner.updatedBy = actor;
      await store.upsertBanner(banner); await log(actor, existing ? 'Sửa banner' : 'Thêm banner', banner.title || banner.alt);
      await changed('banner');
      return { ok: true, banner };
    });
  }
  async function deleteBanner(id, actor) {
    const b = await store.getBanner(id); if (!b) throw new HttpError(404, 'Không thấy banner.');
    await store.deleteBanner(id); await log(actor, 'Xoá banner', b.title || b.alt); await changed('banner');
    return { ok: true };
  }
  async function reorderBanners(ids, actor) {
    const orders = reorder(await store.listBanners(), ids); await store.setBannerOrder(orders);
    await log(actor, 'Đổi thứ tự banner', orders.length + ' banner'); await changed('banner');
    return { ok: true, orders };
  }
  /** Banner đang chạy, kèm bản ghi ảnh (để Polome tự vẽ) và HTML slider dựng sẵn theo markup Polome. */
  async function publicBanners() {
    const list = liveBanners(await store.listBanners(), now()); const mm = await mediaMap(list.flatMap((b) => [b.imageId, b.imageMobileId]));
    const full = list.map((b) => ({ ...b, image: mm[b.imageId] || null, imageMobile: mm[b.imageMobileId] || null }));
    const strip = (m) => m && { url: m.url, width: m.width, height: m.height, alt: m.alt, variants: m.variants.map(({ width, height, format, url }) => ({ width, height, format, url })) };
    return { ok: true, list: full.map((b) => ({ id: b.id, title: b.title, eyebrow: b.eyebrow, sub: b.sub, cta: b.cta, link: b.link, bg: b.bg, alt: b.alt, image: strip(b.image), imageMobile: strip(b.imageMobile) })), html: renderSlider(full) };
  }

  // =============================== THƯ VIỆN ẢNH ===============================
  async function listMediaAdmin({ q = '' } = {}) {
    const list = await store.listMedia({ q: norm(q).trim(), limit: 300 });
    return { ok: true, list: list.map((m) => ({ ...m, thumb: pickVariant(m, 400).url })), maxUploadMB: cfg.maxUploadMB, engine: imageLib ? 'sharp' : 'node' };
  }
  /** Lưu một ảnh (buffer đã kiểm) + các cỡ vào kho file và thư viện. Dùng cho tải lên và cho "Dùng ảnh bìa này". */
  async function storeImage({ buffer, info, filename, alt, title, actor, generated = false }) {
    const id = randomId('md_', 10); const base = fileBase(filename, id.slice(3)); const ym = vnISODate(now()).slice(0, 7);
    const saved = await files.save({ key: `${ym}/${base}.${info.ext}`, buffer, mime: info.mime });
    let v = { variants: [], engine: 'none', note: '' };
    try { if (info.ext !== 'svg') v = await makeVariants(buffer, info, { lib: imageLib }); } catch (e) { v.note = 'Không tạo được các cỡ ảnh: ' + e.message; }
    const variants = [];
    for (const x of v.variants) {
      const key = `${ym}/${base}-${x.width}.${x.format}`;
      const s = await files.save({ key, buffer: x.buffer, mime: 'image/' + x.format });
      variants.push({ width: x.width, height: x.height, format: x.format, url: s.url, key, bytes: x.buffer.length });
    }
    const rec = { id, key: `${ym}/${base}.${info.ext}`, url: saved.url, mime: info.mime, width: info.width, height: info.height, bytes: buffer.length,
      alt: oneLine(alt, 180), title: oneLine(title, 120), filename: oneLine(filename, 120), variants, engine: v.engine, note: v.note, generated,
      createdAt: now(), by: actor, searchText: norm([filename, alt, title].join(' ')) };
    await store.insertMedia(rec); await log(actor, 'Tải ảnh lên', `${rec.filename} (${variants.length} cỡ)`);
    return rec;
  }
  async function uploadMedia(body, actor) {
    const buffer = fromBase64(body.data, cfg.maxUploadMB * MB);
    const chk = checkUpload({ buffer, alt: body.alt }, { maxBytes: cfg.maxUploadMB * MB });
    if (!chk.ok) return { ok: false, msg: chk.errors.join(' '), errors: chk.errors };
    const rec = await storeImage({ buffer, info: chk.info, filename: body.filename || 'anh', alt: body.alt, title: body.title, actor });
    await changed('media');
    return { ok: true, media: { ...rec, thumb: pickVariant(rec, 400).url }, note: rec.note };
  }
  async function updateMedia(id, body, actor) {
    const m = await store.getMedia(id); if (!m) throw new HttpError(404, 'Không thấy ảnh.');
    const alt = body.alt !== undefined ? oneLine(body.alt, 180) : m.alt; const ae = altError(alt); if (ae) return { ok: false, msg: ae };
    const title = body.title !== undefined ? oneLine(body.title, 120) : m.title;
    await store.updateMedia(id, { alt, title, searchText: norm([m.filename, alt, title].join(' ')) }); await log(actor, 'Sửa mô tả ảnh', alt);
    return { ok: true };
  }
  async function deleteMedia(id, actor) {
    const m = await store.getMedia(id); if (!m) throw new HttpError(404, 'Không thấy ảnh.');
    const used = findUsages(id, { banners: await store.listBanners(), posts: await store.listPosts() }, m.url);
    if (used.length) return { ok: false, msg: 'Ảnh đang được dùng ở: ' + used.map((u) => u.label).join(', ') + '. Gỡ ảnh khỏi đó trước khi xoá.', used };
    for (const k of [m.key, ...m.variants.map((v) => v.key)]) await files.remove(k);
    await store.deleteMedia(id); await log(actor, 'Xoá ảnh', m.filename);
    return { ok: true };
  }

  // =============================== BÀI VIẾT / TRANG ===============================
  async function listPostsAdmin({ kind = '', q = '' } = {}) {
    let list = sortPostsAdmin(await store.listPosts(kind ? { kind } : {}));
    if (q) { const k = norm(q); list = list.filter((p) => norm(p.title + ' ' + p.excerpt).includes(k)); }
    return { ok: true, list: list.map(({ html, ...p }) => ({ ...p, status2: postStatus(p, now()) })) };
  }
  async function getPostAdmin(id) {
    const p = await store.getPost(id); if (!p) throw new HttpError(404, 'Không thấy bài.');
    const m = p.coverId ? await store.getMedia(p.coverId) : null;
    return { ok: true, post: { ...p, status2: postStatus(p, now()), coverThumb: m ? pickVariant(m, 400).url : '' } };
  }
  async function savePost(body, actor) {
    return store.withLock(async () => {
      const existing = body.id ? await store.getPost(String(body.id)) : null;
      if (body.id && !existing) throw new HttpError(404, 'Không thấy bài.');
      const all = await store.listPosts();
      const taken = (kind, slug, id) => all.some((p) => p.kind === kind && p.slug === slug && p.id !== id);
      const { post, errors, warnings } = normalizePost(body, { existing, now: now(), siteHost: cfg.siteHost, taken });
      if (post.coverId && !(await store.getMedia(post.coverId))) errors.push('Ảnh đại diện không còn trong thư viện.');
      if (errors.length) return { ok: false, msg: errors.join(' '), errors, warnings };
      warnings.push(...claimWarnings(post.html, Object.values(cfg.notices).flat()));
      post.updatedBy = actor;
      await store.upsertPost(post); await log(actor, existing ? 'Sửa bài' : 'Thêm bài', post.title);
      await changed(post.kind);
      return { ok: true, post: { ...post, status2: postStatus(post, now()) }, warnings };
    });
  }
  async function deletePost(id, actor) {
    const p = await store.getPost(id); if (!p) throw new HttpError(404, 'Không thấy bài.');
    await store.deletePost(id); await log(actor, 'Xoá bài', p.title); await changed(p.kind);
    return { ok: true };
  }
  /** Xem trước kết quả lọc HTML (nút "Kiểm tra nội dung" trong trình soạn). */
  function previewHtml(html) { const r = sanitizeHtml(html, { siteHost: cfg.siteHost }); return { ok: true, html: r.html, warnings: [...r.warnings, ...claimWarnings(r.html, Object.values(cfg.notices).flat())] }; }

  // =============================== MENU ===============================
  async function getMenuAdmin() { return { ok: true, menu: (await store.getMenu()) || [], saved: !!(await store.getMenu()) }; }
  async function saveMenu(items, actor) {
    const { menu, errors } = normalizeMenu(items);
    if (errors.length) return { ok: false, msg: errors.join(' '), errors };
    await store.saveMenu(menu); await log(actor, 'Sửa menu', menu.length + ' mục'); await changed('menu');
    return { ok: true, menu };
  }
  /** null = quản trị chưa sửa menu lần nào → Polome giữ menu đang có. */
  async function publicMenu(currentPath = '') {
    const m = await store.getMenu(); if (!m) return { ok: true, menu: null, html: '' };
    const vis = visibleMenu(m); return { ok: true, menu: vis, html: renderMenuLinks(vis, currentPath) };
  }

  // =============================== SEO ===============================
  async function listSeoAdmin() { return { ok: true, list: (await store.listSeo()).sort((a, b) => a.path.localeCompare(b.path)) }; }
  async function saveSeo(body, actor) {
    const { entry, errors, warnings } = normalizeSeoEntry(body);
    if (errors.length) return { ok: false, msg: errors.join(' '), errors, warnings };
    entry.updatedAt = now(); entry.updatedBy = actor;
    await store.upsertSeo(entry); await log(actor, 'Sửa SEO', entry.path); await changed('seo');
    return { ok: true, entry, warnings };
  }
  async function deleteSeo(path, actor) { await store.deleteSeo(String(path || '')); await log(actor, 'Xoá SEO', path); await changed('seo'); return { ok: true }; }
  /**
   * Thẻ <head> cho một đường dẫn bất kỳ của Polome. Polome gọi trong layout: head += (await nd.seoFor(req.path, { defaults })).headHtml
   * @param {string} path @param {{post?:object, defaults?:object}} [o]
   */
  async function seoFor(path, o = {}) {
    const entry = await store.getSeo(String(path || '/').split('?')[0]);
    const meta = resolveSeo({ path, siteUrl: cfg.siteUrl, shopName: cfg.shopName, entry, post: o.post || null, defaults: o.defaults || {} });
    return { meta, headHtml: renderHeadTags(meta), overridden: !!entry };
  }
  async function sitemap({ existingXml = '' } = {}) {
    const entries = sitemapEntries({ posts: await store.listPosts(), siteUrl: cfg.siteUrl, now: now(), listPath: cfg.articlePath, pagePath: cfg.pagePath, includePages: cfg.servePages, isPublic });
    return { entries, xml: existingXml ? mergeSitemap(existingXml, entries) : renderSitemap(entries) };
  }

  // =============================== TRANG CHO KHÁCH ===============================
  /** Trang danh sách Cẩm nang. Trả { status, title, headHtml, bodyHtml } để Polome bọc header/footer (hooks.renderLayout). */
  /** N bài Cẩm nang mới nhất đã lên (khối "Cẩm nang" trang chủ Polome). img = thẻ <img> ảnh bìa (có srcset). */
  async function latestArticles(n = 4) {
    const posts = publicPosts(await store.listPosts({ kind: 'article' }), now()).slice(0, n);
    const mm = await mediaMap(posts.map((p) => p.coverId));
    return posts.map((p) => ({ title: p.title, url: cfg.articlePath + '/' + p.slug, excerpt: p.excerpt, category: p.category, date: vnISODate(p.publishAt),
      img: mm[p.coverId] ? imgTag(mm[p.coverId], { alt: p.coverAlt || mm[p.coverId].alt, sizes: '(min-width: 900px) 25vw, 50vw', minWidth: 400 }) : '' }));
  }
  async function articleListPage({ category = '', page = 1 } = {}) {
    const all = publicPosts(await store.listPosts({ kind: 'article' }), now());
    const categories = [...new Set(all.map((p) => p.category).filter(Boolean))];
    const cat = categories.includes(category) ? category : '';
    const matched = cat ? all.filter((p) => p.category === cat) : all;
    const pages = Math.max(1, Math.ceil(matched.length / PER_PAGE)); const pg = Math.min(pages, Math.max(1, Math.floor(Number(page)) || 1));
    const posts = matched.slice((pg - 1) * PER_PAGE, pg * PER_PAGE);
    const mm = await mediaMap(posts.map((p) => p.coverId));
    const covers = Object.fromEntries(posts.filter((p) => mm[p.coverId]).map((p) => [p.id, mm[p.coverId]]));   // theo mã bài
    const qs = [cat ? `cm=${encodeURIComponent(cat)}` : '', pg > 1 ? `trang=${pg}` : ''].filter(Boolean).join('&');
    const path = cfg.articlePath + (qs ? '?' + qs : '');
    const seo = await seoFor(cfg.articlePath, { defaults: { title: `${cfg.articleTitle}${cat ? ' – ' + cat : ''} – ${cfg.shopName}`, description: `Bài viết ${cfg.articleTitle.toLowerCase()} của ${cfg.shopName}: mẹo chọn đặc sản, thực phẩm và chăm sóc bé.` } });
    if (qs) seo.headHtml = seo.headHtml.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${cfg.siteUrl}${path.replace(/&/g, '&amp;')}">`);
    return { status: 200, title: seo.meta.title, headHtml: seo.headHtml + `\n<style>${ARTICLE_CSS}</style>`,
      bodyHtml: renderArticleList({ posts, covers, title: cfg.articleTitle, listPath: cfg.articlePath, categories, category: cat, page: pg, pages }) };
  }
  async function postPage(kind, slug) {
    const raw = await store.getPostBySlug(kind, String(slug || '').toLowerCase());
    const post = raw && { ...raw, html: sanitizeHtml(raw.html, { siteHost: cfg.siteHost }).html };   // lọc lại lúc hiện: bài có thể được đưa thẳng vào CSDL
    if (!post || !isPublic(post, now())) return { status: 404, title: 'Không tìm thấy', headHtml: '<meta name="robots" content="noindex">', bodyHtml: '<div class="wrap"><h1>Không tìm thấy bài viết</h1><p><a href="' + cfg.articlePath + '">Xem các bài khác</a></p></div>' };
    const cover = post.coverId ? await store.getMedia(post.coverId) : null;
    const prods = await products();
    const tokens = [...post.html.matchAll(/\[\[sp:([a-z0-9-]{1,120})\]\]/gi)].map((m) => m[1].toLowerCase());
    const used = prods.filter((p) => !p.hidden && (post.productIds.includes(String(p.id)) || post.productIds.includes(p.slug) || tokens.includes(String(p.slug)) || tokens.includes(String(p.id))));
    const listPath = kind === 'article' ? cfg.articlePath : cfg.pagePath;
    const url = `${cfg.siteUrl}${listPath}/${post.slug}`;
    const coverUrl = cover ? pickVariant(cover, 800).url : '';
    const seo = await seoFor(`${listPath}/${post.slug}`, { post: { ...post, coverUrl } });
    const related = kind === 'article' ? publicPosts(await store.listPosts({ kind }), now(), { category: post.category }).filter((p) => p.id !== post.id).slice(0, 4) : [];
    const ld = kind === 'article' ? articleJsonLd(post, { siteUrl: cfg.siteUrl, shopName: cfg.shopName, listPath, listName: cfg.articleTitle, url, image: seo.meta.image }) : '';
    return { status: 200, title: seo.meta.title, headHtml: seo.headHtml + '\n' + ld + `\n<style>${ARTICLE_CSS}</style>`,
      bodyHtml: renderArticle({ post, cover, products: prods, notices: noticesFor(used, cfg.notices), listPath, listTitle: cfg.articleTitle, related }) };
  }

  async function productsForAdmin() { return { ok: true, list: (await products()).map((p) => ({ id: p.id, name: p.name, slug: p.slug, category: p.category, image: p.image, hidden: !!p.hidden })) }; }

  return {
    listBannersAdmin, saveBanner, deleteBanner, reorderBanners, publicBanners,
    listMediaAdmin, uploadMedia, updateMedia, deleteMedia, storeImage,
    listPostsAdmin, getPostAdmin, savePost, deletePost, previewHtml,
    getMenuAdmin, saveMenu, publicMenu,
    listSeoAdmin, saveSeo, deleteSeo, seoFor, sitemap,
    articleListPage, latestArticles, articlePage: (slug) => postPage('article', slug), pagePage: (slug) => postPage('page', slug),
    productsForAdmin, products,
    listLog: (n) => store.listLog(n),
    excerptOf: (html) => cutWords(html, 160),
  };
}
