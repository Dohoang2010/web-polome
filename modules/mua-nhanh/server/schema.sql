-- Gói Mua nhanh + VietQR cho Polome – bảng dữ liệu (PostgreSQL).
-- Gói KHÔNG tạo bảng đơn hàng: đơn vẫn lưu trong bảng đơn của Polome qua hook createOrder.
-- Chỉ thêm 1 bảng nhỏ để chống tạo trùng đơn khi khách gửi lại (mất mạng, bấm 2 lần, hàng đợi tự gửi).
-- SAO LƯU CSDL TRƯỚC KHI CHẠY. Gỡ: DROP TABLE pay_idem;

CREATE TABLE IF NOT EXISTS pay_idem (
  client_id   VARCHAR(40)  PRIMARY KEY,          -- clientOrderId do trình duyệt tạo, dạng pl-<base36>-<ngẫu nhiên>
  fp          VARCHAR(64)  NOT NULL,             -- dấu vân tay nội dung đơn (SĐT + món + thanh toán + mã giảm) – cùng mã mà khác nội dung thì từ chối
  status      VARCHAR(10)  NOT NULL CHECK (status IN ('pending', 'done')),
  result      JSONB,                             -- {code, total, url, payment, name} của đơn Polome đã tạo
  created_at  BIGINT       NOT NULL,             -- mili giây (Date.now())
  updated_at  BIGINT       NOT NULL
);
CREATE INDEX IF NOT EXISTS pay_idem_created_idx ON pay_idem (created_at);

-- Hàm của kho (store-postgres.js) ↔ câu lệnh:
--   getIdem(id)        SELECT * FROM pay_idem WHERE client_id = $1
--   insertIdem(rec)    INSERT INTO pay_idem (...) VALUES (...) ON CONFLICT (client_id) DO NOTHING   → trả rowCount = 1
--   updateIdem(id, p)  UPDATE pay_idem SET status = COALESCE($2, status), result = COALESCE($3, result), updated_at = $4 WHERE client_id = $1
--   deleteIdem(id)     DELETE FROM pay_idem WHERE client_id = $1
--   purgeIdem(before)  DELETE FROM pay_idem WHERE created_at < $1
--   withLock(fn)       BEGIN; SELECT pg_advisory_xact_lock(hashtext('pay_idem')); …fn…; COMMIT;
--                      (hoặc khoá theo từng client_id: pg_advisory_xact_lock(hashtext($clientId)) – nhanh hơn khi nhiều đơn)

-- MySQL 8: JSONB → JSON; BIGINT giữ nguyên; ON CONFLICT DO NOTHING → INSERT IGNORE; khoá: SELECT GET_LOCK('pay_idem', 5) / RELEASE_LOCK.

-- ===== ĐỀ XUẤT cho bảng đơn của Polome (dev đối chiếu tên bảng/cột thật rồi mới chạy; KHÔNG chạy nguyên văn) =====
-- 1. Cho phép phương thức thanh toán 'bank' bên cạnh 'cod':
--      ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment VARCHAR(10) NOT NULL DEFAULT 'cod';
-- 2. Đánh dấu đã nhận tiền chuyển khoản (admin bấm sau khi đối chiếu sao kê; mã QR tự ẩn khi paid = true):
--      ALTER TABLE orders ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ NULL;
-- 3. Chống trùng chắc chắn nhất (khuyên làm): lưu clientOrderId ngay trong đơn, có ràng buộc UNIQUE.
--      ALTER TABLE orders ADD COLUMN IF NOT EXISTS client_order_id VARCHAR(40) NULL;
--      CREATE UNIQUE INDEX IF NOT EXISTS orders_client_order_id_uq ON orders (client_order_id) WHERE client_order_id IS NOT NULL;
--    Khi có cột này, viết hook findOrderByClientId(id) = SELECT code, total FROM orders WHERE client_order_id = $1.
