# Gói Mua nhanh + Chuyển khoản VietQR + Mua lại + Tự gửi lại đơn cho Polome

Gói rời, không cần cài thêm gì (Node 18+, không dependency). Chuyển 4 tính năng mua hàng từ shop cũ Hương Chất Kids (bản code 20/10/2026) sang Polome.
Hướng dẫn gắn cho dev ở `CLAUDE.md`. File này: chi tiết.

## Dành cho chủ shop

### Gói này làm gì

| Tính năng | Khách thấy gì | Số bước |
|---|---|---|
| **Mua nhanh** | Nút "⚡ Mua nhanh" trên mọi thẻ sản phẩm và trang sản phẩm. Bấm → bảng trượt từ dưới lên, điền họ tên, SĐT, địa chỉ → Đặt hàng. Không qua giỏ, không cần tài khoản. | Lần đầu: 1 chạm + 3 ô. **Lần sau: 2 chạm** (thông tin tự điền) |
| **Chuyển khoản VietQR tự sinh** | Thêm lựa chọn "Chuyển khoản VietQR" cạnh COD (ở Mua nhanh và trang thanh toán). Đặt xong hiện mã QR có sẵn số tiền và nội dung `TÊN KHÁCH_thanhtoan_MÃĐƠN`. Trang tra cứu đơn cũng hiện lại mã cho tới khi shop đánh dấu đã nhận tiền. | Quét bằng app ngân hàng bất kỳ |
| **Mua lại đơn cũ 1 chạm** | Dải "🔁 Mua lại đơn ngày 28/11" ở trang chủ và trang tài khoản. Bấm → giỏ có lại đủ món → sang trang thanh toán đã điền sẵn thông tin. | 1 chạm |
| **Mất mạng lúc đặt thì đơn tự gửi lại** | Mạng chập chờn đúng lúc bấm Đặt hàng: đơn được lưu trong máy khách, báo "không cần đặt lại", tự gửi khi có mạng hoặc lần sau khách mở web. Gửi lại bao nhiêu lần cũng chỉ ra **1 đơn**. | Không phải làm gì |

Mã QR được vẽ ngay trên trình duyệt của khách, **không dùng dịch vụ trả phí** và không gửi thông tin đơn cho bên nào khác.

### Chạy thử trên máy (không đụng web thật)

```
cd modules/05-mua-nhanh-vietqr
node demo/server.mjs
```
Mở `http://127.0.0.1:5202/demo` – có hướng dẫn từng bước, nút "Bật mất mạng", đăng nhập khách giả, bảng đơn giả. Tài khoản ngân hàng trong bản thử là **giả**, đừng chuyển tiền thật. Dừng: Ctrl+C. Xoá dữ liệu thử: `node demo/server.mjs --reset`.

### Quy tắc lấy từ shop cũ (HCK)

| Quy tắc | Shop cũ | Polome |
|---|---|---|
| Mua nhanh 3 ô (tên, SĐT, địa chỉ), lần sau tự điền | `openQuickBuy` trong `js/app.js` | Giữ. Thêm: tự nhận tỉnh/thành từ địa chỉ (Polome bắt buộc có tỉnh); không nhận ra mới hỏi thêm ô tỉnh |
| SĐT di động 10 số, đầu 03/05/07/08/09, nhận cả +84 | `phoneOk` | Giữ |
| Địa chỉ tối thiểu 10 ký tự | Mua nhanh HCK | Giữ |
| Chọn phân loại còn hàng đầu tiên | `openQuickBuy` | Giữ |
| COD mặc định, nhớ lựa chọn thanh toán lần trước | `Customer.payment` | Giữ |
| Mã QR chuẩn NAPAS/EMVCo, CRC-16/CCITT-FALSE, mã động có số tiền | `vietqrPayload`, `crc16` | Giữ nguyên cách dựng (kiểm thử: ra đúng từng ký tự như hàm HCK) |
| Nội dung CK `{name}_thanhtoan_{code}`, tên bỏ dấu viết hoa, thiếu tên = KHACH | `transferInfo`, `stripVN` | Giữ. **Sửa lỗi:** tên quá dài làm hỏng mã QR ở bản cũ → nay cắt tên, không bao giờ cắt mã đơn |
| Câu "shop chỉ dùng duy nhất số tài khoản này", gửi ảnh chụp giao dịch qua Zalo | `payBox` | Giữ, SĐT/Zalo lấy từ cấu hình |
| Mua lại = bỏ các món đơn gần nhất vào giỏ rồi sang thanh toán | `data-reorder`, `mc_last_order` | Giữ, cộng thêm đơn từ tài khoản (khách đăng nhập) |
| Mất mạng → xếp hàng, lần mở web sau gửi lại | `queueOrder`, `flushOrders` | Giữ. **Thêm** chống trùng bằng mã đơn tạm, bỏ đơn quá 72 giờ, đơn bị từ chối thì trả hàng về giỏ và báo lý do |

### Câu hỏi chủ shop cần trả lời
Xem `CLAUDE.md` mục 6.

---

## Dành cho dev Polome

### Các file

| File | Việc |
|---|---|
| `server/index.js` | Cửa vào: `createMuaNhanh({ store, env, config, hooks })` → `{ router, service, placeOrder, payInfo, lastOrder, runScheduled }` |
| `server/service.js` | Nghiệp vụ: đặt đơn chống trùng qua hook, thông tin CK theo đơn, đơn gần nhất, giới hạn theo IP |
| `server/config.js` | Đọc biến `POLOME_PAY_*`, kiểm BIN/số TK, phần cấu hình gửi xuống trình duyệt |
| `server/routes.js` | Bảng route không phụ thuộc framework (Express và bản thử dùng chung) |
| `server/express-router.js` | Gắn vào Express (truyền `express` của Polome vào) |
| `server/store-json.js` | Kho chống trùng bằng file JSON – **chỉ bản thử** |
| `server/schema.sql` | Bảng `pay_idem` (PostgreSQL, ghi chú MySQL) + đề xuất cột cho bảng đơn Polome |
| `public/mua-nhanh.js` | Cửa vào trình duyệt (ES module): trang thanh toán, tra cứu đơn, dải Mua lại, hàng đợi |
| `public/quick-buy-ui.js` | Bảng Mua nhanh |
| `public/ui.js` | Tiện ích DOM, bảng trượt, khối chuyển khoản VietQR |
| `public/lib/vietqr.js` | Dựng chuỗi VietQR, CRC, nội dung CK – thuần, dùng chung trình duyệt + máy chủ + kiểm thử |
| `public/lib/quick-buy.js` | Kiểm 3 ô, SĐT, đoán tỉnh, dựng thân đơn dạng `/api/orders` – thuần |
| `public/lib/order-queue.js` | Hàng đợi đơn mất mạng – thuần (storage + send truyền vào) |
| `public/lib/reorder.js` | Mua lại – thuần |
| `public/vendor/qrcode.min.js` | Thư viện vẽ QR qrcode-generator (Kazuhiko Arase, **MIT**), chép từ shop cũ; dòng bản quyền bị mất ở bản cũ đã được thêm lại, toàn văn giấy phép ở `LICENSE-qrcode-generator.txt` |
| `public/mua-nhanh.css` | Giao diện (lớp `pl-*`, dùng biến màu Polome) |
| `demo/` | Bản thử "Polome mini" cổng 5202 |
| `test/` | `node --test` |

### API (tiền tố `/api/mua-nhanh`)

| Method | Đường dẫn | Ai gọi | Vào | Ra |
|---|---|---|---|---|
| GET | `/config` | mọi trang | – | `{ok, features, bank|null, transferFormat, noteMax, hotline, shopName, queueMaxHours, provinces, user|null}` |
| GET | `/product/:id` | bảng Mua nhanh | – | `{ok, product:{id,name,slug,image,price,oldPrice,stock,variants:[{label,price,oldPrice,stock}]}}` · 404 nếu ẩn |
| POST | `/orders` | Mua nhanh, trang thanh toán, hàng đợi | thân **đúng dạng `POST /api/orders` của Polome** `{name, phone, email, province, address, note, payment:'cod'|'bank', items:[{id,v,q}], coupon}` + `clientOrderId`, `source` | 200 `{ok, code, total, url, payment, name, duplicate}` · 400 dữ liệu sai/hết hàng (`{error, errors?}`) · 409 đang xử lý · 422 mã tạm trùng khác nội dung · 429 quá nhiều lần · 503 lỗi tạm |
| GET | `/pay-info?ma=&sdt=` | trang tra cứu đơn | mã đơn + SĐT đặt | `{ok, code, total, payment, paid, closed, showQr, note}` (không trả tên/địa chỉ) · 404 nếu sai SĐT |
| GET | `/last-order` | trang chủ, tài khoản (khi đã đăng nhập) | – | `{ok, order:{code, at, total, items:[{id,v,q,name}]}|null}` |

Trình duyệt chỉ gửi lệnh ghi bằng JSON (chặn CSRF cơ bản, giống gói 01). Gói phục vụ file tĩnh ở `/mua-nhanh/assets/*`.

### Hook (Polome viết)

| Hook | Bắt buộc | Việc |
|---|---|---|
| `createOrder(req, body)` → `{ok:true, code, total, url?}` hoặc `{ok:false, error, retry?}` | Có | Chạy **đúng logic** của `POST /api/orders` hiện tại (kiểm tồn, tính tiền từ mã sản phẩm, lưu đơn). Lưu thêm `payment` và nên lưu `clientOrderId`. **Chỉ ném lỗi khi đơn CHƯA được lưu**; lỗi sau khi lưu (gửi mail…) phải tự bắt. `total` là tổng tiền máy chủ tính (gồm ship) – mã QR dùng số này |
| `getOrder(code)` → `{code, phone, name, total, payment, paid, status}` | Có | Trang tra cứu hiện mã QR. `paid` = đã nhận tiền; `status` huỷ/hoàn thì ẩn QR |
| `getProduct(id)` → `{id, name, slug, image, price, oldPrice, stock, hidden, variants:[{label, price, oldPrice, stock}]}` | Có | Bảng Mua nhanh; thứ tự `variants` phải trùng chỉ số `v` của giỏ Polome |
| `getCurrentUser(req)` → `{id, phone, name, address?, province?}` | Không | Truyền vào `router({ express, hooks })`. Điền sẵn và Mua lại theo tài khoản |
| `listOrdersByUser(user, {limit})` → `[{code, createdAt, status, total, items:[{id,v,q}]}]` | Không | Mua lại theo lịch sử đơn trên máy chủ (đổi máy vẫn thấy) |
| `findOrderByClientId(id)` → `{code, total, url?}` | Không, **nên có** | Chống trùng chắc chắn khi máy chủ chết giữa chừng (cần cột `client_order_id`, xem `schema.sql`) |
| `notifyShop(text)` | Không | Báo shop khi có đơn chọn chuyển khoản (kèm nội dung CK để đối soát) |
| `clientIp(req)` | Không | Mặc định đọc `X-Real-IP` / `X-Forwarded-For` |

### Chống tạo trùng đơn – cách chạy

1. Trình duyệt tạo `clientOrderId` (`pl-<thời gian>-<ngẫu nhiên>`) cho mỗi lần đặt, **lưu đơn vào hàng đợi `pl_order_queue` trước**, rồi mới gửi.
2. Máy chủ (trong khoá) xem bảng `pay_idem`: chưa có → ghi "pending" rồi gọi `createOrder`; đã "done" → trả lại đúng mã đơn cũ (`duplicate: true`); đang "pending" < 2 phút → 409 (trình duyệt thử lại sau); cùng mã mà khác nội dung → 422.
3. `createOrder` lỗi hoặc từ chối → xoá bản ghi "pending" để lần sau gửi lại được.
4. Trình duyệt: 200 có mã đơn → bỏ khỏi hàng đợi; mất mạng/409/429/5xx → giữ lại, gửi tiếp khi có mạng (`online`) hoặc lần mở trang sau; 400/422 → bỏ, trả hàng về giỏ, báo lý do; quá 72 giờ → bỏ, trả hàng về giỏ.
5. Trang thanh toán giữ cùng một `clientOrderId` trong `sessionStorage` cho cùng giỏ + SĐT, nên tải lại trang rồi bấm lại vẫn không ra 2 đơn.

### Khoá localStorage dùng chung với Polome

| Khoá | Của ai | Gói dùng thế nào |
|---|---|---|
| `cart` `[{id, v, q}]` | Polome | Đọc khi đặt từ trang thanh toán; ghi khi Mua lại (cộng dồn) và khi trả hàng về giỏ |
| `coupon` | Polome | Đọc khi đặt; xoá sau khi đặt xong |
| `ship` `{name, phone, email, province, address}` | Polome | Mua nhanh điền sẵn từ đây và ghi lại vào đây (trang thanh toán và Mua nhanh dùng chung) |
| `pl_pay`, `pl_last_order`, `pl_order_queue`, `pl_order_queue_lock`, `pl_reorder_hide` | gói | lựa chọn thanh toán, đơn gần nhất (không có địa chỉ/SĐT), hàng đợi, khoá giữa các tab, ẩn dải Mua lại |

### Bảng dữ liệu
Chỉ 1 bảng `pay_idem` (xem `server/schema.sql`). Gói **không** có bảng đơn hàng riêng. Đề xuất thêm vào bảng đơn của Polome: cột `payment`, `paid_at`, `client_order_id UNIQUE`.

### Cấu hình (biến môi trường)
Xem `.env.example` và `CLAUDE.md` mục 5. Không khai báo ngân hàng → gói tự ẩn lựa chọn chuyển khoản (chỉ còn COD), các tính năng khác vẫn chạy.

### Chạy bản thử và kiểm thử
```
node --test                  # 39 bài
node demo/server.mjs         # http://127.0.0.1:5202/demo
```
Kiểm thử gồm: CRC chuẩn (`123456789` → `29B1`), 5 chuỗi VietQR do bên thứ ba công bố (congcu.com, liopayvn/vietqr-php, napas-qr-python, unicubevn/vietqr), dựng lại đúng từng ký tự 3 chuỗi trong đó, đối chiếu với hàm HCK chép nguyên văn, thư viện QR vẽ được; 3 ô Mua nhanh, đoán tỉnh, hàng đợi (mất mạng, gửi lại, từ chối, quá hạn, khoá tab), Mua lại; máy chủ: chống trùng (tuần tự, đồng thời, treo), từ chối, giới hạn IP, tra cứu QR theo SĐT, cấu hình môi trường, bảng route.

### Giới hạn
- Giao diện trình duyệt **chưa chạy trên trình duyệt thật** (máy làm gói không được mở trình duyệt vì thiếu RAM). Đã kiểm: cú pháp mọi file JS, toàn bộ API qua `curl`/`fetch` trên bản thử, logic thuần bằng kiểm thử. Dev phải bấm thử tay trên máy local trước khi đưa lên (xem `CLAUDE.md` bước 6).
- `express-router.js` chưa chạy với Express thật (máy làm gói không có Express); bản thử dùng cùng bảng route qua `node:http`.
- Đổi file trong `public/lib/` thì trình duyệt có thể giữ bản cũ tới 1 giờ (import của ES module không mang `?v=`). Cần thì giảm `maxAge` hoặc đổi tên thư mục khi nâng cấp.
- Giới hạn theo IP nằm trong bộ nhớ từng tiến trình.
