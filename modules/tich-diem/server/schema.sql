-- Bảng dữ liệu của gói "Điểm danh, ví voucher, giới thiệu bạn bè, ví điểm" – PostgreSQL 13+.
-- Chỉ THÊM bảng loyal_*, không sửa bảng nào của Polome. Gỡ gói = DROP các bảng loyal_* (sao lưu trước).
-- Thời gian lưu dạng BIGINT mili-giây (giống store-json.js) để kho thật trả đúng kiểu như bản thử. Ngày điểm danh lưu 'YYYY-MM-DD' (giờ Việt Nam).
-- MySQL 8: đổi JSONB → JSON, TEXT giữ nguyên, BIGSERIAL → BIGINT AUTO_INCREMENT, "ON CONFLICT DO NOTHING" → "INSERT IGNORE",
--          pg_advisory_xact_lock → GET_LOCK('loyal', 20) / RELEASE_LOCK('loyal'); cột `key` là từ khoá của MySQL → đặt trong dấu `key`;
--          chỉ mục có WHERE (partial index) không có → để key NULL thay cho chuỗi rỗng rồi dùng UNIQUE thường.
--
-- withLock(fn) của kho thật: BEGIN; SELECT pg_advisory_xact_lock(hashtext('polome_loyal')); …fn…; COMMIT;
-- (một khoá chung cho mọi thao tác ghi điểm / voucher / giữ chỗ – shop nhỏ, đủ nhanh; chặn 2 đơn dùng trùng điểm).

CREATE TABLE IF NOT EXISTS loyal_checkins (
  id         TEXT PRIMARY KEY,
  day        CHAR(10) NOT NULL,              -- 'YYYY-MM-DD' giờ Việt Nam
  phone      VARCHAR(15) NOT NULL,
  at         BIGINT NOT NULL,
  source     VARCHAR(10) NOT NULL,           -- login | button
  streak     INT NOT NULL DEFAULT 1,
  points     INT NOT NULL DEFAULT 0,
  ledger_id  TEXT NOT NULL DEFAULT '',
  rewards    TEXT NOT NULL DEFAULT '',
  key        TEXT NOT NULL UNIQUE            -- DD:sdt:ngày → mỗi khách mỗi ngày 1 dòng
);
CREATE INDEX IF NOT EXISTS loyal_checkins_phone_day ON loyal_checkins (phone, day);
CREATE INDEX IF NOT EXISTS loyal_checkins_day ON loyal_checkins (day);

CREATE TABLE IF NOT EXISTS loyal_vouchers (
  code        VARCHAR(24) PRIMARY KEY,       -- VC + 10 ký tự
  phone       VARCHAR(15) NOT NULL,
  source      VARCHAR(20) NOT NULL,          -- DOUBLE_DATE | STREAK_10 | STREAK_20 | STREAK_30
  period      VARCHAR(10) NOT NULL,          -- ngày (ngày đôi) hoặc tháng (mốc chuỗi)
  name        TEXT NOT NULL,
  kind        VARCHAR(10) NOT NULL DEFAULT 'fixed',
  value       INT NOT NULL,
  min_order   INT NOT NULL DEFAULT 0,
  scope       JSONB NOT NULL DEFAULT '{"loai":"tatca","ds":[]}',
  starts_at   BIGINT NOT NULL,
  expires_at  BIGINT NOT NULL,
  status      VARCHAR(10) NOT NULL,          -- AVAILABLE | RESERVED | USED | EXPIRED | REVOKED
  order_code  VARCHAR(30) NOT NULL DEFAULT '',
  hold_id     VARCHAR(24) NOT NULL DEFAULT '',
  issued_at   BIGINT NOT NULL,
  updated_at  BIGINT NOT NULL,
  key         TEXT NOT NULL UNIQUE,          -- NGUỒN:sdt:kỳ → không cấp trùng
  note        TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS loyal_vouchers_phone ON loyal_vouchers (phone);
CREATE INDEX IF NOT EXISTS loyal_vouchers_status_exp ON loyal_vouchers (status, expires_at);
CREATE INDEX IF NOT EXISTS loyal_vouchers_issued ON loyal_vouchers (issued_at);

CREATE TABLE IF NOT EXISTS loyal_voucher_log (
  id          BIGSERIAL PRIMARY KEY,
  at          BIGINT NOT NULL,
  code        VARCHAR(24) NOT NULL,
  phone       VARCHAR(15) NOT NULL,
  event       VARCHAR(12) NOT NULL,          -- ISSUED | RESERVED | USED | RELEASED | RESTORED | EXPIRED | REVOKED
  order_code  VARCHAR(30) NOT NULL DEFAULT '',
  by_name     TEXT NOT NULL DEFAULT 'hệ thống',
  note        TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS loyal_voucher_log_code ON loyal_voucher_log (code);

-- Sổ điểm: CHỈ THÊM, không UPDATE / DELETE. Số dư = SUM(points) theo phone.
CREATE TABLE IF NOT EXISTS loyal_ledger (
  id        VARCHAR(24) PRIMARY KEY,
  at        BIGINT NOT NULL,
  phone     VARCHAR(15) NOT NULL,
  type      VARCHAR(12) NOT NULL,            -- EARN | SPEND | REFUND | REVERSE | ADJUSTMENT
  points    INT NOT NULL,
  before    INT NOT NULL,
  after     INT NOT NULL CHECK (after >= 0), -- không bao giờ âm
  ref_type  VARCHAR(12) NOT NULL DEFAULT '', -- CHECKIN | ORDER | ADMIN
  ref_id    TEXT NOT NULL DEFAULT '',
  note      TEXT NOT NULL DEFAULT '',
  by_name   TEXT NOT NULL DEFAULT 'hệ thống',
  key       TEXT                             -- CHECKIN:… | SPEND:… | REFUND:… | EARN:<đơn> | REVERSE:… | ADJ:<mã yêu cầu>
);
CREATE UNIQUE INDEX IF NOT EXISTS loyal_ledger_key ON loyal_ledger (key) WHERE key IS NOT NULL AND key <> '';
CREATE INDEX IF NOT EXISTS loyal_ledger_phone ON loyal_ledger (phone, at);

-- Giữ chỗ ưu đãi của 1 đơn (điểm, giảm giới thiệu, voucher).
CREATE TABLE IF NOT EXISTS loyal_holds (
  id                VARCHAR(24) PRIMARY KEY,
  phone             VARCHAR(15) NOT NULL,
  order_code        VARCHAR(30) NOT NULL,
  points            INT NOT NULL DEFAULT 0,
  status            VARCHAR(10) NOT NULL,    -- held | used | released | refunded
  created_at        BIGINT NOT NULL,
  processed_at      BIGINT,
  referrer          VARCHAR(15) NOT NULL DEFAULT '',
  ref_discount      INT NOT NULL DEFAULT 0,
  base              INT NOT NULL DEFAULT 0,  -- tiền hàng lúc đặt
  ref_pct           NUMERIC(5,2) NOT NULL DEFAULT 0,
  reward_pct        NUMERIC(5,2) NOT NULL DEFAULT 0,
  order_total       INT NOT NULL DEFAULT 0,
  note              TEXT NOT NULL DEFAULT '',
  voucher_code      VARCHAR(24) NOT NULL DEFAULT '',
  voucher_discount  INT NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS loyal_holds_order ON loyal_holds (order_code);
CREATE INDEX IF NOT EXISTS loyal_holds_phone ON loyal_holds (phone);
CREATE INDEX IF NOT EXISTS loyal_holds_status ON loyal_holds (status);

-- Quan hệ giới thiệu: mỗi người được giới thiệu 1 dòng (mã giới thiệu = SĐT người giới thiệu).
CREATE TABLE IF NOT EXISTS loyal_referrals (
  referee        VARCHAR(15) PRIMARY KEY,
  referrer       VARCHAR(15) NOT NULL CHECK (referrer <> referee),
  created_at     BIGINT NOT NULL,
  source         TEXT NOT NULL DEFAULT '',   -- Đăng ký | Thanh toán
  status         VARCHAR(10) NOT NULL,       -- linked | pending | rewarded | revoked
  order_code     VARCHAR(30) NOT NULL DEFAULT '',
  hold_id        VARCHAR(24) NOT NULL DEFAULT '',
  discount       INT NOT NULL DEFAULT 0,
  pct            NUMERIC(5,2) NOT NULL DEFAULT 0,
  reward_pct     NUMERIC(5,2) NOT NULL DEFAULT 0,
  base           INT NOT NULL DEFAULT 0,
  reward_points  INT NOT NULL DEFAULT 0,
  updated_at     BIGINT NOT NULL,
  note           TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS loyal_referrals_referrer ON loyal_referrals (referrer);
CREATE INDEX IF NOT EXISTS loyal_referrals_order ON loyal_referrals (order_code);
CREATE INDEX IF NOT EXISTS loyal_referrals_status ON loyal_referrals (status);

CREATE TABLE IF NOT EXISTS loyal_config (
  kind        VARCHAR(20) PRIMARY KEY,       -- checkin | referral
  data        JSONB NOT NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS loyal_meta (
  key    VARCHAR(40) PRIMARY KEY,            -- lastRun
  value  JSONB
);
CREATE TABLE IF NOT EXISTS loyal_log (
  id    BIGSERIAL PRIMARY KEY,
  at    BIGINT NOT NULL,
  kind  TEXT NOT NULL,
  who   TEXT NOT NULL DEFAULT '',
  text  TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS loyal_log_at ON loyal_log (at);
