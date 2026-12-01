/* Gợi ý sản phẩm (luật sữa / dưới 6 tháng / thừa cân), cấu hình sản phẩm, câu bắt buộc, không mang thương hiệu cũ, vẽ HTML */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { napModule, THU_MUC_PUBLIC } from './nap.mjs';

const NS = napModule();
const { tinh: T, noiDung: ND, cauHinh: CH } = NS;
const hoSo = (dob, d, h, w, sex = 1) => ({ sex, dob, log: [{ d, h, w }] });
const chon = (hs) => NS.goiY.chonSanPham(T.danhGia(hs, hs.log[0]), CH, ND);
const slugs = (ds) => Array.from(ds, (p) => p.slug);

test('bé dưới 6 tháng: không gợi ý sản phẩm nào', () => {
  const g = chon(hoSo('2026-07-01', '2026-12-01', 63, 6.6)); // 5 tháng
  assert.equal(g.chan, 'duoi-6-thang');
  assert.equal(g.chon.length + g.them.length, 0);
});

test('bé dưới 24 tháng: không gợi ý sữa; từ 24 tháng thì được', () => {
  const nho = chon(hoSo('2025-06-01', '2026-12-01', 81, 10.5)); // 18 tháng
  const tatCa = [...nho.chon, ...nho.them];
  assert.ok(tatCa.length > 0);
  assert.ok(tatCa.every((p) => !['sua', 'sua-cong-thuc'].includes(p.nhom)), 'không có sữa');
  assert.equal(nho.coSua, false);
  const lon = chon(hoSo('2024-06-01', '2026-12-01', 91, 13)); // 30 tháng
  assert.ok([...lon.chon, ...lon.them].some((p) => p.nhom === 'sua' || p.nhom === 'sua-cong-thuc'));
  assert.equal(lon.coSua, true);
});

test('món ưu tiên (Calciumore) đứng đầu khi hợp tuổi', () => {
  const g = chon(hoSo('2023-12-01', '2026-12-01', 96, 14)); // 3 tuổi, bình thường
  assert.equal(g.chon[0].slug, 'vang-sua-canxi-huu-co-calciumore');
  assert.equal(g.chon.length, CH.goiY.soChon);
});

test('thấp còi: ưu tiên món hỗ trợ chiều cao / canxi / D3K2', () => {
  const g = chon(hoSo('2022-12-01', '2026-12-01', 92, 13)); // 4 tuổi, thấp
  const k = T.danhGia(hoSo('2022-12-01', '2026-12-01', 92, 13), { d: '2026-12-01', h: 92, w: 13 });
  assert.ok(k.tinhTrang.includes('thapCoi'));
  assert.ok(g.chon.every((p) => p.nhuCau.some((n) => ['tang-chieu-cao', 'canxi', 'd3k2'].includes(n))));
  assert.ok(g.lyDo(g.chon[1]).length > 0);
});

test('thừa cân: bỏ mọi món "tăng cân"', () => {
  const hs = hoSo('2018-12-01', '2026-12-01', 127, 40, 2); // bé gái 8 tuổi, BMI ~24,8
  assert.ok(T.danhGia(hs, hs.log[0]).tinhTrang.includes('thuaCan'));
  const g = chon(hs);
  assert.ok([...g.chon, ...g.them].every((p) => !p.nhuCau.includes('tang-can')));
});

test('hết hàng (khi dev nối giá thật): không gợi ý', () => {
  const hs = hoSo('2023-12-01', '2026-12-01', 96, 14);
  const g = NS.goiY.chonSanPham(T.danhGia(hs, hs.log[0]), CH, ND, { 'vang-sua-canxi-huu-co-calciumore': { conHang: false } });
  assert.ok(!slugs([...g.chon, ...g.them]).includes('vang-sua-canxi-huu-co-calciumore'));
});

test('cấu hình sản phẩm hợp lệ', () => {
  const nhom = new Set(['tpbvsk', 'sua-cong-thuc', 'sua', 'thuc-pham']);
  const da = new Set();
  for (const p of CH.sanPham) {
    assert.match(p.slug, /^[a-z0-9-]+$/, p.slug);
    assert.ok(!da.has(p.slug), 'trùng slug ' + p.slug); da.add(p.slug);
    assert.ok(p.ten && p.anh.startsWith('/'), p.slug);
    assert.ok(p.tuoi.length && p.tuoi.every((t) => t in ND.DO_TUOI), 'tuổi ' + p.slug);
    assert.ok(p.nhuCau.every((n) => n in ND.NHU_CAU), 'nhu cầu ' + p.slug);
    assert.ok(nhom.has(p.nhom), 'nhóm ' + p.slug);
  }
  for (const s of CH.goiY.uuTien) assert.ok(da.has(s), 'ưu tiên phải có trong danh sách: ' + s);
});

test('câu bắt buộc giữ đúng chữ', () => {
  assert.equal(ND.CAU_BAT_BUOC.thamKhao, 'Kết quả chỉ để tham khảo, không thay thế tư vấn của bác sĩ.');
  assert.equal(ND.CAU_BAT_BUOC.tpbvsk, 'Thực phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.');
  assert.equal(ND.CAU_BAT_BUOC.suaMe, 'Sữa mẹ là thức ăn tốt nhất cho sức khỏe và sự phát triển toàn diện của trẻ nhỏ.');
});

test('không mang tên, hotline, địa chỉ, Zalo, khoá lưu của shop cũ', () => {
  const cam = [/Hương Chất/i, /huongchatkids/i, /Lý Nam Đế/i, /967[.\s]?233[.\s]?003/, /2560253151670008554/, /hck_/, /shopee\.vn\/shop/i];
  const duyet = (thuMuc) => readdirSync(thuMuc).flatMap((f) => { const p = join(thuMuc, f); return statSync(p).isDirectory() ? duyet(p) : [p]; });
  for (const tep of duyet(THU_MUC_PUBLIC)) {
    const text = readFileSync(tep, 'utf8');
    for (const re of cam) assert.ok(!re.test(text), `${tep} còn ${re}`);
  }
});

test('vẽ HTML kết quả không lỗi, có câu bắt buộc, tên bé được thoát ký tự', () => {
  const hs = { name: '<b>Na</b>', sex: 2, dob: '2023-12-01', log: [{ d: '2026-06-01', h: 90, w: 12.5 }, { d: '2026-12-01', h: 94, w: 13.6 }] };
  const k = T.danhGia(hs, hs.log[1]);
  for (const ind of ['hfa', 'wfa', 'bfa']) {
    assert.match(NS.ve.bieuDo(ind, hs, k, 640), /^<svg[\s\S]*<\/svg>$/);
    assert.match(NS.ve.oChiSo(k.chiSo[ind], hs, k), /Chuẩn WHO bé gái/);
  }
  const g = NS.goiY.chonSanPham(k, CH, ND);
  const html = NS.ve.khoiGoiY(hs, k, g, CH) + NS.ve.khoiTuVan(hs, CH) + NS.ve.khoiDinhDuong(hs, k) + NS.ve.khoiAn(hs, k) + NS.ve.khoiVanDong(hs, k);
  assert.ok(html.includes(ND.CAU_BAT_BUOC.tpbvsk), 'có câu TPBVSK khi gợi ý thực phẩm bảo vệ sức khỏe');
  assert.ok(html.includes(ND.CAU_BAT_BUOC.theoNsx));
  assert.ok(!html.includes('<b>Na</b>') && html.includes('&lt;b&gt;Na&lt;/b&gt;'));
  assert.match(html, /name="dongY"[^>]*required/, 'ô đồng ý bắt buộc');
  const dg = T.danhGiaChiTiet(hs, k);
  assert.match(dg.da, /^Sau 6 tháng bé cao thêm 4,0 cm, tăng 1,1 kg\./);
  const nho = hoSo('2025-06-01', '2026-12-01', 81, 10.5);
  const kNho = T.danhGia(nho, nho.log[0]);
  assert.ok(NS.ve.khoiGoiY(nho, kNho, NS.goiY.chonSanPham(kNho, CH, ND), CH).includes(ND.CAU_BAT_BUOC.suaMe), 'dưới 24 tháng có câu sữa mẹ');
});
