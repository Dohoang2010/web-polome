// BÀI VIẾT (Cẩm nang) + TRANG NỘI DUNG + MENU – luật thuần. Chép từ HCK m-content.js, m-menu.js.
import { oneLine, cut, slugify, slugOk, safeLink, parseVnTime, randomId, plainText, cutWords } from './util.js';
import { sanitizeHtml } from './sanitize.js';
import { altError } from './media.js';
import { normalizeSeoFields } from './seo.js';

export const KINDS = { article: 'Bài Cẩm nang', page: 'Trang nội dung' };

/** Phút đọc ước tính (200 từ / phút, tối thiểu 1) – HCK nhập tay "5 phút", ở đây tự tính. */
export function readingMinutes(html) {
  const words = plainText(html).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

/**
 * Chuẩn hoá bài viết / trang. Trả { post, errors[], warnings[] }. HTML luôn được lọc (sanitizeHtml) trước khi lưu.
 * Luật HCK giữ nguyên: bản nháp không cho khách đọc; ngày đăng ở tương lai = hẹn giờ; đổi slug làm hỏng link cũ (cảnh báo);
 * bài nổi bật; sản phẩm gắn trong bài; tiêu đề / mô tả SEO riêng từng bài.
 */
export function normalizePost(input = {}, { existing = null, now = Date.now(), siteHost = '', taken = () => false } = {}) {
  const p = input || {}; const errors = []; const warnings = [];
  const kind = p.kind === 'page' ? 'page' : (existing ? existing.kind : 'article');
  const title = oneLine(p.title, 150);
  if (title.length < 3) errors.push('Cần tiêu đề (ít nhất 3 ký tự).');
  let slug = String(p.slug ?? '').trim().toLowerCase();
  if (!slug) slug = slugify(title, 80);
  if (!slugOk(slug)) errors.push('Đường dẫn (slug) chỉ gồm chữ thường không dấu, số và dấu gạch ngang.');
  else if (taken(kind, slug, existing && existing.id)) errors.push(`Đường dẫn "${slug}" đã có bài khác dùng.`);
  if (existing && existing.slug !== slug && existing.publishedOnce) warnings.push('Đổi đường dẫn sẽ làm hỏng link cũ đã chia sẻ. Nhớ thêm chuyển hướng 301 từ link cũ.');

  const clean = sanitizeHtml(p.html, { siteHost });
  warnings.push(...clean.warnings);
  const status = p.status === 'published' ? 'published' : 'draft';
  let publishAt = parseVnTime(p.publishAt);
  if (Number.isNaN(publishAt)) { errors.push('Ngày đăng không đúng dạng.'); publishAt = null; }
  if (status === 'published' && !publishAt) publishAt = existing && existing.publishAt ? existing.publishAt : now;
  if (status === 'published' && !plainText(clean.html)) errors.push('Bài đăng cần có nội dung.');

  const coverId = oneLine(p.coverId, 40);
  const coverAlt = oneLine(p.coverAlt, 180);
  if (coverId && altError(coverAlt)) warnings.push('Ảnh đại diện chưa có mô tả: sẽ dùng mô tả trong thư viện ảnh.');

  const seo = normalizeSeoFields(p.seo || {});
  errors.push(...seo.errors); warnings.push(...seo.warnings);

  const post = {
    id: existing ? existing.id : randomId('bv_', 10),
    kind, title, slug,
    category: oneLine(p.category, 40),
    excerpt: cut(p.excerpt, 300) || cutWords(clean.html, 160),
    html: clean.html,
    coverId, coverAlt,
    status, publishAt,
    featured: !!p.featured,
    productIds: [...new Set((Array.isArray(p.productIds) ? p.productIds : String(p.productIds || '').split(',')).map((x) => oneLine(x, 60)).filter(Boolean))].slice(0, 12),
    seo: seo.value,
    readMinutes: readingMinutes(clean.html),
    publishedOnce: !!(existing && existing.publishedOnce) || (status === 'published' && publishAt <= now),
    createdAt: existing ? existing.createdAt : now,
    updatedAt: now,
  };
  return { post, errors, warnings: [...new Set(warnings)] };
}

/** Khách đọc được chưa: đã đăng và tới giờ đăng (bài hẹn giờ tự hiện khi tới ngày – như HCK). */
export const isPublic = (p, now) => !!p && p.status === 'published' && !!p.publishAt && p.publishAt <= now;

export function postStatus(p, now) {
  if (p.status !== 'published') return { key: 'draft', label: 'Bản nháp' };
  if (p.publishAt > now) return { key: 'scheduled', label: 'Hẹn đăng' };
  return { key: 'live', label: 'Đã đăng' };
}

/** Bài mới nhất lên đầu; bản nháp và bài hẹn giờ trước (cho trang quản trị, như HCK). */
export function sortPostsAdmin(list) {
  const w = (p) => (p.status !== 'published' ? 2 : 0);
  return [...list].sort((a, b) => (w(b) - w(a)) || ((b.publishAt || b.updatedAt || 0) - (a.publishAt || a.updatedAt || 0)));
}
export function publicPosts(list, now, { kind = 'article', category = '' } = {}) {
  return list.filter((p) => p.kind === kind && isPublic(p, now) && (!category || p.category === category))
    .sort((a, b) => (b.publishAt - a.publishAt));
}

/** Cụm từ hứa công dụng chữa bệnh: thực phẩm không được quảng cáo như thuốc. Chỉ CẢNH BÁO quản trị, không chặn lưu. */
export const CLAIM_WORDS = ['chữa khỏi', 'chữa bệnh', 'điều trị', 'đặc trị', 'trị dứt', 'khỏi hẳn', 'thay thế thuốc', 'trị bệnh', 'phòng ngừa ung thư', 'cam kết khỏi', 'thần dược'];
export function claimWarnings(html, mandatoryLines = []) {
  let t = plainText(html).toLowerCase();
  for (const l of mandatoryLines) t = t.split(l.toLowerCase()).join(' ');   // câu bắt buộc có chữ "thuốc chữa bệnh" – không tính
  return CLAIM_WORDS.filter((w) => t.includes(w)).map((w) => `Bài có cụm "${w}": thực phẩm không được nói là chữa / trị bệnh. Nên sửa lại.`);
}

// ----------------------------- MENU -----------------------------
export const MENU_LIMITS = { items: 20, columns: 6, links: 20 };

/** Đọc các dòng "Tên | link" (cách nhập menu con của HCK). */
export function parseLinkLines(text) {
  return String(text || '').split('\n').map((d) => d.trim()).filter(Boolean).map((d) => {
    const [t, ...r] = d.split('|'); return { label: oneLine(t, 60), link: safeLink(r.join('|').trim()) };
  });
}

/**
 * Chuẩn hoá menu chính. Mỗi mục: tên hiển thị, tên vừa / tên ngắn (màn hẹp, như HCK), link, nổi bật (class "hot" của Polome),
 * ẩn tạm, các cột menu thả xuống (tiêu đề + danh sách link).
 */
export function normalizeMenu(items) {
  const errors = []; const out = [];
  for (const [i, n] of (Array.isArray(items) ? items : []).slice(0, MENU_LIMITS.items).entries()) {
    const label = oneLine(n && n.label, 40);
    const link = safeLink(n && n.link);
    if (!label) { errors.push(`Mục ${i + 1}: cần tên hiển thị.`); continue; }
    if (!link) errors.push(`Mục "${label}": link không hợp lệ.`);
    const columns = (Array.isArray(n.columns) ? n.columns : []).slice(0, MENU_LIMITS.columns).map((c) => ({
      title: oneLine(c && c.title, 40),
      links: (typeof c.links === 'string' ? parseLinkLines(c.links) : (Array.isArray(c.links) ? c.links : [])).slice(0, MENU_LIMITS.links)
        .map((l) => (Array.isArray(l) ? { label: oneLine(l[0], 60), link: safeLink(l[1]) } : { label: oneLine(l && l.label, 60), link: safeLink(l && l.link) }))
        .filter((l) => l.label && l.link),
    })).filter((c) => c.title || c.links.length);
    out.push({ label, short: oneLine(n.short, 24), tiny: oneLine(n.tiny, 14), link, highlight: !!n.highlight, hidden: !!n.hidden, columns });
  }
  return { menu: out, errors };
}

/** Mục menu khách thấy (bỏ mục ẩn). */
export const visibleMenu = (menu) => (menu || []).filter((n) => !n.hidden);
