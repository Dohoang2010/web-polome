-- Bảng của gói "Admin: đơn hàng, thống kê, thành viên" (tiền tố bc_). PostgreSQL 13+.
-- Gói KHÔNG tạo / sửa bảng đơn hàng hay khách hàng của Polome: những thứ đó đọc qua hook (listOrders, listCustomers…).
-- Sao lưu CSDL trước khi chạy. Gỡ gói: DROP các bảng bc_* dưới đây.
--
-- MySQL 8: đổi BIGSERIAL → BIGINT AUTO_INCREMENT PRIMARY KEY, TEXT giữ nguyên, JSONB → JSON,
--          "CREATE INDEX IF NOT EXISTS" → "CREATE INDEX" (chạy 1 lần), bảng dùng ENGINE=InnoDB DEFAULT CHARSET=utf8mb4.

-- Sự kiện truy cập ẩn danh từ script theo-doi.js (lượt xem trang, thêm giỏ) + bước "Đặt đơn" do hook orderCreated ghi.
-- Không có tên, SĐT, email, IP. Dọn bằng runScheduled() sau POLOME_ADMIN_EVENT_RETENTION_DAYS ngày (mặc định 400).
CREATE TABLE IF NOT EXISTS bc_events (
  id          BIGSERIAL PRIMARY KEY,
  at          BIGINT      NOT NULL,              -- thời điểm (ms, giờ máy chủ)
  type        VARCHAR(10) NOT NULL,              -- view | cart | order
  vid         VARCHAR(40) NOT NULL,              -- mã khách ngẫu nhiên trong trình duyệt
  sid         VARCHAR(40) NOT NULL,              -- mã phiên (đổi sau 30 phút không hoạt động)
  page        VARCHAR(160) NOT NULL DEFAULT '',  -- đường dẫn, không có ?query
  product_id  VARCHAR(80) NOT NULL DEFAULT '',   -- với 'cart'
  source      VARCHAR(40) NOT NULL DEFAULT '',   -- với 'view': Facebook, Zalo, Google, Trực tiếp…
  campaign    VARCHAR(60) NOT NULL DEFAULT '',   -- với 'view': tên bài (?cd= / utm_campaign)
  device      VARCHAR(10) NOT NULL DEFAULT ''    -- mobile | tablet | desktop
);
CREATE INDEX IF NOT EXISTS bc_events_at ON bc_events (at);

-- Nguồn của từng đơn (đọc từ cookie pl_src lúc lưu đơn). Khoá = mã đơn của Polome.
CREATE TABLE IF NOT EXISTS bc_order_sources (
  order_code  VARCHAR(40) PRIMARY KEY,
  source      VARCHAR(40) NOT NULL,
  campaign    VARCHAR(60) NOT NULL DEFAULT '',
  landing     VARCHAR(120) NOT NULL DEFAULT '',
  vid         VARCHAR(40) NOT NULL DEFAULT '',
  sid         VARCHAR(40) NOT NULL DEFAULT '',
  at          BIGINT NOT NULL
);

-- Lịch sử trạng thái đơn: mỗi lần đổi ở trang này (via='admin') hoặc Polome báo qua hook orderStatusChanged (via='polome').
CREATE TABLE IF NOT EXISTS bc_status_history (
  id          BIGSERIAL PRIMARY KEY,
  order_code  VARCHAR(40) NOT NULL,
  from_status VARCHAR(20) NOT NULL DEFAULT '',
  to_status   VARCHAR(20) NOT NULL,
  at          BIGINT NOT NULL,
  by_name     VARCHAR(80) NOT NULL DEFAULT '',
  note        VARCHAR(300) NOT NULL DEFAULT '',
  via         VARCHAR(10) NOT NULL DEFAULT 'admin'
);
CREATE INDEX IF NOT EXISTS bc_status_history_code ON bc_status_history (order_code, at);

-- Nhật ký thao tác quản trị (đổi trạng thái, xuất CSV, dọn dữ liệu). Giữ khoảng 5.000 dòng gần nhất là đủ.
CREATE TABLE IF NOT EXISTS bc_log (
  id      BIGSERIAL PRIMARY KEY,
  at      BIGINT NOT NULL,
  what    VARCHAR(80) NOT NULL,
  by_name VARCHAR(80) NOT NULL DEFAULT '',
  detail  VARCHAR(500) NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS bc_log_at ON bc_log (at);

CREATE TABLE IF NOT EXISTS bc_meta (
  key   VARCHAR(60) PRIMARY KEY,
  value JSONB
);

-- Ánh xạ tên hàm của store-json.js → câu lệnh (store-postgres.js phải có ĐÚNG các hàm này, async):
--   insertEvent(e) / insertEvents(list)      INSERT INTO bc_events (...)            (list: 1 lệnh nhiều dòng)
--   listEvents({since, until})               SELECT ... WHERE at >= $1 AND at < $2  (trả {at, type, vid, sid, page, productId, source, campaign, device})
--   deleteEventsBefore(ts) → số dòng          DELETE FROM bc_events WHERE at < $1
--   upsertOrderSource(code, rec)             INSERT ... ON CONFLICT (order_code) DO UPDATE
--   getOrderSource(code)                     SELECT ... WHERE order_code = $1        (null nếu không có)
--   mapOrderSources(codes) → {code: rec}     SELECT ... WHERE order_code = ANY($1)
--   insertStatusHistory(h) / listStatusHistory(code)  (sắp theo at tăng dần; trả {code, from, to, at, by, note, via})
--   addLog(entry) / listLog(limit)           (listLog: mới nhất trước)
--   getMeta(key) / setMeta(key, value)
