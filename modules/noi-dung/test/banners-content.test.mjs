import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBanner, isLive, bannerStatus, liveBanners, reorder } from '../server/banners.js';
import { normalizePost, isPublic, postStatus, normalizeMenu, parseLinkLines, claimWarnings, readingMinutes } from '../server/content.js';
import { normalizeSeoEntry, resolveSeo, renderHeadTags, sitemapEntries, renderSitemap, mergeSitemap, articleJsonLd, ldJson } from '../server/seo.js';
import { safeLink, parseVnTime, slugify } from '../server/util.js';
import { renderSlider, renderMenuLinks, expandProductTokens, noticesFor } from '../server/render.js';
import { DEFAULT_NOTICES } from '../server/config.js';

const T = (s) => parseVnTime(s);

test('link banner / menu: chỉ đường dẫn trong web hoặc http(s)', () => {
  assert.equal(safeLink('/danh-muc/sua?sale=1'), '/danh-muc/sua?sale=1');
  assert.equal(safeLink('https://zalo.me/0900000000'), 'https://zalo.me/0900000000');
  for (const bad of ['javascript:alert(1)', ' JAVASCRIPT:alert(1)', 'data:text/html,x', '//evil.example', '/\\evil.example', 'vbscript:x']) assert.equal(safeLink(bad), '', bad);
});

test('banner: bắt buộc link, ảnh hoặc tiêu đề, mô tả ảnh; lịch hiện hợp lệ', () => {
  assert.match(normalizeBanner({ title: 'Sale' }).errors.join(), /Cần link/);
  assert.match(normalizeBanner({ link: '/' }).errors.join(), /cần ảnh hoặc tiêu đề/);
  assert.match(normalizeBanner({ link: '/', imageId: 'md1', alt: '' }).errors.join(), /mô tả ảnh/);
  assert.match(normalizeBanner({ link: 'javascript:alert(1)', title: 'x' }).errors.join(), /Link không hợp lệ/);
  assert.match(normalizeBanner({ link: '/', title: 'x', startAt: '2026-12-10', endAt: '2026-12-01' }).errors.join(), /phải sau/);
  const { banner, errors } = normalizeBanner({ link: '/danh-muc/dac-san', title: 'Đặc sản', bg: '#fbd9d0', startAt: '2026-12-01T00:00', endAt: '2026-12-10T00:00' });
  assert.deepEqual(errors, []); assert.equal(banner.bg, '#FBD9D0'); assert.equal(banner.startAt, Date.UTC(2026, 10, 30, 17));
});

test('banner hẹn giờ: chỉ hiện trong khoảng [bắt đầu, kết thúc) theo giờ Việt Nam', () => {
  const b = normalizeBanner({ link: '/', title: 'Tết', startAt: '2026-12-20', endAt: '2026-12-25' }).banner;
  assert.equal(isLive(b, T('2026-12-19T23:59')), false);
  assert.equal(isLive(b, T('2026-12-20T00:00')), true);
  assert.equal(isLive(b, T('2026-12-25T00:00')), false);
  assert.equal(bannerStatus(b, T('2026-12-01')).key, 'scheduled');
  assert.equal(bannerStatus(b, T('2026-12-26')).key, 'expired');
  assert.equal(bannerStatus({ ...b, active: false }, T('2026-12-21')).key, 'off');
});

test('thứ tự banner và danh sách đang chạy', () => {
  const list = ['a', 'b', 'c'].map((id, i) => ({ id, title: id, link: '/', active: true, order: (i + 1) * 10, createdAt: i }));
  assert.deepEqual(reorder(list, ['c', 'x', 'a', 'c']), [{ id: 'c', order: 10 }, { id: 'a', order: 20 }, { id: 'b', order: 30 }]);
  list[1].active = false;
  assert.deepEqual(liveBanners(list, Date.now()).map((b) => b.id), ['a', 'c']);
});

test('slider theo markup Polome, banner đầu là ảnh LCP, chữ được escape', () => {
  const img = { url: '/m/a.jpg', mime: 'image/jpeg', width: 1200, height: 800, alt: 'Miến', variants: [{ width: 800, height: 533, format: 'webp', url: '/m/a-800.webp' }] };
  const html = renderSlider([{ title: 'Miến <b>gà</b>', eyebrow: 'Mới', sub: 'Ngon', cta: 'Mua ngay', link: '/san-pham/mien-ga', bg: '#FFE3C2', image: img, alt: 'Bát miến' }, { title: 'Hai', link: '/', bg: '#FFFFFF', image: img, alt: 'x' }]);
  assert.match(html, /<a href="\/san-pham\/mien-ga" class="slide on" style="--bg:#FFE3C2">/);
  assert.match(html, /<h2>Miến &lt;b&gt;gà&lt;\/b&gt;<\/h2>/);
  assert.match(html, /<span class="btn">Mua ngay →<\/span>/);
  assert.match(html.split('</a>')[0], /fetchpriority="high"/);
  assert.match(html.split('</a>')[1], /loading="lazy"/);
});

test('bài viết: slug tự tạo, nháp / hẹn giờ / đã đăng, HTML được lọc khi lưu', () => {
  const now = T('2026-12-01T10:00');
  const r = normalizePost({ title: 'Cách nấu miến gà ngon', html: '<p>Đun <b>sôi</b></p><script>alert(1)</script>', status: 'published' }, { now });
  assert.deepEqual(r.errors, []);
  assert.equal(r.post.slug, 'cach-nau-mien-ga-ngon');
  assert.equal(r.post.html, '<p>Đun <b>sôi</b></p>');
  assert.equal(r.post.publishAt, now); assert.equal(isPublic(r.post, now), true);
  const later = normalizePost({ title: 'Bài Tết', html: '<p>x</p>', status: 'published', publishAt: '2026-12-20T08:00' }, { now }).post;
  assert.equal(isPublic(later, now), false); assert.equal(postStatus(later, now).key, 'scheduled');
  assert.equal(isPublic(later, T('2026-12-20T08:00')), true);
  const draft = normalizePost({ title: 'Nháp', html: '' }, { now }).post;
  assert.equal(postStatus(draft, now).key, 'draft');
  assert.match(normalizePost({ title: 'Trống', html: '<p> </p>', status: 'published' }, { now }).errors.join(), /cần có nội dung/);
  assert.match(normalizePost({ title: 'Trùng', slug: 'a-b' }, { now, taken: () => true }).errors.join(), /đã có bài khác/);
  assert.match(normalizePost({ title: 'Sai', slug: 'Có Dấu' }, { now }).errors.join(), /chữ thường không dấu/);
  const changed = normalizePost({ title: 'Mới', slug: 'moi' }, { now, existing: { ...r.post, publishedOnce: true } });
  assert.match(changed.warnings.join(), /301/);
  assert.equal(slugify('Đặc sản Tây Bắc & đồ ăn vặt'), 'dac-san-tay-bac-do-an-vat');
  assert.equal(readingMinutes('<p>' + 'từ '.repeat(1000) + '</p>'), 5);
});

test('cảnh báo cụm từ chữa bệnh, bỏ qua câu bắt buộc', () => {
  assert.equal(claimWarnings('<p>Thực phẩm này không phải là thuốc, không có tác dụng thay thế thuốc chữa bệnh.</p>', Object.values(DEFAULT_NOTICES).flat()).length, 0);
  assert.equal(claimWarnings('<p>Uống đều giúp chữa khỏi biếng ăn</p>').length, 1);
});

test('câu bắt buộc theo nhóm hàng và thẻ sản phẩm trong bài', () => {
  const prods = [{ id: 1, slug: 'sua-a', name: 'Sữa <A>', price: 350000, category: 'sua', image: '/a.jpg' }, { id: 2, slug: 'vit-b', name: 'Vitamin B', price: 200000, category: 'vitamin', image: '/b.jpg', hidden: true }];
  assert.deepEqual(noticesFor(prods, DEFAULT_NOTICES), ['Sữa mẹ là thức ăn tốt nhất cho sức khỏe và sự phát triển toàn diện của trẻ nhỏ.', 'Thực phẩm này không phải là thuốc, không có tác dụng thay thế thuốc chữa bệnh.']);
  const html = expandProductTokens('<p>[[sp:sua-a]]</p><p>[[sp:vit-b]]</p>', prods);
  assert.match(html, /Sữa &lt;A&gt;/); assert.match(html, /350\.000₫/); assert.doesNotMatch(html, /Vitamin B/);
});

test('menu: chuẩn hoá, dòng "Tên | link" như HCK, link xấu bị báo lỗi', () => {
  assert.deepEqual(parseLinkLines('Sữa | /danh-muc/sua\nXấu | javascript:x\n'), [{ label: 'Sữa', link: '/danh-muc/sua' }, { label: 'Xấu', link: '' }]);
  const { menu, errors } = normalizeMenu([{ label: '🔥 Giảm giá', link: '/san-pham?sale=1', highlight: true, columns: [{ title: 'Nhóm', links: 'Sữa | /danh-muc/sua\nXấu | javascript:x' }] }, { label: 'Ẩn', link: '/x', hidden: true }]);
  assert.deepEqual(errors, []); assert.equal(menu[0].columns[0].links.length, 1);
  assert.match(normalizeMenu([{ label: 'A', link: 'javascript:alert(1)' }]).errors.join(), /link không hợp lệ/);
  const html = renderMenuLinks(menu.filter((n) => !n.hidden), '/san-pham?sale=1');
  assert.match(html, /<a href="\/san-pham\?sale=1" class="hot on">🔥 Giảm giá<\/a>/);
});

test('SEO: kiểm đường dẫn, độ dài, escape khi in thẻ', () => {
  assert.match(normalizeSeoEntry({ path: 'san-pham' }).errors.join(), /bắt đầu bằng \//);
  assert.match(normalizeSeoEntry({ path: '/x', canonical: 'javascript:alert(1)' }).errors.join(), /Canonical/);
  const e = normalizeSeoEntry({ path: '/', title: 'Polome "đặc sản" <ngon>', description: 'Mô tả' }); assert.deepEqual(e.errors, []); assert.ok(e.warnings.length);
  const meta = resolveSeo({ path: '/', siteUrl: 'http://160.250.4.124', shopName: 'Polome', entry: e.entry });
  const head = renderHeadTags(meta);
  assert.match(head, /<title>Polome &quot;đặc sản&quot; &lt;ngon&gt;<\/title>/);
  assert.match(head, /<link rel="canonical" href="http:\/\/160.250.4.124\/">/);
  assert.doesNotMatch(head, /<ngon>/);
  const post = { title: 'Bài', slug: 'bai', excerpt: 'Tóm tắt', seo: { title: '', description: '', noindex: true }, publishAt: 1, updatedAt: 2 };
  const m2 = resolveSeo({ path: '/cam-nang/bai', siteUrl: 'https://polome.vn', shopName: 'Polome', post });
  assert.equal(m2.title, 'Bài – Polome'); assert.equal(m2.type, 'article'); assert.match(renderHeadTags(m2), /noindex/);
});

test('JSON-LD không cho chèn </script>', () => {
  assert.equal(ldJson({ a: '</script><script>alert(1)</script>' }).includes('</script>'), false);
  const ld = articleJsonLd({ title: 'A </script>', slug: 'a', excerpt: 'x', publishAt: T('2026-12-01'), category: 'Mẹo' }, { siteUrl: 'https://polome.vn', shopName: 'Polome' });
  assert.equal((ld.match(/<\/script>/g) || []).length, 2);
  assert.match(ld, /"datePublished":"2026-12-01"/);
});

test('sitemap: bài đã đăng, bỏ nháp / hẹn giờ / noindex; chèn vào sitemap sẵn có của Polome', () => {
  const now = T('2026-12-01T10:00');
  const posts = [
    { kind: 'article', slug: 'a', status: 'published', publishAt: T('2026-11-20'), updatedAt: T('2026-11-21'), seo: {} },
    { kind: 'article', slug: 'nhap', status: 'draft', seo: {} },
    { kind: 'article', slug: 'sau', status: 'published', publishAt: T('2026-12-20'), seo: {} },
    { kind: 'article', slug: 'an', status: 'published', publishAt: T('2026-11-01'), seo: { noindex: true } },
    { kind: 'page', slug: 'gioi-thieu', status: 'published', publishAt: T('2026-11-01'), seo: {} },
  ];
  const ent = sitemapEntries({ posts, siteUrl: 'http://160.250.4.124', now, isPublic });
  assert.deepEqual(ent.map((e) => e.loc), ['http://160.250.4.124/cam-nang', 'http://160.250.4.124/cam-nang/a']);
  assert.match(renderSitemap(ent), /<lastmod>2026-11-21<\/lastmod>/);
  const old = '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>http://160.250.4.124/cam-nang</loc></url></urlset>';
  const merged = mergeSitemap(old, ent);
  assert.equal((merged.match(/cam-nang<\/loc>/g) || []).length, 1);
  assert.match(merged, /cam-nang\/a<\/loc>/);
});
