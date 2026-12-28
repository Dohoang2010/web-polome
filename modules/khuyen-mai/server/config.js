// CẤU HÌNH MẶC ĐỊNH + KIỂM TRA DỮ LIỆU ADMIN NHẬP (thuần, không I/O).
// Mỗi loại khuyến mãi có một hàm normalizeXxx(input) → { rec, errors }. errors rỗng = hợp lệ.
import { clampNum, cut, int, normCode, parseTime, slugOk, slugify, hhmm, variantMap } from './util.js';

/** Hạng khách như HCK (README "Khách hàng thân thiết", window.TIERS). Tắt sẵn: chủ shop chưa chọn bật ưu đãi hạng. */
export const DEFAULT_TIERS = {
  enabled: false,          // false = chỉ cấu hình + tính thử, KHÔNG giảm cho khách
  verifiedOnly: true,      // HCK: chỉ giảm khi khách đã xác thực đúng SĐT đặt hàng (Polome: đã đăng nhập, SĐT tài khoản = SĐT đơn)
  levels: [
    { key: 'new', label: 'Khách mới', min: 0, pct: 0 },
    { key: 'silver', label: 'Silver', min: 5000000, pct: 5 },
    { key: 'gold', label: 'Gold', min: 20000000, pct: 7 },
    { key: 'diamond', label: 'Diamond', min: 40000000, pct: 10 },
    { key: 'platinum', label: 'Platinum', min: 100000000, pct: 12 },
  ],
};

/**
 * Quy tắc dùng chung ưu đãi – giống HCK ketHop() (js/app.js) và mặc định HCK:
 *  tierWithCoupon  (hangMa)  ưu đãi hạng + mã giảm giá cùng lúc. HCK mặc định KHÔNG: lấy mức lợi hơn cho khách.
 *  giftWithCoupon  (quaMa)   quà tặng + mã giảm tiền. Mặc định KHÔNG (như bài kiểm thử HCK "mã giảm giá không dùng chung quà").
 *  giftWithFreeship(quaShip) quà tặng + mã chỉ miễn phí ship. Mặc định CÓ.
 *  giftWithTier    (quaHang) quà tặng cho khách đã có hạng. Mặc định CÓ (chương trình "chỉ khách mới" vẫn chặn riêng).
 */
export const DEFAULT_RULES = { tierWithCoupon: false, giftWithCoupon: false, giftWithFreeship: true, giftWithTier: true };

/** "Mua từ 2 giảm 3%" của HCK (Cart.multiDiscount, MULTI_RATE = 0.03). Polome chưa có → tắt sẵn. */
export const DEFAULT_MULTI_BUY = { enabled: false, minQty: 2, pct: 3 };

/**
 * Hiển thị giá gạch ngang. HCK: SITE.showOldPrice mặc định false.
 * Giá gạch CHỈ là giá thật: giá bán thường ngày khi đang flash sale, hoặc "giá trước giảm" admin tự nhập (compareAt)
 * khi bật showCompareAt. Không bao giờ tự nhân 1,25.
 */
export const DEFAULT_DISPLAY = { showCompareAt: false };

export const DEFAULT_SETTINGS = () => structuredClone({ tiers: DEFAULT_TIERS, rules: DEFAULT_RULES, multiBuy: DEFAULT_MULTI_BUY, display: DEFAULT_DISPLAY });

const bool = (v) => v === true || v === 'true' || v === 1 || v === '1' || v === 'on';
const ids = (a) => [...new Set((Array.isArray(a) ? a : String(a ?? '').split(/[\s,;]+/)).map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0))];
const optVariant = (v) => (v === '' || v == null || v === 'all' ? null : (Number.isInteger(Number(v)) && Number(v) >= 0 ? Number(v) : null));
function timeRange(o, errors, { needEnd = true } = {}) {
  const start = parseTime(o.start), end = parseTime(o.end);
  if (o.start && start == null) errors.push('Giờ bắt đầu không đúng');
  if (needEnd && end == null) errors.push('Cần giờ kết thúc thật');
  if (start != null && end != null && end <= start) errors.push('Giờ kết thúc phải sau giờ bắt đầu');
  return { start, end };
}

/**
 * FLASH SALE – có giờ bắt đầu/kết thúc THẬT (đồng hồ trang chủ đọc data-end).
 * dailyFrom/dailyTo (tuỳ chọn) = chỉ chạy trong khung giờ mỗi ngày, như "Giờ vàng" của HCK (GIO_VANG: tu/den, tuNgay/denNgay).
 * items: [{ productId, variant|null (null = mọi phân loại), pct | price }]  pct làm tròn 100đ như HCK.
 */
export function normalizeFlash(o = {}) {
  const errors = [];
  const { start, end } = timeRange(o, errors);
  const dailyFrom = o.dailyFrom ? hhmm(o.dailyFrom) : null, dailyTo = o.dailyTo ? hhmm(o.dailyTo) : null;
  if ((o.dailyFrom || o.dailyTo) && (dailyFrom == null || dailyTo == null || dailyTo <= dailyFrom)) errors.push('Khung giờ mỗi ngày sai (vd 20:00 – 22:00)');
  const items = (Array.isArray(o.items) ? o.items : []).map((x) => ({
    productId: Number(x.productId), variant: optVariant(x.variant),
    pct: x.pct === '' || x.pct == null ? null : clampNum(x.pct, 0, 90, null),
    price: x.price === '' || x.price == null ? null : Math.max(0, int(x.price)),
  })).filter((x) => Number.isInteger(x.productId) && x.productId > 0 && (x.pct != null || x.price));
  if (!items.length) errors.push('Chọn ít nhất 1 sản phẩm và mức giảm (% hoặc giá flash)');
  const rec = { id: cut(o.id, 40), name: cut(o.name, 120) || 'Flash sale', start, end, dailyFrom: dailyFrom == null ? '' : cut(o.dailyFrom, 5), dailyTo: dailyTo == null ? '' : cut(o.dailyTo, 5),
    items, off: bool(o.off), eventId: cut(o.eventId, 40), showOnHome: o.showOnHome == null ? true : bool(o.showOnHome) };
  return { rec, errors };
}

/**
 * COMBO – bộ sản phẩm bán giá gộp. Khách bỏ đủ bộ vào giỏ (hoặc bấm "Mua combo") là tự được giá combo.
 * items: [{ productId, variant|null, qty }]  price = giá cả bộ. Giá gạch của combo = tổng giá bán lẻ thật của các món.
 */
export function normalizeCombo(o = {}) {
  const errors = [];
  const start = parseTime(o.start), end = parseTime(o.end);
  if (start != null && end != null && end <= start) errors.push('Giờ kết thúc phải sau giờ bắt đầu');
  const items = (Array.isArray(o.items) ? o.items : []).map((x) => ({ productId: Number(x.productId), variant: optVariant(x.variant), qty: Math.max(1, Math.min(50, int(x.qty) || 1)) }))
    .filter((x) => Number.isInteger(x.productId) && x.productId > 0);
  const units = items.reduce((s, x) => s + x.qty, 0);
  if (units < 2) errors.push('Combo cần ít nhất 2 sản phẩm');
  const price = int(o.price);
  if (price <= 0) errors.push('Nhập giá combo');
  const rec = { id: cut(o.id, 40), name: cut(o.name, 120) || 'Combo', items, price, start, end, off: bool(o.off), note: cut(o.note, 300) };
  return { rec, errors };
}

/**
 * MÃ GIẢM GIÁ – như HCK COUPONS (js/admin/m-voucher.js):
 * scope 'shop' (toàn shop) | 'product' (theo sản phẩm) | 'private' (riêng tư: toàn shop nhưng không hiện công khai)
 * type 'percent' (value %, max trần) | 'fixed' (value đ) | 'ship' (miễn phí giao hàng)
 * min = đơn tối thiểu (với mã sản phẩm: tiền sản phẩm áp dụng), firstOrderOnly = chỉ đơn đầu,
 * totalLimit = tổng lượt dùng (0 = không giới hạn), oncePerCustomer = mỗi SĐT 1 lần.
 */
export function normalizeCoupon(o = {}) {
  const errors = [];
  const code = normCode(o.code);
  if (code.length < 3) errors.push('Mã cần 3–20 ký tự chữ và số');
  const scope = ['shop', 'product', 'private'].includes(o.scope) ? o.scope : 'shop';
  const type = ['percent', 'fixed', 'ship'].includes(o.type) ? o.type : 'percent';
  const value = type === 'ship' ? 0 : type === 'percent' ? clampNum(o.value, 0, 100, 0) : Math.max(0, int(o.value));
  if (type !== 'ship' && !(value > 0)) errors.push('Nhập mức giảm');
  const start = parseTime(o.start), end = parseTime(o.end);
  if (start != null && end != null && end <= start) errors.push('Giờ hết hạn phải sau giờ bắt đầu');
  const products = scope === 'product' ? ids(o.products) : [];
  if (scope === 'product' && !products.length) errors.push('Mã theo sản phẩm cần chọn sản phẩm áp dụng');
  const rec = { code, name: cut(o.name, 120), scope, type, value, max: type === 'percent' ? Math.max(0, int(o.max)) : 0, min: Math.max(0, int(o.min)),
    start, end, products, productVariants: variantMap(o.productVariants, products), firstOrderOnly: bool(o.firstOrderOnly), totalLimit: Math.max(0, int(o.totalLimit)), oncePerCustomer: bool(o.oncePerCustomer),
    description: cut(o.description, 300), off: bool(o.off) };
  return { rec, errors };
}

/**
 * CHƯƠNG TRÌNH QUÀ TẶNG – như HCK QUA_TANG.chuongTrinh (js/admin/m-qua-tang.js) + chương trình cũ (đơn từ 1 triệu / mua thùng):
 * kind 'amount' = theo tiền (bậc min đ) | 'count' = theo số lượng (bậc min thùng/hộp…)
 * scope 'products' = chỉ tính sản phẩm chính mainProducts | 'order' = cả đơn trừ exclude (như "đơn từ 1 triệu, không tính nước Lotte")
 * tiers: [{ min, qty }] nhiều bậc; unit 'thùng'; keyword: chỉ đếm phân loại có chữ này (HCK tuKhoaThung 'thùng');
 * factors: { 'idSP:phânLoại': hệ số } (HCK heSo) – mặc định đọc số đầu nhãn "2 thùng" khi đơn vị trùng, còn lại 1.
 * giftOptions: [{ label, productId? }] khách chọn 1; giftValue = giá trị 1 phần quà (đ) để so chương trình nào lợi hơn.
 * stack (congDon) = cộng thêm vào quà khác; orDiscountPct (hoacGiam) = khách được chọn giảm % thay quà;
 * newCustomersOnly (chiKhachMoi) = khách đã có hạng giảm % thì không nhận.
 */
export function normalizeGift(o = {}) {
  const errors = [];
  const { start, end } = timeRange(o, errors);
  const kind = o.kind === 'count' ? 'count' : 'amount';
  const scope = o.scope === 'order' ? 'order' : 'products';
  const tiers = (Array.isArray(o.tiers) ? o.tiers : []).map((b) => ({ min: Math.max(0, Number(b.min) || 0), qty: Math.max(1, int(b.qty) || 1) }))
    .filter((b) => b.min > 0).sort((a, b) => a.min - b.min);
  if (!tiers.length) errors.push('Cần ít nhất 1 mốc (vd từ 1.000.000đ tặng 1)');
  const mainProducts = ids(o.mainProducts), exclude = ids(o.exclude);
  if (scope === 'products' && !mainProducts.length) errors.push('Chọn sản phẩm tính quà');
  // isDefault (thêm 01/12/2026 cho gói 16): lựa chọn tự chọn sẵn khi khách chưa chọn vị (HCK: vị đầu tiên). Không đánh dấu → lựa chọn đầu tiên.
  const giftOptions = (Array.isArray(o.giftOptions) ? o.giftOptions : []).map((g) => ({ label: cut(g.label, 80), productId: Number(g.productId) > 0 ? Number(g.productId) : null, variant: Number(g.productId) > 0 ? cut(g.variant, 200) : '', off: bool(g.off), isDefault: bool(g.isDefault) }))
    .filter((g) => g.label || g.productId);
  if (!giftOptions.length) errors.push('Nhập ít nhất 1 quà (tên quà hoặc sản phẩm làm quà)');
  const factors = {};
  for (const [k, v] of Object.entries(o.factors && typeof o.factors === 'object' ? o.factors : {})) if (/^\d+:(\d+|\*)$/.test(k) && Number(v) >= 0) factors[k] = Number(v);
  const rec = { id: cut(o.id, 40), name: cut(o.name, 120) || 'Quà tặng', start, end, off: bool(o.off), kind, scope, tiers, mainProducts, exclude, mainVariants: variantMap(o.mainVariants, mainProducts), excludeVariants: variantMap(o.excludeVariants, exclude),
    unit: cut(o.unit, 20) || (kind === 'count' ? 'thùng' : ''), keyword: cut(o.keyword, 20), factors,
    giftName: cut(o.giftName, 80) || 'quà tặng', giftOptions, giftValue: Math.max(0, int(o.giftValue)),
    stack: bool(o.stack), orDiscountPct: clampNum(o.orDiscountPct, 0, 50, 0), newCustomersOnly: bool(o.newCustomersOnly),
    eventId: cut(o.eventId, 40), description: cut(o.description, 300) };
  return { rec, errors };
}

/**
 * TRANG SỰ KIỆN /su-kien/<slug> – như tab sự kiện HCK (js/su-kien.js, trang 2010/index.html có noindex).
 * showFrom: hiện trang từ (sớm hơn ngày chạy để khách biết trước); start/end: giờ diễn ra (đếm ngược).
 * pauseRegular: trong giờ sự kiện chỉ chạy quà/flash sale gắn sự kiện này, tạm dừng chương trình thường ngày
 * (HCK SU_KIEN mặc định như vậy; giuCT = true để giữ). Polome mặc định KHÔNG tạm dừng.
 */
export function normalizeEvent(o = {}) {
  const errors = [];
  const { start, end } = timeRange(o, errors);
  const showFrom = parseTime(o.showFrom);
  if (showFrom != null && start != null && showFrom > start) errors.push('"Hiện trang từ" phải trước giờ bắt đầu');
  const slug = slugOk(o.slug) ? o.slug : slugify(o.slug || o.title);
  if (!slugOk(slug)) errors.push('Đường dẫn chỉ gồm chữ thường không dấu, số, gạch ngang');
  const title = cut(o.title, 120);
  if (!title) errors.push('Nhập tên sự kiện');
  const url = (u) => { const s = cut(u, 500); return /^(https?:\/\/|\/)[^\s"'<>]*$/i.test(s) && !/^\/\//.test(s) ? s : ''; };
  const blocks = (Array.isArray(o.blocks) ? o.blocks : []).slice(0, 12).map((b) => ({ title: cut(b.title, 120), lines: (Array.isArray(b.lines) ? b.lines : String(b.lines || '').split('\n')).map((x) => cut(x, 200)).filter(Boolean).slice(0, 10), products: ids(b.products).slice(0, 24) }))
    .filter((b) => b.title || b.products.length);
  const rec = { id: cut(o.id, 40), slug, title, tagline: cut(o.tagline, 200), description: cut(o.description, 300),
    banner: url(o.banner), bannerAlt: cut(o.bannerAlt, 200), showFrom, start, end, products: ids(o.products).slice(0, 60), blocks,
    rules: (Array.isArray(o.rules) ? o.rules : String(o.rules || '').split('\n')).map((x) => cut(x, 200)).filter(Boolean).slice(0, 10),
    noindex: o.noindex == null ? true : bool(o.noindex), pauseRegular: bool(o.pauseRegular), hidden: bool(o.hidden) };
  return { rec, errors };
}

/** Cài đặt chung: hạng khách, quy tắc dùng chung, mua nhiều, hiển thị giá gạch. */
export function normalizeSettings(o = {}, prev = DEFAULT_SETTINGS()) {
  const errors = [];
  const t = o.tiers || prev.tiers;
  const levels = (Array.isArray(t.levels) ? t.levels : prev.tiers.levels).map((l, i) => ({ key: cut(l.key, 20) || `h${i}`, label: cut(l.label, 40) || `Hạng ${i + 1}`, min: Math.max(0, int(l.min)), pct: clampNum(l.pct, 0, 50, 0) }))
    .sort((a, b) => a.min - b.min);
  if (!levels.length || levels[0].min !== 0) errors.push('Hạng đầu tiên phải từ 0đ');
  const r = { ...prev.rules, ...(o.rules || {}) }, m = { ...prev.multiBuy, ...(o.multiBuy || {}) }, d = { ...prev.display, ...(o.display || {}) };
  const rec = {
    tiers: { enabled: bool(t.enabled), verifiedOnly: t.verifiedOnly == null ? true : bool(t.verifiedOnly), levels },
    rules: { tierWithCoupon: bool(r.tierWithCoupon), giftWithCoupon: bool(r.giftWithCoupon), giftWithFreeship: bool(r.giftWithFreeship), giftWithTier: bool(r.giftWithTier) },
    multiBuy: { enabled: bool(m.enabled), minQty: clampNum(m.minQty, 2, 20, 2), pct: clampNum(m.pct, 0, 30, 3) },
    display: { showCompareAt: bool(d.showCompareAt) },
  };
  return { rec, errors };
}

/**
 * Đọc biến môi trường của gói (không có bí mật – chỉ giá trị riêng của shop). Thiếu biến nào dùng mặc định.
 *   POLOME_KM_SITE_URL      gốc web cho canonical / og:url trang sự kiện, vd https://polome.vn
 *   POLOME_KM_SHOP_NAME     tên shop trong tiêu đề trang sự kiện (mặc định Polome)
 *   POLOME_KM_SHIP_FEE      phí ship dự phòng (đ) khi Polome chưa truyền hooks.shippingFor
 *   POLOME_KM_FREESHIP_MIN  mức miễn phí ship dự phòng (đ)
 */
export function configFromEnv(env = process.env) {
  const n = (v, d) => { const x = Math.round(Number(v)); return v !== undefined && v !== '' && Number.isFinite(x) && x >= 0 ? x : d; };
  const site = String(env.POLOME_KM_SITE_URL || '').trim().replace(/\/+$/, '');
  return {
    siteUrl: /^https?:\/\/[^\s/]+$/i.test(site) ? site : '',
    shopName: cut(env.POLOME_KM_SHOP_NAME, 60) || 'Polome',
    shipping: { fee: n(env.POLOME_KM_SHIP_FEE, 30000), freeshipMin: n(env.POLOME_KM_FREESHIP_MIN, 500000) },
  };
}

export const NORMALIZERS ={ flash: normalizeFlash, combo: normalizeCombo, coupon: normalizeCoupon, gift: normalizeGift, event: normalizeEvent };
