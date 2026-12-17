// Luật phí ship lấy từ HCK (README "Phí vận chuyển", js/app.js ghnQuote/shipFee, tools/kiem-thu/gia-gio-hang.test.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SHIP_CONFIG, normalizeShipConfig, configFromEnv } from '../server/config.js';
import { quoteShipping, orderGrams, carrierFee, zoneOf, canExpress, shipText, standardFee, volumeGrams } from '../server/ship.js';

const cfg = normalizeShipConfig({}, DEFAULT_SHIP_CONFIG);
const line = (grams, qty = 1, extra = {}) => ({ grams, qty, price: 100000, basePrice: 100000, ...extra });
const q = (o) => quoteShipping(cfg, { subtotal: 200000, method: 'standard', ...o });

test('vùng giao: Hà Nội nội tỉnh, miền Bắc nội vùng, còn lại liên vùng (không phân biệt dấu, tiền tố TP.)', () => {
  assert.equal(zoneOf(cfg, 'Hà Nội'), 'noiTinh');
  assert.equal(zoneOf(cfg, 'ha noi'), 'noiTinh');
  assert.equal(zoneOf(cfg, 'Hải Phòng'), 'noiVung');
  assert.equal(zoneOf(cfg, 'TP. Hồ Chí Minh'), 'lienVung');
  assert.equal(zoneOf(cfg, 'Đà Nẵng'), 'lienVung');
});

test('Hà Nội: thu cố định 30.000đ dù đơn nặng', () => {
  const r = q({ province: 'Hà Nội', lines: [line(10000)] });
  assert.equal(r.fee, 30000); assert.equal(r.reason, 'noi-tinh-co-dinh'); assert.equal(r.zone, 'noiTinh');
});

test('tỉnh khác: theo bảng giá hãng nhưng không thấp hơn 30.000đ', () => {
  // Hải Phòng 1,1kg: bảng giá 18.000đ < 30.000đ → 30.000đ
  assert.equal(q({ province: 'Hải Phòng', lines: [line(1000)] }).fee, 30000);
  // Hải Phòng 4,1kg: 18.000 + 4×3.500 (tới 4kg) + 1×5.000 (từ 4kg) = 37.000đ
  assert.equal(carrierFee(cfg, 'noiVung', 4100), 37000);
  assert.equal(q({ province: 'Hải Phòng', lines: [line(4000)] }).fee, 37000);
  // TP.HCM 5,1kg: 19.000 + 4×3.500 + 3×5.000 = 48.000đ
  const r = q({ province: 'TP. Hồ Chí Minh', lines: [line(1000, 5)] });
  assert.equal(r.grams, 5100); assert.equal(r.fee, 48000); assert.equal(r.zoneLabel, 'Liên vùng');
  assert.match(r.note, /^GHN · Liên vùng · 5,1kg$/);
});

test('freeship: tiền hàng SAU giảm giá đủ mức thì miễn phí; thiếu 1đ vẫn tính phí', () => {
  assert.equal(q({ province: 'Đà Nẵng', subtotal: cfg.freeshipFrom, lines: [line(1000)] }).fee, 0);
  const thieu = q({ province: 'Đà Nẵng', subtotal: cfg.freeshipFrom - 1, lines: [line(1000)] });
  assert.ok(thieu.fee >= 30000); assert.equal(thieu.missingToFree, 1);
  const ma = q({ province: 'Đà Nẵng', freeshipCoupon: true, lines: [line(1000)] });
  assert.equal(ma.fee, 0); assert.equal(ma.reason, 'ma-freeship');
});

test('freeshipFrom = 0 nghĩa là tắt freeship', () => {
  const c = normalizeShipConfig({ freeshipFrom: 0 }, cfg);
  const r = quoteShipping(c, { province: 'Hà Nội', subtotal: 9e6, lines: [line(500)] });
  assert.equal(r.fee, 30000); assert.equal(r.missingToFree, 0);
});

test('hoả tốc: chỉ Hà Nội, phí cố định, không được freeship; tỉnh khác tự chuyển về tiêu chuẩn', () => {
  assert.equal(canExpress(cfg, 'Hà Nội'), true);
  assert.equal(canExpress(cfg, 'Hải Phòng'), false);
  const hn = q({ province: 'Hà Nội', method: 'express', subtotal: 5e6, lines: [line(500)] });
  assert.equal(hn.fee, 35000); assert.equal(hn.method, 'express');
  const hcm = q({ province: 'TP. Hồ Chí Minh', method: 'express', lines: [line(500)] });
  assert.equal(hcm.method, 'standard'); assert.equal(hcm.fee, 30000); assert.match(hcm.msg, /Chưa có giao hoả tốc tại TP\. Hồ Chí Minh/);
  const ma = q({ province: 'Hà Nội', method: 'express', freeshipCoupon: true, lines: [line(500)] });
  assert.equal(ma.fee, 35000, 'mã freeship không áp cho hoả tốc');
  const tat = quoteShipping(normalizeShipConfig({ express: { enabled: false } }, cfg), { province: 'Hà Nội', method: 'express', subtotal: 1, lines: [line(1)] });
  assert.equal(tat.method, 'standard'); assert.equal(tat.expressAvailable, false);
});

test('chưa chọn tỉnh: phí = null, hiện "từ 30.000₫ · theo địa chỉ"; giỏ trống = 0', () => {
  const r = q({ province: '', lines: [line(500)] });
  assert.equal(r.fee, null); assert.equal(r.shipFrom, 30000);
  assert.equal(shipText(r), 'từ 30.000₫ · theo địa chỉ');
  assert.equal(q({ province: 'Hà Nội', subtotal: 0, lines: [] }).fee, 0);
  assert.equal(shipText({ fee: 0 }), 'Miễn phí');
  assert.equal(shipText({ fee: 30000 }), '30.000₫');
});

test('cân nặng: theo sản phẩm → theo danh mục → 500g; phân loại đắt hơn quy đổi theo giá; cộng 100g đóng gói', () => {
  assert.equal(orderGrams(cfg, []), 0);
  assert.equal(orderGrams(cfg, [line(1000, 1, { price: 200000 })]), 2100, '2 hộp ≈ 2 lần');
  assert.equal(orderGrams(cfg, [line(1000, 1, { price: 10000 })]), 600, 'hệ số tối thiểu 0,5');
  assert.equal(orderGrams(cfg, [{ qty: 2, category: 'sua' }]), 2100);
  assert.equal(orderGrams(cfg, [{ qty: 1, category: 'khong-co' }]), 600);
  assert.equal(standardFee(cfg, 'Hà Nội', [{ qty: 1, category: 'sua' }]).grams, 1100);
});

test('cấu hình: số sai lấy giá trị gốc, chặn biên; biến môi trường POLOME_SHIP_* đè mặc định', () => {
  const c = normalizeShipConfig({ freeshipFrom: 'abc', minFee: -5, homeFixedFee: 25000, express: { fee: '40000' }, rates: { lienVung: { base: 21000 } } }, cfg);
  assert.equal(c.freeshipFrom, cfg.freeshipFrom); assert.equal(c.minFee, 0); assert.equal(c.homeFixedFee, 25000);
  assert.equal(c.express.fee, 40000); assert.equal(c.rates.lienVung.base, 21000); assert.equal(c.rates.lienVung.per500, 3500);
  const e = normalizeShipConfig(configFromEnv({ POLOME_SHIP_FREESHIP_FROM: '3000000', POLOME_SHIP_EXPRESS_PROVINCES: 'Hà Nội, TP. Hồ Chí Minh', POLOME_SHIP_HANOI_FEE: '' }), cfg);
  assert.equal(e.freeshipFrom, 3000000); assert.deepEqual(e.express.provinces, ['Hà Nội', 'TP. Hồ Chí Minh']); assert.equal(e.homeFixedFee, 30000);
  assert.equal(DEFAULT_SHIP_CONFIG.homeFixedFee, 30000); assert.equal(DEFAULT_SHIP_CONFIG.minFee, 30000); assert.equal(DEFAULT_SHIP_CONFIG.express.fee, 35000);
});

test('như Nhanh.vn (Polome 17/12/2026): Hà Nội cũng theo cân, tối thiểu 30k, cân quy đổi theo kích thước', () => {
  const cfg = normalizeShipConfig({ freeshipFrom: 0, homeFixedFee: 0, minFee: 30000 });
  // 60×40×30 cm ÷ 5000 = 14,4 kg quy đổi > 1 kg cân thật
  assert.equal(Math.round(volumeGrams(cfg, { dai: 60, rong: 40, cao: 30 })), 14400);
  assert.equal(volumeGrams(cfg, { dai: 60, rong: 40 }), 0, 'thiếu một chiều → chỉ cân thật');
  const nho = quoteShipping(cfg, { province: 'Hà Nội', subtotal: 50000, lines: [{ qty: 1, grams: 200 }] });
  assert.equal(nho.fee, 30000, 'đơn nhỏ Hà Nội 30k');
  const nang = quoteShipping(cfg, { province: 'Hà Nội', subtotal: 2000000, lines: [{ qty: 1, grams: 1000, dai: 60, rong: 40, cao: 30 }] });
  assert.equal(nang.grams, 14500, 'cân tính phí = cân quy đổi + 100g đóng gói');
  assert.equal(nang.fee, carrierFee(cfg, 'noiTinh', 14500));
  assert.ok(nang.fee > 30000 && !nang.free, 'thùng to tính thêm, không freeship dù đơn 2tr');
});
