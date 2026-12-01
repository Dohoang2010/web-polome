// Nối gói 16 "Hạng khách & quà tặng" (modules/hang-qua) với Polome.
// Hạng tính từ đơn không huỷ (+ chi tiêu cũ CRM đẩy sang). Bảng hạng & công tắc giảm giá theo hạng ở gói 09 (Admin › Quà tặng & hạng) – đang TẮT.
// Khách chọn vị quà ở giỏ; vị đi vào đơn (dòng 🎁 ở trang đơn).
const { createHangQua, configFromEnv } = require('../modules/hang-qua/server/index.js');
const { all, get } = require('./db');

const ms = s => new Date(String(s).replace(' ', 'T') + '+07:00').getTime();
module.exports = createHangQua({
  config: { ...configFromEnv(process.env), loginUrl: '/dang-nhap?back=/tai-khoan' },
  hooks: {
    // Chỉ đơn còn tính (không huỷ) – trạng thái gửi đi là "delivered" để luật "bỏ đơn huỷ / hoàn" của gói không loại nhầm đơn "Hoàn thành"
    listOrders: async ({ phone }) => {
      const list = all("SELECT code, phone, total, created_at FROM orders WHERE phone = ? AND status != 'cancelled'", phone)
        .map(o => ({ code: o.code, phone: o.phone, total: o.total, status: 'delivered', createdAt: ms(o.created_at) }));
      const c = get('SELECT spent FROM crm_customers WHERE phone = ?', phone);
      if (c && c.spent > 0) list.push({ code: 'CRM-' + phone, phone, total: c.spent, status: 'delivered', createdAt: Date.UTC(2000, 0, 1) });
      return list;
    },
    getTierSettings: async () => (await require('./khuyen-mai').service.loadPromo()).settings.tiers,
    quote: (body, user) => require('./khuyen-mai').service.quote(body, user),
  },
});
