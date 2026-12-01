import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatOrderMessage, formatStatusMessage, summarizeDay, formatDailyMessage, money, maskPhone, normPhone, fitText, vnParts, vnDayStart, orderDigest } from '../server/format.js';
import { normalizeConfig } from '../server/config.js';

const cfg = normalizeConfig({ siteUrl: 'https://shop.example', adminOrderPath: '/admin/don-hang/{code}' });
// Đơn GIẢ, không phải khách thật
const ORDER = {
  code: 'PL2612010001', type: 'order', createdAt: '2026-12-01T03:15:00Z',
  customer: { name: 'Nguyễn Thị Thử', phone: '+84 912 345 678', address: '12 Đường Giả, Phường Thử, TP. Demo' },
  items: [{ name: 'Sữa hạt óc chó', variant: 'Hộp 1L', qty: 2, price: 120000 }, { name: 'Rong biển ăn liền', qty: 1, price: 45000 }],
  gifts: [{ name: 'Gói mì thử', qty: 1 }], subtotal: 285000, discount: 20000, coupon: 'GIAM20', ship: 30000, total: 295000,
  payment: 'cod', shipping: { method: 'Giao tiêu chuẩn', eta: '2–3 ngày' }, note: 'Gọi trước khi giao', source: 'facebook', affiliate: { code: 'CTV01', name: 'Bạn Giả' },
};

test('tiền và SĐT theo HCK: tien(), chuanSdt(), anSdt()', () => {
  assert.equal(money(1234567), '1.234.567đ');
  assert.equal(money(0), '0đ');
  assert.equal(money(-20000), '-20.000đ');
  assert.equal(normPhone('+84 912 345 678'), '0912345678');
  assert.equal(normPhone('84912345678'), '0912345678');
  assert.equal(maskPhone('0912345678'), '09****78');
  assert.equal(maskPhone('123'), '123');
});

test('tin đơn mới: đúng thứ tự và đủ thông tin như HCK + giá, ship, nguồn, link', () => {
  const { title, text, subject } = formatOrderMessage(ORDER, cfg, { phone: 'full' });
  assert.equal(title, '🛒 Đặt hàng PL2612010001');
  assert.equal(subject, '🛒 Đặt hàng PL2612010001 – 295.000đ');
  const L = text.split('\n');
  assert.equal(L[0], title);
  assert.equal(L[1], 'Lúc: 10:15 01/12/2026');   // giờ Việt Nam
  assert.equal(L[2], 'Khách: Nguyễn Thị Thử – 0912345678');
  assert.match(text, /Địa chỉ: 12 Đường Giả/);
  assert.match(text, /• Sữa hạt óc chó – Hộp 1L × 2 = 240\.000đ/);
  assert.match(text, /• Rong biển ăn liền × 1 = 45\.000đ/);
  assert.match(text, /🎁 Quà tặng: Gói mì thử/);
  assert.match(text, /Tạm tính: 285\.000đ/);
  assert.match(text, /Giảm giá \(mã GIAM20\): -20\.000đ/);
  assert.match(text, /Phí ship: 30\.000đ/);
  assert.match(text, /Tổng: 295\.000đ \(COD\)/);
  assert.match(text, /Giao hàng: Giao tiêu chuẩn · 2–3 ngày/);
  assert.match(text, /Ghi chú: Gọi trước khi giao/);
  assert.match(text, /Nguồn: facebook · Đối tác: CTV01 – Bạn Giả/);
  assert.match(text, /Xem đơn: https:\/\/shop\.example\/admin\/don-hang\/PL2612010001$/);
});

test('che SĐT khi cấu hình masked', () => {
  const { text } = formatOrderMessage(ORDER, cfg, { phone: 'masked' });
  assert.match(text, /Khách: Nguyễn Thị Thử – 09\*\*\*\*78/);
  assert.doesNotMatch(text, /0912345678/);
});

test('yêu cầu gọi lại và mua nhanh: nhãn HCK, gọi lại không có dòng tổng tiền', () => {
  const cb = formatOrderMessage({ type: 'callback', customer: { name: 'Khách Giả', phone: '0900000001' }, note: 'Tư vấn sữa' }, cfg);
  assert.match(cb.text, /^📞 Yêu cầu gọi lại/);
  assert.doesNotMatch(cb.text, /Tổng:/);
  const q = formatOrderMessage({ ...ORDER, type: 'quick', code: 'Q1' }, cfg);
  assert.match(q.title, /⚡ Mua nhanh Q1/);
  // HCK: payment 'bank' → Chuyển khoản; quà kiểu cũ order.qua
  const b = formatOrderMessage({ ...ORDER, payment: 'bank', gifts: undefined, qua: { soQua: 2, ten: 'gói quà', moTa: '2 gói quà thử' } }, cfg);
  assert.match(b.text, /\(Chuyển khoản\)/);
  assert.match(b.text, /🎁 Quà tặng: 2 gói quà thử/);
});

test('không có tên → "(chưa có tên)"; ký tự điều khiển bị bỏ', () => {
  const { text } = formatOrderMessage({ code: 'A1', customer: { phone: '0900000002' }, items: [{ name: 'Món\u0007 thử', qty: 1 }], total: 1 }, cfg);
  assert.match(text, /Khách: \(chưa có tên\) – 0900000002/);
  assert.match(text, /• Món thử × 1/);
});

test('tin đổi trạng thái như HCK: "🔄 Đơn MÃ: cũ → mới"', () => {
  const m = formatStatusMessage({ code: 'PL1', from: 'confirmed', to: 'cancelled', reason: 'Khách đổi ý', by: 'NV Thử' }, cfg);
  assert.equal(m.title, '🔄 Đơn PL1: Đã xác nhận → Đã huỷ');
  assert.match(m.text, /Lý do: Khách đổi ý/);
  assert.match(m.text, /Người đổi: NV Thử/);
});

test('tổng kết ngày: đếm theo loại, không tính đơn huỷ vào doanh thu, top món', () => {
  const rows = [
    { code: 'A', type: 'order', total: 100000, status: 'pending', items: [{ name: 'Sữa', qty: 2 }] },
    { code: 'B', type: 'quick', total: 50000, status: 'confirmed', items: [{ name: 'Sữa', qty: 1 }, { name: 'Mì', qty: 1 }] },
    { code: 'C', type: 'order', total: 999000, status: 'cancelled', items: [{ name: 'Đắt', qty: 9 }] },
    { code: 'D', type: 'callback' },
  ];
  const s = summarizeDay(rows);
  assert.deepEqual([s.order, s.quick, s.callback, s.revenue, s.cancelled], [2, 1, 1, 150000, 1]);
  assert.deepEqual(s.top, [['Sữa', 3], ['Mì', 1]]);
  const m = formatDailyMessage('2026-12-01', s, cfg);
  assert.match(m.title, /Tổng kết ngày 01\/12\/2026 – Polome/);
  assert.match(m.text, /Doanh thu tạm tính \(không tính đơn huỷ\): 150\.000đ/);
  assert.match(formatDailyMessage('2026-12-01', summarizeDay([]), cfg).text, /chưa có đơn nào/);
});

test('giờ Việt Nam: 17:30 UTC là 00:30 ngày hôm sau', () => {
  const ts = Date.UTC(2026, 11, 1, 17, 30);
  assert.equal(vnParts(ts).date, '2026-12-02');
  assert.equal(vnParts(ts).h, 0);
  assert.equal(vnDayStart(ts), Date.UTC(2026, 11, 1, 17, 0));
});

test('cắt tin quá dài, giữ dưới giới hạn kênh', () => {
  const s = 'x'.repeat(5000); const out = fitText(s, 4000);
  assert.ok(out.length <= 4000);
  assert.match(out, /tin dài/);
  assert.equal(fitText('ngắn', 4000), 'ngắn');
});

test('tóm tắt đơn cho tổng kết KHÔNG giữ SĐT / tên / địa chỉ', () => {
  const d = orderDigest(ORDER, Date.now());
  const raw = JSON.stringify(d);
  assert.doesNotMatch(raw, /0912|Nguyễn|Đường Giả/);
  assert.equal(d.total, 295000);
});
