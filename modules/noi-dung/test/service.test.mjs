// Chạy cả luồng qua bảng route (như Polome gọi), kho trong bộ nhớ + thư mục ảnh tạm, KHÔNG có sharp, KHÔNG có AI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createNoiDungAnh, createJsonStore, buildRoutes, matchRoute, runRoute, PERMS } from '../server/index.js';
import { encodePng, solid, fillShape } from '../server/png.js';
import { parseVnTime } from '../server/util.js';

const PRODUCTS = [
  { id: 1, name: 'Miến gà sấy (hàng mẫu)', slug: 'mien-ga-mau', price: 89000, category: 'mien', image: '/img/a.jpg' },
  { id: 2, name: 'Sữa bột mẫu', slug: 'sua-mau', price: 450000, category: 'sua', image: '/img/b.jpg' },
];
const png = (w = 600, h = 400) => encodePng(fillShape(solid(w, h, [255, 255, 255]), { x: w / 4, y: h / 4, w: w / 2, h: h / 2, color: [220, 80, 40], ellipse: true }));

async function setup({ perms = Object.values(PERMS) } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'nd-svc-'));
  let t = parseVnTime('2026-12-01T09:00');
  const nd = await createNoiDungAnh({ store: createJsonStore(null), now: () => t,
    config: { mediaDir: join(dir, 'media'), mediaUrl: '/media/nd', siteUrl: 'http://160.250.4.124', siteHost: '160.250.4.124', bgRemoval: 'off' },
    hooks: { listProducts: async () => PRODUCTS, imageLib: null, bgAdapter: null } });
  const routes = buildRoutes(nd.service, nd.cover);
  const call = async (method, path, body = {}, query = {}) => {
    const m = matchRoute(routes, method, path); assert.ok(m, `không có route ${method} ${path}`);
    return runRoute(m.route, { body, query, params: m.params, actor: 'Thử', can: async (p) => perms.includes(p) });
  };
  return { nd, call, dir, setTime: (s) => { t = parseVnTime(s); }, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test('quyền: thiếu quyền thì 403, công khai thì không cần', async () => {
  const s = await setup({ perms: [PERMS.VIEW] });
  assert.equal((await s.call('POST', '/api/noi-dung/admin/banners', { title: 'x', link: '/' })).status, 403);
  assert.equal((await s.call('GET', '/api/noi-dung/admin/banners')).status, 200);
  assert.equal((await s.call('GET', '/api/noi-dung/banners')).status, 200);
  const me = (await s.call('GET', '/api/noi-dung/admin/me')).json;
  assert.equal(me.perms.view, true); assert.equal(me.perms.banner, false);
  s.done();
});

test('thư viện ảnh: tải lên (alt bắt buộc), tạo cỡ PNG bằng Node, không xoá ảnh đang dùng', async () => {
  const s = await setup();
  const bad = await s.call('POST', '/api/noi-dung/admin/media', { filename: 'a.png', data: png().toString('base64'), alt: '' });
  assert.equal(bad.status, 400); assert.match(bad.json.msg, /mô tả ảnh/);
  const up = await s.call('POST', '/api/noi-dung/admin/media', { filename: 'Bát Miến.png', data: 'data:image/png;base64,' + png(1000, 500).toString('base64'), alt: 'Bát miến gà nóng' });
  assert.equal(up.status, 200, JSON.stringify(up.json));
  const m = up.json.media;
  assert.match(m.url, /^\/media\/nd\/2026-12\/bat-mien-[0-9a-f]+\.png$/);
  assert.deepEqual(m.variants.map((v) => v.width), [400, 800]);
  assert.ok(existsSync(join(s.dir, 'media', m.key)) && existsSync(join(s.dir, 'media', m.variants[0].key)));
  const svg = await s.call('POST', '/api/noi-dung/admin/media', { filename: 'x.svg', data: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'.padEnd(80)).toString('base64'), alt: 'Logo shop' });
  assert.equal(svg.status, 400);
  const b = await s.call('POST', '/api/noi-dung/admin/banners', { link: '/danh-muc/mien', imageId: m.id, alt: '', title: '' });
  assert.equal(b.status, 200, JSON.stringify(b.json)); assert.equal(b.json.banner.alt, 'Bát miến gà nóng');   // lấy mô tả từ thư viện
  const del = await s.call('POST', `/api/noi-dung/admin/media/${m.id}/delete`);
  assert.equal(del.status, 400); assert.match(del.json.msg, /đang được dùng/);
  await s.call('POST', `/api/noi-dung/admin/banners/${b.json.banner.id}/delete`);
  assert.equal((await s.call('POST', `/api/noi-dung/admin/media/${m.id}/delete`)).status, 200);
  assert.equal(existsSync(join(s.dir, 'media', m.key)), false);
  s.done();
});

test('banner hẹn giờ hiện đúng lúc ở API công khai, slider theo markup Polome', async () => {
  const s = await setup();
  await s.call('POST', '/api/noi-dung/admin/banners', { title: 'Tết sum vầy', link: '/danh-muc/dac-san', startAt: '2026-12-20', endAt: '2027-01-05', cta: 'Xem quà Tết' });
  await s.call('POST', '/api/noi-dung/admin/banners', { title: 'Miến gà', link: '/san-pham/mien-ga-mau', order: 1 });
  let pub = (await s.call('GET', '/api/noi-dung/banners')).json;
  assert.deepEqual(pub.list.map((b) => b.title), ['Miến gà']);
  s.setTime('2026-12-21T08:00');
  pub = (await s.call('GET', '/api/noi-dung/banners')).json;
  assert.deepEqual(pub.list.map((b) => b.title), ['Miến gà', 'Tết sum vầy']);
  assert.match(pub.html, /class="slide on"/);
  s.done();
});

test('bài Cẩm nang: lọc XSS khi lưu, hẹn giờ, trang khách có SEO + JSON-LD + câu bắt buộc', async () => {
  const s = await setup();
  const r = await s.call('POST', '/api/noi-dung/admin/posts', { kind: 'article', title: 'Pha sữa đúng cách', category: 'Mẹ và bé', status: 'published',
    html: '<p>Rửa tay sạch.</p><img src=x onerror=alert(1)><p>[[sp:sua-mau]]</p><a href="javascript:alert(1)">bấm</a>', seo: { description: 'Hướng dẫn pha sữa cho bé từng bước, đúng nhiệt độ, đúng tỉ lệ và giữ vệ sinh bình sữa an toàn cho cả nhà mỗi ngày.' } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.doesNotMatch(r.json.post.html, /onerror|javascript:/);
  assert.ok(r.json.warnings.some((w) => /alt/.test(w)));
  const page = await s.nd.service.articlePage('pha-sua-dung-cach');
  assert.equal(page.status, 200);
  assert.match(page.headHtml, /<title>Pha sữa đúng cách – Polome<\/title>/);
  assert.match(page.headHtml, /<link rel="canonical" href="http:\/\/160.250.4.124\/cam-nang\/pha-sua-dung-cach">/);
  assert.match(page.headHtml, /"@type":"BlogPosting"/);
  assert.match(page.bodyHtml, /Sữa bột mẫu/);
  assert.match(page.bodyHtml, /Sữa mẹ là thức ăn tốt nhất cho sức khỏe và sự phát triển toàn diện của trẻ nhỏ\./);
  const later = await s.call('POST', '/api/noi-dung/admin/posts', { title: 'Bài hẹn giờ', status: 'published', publishAt: '2026-12-10T08:00', html: '<p>Sắp tới</p>' });
  assert.equal(later.json.post.status2.key, 'scheduled');
  assert.equal((await s.nd.service.articlePage('bai-hen-gio')).status, 404);
  const list = await s.nd.service.articleListPage();
  assert.match(list.bodyHtml, /Pha sữa đúng cách/); assert.doesNotMatch(list.bodyHtml, /Bài hẹn giờ/);
  const sm = await s.nd.sitemap({ existingXml: '<?xml version="1.0"?><urlset><url><loc>http://160.250.4.124/</loc></url></urlset>' });
  assert.match(sm.xml, /<loc>http:\/\/160.250.4.124\/<\/loc>.*cam-nang\/pha-sua-dung-cach/s);
  const dup = await s.call('POST', '/api/noi-dung/admin/posts', { title: 'Pha sữa đúng cách', html: '<p>x</p>' });
  assert.equal(dup.status, 400); assert.match(dup.json.msg, /đã có bài khác/);
  s.done();
});

test('menu và SEO theo đường dẫn', async () => {
  const s = await setup();
  assert.equal((await s.nd.publicMenu()).menu, null);   // chưa sửa → Polome giữ menu cũ
  const r = await s.call('POST', '/api/noi-dung/admin/menu', { menu: [{ label: 'Tất cả', link: '/san-pham' }, { label: '🔥 Giảm giá', link: '/san-pham?sale=1', highlight: true }, { label: 'Ẩn', link: '/x', hidden: true }] });
  assert.equal(r.status, 200);
  const pm = await s.nd.publicMenu('/san-pham');
  assert.equal(pm.menu.length, 2); assert.match(pm.html, /class="on">Tất cả/);
  assert.equal((await s.call('POST', '/api/noi-dung/admin/seo', { path: '/', title: 'Polome – Đặc sản ngon', description: 'Ngắn' })).status, 200);
  const seo = await s.nd.seoFor('/');
  assert.equal(seo.overridden, true); assert.match(seo.headHtml, /<title>Polome – Đặc sản ngon<\/title>/);
  assert.equal((await s.call('POST', '/api/noi-dung/admin/seo', { path: '/x', canonical: 'javascript:alert(1)' })).status, 400);
  s.done();
});

test('ảnh bìa không AI, không thư viện ảnh: xoá nền trắng PNG → SVG → lưu vào thư viện', async () => {
  const s = await setup();
  const st = (await s.call('GET', '/api/noi-dung/admin/cover')).json;
  assert.equal(st.ai.ok, false); assert.equal(st.output, 'svg');
  const start = await s.call('POST', '/api/noi-dung/admin/cover', { data: png(300, 300).toString('base64'), mode: 'ai', title: 'Miến gà sấy (hàng mẫu)', productId: '1' });
  assert.equal(start.status, 200, JSON.stringify(start.json));
  await s.nd.queue.idle();
  const job = (await s.call('GET', `/api/noi-dung/admin/cover/${start.json.jobId}`)).json;
  assert.equal(job.status, 'done', job.error);
  assert.match(job.preview, /^data:image\/svg\+xml;base64,/);
  assert.ok(job.notes.some((n) => /AI đang tắt/.test(n)));   // AI tắt → tự lùi về xoá nền trắng
  const svg = Buffer.from(job.preview.split(',')[1], 'base64').toString();
  assert.match(svg, /Miến gà sấy/); assert.doesNotMatch(svg, /<script/i);
  const used = await s.call('POST', `/api/noi-dung/admin/cover/${start.json.jobId}/use`, { alt: 'Ảnh bìa miến gà sấy' });
  assert.equal(used.status, 200, JSON.stringify(used.json));
  assert.match(used.json.media.url, /anh-bia-mien-ga-say-hang-mau-[0-9a-f]+\.svg$/);
  assert.equal(used.json.media.generated, true);
  const jpg = await s.call('POST', '/api/noi-dung/admin/cover', { data: 'x'.repeat(20), mode: 'keep', title: 'A' });
  assert.equal(jpg.status, 400);
  s.done();
});
