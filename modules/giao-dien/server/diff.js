// SO SÁNH HAI BẢN CẤU HÌNH – viết lại thành dòng tiếng Việt dễ đọc (như HCK m-versions.js soSanh), nhưng dùng chung
// cho mọi loại cấu hình: gói khác chỉ cần đưa bảng nhãn { 'duong.dan': 'Tên dễ hiểu' }. Logic thuần, không I/O.

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const keyOf = (x) => (isObj(x) ? (x.id ?? x.key ?? x.code ?? null) : null);
const MAX = 500;

/** Giá trị → chữ ngắn để hiện trong bảng so sánh. */
export function showValue(v) {
  if (v === undefined || v === null || v === '') return '—';
  if (v === true) return 'Bật';
  if (v === false) return 'Tắt';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') return v.length > 80 ? v.slice(0, 79) + '…' : v;
  if (Array.isArray(v)) return `${v.length} mục`;
  const s = JSON.stringify(v); return s.length > 80 ? s.slice(0, 79) + '…' : s;
}

/** Bỏ chỉ số mảng để tra nhãn: 'ds[tet].dai' → 'ds.dai' */
const bare = (p) => p.replace(/\[[^\]]*\]/g, '');
function label(labels, path, item) {
  if (labels[path]) return labels[path];
  const b = bare(path);
  const base = labels[b] || b;
  return item ? `${base} – ${item}` : base;
}

/**
 * So sánh a (bản cũ) với b (bản mới).
 * @param {any} a
 * @param {any} b
 * @param {{labels?:Record<string,string>}} [o]
 * @returns {Array<{path:string, muc:string, kieu:'them'|'xoa'|'sua'|'thu-tu', truoc:string, sau:string}>}
 */
export function diffValues(a, b, o = {}) {
  const labels = o.labels || {}; const out = [];
  const push = (path, kieu, truoc, sau, item) => { if (out.length < MAX) out.push({ path, muc: label(labels, path, item), kieu, truoc, sau }); };

  function walk(x, y, path, item) {
    if (JSON.stringify(x) === JSON.stringify(y)) return;
    if (isObj(x) && isObj(y)) {
      const keys = [...new Set([...Object.keys(x), ...Object.keys(y)])];
      for (const k of keys) walk(x[k], y[k], path ? `${path}.${k}` : k, item);
      return;
    }
    if (Array.isArray(x) && Array.isArray(y) && x.concat(y).every((e) => keyOf(e) != null)) {
      const mx = new Map(x.map((e) => [String(keyOf(e)), e])), my = new Map(y.map((e) => [String(keyOf(e)), e]));
      const ten = (e) => String(e.ten || e.name || e.title || keyOf(e));
      for (const [k, e] of my) if (!mx.has(k)) push(`${path}[${k}]`, 'them', '—', ten(e), ten(e));
      for (const [k, e] of mx) if (!my.has(k)) push(`${path}[${k}]`, 'xoa', ten(e), '—', ten(e));
      for (const [k, e] of my) if (mx.has(k)) walk(mx.get(k), e, `${path}[${k}]`, ten(e));
      const ox = x.map((e) => String(keyOf(e))).filter((k) => my.has(k)), oy = y.map((e) => String(keyOf(e))).filter((k) => mx.has(k));
      if (ox.join('|') !== oy.join('|')) push(path, 'thu-tu', 'thứ tự cũ', 'thứ tự mới');
      return;
    }
    const kieu = x === undefined ? 'them' : y === undefined ? 'xoa' : 'sua';
    push(path, kieu, showValue(x), showValue(y), item);
  }
  walk(a, b, '', '');
  return out;
}
