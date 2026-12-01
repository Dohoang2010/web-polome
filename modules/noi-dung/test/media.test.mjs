import test from 'node:test';
import assert from 'node:assert/strict';
import { sniffImage, altError, checkUpload, fileBase, variantWidths, srcsetOf, pickVariant, findUsages } from '../server/media.js';
import { decodePng, encodePng, resizeRgba, whiteToAlpha, solid, fillShape } from '../server/png.js';
import { makeVariants } from '../server/image-pipeline.js';

export function samplePng(w = 120, h = 90) {
  const img = solid(w, h, [255, 255, 255]);
  fillShape(img, { x: Math.round(w * 0.3), y: Math.round(h * 0.2), w: Math.round(w * 0.4), h: Math.round(h * 0.6), color: [200, 60, 30], ellipse: true });
  return encodePng(img);
}
/** Đầu file JPEG tối thiểu (SOF0) để thử đọc kích thước. */
export function jpegHeader(w, h) {
  const app0 = Buffer.from([0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
  const sof = Buffer.from([0xFF, 0xC0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  return Buffer.concat([Buffer.from([0xFF, 0xD8]), app0, sof, Buffer.alloc(64)]);
}

test('nhận diện ảnh theo nội dung, không theo đuôi file', () => {
  assert.deepEqual(sniffImage(samplePng(120, 90)), { type: 'png', mime: 'image/png', ext: 'png', width: 120, height: 90 });
  const j = sniffImage(jpegHeader(1600, 1200)); assert.equal(j.type, 'jpeg'); assert.equal(j.width, 1600); assert.equal(j.height, 1200);
  const gif = Buffer.concat([Buffer.from('GIF89a'), Buffer.from([10, 0, 20, 0]), Buffer.alloc(20)]);
  assert.equal(sniffImage(gif).height, 20);
  const webp = Buffer.alloc(40); webp.write('RIFF', 0, 'latin1'); webp.write('WEBP', 8, 'latin1'); webp.write('VP8X', 12, 'latin1'); webp.writeUIntLE(799, 24, 3); webp.writeUIntLE(599, 27, 3);
  assert.deepEqual([sniffImage(webp).width, sniffImage(webp).height], [800, 600]);
  assert.equal(sniffImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>')), null);
  assert.equal(sniffImage(Buffer.from('<html><script>alert(1)</script></html>  ')), null);
});

test('mô tả ảnh (alt) bắt buộc và không được là tên file', () => {
  assert.ok(altError(''));
  assert.ok(altError('ab'));
  assert.ok(altError('IMG_1234.JPG'));
  assert.ok(altError('dsc0001'));
  assert.equal(altError('Gói miến gà sấy 3 vắt trên bàn gỗ'), '');
});

test('kiểm tra ảnh tải lên: loại, dung lượng, alt', () => {
  const png = samplePng();
  assert.equal(checkUpload({ buffer: png, alt: 'Bát miến gà' }, { maxBytes: 1e6 }).ok, true);
  const big = checkUpload({ buffer: png, alt: 'Bát miến gà' }, { maxBytes: 100 });
  assert.equal(big.ok, false); assert.match(big.errors[0], /nặng quá/);
  const svg = checkUpload({ buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'.padEnd(60)), alt: 'Logo shop' }, { maxBytes: 1e6 });
  assert.equal(svg.ok, false); assert.match(svg.errors[0], /SVG không được nhận/);
  assert.equal(checkUpload({ buffer: png, alt: '' }, { maxBytes: 1e6 }).ok, false);
});

test('tên file an toàn và các cỡ cần tạo', () => {
  assert.equal(fileBase('Miến Gà (1).JPG', 'abc'), 'mien-ga-1-abc');
  assert.equal(fileBase('../../etc/passwd', 'x'), 'etc-passwd-x');
  assert.deepEqual(variantWidths(1000), [400, 800]);
  assert.deepEqual(variantWidths(300), []);
});

test('PNG: mã hoá → giải mã giữ nguyên điểm ảnh; thu nhỏ; xoá nền trắng chỉ ở vùng nối mép', () => {
  const img = fillShape(solid(40, 30, [255, 255, 255]), { x: 10, y: 5, w: 20, h: 20, color: [10, 120, 200] });
  fillShape(img, { x: 15, y: 10, w: 6, h: 6, color: [255, 255, 255] });   // ô trắng BÊN TRONG sản phẩm
  const back = decodePng(encodePng(img));
  assert.equal(back.width, 40); assert.ok(back.data.equals(img.data));
  const small = resizeRgba(back, 20); assert.deepEqual([small.width, small.height], [20, 15]);
  const removed = whiteToAlpha(back);
  assert.equal(removed, 40 * 30 - 20 * 20);
  const at = (x, y) => back.data[(y * 40 + x) * 4 + 3];
  assert.equal(at(0, 0), 0); assert.equal(at(12, 8), 255); assert.equal(at(17, 12), 255);   // ô trắng bên trong được giữ
});

test('không có thư viện ảnh: PNG được thu nhỏ bằng Node, JPEG giữ nguyên', async () => {
  const png = samplePng(1000, 500);
  const r = await makeVariants(png, sniffImage(png), { lib: null });
  assert.equal(r.engine, 'node'); assert.deepEqual(r.variants.map((v) => [v.width, v.height, v.format]), [[400, 200, 'png'], [800, 400, 'png']]);
  assert.equal(sniffImage(r.variants[0].buffer).width, 400);
  const j = await makeVariants(jpegHeader(2000, 1000), { type: 'jpeg', width: 2000, height: 1000 }, { lib: null });
  assert.equal(j.engine, 'none'); assert.equal(j.variants.length, 0); assert.match(j.note, /sharp/);
});

test('có thư viện ảnh (giả lập giao diện sharp): tạo WebP từng cỡ, bỏ bản không nhẹ hơn', async () => {
  const calls = [];
  const fakeSharp = () => { const st = {}; const api = {
    rotate: () => api, resize: (o) => { st.w = o.width; return api; }, webp: (o) => { st.q = o.quality; return api; },
    toBuffer: async () => { calls.push(st.w); return { data: Buffer.alloc(st.w === 2000 ? 999999 : st.w), info: { width: st.w, height: st.w / 2 } }; } }; return api; };
  const r = await makeVariants(Buffer.alloc(5000), { type: 'jpeg', width: 2000, height: 1000 }, { lib: fakeSharp });
  assert.equal(r.engine, 'sharp');
  assert.deepEqual(calls, [400, 800, 1600, 2000]);
  assert.deepEqual(r.variants.map((v) => [v.width, v.format]), [[400, 'webp'], [800, 'webp'], [1600, 'webp']]);   // bản 2000 nặng hơn gốc → bỏ
});

test('srcset ưu tiên WebP, chọn cỡ vừa đủ, tìm nơi đang dùng ảnh', () => {
  const m = { id: 'md1', url: '/m/a.jpg', mime: 'image/jpeg', width: 2000, height: 1000, variants: [{ width: 400, height: 200, format: 'webp', url: '/m/a-400.webp' }, { width: 800, height: 400, format: 'webp', url: '/m/a-800.webp' }] };
  assert.equal(srcsetOf(m), '/m/a-400.webp 400w, /m/a-800.webp 800w, /m/a.jpg 2000w');
  assert.equal(pickVariant(m, 500).url, '/m/a-800.webp');
  assert.equal(pickVariant(m, 1200).url, '/m/a.jpg');
  const used = findUsages('md1', { banners: [{ id: 'b', imageId: 'md1', title: 'Sale' }], posts: [{ id: 'p', kind: 'article', title: 'Bài', coverId: '', html: '<img src="/m/a.jpg">' }] }, '/m/a.jpg');
  assert.deepEqual(used.map((u) => u.id), ['b', 'p']);
});
