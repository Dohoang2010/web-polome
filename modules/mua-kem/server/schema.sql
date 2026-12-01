-- Gói 14 "Mua kèm tiết kiệm – Sản phẩm tương tự" – PostgreSQL. Chỉ thêm bảng mk_*, không sửa bảng của Polome.
-- MySQL: đổi JSONB → JSON, BIGSERIAL → BIGINT AUTO_INCREMENT, TIMESTAMPTZ → DATETIME (lưu giờ UTC).

-- Thiết lập riêng từng sản phẩm (bộ mua kèm do shop đặt, tắt khối, ghim sản phẩm tương tự)
CREATE TABLE IF NOT EXISTS mk_overrides (
  product_id   INTEGER PRIMARY KEY,                -- id sản phẩm Polome
  companions   JSONB   NOT NULL DEFAULT '[]',      -- [{ "productId": 17, "variant": 0 }, ...] tối đa 4
  bundle_off   BOOLEAN NOT NULL DEFAULT FALSE,     -- true = không hiện khối mua kèm ở sản phẩm này
  pins         JSONB   NOT NULL DEFAULT '[]',      -- [23, 10, ...] id ghim đầu "Sản phẩm tương tự", tối đa 12
  note         TEXT    NOT NULL DEFAULT '',
  updated_at   BIGINT  NOT NULL,                   -- mili-giây (Date.now())
  updated_by   TEXT    NOT NULL DEFAULT ''
);

-- Cấu hình (1 dòng). NULL = dùng mặc định + biến POLOME_MK_*
CREATE TABLE IF NOT EXISTS mk_config (
  id     SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  data   JSONB
);

-- Nhật ký sửa ở /admin/mua-kem
CREATE TABLE IF NOT EXISTS mk_log (
  id      BIGSERIAL PRIMARY KEY,
  at      BIGINT NOT NULL,
  action  TEXT   NOT NULL,
  target  TEXT   NOT NULL,
  by_name TEXT   NOT NULL,
  detail  TEXT   NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS mk_log_at ON mk_log (at DESC);

-- ÁNH XẠ HÀM KHO (store-json.js → SQL). store-postgres.js phải có đúng các hàm này, đều async:
--   listOverrides()            SELECT * FROM mk_overrides → object { "<product_id>": { productId, companions, bundleOff, pins, note, updatedAt, by } }
--   getOverride(id)            SELECT ... WHERE product_id = $1 → bản ghi như trên hoặc null
--   upsertOverride(id, rec)    INSERT ... ON CONFLICT (product_id) DO UPDATE
--   deleteOverride(id)         DELETE FROM mk_overrides WHERE product_id = $1
--   getConfig()                SELECT data FROM mk_config WHERE id = 1 → object hoặc null
--   saveConfig(c)              INSERT (1, $1) ON CONFLICT (id) DO UPDATE SET data = $1   (c = null → về mặc định)
--   addLog(e)                  INSERT INTO mk_log (at, action, target, by_name, detail); giữ ~2000 dòng gần nhất (tuỳ)
--   listLog(limit)             SELECT ... ORDER BY at DESC LIMIT $1 → [{ at, action, target, by, detail }]
