-- Bảng của gói 04 (lọc theo tuổi – địa chỉ 2 cấp – phí ship). PostgreSQL. Chỉ THÊM bảng loc_*, không sửa bảng của Polome.
-- Sao lưu CSDL trước khi chạy. Gỡ gói: DROP TABLE loc_ship_config, loc_product_meta, loc_log;
-- MySQL: đổi JSONB → JSON, BIGSERIAL → BIGINT AUTO_INCREMENT, TIMESTAMPTZ → DATETIME(3), TEXT[] → JSON.
-- Danh mục 34 tỉnh / 3.321 xã KHÔNG cần bảng: đọc từ data/dia-chi.json đi kèm gói.

-- Cấu hình phí ship chủ shop sửa ở /admin/loc-ship (1 dòng duy nhất, id = 1). Không có dòng = dùng mặc định + biến môi trường.
CREATE TABLE IF NOT EXISTS loc_ship_config (
  id         SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  data       JSONB NOT NULL,                 -- đúng object normalizeShipConfig() trả về
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Nhãn sản phẩm chủ shop đã sửa (đè lên data/san-pham-meta.json). Khoá = slug sản phẩm Polome.
CREATE TABLE IF NOT EXISTS loc_product_meta (
  slug        VARCHAR(150) PRIMARY KEY,
  do_tuoi     TEXT[] NOT NULL DEFAULT '{}',  -- mã tuổi: 0-6m, 6-12m, 1-3y, 3-6y, 6-12y, 12-18y
  nhu_cau     TEXT[] NOT NULL DEFAULT '{}',  -- mã nhu cầu (server/taxonomy.js NEEDS)
  thuong_hieu VARCHAR(40) NOT NULL DEFAULT '',
  gram        INTEGER CHECK (gram IS NULL OR gram > 0),
  trang_thai  VARCHAR(40) NOT NULL DEFAULT 'chu-shop-da-sua',
  cap_nhat    TIMESTAMPTZ NOT NULL DEFAULT now(),
  nguoi_sua   VARCHAR(60) NOT NULL DEFAULT ''
);

-- Nhật ký thao tác quản trị của gói.
CREATE TABLE IF NOT EXISTS loc_log (
  id     BIGSERIAL PRIMARY KEY,
  at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  actor  VARCHAR(60) NOT NULL,
  action VARCHAR(60) NOT NULL,
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS loc_log_at ON loc_log (at DESC);

-- Ánh xạ sang hàm của kho (store-postgres.js phải có đúng các hàm của store-json.js):
--   getConfig()                → SELECT data FROM loc_ship_config WHERE id = 1   (không có → null)
--   saveConfig(c)              → c = null: DELETE ...; khác: INSERT ... ON CONFLICT (id) DO UPDATE SET data = $1, updated_at = now()
--   listMetaOverrides()        → { [slug]: { doTuoi, nhuCau, thuongHieu, gram, trangThai, capNhat, nguoiSua } }
--   upsertMetaOverride(slug,r) → INSERT ... ON CONFLICT (slug) DO UPDATE
--   deleteMetaOverride(slug)   → DELETE FROM loc_product_meta WHERE slug = $1
--   addLog(e) / listLog(n)     → loc_log (e.at là số mili-giây)
--   withLock(fn)               → transaction (BEGIN … COMMIT) quanh fn
