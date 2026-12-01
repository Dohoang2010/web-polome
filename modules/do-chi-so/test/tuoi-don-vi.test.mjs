/* Tuổi (ngày sinh, cuối tháng, năm nhuận, sinh nhật) và đơn vị nhập (cm/kg, dấu phẩy, gõ nhầm mét/gam) */
import test from 'node:test';
import assert from 'node:assert/strict';
import { napModule } from './nap.mjs';

const { tinh: T } = napModule();

test('số ngày và tháng tuổi theo WHO (ngày / 30,4375)', () => {
  assert.equal(T.soNgay('2025-12-01', '2026-12-01'), 365);
  assert.equal(T.soNgay('2024-02-29', '2025-03-01'), 366);
  assert.equal(T.soNgay('2026-12-01', '2026-12-01'), 0);
  assert.ok(Math.abs(T.thangTuoi('2021-12-01', '2026-12-01') - 1826 / 30.4375) < 1e-9);
});

test('tuổi bằng chữ: ngày tuổi, tháng, năm', () => {
  assert.equal(T.tuoiChu('2026-12-01', '2026-12-01'), '0 ngày tuổi');
  assert.equal(T.tuoiChu('2026-11-10', '2026-12-01'), '21 ngày tuổi');
  assert.equal(T.tuoiChu('2025-12-01', '2026-12-01'), '12 tháng');
  assert.equal(T.tuoiChu('2024-12-15', '2026-12-01'), '23 tháng');
  assert.equal(T.tuoiChu('2024-09-01', '2026-12-01'), '2 tuổi 3 tháng');
  assert.equal(T.tuoiChu('2016-12-01', '2026-12-01'), '10 tuổi');
});

test('cuối tháng: sinh 31/1 thì 28/2 chưa tròn 1 tháng, 1/3 mới tròn', () => {
  assert.equal(T.tuoiChu('2026-01-31', '2026-02-28'), '28 ngày tuổi');
  assert.equal(T.tuoiChu('2026-01-31', '2026-03-01'), '1 tháng');
  assert.equal(T.thangTron('2026-01-31', '2026-03-30'), 1);
  assert.equal(T.thangTron('2026-01-31', '2026-03-31'), 2);
});

test('năm nhuận: sinh 29/2', () => {
  assert.equal(T.tuoiChu('2024-02-29', '2025-02-28'), '11 tháng');
  assert.equal(T.tuoiChu('2024-02-29', '2025-03-01'), '12 tháng');
  assert.equal(T.tuoiChu('2024-02-29', '2026-03-01'), '2 tuổi');
});

test('SỬA: đúng ngày sinh nhật 1 tuổi đã vào nhóm 1–3 tuổi', () => {
  const hs = { sex: 2, dob: '2025-12-01', log: [{ d: '2026-12-01', h: 74, w: 8.9 }] };
  const k = T.danhGia(hs, hs.log[0]);
  assert.ok(k.thang < 12, 'tháng WHO vẫn là 11,99 (dùng cho z-score)');
  assert.equal(k.thangTron, 12);
  assert.equal(k.giaiDoan, '1-3y');
  assert.equal(T.giaiDoan(5.9), '0-6m');
  assert.equal(T.giaiDoan(6), '6-12m');
  assert.equal(T.giaiDoan(143), '6-12y');
  assert.equal(T.giaiDoan(144), '12-18y');
});

test('bé mới sinh hôm nay vẫn tính được', () => {
  const k = T.phanTich({ sex: 1, h: 49.9, w: 3.3, ngayTuoi: 0 });
  assert.equal(k.chiSo.wfa.label, 'Bình thường');
  assert.ok(Math.abs(k.chiSo.hfa.z) < 0.01);
});

test('đọc số mẹ gõ: dấu phẩy, dấu chấm, khoảng trắng, chữ đơn vị', () => {
  assert.equal(T.docSo('82,5'), 82.5);
  assert.equal(T.docSo('82.5'), 82.5);
  assert.equal(T.docSo(' 11,2 kg '), 11.2);
  assert.equal(T.docSo('105cm'), 105);
  assert.ok(Number.isNaN(T.docSo('')));
  assert.ok(Number.isNaN(T.docSo('abc')));
  assert.ok(Number.isNaN(T.docSo('-5')));
});

const NAY = '2026-12-01';
const hopLe = { sex: '1', dob: '2024-06-15', h: '88,5', w: '12,4' };

test('dữ liệu hợp lệ thì không có lỗi', () => {
  const kt = T.kiemTraNhap(hopLe, NAY);
  assert.deepEqual(Object.keys(kt.loi), []);
  assert.equal(kt.h, 88.5);
  assert.equal(kt.w, 12.4);
  assert.equal(kt.sex, 1);
});

test('ngày sinh: thiếu, sai lịch, sau hôm nay, quá 19 tuổi', () => {
  assert.equal(T.kiemTraNhap({ ...hopLe, dob: '' }, NAY).loi.dob, 'Mẹ nhập ngày sinh của bé');
  assert.equal(T.kiemTraNhap({ ...hopLe, dob: '2025-02-30' }, NAY).loi.dob, 'Mẹ nhập ngày sinh của bé');
  assert.equal(T.kiemTraNhap({ ...hopLe, dob: '2026-12-02' }, NAY).loi.dob, 'Ngày sinh không được sau hôm nay');
  assert.equal(T.kiemTraNhap({ ...hopLe, dob: '2007-11-01' }, NAY).loi.dob, 'Công cụ hỗ trợ bé từ 0 đến 19 tuổi');
  assert.equal(T.kiemTraNhap({ ...hopLe, dob: '2008-01-01' }, NAY).loi.dob, undefined);
  assert.equal(T.kiemTraNhap({ ...hopLe, dob: NAY }, NAY).loi.dob, undefined);
});

test('giới tính bắt buộc', () => {
  assert.equal(T.kiemTraNhap({ ...hopLe, sex: '' }, NAY).loi.sex, 'Mẹ chọn giới tính của bé');
  assert.equal(T.kiemTraNhap({ ...hopLe, sex: '3' }, NAY).loi.sex, 'Mẹ chọn giới tính của bé');
});

test('đơn vị: gõ nhầm mét hoặc gam thì gợi ý đổi, ngoài khoảng thì báo khoảng', () => {
  assert.equal(T.kiemTraNhap({ ...hopLe, h: '0,85' }, NAY).loi.h, 'Chiều cao nhập theo cm: 0,85 m là 85 cm');
  assert.equal(T.kiemTraNhap({ ...hopLe, h: '1.05' }, NAY).loi.h, 'Chiều cao nhập theo cm: 1,05 m là 105 cm');
  assert.equal(T.kiemTraNhap({ ...hopLe, h: '250' }, NAY).loi.h, 'Chiều cao từ 40 đến 200 cm');
  assert.equal(T.kiemTraNhap({ ...hopLe, h: '' }, NAY).loi.h, 'Chiều cao từ 40 đến 200 cm');
  assert.equal(T.kiemTraNhap({ ...hopLe, w: '9500' }, NAY).loi.w, 'Cân nặng nhập theo kg: 9.500 g là 9,5 kg');
  assert.equal(T.kiemTraNhap({ ...hopLe, w: '0,9' }, NAY).loi.w, 'Cân nặng từ 1,5 đến 150 kg');
  assert.equal(T.kiemTraNhap({ ...hopLe, w: '151' }, NAY).loi.w, 'Cân nặng từ 1,5 đến 150 kg');
  assert.equal(T.kiemTraNhap({ ...hopLe, h: '40', w: '1,5' }, NAY).loi.h, undefined);
});

test('số đo rất khác chuẩn (|z| > 5): hỏi lại mẹ một lần', () => {
  const k = T.phanTich({ sex: 1, h: 120, w: 10, ngayTuoi: 365 }); // 12 tháng mà cao 120 cm
  assert.match(T.soDoBatThuong(k).h, /rất khác chuẩn/);
  assert.deepEqual(Object.keys(T.soDoBatThuong(T.phanTich({ sex: 1, h: 75, w: 9.5, ngayTuoi: 365 }))), []);
});
