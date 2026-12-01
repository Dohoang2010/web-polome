// LỌC SẢN PHẨM THEO ĐỘ TUỔI, NHU CẦU, THƯƠNG HIỆU – hàm thuần, không I/O.
// Luật như HCK (collections.html › filtered): trong cùng một nhóm là "hoặc", giữa các nhóm là "và".
// URL dạng ?age=1-3y&age=3-6y&need=canxi&brand=lotte (nhận cả ?age=1-3y,3-6y). Giá trị lạ bị bỏ (chặn lỗi/XSS từ URL).
import { AGES, NEEDS, BRANDS, AGE_KEYS, NEED_KEYS, BRAND_KEYS, ageLabel, needLabel, brandLabel, ageRange } from './taxonomy.js';

export const FILTER_KEYS = ['age', 'need', 'brand'];
const VALID = { age: AGE_KEYS, need: NEED_KEYS, brand: BRAND_KEYS };

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Đọc bộ lọc từ query (object kiểu Express req.query hoặc URLSearchParams).
 * @returns {{age:string[], need:string[], brand:string[]}}
 */
export function parseFilterQuery(query = {}) {
  const get = (k) => {
    if (typeof query.getAll === 'function') return query.getAll(k);
    const v = query[k]; return v == null ? [] : Array.isArray(v) ? v : [v];
  };
  const out = {};
  for (const k of FILTER_KEYS) {
    out[k] = [...new Set(get(k).flatMap((v) => String(v).split(',')).map((v) => v.trim()).filter((v) => VALID[k].includes(v)))];
  }
  return out;
}

/**
 * Gắn nhãn lọc vào sản phẩm của Polome.
 * @param {Array<{id?:number|string, slug:string}>} products từ hooks.listProducts()
 * @param {Map<string, {doTuoi:string[], nhuCau:string[], thuongHieu:string, gram:number|null}>} metaBySlug
 * @returns sản phẩm + { ages, needs, brand, grams } (không có nhãn → mảng rỗng, brand '')
 */
export function enrichProducts(products, metaBySlug) {
  return (products || []).map((p) => {
    const m = metaBySlug.get(p.slug) || {};
    return { ...p, ages: m.doTuoi || [], needs: m.nhuCau || [], brand: m.thuongHieu || '', grams: m.gram ?? null };
  });
}

/** Sản phẩm có khớp bộ lọc không (đã enrichProducts). */
export function matches(p, s) {
  if (s.age.length && !s.age.some((a) => p.ages.includes(a))) return false;
  if (s.need.length && !s.need.some((n) => p.needs.includes(n))) return false;
  if (s.brand.length && !s.brand.includes(p.brand)) return false;
  return true;
}
export const filterProducts = (list, s) => (list || []).filter((p) => matches(p, s));

/** Đếm số sản phẩm cho từng lựa chọn (trên danh sách gốc của trang, như HCK renderFilters). */
export function facetCounts(list) {
  const c = { age: {}, need: {}, brand: {} };
  for (const p of list || []) {
    p.ages.forEach((a) => { c.age[a] = (c.age[a] || 0) + 1; });
    p.needs.forEach((n) => { c.need[n] = (c.need[n] || 0) + 1; });
    if (p.brand) c.brand[p.brand] = (c.brand[p.brand] || 0) + 1;
  }
  return c;
}

/** Tiêu đề trang theo bộ lọc (như HCK titleText). Trả '' nếu không có bộ lọc đơn. */
export function filterTitle(s) {
  const n = s.age.length + s.need.length + s.brand.length;
  if (n !== 1) return '';
  if (s.need.length) return needLabel(s.need[0]);
  if (s.brand.length) return 'Thương hiệu ' + brandLabel(s.brand[0]);
  return 'Sản phẩm cho bé ' + ageLabel(s.age[0]);
}

/** Có đang lọc bé dưới 1 tuổi không (hiện lời nhắc hỏi tư vấn, như HCK). */
export const isBabyAge = (s) => s.age.length === 1 && ['0-6m', '6-12m'].includes(s.age[0]);

// ---------------------------------------------------------------- tạo URL
/**
 * URL mới khi bật/tắt một lựa chọn: giữ các tham số khác của Polome (q, min, max, sale, sort), bỏ page.
 * @param {string} path vd '/san-pham' hoặc '/danh-muc/sua'
 * @param {object|URLSearchParams} query query hiện tại
 */
export function toggleUrl(path, query, key, value) {
  const u = toParams(query); u.delete('page');
  const cur = parseFilterQuery(u)[key] || [];
  u.delete(key);
  const next = value == null ? [] : cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value];
  next.forEach((v) => u.append(key, v));
  const qs = u.toString();
  return path + (qs ? '?' + qs : '');
}
/** URL bỏ hết lọc tuổi/nhu cầu/thương hiệu (giữ tham số khác). */
export function clearUrl(path, query) {
  const u = toParams(query); u.delete('page'); FILTER_KEYS.forEach((k) => u.delete(k));
  const qs = u.toString(); return path + (qs ? '?' + qs : '');
}
function toParams(query) {
  if (query instanceof URLSearchParams) return new URLSearchParams(query);
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(query || {})) (Array.isArray(v) ? v : [v]).forEach((x) => x != null && u.append(k, String(x)));
  return u;
}

// ---------------------------------------------------------------- HTML (máy chủ chèn vào trang, không cần JS)
/**
 * 3 nhóm lọc để chèn vào <aside class="filters"> của trang /san-pham và /danh-muc/<slug>.
 * Mỗi lựa chọn là một link (giống nhóm "Khoảng giá" Polome đang có), bấm lần nữa để bỏ chọn.
 * Lựa chọn 0 sản phẩm bị ẩn; thương hiệu chỉ hiện hãng có hàng trong trang.
 */
export function renderFilterGroups({ path, query, state, counts }) {
  const item = (k, key, label, n) => {
    const on = state[k].includes(key);
    return `<a href="${esc(toggleUrl(path, query, k, key))}" class="lc-opt${on ? ' on' : ''}" rel="nofollow" aria-current="${on ? 'true' : 'false'}"><span class="lc-box" aria-hidden="true"></span>${label} <small>(${n})</small></a>`;
  };
  const group = (k, title, opts) => {
    const shown = opts.filter((o) => (counts[k][o.key] || 0) > 0 || state[k].includes(o.key));
    if (!shown.length) return '';
    const clear = state[k].length ? ` <a class="lc-clear" href="${esc(toggleUrl(path, query, k, null))}" rel="nofollow">Bỏ chọn</a>` : '';
    return `<div class="lc-group" data-lc="${k}"><h3>${title}${clear}</h3>${shown.map((o) => item(k, o.key, o.html, counts[k][o.key] || 0)).join('')}</div>`;
  };
  return '<div class="lc-groups">'
    + group('age', 'Độ tuổi của bé', AGES.map((a) => ({ key: a.key, html: `<span class="lc-emo" aria-hidden="true">${a.emoji}</span>${esc(a.label)}` })))
    + group('need', 'Nhu cầu', NEEDS.map((n) => ({ key: n.key, html: esc(n.label) })))
    + group('brand', 'Thương hiệu', BRANDS.map((b) => ({ key: b.key, html: esc(b.label) })))
    + '</div>';
}

/** Hàng chip "đang lọc" kèm nút bỏ từng cái và "Xoá lọc" (như HCK renderActive). '' khi không lọc gì. */
export function renderActiveChips({ path, query, state }) {
  const chips = [];
  state.age.forEach((k) => chips.push(['age', k, ageLabel(k)]));
  state.need.forEach((k) => chips.push(['need', k, needLabel(k)]));
  state.brand.forEach((k) => chips.push(['brand', k, brandLabel(k)]));
  if (!chips.length) return '';
  return `<div class="lc-chips" aria-label="Bộ lọc đang chọn">${chips.map(([k, v, l]) => `<a class="lc-chip" href="${esc(toggleUrl(path, query, k, v))}" rel="nofollow" aria-label="Bỏ lọc ${esc(l)}">${esc(l)} <span aria-hidden="true">×</span></a>`).join('')}<a class="lc-chip lc-chip--clear" href="${esc(clearUrl(path, query))}" rel="nofollow">Xoá lọc</a></div>`;
}

/**
 * Lời nhắc khi lọc bé dưới 1 tuổi (như HCK). contact: { hotline, zalo } – trống thì không hiện nút.
 * Kèm câu bắt buộc về sữa mẹ (đúng nguyên văn như HCK in ở trang sữa) vì nhóm tuổi này có sữa công thức.
 */
export function renderBabyCallout(state, contact = {}) {
  if (!isBabyAge(state)) return '';
  const tel = String(contact.hotline || '').replace(/[^\d+]/g, '');
  const btns = (tel ? `<a class="btn btn-sm" href="tel:${esc(tel)}">Gọi ${esc(contact.hotline)}</a>` : '')
    + (/^https:\/\//.test(contact.zalo || '') ? ` <a class="btn btn-sm lc-btn-ghost" href="${esc(contact.zalo)}" target="_blank" rel="noopener">Nhắn Zalo</a>` : '');
  return `<div class="lc-callout" role="note"><div><b>Bé dưới 1 tuổi: mẹ nên hỏi ý kiến bác sĩ hoặc chuyên gia dinh dưỡng trước khi dùng thực phẩm bổ sung.</b>`
    + `<p>Ở tuổi này sữa mẹ/sữa công thức là chính; thường chỉ cần vitamin D3 và một số sản phẩm ghi rõ "từ 6 tháng". Shop tư vấn miễn phí.</p>`
    + `<p class="lc-legal">Sữa mẹ là thức ăn tốt nhất cho sức khỏe và sự phát triển toàn diện của trẻ nhỏ.</p></div>${btns ? `<div class="lc-callout__act">${btns}</div>` : ''}</div>`;
}

/** Nhãn tuổi nhỏ trên thẻ sản phẩm, vd "🧸 1–6 tuổi" (như HCK rd-agechip). '' nếu sản phẩm không có độ tuổi. */
export function renderAgeChip(p) {
  const r = ageRange(p.ages); if (!r) return '';
  const first = AGES.find((a) => p.ages.includes(a.key));
  return `<span class="lc-agechip">${first ? first.emoji + ' ' : ''}${esc(r)}</span>`;
}

/**
 * Khối "Chọn sản phẩm theo tuổi bé" cho trang chủ (như HCK "Hành trình lớn lên": trạm Mẹ bầu rồi 6 chặng tuổi).
 * Chặng chỉ có 1 sản phẩm → link thẳng tới sản phẩm đó; 0 sản phẩm → hiện "Sắp có", không bấm được.
 * @param {object} o
 * @param {Array} o.products sản phẩm đã enrichProducts (đang bán)
 * @param {string} [o.listPath] '/san-pham'
 * @param {{href:string, count:number}|null} [o.mom] trạm "Mẹ bầu & mẹ bỉm" (vd { href:'/danh-muc/cho-me', count }), null = ẩn
 */
export function renderAgeChooser({ products, listPath = '/san-pham', mom = null, title = 'Chọn sản phẩm theo tuổi bé', sub = 'Bé nhà mình đang ở chặng nào? Chạm vào chặng để xem món hợp tuổi bé.' }) {
  const stop = (href, inner, cls = '', bg = '') => {
    const st = bg ? ` style="--lc-age-bg:${esc(bg)}"` : '';
    return href ? `<a class="lc-age${cls}" href="${esc(href)}"${st}>${inner}</a>` : `<span class="lc-age lc-age--off${cls}" aria-disabled="true"${st}>${inner}</span>`;
  };
  const cards = [];
  if (mom) cards.push(stop(mom.href, `<span class="lc-age__ico" aria-hidden="true">🤰</span><b>Mẹ bầu &amp; mẹ bỉm</b><small>${mom.count} sản phẩm cho mẹ</small>`, ' lc-age--mom'));
  for (const a of AGES) {
    const list = (products || []).filter((p) => p.ages.includes(a.key));
    const href = list.length === 1 ? `/san-pham/${encodeURIComponent(list[0].slug)}` : list.length ? `${listPath}?age=${a.key}` : '';
    const sub2 = list.length === 1 ? esc(list[0].short || list[0].name) : list.length ? `${list.length} sản phẩm` : 'Sắp có';
    cards.push(stop(href, `<span class="lc-age__ico" aria-hidden="true">${a.emoji}</span><b>${esc(a.label)}</b><span class="lc-age__desc">${esc(a.desc)}</span><small>${sub2}</small>`, '', a.color));
  }
  return `<section class="wrap block lc-ages-sec" aria-labelledby="lcAgesH"><div class="block-hd"><h2 id="lcAgesH">${esc(title)}</h2></div><p class="muted lc-ages-sub">${esc(sub)}</p><div class="lc-ages">${cards.join('')}</div></section>`;
}
