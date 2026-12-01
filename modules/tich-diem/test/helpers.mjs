// Đồ dùng chung cho các bài kiểm thử: kho trong bộ nhớ, đồng hồ giả (giờ Việt Nam), khách giả. Dữ liệu GIẢ.
import { createLoyaltyService } from '../server/service.js';
import { createJsonStore } from '../server/store-json.js';

/** Mốc thời gian theo giờ Việt Nam: vn('2026-12-01', '09:00') */
export const vn = (day, hm = '09:00') => Date.parse(`${day}T${hm}:00+07:00`);

export const CUSTOMERS = {
  '0912000001': { exists: true, name: 'Khách Giả Một', email: 'mot@vidu.test', orderCount: 3 },     // khách cũ, có thể là người giới thiệu
  '0912000002': { exists: true, name: 'Khách Giả Hai', orderCount: 0 },                             // khách mới
  '0912000003': { exists: true, name: 'Khách Giả Ba', orderCount: 0 },
  '0912000004': { exists: true, name: 'Khách Bị Khoá', orderCount: 2, blocked: true },
  '0912000005': { exists: true, name: 'Khách Đã Mua', orderCount: 1 },
};

export function setup({ at = vn('2026-12-01'), customers = CUSTOMERS } = {}) {
  const clock = { t: at };
  const mails = []; const notes = [];
  const store = createJsonStore(null);
  const svc = createLoyaltyService({
    store, now: () => clock.t, siteUrl: 'http://127.0.0.1:5204', shopName: 'Polome',
    hooks: {
      findCustomer: async (p) => customers[p] || null,
      customerNames: async (ps) => Object.fromEntries(ps.map((p) => [p, (customers[p] || {}).name || ''])),
      sendEmail: async (m) => { mails.push(m); }, notifyShop: async (t) => { notes.push(t); },
    },
  });
  return { svc, store, clock, mails, notes, user: (phone) => ({ id: phone, phone }) };
}

/** Đơn giả: tiền hàng, mã đơn. */
export const order = (code, phone, goods, extra = {}) => ({ orderCode: code, phone, goodsTotal: goods, orderTotal: goods + 30000, lines: [{ productId: 'sp1', category: 'dac-san', total: goods }], ...extra });
