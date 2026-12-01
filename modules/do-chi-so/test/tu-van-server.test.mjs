/* Máy chủ "Nhờ tư vấn cho bé": bắt buộc đồng ý, kiểm tra SĐT/số đo, giới hạn số lần, chặn trang lạ, lưu tệp, dọn dữ liệu cũ */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { taoXuLyTuVan, kiemTraGoi, chuanSdt, oChu, luuVaoTepJsonl, donDepTep } from '../server/tu-van.mjs';

const GOI = { ten: 'Mẹ Thử', sdt: '0912 345 678', tenBe: 'Bơ', gioiTinh: 2, tuoi: '2 tuổi 3 tháng', tuoiThang: 27.1, ngayDo: '2026-12-01', cao: 88.5, nang: 12.4, danhGia: 'Bé phát triển cân đối.', tinhTrang: '', dongY: true, phienBanDongY: 'dcs-tuvan-2026-12-01', web: '' };

async function chay(opts, fn) {
  const daLuu = [];
  const xuLy = taoXuLyTuVan({ luu: async (b) => { daLuu.push(b); }, ...opts });
  const sv = createServer(xuLy);
  await new Promise((ok) => sv.listen(0, '127.0.0.1', ok));
  const goc = `http://127.0.0.1:${sv.address().port}`;
  const gui = (body, headers = {}) => fetch(goc + '/api/do-chi-so/tu-van', { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) })
    .then(async (r) => ({ ma: r.status, j: await r.json() }));
  try { await fn(gui, daLuu, goc); } finally { await new Promise((ok) => sv.close(ok)); }
}

test('gửi đúng: lưu 1 bản ghi, SĐT chuẩn hoá, có thời điểm và phiên bản đồng ý', () => chay({}, async (gui, daLuu) => {
  const r = await gui(GOI);
  assert.equal(r.ma, 200); assert.equal(r.j.ok, true);
  assert.equal(daLuu.length, 1);
  const b = daLuu[0];
  assert.equal(b.sdt, '0912345678');
  assert.equal(b.gioiTinh, 'Bé gái');
  assert.equal(b.dongY.phienBan, 'dcs-tuvan-2026-12-01');
  assert.ok(Date.parse(b.dongY.luc));
  assert.equal('ngaySinh' in b, false, 'không lưu ngày sinh');
}));

test('chưa tích đồng ý: từ chối, không lưu', () => chay({}, async (gui, daLuu) => {
  for (const dongY of [false, 'true', 1, undefined]) {
    const r = await gui({ ...GOI, dongY });
    assert.equal(r.ma, 400); assert.match(r.j.msg, /đồng ý/);
  }
  assert.equal(daLuu.length, 0);
}));

test('SĐT sai, thiếu số đo, JSON hỏng, sai định dạng, quá lớn, sai phương thức', () => chay({}, async (gui, daLuu, goc) => {
  assert.equal((await gui({ ...GOI, sdt: '12345' })).ma, 400);
  assert.equal((await gui({ ...GOI, cao: 500 })).ma, 400);
  assert.equal((await gui({ ...GOI, gioiTinh: 3 })).ma, 400);
  assert.equal((await gui('{hỏng')).ma, 400);
  assert.equal((await gui(GOI, { 'Content-Type': 'text/plain' })).ma, 415);
  assert.equal((await gui({ ...GOI, danhGia: 'x'.repeat(6000) })).ma, 413);
  assert.equal((await fetch(goc + '/api/do-chi-so/tu-van')).status, 405);
  assert.equal(daLuu.length, 0);
}));

test('gửi từ trang web khác: chặn; cùng trang: nhận', () => chay({}, async (gui, daLuu, goc) => {
  assert.equal((await gui(GOI, { Origin: 'https://trang-la.example' })).ma, 403);
  assert.equal((await gui(GOI, { Origin: goc })).ma, 200);
  assert.equal(daLuu.length, 1);
}));

test('ô bẫy bot có chữ: trả ok nhưng không lưu', () => chay({}, async (gui, daLuu) => {
  assert.equal((await gui({ ...GOI, web: 'http://spam' })).j.ok, true);
  assert.equal(daLuu.length, 0);
}));

test('giới hạn: 1 SĐT gửi tối đa 5 lần/giờ', () => chay({}, async (gui, daLuu) => {
  for (let i = 0; i < 5; i++) assert.equal((await gui(GOI)).ma, 200);
  assert.equal((await gui(GOI)).ma, 429);
  assert.equal(daLuu.length, 5);
}));

test('giới hạn theo IP', () => chay({ gioiHanIp: 2 }, async (gui) => {
  assert.equal((await gui({ ...GOI, sdt: '0911111111' })).ma, 200);
  assert.equal((await gui({ ...GOI, sdt: '0922222222' })).ma, 200);
  assert.equal((await gui({ ...GOI, sdt: '0933333333' })).ma, 429);
}));

test('chuẩn hoá và làm sạch chữ', () => {
  assert.equal(chuanSdt('+84 912 345 678'), '0912345678');
  assert.equal(chuanSdt('84912345678'), '0912345678');
  assert.equal(chuanSdt('0912.345.678'), '0912345678');
  assert.equal(chuanSdt('091234567'), '');
  assert.equal(oChu('=HYPERLINK("x")'), '\'=HYPERLINK("x")');
  assert.equal(oChu('a\u0000b\nc'), 'a b c');
  assert.equal(kiemTraGoi(null).ok, false);
});

test('lưu tệp JSONL và dọn dữ liệu cũ hơn N ngày', async () => {
  const thuMuc = mkdtempSync(join(tmpdir(), 'dcs-'));
  const tep = join(thuMuc, 'tu-van.jsonl');
  try {
    const luu = luuVaoTepJsonl(tep);
    const cu = kiemTraGoi(GOI, new Date('2026-01-01T00:00:00Z')).banGhi;
    const moi = kiemTraGoi(GOI, new Date('2026-11-30T00:00:00Z')).banGhi;
    await luu(cu); await luu(moi);
    writeFileSync(tep, readFileSync(tep, 'utf8') + 'dòng hỏng\n');
    assert.equal(await donDepTep(tep, 180, Date.parse('2026-12-01T00:00:00Z')), 2);
    const con = readFileSync(tep, 'utf8').trim().split('\n');
    assert.equal(con.length, 1);
    assert.equal(JSON.parse(con[0]).id, moi.id);
  } finally { rmSync(thuMuc, { recursive: true, force: true }); }
});
