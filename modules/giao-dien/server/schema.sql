-- Gói 13 – Giao diện · Bản nháp/xem thử/phiên bản. PostgreSQL 13+ (MySQL: xem ghi chú cuối file).
-- Chỉ THÊM bảng ht_*; không sửa bảng nào của Polome. Gỡ gói: DROP các bảng ht_* và bỏ dòng gắn router.
-- Kho thật (store-postgres.js) phải có ĐÚNG các hàm của server/store-json.js (cùng tên, async, cùng kiểu trả về):
--   getSetting/putSetting/listSettings      → ht_cai_dat
--   insertVersion/getVersion/listVersions/deleteVersions → ht_phien_ban
--   insertPreview/getPreview/updatePreview/listPreviews/deletePreviewsBefore → ht_xem_thu
--   addLog/listLog                          → ht_nhat_ky
--   withLock(fn)                            → 1 transaction + SELECT pg_advisory_xact_lock(hashtext('polome_ht'))
-- Thời điểm lưu dạng bigint mili giây (giống store-json), để service không phải đổi.

CREATE TABLE IF NOT EXISTS ht_cai_dat (
  khoa             varchar(40)  PRIMARY KEY,            -- 'giao-dien', 'le-hoi', hoặc khoá gói khác đăng ký (vd 'doi-tac')
  phien_ban_chay   integer      NOT NULL DEFAULT 0,     -- publishedVersion; 0 = chưa xuất bản, đang dùng mặc định
  nhap             jsonb,                               -- draft: { data, at, by, baseVersion, restoredFrom } hoặc NULL
  cap_nhat         timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ht_phien_ban (
  khoa             varchar(40)  NOT NULL,
  phien_ban        integer      NOT NULL,               -- version, tăng dần theo khoá
  du_lieu          jsonb        NOT NULL,               -- data
  luc              bigint       NOT NULL,               -- at (ms)
  nguoi            varchar(60)  NOT NULL,               -- by
  ghi_chu          varchar(200) NOT NULL DEFAULT '',    -- note
  khoi_phuc_tu     integer,                             -- restoredFrom
  so_thay_doi      integer,                             -- changes
  PRIMARY KEY (khoa, phien_ban)
);

CREATE TABLE IF NOT EXISTS ht_xem_thu (
  id               varchar(40)  PRIMARY KEY,            -- phần đầu của mã link (không đoán được)
  khoa             jsonb        NOT NULL,               -- keys: ["giao-dien","le-hoi"]
  du_lieu          jsonb        NOT NULL,               -- data: bản nháp chụp lúc tạo link
  tao_luc          bigint       NOT NULL,               -- createdAt (ms)
  het_han          bigint       NOT NULL,               -- exp (ms, tròn giây)
  nguoi            varchar(60)  NOT NULL,               -- by
  thu_hoi_luc      bigint                               -- revokedAt (ms) hoặc NULL
);
CREATE INDEX IF NOT EXISTS ht_xem_thu_het_han ON ht_xem_thu (het_han);

CREATE TABLE IF NOT EXISTS ht_nhat_ky (
  id               bigserial    PRIMARY KEY,
  luc              bigint       NOT NULL,               -- at (ms)
  viec             varchar(40)  NOT NULL,               -- action: xuat-ban | bo-nhap | khoi-phuc | tao-link-xem | thu-hoi-link-xem
  khoa             varchar(200) NOT NULL,               -- key (có thể là danh sách "giao-dien,le-hoi")
  nguoi            varchar(60)  NOT NULL,               -- by
  chi_tiet         varchar(300) NOT NULL DEFAULT ''     -- detail
);
CREATE INDEX IF NOT EXISTS ht_nhat_ky_luc ON ht_nhat_ky (luc DESC);

-- ===== Ghi chú MySQL 8 =====
-- jsonb → JSON; bigserial → BIGINT AUTO_INCREMENT; timestamptz → DATETIME(3) DEFAULT CURRENT_TIMESTAMP(3);
-- CREATE INDEX IF NOT EXISTS không có → bỏ IF NOT EXISTS; ENGINE=InnoDB, CHARSET utf8mb4.
-- withLock: transaction + SELECT GET_LOCK('polome_ht', 10) … RELEASE_LOCK('polome_ht').
