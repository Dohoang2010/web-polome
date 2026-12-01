/* Đối chiếu phép tính với số WHO đã công bố (bảng "Simplified field tables", làm tròn 0,1):
   - Cân nặng/tuổi 0–5 tuổi và chiều dài/tuổi 0–2 tuổi: WHO Child Growth Standards 2006 (cdn.who.int, sft-wfa-*-z-0-5.pdf, sft_lhfa_*_z_0_2.pdf)
   - BMI/tuổi 5–19 tuổi: WHO Growth Reference 2007 (sft-bmifa-*-z-5-19years.pdf)
   Cột: −3SD, −2SD, −1SD, trung vị, +1SD, +2SD, +3SD. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { napModule } from './nap.mjs';

const { tinh: T } = napModule();
const Z = [-3, -2, -1, 0, 1, 2, 3];
const motSo = (x) => Math.round(x * 10) / 10;
const soSanh = (ind, sex, thang, mong) => {
  const lms = T.lmsAt(ind, sex, thang);
  assert.ok(lms, `có LMS cho ${ind} ${sex} ${thang} tháng`);
  assert.deepEqual(Z.map((z) => motSo(T.giaTriTaiZ(z, lms))), mong, `${ind} giới ${sex} ${thang} tháng`);
};

test('cân nặng theo tuổi, 12 tháng: khớp bảng WHO 2006', () => {
  soSanh('wfa', 1, 12, [6.9, 7.7, 8.6, 9.6, 10.8, 12.0, 13.3]); // bé trai
  soSanh('wfa', 2, 12, [6.3, 7.0, 7.9, 8.9, 10.1, 11.5, 13.1]); // bé gái
});

test('chiều dài theo tuổi, 12 tháng: khớp bảng WHO 2006', () => {
  soSanh('hfa', 1, 12, [68.6, 71.0, 73.4, 75.7, 78.1, 80.5, 82.9]);
  soSanh('hfa', 2, 12, [66.3, 68.9, 71.4, 74.0, 76.6, 79.2, 81.7]);
});

test('cân nặng lúc mới sinh (0 tháng): khớp bảng WHO 2006', () => {
  soSanh('wfa', 1, 0, [2.1, 2.5, 2.9, 3.3, 3.9, 4.4, 5.0]);
  soSanh('wfa', 2, 0, [2.0, 2.4, 2.8, 3.2, 3.7, 4.2, 4.8]);
});

test('BMI theo tuổi, 8 tuổi (96 tháng): khớp bảng WHO 2007', () => {
  soSanh('bfa', 1, 96, [12.4, 13.3, 14.4, 15.7, 17.4, 19.7, 22.8]);
  soSanh('bfa', 2, 96, [11.9, 12.9, 14.1, 15.7, 17.7, 20.6, 24.8]);
});

test('BMI theo tuổi, 5 tuổi 1 tháng và 10 tuổi: khớp bảng WHO 2007', () => {
  soSanh('bfa', 1, 61, [12.1, 13.0, 14.1, 15.3, 16.6, 18.3, 20.2]);
  soSanh('bfa', 2, 61, [11.8, 12.7, 13.9, 15.2, 16.9, 18.9, 21.3]);
  soSanh('bfa', 1, 120, [12.8, 13.7, 14.9, 16.4, 18.5, 21.4, 26.1]);
  soSanh('bfa', 2, 120, [12.4, 13.5, 14.8, 16.6, 19.0, 22.6, 28.4]);
});

test('z-score: trung vị = 0, giá trị ở ±2SD cho lại ±2', () => {
  for (const [ind, sex, thang] of [['wfa', 1, 12], ['hfa', 2, 12], ['bfa', 1, 96], ['bfa', 2, 150]]) {
    const lms = T.lmsAt(ind, sex, thang);
    assert.ok(Math.abs(T.zScore(lms[1], lms, true)) < 1e-9);
    for (const z of [-2, 2]) assert.ok(Math.abs(T.zScore(T.giaTriTaiZ(z, lms), lms, true) - z) < 1e-9, `${ind} z=${z}`);
  }
});

test('bách phân vị: z 0 → 50, −2 → 2,3, +1,881 → 97', () => {
  assert.ok(Math.abs(T.phi(0) * 100 - 50) < 1e-6);
  assert.ok(Math.abs(T.phi(-2) * 100 - 2.275) < 0.001);
  assert.ok(Math.abs(T.phi(1.881) * 100 - 97) < 0.01);
  assert.ok(Math.abs(T.phi(-1.881) * 100 - 3) < 0.01);
});

test('cân nặng ngoài +3SD: hiệu chỉnh SD23 như WHO Anthro (chiều cao thì không)', () => {
  const lms = T.lmsAt('wfa', 1, 12);
  const sd2 = T.giaTriTaiZ(2, lms), sd3 = T.giaTriTaiZ(3, lms);
  assert.ok(Math.abs(T.zScore(15, lms, true) - (3 + (15 - sd3) / (sd3 - sd2))) < 1e-9);
  const sdm2 = T.giaTriTaiZ(-2, lms), sdm3 = T.giaTriTaiZ(-3, lms);
  assert.ok(Math.abs(T.zScore(6, lms, true) - (-3 + (6 - sdm3) / (sdm2 - sdm3))) < 1e-9);
  const h = T.lmsAt('hfa', 1, 12); // L = 1: z = (x/M − 1)/S, không hiệu chỉnh
  assert.ok(Math.abs(T.zScore(60, h, false) - (60 / h[1] - 1) / h[2]) < 1e-9);
});

test('SỬA 23–24 tháng: nội suy tới hàng ĐO NẰM, từ 24 tháng dùng ĐO ĐỨNG', () => {
  // WHO 2006 chiều dài bé trai: 23 tháng 86,9; 24 tháng (đo nằm) 87,8 → 23,5 tháng ≈ 87,35
  assert.ok(Math.abs(T.lmsAt('hfa', 1, 23.5)[1] - 87.37) < 0.1);
  // Từ đúng 24 tháng: bảng chiều cao đứng 2–5 tuổi, trung vị bé trai 87,1
  assert.equal(motSo(T.lmsAt('hfa', 1, 24)[1]), 87.1);
  // Bé gái: 23 tháng 85,5; 24 tháng đo nằm 86,4
  assert.ok(Math.abs(T.lmsAt('hfa', 2, 23.5)[1] - 85.96) < 0.1);
});

test('phạm vi bảng: cân nặng/tuổi tới 10 tuổi, chiều cao và BMI tới 19 tuổi', () => {
  assert.ok(T.lmsAt('wfa', 1, 120));
  assert.equal(T.lmsAt('wfa', 1, 121.5), null); // bảng WHO 2007 có thêm hàng 121 tháng (chép hàng 120) để nội suy
  assert.ok(T.lmsAt('hfa', 2, 228));
  assert.equal(T.lmsAt('bfa', 2, 228.1), null);
  assert.equal(T.lmsAt('hfa', 1, -1), null);
  const k = T.phanTich({ sex: 1, h: 140, w: 35, ngayTuoi: 12 * 365 });
  assert.equal(k.chiSo.wfa, undefined, 'trên 10 tuổi không có cân nặng/tuổi');
  assert.ok(k.chiSo.hfa && k.chiSo.bfa);
});

test('phân loại theo ngưỡng WHO', () => {
  const bt = T.phanTich({ sex: 1, h: 75.7, w: 9.6, ngayTuoi: 365 });
  assert.deepEqual(Array.from(Object.values(bt.chiSo), (c) => c.label), ['Bình thường', 'Bình thường', 'Bình thường']);
  assert.equal(T.phanTich({ sex: 1, h: 75.7, w: 7.2, ngayTuoi: 365 }).chiSo.wfa.label, 'Nhẹ cân');
  assert.equal(T.phanTich({ sex: 1, h: 69, w: 8, ngayTuoi: 365 }).chiSo.hfa.label, 'Thấp còi');
  assert.equal(T.phanTich({ sex: 1, h: 67, w: 8, ngayTuoi: 365 }).chiSo.hfa.label, 'Thấp còi nặng');
  // Trên 5 tuổi: BMI > +1SD là thừa cân, > +2SD là béo phì (bé gái 8 tuổi: +1SD 17,7; +2SD 20,6)
  const h8 = 126.6, bmi = (b) => b * (h8 / 100) ** 2;
  assert.equal(T.phanTich({ sex: 2, h: h8, w: bmi(18.5), ngayTuoi: 2922 }).chiSo.bfa.label, 'Thừa cân');
  assert.equal(T.phanTich({ sex: 2, h: h8, w: bmi(21.5), ngayTuoi: 2922 }).chiSo.bfa.label, 'Béo phì');
  // Dưới 5 tuổi: +1..+2SD là "nguy cơ thừa cân", +2..+3 thừa cân, > +3 béo phì
  assert.equal(T.phanLoai('bfa', 1.5, 36).label, 'Nguy cơ thừa cân');
  assert.equal(T.phanLoai('bfa', 2.5, 36).label, 'Thừa cân');
  assert.equal(T.phanLoai('bfa', 3.5, 36).label, 'Béo phì');
  assert.equal(T.phanLoai('bfa', -2.5, 36).label, 'Gầy còm');
  assert.equal(T.phanLoai('bfa', -2.5, 96).label, 'Gầy');
});

test('tình trạng tổng hợp (quyết định lời khuyên và sản phẩm)', () => {
  const hs = (h, w, sex = 1) => ({ sex, dob: '2025-12-01', log: [{ d: '2026-12-01', h, w }] });
  const tt = (x) => Array.from(T.danhGia(x, x.log[0]).tinhTrang); // mảng từ vm khác realm → chép lại
  assert.deepEqual(tt(hs(75.7, 9.6)), ['tot']);
  assert.deepEqual(tt(hs(69, 7.2)), ['thapCoi', 'gay']);
  assert.deepEqual(tt(hs(75.7, 12.5)), ['thuaCan']);
  assert.deepEqual(tt(hs(73, 9.3)), ['hoiThap']);
});

test('SỬA nhận xét đúng z = −2: cùng mức với nhãn WHO (không còn "thấp còi")', () => {
  const ND = napModule().noiDung;
  assert.equal(T.phanLoai('hfa', -2, 12).label, 'Bình thường, hơi thấp');
  assert.equal(T.nhanXetZ(ND.NX.hfa, -2)[1], 'warn');
  assert.match(T.nhanXetZ(ND.NX.hfa, -2)[2], /Vẫn trong chuẩn/);
  assert.match(T.nhanXetZ(ND.NX.hfa, -2.01)[2], /thấp còi/);
  assert.match(T.nhanXetZ(ND.NX.hfa, 2)[2], /nhóm cao/); // ngưỡng dương giữ "≤"
});
