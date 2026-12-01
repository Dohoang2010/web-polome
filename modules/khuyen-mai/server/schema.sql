-- Bảng cho gói Khuyến mãi & sự kiện (PostgreSQL). Gói chỉ THÊM bảng km_*, không sửa bảng sản phẩm / đơn của Polome.
-- Sao lưu CSDL trước khi chạy. Gỡ gói: DROP TABLE km_log, km_coupon_use, km_setting, km_item;
-- MySQL 8: đổi JSONB → JSON, BIGINT giữ nguyên, TEXT PRIMARY KEY → VARCHAR(64), bỏ "IF NOT EXISTS" ở CREATE INDEX nếu bản cũ không hỗ trợ.
--
-- Vì sao 1 bảng km_item cho 5 loại: mỗi loại (flash, combo, coupon, gift, event) có cấu trúc lồng (danh sách sản phẩm, mốc quà, khối nội dung)
-- và luôn được đọc nguyên cả danh sách để tính giá (vài chục dòng). Lưu JSON giúp store-postgres.js chỉ cần 4 hàm giống store-json.js.
-- Ngày giờ lưu dạng mili giây (BIGINT, giờ chuẩn UTC) như trong JSON.

CREATE TABLE IF NOT EXISTS km_item (
  kind        TEXT   NOT NULL CHECK (kind IN ('flash', 'combo', 'coupon', 'gift', 'event')),
  id          TEXT   NOT NULL,              -- id; riêng mã giảm giá: chính là mã (in hoa)
  data        JSONB  NOT NULL,              -- bản ghi đầy đủ (xem server/config.js normalizeXxx)
  updated_at  BIGINT NOT NULL,
  PRIMARY KEY (kind, id)
);
-- Đường dẫn trang sự kiện không trùng
CREATE UNIQUE INDEX IF NOT EXISTS km_item_event_slug ON km_item ((data->>'slug')) WHERE kind = 'event';

CREATE TABLE IF NOT EXISTS km_setting (
  key    TEXT PRIMARY KEY,                  -- 'settings'
  value  JSONB NOT NULL                     -- { tiers, rules, multiBuy, display }
);

-- Lượt dùng mã: đếm "tổng lượt" và "mỗi SĐT 1 lần". Đơn huỷ/hoàn → status 'released' (không tính).
CREATE TABLE IF NOT EXISTS km_coupon_use (
  id          BIGSERIAL PRIMARY KEY,
  code        TEXT   NOT NULL,
  phone       TEXT   NOT NULL,
  order_code  TEXT   NOT NULL,
  at          BIGINT NOT NULL,
  status      TEXT   NOT NULL DEFAULT 'used' CHECK (status IN ('used', 'released')),
  discount    BIGINT NOT NULL DEFAULT 0,
  released_at BIGINT
);
CREATE INDEX IF NOT EXISTS km_coupon_use_code ON km_coupon_use (code, status);
CREATE INDEX IF NOT EXISTS km_coupon_use_order ON km_coupon_use (order_code);

CREATE TABLE IF NOT EXISTS km_log (
  id      BIGSERIAL PRIMARY KEY,
  at      BIGINT NOT NULL,
  action  TEXT   NOT NULL,
  detail  TEXT   NOT NULL DEFAULT '',
  by_name TEXT   NOT NULL DEFAULT ''
);

-- Gợi ý cho store-postgres.js (cùng tên hàm với store-json.js):
--   listItems(kind)          SELECT data FROM km_item WHERE kind=$1 ORDER BY updated_at
--   getItem(kind, id)        SELECT data FROM km_item WHERE kind=$1 AND id=$2
--   upsertItem(kind, rec)    INSERT ... ON CONFLICT (kind, id) DO UPDATE SET data=EXCLUDED.data, updated_at=EXCLUDED.updated_at
--                            (id = rec.code với kind='coupon', còn lại rec.id)
--   deleteItem(kind, id)     DELETE FROM km_item WHERE kind=$1 AND id=$2
--   getSettings/saveSettings km_setting key='settings'
--   insertCouponUse(u)       INSERT INTO km_coupon_use (code, phone, order_code, at, status, discount)
--   updateCouponUsesByOrder  UPDATE km_coupon_use SET status=$2, released_at=$3 WHERE order_code=$1 → trả số dòng
--   countCouponUses(code, phone)  SELECT count(*), count(*) FILTER (WHERE phone=$2) FROM km_coupon_use WHERE code=$1 AND status='used'
--   couponUseTotals()        SELECT code, count(*) FROM km_coupon_use WHERE status='used' GROUP BY code
--   withLock(fn)             BEGIN; SELECT pg_advisory_xact_lock(90909); ...fn...; COMMIT   (khoá khi đặt đơn để không vượt lượt mã)
--   addLog / listLog         km_log
