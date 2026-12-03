// LUẬT GỢI Ý – hàm thuần, không I/O.
// Chuyển từ Hương Chất Kids product.html (bản 20/10/2026):
//   Mua kèm:  PRODUCTS.filter(x => x.id !== p.id && !x.isCombo && x.ages.some(a => p.ages.includes(a)) && x.cat !== p.cat)
//             .sort((a, c) => c.sold - a.sold).slice(0, 2)
//   Tương tự: PRODUCTS.filter(x => x.id !== p.id && (x.cat === p.cat || x.needs.some(n => p.needs.includes(n))))
//             .sort((a, c) => c.sold - a.sold).slice(0, 5)
// Polome thêm: bỏ hàng ẩn / hết hàng, bộ do shop đặt, combo thật của gói 09, ghim sản phẩm tương tự, số thẻ chỉnh được.
import { pid, uniq } from './util.js';

const INFANT = ['0-6m', '6-12m'];

/** Giá bán của sản phẩm (phân loại v nếu có). */
export function priceOf(p, v = 0) {
  const vs = Array.isArray(p && p.variants) ? p.variants : [];
  if (vs.length) { const x = vs[v] || vs[0]; return Number(x.price) || 0; }
  return Number(p && p.price) || 0;
}
/** Giá gạch thật (compareAt từ Polome) – chỉ khi lớn hơn giá bán. */
export function compareAtOf(p, v = 0) {
  const vs = Array.isArray(p && p.variants) ? p.variants : [];
  const c = Number(vs.length ? (vs[v] || vs[0]).compareAt : p && p.compareAt) || 0;
  return c > priceOf(p, v) ? c : 0;
}
/** Phân loại đầu tiên còn hàng (HCK: bỏ phân loại oos). -1 = hết sạch. */
export function firstVariant(p) {
  const vs = Array.isArray(p && p.variants) ? p.variants : [];
  if (!vs.length) return 0;
  return vs.findIndex((x) => !x.oos);
}
/** Còn bán được: không ẩn, còn tồn, còn ít nhất 1 phân loại. */
export function isAvailable(p) {
  if (!p || p.hidden) return false;
  if (p.stock != null && p.stock !== '' && Number(p.stock) <= 0) return false;
  return firstVariant(p) >= 0;
}
/** Sản phẩm là combo (HCK: isCombo). Polome chưa có cờ này → nhận ra qua đường dẫn "combo-…". */
export const isComboProduct = (p) => !!p && (p.isCombo === true || (p.isCombo == null && /^combo-/.test(String(p.slug || ''))));

/**
 * Gắn nhãn độ tuổi / nhu cầu (dữ liệu gói 04: data/san-pham-meta.json) vào sản phẩm của Polome.
 * @param {Array} products từ hooks.listProducts()
 * @param {Array|Map} meta [{slug, danhMuc, doTuoi, nhuCau}] hoặc Map slug → bản ghi đó
 * @param {{hideInfantFormula?:boolean}} [opt] như gói 04: sữa công thức không gắn chặng 0–12 tháng
 */
export function enrichProducts(products, meta, opt = {}) {
  const m = meta instanceof Map ? meta : new Map((meta || []).map((x) => [x.slug, x]));
  const hideInfant = opt.hideInfantFormula !== false;
  return (products || []).map((p) => {
    const x = m.get(p.slug) || {};
    const needs = Array.isArray(p.needs) ? p.needs : x.nhuCau || [];
    let ages = Array.isArray(p.ages) ? p.ages : x.doTuoi || [];
    if (hideInfant && needs.includes('sua-cong-thuc')) ages = ages.filter((a) => !INFANT.includes(a));
    return { ...p, id: pid(p.id) || p.id, category: p.category || x.danhMuc || '', ages, needs, sold: Number(p.sold) || 0 };
  });
}

const bySold = (a, c) => c.sold - a.sold;   // sort của JS ổn định: cùng số bán thì giữ thứ tự Polome trả
const overlap = (a, b) => (a || []).some((x) => (b || []).includes(x));

/** Luật tự động của HCK: cùng độ tuổi, khác danh mục, không phải combo, bán chạy nhất. */
export function autoCompanions(p, all, n = 2) {
  const ok = (x) => x.id !== p.id && isAvailable(x) && !isComboProduct(x);
  const out = (all || []).filter((x) => ok(x) && overlap(x.ages, p.ages) && x.category !== p.category).sort(bySold).slice(0, n);
  // Không có nhãn tuổi (đồ ăn…): lấy món bán chạy cùng danh mục shop (cat)
  if (out.length < n && p.cat != null) out.push(...all.filter((x) => ok(x) && x.cat === p.cat && !out.includes(x)).sort(bySold).slice(0, n - out.length));
  return out;
}

/**
 * Chọn bộ mua kèm cho sản phẩm p.
 * Thứ tự: (1) bộ shop đặt ở /admin/mua-kem → (2) combo đang bán của gói 09 có chứa p (nếu cfg.useCombos) → (3) luật HCK.
 * @param {object} p sản phẩm đang xem (đã enrich)
 * @param {Array} all mọi sản phẩm (đã enrich)
 * @param {{override?:object, combos?:Array, cfg:object}} o
 * @returns {null | {source:'admin'|'combo'|'auto', comboId?:string, items:Array<{id:number, v:number, q:number, main?:true}>}}
 */
export function pickBundle(p, all, { override = null, combos = [], cfg }) {
  if (!p || !isAvailable(p) || !cfg.bundleEnabled) return null;
  if (override && override.bundleOff) return null;
  const byId = new Map((all || []).map((x) => [Number(x.id), x]));
  const mainV = Math.max(0, firstVariant(p));
  const main = { id: Number(p.id), v: mainV, q: 1, main: true };
  const pickV = (x, v) => { const vs = x.variants || []; return vs.length && vs[v] && !vs[v].oos ? v : Math.max(0, firstVariant(x)); };

  const own = override && Array.isArray(override.companions) ? override.companions : [];
  if (own.length) {
    const items = [];
    for (const c of own) {
      const x = byId.get(Number(c.productId));
      if (!x || x.id === p.id || !isAvailable(x) || items.some((i) => i.id === x.id)) continue;
      items.push({ id: Number(x.id), v: pickV(x, Number(c.variant) || 0), q: 1 });
    }
    if (items.length) return { source: 'admin', items: [main, ...items.slice(0, cfg.bundleSize)] };
  }

  if (cfg.useCombos) {
    const fit = (combos || []).map(normCombo).filter((c) => c && c.items.some((i) => i.id === Number(p.id)) && c.items.every((i) => byId.has(i.id) && isAvailable(byId.get(i.id))))
      .filter((c) => c.items.length >= 2 && c.items.length <= 5)
      .sort((a, b) => (b.saving || 0) - (a.saving || 0));
    if (fit.length) {
      const c = fit[0];
      const mi = c.items.find((i) => i.id === Number(p.id));
      const rest = c.items.filter((i) => i !== mi).map((i) => ({ id: i.id, v: i.v == null ? pickV(byId.get(i.id), 0) : i.v, q: i.q }));
      return { source: 'combo', comboId: c.id, items: [{ ...main, v: mi.v == null ? mainV : mi.v, q: mi.q }, ...rest] };
    }
  }

  const auto = autoCompanions(p, all, cfg.bundleSize);
  if (!auto.length) return null;   // HCK: không có món hợp thì không hiện khối
  return { source: 'auto', items: [main, ...auto.map((x) => ({ id: Number(x.id), v: pickV(x, 0), q: 1 }))] };
}

/**
 * Combo nhận ở 2 dạng: dạng công khai của gói 09 (service.combos().list: items [{id, v, q}])
 * hoặc dạng lưu của gói 09 (items [{productId, variant|null, qty}], variant null = phân loại nào cũng được).
 */
export function normCombo(c) {
  if (!c || !Array.isArray(c.items) || !(Number(c.price) > 0)) return null;
  const items = c.items.map((i) => ({ id: pid(i.id ?? i.productId), v: i.variant !== undefined ? (i.variant == null ? null : Number(i.variant)) : (i.v == null ? null : Number(i.v)), q: Math.max(1, Number(i.q ?? i.qty) || 1) }));
  if (items.some((i) => !i.id)) return null;
  return { id: String(c.id || ''), name: String(c.name || 'Combo'), price: Number(c.price), saving: Number(c.saving) || 0, items };
}

/**
 * Các món khách đang tick có ĐÚNG bằng một combo không (đủ món, đủ số lượng, không thừa món).
 * @param {Array<{id:number, v:number, q:number}>} sel
 * @returns combo đã chuẩn hoá hoặc null
 */
export function matchCombo(sel, combos) {
  const want = (sel || []).filter((s) => s.q > 0);
  for (const raw of combos || []) {
    const c = normCombo(raw); if (!c || c.items.length !== want.length) continue;
    const left = [...want];
    const ok = c.items.every((it) => { const k = left.findIndex((s) => s.id === it.id && s.q === it.q && (it.v == null || Number(s.v) === it.v)); if (k < 0) return false; left.splice(k, 1); return true; });
    if (ok && !left.length) return c;
  }
  return null;
}

/**
 * Tổng tiền các món đang tick + tiết kiệm THẬT (chỉ khi khớp combo của gói 09 và giá combo rẻ hơn).
 * @param {Array<{id, v, q, price}>} sel
 * @returns {{count:number, total:number, combo:null|{id, name, price, saving}}}
 */
export function bundleTotals(sel, combos) {
  const list = (sel || []).filter((s) => s.q > 0);
  const total = list.reduce((s, x) => s + (Number(x.price) || 0) * x.q, 0);
  const c = list.length >= 2 ? matchCombo(list, combos) : null;
  const saving = c ? total - c.price : 0;
  return { count: list.reduce((s, x) => s + x.q, 0), total, combo: c && saving > 0 ? { id: c.id, name: c.name, price: c.price, saving } : null };
}

/**
 * Sản phẩm tương tự: ghim của shop trước, rồi luật HCK (cùng danh mục HOẶC cùng nhu cầu, bán chạy),
 * rồi (tuỳ chọn) bù bằng món cùng độ tuổi. Bỏ chính nó, hàng ẩn, hàng hết.
 * @param {{max:number, pins?:number[], fillByAge?:boolean, exclude?:number[]}} o exclude: id đã có trong khối mua kèm
 */
export function similarProducts(p, all, { max = 5, pins = [], fillByAge = true, exclude = [] } = {}) {
  if (!p) return [];
  const skip = new Set([Number(p.id), ...exclude.map(Number)]);
  const pool = (all || []).filter((x) => !skip.has(Number(x.id)) && isAvailable(x));
  const byId = new Map(pool.map((x) => [Number(x.id), x]));
  const pinned = uniq((pins || []).map(Number)).map((id) => byId.get(id)).filter(Boolean);
  const cungLoai = pool.filter((x) => (p.category && x.category === p.category) || overlap(x.needs, p.needs)).sort(bySold);
  const age = fillByAge ? pool.filter((x) => overlap(x.ages, p.ages)).sort(bySold) : [];
  const out = []; const seen = new Set();
  for (const x of [...pinned, ...cungLoai, ...age]) { if (out.length >= max) break; if (!seen.has(x.id)) { seen.add(x.id); out.push(x); } }
  return out;
}
