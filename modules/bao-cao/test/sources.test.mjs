// Nguồn khách + phễu (luật HCK apiQtBaoCaoBan / tenNguonBC_ / tcChoDon).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSource, sanitizeEvent, pickOrderSource, sourceReport, programsOf } from '../server/sources.js';
import { normalizeOrder } from '../server/orders.js';
import { resolveRange } from '../server/util.js';

test('tên nguồn chuẩn như HCK', () => {
  assert.equal(normalizeSource('fb'), 'Facebook'); assert.equal(normalizeSource('m.facebook.com'), 'Facebook');
  assert.equal(normalizeSource('l.messenger.com'), 'Facebook');
  assert.equal(normalizeSource('www.google.com.vn'), 'Google'); assert.equal(normalizeSource('zalo'), 'Zalo');
  assert.equal(normalizeSource('doi-tac'), 'Đối tác'); assert.equal(normalizeSource('mail.yahoo.com'), 'Email');
  assert.equal(normalizeSource('qr-to-roi'), 'QR / in ấn'); assert.equal(normalizeSource(''), 'Trực tiếp');
  assert.equal(normalizeSource('chưa rõ'), 'Chưa rõ'); assert.equal(normalizeSource('baomoi.com'), 'baomoi.com');
});

test('sự kiện công khai: chỉ nhận loại hợp lệ, mã ngẫu nhiên đúng dạng, đường dẫn nội bộ; thời điểm theo máy chủ', () => {
  const ok = sanitizeEvent({ t: 'view', vid: 'vabc1234', sid: 'sxyz9876', page: '/san-pham/mien-dong?x=1#a', src: 'fb', cd: 'bai<script>', dev: 'mobile', at: 1 }, 1000);
  assert.deepEqual(ok, { at: 1000, type: 'view', vid: 'vabc1234', sid: 'sxyz9876', page: '/san-pham/mien-dong', productId: '', source: 'Facebook', campaign: 'baiscript', device: 'mobile' });
  assert.equal(sanitizeEvent({ t: 'hack', vid: 'vabc1234', sid: 'sxyz9876' }, 1), null);
  assert.equal(sanitizeEvent({ t: 'view', vid: 'x', sid: 'sxyz9876' }, 1), null);
  assert.equal(sanitizeEvent({ t: 'cart', vid: 'vabc1234', sid: 'sxyz9876' }, 1), null, 'thêm giỏ phải có mã sản phẩm');
  assert.equal(sanitizeEvent({ t: 'view', vid: 'vabc1234', sid: 'sxyz9876', page: '//evil.com/x' }, 1).page, '/');
  assert.equal(sanitizeEvent({ t: 'view', vid: 'vabc1234', sid: 'sxyz9876', phone: '0901234567' }, 1).phone, undefined, 'không lưu SĐT');
});

test('nguồn gắn vào đơn: còn hạn 30 ngày thì dùng, quá hạn → Trực tiếp, cookie hỏng → Chưa rõ', () => {
  const now = Date.parse('2026-12-10T12:00:00+07:00'), day = 864e5;
  const ck = (t) => JSON.stringify({ v: 'vabc1234', s: 'sxyz9876', n: 'facebook', c: 'bai-mien', l: '/san-pham/mien', t });
  assert.deepEqual(pickOrderSource(ck(now - 29 * day), now), { source: 'Facebook', campaign: 'bai-mien', landing: '/san-pham/mien', vid: 'vabc1234', sid: 'sxyz9876' });
  assert.equal(pickOrderSource(ck(now - 31 * day), now).source, 'Trực tiếp');
  assert.equal(pickOrderSource(ck(now + 5 * day), now).source, 'Trực tiếp', 'thời điểm ở tương lai không hợp lệ');
  assert.equal(pickOrderSource('{hỏng', now).source, 'Chưa rõ');
  assert.equal(pickOrderSource('', now).source, 'Chưa rõ');
});

test('chương trình ra đơn: mã giảm giá + ưu đãi, không có → "Không dùng ưu đãi nào"', () => {
  assert.deepEqual(programsOf({ coupon: 'tet10', promotions: ['Quà tặng muối'] }).map((x) => x[1]), ['Mã giảm giá TET10', 'Ưu đãi: Quà tặng muối']);
  assert.deepEqual(programsOf({ coupon: '', promotions: [] }).map((x) => x[1]), ['Không dùng ưu đãi nào']);
});

test('phễu theo phiên + nguồn ra đơn + bài đăng + sản phẩm xem → mua', () => {
  const now = Date.parse('2026-12-10T12:00:00+07:00'); const r = resolveRange({ preset: '7' }, now); const t0 = r.start + 3600e3;
  let seq = 0; const ev = (sid, type, page, extra = {}) => ({ at: t0 + seq++, type, vid: 'v' + sid, sid, page, productId: '', source: '', campaign: '', ...extra });
  const events = [
    ev('s1', 'view', '/', { source: 'Facebook', campaign: 'bai-1' }), ev('s1', 'view', '/san-pham/mien-dong'), { ...ev('s1', 'cart', '/san-pham/mien-dong'), productId: 'P1' },
    ev('s1', 'view', '/thanh-toan'), ev('s1', 'order', ''),
    ev('s2', 'view', '/san-pham/mien-dong', { source: 'Trực tiếp' }),
    ev('s3', 'view', '/', { source: 'Google' }),
    ev('s4', 'cart', '/', { productId: 'P1' }),                   // phiên không có lượt xem → bỏ khỏi phễu
    { ...ev('s5', 'view', '/'), at: r.start - 1, source: 'Zalo' }, // ngoài kỳ
  ];
  const orders = [
    normalizeOrder({ code: 'D1', createdAt: t0 + 10, status: 'pending', customer: { phone: '0901' }, items: [{ productId: 'P1', name: 'Miến dong', qty: 2, price: 50000 }], total: 130000, coupon: 'giam10' }),
    normalizeOrder({ code: 'D2', createdAt: t0 + 20, status: 'confirmed', customer: { phone: '0902' }, items: [{ productId: 'P2', name: 'Rong biển', qty: 1, price: 90000 }], total: 90000 }),
    normalizeOrder({ code: 'D3', createdAt: t0 + 30, status: 'cancelled', customer: { phone: '0903' }, items: [], total: 500000 }),
  ];
  const rep = sourceReport({ events, orders, orderSources: { D1: { source: 'facebook', campaign: 'bai-1' } }, range: r, products: [{ id: 'P1', slug: 'mien-dong', name: 'Miến dong [GIẢ]' }] });
  assert.equal(rep.total.sessions, 3); assert.equal(rep.total.visitors, 3);
  assert.deepEqual(rep.funnel.map((f) => f.n), [3, 2, 1, 1, 1]);
  assert.equal(rep.funnel[1].pct, 66.7);
  assert.equal(rep.total.orders, 2); assert.equal(rep.total.revenue, 220000); assert.equal(rep.total.ordersWithSource, 1);
  const fb = rep.sources.find((x) => x.name === 'Facebook');
  assert.deepEqual([fb.sessions, fb.orders, fb.revenue, fb.rate], [1, 1, 130000, 100]);
  assert.equal(rep.sources.find((x) => x.name === 'Chưa rõ').orders, 1, 'đơn không có nguồn → Chưa rõ');
  assert.equal(rep.campaigns[0].name, 'Facebook · bai-1');
  const p1 = rep.products.find((x) => x.id === 'P1');
  assert.deepEqual([p1.name, p1.views, p1.carts, p1.orders, p1.qty, p1.revenue, p1.rate], ['Miến dong [GIẢ]', 2, 2, 1, 2, 100000, 50]);
  assert.equal(rep.programs.find((x) => x.name === 'Mã giảm giá GIAM10').orders, 1);
});
