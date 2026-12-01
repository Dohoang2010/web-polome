// Trạng thái đơn, lọc đơn, thành viên & hạng (luật HCK TRANG_THAI / LUONG / ttTuCRM / tinhChiTieu / hangTheoTien).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapHostStatus, nextOf, isExcluded, STATUS_KEYS } from '../server/statuses.js';
import { normalizeOrder, filterOrders, summarize, ordersCsvRows } from '../server/orders.js';
import { tierFor, nextTier, buildCustomers, filterCustomers, purchaseHistory, normalizeTiers, DEFAULT_TIERS } from '../server/customers.js';

test('8 trạng thái và bước gợi ý như HCK (huỷ/hoàn khôi phục được)', () => {
  assert.equal(STATUS_KEYS.length, 8);
  assert.deepEqual(nextOf('pending'), ['confirmed', 'cancelled']);
  assert.deepEqual(nextOf('shipping'), ['delivered', 'return_requested']);
  assert.deepEqual(nextOf('cancelled'), ['pending']);
  assert.deepEqual(nextOf('returned'), ['delivered']);
  assert.ok(isExcluded('return_requested'), 'HCK: "Yêu cầu hoàn hàng" cũng bị trừ khỏi doanh thu');
  assert.ok(!isExcluded('shipping'));
});

test('đọc trạng thái chữ của Polome / hãng ship', () => {
  const cases = { 'Chờ xác nhận': 'pending', '': 'pending', 'Đã xác nhận': 'confirmed', 'Đang đóng gói': 'preparing', 'Đang vận chuyển': 'shipping',
    'Giao hàng thành công': 'delivered', 'Đã hủy': 'cancelled', 'cancelled': 'cancelled', 'Yêu cầu hoàn hàng': 'return_requested',
    'Đã hoàn hàng': 'returned', 'Khách trả hàng': 'return_requested', 'shipped': 'shipping', 'completed': 'delivered', 'lạ': 'pending' };
  for (const [raw, key] of Object.entries(cases)) assert.equal(mapHostStatus(raw), key, raw);
});

test('chuẩn hoá đơn: SĐT +84, tiền thiếu thì tự tính, gọi lại bị loại khỏi danh sách', () => {
  const o = normalizeOrder({ id: 'PL1', created_at: '2026-12-01T10:00:00+07:00', status: 'Đang giao', phone: '+84 901 234 567', name: 'Chị Lan [GIẢ]',
    items: [{ product_id: 7, productName: 'Sữa hạt', quantity: 3, unitPrice: 40000 }], shippingFee: 25000, discount: 10000 });
  assert.equal(o.code, 'PL1'); assert.equal(o.customer.phone, '0901234567'); assert.equal(o.status, 'shipping');
  assert.equal(o.subtotal, 120000); assert.equal(o.total, 135000); assert.equal(o.items[0].productId, '7');
  const list = [o, normalizeOrder({ code: 'CB', createdAt: Date.now(), type: 'callback', phone: '0909' })];
  assert.deepEqual(filterOrders(list).map((x) => x.code), ['PL1']);
});

test('lọc đơn: khoảng ngày, trạng thái, tìm theo mã / tên không dấu / SĐT; tổng hợp trừ huỷ', () => {
  const at = Date.parse('2026-12-05T10:00:00+07:00');
  const list = [
    normalizeOrder({ code: 'PL100', createdAt: at, status: 'pending', customer: { name: 'Nguyễn Thị Hoa', phone: '0912345678' }, total: 100 }),
    normalizeOrder({ code: 'PL101', createdAt: at + 1000, status: 'cancelled', customer: { name: 'Trần Bình', phone: '0987654321' }, total: 50 }),
    normalizeOrder({ code: 'PL102', createdAt: at - 10 * 864e5, status: 'delivered', customer: { name: 'Lê Hoà', phone: '0911111111' }, total: 70 }),
  ];
  assert.deepEqual(filterOrders(list, { q: 'nguyen thi' }).map((x) => x.code), ['PL100']);
  assert.deepEqual(filterOrders(list, { q: '654' }).map((x) => x.code), ['PL101']);
  assert.deepEqual(filterOrders(list, { q: 'pl10' }).map((x) => x.code), ['PL101', 'PL100', 'PL102'], 'mới nhất trước');
  assert.deepEqual(filterOrders(list, { start: at - 864e5 }).map((x) => x.code), ['PL101', 'PL100']);
  assert.deepEqual(filterOrders(list, { status: 'delivered' }).map((x) => x.code), ['PL102']);
  assert.deepEqual(summarize(list), { count: 3, revenue: 170, byStatus: { pending: 1, cancelled: 1, delivered: 1 } });
  const csv = ordersCsvRows(list);
  assert.equal(csv.length, 4); assert.equal(csv[0][0], 'Mã đơn'); assert.equal(csv[2][14], 'Đã huỷ');
});

test('hạng theo tổng chi tiêu (bảng HCK) và số tiền còn thiếu', () => {
  assert.equal(tierFor(0).key, 'new'); assert.equal(tierFor(4999999).key, 'new'); assert.equal(tierFor(5000000).key, 'silver');
  assert.equal(tierFor(39999999).key, 'gold'); assert.equal(tierFor(100000000).key, 'platinum');
  assert.deepEqual(nextTier(4000000), { key: 'silver', label: 'Silver', min: 5000000, missing: 1000000 });
  assert.equal(nextTier(150000000), null);
  const custom = normalizeTiers([{ key: 'vip', label: 'VIP', min: 1000 }, { key: 'thuong', label: 'Thường', min: 50 }]);
  assert.deepEqual(custom.map((t) => [t.key, t.min]), [['thuong', 0], ['vip', 1000]], 'sắp theo ngưỡng, hạng đầu luôn từ 0');
  assert.equal(normalizeTiers('sai'), DEFAULT_TIERS);
});

test('thành viên: gộp tài khoản + khách đặt không đăng nhập theo SĐT, tổng chi tiêu bỏ huỷ / hoàn, nhóm lọc', () => {
  const now = Date.parse('2026-12-10T12:00:00+07:00'), day = 864e5;
  const accounts = [{ id: 1, phone: '0901000001', name: 'Mẹ Na [GIẢ]', createdAt: '2026-10-01T08:00:00+07:00' }, { id: 2, phone: '+84901000002', name: 'Chị Mai [GIẢ]' }];
  const o = (code, phone, total, status, daysAgo) => normalizeOrder({ code, createdAt: now - daysAgo * day, status, customer: { phone, name: 'Khách lẻ [GIẢ]' }, items: [{ name: 'Mì', qty: 1, price: total }], total });
  const orders = [o('A', '0901000001', 3000000, 'delivered', 100), o('B', '0901000001', 2500000, 'shipping', 95), o('C', '0901000001', 9000000, 'cancelled', 94),
    o('D', '0903000003', 200000, 'delivered', 5), o('E', '0903000003', 100000, 'return_requested', 4)];
  const list = buildCustomers(accounts, orders);
  const na = list.find((c) => c.phone === '0901000001');
  assert.deepEqual([na.orders, na.spent, na.cancelled, na.tier, na.hasAccount, na.name], [2, 5500000, 1, 'silver', true, 'Mẹ Na [GIẢ]']);
  const le = list.find((c) => c.phone === '0903000003');
  assert.deepEqual([le.orders, le.spent, le.hasAccount, le.name], [1, 200000, false, 'Khách lẻ [GIẢ]']);
  assert.equal(list.find((c) => c.phone === '0901000002').orders, 0);
  const g = (group) => filterCustomers(list, { group }, now).map((c) => c.phone);
  assert.deepEqual(g('none'), ['0901000002']); assert.deepEqual(g('tiered'), ['0901000001']);
  assert.deepEqual(g('inactive'), ['0901000001'], 'đơn gần nhất 95 ngày trước > 90 ngày');
  assert.deepEqual(g('regular').sort(), ['0901000001', '0903000003']);
  assert.deepEqual(filterCustomers(list, { q: 'me na' }, now).map((c) => c.phone), ['0901000001']);
  const h = purchaseHistory(orders, '0901000001');
  assert.deepEqual(h.map((x) => [x.code, x.counted]), [['C', false], ['B', true], ['A', true]], 'lịch sử gồm cả đơn huỷ, có đánh dấu');
});
