// Cửa vào của gói "Báo đơn mới". Dev Polome chỉ cần import file này.
import { createBaoDonService } from './service.js';
import { createBaoDonRouter } from './express-router.js';
import { configFromEnv, secretsFromEnv } from './config.js';

/**
 * @param {object} o
 * @param {object} o.store kho dữ liệu (createJsonStore khi thử, kho PostgreSQL khi chạy thật – xem schema.sql)
 * @param {Record<string,string|undefined>} [o.env] thường là process.env (đọc POLOME_BD_*, dự phòng POLOME_CSKH_*)
 * @param {object} [o.config] cấu hình thêm, đè lên giá trị đọc từ env (vd { adminOrderPath: '/admin/orders/{code}' })
 * @param {object} [o.hooks]
 *   sendEmail?({to, subject, text})            gửi email (dùng chung hàm của Polome / SMTP của gói 06)
 *   notifyShop?({kind, title, text, link})     kênh báo riêng của Polome (chuông trong admin…), tuỳ chọn
 *   listOrdersBetween?({from: Date, to: Date}) → đơn trong khoảng, cho tổng kết ngày (tuỳ chọn)
 */
export function createBaoDon({ store, env = {}, config = {}, hooks = {}, fetch, now, log } = {}) {
  const service = createBaoDonService({ store, config: { ...configFromEnv(env), ...config }, secrets: secretsFromEnv(env), hooks, fetch, now, log });
  let t1 = null, t2 = null;
  return {
    service,
    /** Router Express: app.use(bd.router({ express, hooks: { isAdmin, can?, adminName? } })) */
    router: (r) => createBaoDonRouter({ ...r, service }),
    /** HOOK 1 – gọi ngay sau khi lưu đơn / mua nhanh / yêu cầu gọi lại. Không ném lỗi, trả về rất nhanh (chỉ xếp hàng). */
    notifyNewOrder: (order) => service.notifyNewOrder(order),
    /** HOOK 2 – gọi khi đổi trạng thái đơn: { code, from, to, by?, reason?, total? }. */
    notifyStatusChange: (ev) => service.notifyStatusChange(ev),
    /** Bật máy chạy nền (chỉ ở 1 tiến trình nếu chạy PM2 cluster): gửi hàng đợi mỗi 5 giây, tổng kết ngày mỗi phút. */
    async start() {
      if (t1) return;
      const cfg = await service.getConfig();
      t1 = setInterval(() => { service.tick().catch(() => {}); }, cfg.queue.tickMs);
      t2 = setInterval(() => { service.runScheduled().catch(() => {}); }, 60000);
      if (t1.unref) { t1.unref(); t2.unref(); }
      service.tick().catch(() => {}); service.runScheduled().catch(() => {});
    },
    stop() { clearInterval(t1); clearInterval(t2); t1 = t2 = null; },
  };
}

export { createBaoDonService } from './service.js';
export { createBaoDonRouter } from './express-router.js';
export { createJsonStore } from './store-json.js';
export { buildRoutes, matchRoute, runRoute } from './routes.js';
export { DEFAULT_CONFIG, normalizeConfig, configFromEnv, secretsFromEnv, PERMS, STATUS_LABEL, ORDER_TYPE_LABEL } from './config.js';
export { formatOrderMessage, formatStatusMessage, formatDailyMessage, summarizeDay, maskPhone, money } from './format.js';
export { classifyResponse, nextDelayMs } from './queue.js';
export { ZALO_BOT_API, TELEGRAM_API } from './channels.js';
