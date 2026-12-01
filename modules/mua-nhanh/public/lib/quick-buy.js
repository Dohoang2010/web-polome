// Mua nhanh – logic thuần (không DOM, không mạng). Trình duyệt, máy chủ và kiểm thử dùng chung.
// Chuyển từ HCK js/app.js (openQuickBuy / submit Mua nhanh / tinhTuDiaChi / phoneOk), đổi sang dạng đơn của Polome.

/** 34 tỉnh/thành sau sáp nhập 2025 – đúng thứ tự ô chọn ở trang /thanh-toan của Polome (quan sát 01/12/2026). */
export const PROVINCES = ['TP. Hồ Chí Minh', 'Hà Nội', 'Hải Phòng', 'Đà Nẵng', 'Huế', 'Cần Thơ', 'An Giang', 'Bắc Ninh', 'Cao Bằng', 'Cà Mau',
  'Gia Lai', 'Hà Tĩnh', 'Hưng Yên', 'Khánh Hòa', 'Lai Châu', 'Lào Cai', 'Lâm Đồng', 'Lạng Sơn', 'Nghệ An', 'Ninh Bình', 'Phú Thọ', 'Quảng Ngãi',
  'Quảng Ninh', 'Quảng Trị', 'Sơn La', 'Tây Ninh', 'Thanh Hóa', 'Thái Nguyên', 'Tuyên Quang', 'Vĩnh Long', 'Đắk Lắk', 'Điện Biên', 'Đồng Nai', 'Đồng Tháp'];

/** Cách viết tắt hay gặp trong địa chỉ khách gõ (HCK: HN, HCM, SG). */
const ALIASES = { 'HCM': 'TP. Hồ Chí Minh', 'TPHCM': 'TP. Hồ Chí Minh', 'SAI GON': 'TP. Hồ Chí Minh', 'SG': 'TP. Hồ Chí Minh', 'HO CHI MINH': 'TP. Hồ Chí Minh', 'HN': 'Hà Nội', 'HA NOI': 'Hà Nội', 'HP': 'Hải Phòng', 'DN': 'Đà Nẵng' };

export const plain = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
const provKey = (t) => plain(t).replace(/^(TP|THANH PHO|TINH) /, '');

/** SĐT về dạng 0xxxxxxxxx (bỏ cách, chấm, gạch; +84/84 → 0). */
export function normPhone(v) {
  let s = String(v ?? '').replace(/[\s.()-]/g, '');
  if (s.startsWith('+84')) s = '0' + s.slice(3); else if (/^84\d{9}$/.test(s)) s = '0' + s.slice(2);
  return s;
}
/** Di động Việt Nam 10 số (HCK: đầu 03/05/07/08/09). */
export const phoneOk = (v) => /^0[35789]\d{8}$/.test(normPhone(v));

/**
 * Đoán tỉnh/thành từ địa chỉ gõ tự do (HCK tinhTuDiaChi). Lấy tên xuất hiện SAU CÙNG trong địa chỉ,
 * vì tỉnh thường đứng cuối ("12 phố Huế, Hai Bà Trưng, Hà Nội" → Hà Nội, không phải Huế).
 * @returns {string} tên tỉnh đúng như trong danh sách, hoặc '' nếu không nhận ra
 */
export function guessProvince(address, provinces = PROVINCES) {
  const s = ' ' + plain(address) + ' ';
  if (s.trim() === '') return '';
  const cands = provinces.map((p) => ({ p, k: provKey(p) }));
  Object.entries(ALIASES).forEach(([k, p]) => { if (provinces.includes(p)) cands.push({ p, k }); });
  let best = '', at = -1;
  for (const c of cands) {
    if (!c.k) continue;
    const i = s.lastIndexOf(' ' + c.k + ' ');
    if (i > at || (i === at && i > -1 && c.k.length > provKey(best).length)) { at = i; best = c.p; }
  }
  return at > -1 ? best : '';
}

/** Thông tin giao hàng đã lưu (Polome lưu ở localStorage "ship": {name, phone, email, province, address}). Đủ để mua 2 chạm? */
export function isComplete(c, provinces = PROVINCES) {
  return !!(c && String(c.name || '').trim() && phoneOk(c.phone) && String(c.address || '').trim().length >= 10 && provinces.includes(c.province));
}

/**
 * Kiểm tra 3 ô của Mua nhanh. Tỉnh: lấy từ ô chọn nếu có, không thì đoán từ địa chỉ.
 * @returns {{ok:boolean, errors:Object<string,string>, value:{name,phone,address,province,email}, needProvince:boolean}}
 */
export function validateCustomer(input, provinces = PROVINCES) {
  const name = String(input.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const phone = normPhone(input.phone);
  const address = String(input.address ?? '').replace(/\s+/g, ' ').trim().slice(0, 250);
  const email = String(input.email ?? '').trim().slice(0, 120);
  const province = provinces.includes(input.province) ? input.province : guessProvince(address, provinces);
  const errors = {};
  if (!name) errors.name = 'Bạn nhập họ tên người nhận nhé';
  if (!phoneOk(phone)) errors.phone = 'Số điện thoại chưa đúng (10 số, bắt đầu bằng 0)';
  if (address.length < 10) errors.address = 'Bạn ghi rõ số nhà, đường, phường/xã, tỉnh/thành nhé';
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Email chưa đúng';
  const needProvince = !province;
  if (needProvince && !errors.address) errors.province = 'Bạn chọn tỉnh / thành phố nhận hàng';
  return { ok: Object.keys(errors).length === 0, errors, value: { name, phone, address, province, email }, needProvince };
}

/** Một dòng giỏ theo dạng Polome: {id, v (chỉ số phân loại), q}. */
export function cleanItems(items) {
  return (Array.isArray(items) ? items : []).map((x) => ({ id: Number(x && x.id), v: Math.max(0, Math.floor(Number(x && x.v) || 0)), q: Math.floor(Number(x && x.q)) }))
    .filter((x) => Number.isInteger(x.id) && x.id > 0 && x.q >= 1 && x.q <= 99).slice(0, 50);
}

/** Mã đơn tạm phía khách (chống gửi trùng). Dạng "pl-<thời gian base36>-<ngẫu nhiên>", 8–40 ký tự a-z0-9-. */
export function newClientOrderId(rand = Math.random, now = Date.now) {
  let r = ''; for (let i = 0; i < 10; i++) r += Math.floor(rand() * 36).toString(36);
  return `pl-${now().toString(36)}-${r}`;
}
export const clientIdOk = (id) => /^[a-z0-9-]{8,40}$/.test(String(id || ''));

/**
 * Thân request đúng dạng POST /api/orders của Polome ({...ô form, items, coupon}) + clientOrderId để chống trùng.
 * @param {{customer:object, items:Array, payment?:'cod'|'bank', note?:string, coupon?:string, clientOrderId:string, source?:string}} o
 */
export function buildOrderBody(o) {
  const c = o.customer || {};
  return {
    name: c.name || '', phone: normPhone(c.phone), email: c.email || '', province: c.province || '', address: c.address || '',
    note: String(o.note || '').slice(0, 500), payment: o.payment === 'bank' ? 'bank' : 'cod',
    items: cleanItems(o.items), coupon: String(o.coupon || '').toUpperCase().slice(0, 30),
    clientOrderId: o.clientOrderId, source: o.source || 'quick',
  };
}

/** Giá trị lưu lại cho lần sau (cùng khoá "ship" với trang thanh toán của Polome → 2 nơi dùng chung). */
export const shipToSave = (v) => ({ name: v.name, phone: v.phone, email: v.email || '', province: v.province, address: v.address });

/** Định dạng tiền như Polome: 339.000₫ */
export const money = (n) => (Math.round(Number(n) || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '₫';
