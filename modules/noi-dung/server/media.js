// THƯ VIỆN ẢNH – luật thuần (không đọc/ghi file): nhận diện ảnh theo nội dung, kiểm tra mô tả (alt), kế hoạch các cỡ ảnh.
import { slugify, oneLine } from './util.js';

/** Loại ảnh được nhận. KHÔNG nhận SVG (có thể chứa mã chạy), HEIC (trình duyệt không hiện), BMP/TIFF. */
export const IMAGE_TYPES = {
  jpeg: { mime: 'image/jpeg', ext: 'jpg' },
  png: { mime: 'image/png', ext: 'png' },
  webp: { mime: 'image/webp', ext: 'webp' },
  gif: { mime: 'image/gif', ext: 'gif' },
};

/**
 * Nhận diện ảnh theo vài byte đầu (không tin đuôi file hay Content-Type trình duyệt gửi) và đọc kích thước.
 * @returns {{type:string, mime:string, ext:string, width:number, height:number} | null}
 */
export function sniffImage(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 24) return null;
  let type = null, width = 0, height = 0;
  if (buf[0] === 0x89 && buf.toString('latin1', 1, 4) === 'PNG') { type = 'png'; width = buf.readUInt32BE(16); height = buf.readUInt32BE(20); }
  else if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) { type = 'jpeg'; [width, height] = jpegSize(buf); }
  else if (buf.toString('latin1', 0, 6) === 'GIF87a' || buf.toString('latin1', 0, 6) === 'GIF89a') { type = 'gif'; width = buf.readUInt16LE(6); height = buf.readUInt16LE(8); }
  else if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP' && buf.length >= 30) {
    type = 'webp'; const fmt = buf.toString('latin1', 12, 16);
    if (fmt === 'VP8 ') { width = buf.readUInt16LE(26) & 0x3FFF; height = buf.readUInt16LE(28) & 0x3FFF; }
    else if (fmt === 'VP8L') { const b = buf.readUInt32LE(21); width = (b & 0x3FFF) + 1; height = ((b >>> 14) & 0x3FFF) + 1; }
    else if (fmt === 'VP8X') { width = 1 + buf.readUIntLE(24, 3); height = 1 + buf.readUIntLE(27, 3); }
  }
  if (!type || !(width > 0) || !(height > 0)) return null;
  return { type, ...IMAGE_TYPES[type], width, height };
}

function jpegSize(buf) {
  let p = 2;
  while (p + 9 < buf.length) {
    if (buf[p] !== 0xFF) { p++; continue; }
    const m = buf[p + 1];
    if (m === 0xFF) { p++; continue; }
    if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { p += 2; continue; }
    const len = buf.readUInt16BE(p + 2);
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return [buf.readUInt16BE(p + 7), buf.readUInt16BE(p + 5)];
    p += 2 + len;
  }
  return [0, 0];
}

/** Mô tả ảnh (alt) BẮT BUỘC: cho người khiếm thị và Google. Trả '' nếu hợp lệ, ngược lại là câu báo lỗi. */
export function altError(alt) {
  const a = oneLine(alt, 300);
  if (a.length < 3) return 'Cần mô tả ảnh (ít nhất 3 ký tự), ví dụ: "Gói miến gà sấy 3 vắt trên bàn gỗ".';
  if (a.length > 180) return 'Mô tả ảnh dài quá (tối đa 180 ký tự).';
  if (/^(img|dsc|image|anh|photo|screenshot|z\d+)[\s_-]*\d*(\.\w{3,4})?$/i.test(a) || /\.(jpe?g|png|webp|gif)$/i.test(a)) return 'Mô tả ảnh đang là tên file. Hãy tả nội dung ảnh bằng lời.';
  return '';
}

/**
 * Kiểm tra một ảnh tải lên. Trả { ok, info, errors[] }.
 * @param {{buffer:Buffer, alt:string}} f
 * @param {{maxBytes:number, maxSide?:number}} lim
 */
export function checkUpload(f, lim) {
  const errors = [];
  const buf = f && f.buffer;
  if (!Buffer.isBuffer(buf) || !buf.length) return { ok: false, info: null, errors: ['Chưa có ảnh.'] };
  if (buf.length > lim.maxBytes) errors.push(`Ảnh nặng quá (${(buf.length / 1048576).toFixed(1)} MB, tối đa ${(lim.maxBytes / 1048576).toFixed(0)} MB).`);
  const info = sniffImage(buf);
  if (!info) errors.push('File không phải ảnh JPG, PNG, WebP hoặc GIF (SVG không được nhận vì lý do an toàn).');
  else if (Math.max(info.width, info.height) > (lim.maxSide || 8000)) errors.push(`Ảnh quá to (${info.width}×${info.height}), tối đa ${lim.maxSide || 8000}px mỗi chiều.`);
  else if (Math.min(info.width, info.height) < 50) errors.push('Ảnh quá nhỏ (dưới 50px).');
  const ae = altError(f.alt); if (ae) errors.push(ae);
  return { ok: errors.length === 0, info, errors };
}

/** Tên file gốc an toàn: 'Miến gà (1).JPG' → 'mien-ga-1-<mã>'. */
export function fileBase(filename, id) {
  const base = slugify(String(filename || '').replace(/\.[a-z0-9]{2,5}$/i, ''), 50) || 'anh';
  return `${base}-${id}`;
}

/** Các bề rộng cần tạo (nhỏ hơn ảnh gốc). Mặc định 400 (thẻ sản phẩm, ảnh nhỏ), 800 (bài viết, điện thoại), 1600 (banner máy tính). */
export const DEFAULT_WIDTHS = [400, 800, 1600];
export function variantWidths(originalWidth, widths = DEFAULT_WIDTHS) {
  return [...new Set(widths)].filter((w) => w < originalWidth).sort((a, b) => a - b);
}

/** srcset cho thẻ <img>: ưu tiên bản WebP; ảnh gốc là cỡ lớn nhất. */
export function srcsetOf(m) {
  if (!m) return '';
  const vs = (m.variants || []).filter((v) => v.url && v.width);
  const webp = vs.filter((v) => v.format === 'webp');
  const use = webp.length ? webp : vs;
  const list = use.map((v) => `${v.url} ${v.width}w`);
  if (!use.some((v) => v.width >= m.width)) list.push(`${m.url} ${m.width}w`);   // màn rộng cần ảnh gốc
  return list.join(', ');
}

/** Bản nhỏ nhất ≥ minWidth (để hiện trong lưới thư viện, thẻ sản phẩm). */
export function pickVariant(m, minWidth) {
  if (!m) return null;
  const vs = (m.variants || []).filter((v) => v.width >= minWidth).sort((a, b) => a.width - b.width || (a.format === 'webp' ? -1 : 1));
  return vs[0] || { url: m.url, width: m.width, height: m.height, format: m.mime.split('/')[1] };
}

/** Nơi một ảnh đang được dùng (banner, bài viết) – không cho xoá ảnh đang dùng. */
export function findUsages(mediaId, { banners = [], posts = [] }, url = '') {
  const out = [];
  for (const b of banners) if (b.imageId === mediaId || b.imageMobileId === mediaId) out.push({ kind: 'banner', id: b.id, label: b.title || 'Banner' });
  for (const p of posts) {
    if (p.coverId === mediaId || (url && String(p.html || '').includes(url))) out.push({ kind: p.kind, id: p.id, label: p.title });
  }
  return out;
}
