// SEO – luật thuần. Chép từ HCK m-seo.js (tiêu đề ≤60, mô tả 120–155, xem trước Google), js/seo.js (canonical, Open Graph,
// JSON-LD BlogPosting + BreadcrumbList) và trang-web.js (sitemap tự cập nhật). Khác HCK: thẻ do MÁY CHỦ in sẵn vào HTML
// (Facebook / Zalo không chạy JS), mọi giá trị đều được escape (HCK ghi tiêu đề thẳng vào HTML không escape).
import { oneLine, esc, cutWords, vnISODate } from './util.js';
import { safeUrl } from './sanitize.js';

export const SEO_LIMITS = { title: 70, titleGood: 60, desc: 170, descMin: 120, descGood: 155 };

/** Các ô SEO của một trang / bài. Trả { value, errors[], warnings[] }. */
export function normalizeSeoFields(s = {}) {
  const errors = []; const warnings = [];
  const value = {
    title: oneLine(s.title, SEO_LIMITS.title),
    description: oneLine(s.description, SEO_LIMITS.desc),
    canonical: '', ogImage: '',
    noindex: !!s.noindex,
  };
  const can = String(s.canonical || '').trim();
  if (can) { value.canonical = /^https?:\/\//i.test(can) || can.startsWith('/') ? safeUrl(can) : ''; if (!value.canonical) errors.push('Canonical phải là https://... hoặc đường dẫn bắt đầu bằng /.'); }
  const og = String(s.ogImage || '').trim();
  if (og) { value.ogImage = /^https?:\/\//i.test(og) || og.startsWith('/') ? safeUrl(og, 'src') : ''; if (!value.ogImage) errors.push('Ảnh chia sẻ (OG) phải là https://... hoặc /đường-dẫn.'); }
  if (value.title.length > SEO_LIMITS.titleGood) warnings.push(`Tiêu đề SEO ${value.title.length} ký tự: Google thường cắt sau khoảng 60.`);
  if (value.description && (value.description.length < SEO_LIMITS.descMin || value.description.length > SEO_LIMITS.descGood)) warnings.push(`Mô tả SEO nên dài 120–155 ký tự (đang ${value.description.length}).`);
  return { value, errors, warnings };
}

/** Thẻ SEO theo đường dẫn (trang chủ, danh mục, trang tĩnh…). path: '/', '/san-pham', '/danh-muc/sua'… (không có ?query). */
export function normalizeSeoEntry(e = {}) {
  const path = String(e.path || '').trim();
  const errors = [];
  if (!/^\/[A-Za-z0-9\-._~/%]*$/.test(path) || path.includes('//') || path.length > 200) errors.push('Đường dẫn trang phải bắt đầu bằng / và không có dấu ? hay khoảng trắng.');
  const f = normalizeSeoFields(e);
  return { entry: { path, ...f.value }, errors: [...errors, ...f.errors], warnings: f.warnings };
}

const abs = (u, siteUrl) => { if (!u) return ''; try { return new URL(u, siteUrl + '/').href; } catch { return ''; } };

/**
 * Gộp thẻ SEO cho một trang. Ưu tiên: ô SEO riêng của bài → thẻ theo đường dẫn → mặc định của trang (do Polome / gói tự tính).
 * @param {{path:string, siteUrl:string, shopName:string, entry?:object, post?:object, defaults?:{title?,description?,image?,type?}}} o
 */
export function resolveSeo({ path, siteUrl, shopName, entry = null, post = null, defaults = {} }) {
  const ps = (post && post.seo) || {};
  const title = ps.title || (entry && entry.title) || (post ? `${post.title} – ${shopName}` : defaults.title || shopName);
  const description = cutWords(ps.description || (entry && entry.description) || (post && post.excerpt) || defaults.description || '', 158);
  const canonical = abs(ps.canonical || (entry && entry.canonical) || path, siteUrl);
  const image = abs(ps.ogImage || (entry && entry.ogImage) || (post && post.coverUrl) || defaults.image || '', siteUrl);
  return { title, description, canonical, image, type: post ? 'article' : (defaults.type || 'website'), noindex: !!(ps.noindex || (entry && entry.noindex)), siteName: shopName };
}

/** Thẻ <head> đã escape: title, description, canonical, robots, Open Graph, Twitter. */
export function renderHeadTags(m) {
  const t = [`<title>${esc(m.title)}</title>`];
  if (m.description) t.push(`<meta name="description" content="${esc(m.description)}">`);
  if (m.canonical) t.push(`<link rel="canonical" href="${esc(m.canonical)}">`);
  if (m.noindex) t.push('<meta name="robots" content="noindex, follow">');
  t.push(`<meta property="og:type" content="${esc(m.type)}">`, `<meta property="og:title" content="${esc(m.title)}">`);
  if (m.description) t.push(`<meta property="og:description" content="${esc(m.description)}">`);
  if (m.canonical) t.push(`<meta property="og:url" content="${esc(m.canonical)}">`);
  if (m.image) t.push(`<meta property="og:image" content="${esc(m.image)}">`);
  if (m.siteName) t.push(`<meta property="og:site_name" content="${esc(m.siteName)}">`);
  t.push(`<meta name="twitter:card" content="${m.image ? 'summary_large_image' : 'summary'}">`);
  return t.join('\n');
}

/** JSON an toàn để đặt trong <script type="application/ld+json"> (chặn "</script>"). */
export const ldJson = (o) => JSON.stringify(o).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');

/** JSON-LD cho bài Cẩm nang: BlogPosting + BreadcrumbList (như HCK seo.js; không có điểm đánh giá giả). */
export function articleJsonLd(post, { siteUrl, shopName, listPath = '/cam-nang', listName = 'Cẩm nang', url, image }) {
  const purl = url || abs(`${listPath}/${post.slug}`, siteUrl);
  const bai = {
    '@context': 'https://schema.org', '@type': 'BlogPosting', '@id': purl + '#article',
    headline: cutWords(post.title, 110), url: purl, mainEntityOfPage: purl, inLanguage: 'vi-VN',
    description: cutWords((post.seo && post.seo.description) || post.excerpt || post.title, 300),
    author: { '@type': 'Organization', name: shopName, url: siteUrl + '/' },
    publisher: { '@type': 'Organization', name: shopName, url: siteUrl + '/' },
  };
  if (image) bai.image = [image];
  if (post.publishAt) bai.datePublished = vnISODate(post.publishAt);
  if (post.updatedAt) bai.dateModified = vnISODate(post.updatedAt);
  if (post.category) bai.articleSection = post.category;
  const crumb = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Trang chủ', siteUrl + '/'], [listName, abs(listPath, siteUrl)], [cutWords(post.title, 110), purl]]
    .map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) };
  return `<script type="application/ld+json">${ldJson(bai)}</script>\n<script type="application/ld+json">${ldJson(crumb)}</script>`;
}

// ----------------------------- SITEMAP -----------------------------
/**
 * Các dòng sitemap của gói: trang Cẩm nang, từng bài đã đăng, trang nội dung (nếu gói phục vụ), bỏ trang noindex.
 * Polome ĐÃ CÓ /sitemap.xml: dùng mergeSitemap() để chèn thêm, đừng thay sitemap của Polome.
 */
export function sitemapEntries({ posts, siteUrl, now, listPath = '/cam-nang', pagePath = '/trang', includePages = false, isPublic }) {
  const out = []; const live = posts.filter((p) => isPublic(p, now) && !(p.seo && p.seo.noindex));
  const articles = live.filter((p) => p.kind === 'article');
  if (articles.length) out.push({ loc: abs(listPath, siteUrl), lastmod: vnISODate(Math.max(...articles.map((p) => p.updatedAt || p.publishAt))), changefreq: 'weekly', priority: '0.7' });
  for (const p of articles) out.push({ loc: abs(`${listPath}/${p.slug}`, siteUrl), lastmod: vnISODate(p.updatedAt || p.publishAt), changefreq: 'monthly', priority: '0.6' });
  if (includePages) for (const p of live.filter((x) => x.kind === 'page')) out.push({ loc: abs(`${pagePath}/${p.slug}`, siteUrl), lastmod: vnISODate(p.updatedAt || p.publishAt), changefreq: 'yearly', priority: '0.3' });
  return out;
}
const urlXml = (e) => `<url><loc>${esc(e.loc)}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}${e.changefreq ? `<changefreq>${e.changefreq}</changefreq>` : ''}${e.priority ? `<priority>${e.priority}</priority>` : ''}</url>`;
export function renderSitemap(entries) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + entries.map(urlXml).join('\n') + '\n</urlset>\n';
}
/** Chèn các dòng của gói vào sitemap sẵn có của Polome (bỏ link đã có). */
export function mergeSitemap(existingXml, entries) {
  const xml = String(existingXml || '');
  if (!xml.includes('</urlset>')) return renderSitemap(entries);
  const have = new Set([...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&')));
  const add = entries.filter((e) => !have.has(e.loc)).map(urlXml).join('');
  return xml.replace('</urlset>', add + '</urlset>');
}
