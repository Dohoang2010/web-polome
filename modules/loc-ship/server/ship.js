// TÍNH PHÍ SHIP – hàm thuần, không I/O. Làm lại đúng cách HCK (js/app.js: vungShip, canNang, ghnQuote, shipFee, shipFrom):
//  - homeFixedFee > 0: Hà Nội (nội tỉnh) thu cố định mức này. = 0 (Polome từ 17/12/2026): Hà Nội cũng tính theo cân.
//  - Bảng giá hãng (gói đầu theo vùng + mỗi 500g thêm) nhưng không thấp hơn minFee (30.000đ).
//  - Cân tính phí = max(cân thật, cân quy đổi dài×rộng×cao÷volDivisor) – như Nhanh.vn.
//  - Giao tiêu chuẩn: đơn từ freeshipFrom (tính trên tiền hàng SAU giảm giá) thì miễn phí; giỏ trống = 0.
//  - Hoả tốc: phí cố định express.fee, chỉ ở tỉnh trong express.provinces, không được freeship.
import { vnKey } from './address.js';

/** Vùng giao của một tỉnh: 'noiTinh' | 'noiVung' | 'lienVung'. */
export function zoneOf(cfg, province) {
  const k = vnKey(province);
  if (cfg.homeProvinces.some((t) => vnKey(t) === k)) return 'noiTinh';
  if (cfg.regionProvinces.some((t) => vnKey(t) === k)) return 'noiVung';
  return 'lienVung';
}

/** Tỉnh này có giao hoả tốc không. */
export const canExpress = (cfg, province) => !!(cfg.express.enabled && province && cfg.express.provinces.some((t) => vnKey(t) === vnKey(province)));

/**
 * Cân nặng đơn (gram) như HCK canNang: cân 1 đơn vị × (giá phân loại ÷ giá phân loại đầu, tối thiểu 0,5) × số lượng + đóng gói.
 * @param {object} cfg cấu hình đã chuẩn hoá
 * @param {Array<{qty:number, price?:number, basePrice?:number, grams?:number|null, category?:string}>} lines
 *   grams: cân 1 đơn vị của sản phẩm (từ san-pham-meta.json); không có thì lấy theo danh mục, rồi defaultGrams.
 */
export function orderGrams(cfg, lines) {
  const ls = (lines || []).filter((l) => l && Number(l.qty) > 0);
  if (!ls.length) return 0;
  return ls.reduce((sum, l) => {
    const that = Number(l.grams) > 0 ? Number(l.grams) : (cfg.gramsByCategory[l.category] || cfg.defaultGrams);
    const g = Math.max(that, volumeGrams(cfg, l));
    const goc = Number(l.basePrice) || Number(l.price) || 0;
    const heSo = goc ? Math.max(0.5, (Number(l.price) || goc) / goc) : 1;
    return sum + g * heSo * Number(l.qty);
  }, cfg.packaging || 0);
}

/**
 * Cân quy đổi theo kích thước (gram) của 1 đơn vị, như hãng vận chuyển trên Nhanh.vn: dài × rộng × cao (cm) ÷ volDivisor (kg).
 * Thiếu một trong ba số → 0 (chỉ tính theo cân thật).
 */
export function volumeGrams(cfg, l) {
  const d = Number(l && l.dai), r = Number(l && l.rong), c = Number(l && l.cao);
  if (!(d > 0 && r > 0 && c > 0) || !(cfg.volDivisor > 0)) return 0;
  return (d * r * c) / cfg.volDivisor * 1000;
}

/** Phí theo bảng giá hãng (trước khi áp mức Hà Nội cố định / mức tối thiểu). */
export function carrierFee(cfg, zone, grams) {
  const b = cfg.rates[zone];
  let fee = b.base;
  for (let w = cfg.firstWeight || 0; w < grams; w += 500) fee += w + 500 > cfg.heavyFrom ? b.per500Heavy : b.per500;
  return fee;
}

/** Phí giao tiêu chuẩn khi đã biết tỉnh (chưa xét freeship). { fee, zone, zoneLabel, grams, carrierFee } */
export function standardFee(cfg, province, lines) {
  const zone = zoneOf(cfg, province);
  const grams = Math.round(orderGrams(cfg, lines));
  const raw = carrierFee(cfg, zone, grams);
  const fee = zone === 'noiTinh' && cfg.homeFixedFee ? cfg.homeFixedFee : Math.max(raw, cfg.minFee || 0);
  return { fee, zone, zoneLabel: cfg.rates[zone].label, grams, carrierFee: raw };
}

/** Phí thấp nhất – hiện "từ …đ · theo địa chỉ" khi khách chưa chọn tỉnh (như HCK shipFrom). */
export const shipFromFee = (cfg) => cfg.homeFixedFee || Math.max(cfg.rates.noiTinh.base, cfg.minFee || 0);

/**
 * BÁO GIÁ SHIP cho một giỏ hàng.
 * @param {object} cfg cấu hình đã chuẩn hoá (normalizeShipConfig)
 * @param {object} o
 * @param {string} [o.province] tỉnh nhận (tên trong danh mục 34 tỉnh)
 * @param {'standard'|'express'} [o.method]
 * @param {number} o.subtotal tiền hàng SAU giảm giá (không gồm ship) – dùng để xét freeship
 * @param {Array} [o.lines] xem orderGrams
 * @param {boolean} [o.freeshipCoupon] khách dùng mã miễn phí ship của Polome (chỉ áp cho giao tiêu chuẩn)
 * @returns {{fee:number|null, method:string, free:boolean, reason:string, zone?:string, zoneLabel?:string, grams?:number,
 *   carrier:string, freeshipFrom:number, missingToFree:number, shipFrom:number, expressAvailable:boolean, expressFee:number, note:string, msg?:string}}
 *   fee = null: chưa chọn tỉnh, chưa tính được → trang hiện "từ shipFrom · theo địa chỉ".
 */
export function quoteShipping(cfg, o = {}) {
  const subtotal = Math.max(0, Math.round(Number(o.subtotal) || 0));
  const province = String(o.province || '').trim();
  const expressAvailable = canExpress(cfg, province);
  const base = { carrier: cfg.carrier, freeshipFrom: cfg.freeshipFrom, missingToFree: cfg.freeshipFrom > 0 ? Math.max(0, cfg.freeshipFrom - subtotal) : 0, shipFrom: shipFromFee(cfg), expressAvailable, expressFee: cfg.express.fee };
  let method = o.method === 'express' ? 'express' : 'standard', msg;
  if (method === 'express' && !expressAvailable) {
    method = 'standard';
    msg = cfg.express.enabled ? `Chưa có giao hoả tốc tại ${province || 'địa chỉ này'}, đơn chuyển sang ${cfg.standardLabel.toLowerCase()}.` : 'Shop đang tạm ngưng giao hoả tốc.';
  }
  const lines = o.lines || [];
  const hasItems = subtotal > 0 || lines.some((l) => Number(l && l.qty) > 0);
  if (!hasItems) return { ...base, fee: 0, method, free: true, reason: 'gio-trong', note: '', msg };
  if (method === 'express') return { ...base, fee: cfg.express.fee, method, free: false, reason: 'hoa-toc', note: cfg.express.label, msg };
  if (cfg.freeshipFrom > 0 && subtotal >= cfg.freeshipFrom) return { ...base, fee: 0, method, free: true, reason: 'du-muc-freeship', note: 'Miễn phí giao hàng', msg };
  if (o.freeshipCoupon) return { ...base, fee: 0, method, free: true, reason: 'ma-freeship', note: 'Mã miễn phí giao hàng', msg };
  if (!province) return { ...base, fee: null, method, free: false, reason: 'chua-chon-tinh', note: '', msg };
  const s = standardFee(cfg, province, lines);
  const kg = (s.grams / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 1 });
  return { ...base, fee: s.fee, method, free: false, reason: s.zone === 'noiTinh' ? 'noi-tinh-co-dinh' : 'theo-bang-gia', zone: s.zone, zoneLabel: s.zoneLabel, grams: s.grams, note: `${cfg.carrier} · ${s.zoneLabel} · ${kg}kg`, msg };
}

/** Chữ hiện ở dòng "Phí giao hàng": "30.000₫" | "Miễn phí" | "từ 30.000₫ · theo địa chỉ". */
export function shipText(q) {
  const money = (n) => Number(n).toLocaleString('vi-VN') + '₫';
  if (q.fee === null) return `từ ${money(q.shipFrom)} · theo địa chỉ`;
  return q.fee ? money(q.fee) : 'Miễn phí';
}
