// TẠO CÁC CỠ ẢNH (WebP) – có thư viện ảnh thì dùng, không có thì lùi về Node thuần.
//  - Có `sharp` (Polome đã cài, hoặc truyền qua hooks.imageLib): mỗi cỡ một bản WebP (chất lượng như HCK: PNG 85, JPG 78),
//    xoay đúng chiều theo EXIF, bỏ bản WebP nào không nhẹ hơn ảnh gốc (như HCK anh-webp.js).
//  - Không có thư viện: ảnh PNG được thu nhỏ bằng Node thuần (png.js) thành PNG các cỡ; JPG / WebP / GIF giữ nguyên bản gốc.
import { decodePng, encodePng, resizeRgba, MAX_PIXELS } from './png.js';
import { variantWidths } from './media.js';

/** Thử nạp sharp (không bắt buộc). Trả module hoặc null. Không bao giờ ném lỗi. */
export async function detectImageLib() {
  try {
    const m = await import('sharp');
    const sharp = m.default || m;
    if (typeof sharp === 'function') { try { sharp.concurrency(1); sharp.cache(false); } catch { /* bản cũ */ } return sharp; }
  } catch { /* chưa cài: dùng đường lùi */ }
  return null;
}

/**
 * @param {Buffer} buffer ảnh gốc (đã qua checkUpload)
 * @param {{type:string, width:number, height:number}} info từ sniffImage
 * @param {{lib?:any, widths?:number[]}} [opt]
 * @returns {Promise<{variants:Array<{width:number,height:number,format:string,buffer:Buffer}>, engine:'sharp'|'node'|'none', note:string}>}
 */
export async function makeVariants(buffer, info, opt = {}) {
  const widths = variantWidths(info.width, opt.widths);
  const lib = opt.lib || null;
  if (lib) {
    const out = [];
    const all = [...widths, info.width];   // thêm bản WebP cùng cỡ ảnh gốc
    for (const w of all) {
      if (info.type === 'webp' && w === info.width) continue;
      const pipe = lib(buffer, { failOn: 'none', animated: false }).rotate().resize({ width: w, withoutEnlargement: true });
      const buf = await pipe.webp({ quality: info.type === 'png' ? 85 : 78, effort: 4 }).toBuffer({ resolveWithObject: true });
      if (w === info.width && buf.data.length > buffer.length * 0.92) continue;   // WebP không nhẹ hơn: giữ ảnh gốc
      out.push({ width: buf.info.width, height: buf.info.height, format: 'webp', buffer: buf.data });
    }
    return { variants: out, engine: 'sharp', note: '' };
  }
  if (info.type === 'png' && info.width * info.height <= MAX_PIXELS) {
    try {
      const img = decodePng(buffer); const out = [];
      for (const w of widths) { const r = resizeRgba(img, w, Math.round(w * info.height / info.width) || 1); out.push({ width: r.width, height: r.height, format: 'png', buffer: encodePng(r) }); }
      return { variants: out, engine: 'node', note: 'Máy chủ chưa có thư viện ảnh: đã thu nhỏ PNG bằng Node, chưa có WebP.' };
    } catch (e) { return { variants: [], engine: 'none', note: 'Không thu nhỏ được PNG này (' + e.message + '). Dùng ảnh gốc.' }; }
  }
  return { variants: [], engine: 'none', note: 'Máy chủ chưa có thư viện ảnh (sharp): giữ ảnh gốc, chưa tạo bản WebP / cỡ nhỏ.' };
}

/**
 * Chuẩn hoá ảnh đầu vào cho ảnh bìa: trả { rgba:{width,height,data} } nếu đọc được điểm ảnh, ngược lại null.
 * Có sharp: đọc mọi loại; không có: chỉ PNG.
 */
export async function toRgba(buffer, info, lib, maxSide = 1200) {
  if (lib) {
    const { data, info: i } = await lib(buffer, { failOn: 'none' }).rotate().resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true })
      .ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { width: i.width, height: i.height, data };
  }
  if (info && info.type === 'png') { try { return resizeRgba(decodePng(buffer), maxSide); } catch { return null; } }
  return null;
}
