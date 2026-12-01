// ĐỌC / GHI ẢNH PNG BẰNG NODE THUẦN (chỉ dùng node:zlib) – đường lùi khi máy chủ không có thư viện ảnh (sharp).
// Đủ cho: thu nhỏ ảnh PNG thành các cỡ, xoá nền trắng, tạo ảnh mẫu cho bản thử.
// KHÔNG đọc được JPEG / WebP (giải mã JPEG cần cả một thư viện): ảnh JPEG khi không có sharp thì giữ nguyên bản gốc.
import { inflateSync, deflateSync } from 'node:zlib';

const SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CRC_TABLE = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
function crc32(buf) { let c = -1; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }

/** Giới hạn để không làm nặng máy chủ: ảnh lớn hơn thì không xử lý bằng Node thuần. */
export const MAX_PIXELS = 12e6;

/**
 * Giải mã PNG 8-bit (xám, RGB, bảng màu, xám+alpha, RGBA), không xen kẽ (interlace).
 * @returns {{width:number, height:number, data:Buffer}} data = RGBA 8-bit
 * @throws nếu PNG không hỗ trợ / hỏng / quá lớn
 */
export function decodePng(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || !buf.subarray(0, 8).equals(SIG)) throw new Error('Không phải ảnh PNG');
  let pos = 8; let width = 0, height = 0, depth = 0, ctype = 0, interlace = 0; let palette = null, trns = null; const idat = [];
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos); const type = buf.toString('latin1', pos + 4, pos + 8); const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') { width = data.readUInt32BE(0); height = data.readUInt32BE(4); depth = data[8]; ctype = data[9]; interlace = data[12]; }
    else if (type === 'PLTE') palette = data;
    else if (type === 'tRNS') trns = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  if (!width || !height) throw new Error('PNG hỏng');
  if (width * height > MAX_PIXELS) throw new Error('Ảnh quá lớn để xử lý không cần thư viện');
  if (depth !== 8 || interlace) throw new Error('PNG loại này chưa hỗ trợ (chỉ 8-bit, không xen kẽ)');
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ctype]; if (!ch) throw new Error('PNG loại màu không hỗ trợ');
  const raw = inflateSync(Buffer.concat(idat), { maxOutputLength: (width * ch + 1) * height + 16 });
  const stride = width * ch; const px = Buffer.alloc(stride * height); let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)]; const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)); const out = px.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? out[x - ch] : 0, b = prev[x], c = x >= ch ? prev[x - ch] : 0; let v = line[x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[x] = v & 255;
    }
    prev = out;
  }
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0, j = 0; i < width * height; i++, j += 4) {
    if (ctype === 6) { px.copy(rgba, j, i * 4, i * 4 + 4); continue; }
    if (ctype === 2) { rgba[j] = px[i * 3]; rgba[j + 1] = px[i * 3 + 1]; rgba[j + 2] = px[i * 3 + 2]; rgba[j + 3] = 255; continue; }
    if (ctype === 0) { rgba[j] = rgba[j + 1] = rgba[j + 2] = px[i]; rgba[j + 3] = 255; continue; }
    if (ctype === 4) { rgba[j] = rgba[j + 1] = rgba[j + 2] = px[i * 2]; rgba[j + 3] = px[i * 2 + 1]; continue; }
    const k = px[i]; if (!palette || k * 3 + 2 >= palette.length) throw new Error('PNG bảng màu hỏng');   // ctype 3
    rgba[j] = palette[k * 3]; rgba[j + 1] = palette[k * 3 + 1]; rgba[j + 2] = palette[k * 3 + 2]; rgba[j + 3] = trns && k < trns.length ? trns[k] : 255;
  }
  return { width, height, data: rgba };
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** Mã hoá RGBA 8-bit thành PNG (bộ lọc "Sub" mỗi dòng: nén tốt hơn với ảnh chụp). */
export function encodePng({ width, height, data }) {
  const stride = width * 4; const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const o = y * (stride + 1); raw[o] = 1; const row = data.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) raw[o + 1 + x] = (row[x] - (x >= 4 ? row[x - 4] : 0)) & 255;
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([SIG, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}

/** Thu nhỏ ảnh RGBA theo kiểu "lấy trung bình vùng" (box filter) – nét, không răng cưa. Không phóng to. */
export function resizeRgba(img, maxW, maxH = maxW) {
  const k = Math.min(1, maxW / img.width, maxH / img.height);
  const W = Math.max(1, Math.round(img.width * k)), H = Math.max(1, Math.round(img.height * k));
  if (W === img.width && H === img.height) return { width: W, height: H, data: Buffer.from(img.data) };
  const out = Buffer.alloc(W * H * 4); const sx = img.width / W, sy = img.height / H;
  for (let y = 0; y < H; y++) {
    const y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < W; x++) {
      const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
        const i = (yy * img.width + xx) * 4; const al = img.data[i + 3];
        r += img.data[i] * al; g += img.data[i + 1] * al; b += img.data[i + 2] * al; a += al; n++;
      }
      const o = (y * W + x) * 4;
      if (a) { out[o] = Math.round(r / a); out[o + 1] = Math.round(g / a); out[o + 2] = Math.round(b / a); }
      out[o + 3] = Math.round(a / n);
    }
  }
  return { width: W, height: H, data: out };
}

/**
 * Xoá nền trắng nối với mép ảnh → trong suốt (ảnh sản phẩm chụp trên nền trắng). Chép cách làm của HCK `xoaNenTrang`:
 * loang từ 4 mép, điểm có R, G, B đều > nguong thì xoá. Vùng trắng bên trong sản phẩm (không chạm mép) được giữ.
 * @returns số điểm ảnh đã xoá
 */
export function whiteToAlpha(img, nguong = 236) {
  const { width: W, height: H, data } = img; const seen = new Uint8Array(W * H); const q = []; let n = 0;
  const trang = (i) => data[i * 4] > nguong && data[i * 4 + 1] > nguong && data[i * 4 + 2] > nguong;
  for (let x = 0; x < W; x++) q.push(x, (H - 1) * W + x);
  for (let y = 0; y < H; y++) q.push(y * W, y * W + W - 1);
  while (q.length) {
    const i = q.pop(); if (seen[i] || !trang(i)) continue; seen[i] = 1; data[i * 4 + 3] = 0; n++;
    const x = i % W, y = (i / W) | 0;
    if (x > 0) q.push(i - 1); if (x < W - 1) q.push(i + 1); if (y > 0) q.push(i - W); if (y < H - 1) q.push(i + W);
  }
  return n;
}

/** Tạo ảnh RGBA một màu (dùng cho ảnh mẫu của bản thử và kiểm thử). */
export function solid(width, height, [r, g, b, a = 255]) {
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < data.length; i += 4) { data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a; }
  return { width, height, data };
}
/** Vẽ hình chữ nhật / elip đặc lên ảnh RGBA (ảnh mẫu). */
export function fillShape(img, { x, y, w, h, color: [r, g, b], ellipse = false }) {
  for (let yy = Math.max(0, y); yy < Math.min(img.height, y + h); yy++) for (let xx = Math.max(0, x); xx < Math.min(img.width, x + w); xx++) {
    if (ellipse) { const dx = (xx - x - w / 2) / (w / 2), dy = (yy - y - h / 2) / (h / 2); if (dx * dx + dy * dy > 1) continue; }
    const i = (yy * img.width + xx) * 4; img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  return img;
}
