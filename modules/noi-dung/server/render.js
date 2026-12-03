// HTML PHÍA KHÁCH – in sẵn ở máy chủ (Polome render HTML ở server). Mọi chữ đều escape; nội dung bài đã lọc khi lưu.
// Markup slider và menu bám đúng markup Polome đang có (quan sát 01/12/2026) để Polome thay vòng lặp cũ mà không sửa CSS.
import { esc, vnDate } from './util.js';
import { srcsetOf, pickVariant } from './media.js';

const fmtVnd = (n) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '₫';

/** <img> có srcset (WebP nếu có), width/height để trang không nhảy (CLS). */
export function imgTag(m, { alt, sizes = '100vw', priority = false, cls = '', minWidth = 800 } = {}) {
  if (!m) return '';
  const v = pickVariant(m, minWidth); const set = srcsetOf(m);
  return `<img src="${esc(v.url)}"${set ? ` srcset="${esc(set)}" sizes="${esc(sizes)}"` : ''} width="${v.width || m.width}" height="${v.height || m.height}" alt="${esc(alt ?? m.alt ?? '')}"${cls ? ` class="${esc(cls)}"` : ''}${priority ? ' fetchpriority="high"' : ' loading="lazy" decoding="async"'}>`;
}

/**
 * Slider trang chủ theo markup Polome: a.slide[style=--bg] > .slide-txt(.eyebrow, h2, p, span.btn) + img.
 * Banner đầu tiên là ảnh LCP: không lazy, có fetchpriority="high".
 * @param {Array} banners liveBanners(...) kèm .image / .imageMobile (bản ghi media)
 */
export function renderSlider(banners) {
  return banners.map((b, i) => {
    const first = i === 0; const on = first ? ' on' : '';
    if (b.image && !b.title) {   // banner ảnh (HCK kiểu "anh": ảnh máy tính + ảnh điện thoại)
      const mob = b.imageMobile ? `<source media="(max-width: 640px)" srcset="${esc(srcsetOf(b.imageMobile) || b.imageMobile.url)}" sizes="100vw">` : '';
      return `<a href="${esc(b.link)}" class="slide slide--img${on}"><picture>${mob}${imgTag(b.image, { alt: b.alt, priority: first, minWidth: 1600 })}</picture></a>`;
    }
    return `<a href="${esc(b.link)}" class="slide${on}" style="--bg:${esc(b.bg)}">
  <div class="slide-txt">${b.eyebrow ? `<span class="eyebrow">${esc(b.eyebrow)}</span>` : ''}<h2>${esc(b.title)}</h2>${b.sub ? `<p>${esc(b.sub)}</p>` : ''}${b.cta ? `<span class="btn">${esc(b.cta)} →</span>` : ''}</div>
  ${b.image ? imgTag(b.image, { alt: b.alt || b.title, priority: first, sizes: '(min-width: 900px) 50vw, 100vw' }) : ''}
</a>`;
  }).join('\n');
}

/** Menu chính theo markup Polome: các <a> trong .nav-in; mục nổi bật có class "hot"; trang đang xem có class "on". */
export function renderMenuLinks(menu, currentPath = '') {
  return menu.map((n) => {
    const cls = [n.highlight ? 'hot' : '', currentPath && n.link === currentPath ? 'on' : ''].filter(Boolean).join(' ');
    const sub = n.columns && n.columns.length ? `<div class="nav-drop">${n.columns.map((c) => `<div class="nav-col">${c.title ? `<b>${esc(c.title)}</b>` : ''}${c.links.map((l) => `<a href="${esc(l.link)}">${esc(l.label)}</a>`).join('')}</div>`).join('')}</div>` : '';
    const a = `<a href="${esc(n.link)}"${cls ? ` class="${cls}"` : ''}${n.short ? ` data-short="${esc(n.short)}"` : ''}${n.tiny ? ` data-tiny="${esc(n.tiny)}"` : ''}>${esc(n.label)}</a>`;
    return sub ? `<span class="nav-has-drop">${a}${sub}</span>` : a;
  }).join('');
}

/** Thẻ sản phẩm trong bài ([[sp:slug]]) – markup thẻ sản phẩm của Polome (article.card). */
export function productCard(p) {
  if (!p) return '';
  return `<article class="card nd-card"><a class="card-img" href="/san-pham/${esc(p.slug)}"><img src="${esc(p.image || '')}" alt="${esc(p.name)}" loading="lazy"></a>
<div class="card-body"><a class="card-name" href="/san-pham/${esc(p.slug)}">${esc(p.name)}</a><div class="price"><b>${fmtVnd(p.price)}</b>${p.oldPrice > p.price ? ` <s>${fmtVnd(p.oldPrice)}</s>` : ''}</div>
<div class="card-acts"><button class="btn btn-sm add-cart" data-id="${esc(p.id)}" aria-label="Thêm vào giỏ" title="Thêm vào giỏ"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6"/><circle cx="10" cy="20.5" r="1.3"/><circle cx="17" cy="20.5" r="1.3"/></svg></button></div></div></article>`;
}

/** Thay đoạn "[[sp:slug]]" trong bài bằng thẻ sản phẩm (sản phẩm ẩn / không có thì bỏ đoạn đó). */
export function expandProductTokens(html, products) {
  const bySlug = new Map(products.filter((p) => !p.hidden).map((p) => [String(p.slug), p]));
  const byId = new Map(products.filter((p) => !p.hidden).map((p) => [String(p.id), p]));
  return String(html).replace(/<p>\s*\[\[sp:([a-z0-9-]{1,120})\]\]\s*<\/p>|\[\[sp:([a-z0-9-]{1,120})\]\]/gi, (m, a, b) => {
    const k = (a || b).toLowerCase(); return productCard(bySlug.get(k) || byId.get(k));
  });
}

/** Câu bắt buộc theo nhóm hàng của các sản phẩm gắn trong bài. */
export function noticesFor(products, notices) {
  const out = [];
  for (const p of products) for (const line of (notices[p.category] || [])) if (!out.includes(line)) out.push(line);
  return out;
}

/** Danh sách bài Cẩm nang. */
export function renderArticleList({ posts, covers, title, listPath, categories = [], category = '', page = 1, pages = 1 }) {
  const link = (n) => `${esc(listPath)}?${[category ? 'cm=' + encodeURIComponent(category) : '', n > 1 ? 'trang=' + n : ''].filter(Boolean).join('&amp;')}`.replace(/\?$/, '');
  const pager = pages > 1 ? `<nav class="nd-pager" aria-label="Trang">${page > 1 ? `<a href="${link(page - 1)}" rel="prev">← Bài mới hơn</a>` : ''}<span>Trang ${page}/${pages}</span>${page < pages ? `<a href="${link(page + 1)}" rel="next">Bài cũ hơn →</a>` : ''}</nav>` : '';
  const chips = categories.length ? `<nav class="nd-cats" aria-label="Chuyên mục"><a href="${esc(listPath)}"${!category ? ' class="on" aria-current="page"' : ''}>Tất cả</a>${categories.map((c) => `<a href="${esc(listPath)}?cm=${encodeURIComponent(c)}"${c === category ? ' class="on" aria-current="page"' : ''}>${esc(c)}</a>`).join('')}</nav>` : '';
  const cards = posts.map((p) => `<article class="nd-post"><a href="${esc(listPath)}/${esc(p.slug)}">${covers[p.id] ? imgTag(covers[p.id], { alt: p.coverAlt || covers[p.id].alt, sizes: '(min-width: 900px) 33vw, 100vw', minWidth: 400 }) : '<span class="nd-post__ph" aria-hidden="true"></span>'}
<div class="nd-post__body">${p.category ? `<span class="nd-post__cat">${esc(p.category)}</span>` : ''}<h2>${esc(p.title)}</h2><p>${esc(p.excerpt)}</p><small>${vnDate(p.publishAt)} · ${p.readMinutes} phút đọc</small></div></a></article>`).join('\n');
  return `<div class="wrap nd-list"><nav class="nd-crumb" aria-label="Breadcrumb"><a href="/">Trang chủ</a> › <span>${esc(title)}</span></nav>
<h1>${esc(title)}${category ? ` – ${esc(category)}` : ''}</h1>${chips}
${posts.length ? `<div class="nd-grid">${cards}</div>${pager}` : '<p class="nd-empty">Chưa có bài viết nào.</p>'}</div>`;
}

/** Một bài Cẩm nang / trang nội dung. */
export function renderArticle({ post, cover, products = [], notices = [], listPath, listTitle, related = [] }) {
  const body = expandProductTokens(post.html, products);
  const crumb = post.kind === 'article' ? `<a href="/">Trang chủ</a> › <a href="${esc(listPath)}">${esc(listTitle)}</a> › <span>${esc(post.title)}</span>` : `<a href="/">Trang chủ</a> › <span>${esc(post.title)}</span>`;
  const linked = post.productIds.map((id) => products.find((p) => String(p.id) === String(id) || p.slug === id)).filter((p) => p && !p.hidden && !body.includes(`data-id="${esc(p.id)}"`));
  return `<article class="wrap nd-article"><nav class="nd-crumb" aria-label="Breadcrumb">${crumb}</nav>
<h1>${esc(post.title)}</h1>
${post.kind === 'article' ? `<p class="nd-meta">${post.category ? `${esc(post.category)} · ` : ''}${vnDate(post.publishAt)} · ${post.readMinutes} phút đọc</p>` : ''}
${cover ? `<figure class="nd-cover">${imgTag(cover, { alt: post.coverAlt || cover.alt, priority: true, sizes: '(min-width: 900px) 760px, 100vw', minWidth: 800 })}</figure>` : ''}
<div class="nd-body">${body}</div>
${linked.length ? `<section class="nd-products"><h2>Sản phẩm trong bài</h2><div class="grid">${linked.map(productCard).join('')}</div></section>` : ''}
${notices.length ? `<aside class="nd-notice">${notices.map((n) => `<p>${esc(n)}</p>`).join('')}</aside>` : ''}
${related.length ? `<section class="nd-related"><h2>Bài liên quan</h2><ul>${related.map((r) => `<li><a href="${esc(listPath)}/${esc(r.slug)}">${esc(r.title)}</a></li>`).join('')}</ul></section>` : ''}
</article>`;
}

/** CSS tối thiểu cho trang Cẩm nang (dùng biến --primary của Polome). Polome có thể bỏ và viết vào style.css. */
export const ARTICLE_CSS = `.nd-list,.nd-article{padding:16px 16px 48px}.nd-article{max-width:780px;margin:0 auto}.nd-crumb{font-size:14px;color:#6b5e57;margin-bottom:8px}.nd-crumb a{color:inherit}
.nd-list h1,.nd-article h1{font-family:'Montserrat', system-ui, sans-serif;font-size:clamp(26px,5vw,38px);line-height:1.2;margin:8px 0 12px}.nd-meta{color:#6b5e57;font-size:15px}
.nd-cats{display:flex;gap:8px;overflow-x:auto;padding:4px 0 12px}.nd-cats a{white-space:nowrap;padding:10px 14px;border-radius:999px;border:1px solid #e7d9d1;color:inherit;text-decoration:none;min-height:44px;box-sizing:border-box}.nd-cats a.on{background:var(--primary,#E8552B);border-color:var(--primary,#E8552B);color:#fff}
.nd-grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr))}.nd-post a{display:block;color:inherit;text-decoration:none;border-radius:14px;overflow:hidden;background:#fff;border:1px solid #f0e4dc}
.nd-post img,.nd-post__ph{display:block;width:100%;height:auto;aspect-ratio:3/2;object-fit:cover;background:#fbeee7}.nd-post__body{padding:12px 14px 16px}.nd-post h2{font-family:'Montserrat', system-ui, sans-serif;font-size:19px;margin:4px 0 6px}.nd-post p{margin:0 0 8px;color:#4a3f39}.nd-post small{color:#6b5e57}.nd-post__cat{font-size:13px;color:#B23A17;font-weight:600}
.nd-body{font-size:17px;line-height:1.7}.nd-body img{max-width:100%;height:auto;border-radius:12px}.nd-body h2{font-family:'Montserrat', system-ui, sans-serif;margin-top:28px}.nd-cover img{width:100%;height:auto;border-radius:14px}.nd-body figure{margin:16px 0}.nd-body figcaption{font-size:14px;color:#6b5e57;text-align:center}
.nd-card{max-width:260px;display:inline-block;vertical-align:top;margin:8px 8px 8px 0}.nd-notice{margin-top:24px;padding:12px 14px;border-radius:12px;background:#FFF4EC;font-size:15px}.nd-notice p{margin:4px 0}.nd-pager{display:flex;gap:16px;align-items:center;justify-content:center;margin:24px 0}.nd-pager a{padding:12px 16px;min-height:44px;border:1px solid #e7d9d1;border-radius:999px;text-decoration:none}`;
