// CẤU HÌNH – đọc từ biến môi trường POLOME_PAY_*. Gói này KHÔNG có giá trị bí mật nào (số tài khoản nhận tiền là thông tin công khai
// in trên mã QR), nhưng vẫn để ở biến môi trường để không ghi cứng thông tin riêng của chủ shop vào code.
import { checkBank, bankNameOf, DEFAULT_TRANSFER_FORMAT, DEFAULT_NOTE_MAX, NOTE_HARD_MAX } from '../public/lib/vietqr.js';
import { PROVINCES } from '../public/lib/quick-buy.js';

export const ENV_VARS = {
  BANK_BIN: 'POLOME_PAY_BANK_BIN',               // BIN 6 số của ngân hàng nhận tiền
  BANK_ACCOUNT: 'POLOME_PAY_BANK_ACCOUNT',       // số tài khoản nhận tiền
  BANK_HOLDER: 'POLOME_PAY_BANK_HOLDER',         // tên chủ tài khoản (in hoa không dấu)
  BANK_NAME: 'POLOME_PAY_BANK_NAME',             // tên ngân hàng hiển thị (trống = tự lấy theo BIN)
  TRANSFER_FORMAT: 'POLOME_PAY_TRANSFER_FORMAT', // mẫu nội dung chuyển khoản, mặc định {name}_thanhtoan_{code}
  NOTE_MAX: 'POLOME_PAY_NOTE_MAX',               // độ dài tối đa nội dung chuyển khoản (10–95, mặc định 50)
  HOTLINE: 'POLOME_PAY_HOTLINE',                 // SĐT/Zalo nhận ảnh chụp chuyển khoản
  SHOP_NAME: 'POLOME_PAY_SHOP_NAME',             // tên shop trong câu cảnh báo "chỉ dùng duy nhất số tài khoản này"
  FEATURES: 'POLOME_PAY_FEATURES',               // tính năng bật: quick,bank,reorder,queue (mặc định cả 4)
  QUEUE_MAX_HOURS: 'POLOME_PAY_QUEUE_MAX_HOURS', // đơn mất mạng quá bao nhiêu giờ thì thôi không gửi (mặc định 72)
};

export const ALL_FEATURES = ['quick', 'bank', 'reorder', 'queue'];

export const DEFAULT_CONFIG = Object.freeze({
  features: { quick: true, bank: true, reorder: true, queue: true },
  bank: null,                      // { bin, account, holder, name } – null = ẩn lựa chọn chuyển khoản
  transferFormat: DEFAULT_TRANSFER_FORMAT,
  noteMax: DEFAULT_NOTE_MAX,
  hotline: '',
  shopName: 'Polome',
  queueMaxHours: 72,
  provinces: PROVINCES,
  pendingTimeoutMs: 120_000,       // đơn "đang xử lý" quá 2 phút coi như treo, cho gửi lại
  idemKeepDays: 30,                // giữ bảng chống trùng 30 ngày
  rate: { order: [20, 600_000], lookup: [30, 600_000] }, // [số lần, trong bao nhiêu ms] mỗi IP
});

const num = (v, d, lo, hi) => { const n = Number(v); return Number.isFinite(n) && v !== '' && v != null ? Math.min(hi, Math.max(lo, Math.round(n))) : d; };

/**
 * Gộp cấu hình: mặc định ← biến môi trường ← overrides (bản thử truyền ngân hàng giả qua overrides).
 * @returns {{config:object, warnings:string[]}}
 */
export function loadConfig(env = {}, overrides = {}) {
  const e = (k) => String(env[ENV_VARS[k]] ?? '').trim();
  const warnings = [];
  const featList = e('FEATURES') ? e('FEATURES').split(',').map((s) => s.trim().toLowerCase()) : ALL_FEATURES;
  const features = Object.fromEntries(ALL_FEATURES.map((f) => [f, featList.includes(f)]));
  let bank = null;
  if (e('BANK_BIN') || e('BANK_ACCOUNT')) bank = { bin: e('BANK_BIN'), account: e('BANK_ACCOUNT').replace(/\s/g, ''), holder: e('BANK_HOLDER'), name: e('BANK_NAME') };
  const c = {
    ...DEFAULT_CONFIG,
    features: { ...features, ...(overrides.features || {}) },
    bank: overrides.bank !== undefined ? overrides.bank : bank,
    transferFormat: overrides.transferFormat || e('TRANSFER_FORMAT') || DEFAULT_TRANSFER_FORMAT,
    noteMax: num(overrides.noteMax ?? e('NOTE_MAX'), DEFAULT_NOTE_MAX, 10, NOTE_HARD_MAX),
    hotline: overrides.hotline ?? e('HOTLINE'),
    shopName: overrides.shopName || e('SHOP_NAME') || 'Polome',
    queueMaxHours: num(overrides.queueMaxHours ?? e('QUEUE_MAX_HOURS'), 72, 1, 24 * 14),
  };
  for (const k of ['provinces', 'pendingTimeoutMs', 'idemKeepDays', 'rate']) if (overrides[k] !== undefined) c[k] = overrides[k];
  if (c.bank) {
    const chk = checkBank(c.bank);
    if (!chk.ok) { warnings.push('Tắt chuyển khoản VietQR vì thông tin ngân hàng chưa đúng: ' + chk.errors.join('; ')); c.bank = null; }
    else c.bank = { bin: String(c.bank.bin), account: String(c.bank.account), holder: String(c.bank.holder || '').toUpperCase(), name: c.bank.name || bankNameOf(c.bank.bin) || `Ngân hàng BIN ${c.bank.bin}` };
  }
  if (c.features.bank && !c.bank) { c.features = { ...c.features, bank: false }; if (!warnings.length) warnings.push('Chưa khai báo tài khoản ngân hàng (POLOME_PAY_BANK_BIN, POLOME_PAY_BANK_ACCOUNT): ẩn lựa chọn chuyển khoản, chỉ còn COD.'); }
  return { config: c, warnings };
}

/** Phần cấu hình gửi xuống trình duyệt (không có gì bí mật). */
export function publicConfig(c) {
  return {
    features: c.features,
    bank: c.features.bank && c.bank ? { ...c.bank } : null,
    transferFormat: c.transferFormat, noteMax: c.noteMax, hotline: c.hotline, shopName: c.shopName,
    queueMaxHours: c.queueMaxHours, provinces: c.provinces,
  };
}
