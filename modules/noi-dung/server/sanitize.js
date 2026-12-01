// LỌC HTML THEO DANH SÁCH CHO PHÉP (allow-list) – tự viết, không thư viện.
// Dùng cho nội dung bài Cẩm nang / trang do quản trị soạn, TRƯỚC KHI LƯU và trước khi hiện cho khách.
//
// Nguyên tắc an toàn: không cố "sửa" HTML đầu vào. Đọc từng thẻ, chỉ giữ thẻ + thuộc tính trong danh sách,
// rồi VIẾT LẠI từ đầu: mọi chữ và mọi giá trị thuộc tính đều được escape. Vì đầu ra luôn đúng cú pháp và chỉ
// có thẻ cho phép, trình duyệt không thể đọc ra thẻ <script> hay thuộc tính on*=… dù đầu vào có lắt léo thế nào.

const ALLOWED = {
  p: [], br: [], hr: [], h2: ['id'], h3: ['id'], h4: ['id'],
  strong: [], b: [], em: [], i: [], u: [], s: [], sub: [], sup: [], small: [], mark: [], code: [], pre: [],
  blockquote: [], ul: [], ol: ['start'], li: [],
  a: ['href', 'title', 'target'],
  img: ['src', 'alt', 'width', 'height', 'title'],
  figure: [], figcaption: [],
  table: [], thead: [], tbody: [], tr: [], th: ['colspan', 'rowspan', 'scope'], td: ['colspan', 'rowspan'],
  span: [],
};
const VOID = new Set(['br', 'hr', 'img']);
// Thẻ bị bỏ CẢ NỘI DUNG bên trong (mã chạy, nhúng, biểu mẫu nguy hiểm, nội dung không hiển thị).
const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'noscript', 'noembed', 'noframes',
  'template', 'svg', 'math', 'textarea', 'select', 'option', 'title', 'head', 'xmp', 'plaintext', 'listing', 'canvas', 'audio', 'video', 'picture', 'source', 'base', 'meta', 'link']);
// Thẻ "văn bản thô": trình duyệt không đọc thẻ bên trong, nên phải nhảy tới thẻ đóng của chính nó.
const RAW_TEXT = new Set(['script', 'style', 'iframe', 'noscript', 'noembed', 'noframes', 'textarea', 'title', 'xmp', 'plaintext', 'template']);
const VOID_DROP = new Set(['embed', 'source', 'base', 'meta', 'link', 'frame']);   // bỏ, không có thẻ đóng
const MAX_DEPTH = 40;

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’',
  ldquo: '“', rdquo: '”', copy: '©', reg: '®', trade: '™', middot: '·', bull: '•', deg: '°', times: '×', laquo: '«', raquo: '»', tab: '\t', newline: '\n', colon: ':' };

/** Giải mã thực thể HTML (&amp; &#106; &#x6A; – có hoặc không có dấu ;) như trình duyệt. */
export function decodeEntities(s) {
  return String(s).replace(/&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]{1,31});?/g, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (!Number.isFinite(n) || n <= 0 || n > 0x10FFFF || (n >= 0xD800 && n <= 0xDFFF)) return '�';
      return String.fromCodePoint(n);
    }
    const v = NAMED[e.toLowerCase()];
    return v === undefined ? m : v;
  });
}

const escText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Kiểm tra URL (đã giải mã thực thể). Trả URL an toàn hoặc '' nếu bị chặn.
 * Cho phép: http(s), mailto, tel (chỉ ở link), đường dẫn tương đối ('/x', 'x/y', '#a', '?q').
 * Chặn: javascript:, vbscript:, data:, file:, '//host' (link trỏ ra ngoài không có giao thức) và mọi giao thức khác.
 */
export function safeUrl(raw, kind = 'href') {
  const u = String(raw ?? '').replace(/[\u0000-\u0020\u007F-\u009F\u200B-\u200D\u2028\u2029\uFEFF]+/g, '');
  if (!u || u.length > 2000) return '';
  if (/^[/\\]{2}/.test(u) || u.includes('\\')) return '';
  const colon = u.indexOf(':');
  const firstSep = u.search(/[/?#]/);
  if (colon === -1 || (firstSep !== -1 && firstSep < colon)) return u;   // tương đối: không có giao thức
  const scheme = u.slice(0, colon).toLowerCase();
  if (scheme === 'http' || scheme === 'https') return /^https?:\/\/[^/?#\s]/i.test(u) ? u : '';
  if (kind === 'href' && (scheme === 'mailto' || scheme === 'tel')) return u;
  return '';
}

/** Đọc thuộc tính trong phần thân của thẻ (sau tên thẻ). Trả [{name, value}] – value đã giải mã thực thể. */
function parseAttrs(src) {
  const out = []; let i = 0; const n = src.length;
  while (i < n) {
    while (i < n && /[\s/]/.test(src[i])) i++;
    if (i >= n) break;
    let name = '';
    while (i < n && !/[\s/>=]/.test(src[i])) name += src[i++];
    if (!name) { i++; continue; }
    while (i < n && /\s/.test(src[i])) i++;
    let value = '';
    if (src[i] === '=') {
      i++; while (i < n && /\s/.test(src[i])) i++;
      const q = src[i];
      if (q === '"' || q === "'") { const end = src.indexOf(q, i + 1); value = end === -1 ? src.slice(i + 1) : src.slice(i + 1, end); i = end === -1 ? n : end + 1; }
      else { while (i < n && !/[\s>]/.test(src[i])) value += src[i++]; }
    }
    out.push({ name: name.toLowerCase(), value: decodeEntities(value) });
  }
  return out;
}

/** Tìm dấu '>' kết thúc thẻ, bỏ qua '>' nằm trong giá trị có ngoặc kép / đơn. -1 nếu không có. */
function findTagEnd(html, from) {
  let q = null; let prev = '';   // prev = ký tự khác khoảng trắng ngay trước
  for (let i = from; i < html.length; i++) {
    const c = html[i];
    if (q) { if (c === q) { q = null; prev = c; } continue; }
    if ((c === '"' || c === "'") && prev === '=') { q = c; continue; }   // ngoặc chỉ mở giá trị khi đứng sau '='
    if (c === '>') return i;
    if (!/\s/.test(c)) prev = c;
  }
  return -1;
}

function cleanAttrs(tag, attrs, opt, report) {
  const allow = ALLOWED[tag]; const kept = {};
  for (const { name, value } of attrs) {
    if (!allow.includes(name)) { if (/^on/i.test(name) || name === 'style' || name === 'srcdoc' || name === 'formaction') report.push(`bỏ thuộc tính ${name} của <${tag}>`); continue; }
    if (name in kept) continue;
    let v = value;
    if (name === 'href' || name === 'src') {
      v = safeUrl(v, name === 'src' ? 'src' : 'href');
      if (!v) { report.push(`bỏ link không an toàn ở <${tag}>`); continue; }
    } else if (name === 'width' || name === 'height' || name === 'colspan' || name === 'rowspan' || name === 'start') {
      const num = parseInt(v, 10); if (!(num > 0 && num <= 5000)) continue; v = String(num);
    } else if (name === 'target') { if (v !== '_blank') continue; }
    else if (name === 'scope') { if (!['row', 'col'].includes(v)) continue; }
    else if (name === 'id') { v = v.toLowerCase(); if (!/^[a-z][a-z0-9-]{0,60}$/.test(v)) continue; }
    else v = v.replace(/[\u0000-\u001F]/g, ' ').slice(0, 300);
    kept[name] = v;
  }
  if (tag === 'a') {
    if (!kept.href) return null;   // <a> không có link hợp lệ → bỏ thẻ, giữ chữ
    const external = /^https?:/i.test(kept.href) && !(opt.siteHost && hostOf(kept.href) === opt.siteHost);
    const blank = kept.target === '_blank' || external;
    const a = { href: kept.href };   // thứ tự cố định → lọc lại lần 2 cho cùng kết quả
    if (kept.title) a.title = kept.title;
    if (blank) { a.rel = external ? 'noopener noreferrer nofollow' : 'noopener noreferrer'; a.target = '_blank'; }
    return a;
  }
  if (tag === 'img') {
    if (!kept.src) return null;
    if (!('alt' in kept)) { kept.alt = ''; report.push('ảnh thiếu mô tả (alt)'); }
    else if (!kept.alt.trim()) report.push('ảnh thiếu mô tả (alt)');
    kept.loading = 'lazy'; kept.decoding = 'async';
  }
  return kept;
}
const hostOf = (u) => { try { return new URL(u).host.toLowerCase(); } catch { return ''; } };

/**
 * Lọc HTML. Trả { html, warnings } – warnings: các thứ đã bị bỏ / cần sửa (hiện cho quản trị xem).
 * @param {string} input
 * @param {{maxLength?:number, siteHost?:string}} [opt] siteHost: tên miền của shop (link nội bộ tuyệt đối không bị gắn nofollow)
 */
export function sanitizeHtml(input, opt = {}) {
  const maxLength = opt.maxLength || 300000;
  let html = String(input ?? '');
  const warnings = [];
  if (html.length > maxLength) { html = html.slice(0, maxLength); warnings.push(`nội dung quá dài, đã cắt còn ${maxLength} ký tự`); }
  html = html.replace(/\u0000/g, '�');
  const out = []; const stack = []; let i = 0;

  const closeTo = (tag) => {   // đóng các thẻ đang mở tới (và gồm) `tag`
    const k = stack.lastIndexOf(tag); if (k === -1) return;
    while (stack.length > k) out.push(`</${stack.pop()}>`);
  };

  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt === -1) { out.push(escText(decodeEntities(html.slice(i)))); break; }
    if (lt > i) out.push(escText(decodeEntities(html.slice(i, lt))));
    const next = html[lt + 1] || '';

    if (html.startsWith('<!--', lt)) {   // chú thích: bỏ
      const end = html.indexOf('-->', lt + 4); i = end === -1 ? html.length : end + 3;
      if (html.startsWith('<!-->', lt) || html.startsWith('<!--->', lt)) i = lt + (html.startsWith('<!-->', lt) ? 5 : 6);
      continue;
    }
    if (next === '!' || next === '?') { const end = html.indexOf('>', lt); i = end === -1 ? html.length : end + 1; continue; }   // <!DOCTYPE>, <?xml?>, <![CDATA[ : bỏ

    const isEnd = next === '/';
    const nameStart = isEnd ? lt + 2 : lt + 1;
    const m = /^[a-zA-Z][a-zA-Z0-9:-]*/.exec(html.slice(nameStart, nameStart + 40));
    if (!m) {
      if (isEnd) { const end = html.indexOf('>', lt); i = end === -1 ? html.length : end + 1; continue; }   // '</ ...>' lạ: bỏ
      out.push('&lt;'); i = lt + 1; continue;   // '<' đứng một mình: là chữ
    }
    const tag = m[0].toLowerCase();
    const end = findTagEnd(html, nameStart + m[0].length);
    if (end === -1) { out.push(escText(decodeEntities(html.slice(lt)))); break; }   // thẻ không đóng '>': coi phần còn lại là chữ
    const body = html.slice(nameStart + m[0].length, end);
    i = end + 1;

    if (isEnd) {
      if (ALLOWED[tag] && !VOID.has(tag)) closeTo(tag);
      continue;
    }
    if (DROP_WITH_CONTENT.has(tag)) {
      warnings.push(`bỏ thẻ <${tag}>`);
      if (!VOID_DROP.has(tag) && (RAW_TEXT.has(tag) || !body.trim().endsWith('/'))) {
        const close = new RegExp(`</${tag}[\\s/>]`, 'i'); const rest = html.slice(i); const k = rest.search(close);
        if (k === -1) { if (RAW_TEXT.has(tag) || tag === 'svg' || tag === 'math') i = html.length; }
        else { const e2 = html.indexOf('>', i + k); i = e2 === -1 ? html.length : e2 + 1; }
      }
      continue;
    }
    if (!ALLOWED[tag]) { if (!['div', 'section', 'article', 'font', 'center', 'main', 'header', 'footer', 'aside', 'nav'].includes(tag)) warnings.push(`bỏ thẻ <${tag}>`); continue; }   // thẻ lạ: bỏ thẻ, giữ chữ bên trong
    const attrs = cleanAttrs(tag, parseAttrs(body), opt, warnings);
    if (!attrs) continue;
    if (!VOID.has(tag) && stack.length >= MAX_DEPTH) continue;
    if (tag === 'a' && stack.includes('a')) closeTo('a');   // không lồng link trong link
    if ((tag === 'p' || tag === 'li') && stack[stack.length - 1] === tag) closeTo(tag);
    const attrText = Object.entries(attrs).map(([k, v]) => ` ${k}="${escAttr(v)}"`).join('');
    out.push(`<${tag}${attrText}>`);
    if (!VOID.has(tag)) stack.push(tag);
  }
  while (stack.length) out.push(`</${stack.pop()}>`);
  return { html: out.join(''), warnings: [...new Set(warnings)] };
}

/** Danh sách thẻ / thuộc tính cho phép (để tài liệu và test dùng chung). */
export const ALLOWED_TAGS = Object.freeze(Object.fromEntries(Object.entries(ALLOWED).map(([k, v]) => [k, [...v, ...(k === 'a' ? ['rel'] : []), ...(k === 'img' ? ['loading', 'decoding'] : [])]])));

/**
 * Chuyển nội dung kiểu HCK (mỗi dòng một đoạn) sang HTML, rồi lọc:
 *   "## Tiêu đề" → <h2>, "### " → <h3>, "- mục" → <ul><li>, "![chú thích](ảnh)" → <figure>, "[[sp:mã]]" giữ nguyên (thẻ sản phẩm).
 * Dùng khi chép bài cũ từ HCK sang (`body` là mảng dòng).
 */
export function linesToHtml(lines, opt) {
  const arr = Array.isArray(lines) ? lines : String(lines ?? '').split('\n');
  const out = []; let inList = false;
  for (const raw of arr) {
    const d = String(raw).trim(); if (!d) continue;
    const li = /^[-•]\s+(.*)$/.exec(d);
    if (li) { if (!inList) { out.push('<ul>'); inList = true; } out.push(`<li>${li[1]}</li>`); continue; }
    if (inList) { out.push('</ul>'); inList = false; }
    let m;
    if ((m = /^###\s+(.*)$/.exec(d))) out.push(`<h3>${m[1]}</h3>`);
    else if ((m = /^##\s+(.*)$/.exec(d))) out.push(`<h2>${m[1]}</h2>`);
    else if ((m = /^!\[(.*?)\]\((.+?)\)$/.exec(d))) out.push(`<figure><img src="${escAttr(m[2])}" alt="${escAttr(m[1])}">${m[1] ? `<figcaption>${escText(m[1])}</figcaption>` : ''}</figure>`);
    else out.push(`<p>${d}</p>`);
  }
  if (inList) out.push('</ul>');
  return sanitizeHtml(out.join('\n'), opt);
}
