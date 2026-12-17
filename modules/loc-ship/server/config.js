// CẤU HÌNH PHÍ SHIP. Giá trị mặc định lấy theo HCK (js/data.js › SITE.shipping, bảng giá GHN trên Nhanh.vn
// hiệu lực 07/11/2025, đã gồm VAT, gửi từ Hà Nội), trừ ngưỡng freeship: Polome đang ghi "Freeship đơn từ 500K"
// trên web nên mặc định 500.000đ (HCK là 3.000.000đ) – chủ shop xác nhận.
// Thứ tự ưu tiên: DEFAULT_SHIP_CONFIG → biến môi trường POLOME_SHIP_* → cấu hình lưu trong Quản trị › Phí ship.

export const DEFAULT_SHIP_CONFIG = Object.freeze({
  carrier: 'GHN',                    // tên hãng hiện ở ghi chú phí ("GHN · Nội vùng · 1,2kg")
  freeshipFrom: 500000,              // đơn (tiền hàng sau giảm giá) từ mức này: giao tiêu chuẩn miễn phí
  homeProvinces: ['Hà Nội'],         // "nội tỉnh" = nơi gửi hàng
  homeFixedFee: 30000,               // Hà Nội (nội tỉnh): thu cố định mức này, không theo cân nặng
  minFee: 30000,                     // tỉnh khác: theo bảng giá hãng nhưng không thấp hơn mức này
  regionProvinces: ['Hải Phòng', 'Bắc Ninh', 'Cao Bằng', 'Hưng Yên', 'Lai Châu', 'Lào Cai', 'Lạng Sơn', 'Ninh Bình', 'Phú Thọ', 'Quảng Ninh', 'Sơn La', 'Thái Nguyên', 'Tuyên Quang', 'Điện Biên'],   // "nội vùng" (miền Bắc); tỉnh còn lại = liên vùng
  firstWeight: 2000,                 // gram tính trong giá gói đầu
  heavyFrom: 4000,                   // từ mức gram này, mỗi 500g thêm tính giá "từ 4kg"
  rates: {                           // base: gói đầu · per500: mỗi 500g thêm (dưới 4kg) · per500Heavy: mỗi 500g thêm (từ 4kg)
    noiTinh: { label: 'Nội tỉnh', base: 15500, per500: 2000, per500Heavy: 3000 },
    noiVung: { label: 'Nội vùng', base: 18000, per500: 3500, per500Heavy: 5000 },
    lienVung: { label: 'Liên vùng', base: 19000, per500: 3500, per500Heavy: 5000 },
  },
  volDivisor: 5000,                  // cân quy đổi (kg) = dài × rộng × cao (cm) ÷ số này – GHN trên Nhanh.vn dùng 5000
  packaging: 100,                    // gram thùng/hộp cộng thêm mỗi đơn
  defaultGrams: 500,                 // sản phẩm không có cân nặng riêng và danh mục không có trong bảng dưới
  gramsByCategory: {                 // gram cho 1 đơn vị (phân loại đầu) theo danh mục Polome; quy từ danh mục HCK tương ứng
    mien: 600, 'dac-san': 400, 'ngu-coc': 600, 'rong-bien': 500, sua: 1000, 'do-uong': 1100,
    vitamin: 200, 'cho-me': 350, 'thoi-trang': 200, 'cham-soc-be': 350,
  },
  express: {
    enabled: true,
    fee: 35000,                      // hoả tốc: phí cố định, KHÔNG được freeship (như HCK)
    provinces: ['Hà Nội'],           // tỉnh có giao hoả tốc
    label: 'Giao hoả tốc 2–4h',
    note: 'Chỉ nội thành Hà Nội, đặt trước 16h',
  },
  standardLabel: 'Giao tiêu chuẩn',
  standardNote: 'Hà Nội trong ngày · Tỉnh khác 1–3 ngày',
});

const num = (v, min, max, d) => { const n = Number(v); return v === '' || v == null || !Number.isFinite(n) ? d : Math.min(max, Math.max(min, Math.round(n))); };
const txt = (v, n, d) => (v == null ? d : String(v).replace(/[<>]/g, '').trim().slice(0, n));
const bool = (v, d) => (v == null || v === '' ? d : v === true || v === 1 || v === '1' || v === 'true');
const list = (v, d) => {
  if (v == null) return [...d];
  const arr = Array.isArray(v) ? v : String(v).split(',');
  return [...new Set(arr.map((x) => String(x).replace(/[<>|]/g, '').trim()).filter(Boolean))].slice(0, 40);
};
const MAX_FEE = 5e6, MAX_G = 1e6;

/**
 * Gộp cấu hình lưu với gốc và ép mọi số về khoảng hợp lệ (số âm, chữ, quá lớn → lấy giá trị gốc hoặc chặn biên).
 * @param {object} saved cấu hình mới (có thể thiếu trường)
 * @param {object} [base] cấu hình gốc
 */
export function normalizeShipConfig(saved = {}, base = DEFAULT_SHIP_CONFIG) {
  const s = saved || {};
  const rates = {};
  for (const k of ['noiTinh', 'noiVung', 'lienVung']) {
    const r = s.rates?.[k] || {}, b = base.rates[k];
    rates[k] = { label: txt(r.label, 40, b.label), base: num(r.base, 0, MAX_FEE, b.base), per500: num(r.per500, 0, MAX_FEE, b.per500), per500Heavy: num(r.per500Heavy, 0, MAX_FEE, b.per500Heavy) };
  }
  const gramsByCategory = { ...base.gramsByCategory };
  for (const [k, v] of Object.entries(s.gramsByCategory || {})) {
    const key = String(k).toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40);
    if (key) gramsByCategory[key] = num(v, 1, MAX_G, gramsByCategory[key] ?? base.defaultGrams);
  }
  const e = s.express || {}, be = base.express;
  return {
    carrier: txt(s.carrier, 30, base.carrier),
    freeshipFrom: num(s.freeshipFrom, 0, 1e9, base.freeshipFrom),
    homeProvinces: list(s.homeProvinces, base.homeProvinces),
    homeFixedFee: num(s.homeFixedFee, 0, MAX_FEE, base.homeFixedFee),
    minFee: num(s.minFee, 0, MAX_FEE, base.minFee),
    regionProvinces: list(s.regionProvinces, base.regionProvinces),
    firstWeight: num(s.firstWeight, 0, MAX_G, base.firstWeight),
    heavyFrom: num(s.heavyFrom, 0, MAX_G, base.heavyFrom),
    rates,
    volDivisor: num(s.volDivisor, 0, 1e5, base.volDivisor ?? 5000),
    packaging: num(s.packaging, 0, MAX_G, base.packaging),
    defaultGrams: num(s.defaultGrams, 1, MAX_G, base.defaultGrams),
    gramsByCategory,
    express: {
      enabled: bool(e.enabled, be.enabled),
      fee: num(e.fee, 0, MAX_FEE, be.fee),
      provinces: list(e.provinces, be.provinces),
      label: txt(e.label, 60, be.label),
      note: txt(e.note, 120, be.note),
    },
    standardLabel: txt(s.standardLabel, 60, base.standardLabel),
    standardNote: txt(s.standardNote, 120, base.standardNote),
  };
}

/**
 * Đọc biến môi trường POLOME_SHIP_* (không bí mật, chỉ là số tiền/tỉnh). Trường không đặt → giữ nguyên.
 * @param {Record<string,string|undefined>} env thường là process.env
 */
export function configFromEnv(env = {}) {
  const o = {}, ex = {};
  const set = (name, fn) => { const v = env[name]; if (v != null && String(v).trim() !== '') fn(String(v).trim()); };
  set('POLOME_SHIP_FREESHIP_FROM', (v) => { o.freeshipFrom = v; });
  set('POLOME_SHIP_HANOI_FEE', (v) => { o.homeFixedFee = v; });
  set('POLOME_SHIP_MIN_FEE', (v) => { o.minFee = v; });
  set('POLOME_SHIP_CARRIER', (v) => { o.carrier = v; });
  set('POLOME_SHIP_HOME_PROVINCES', (v) => { o.homeProvinces = v; });
  set('POLOME_SHIP_EXPRESS_ENABLED', (v) => { ex.enabled = v; });
  set('POLOME_SHIP_EXPRESS_FEE', (v) => { ex.fee = v; });
  set('POLOME_SHIP_EXPRESS_PROVINCES', (v) => { ex.provinces = v; });
  if (Object.keys(ex).length) o.express = ex;
  return o;
}

/** Thông tin liên hệ hiện trong lời nhắc "Bé dưới 1 tuổi" (không bí mật, để trống thì ẩn nút). */
export function contactFromEnv(env = {}) {
  return { hotline: String(env.POLOME_SHIP_HOTLINE || '').trim().slice(0, 30), zalo: String(env.POLOME_SHIP_ZALO_URL || '').trim().slice(0, 200) };
}
