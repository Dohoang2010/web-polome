-- Bảng của gói CSKH (đánh giá, chat, gọi lại) – PostgreSQL. Chỉ THÊM bảng cskh_*, không sửa bảng của Polome.
-- MySQL: đổi BIGSERIAL → BIGINT AUTO_INCREMENT, JSONB → JSON, TIMESTAMPTZ → không dùng (mốc giờ để BIGINT ms như dưới), bỏ "IF NOT EXISTS" ở index nếu bản cũ.
-- Mốc thời gian lưu BIGINT (mili giây từ 1970, như Date.now()) để giống kho JSON của bản thử.
-- Gỡ gói: DROP TABLE cskh_messages, cskh_conversations, cskh_reviews, cskh_uploads, cskh_callbacks, cskh_log;

CREATE TABLE IF NOT EXISTS cskh_reviews (
  id            TEXT PRIMARY KEY,                 -- 'rv' + 16 hex
  product_id    TEXT NOT NULL,
  product_name  TEXT NOT NULL DEFAULT '',
  user_id       TEXT NOT NULL,                    -- id tài khoản khách Polome
  phone         TEXT NOT NULL DEFAULT '',         -- chỉ hiện ở trang quản trị
  display_name  TEXT NOT NULL,
  stars         SMALLINT NOT NULL CHECK (stars BETWEEN 1 AND 5),
  text          TEXT NOT NULL,
  photos        JSONB NOT NULL DEFAULT '[]',      -- [{id, url}] – chỉ ảnh do chính khách tải lên
  verified      BOOLEAN NOT NULL DEFAULT FALSE,   -- "Đã mua hàng" (hook hasPurchased)
  status        TEXT NOT NULL CHECK (status IN ('pending','approved','hidden')),
  reply         TEXT NOT NULL DEFAULT '',
  reply_at      BIGINT,
  reply_by      TEXT NOT NULL DEFAULT '',
  created_at    BIGINT NOT NULL,
  updated_at    BIGINT NOT NULL,
  UNIQUE (product_id, user_id)                     -- mỗi khách 1 bài / sản phẩm (gửi lại = sửa)
);
CREATE INDEX IF NOT EXISTS cskh_reviews_product_status ON cskh_reviews (product_id, status);
CREATE INDEX IF NOT EXISTS cskh_reviews_status ON cskh_reviews (status, updated_at DESC);

CREATE TABLE IF NOT EXISTS cskh_uploads (
  id          TEXT PRIMARY KEY,                   -- 'up' + 20 hex
  url         TEXT NOT NULL,                      -- do hook saveUpload của Polome trả về
  kind        TEXT NOT NULL CHECK (kind IN ('image','video')),
  purpose     TEXT NOT NULL CHECK (purpose IN ('review','chat')),
  owner       TEXT NOT NULL,                      -- 'u:<userId>' (đánh giá) | 'c:<mã cuộc chat>' (chat)
  size        INTEGER NOT NULL,
  created_at  BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS cskh_conversations (
  id                TEXT PRIMARY KEY,             -- 'c' + 24 hex, máy chủ tạo, ai biết mã mới đọc được
  user_id           TEXT,                         -- gắn tài khoản khi khách đăng nhập → chỉ tài khoản đó đọc được
  name              TEXT NOT NULL DEFAULT '',
  phone             TEXT NOT NULL DEFAULT '',
  page              TEXT NOT NULL DEFAULT '',     -- trang khách đang xem khi nhắn
  msg_count         INTEGER NOT NULL DEFAULT 0,
  unread_shop       INTEGER NOT NULL DEFAULT 0,   -- tin khách shop chưa đọc
  unread_customer   INTEGER NOT NULL DEFAULT 0,   -- tin shop khách chưa đọc
  customer_read_id  BIGINT NOT NULL DEFAULT 0,
  last_text         TEXT NOT NULL DEFAULT '',
  last_from         TEXT NOT NULL DEFAULT '',
  last_at           BIGINT NOT NULL,
  created_at        BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS cskh_conv_last ON cskh_conversations (last_at DESC);
CREATE INDEX IF NOT EXISTS cskh_conv_user ON cskh_conversations (user_id, last_at DESC);

CREATE TABLE IF NOT EXISTS cskh_messages (
  id        BIGSERIAL PRIMARY KEY,                -- tăng dần: khách hỏi "tin sau id X"
  conv_id   TEXT NOT NULL REFERENCES cskh_conversations(id) ON DELETE CASCADE,
  at        BIGINT NOT NULL,
  "from"    TEXT NOT NULL CHECK ("from" IN ('customer','shop','auto','system')),
  text      TEXT NOT NULL DEFAULT '',
  staff     TEXT NOT NULL DEFAULT '',
  attach    JSONB                                  -- {type:'image'|'video', url} | {type:'product', id, name, price, image, url, invite} | {type:'order', code, total, status, date, summary}
);
CREATE INDEX IF NOT EXISTS cskh_messages_conv ON cskh_messages (conv_id, id);

CREATE TABLE IF NOT EXISTS cskh_callbacks (
  id               TEXT PRIMARY KEY,              -- 'cb' + 16 hex
  phone            TEXT NOT NULL,
  product_id       TEXT NOT NULL DEFAULT '',
  product_name     TEXT NOT NULL DEFAULT '',
  page             TEXT NOT NULL DEFAULT '',
  user_id          TEXT,
  status           TEXT NOT NULL CHECK (status IN ('new','called','no_answer','done','spam')),
  note             TEXT NOT NULL DEFAULT '',
  handled_by       TEXT NOT NULL DEFAULT '',
  repeat           INTEGER NOT NULL DEFAULT 0,    -- số lần khách bấm lại khi yêu cầu còn mở
  consent_version  TEXT NOT NULL,                 -- phiên bản câu đồng ý khách thấy khi gửi
  consent_at       BIGINT NOT NULL,
  created_at       BIGINT NOT NULL,
  updated_at       BIGINT NOT NULL
);
CREATE INDEX IF NOT EXISTS cskh_callbacks_phone ON cskh_callbacks (phone, created_at DESC);
CREATE INDEX IF NOT EXISTS cskh_callbacks_status ON cskh_callbacks (status, created_at DESC);

CREATE TABLE IF NOT EXISTS cskh_log (
  id      BIGSERIAL PRIMARY KEY,
  at      BIGINT NOT NULL,
  area    TEXT NOT NULL,                          -- review | chat | callback
  actor   TEXT NOT NULL,
  action  TEXT NOT NULL
);
