// Địa chỉ 2 cấp như HCK (js/diachi.js, js/app.js addrParse/addrStore/tinhTuDiaChi/tachDiaChi).
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadDiaChi } from '../server/data.js';
import { parseAddress, storeAddress, fullAddress, normalizeAddress, provinceFromText, splitFreeAddress, findProvince, findWard } from '../server/address.js';

const D = loadDiaChi();

test('danh mục sau sáp nhập 2025: 34 tỉnh/thành, 3.321 xã/phường, không trùng tên trong một tỉnh', () => {
  assert.equal(D.length, 34);
  assert.equal(D.reduce((s, p) => s + p.x.length, 0), 3321);
  for (const p of D) assert.equal(new Set(p.x).size, p.x.length, p.t);
  // Trùng đúng 34 tên trong ô select[name=province] của trang /thanh-toan Polome (01/12/2026)
  for (const t of ['TP. Hồ Chí Minh', 'Hà Nội', 'Huế', 'Đắk Lắk', 'Điện Biên', 'Đồng Tháp']) assert.ok(findProvince(D, t), t);
});

test('lưu "Tỉnh|Xã|Số nhà"; đọc được bản cũ 2 phần và địa chỉ gõ tự do', () => {
  const o = { tinh: 'Hà Nội', xa: 'Phường Ba Đình', chiTiet: 'Số 1, ngõ 2 | phố 3' };
  const s = storeAddress(o);
  assert.equal(s, 'Hà Nội|Phường Ba Đình|Số 1, ngõ 2 phố 3', 'ký tự | trong số nhà bị bỏ để không vỡ định dạng');
  assert.deepEqual(parseAddress(s), { tinh: 'Hà Nội', xa: 'Phường Ba Đình', chiTiet: 'Số 1, ngõ 2 phố 3' });
  assert.deepEqual(parseAddress('Hà Nội|12 Lý Thường Kiệt'), { tinh: 'Hà Nội', xa: '', chiTiet: '12 Lý Thường Kiệt' });
  assert.deepEqual(parseAddress('12 Lý Thường Kiệt, Hà Nội'), { tinh: '', xa: '', chiTiet: '12 Lý Thường Kiệt, Hà Nội' });
  assert.equal(fullAddress(s), 'Số 1, ngõ 2 phố 3, Phường Ba Đình, Hà Nội');
});

test('kiểm địa chỉ: tỉnh và xã phải có trong danh mục, xã phải thuộc tỉnh; gõ không dấu vẫn ra tên chuẩn', () => {
  const ok = normalizeAddress(D, { province: 'ha noi', ward: 'ba dinh', address: '  Số 1   Hoàng Diệu ' });
  assert.equal(ok.ok, true);
  assert.equal(ok.tinh, 'Hà Nội'); assert.equal(ok.xa, 'Phường Ba Đình'); assert.equal(ok.chiTiet, 'Số 1 Hoàng Diệu');
  assert.equal(ok.stored, 'Hà Nội|Phường Ba Đình|Số 1 Hoàng Diệu');
  assert.equal(normalizeAddress(D, { province: 'Sao Hỏa', ward: 'x', address: 'abc' }).field, 'province');
  const sai = normalizeAddress(D, { province: 'TP. Hồ Chí Minh', ward: 'Phường Ba Đình', address: '1 Lê Lợi' });
  assert.equal(sai.ok, false); assert.equal(sai.field, 'ward'); assert.match(sai.msg, /không thuộc TP\. Hồ Chí Minh/);
  assert.equal(normalizeAddress(D, { province: 'Hà Nội', ward: '', address: '1 Lê Lợi' }).field, 'ward', 'mặc định bắt chọn xã');
  assert.equal(normalizeAddress(D, { province: 'Hà Nội', ward: '', address: '1 Lê Lợi' }, { requireWard: false }).ok, true);
  assert.equal(normalizeAddress(D, { province: 'Hà Nội', ward: 'Phường Ba Đình', address: ' ' }).field, 'address');
  const p = findProvince(D, 'Đà Nẵng'); assert.equal(findWard(p, p.x[0]), p.x[0]);
});

test('đoán tỉnh từ địa chỉ gõ tự do (HN, Sài Gòn, tên đủ) và tách địa chỉ một dòng', () => {
  assert.equal(provinceFromText(D, 'Hà Nội|Phường Ba Đình|1 Hoàng Diệu'), 'Hà Nội');
  assert.equal(provinceFromText(D, '12 ngõ 5, Cầu Giấy, HN'), 'Hà Nội');
  assert.equal(provinceFromText(D, '45 Lê Lợi, quận 1, Sài Gòn'), 'TP. Hồ Chí Minh');
  assert.equal(provinceFromText(D, 'Thôn 3, xã Ea Kar, Đắk Lắk'), 'Đắk Lắk');
  assert.equal(provinceFromText(D, 'không rõ'), '');
  const t = splitFreeAddress(D, 'Số 1 Hoàng Diệu, Phường Ba Đình, Hà Nội');
  assert.deepEqual(t, { tinh: 'Hà Nội', xa: 'Phường Ba Đình', chiTiet: 'Số 1 Hoàng Diệu' });
  assert.equal(splitFreeAddress(D, 'chỉ một phần'), null);
});
