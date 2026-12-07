// ẢNH BÌA SẢN PHẨM – bộ ghép đơn giản (không AI, không thư viện): ảnh sản phẩm ở giữa nền màu thương hiệu + tên sản phẩm.
// HCK ghép sản phẩm đã tách nền vào khung logo 800×800 và KHÔNG ghi giá (giá đổi thì ảnh sai). Polome giữ luật đó:
// ảnh bìa không có giá, không có chữ "rẻ nhất", không có lời hứa công dụng.
// Đầu ra là SVG (chuỗi). Có thư viện ảnh (sharp) thì service đổi SVG sang JPEG 800px + ảnh nhỏ 420px như HCK.
import { esc, colorOk } from './util.js';

/** Tách tên thành tối đa `maxLines` dòng, mỗi dòng ≤ maxChars ký tự (cắt ở chỗ hết từ, thêm … nếu dư). */
export function wrapTitle(text, maxChars = 22, maxLines = 2) {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines = []; let cur = '';
  for (const w of words) {
    const next = cur ? cur + ' ' + w : w;
    if (next.length <= maxChars) { cur = next; continue; }
    if (cur) lines.push(cur);
    cur = w.length > maxChars ? w.slice(0, maxChars - 1) + '…' : w;
    if (lines.length === maxLines) break;
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    const last = lines[maxLines - 1]; lines[maxLines - 1] = (last.length >= maxChars ? last.slice(0, maxChars - 1) : last).replace(/[\s,.;:–-]+$/, '') + '…';
  }
  return lines;
}

/** Độ sáng tương đối (WCAG) của màu #RRGGBB. */
export function luminance(hex) {
  const c = colorOk(hex, '#000000'); const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
export const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/** Màu chữ trên nền: trắng hoặc nâu đậm, chọn bên tương phản cao hơn (≥ 4.5:1 khi có thể). */
export const textColorOn = (bg) => (contrast('#FFFFFF', bg) >= contrast('#2B1A12', bg) ? '#FFFFFF' : '#2B1A12');

/** Làm đậm / nhạt một màu (k < 0 tối hơn, k > 0 sáng hơn). */
export function shade(hex, k) {
  const c = colorOk(hex, '#E8552B');
  const ch = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));
  return '#' + ch.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/**
 * Ghép ảnh bìa vuông.
 * @param {object} o
 * @param {string} o.image   ảnh sản phẩm: data:image/...;base64,... (khuyên dùng – ảnh tự chứa) hoặc đường dẫn
 * @param {number} [o.imageWidth] @param {number} [o.imageHeight] kích thước ảnh sản phẩm (để căn giữa đúng tỉ lệ)
 * @param {string} o.title   tên sản phẩm (không ghi giá)
 * @param {string} [o.color] màu thương hiệu (mặc định #E8552B của Polome)
 * @param {string} [o.shopName] chữ nhỏ góc trên (khi không có brandHeader)
 * @param {{light:string, dark:string, width:number, height:number}} [o.brandHeader] ảnh đầu (logo + tên) dạng data URI, chữ trắng / chữ nâu; vẽ giữa phía trên thay shopName
 * @param {boolean} [o.transparent] ảnh đã tách nền: không vẽ thẻ trắng phía sau, thêm bóng đổ dưới chân
 * @param {number} [o.size=800]
 * @returns {string} SVG
 */
export function composeCoverSvg(o) {
  const S = o.size || 800; const color = colorOk(o.color, '#E8552B'); const ink = textColorOn(color);
  const lines = wrapTitle(o.title, 24, 2);
  const titleH = lines.length ? 64 + lines.length * 52 : 0;
  const pad = Math.round(S * 0.08);
  const box = { x: pad, y: Math.round(S * 0.11), w: S - 2 * pad, h: S - Math.round(S * 0.11) - pad - titleH };
  const iw = o.imageWidth || 1, ih = o.imageHeight || 1;
  const k = Math.min((box.w - 40) / iw, (box.h - 40) / ih);
  const w = Math.round(iw * k), h = Math.round(ih * k);
  const x = Math.round(box.x + (box.w - w) / 2), y = Math.round(box.y + (box.h - h) / 2);
  const font = "'Montserrat', 'Segoe UI', Arial, sans-serif"; const head = "'Montserrat', 'Segoe UI', Arial, sans-serif";
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">`,
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${shade(color, 0.12)}"/><stop offset="1" stop-color="${shade(color, -0.12)}"/></linearGradient>`,
    `<filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="10"/></filter></defs>`,
    `<rect width="${S}" height="${S}" fill="url(#g)"/>`,
    `<circle cx="${S * 0.86}" cy="${S * 0.1}" r="${S * 0.22}" fill="#FFFFFF" fill-opacity=".10"/><circle cx="${S * 0.08}" cy="${S * 0.92}" r="${S * 0.16}" fill="#FFFFFF" fill-opacity=".08"/>`,
  ];
  const bh = o.brandHeader;
  if (bh && bh.light && bh.dark && bh.width && bh.height) {
    const hh = Math.round(S * 0.0575), hw = Math.round(bh.width * hh / bh.height), src = ink === '#FFFFFF' ? bh.light : bh.dark;
    parts.push(`<image x="${Math.round((S - hw) / 2)}" y="${Math.round((box.y - hh) / 2)}" width="${hw}" height="${hh}" href="${esc(src)}" xlink:href="${esc(src)}"/>`);
  } else if (o.shopName) parts.push(`<text x="${pad}" y="${Math.round(S * 0.075)}" font-family="${esc(font)}" font-size="26" font-weight="700" fill="${ink}" fill-opacity=".9">${esc(o.shopName)}</text>`);
  if (o.transparent) parts.push(`<ellipse cx="${x + w / 2}" cy="${y + h - 4}" rx="${Math.min(w * 0.5, S * 0.3)}" ry="16" fill="#000000" fill-opacity=".22" filter="url(#sh)"/>`);
  else parts.push(`<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="28" fill="#FFFFFF"/>`);
  if (o.image) parts.push(`<image x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" href="${esc(o.image)}" xlink:href="${esc(o.image)}"/>`);
  lines.forEach((l, i) => parts.push(`<text x="${S / 2}" y="${S - pad - (lines.length - 1 - i) * 52 - 8}" text-anchor="middle" font-family="${esc(head)}" font-size="44" font-weight="700" fill="${ink}">${esc(l)}</text>`));
  parts.push('</svg>');
  return parts.join('\n');
}
