// Kiểm thử VietQR: CRC và chuỗi đối chiếu với các ví dụ đã công bố (nguồn ghi cạnh từng chuỗi, lấy ngày 01/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { crc16, vietqrPayload, verifyPayload, readPayload, parseTlv, transferInfo, stripVN, tlv, checkBank, bankNameOf } from '../public/lib/vietqr.js';

// Chuỗi VietQR hoàn chỉnh (có CRC) do bên thứ ba công bố – dùng làm "đáp án đúng".
const KNOWN = {
  // congcu.com/ngan-hang/tao-vietqr – Ví dụ 1: Vietcombank 0011001234567, 100.000đ, "THANH TOAN HD 123" (cấu trúc giống hệt HCK, có 52040000)
  congcuDong: '00020101021238570010A00000072701270006970436011300110012345670208QRIBFTTA52040000530370454061000005802VN62210817THANH TOAN HD 12363042632',
  // congcu.com – Ví dụ 2: mã tĩnh BIDV 12345678, nội dung "Cà phê Hương Sen bàn 5" bỏ dấu
  congcuTinh: '00020101021138520010A000000727012200069704180108123456780208QRIBFTTA5204000053037045802VN62260822CA PHE HUONG SEN BAN 5630475D4',
  // github.com/liopayvn/vietqr-php README – Vietcombank 1017595600, 180.000đ, không có trường 52
  liopay: '00020101021238540010A00000072701240006970436011010175956000208QRIBFTTA530370454061800005802VN62230819thanh toan don hang630470FA',
  // shinxz12.github.io/napas-qr-python – có thêm 62-01 (mã hoá đơn)
  napasPy: '00020101021238570010A00000072701270006970403011300110123456780208QRIBFTTA530370454061800005802VN62340107NPS68690819thanh toan don hang63042E2E',
  // github.com/unicubevn/vietqr README – có 59/60 tên và thành phố
  unicube: '00020101021238530010A0000007270123000697040301091234567890208QRIBFTTA5204581253037045405500005802VN5904TEST6003HCM6304B2E5',
};

test('CRC-16/CCITT-FALSE: giá trị kiểm tra chuẩn "123456789" = 29B1', () => {
  assert.equal(crc16('123456789'), '29B1');
  assert.equal(crc16(''), 'FFFF');
});

test('CRC khớp mọi chuỗi VietQR đã công bố', () => {
  for (const [k, s] of Object.entries(KNOWN)) {
    assert.equal(crc16(s.slice(0, -4)), s.slice(-4), k);
    assert.ok(verifyPayload(s), k);
  }
});

test('CRC tính bằng bảng tra (cách thứ hai) cho cùng kết quả', () => {
  const T = Array.from({ length: 256 }, (_, n) => { let c = n << 8; for (let j = 0; j < 8; j++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; return c; });
  const byTable = (s) => { let c = 0xFFFF; for (const ch of Buffer.from(s, 'latin1')) c = ((c << 8) & 0xFFFF) ^ T[((c >> 8) ^ ch) & 0xFF]; return c.toString(16).toUpperCase().padStart(4, '0'); };
  for (const s of Object.values(KNOWN)) assert.equal(byTable(s.slice(0, -4)), crc16(s.slice(0, -4)));
  assert.equal(byTable('123456789'), '29B1');
});

test('Dựng lại đúng từng ký tự ví dụ mã động (cấu trúc HCK)', () => {
  assert.equal(vietqrPayload({ bin: '970436', account: '0011001234567', amount: 100000, info: 'THANH TOAN HD 123' }), KNOWN.congcuDong);
});

test('Dựng lại đúng mã tĩnh (không số tiền) và bỏ dấu như HCK', () => {
  assert.equal(stripVN('Cà phê Hương Sen bàn 5'), 'CA PHE HUONG SEN BAN 5');
  assert.equal(vietqrPayload({ bin: '970418', account: '12345678', info: stripVN('Cà phê Hương Sen bàn 5') }), KNOWN.congcuTinh);
});

test('Dựng lại ví dụ không có trường 52 (mcc: null)', () => {
  assert.equal(vietqrPayload({ bin: '970436', account: '1017595600', amount: 180000, info: 'thanh toan don hang', mcc: null }), KNOWN.liopay);
});

test('Đọc lại chuỗi: BIN, số TK, số tiền, nội dung, mã động/tĩnh', () => {
  const r = readPayload(KNOWN.napasPy);
  assert.deepEqual([r.bin, r.account, r.amount, r.info, r.dynamic, r.guid, r.service, r.crcOk], ['970403', '0011012345678', 180000, 'thanh toan don hang', true, 'A000000727', 'QRIBFTTA', true]);
  assert.equal(readPayload(KNOWN.congcuTinh).dynamic, false);
});

test('Số tiền làm tròn đồng; 0/không có → mã tĩnh', () => {
  const a = readPayload(vietqrPayload({ bin: '970422', account: '123456789', amount: 339000.4 }));
  assert.equal(a.amount, 339000); assert.equal(a.dynamic, true);
  const b = readPayload(vietqrPayload({ bin: '970422', account: '123456789', amount: 0 }));
  assert.equal(b.dynamic, false); assert.equal(b.amount, 0);
  assert.throws(() => vietqrPayload({ bin: '970422', account: '123456789', amount: -5 }));
});

test('Từ chối BIN/số TK sai và ký tự ngoài ASCII', () => {
  assert.throws(() => vietqrPayload({ bin: '97043', account: '123456789' }));
  assert.throws(() => vietqrPayload({ bin: '970436', account: '12 34' }));
  assert.throws(() => tlv('62', 'Thanh toán'));
  assert.throws(() => tlv('62', 'x'.repeat(100)));
  assert.equal(checkBank({ bin: '970436', account: '0011001234567' }).ok, true);
  assert.equal(bankNameOf('970436'), 'Vietcombank');
});

test('Nội dung chuyển khoản theo mẫu HCK {name}_thanhtoan_{code}', () => {
  assert.equal(transferInfo({ name: 'Nguyễn Thị Mai', code: 'dh2612011234' }), 'NGUYEN THI MAI_thanhtoan_DH2612011234');
  assert.equal(transferInfo({ name: '', code: 'DH1' }), 'KHACH_thanhtoan_DH1');
  assert.equal(transferInfo({ name: 'Đỗ Đức', code: 'DH1' }, { format: 'Thanh toán {code} {name}' }), 'Thanh toan DH1 DO DUC');
});

test('Tên quá dài: cắt tên, giữ nguyên mã đơn; mã QR vẫn hợp lệ (sửa lỗi HCK)', () => {
  const longName = 'Công Tôn Nữ Hoàng Phương Thảo Nguyên Ngọc Bích Trâm Anh Thư Uyên Vy Khánh Linh';
  const info = transferInfo({ name: longName, code: 'DH2612011234' });
  assert.ok(info.length <= 50, info);
  assert.ok(info.endsWith('_thanhtoan_DH2612011234'), info);
  const p = vietqrPayload({ bin: '970436', account: '0011001234567', amount: 450000, info: transferInfo({ name: longName, code: 'DH2612011234' }, { max: 95 }) });
  assert.ok(verifyPayload(p));
  assert.ok(parseTlv(p)['62'].length <= 99);
  // Giới hạn 25 ký tự (đặc tả EMVCo): bỏ hẳn tên, mã đơn còn nguyên
  assert.equal(transferInfo({ name: 'Mai', code: 'DH2612011234' }, { max: 25 }), 'thanhtoan_DH2612011234');
  assert.equal(transferInfo({ name: 'Nguyễn Thị Mai', code: 'DH2612011234' }, { max: 30 }), 'NGUYEN_thanhtoan_DH2612011234');
});

test('Thư viện vẽ QR (vendor, MIT) dựng được SVG cho chuỗi VietQR như trình duyệt sẽ gọi', async () => {
  const { readFileSync } = await import('node:fs'); const vm = await import('node:vm');
  const code = readFileSync(new URL('../public/vendor/qrcode.min.js', import.meta.url), 'utf8');
  assert.match(code.slice(0, 400), /Kazuhiko Arase[\s\S]*MIT/);
  const ctx = { module: { exports: {} } }; ctx.exports = ctx.module.exports; vm.createContext(ctx); vm.runInContext(code, ctx);
  const qrcode = ctx.module.exports;
  const payload = vietqrPayload({ bin: '970436', account: '0011001234567', amount: 708000, info: transferInfo({ name: 'Nguyễn Thị Mai', code: 'DH2612010001' }) });
  const q = qrcode(0, 'M'); q.addData(payload); q.make();
  const svg = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  assert.match(svg, /^<svg [^>]*viewBox/); assert.ok(q.getModuleCount() >= 25);
});

test('Giống hệt hàm vietqrPayload của HCK với đơn bình thường (chép nguyên văn để đối chiếu)', () => {
  // Nguyên văn từ HCK js/app.js (20/10/2026)
  const tlvH = (id, v) => id + String(v.length).padStart(2, '0') + v;
  function hck({ bin, account, amount, info }) {
    const acc = tlvH('00', 'A000000727') + tlvH('01', tlvH('00', bin) + tlvH('01', account)) + tlvH('02', 'QRIBFTTA');
    let p = tlvH('00', '01') + tlvH('01', amount ? '12' : '11') + tlvH('38', acc) + tlvH('52', '0000') + tlvH('53', '704');
    if (amount) p += tlvH('54', String(Math.round(amount)));
    p += tlvH('58', 'VN');
    if (info) p += tlvH('62', tlvH('08', info.slice(0, 99)));
    p += '6304'; return p + crc16(p);
  }
  for (const o of [{ bin: '970422', account: '0123456789', amount: 339000, info: 'NGUYEN THI MAI_thanhtoan_DH2612011234' }, { bin: '970436', account: '1017595600', amount: 0, info: '' }, { bin: '970415', account: '108000123456', amount: 1250000.6, info: 'KHACH_thanhtoan_DH1' }]) {
    assert.equal(vietqrPayload(o), hck(o));
  }
});
