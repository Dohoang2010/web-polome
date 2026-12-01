-- =====================================================================
-- Gói "Báo đơn mới" cho Polome – bảng dữ liệu PostgreSQL (13+).
-- Mỗi bảng ứng với một nhóm hàm trong server/store-json.js. Dev viết store-postgres.js
-- có CÙNG tên hàm, đọc/ghi các bảng này, rồi truyền vào createBaoDon({ store }).
--
-- Thời gian: code dùng số mili-giây (Date.now()), lưu thẳng bigint cho đơn giản.
-- withLock(fn): BEGIN; SELECT pg_advisory_xact_lock(hashtext('polome_bd')); ...; COMMIT;
--
-- NHIỀU TIẾN TRÌNH (PM2 cluster): chỉ gọi bd.start() ở 1 tiến trình. Nếu buộc chạy nhiều,
-- dueJobs() phải "giành" tin bằng: SELECT ... FOR UPDATE SKIP LOCKED rồi đặt next_at = now + 60 giây
-- trong cùng transaction, để 2 tiến trình không gửi trùng 1 tin.
--
-- Ghi chú MySQL 8: bigserial → BIGINT AUTO_INCREMENT; text giữ nguyên; jsonb → JSON;
--   bỏ WHERE của chỉ mục một phần; khoá chung GET_LOCK('polome_bd', 10) / RELEASE_LOCK.
-- =====================================================================

-- Hàng đợi tin báo. Mỗi (việc, mã, kênh) là 1 dòng. Tin đã gửi tự xoá sau 7 ngày, tin lỗi giữ tới khi chủ shop xử lý.
-- NHẠY CẢM: cột text có tên, SĐT, địa chỉ khách → chỉ trang /admin/bao-don đọc.
CREATE TABLE bd_jobs (
  id          bigserial    PRIMARY KEY,
  kind        varchar(12)  NOT NULL,                 -- order | status | daily
  ref         varchar(120) NOT NULL,                 -- mã đơn, "mã:trạng thái" hoặc ngày
  channel     varchar(12)  NOT NULL,                 -- zalo | telegram | email | host
  key         varchar(220) NOT NULL,                 -- kind:ref:channel
  title       varchar(300) NOT NULL,
  subject     varchar(300) NOT NULL DEFAULT '',
  text        text         NOT NULL,
  link        varchar(300) NOT NULL DEFAULT '',
  status      varchar(8)   NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','dead')),
  attempts    int          NOT NULL DEFAULT 0,
  next_at     bigint       NOT NULL,
  created_at  bigint       NOT NULL,
  sent_at     bigint,
  dead_at     bigint,
  last_error  varchar(400) NOT NULL DEFAULT ''       -- đã xoá token (queue.js scrub)
);
CREATE INDEX bd_jobs_due ON bd_jobs (next_at) WHERE status = 'pending';
CREATE INDEX bd_jobs_status ON bd_jobs (status, id DESC);

-- Khoá chống trùng: mã đơn đã báo (giữ 35 ngày). hasKey / addKey / pruneKeys.
-- addKey nên dùng INSERT ... ON CONFLICT DO NOTHING và coi "không chèn được" là đã có.
CREATE TABLE bd_keys (
  key         varchar(220) PRIMARY KEY,
  created_at  bigint       NOT NULL
);
CREATE INDEX bd_keys_time ON bd_keys (created_at);

-- Tóm tắt đơn cho tổng kết ngày (KHÔNG có tên, SĐT, địa chỉ). Bỏ được nếu Polome truyền hook listOrdersBetween.
CREATE TABLE bd_digests (
  code        varchar(60)  NOT NULL,
  type        varchar(10)  NOT NULL,                 -- order | quick | callback
  total       bigint       NOT NULL DEFAULT 0,       -- đồng
  status      varchar(40)  NOT NULL DEFAULT 'pending',
  created_at  bigint       NOT NULL,
  items       jsonb        NOT NULL DEFAULT '[]',    -- [{name, qty}]
  PRIMARY KEY (code, type)
);
CREATE INDEX bd_digests_time ON bd_digests (created_at);

-- Cấu hình chủ shop sửa ở /admin/bao-don (1 dòng) + giá trị lặt vặt (meta).
-- meta: lastDaily (ngày đã gửi tổng kết), lastPrune, last:<kênh> (kết quả gửi gần nhất), pause:<kênh> (bot bắt chờ tới lúc).
CREATE TABLE bd_settings (
  name        varchar(60)  PRIMARY KEY,              -- 'config' hoặc tên meta
  value       jsonb        NOT NULL,
  updated_at  timestamptz  NOT NULL DEFAULT now()
);
