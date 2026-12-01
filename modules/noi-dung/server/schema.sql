-- Gói "Nội dung & ảnh" – bảng dữ liệu cho PostgreSQL. Chỉ THÊM bảng nd_*, không sửa bảng nào của Polome.
-- Thời gian lưu dạng số mili-giây (bigint) như store-json.js, để kho mới trả đúng kiểu cho service.
-- MySQL: đổi jsonb → JSON, text → VARCHAR(n)/TEXT, boolean → TINYINT(1), bigserial → BIGINT AUTO_INCREMENT; giữ nguyên tên cột.
-- Gỡ gói: DROP TABLE nd_log, nd_seo, nd_menu, nd_posts, nd_banners, nd_media;  (SAO LƯU TRƯỚC)
--
-- Trước khi tạo: KIỂM TRA Polome đã có bảng banner / media / bài viết chưa (Bước 0 trong CLAUDE.md).
-- Có rồi thì viết kho (store) đọc/ghi bảng sẵn có của Polome thay vì tạo bảng trùng.

CREATE TABLE IF NOT EXISTS nd_media (
  id          text PRIMARY KEY,               -- 'md_...'
  key         text NOT NULL UNIQUE,           -- đường dẫn file trong kho ảnh: '2026-12/ten-anh-abc.jpg'
  url         text NOT NULL,                  -- '/media/nd/2026-12/ten-anh-abc.jpg'
  mime        text NOT NULL,
  width       integer NOT NULL,
  height      integer NOT NULL,
  bytes       integer NOT NULL,
  alt         text NOT NULL,                  -- mô tả ảnh (bắt buộc, ≥ 3 ký tự)
  title       text NOT NULL DEFAULT '',
  filename    text NOT NULL DEFAULT '',
  variants    jsonb NOT NULL DEFAULT '[]',    -- [{width, height, format:'webp'|'png', url, key, bytes}]
  engine      text NOT NULL DEFAULT 'none',   -- sharp | node | none
  note        text NOT NULL DEFAULT '',
  generated   boolean NOT NULL DEFAULT false, -- ảnh bìa do gói tạo
  search_text text NOT NULL DEFAULT '',       -- tên file + mô tả, không dấu, chữ thường (để tìm)
  created_at  bigint NOT NULL,
  "by"        text NOT NULL DEFAULT ''      -- người tải (tên cột phải để trong ngoặc kép: BY là từ khoá SQL)
);
CREATE INDEX IF NOT EXISTS nd_media_created ON nd_media (created_at DESC);

CREATE TABLE IF NOT EXISTS nd_banners (
  id              text PRIMARY KEY,           -- 'bn_...'
  title           text NOT NULL DEFAULT '',
  eyebrow         text NOT NULL DEFAULT '',
  sub             text NOT NULL DEFAULT '',
  cta             text NOT NULL DEFAULT '',
  link            text NOT NULL,
  bg              text NOT NULL DEFAULT '#FFE3C2',
  image_id        text REFERENCES nd_media(id) ON DELETE RESTRICT,
  image_mobile_id text REFERENCES nd_media(id) ON DELETE RESTRICT,
  alt             text NOT NULL DEFAULT '',
  start_at        bigint,                     -- null = hiện ngay
  end_at          bigint,                     -- null = hiện mãi
  active          boolean NOT NULL DEFAULT true,
  "order"         integer NOT NULL DEFAULT 999,
  created_at      bigint,
  updated_at      bigint,
  updated_by      text
);

CREATE TABLE IF NOT EXISTS nd_posts (
  id             text PRIMARY KEY,            -- 'bv_...'
  kind           text NOT NULL CHECK (kind IN ('article', 'page')),
  title          text NOT NULL,
  slug           text NOT NULL,
  category       text NOT NULL DEFAULT '',
  excerpt        text NOT NULL DEFAULT '',
  html           text NOT NULL DEFAULT '',    -- ĐÃ LỌC bằng sanitizeHtml trước khi lưu
  cover_id       text REFERENCES nd_media(id) ON DELETE SET NULL,
  cover_alt      text NOT NULL DEFAULT '',
  status         text NOT NULL CHECK (status IN ('draft', 'published')),
  publish_at     bigint,                      -- tương lai = hẹn giờ
  featured       boolean NOT NULL DEFAULT false,
  product_ids    jsonb NOT NULL DEFAULT '[]',
  seo            jsonb NOT NULL DEFAULT '{}', -- {title, description, canonical, ogImage, noindex}
  read_minutes   integer NOT NULL DEFAULT 1,
  published_once boolean NOT NULL DEFAULT false,
  created_at     bigint NOT NULL,
  updated_at     bigint NOT NULL,
  updated_by     text,
  UNIQUE (kind, slug)
);
CREATE INDEX IF NOT EXISTS nd_posts_public ON nd_posts (kind, status, publish_at DESC);

CREATE TABLE IF NOT EXISTS nd_menu (
  id         integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),   -- chỉ một bản ghi
  items      jsonb NOT NULL,                                 -- [{label, short, tiny, link, highlight, hidden, columns:[{title, links:[{label, link}]}]}]
  updated_at bigint
);

CREATE TABLE IF NOT EXISTS nd_seo (
  path        text PRIMARY KEY,               -- '/', '/san-pham', '/danh-muc/sua'
  title       text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  canonical   text NOT NULL DEFAULT '',
  og_image    text NOT NULL DEFAULT '',
  noindex     boolean NOT NULL DEFAULT false,
  updated_at  bigint,
  updated_by  text
);

CREATE TABLE IF NOT EXISTS nd_log (
  id     bigserial PRIMARY KEY,
  at     bigint NOT NULL,
  actor  text NOT NULL,
  action text NOT NULL,
  detail text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS nd_log_at ON nd_log (at DESC);
