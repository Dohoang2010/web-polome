// VietQR – mã QR chuyển khoản chuẩn NAPAS (dựa trên EMVCo Merchant-Presented Mode, CRC-16/CCITT-FALSE).
// Logic thuần, không I/O. Trình duyệt import file này như ES module, máy chủ và bài kiểm thử cũng import y hệt.
//
// Chuyển từ shop cũ (HCK js/app.js: stripVN, tlv, crc16, vietqrPayload, transferInfo). Giữ nguyên cách dựng chuỗi,
// sửa 2 lỗi biên của bản cũ:
//   1. Nội dung chuyển khoản dài (tên khách dài) làm trường 62 vượt 99 ký tự → độ dài thành 3 chữ số, mã QR hỏng.
//      Bản này giới hạn độ dài nội dung (mặc định 50) và cắt tên khách trước, KHÔNG BAO GIỜ cắt mã đơn.
//   2. Mẫu nội dung do chủ shop gõ có dấu tiếng Việt → CRC tính sai. Bản này bỏ dấu cả mẫu, và từ chối ký tự ngoài ASCII.

export const NAPAS_GUID = 'A000000727';
export const SERVICE_TO_ACCOUNT = 'QRIBFTTA';
export const DEFAULT_TRANSFER_FORMAT = '{name}_thanhtoan_{code}';
export const DEFAULT_NOTE_MAX = 50;
export const NOTE_HARD_MAX = 95; // 62 = "08" + 2 số độ dài + nội dung ≤ 99 ký tự

/** BIN NAPAS các ngân hàng hay dùng (danh sách trong README shop cũ). Ngân hàng khác: tra trên app ngân hàng hoặc vietqr.io. */
export const BANKS = [
  { bin: '970436', name: 'Vietcombank' },
  { bin: '970407', name: 'Techcombank' },
  { bin: '970422', name: 'MB Bank' },
  { bin: '970415', name: 'VietinBank' },
  { bin: '970405', name: 'Agribank' },
  { bin: '970416', name: 'ACB' },
  { bin: '970423', name: 'TPBank' },
  { bin: '970432', name: 'VPBank' },
];
export const bankNameOf = (bin) => (BANKS.find((b) => b.bin === String(bin)) || {}).name || '';

/** Bỏ dấu, giữ chữ hoa/thường. Chỉ còn A-Z a-z 0-9, cách, gạch dưới, gạch ngang. */
export function asciiText(str) {
  return String(str ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 _-]/g, ' ').replace(/\s+/g, ' ').trim();
}
/** Như HCK: bỏ dấu rồi viết hoa ("Nguyễn Thị Mai" → "NGUYEN THI MAI"). */
export const stripVN = (str) => asciiText(str).toUpperCase();

/** Một trường EMVCo: mã 2 số + độ dài 2 số + giá trị. Chỉ nhận ASCII in được, tối đa 99 ký tự. */
export function tlv(id, value) {
  const v = String(value);
  if (/[^\x20-\x7E]/.test(v)) throw new RangeError(`Trường ${id} có ký tự ngoài ASCII`);
  if (v.length > 99) throw new RangeError(`Trường ${id} dài ${v.length} ký tự (tối đa 99)`);
  return id + String(v.length).padStart(2, '0') + v;
}

/** CRC-16/CCITT-FALSE (đa thức 0x1021, khởi đầu 0xFFFF), trả 4 ký tự hex in hoa. Giữ nguyên thuật toán HCK. */
export function crc16(str) {
  let crc = 0xFFFF;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
    crc &= 0xFFFF;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Kiểm tra thông tin tài khoản nhận tiền. Trả { ok, errors[] }. */
export function checkBank(bank) {
  const b = bank || {}; const errors = [];
  if (!/^\d{6}$/.test(String(b.bin || ''))) errors.push('BIN ngân hàng phải là 6 chữ số (VD Vietcombank 970436)');
  if (!/^[0-9A-Za-z]{4,19}$/.test(String(b.account || ''))) errors.push('Số tài khoản chỉ gồm chữ số/chữ cái, 4–19 ký tự');
  return { ok: errors.length === 0, errors };
}

/**
 * Chuỗi VietQR chuyển khoản tới số tài khoản (dịch vụ QRIBFTTA).
 * @param {{bin:string, account:string, amount?:number, info?:string, mcc?:string|null}} o
 *   amount > 0 → mã động (010212) có số tiền; không có → mã tĩnh (010211).
 *   mcc mặc định '0000' như HCK; null = bỏ trường 52.
 */
export function vietqrPayload({ bin, account, amount, info, mcc = '0000' }) {
  const chk = checkBank({ bin, account });
  if (!chk.ok) throw new RangeError(chk.errors.join('; '));
  const amt = amount == null || amount === '' ? 0 : Math.round(Number(amount));
  if (!Number.isFinite(amt) || amt < 0 || amt > 9_999_999_999_999) throw new RangeError('Số tiền không hợp lệ');
  const acc = tlv('00', NAPAS_GUID) + tlv('01', tlv('00', bin) + tlv('01', account)) + tlv('02', SERVICE_TO_ACCOUNT);
  let p = tlv('00', '01') + tlv('01', amt ? '12' : '11') + tlv('38', acc) + (mcc ? tlv('52', mcc) : '') + tlv('53', '704');
  if (amt) p += tlv('54', String(amt));
  p += tlv('58', 'VN');
  if (info) p += tlv('62', tlv('08', String(info).slice(0, NOTE_HARD_MAX)));
  p += '6304';
  return p + crc16(p);
}

/** Tách chuỗi TLV một cấp thành { mã: giá trị }. Ném lỗi khi chuỗi hỏng. */
export function parseTlv(s) {
  const out = {}; let i = 0; const str = String(s);
  while (i < str.length) {
    const id = str.slice(i, i + 2), len = Number(str.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(str.slice(i + 2, i + 4)) || i + 4 + len > str.length) throw new RangeError(`TLV hỏng ở vị trí ${i}`);
    out[id] = str.slice(i + 4, i + 4 + len); i += 4 + len;
  }
  return out;
}
/** Chuỗi có CRC đúng không. */
export const verifyPayload = (s) => typeof s === 'string' && s.length > 8 && s.slice(-8, -4) === '6304' && crc16(s.slice(0, -4)) === s.slice(-4);

/** Đọc lại các ý chính của một chuỗi VietQR (dùng cho kiểm thử và màn hình đối soát). */
export function readPayload(s) {
  const top = parseTlv(s); const acc = parseTlv(top['38'] || ''); const ben = parseTlv(acc['01'] || '');
  const add = top['62'] ? parseTlv(top['62']) : {};
  return { dynamic: top['01'] === '12', guid: acc['00'], bin: ben['00'], account: ben['01'], service: acc['02'],
    amount: top['54'] ? Number(top['54']) : 0, currency: top['53'], country: top['58'], info: add['08'] || '', crcOk: verifyPayload(s) };
}

/**
 * Nội dung chuyển khoản cho một đơn, theo mẫu của shop (mặc định HCK: {name}_thanhtoan_{code}).
 * Tên khách bỏ dấu viết hoa; thiếu tên thì "KHACH". Quá dài thì cắt tên trước, hết chỗ thì bỏ hẳn tên; mã đơn giữ nguyên.
 * @param {{name?:string, code:string}} order
 * @param {{format?:string, max?:number}} [opt]
 */
export function transferInfo(order, opt = {}) {
  const max = Math.max(10, Math.min(NOTE_HARD_MAX, Number(opt.max) || DEFAULT_NOTE_MAX));
  // Giữ {name}/{code} khi bỏ dấu mẫu: đổi tạm sang chữ ASCII đặc biệt rồi thay một lượt.
  const fmt = asciiText(String(opt.format || DEFAULT_TRANSFER_FORMAT).replace(/\{name\}/g, 'QQNAMEQQ').replace(/\{code\}/g, 'QQCODEQQ'));
  const code = stripVN(order && order.code).replace(/ /g, '');
  const name = stripVN(order && order.name) || 'KHACH';
  const build = (n) => fmt.replace(/QQ(NAME|CODE)QQ/g, (_, k) => (k === 'NAME' ? n : code)).replace(/\s+/g, ' ').trim();
  let out = build(name);
  if (out.length <= max) return out;
  const room = max - build('').length;
  if (room >= 3) return build(name.slice(0, room).trim());
  out = build('').replace(/^[ _-]+|[ _-]+$/g, '').replace(/([ _-]){2,}/g, '$1');
  return out.length <= max ? out : code.slice(0, max);
}
