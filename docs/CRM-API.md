# Cổng kết nối CRM – Polome

Tài liệu cho bên làm / cài phần mềm CRM. Chủ shop bật cổng ở **Admin › Kết nối CRM**.

- Địa chỉ gốc: `https://<tên miền Polome>/api/crm` (hiện tại `https://polome.vn/api/crm`).
- Mọi câu trả lời là JSON có `ok: true|false`; lỗi có `error` (tiếng Việt).
- Giờ trong dữ liệu là giờ Việt Nam dạng `YYYY-MM-DD HH:MM:SS`.
- Tiền là số đồng, không có phần lẻ.

## 1. Xác thực

Gửi khoá API trong một trong hai header:

```
X-Api-Key: plm_xxxxxxxx
Authorization: Bearer plm_xxxxxxxx
```

| Mã HTTP | Ý nghĩa |
|---|---|
| 401 | Sai khoá |
| 503 | Cổng đang đóng (chủ shop chưa tạo khoá) |

Khoá chỉ hiện 1 lần khi tạo; chủ shop đổi khoá thì khoá cũ hết hiệu lực ngay.

## 2. Lấy đơn (CRM tự lấy)

`GET /orders?since=<updated_at>&status=<trạng thái>&limit=<1–500, mặc định 100>`

Trả các đơn có `updated_at` **sau** mốc `since`, xếp theo `updated_at` tăng dần. Lưu trường `next` và gửi lại làm `since` ở lần sau → lấy đủ, không trùng, không sót (kể cả khi webhook lỗi).

```json
{ "ok": true, "count": 1, "next": "2026-12-01 19:30:05",
  "orders": [{
    "code": "DH2612011234", "status": "pending", "created_at": "2026-12-01 19:30:05", "updated_at": "2026-12-01 19:30:05",
    "customer": { "name": "Nguyễn A", "phone": "0912345678", "email": "", "customer_id": 12 },
    "shipping_address": { "province": "Hà Nội", "address": "12 Hàng Bài, Phường Hoàn Kiếm" },
    "note": "", "admin_note": "", "payment": "cod",
    "subtotal": 435000, "discount": 43500, "shipping": 30000, "total": 421500, "coupon": "POLOME10", "gift": "",
    "items": [{ "product_id": 1, "sku": "", "name": "Miến gà…", "variant": "Thùng 6 hộp", "price": 435000, "qty": 1, "list_price": 435000 }],
    "history": [{ "status": "pending", "note": "Khách đặt hàng", "by_user": "Khách", "created_at": "2026-12-01 19:30:05" }]
  }] }
```

`price` là giá khách trả cho 1 món (đã trừ flash sale / giảm giá sản phẩm), `list_price` là giá trước giảm (bằng `price` nếu không giảm). `discount` là phần giảm thêm trên cả đơn (mã, combo, điểm).

Trạng thái đơn: `pending` (chờ xác nhận) · `confirmed` (đã xác nhận) · `shipping` (đang giao) · `done` (hoàn thành) · `cancelled` (đã huỷ).

`GET /orders/<mã đơn>` – một đơn.

`POST /orders/<mã đơn>/status` – CRM cập nhật trạng thái về web. Body JSON: `{ "status": "shipping", "note": "Mã vận đơn GHN123" }`.
- Ghi chú hiện cho khách ở trang tra cứu đơn.
- Huỷ đơn thì web tự hoàn kho và trả lượt mã giảm giá.
- Web **không** gửi webhook ngược lại cho thay đổi do CRM làm.

## 3. Khách hàng, sản phẩm, tồn kho

- `GET /customers?since=<created_at>&limit=` – khách mới (tên, SĐT, email, địa chỉ, số đơn, tổng chi). Phân trang bằng `next` như đơn.
- `POST /customers` – CRM đẩy khách về web, kể cả **chi tiêu và số đơn mua trước khi có web** (để Thành viên / hạng tính đủ). Body: `{ "customers": [{ "phone": "0912345678", "name": "…", "email": "…", "address": "…", "spent": 6000000, "orders": 3, "note": "…" }] }` (tối đa 1000 khách / lần; gửi lại cùng SĐT là cập nhật). Trả `{ ok, saved, invalid_phones }`.
- `GET /products` – toàn bộ sản phẩm: `id, sku, name, slug, price, stock, sold, active, variants[{label, price}]`. Thêm `?day-du=1`: có cả `short_desc, brand, origin, unit, ages, needs, description (HTML), highlights (mỗi dòng 1 ý), usage, responsible`.
- `GET /bank` – tài khoản nhận chuyển khoản đang dùng trên web (Admin › Cài đặt): `{ ok, bank: { name, bin, account, holder } }`, chưa nhập thì `bank: null`. CRM hiện đúng tài khoản này, không nhập riêng.
- `POST /products/<id>/stock` – đồng bộ tồn kho từ kho / CRM. Body: `{ "stock": 120 }`.

## 4. Webhook (web tự báo)

Chủ shop nhập địa chỉ nhận của CRM ở Admin. Web gửi `POST` JSON khi:

| `event` | Khi nào | Nội dung |
|---|---|---|
| `order.created` | Khách đặt đơn mới | `{ event, at, order }` |
| `order.status` | Admin đổi trạng thái | `{ event, at, order }` |
| `order.updated` | Admin sửa thông tin giao hàng | `{ event, at, order }` |
| `order.deleted` | Admin xoá đơn | `{ event, at, code }` |
| `ping` | Admin bấm "Gửi thử" | `{ event, at, code: "TEST", message }` |

`order` cùng dạng như ở mục 2.

Header của mỗi lần gửi:
- `X-Polome-Event: order.created`
- `X-Polome-Signature: sha256=<HMAC-SHA256 của nguyên thân tin, khoá = "mã ký" ở Admin>`

CRM nên kiểm chữ ký trước khi tin. CRM trả mã 2xx là xong. Lỗi hoặc quá 8 giây thì web gửi lại sau 5 giây, 1 phút và 10 phút. Cùng một đơn có thể đến nhiều lần: CRM dùng `code` + `updated_at` để bỏ trùng.

## 5. Lưu ý

- **Chưa có HTTPS**: khoá API và dữ liệu khách đi qua mạng không mã hoá. Nên mở cổng sau khi có tên miền + HTTPS, rồi đổi khoá.
- Mã nguồn: `src/crm.js`. Kiểm thử: bài "Cổng CRM" trong `test/flow.test.js`.
