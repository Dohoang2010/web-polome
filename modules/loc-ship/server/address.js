// ĐỊA CHỈ 2 CẤP: tỉnh/thành → xã/phường/đặc khu (sau sáp nhập 2025: 34 tỉnh, 3.321 xã).
// Cách làm giống HCK (js/app.js: addrParse, addrStore, addrFull, tinhTuDiaChi, tachDiaChi; dữ liệu js/diachi.js).
// Lưu một chuỗi "Tỉnh|Xã|Số nhà, đường". Bản cũ "Tỉnh|Số nhà, đường" và địa chỉ gõ tự do vẫn đọc được.
// Hàm thuần: danh mục địa chỉ được truyền vào (xem loadDiaChi trong data.js), không đọc file ở đây.

/** Bỏ dấu, in hoa, gom khoảng trắng (như HCK stripVN). */
export const stripVN = (str) => String(str || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .replace(/[^A-Za-z0-9 _-]/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase();
/** Khoá so sánh tên tỉnh/xã: bỏ dấu và bỏ tiền tố TP / Thành phố / Tỉnh (như HCK vnKey). */
export const vnKey = (s) => stripVN(s).replace(/^(TP|THANH PHO|TINH) /, '');
/** Khoá so sánh tên xã: bỏ thêm tiền tố Phường / Xã / Đặc khu để "ba dinh" khớp "Phường Ba Đình". */
const xaKey = (s) => vnKey(s).replace(/^(PHUONG|XA|DAC KHU|THI TRAN) /, '');

const clean = (s, n) => String(s ?? '').replace(/[|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

/** "Tỉnh|Xã|Số nhà" → { tinh, xa, chiTiet }. 2 phần = bản cũ (không có xã). 1 phần = gõ tự do. */
export function parseAddress(a) {
  const parts = String(a || '').split('|').map((x) => x.trim());
  if (parts.length >= 3) return { tinh: parts[0], xa: parts[1], chiTiet: parts.slice(2).join(', ') };
  if (parts.length === 2) return { tinh: parts[0], xa: '', chiTiet: parts[1] };
  return { tinh: '', xa: '', chiTiet: parts[0] || '' };
}
/** { tinh, xa, chiTiet } → "Tỉnh|Xã|Số nhà" (bỏ ký tự | trong từng phần để không vỡ định dạng). */
export const storeAddress = (o) => [clean(o.tinh, 60), clean(o.xa, 80), clean(o.chiTiet, 200)].join('|');
/** Địa chỉ đọc cho người: "Số nhà, Xã, Tỉnh". Nhận object hoặc chuỗi đã lưu. */
export function fullAddress(o) {
  const a = typeof o === 'string' ? parseAddress(o) : (o || {});
  return [a.chiTiet, a.xa, a.tinh].map((x) => String(x || '').trim()).filter(Boolean).join(', ');
}

/** Tìm tỉnh theo tên (chấp nhận không dấu, "TP. Hồ Chí Minh" = "Hồ Chí Minh"). Trả bản ghi { t, x } hoặc null. */
export function findProvince(diaChi, name) {
  const k = vnKey(name); if (!k) return null;
  return diaChi.find((p) => vnKey(p.t) === k) || null;
}
/** Tìm xã trong một tỉnh (không dấu, có/không tiền tố "Phường/Xã"). Trả tên chuẩn hoặc ''. */
export function findWard(province, name) {
  if (!province || !name) return '';
  const k = vnKey(name), k2 = xaKey(name);
  return province.x.find((x) => vnKey(x) === k) || province.x.find((x) => xaKey(x) === k2) || '';
}

/**
 * Kiểm tra địa chỉ khách gửi lên (trang thanh toán, tài khoản) và trả về dạng chuẩn.
 * @param {Array<{t:string,x:string[]}>} diaChi danh mục 34 tỉnh
 * @param {{province?:string, ward?:string, address?:string, tinh?:string, xa?:string, chiTiet?:string}} input
 * @param {{requireWard?: boolean}} [opt] requireWard mặc định true (Polome mới, khách chọn xã từ danh sách)
 * @returns {{ok:true, tinh, xa, chiTiet, stored, full} | {ok:false, field:string, msg:string}}
 */
export function normalizeAddress(diaChi, input = {}, opt = {}) {
  const requireWard = opt.requireWard !== false;
  const p = findProvince(diaChi, input.province ?? input.tinh);
  if (!p) return { ok: false, field: 'province', msg: 'Vui lòng chọn tỉnh / thành phố' };
  const rawXa = clean(input.ward ?? input.xa, 80);
  const xa = findWard(p, rawXa);
  if (rawXa && !xa) return { ok: false, field: 'ward', msg: `Phường/xã "${rawXa}" không thuộc ${p.t}. Vui lòng chọn lại.` };
  if (!xa && requireWard) return { ok: false, field: 'ward', msg: 'Vui lòng chọn phường / xã' };
  const chiTiet = clean(input.address ?? input.chiTiet, 200);
  if (chiTiet.length < 2) return { ok: false, field: 'address', msg: 'Vui lòng nhập số nhà, tên đường' };
  const o = { tinh: p.t, xa, chiTiet };
  return { ok: true, ...o, stored: storeAddress(o), full: fullAddress(o) };
}

/**
 * Đoán tỉnh từ địa chỉ: dạng đã lưu "Tỉnh|…" hoặc gõ tự do (như HCK tinhTuDiaChi). Không nhận ra → ''.
 * Hiểu thêm viết tắt HN / Hà Nội, HCM / Sài Gòn / SG.
 */
export function provinceFromText(diaChi, addr) {
  if (!addr) return '';
  const a = parseAddress(addr);
  if (a.tinh && String(addr).includes('|')) { const p = findProvince(diaChi, a.tinh); return p ? p.t : a.tinh; }
  const s = ' ' + stripVN(addr) + ' ';
  const hit = diaChi.find((p) => s.includes(' ' + vnKey(p.t) + ' '));
  if (hit) return hit.t;
  return / (HN|HA NOI) /.test(s) ? 'Hà Nội' : / (HCM|SAI GON|SG) /.test(s) ? 'TP. Hồ Chí Minh' : '';
}

/**
 * Tách địa chỉ một dòng "Số 1 Lê Lợi, Phường Ngô Quyền, Hải Phòng" thành { tinh, xa, chiTiet } (như HCK tachDiaChi).
 * Dùng khi nhập địa chỉ cũ (đơn cũ, hồ sơ khách cũ) để ô chọn tỉnh/xã tự chọn đúng. Không nhận ra tỉnh → null.
 */
export function splitFreeAddress(diaChi, text) {
  const parts = String(text || '').split(',').map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const tinh = provinceFromText(diaChi, parts.at(-1)); if (!tinh) return null;
  const p = findProvince(diaChi, tinh);
  let xa = '', rest = parts.slice(0, -1);
  if (rest.length >= 2 || (rest.length === 1 && p && findWard(p, rest[0]))) {
    const raw = rest.at(-1); xa = findWard(p, raw) || raw; rest = rest.slice(0, -1);
  }
  return { tinh, xa, chiTiet: rest.join(', ') };
}
