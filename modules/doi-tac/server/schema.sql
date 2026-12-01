-- =====================================================================
-- Module Đối tác (affiliate) cho Polome – bảng dữ liệu PostgreSQL (13+).
-- Mỗi bảng ứng với một nhóm hàm trong server/store-json.js. Dev viết store-postgres.js
-- có CÙNG tên hàm, đọc/ghi các bảng này, rồi truyền vào createAffiliate({ store }).
--
-- Thời gian: code dùng số mili-giây (Date.now()). Khi đọc/ghi:
--   ghi:  to_timestamp($1 / 1000.0)
--   đọc:  (extract(epoch from cot) * 1000)::bigint
-- Tiền: đồng, số nguyên (bigint). Tỉ lệ %: numeric(5,2).
--
-- withLock(fn): bọc fn trong 1 transaction và khoá chung để 2 yêu cầu không ghi chồng nhau, ví dụ:
--   BEGIN; SELECT pg_advisory_xact_lock(hashtext('polome_aff')); ...; COMMIT;
--
-- Ghi chú MySQL 8 (nếu Polome dùng MySQL):
--   jsonb → JSON; timestamptz → DATETIME(3) (lưu giờ UTC); bigserial → BIGINT AUTO_INCREMENT;
--   boolean → TINYINT(1); bỏ mệnh đề WHERE của chỉ mục một phần (MySQL không có partial index);
--   CHECK chạy từ MySQL 8.0.16; khoá chung dùng GET_LOCK('polome_aff', 10) / RELEASE_LOCK.
-- =====================================================================

-- Đối tác. Một tài khoản Polome (user_id) / một SĐT chỉ đăng ký một lần.
CREATE TABLE aff_partners (
  code            varchar(16)  PRIMARY KEY,                 -- mã đối tác, chữ in hoa + số
  user_id         varchar(64)  NOT NULL DEFAULT '',          -- id tài khoản khách Polome
  name            varchar(80)  NOT NULL,
  phone           varchar(15)  NOT NULL UNIQUE,
  email           varchar(120) NOT NULL,
  channel         varchar(300) NOT NULL DEFAULT '',          -- kênh bán: link Facebook / TikTok / nhóm Zalo
  bank_name       varchar(60)  NOT NULL,
  bank_account    varchar(30)  NOT NULL,                     -- NHẠY CẢM: chỉ người có quyền affiliate.pay xem đủ
  account_holder  varchar(80)  NOT NULL,
  id_number       varchar(20)  NOT NULL,                     -- NHẠY CẢM: CCCD hoặc MST, dùng để khai thuế TNCN
  tax_type        varchar(12)  NOT NULL DEFAULT 'individual' CHECK (tax_type IN ('individual', 'commit08', 'business')),
  status          varchar(10)  NOT NULL DEFAULT 'pending'    CHECK (status IN ('pending', 'approved', 'rejected', 'locked')),
  registered_at   timestamptz  NOT NULL,
  approved_at     timestamptz,
  approved_by     varchar(80)  NOT NULL DEFAULT '',
  note            varchar(300) NOT NULL DEFAULT '',
  consent_at      timestamptz  NOT NULL                      -- lúc đối tác đồng ý cho xử lý CCCD / tài khoản ngân hàng
);
CREATE UNIQUE INDEX aff_partners_user ON aff_partners (user_id) WHERE user_id <> '';

-- Lượt bấm link. Máy chủ cấp id, trình duyệt chỉ giữ id trong cookie pl_aff.
CREATE TABLE aff_clicks (
  id            varchar(24)  PRIMARY KEY,                   -- 'LB' + 16 ký tự ngẫu nhiên
  at            timestamptz  NOT NULL,
  partner_code  varchar(16)  NOT NULL REFERENCES aff_partners (code),
  page          varchar(120) NOT NULL DEFAULT '',
  vid           varchar(40)  NOT NULL DEFAULT '',           -- mã máy khách (localStorage), để giới hạn spam
  phone         varchar(15)  NOT NULL DEFAULT '',           -- SĐT đã nối (đặt ở máy khác vẫn tính)
  linked_at     timestamptz,
  device        varchar(20)  NOT NULL DEFAULT ''
);
CREATE INDEX aff_clicks_at       ON aff_clicks (at);
CREATE INDEX aff_clicks_phone_at ON aff_clicks (phone, at) WHERE phone <> '';
CREATE INDEX aff_clicks_partner  ON aff_clicks (partner_code, at);

-- Kỳ thanh toán (chốt từ ngày trả hằng tháng).
CREATE TABLE aff_periods (
  id              varchar(40)  PRIMARY KEY,                 -- 'KY' + yyMMdd + '-' + mã đối tác
  partner_code    varchar(16)  NOT NULL REFERENCES aff_partners (code),
  closed_at       timestamptz  NOT NULL,
  month           char(7)      NOT NULL,                    -- 'YYYY-MM' (giờ Việt Nam) – dùng cho báo cáo thuế theo tháng
  order_count     integer      NOT NULL,
  gross           bigint       NOT NULL,                    -- tổng hoa hồng các đơn vào kỳ
  adjustment      bigint       NOT NULL DEFAULT 0,          -- âm: trừ lại đơn hoàn hàng sau khi đã trả
  taxable         bigint       NOT NULL,                    -- thu nhập tính thuế = gross + adjustment
  tax             bigint       NOT NULL,                    -- thuế TNCN khấu trừ
  net             bigint       NOT NULL,                    -- thực nhận
  tax_type        varchar(12)  NOT NULL,
  status          varchar(8)   NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid')),
  paid_at         timestamptz,
  txn_ref         varchar(60)  NOT NULL DEFAULT '',          -- mã giao dịch chuyển khoản
  paid_by         varchar(80)  NOT NULL DEFAULT '',
  order_codes     jsonb        NOT NULL DEFAULT '[]',
  deducted_codes  jsonb        NOT NULL DEFAULT '[]',
  note            varchar(200) NOT NULL DEFAULT ''
);
CREATE INDEX aff_periods_month   ON aff_periods (month);
CREATE INDEX aff_periods_partner ON aff_periods (partner_code, closed_at);

-- Đơn gắn đối tác (chỉ đơn được tính cho một đối tác; đơn thường của Polome không vào đây).
CREATE TABLE aff_orders (
  code          varchar(40)  PRIMARY KEY,                   -- mã đơn Polome
  at            timestamptz  NOT NULL,
  phone         varchar(15)  NOT NULL,
  user_id       varchar(64)  NOT NULL DEFAULT '',
  partner_code  varchar(16)  NOT NULL REFERENCES aff_partners (code),
  source        varchar(16)  NOT NULL CHECK (source IN ('link', 'other_device', 'zalo', 'manual', 'self')),
  click_id      varchar(24)  NOT NULL DEFAULT '',
  click_at      timestamptz,
  goods_total   bigint       NOT NULL,                      -- tiền hàng khách trả, sau giảm giá, không gồm ship
  order_total   bigint       NOT NULL,
  rate          numeric(5,2) NOT NULL,                      -- % bình quân đã chốt lúc đặt
  commission    bigint       NOT NULL,
  lines         jsonb        NOT NULL DEFAULT '[]',         -- chi tiết từng dòng: productId, base, rate, commission, basis, campaign
  campaigns     jsonb        NOT NULL DEFAULT '[]',
  status        varchar(12)  NOT NULL CHECK (status IN ('pending', 'delivered', 'cancelled', 'returned', 'not_counted')),
  delivered_at  timestamptz,
  period_id     varchar(40)  REFERENCES aff_periods (id),   -- kỳ đã trả đơn này
  deducted_in   varchar(40)  REFERENCES aff_periods (id),   -- kỳ đã trừ lại (hoàn hàng sau khi trả)
  updated_at    timestamptz  NOT NULL,
  items_text    varchar(300) NOT NULL DEFAULT '',
  assigned_by   varchar(80)  NOT NULL DEFAULT 'web',        -- 'web' hoặc tên người gán tay
  note          varchar(500) NOT NULL DEFAULT ''
);
CREATE INDEX aff_orders_partner ON aff_orders (partner_code, at);
CREATE INDEX aff_orders_status  ON aff_orders (status);
CREATE INDEX aff_orders_at      ON aff_orders (at);

-- % hoa hồng theo sản phẩm. Không có dòng = sản phẩm chưa tham gia chương trình.
CREATE TABLE aff_product_rates (
  product_id  varchar(40)  PRIMARY KEY,                     -- id sản phẩm Polome
  rate        numeric(5,2),                                 -- NULL = dùng % mặc định theo nguồn
  excluded    boolean      NOT NULL DEFAULT false,          -- "Loại bỏ": 0%
  since       timestamptz  NOT NULL,
  updated_at  timestamptz  NOT NULL,
  updated_by  varchar(80)  NOT NULL DEFAULT ''
);

-- % hoa hồng theo nhóm hàng (danh mục) – phần bổ sung cho Polome, HCK không có.
CREATE TABLE aff_category_rates (
  category    varchar(80)  PRIMARY KEY,                     -- slug danh mục, vd 'sua'
  rate        numeric(5,2),
  excluded    boolean      NOT NULL DEFAULT false,
  updated_at  timestamptz  NOT NULL,
  updated_by  varchar(80)  NOT NULL DEFAULT ''
);

-- Chiến dịch riêng: mức % riêng cho 1 hoặc nhiều đối tác, có thời hạn.
CREATE TABLE aff_campaigns (
  id            varchar(20)  PRIMARY KEY,
  name          varchar(100) NOT NULL,
  partners      jsonb        NOT NULL,                      -- ["MAITHU", ...]
  all_products  boolean      NOT NULL DEFAULT false,
  all_rate      numeric(5,2),
  rates         jsonb        NOT NULL DEFAULT '{}',         -- {"<productId>": 15, ...}
  start_at      timestamptz  NOT NULL,
  end_at        timestamptz,                                -- NULL = không giới hạn
  status        varchar(8)   NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'stopped')),
  created_at    timestamptz  NOT NULL,
  created_by    varchar(80)  NOT NULL DEFAULT '',
  updated_at    timestamptz  NOT NULL
);

-- Cấu hình (key 'config') và mốc chạy nền (key 'lastClosedMonth').
CREATE TABLE aff_settings (
  key    varchar(40) PRIMARY KEY,
  value  jsonb       NOT NULL
);

-- Nhật ký thao tác (duyệt, khoá, đổi %, chốt kỳ, trả tiền, xem dữ liệu nhạy cảm).
CREATE TABLE aff_log (
  id    bigserial    PRIMARY KEY,
  at    timestamptz  NOT NULL,
  area  varchar(40)  NOT NULL,
  ref   varchar(80)  NOT NULL DEFAULT '',
  text  varchar(1000) NOT NULL,
  actor varchar(80)  NOT NULL DEFAULT ''       -- trường 'by' trong code
);
CREATE INDEX aff_log_at ON aff_log (at);
