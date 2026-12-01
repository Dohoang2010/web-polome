# Bàn giao: gói "Mua nhanh + Chuyển khoản VietQR + Mua lại + Tự gửi lại đơn" cho Polome

File này viết cho Claude (hoặc dev) sẽ gắn gói vào code thật của Polome. Đọc hết file này, rồi đọc `README.md` (API, hook, cách chống trùng). Trả lời chủ shop bằng tiếng Việt, ngắn gọn, không dùng thuật ngữ khó: chủ shop không rành kỹ thuật.

## 1. Bối cảnh

- **Polome** là shop online bán đặc sản, thực phẩm và hàng mẹ bé, chạy ở `http://160.250.4.124` (Node sau nginx, HTML render phía máy chủ). **Chưa có tên miền, chưa có HTTPS.** Hiện chỉ có COD.
- Gói chuyển 4 tính năng mua hàng từ shop cũ **Hương Chất Kids** (cùng chủ, bản code 20/10/2026, chủ yếu `js/app.js`): Mua nhanh 3 ô, chuyển khoản VietQR tự sinh theo đơn, Mua lại đơn cũ 1 chạm, đơn mất mạng tự gửi lại.
- Gói viết khi **chưa có code Polome**: mọi chỗ nối với Polome qua hook. Dạng giỏ, dạng `POST /api/orders`, khoá localStorage và markup lấy từ `/js/app.js?v=2` và HTML công khai của Polome ngày 01/12/2026 (mục 3). Việc đầu tiên là đối chiếu với code thật.
- **Gói không có kho đơn riêng.** Đơn vẫn đi qua logic `POST /api/orders` của Polome (hook `createOrder`). Gói chỉ thêm 1 bảng nhỏ `pay_idem` để chống tạo trùng đơn.
- Trạng thái: **39/39 bài `node --test` đạt** (01/12/2026, Node 24). API đã thử bằng `curl`/`fetch` trên bản thử cổng 5202 (đặt đơn, gửi trùng, mất mạng rồi gửi lại, tra cứu QR, mua lại). **Chưa kiểm:** giao diện chưa mở trên trình duyệt thật (máy làm gói không được mở trình duyệt vì thiếu RAM); `express-router.js` chưa chạy với Express thật.

### Điều đã biết về Polome (quan sát từ ngoài 01/12/2026, cần kiểm lại)

- `/js/app.js`: giỏ localStorage `cart` = `[{id, v (chỉ số phân loại), q}]`, `coupon`, `ship` = `{name, phone, email, province, address}`; `window.Cart` có `get/set`.
- Trang thanh toán: `form#checkout` với `name, phone, email, province (select 34 tỉnh), address, note`, radio `payment` chỉ có `cod` trong `label.pay-opt`, nút `#placeBtn`, `.form-err`, `.mini-lines .mini-line`. Gửi `POST /api/orders` thân `{...form, items: cart, coupon}` → `{ok, url, error}`, rồi chuyển tới `url + '&moi=1'`.
- Tra cứu đơn: `/tra-cuu-don?ma=DH…&sdt=…`, mã đơn dạng `DH` + yymmdd + 4 số.
- Gói 01 (affiliate) đã được gắn: trang có `/doi-tac/assets/ref-capture.js`.

## 2. Gói làm gì (tóm tắt)

- **Mua nhanh:** thêm nút "⚡ Mua nhanh" vào `article.card` (sau `.add-cart`) và trang sản phẩm (sau `#pBuy`). Bảng trượt 3 ô (họ tên, SĐT, địa chỉ); tỉnh/thành tự nhận từ địa chỉ, không nhận ra mới hỏi thêm. Lần sau đọc khoá `ship` của Polome → chỉ còn bấm "Đặt hàng" (2 chạm). Giá, ship, tổng lấy từ `/api/quote` của Polome.
- **VietQR:** thêm lựa chọn "Chuyển khoản VietQR" cạnh COD (bảng Mua nhanh + trang `/thanh-toan`). Mã QR chuẩn NAPAS (EMVCo, CRC-16) dựng ngay trên trình duyệt với số tiền = tổng tiền Polome tính và nội dung `{name}_thanhtoan_{code}`. Hiện ở màn hình đặt thành công và ở `/tra-cuu-don?ma=&sdt=` (sau khi đặt từ trang thanh toán Polome chuyển khách về đây) cho tới khi đơn có `paid`.
- **Mua lại:** dải ở `/` (sau `.hero`) và `/tai-khoan` (sau `h1`), lấy đơn mới nhất giữa máy khách (`pl_last_order`) và lịch sử đơn trên máy chủ (hook `listOrdersByUser`, khi khách đăng nhập). Bấm → cộng món vào `cart` → `/thanh-toan`.
- **Hàng đợi:** mọi đơn (Mua nhanh và trang thanh toán) được lưu vào `pl_order_queue` trước khi gửi, có `clientOrderId`; máy chủ chống trùng theo mã này. Mỗi lần mở trang / có mạng lại thì gửi tiếp.

## 3. Việc cần làm, theo thứ tự

**Bước 0 – Khảo sát code Polome, chưa sửa gì.** Tìm và ghi lại:
- framework (Express hay khác; khác thì viết adapter từ `server/routes.js` theo mẫu `express-router.js`), loại CSDL;
- **hàm lưu đơn mà `POST /api/orders` gọi**: tách được thành một hàm dùng chung không (để hook `createOrder` gọi lại đúng logic: kiểm tồn, tính giá từ mã sản phẩm, mã giảm, ship, mã đơn);
- bảng đơn có cột phương thức thanh toán, đã trả tiền chưa; trang admin đơn hàng ở đâu;
- dạng session khách (`getCurrentUser`), layout chung (để chèn 1 dòng CSS + 1 dòng script);
- chỗ gọi hook affiliate `aff.orderCreated` (gói 01) nằm trong hàm lưu đơn hay trong route.

Báo chủ shop kết quả trong 5–7 dòng trước khi sửa.

**Bước 1 – Bảng chống trùng.** Sao lưu CSDL, chạy phần `pay_idem` của `server/schema.sql`. Viết `store-postgres.js` có **đúng các hàm** của `server/store-json.js` (`withLock, getIdem, insertIdem, updateIdem, deleteIdem, purgeIdem`); `withLock` = transaction có khoá (ghi chú trong schema). Không dùng `store-json.js` trên web thật.

**Bước 2 – Bảng đơn của Polome.** Cho phép `payment = 'bank'`; thêm `paid_at` (đã nhận tiền); nên thêm `client_order_id` UNIQUE (đề xuất cuối `schema.sql`). Thêm vào admin đơn hàng: cột "Thanh toán", nút "Đã nhận tiền" (đặt `paid_at`), và hiện nội dung chuyển khoản dự kiến (`transferInfo({name, code}, {format, max})` export từ `server/index.js`) để đối soát với sao kê.

**Bước 3 – Hook và router.**
```js
import { createMuaNhanh } from './modules/05-mua-nhanh-vietqr/server/index.js';
const pay = createMuaNhanh({ store, env: process.env, hooks: { createOrder, getOrder, getProduct, listOrdersByUser, findOrderByClientId, notifyShop } });
app.use(pay.router({ express, hooks: { getCurrentUser } }));   // TRƯỚC route 404
```
- `createOrder(req, body)` gọi **cùng hàm** với `POST /api/orders` (truyền `req` thật để cookie affiliate `pl_aff` vẫn đọc được). Trả `{ok, code, total, url}`; `total` là tổng tiền máy chủ tính. Chỉ ném lỗi khi đơn chưa lưu.
- Nếu hook affiliate `aff.orderCreated` đang nằm trong route `/api/orders` thì chuyển vào hàm lưu đơn dùng chung, không thì đơn Mua nhanh không được tính hoa hồng.
- Chi tiết từng hook: README mục "Hook". Sau nginx: `app.set('trust proxy', 1)` hoặc truyền `clientIp`.
- Gọi `pay.runScheduled()` mỗi ngày một lần (dọn `pay_idem` cũ hơn 30 ngày).

**Bước 4 – Layout.** Thêm vào layout chung, trước `</body>`, sau `/js/app.js`:
```html
<link rel="stylesheet" href="/mua-nhanh/assets/mua-nhanh.css?v=1">
<script type="module" src="/mua-nhanh/assets/mua-nhanh.js?v=1"></script>
```
Không cần sửa `/js/app.js`: ở `/thanh-toan` gói bắt sự kiện `submit` của `#checkout` ở pha capture (trước code Polome) rồi tự gửi qua `/api/mua-nhanh/orders` và làm y như Polome (lưu `ship`, xoá giỏ, chuyển tới `url&moi=1`). Muốn đặt dải Mua lại / khối QR ở chỗ khác: thêm `<div id="plReorder"></div>` hoặc `<div id="plPayBox"></div>` vào trang.
Nếu Polome đổi markup (`article.card .add-cart[data-id]`, `#pBuy`, `.variants button.on[data-i]`, `#pQty`, `#checkout`, `.pay-opt`, `.form-err`, `#placeBtn`) thì sửa selector trong `public/quick-buy-ui.js` và `public/mua-nhanh.js`.

**Bước 5 – Biến môi trường.** Khai báo theo mục 5 (chủ shop cung cấp). Không khai báo ngân hàng thì lựa chọn chuyển khoản tự ẩn.

**Bước 6 – Kiểm thử.** `node --test` trong thư mục gói phải đạt 39/39; chạy test của Polome. Thử tay trên máy local, trình duyệt điện thoại (390px) và máy tính:
1. Mua nhanh lần đầu (3 ô) và lần hai (2 chạm); địa chỉ không có tỉnh → hiện ô tỉnh; SĐT sai → báo đúng ô.
2. Chọn chuyển khoản → mã QR hiện; **quét bằng ít nhất 2 app ngân hàng khác nhau** với tài khoản thật của shop, kiểm tên chủ TK, số tiền, nội dung (app có cắt nội dung không) – **không bấm chuyển**.
3. Trang thanh toán: có 2 lựa chọn, chọn chuyển khoản → về `/tra-cuu-don` thấy mã QR; đơn COD không hiện QR; admin bấm "Đã nhận tiền" → QR ẩn.
4. DevTools → Network "Offline" → đặt đơn → thấy "đơn đã được lưu"; bật mạng → tải lại → đơn tự gửi, bảng đơn chỉ 1 dòng; bấm Đặt hàng 2 lần nhanh → 1 đơn.
5. Mua lại ở trang chủ và trang tài khoản → giỏ đúng món, sang thanh toán.
6. Bàn phím: Tab đi hết bảng Mua nhanh, Esc đóng, focus quay về nút.

## 4. Lưu ý khi đẩy lên web thật

- **Không deploy, không push, không chạy migration trên máy chủ thật khi chủ shop chưa đồng ý rõ ràng.** Nói trước sẽ đổi gì.
- **Bật chuyển khoản chỉ sau khi có HTTPS.** Trên HTTP, số tài khoản và mã QR có thể bị kẻ gian trên đường truyền (wifi công cộng) tráo sang tài khoản khác. Trước khi có HTTPS: để trống `POLOME_PAY_BANK_*` (chỉ COD), 3 tính năng còn lại vẫn dùng được.
- Đẩy lên theo thứ tự: bảng `pay_idem` + router (chưa chèn script) → kiểm API → chèn script vào layout → thử 1 đơn thật rồi huỷ.
- **Sao lưu CSDL** trước khi chạy `schema.sql`. Gỡ nhanh: bỏ 2 dòng ở layout (giao diện về như cũ, trang thanh toán dùng lại cách gửi đơn của Polome); tắt từng phần bằng `POLOME_PAY_FEATURES`; gỡ hẳn: bỏ router, `DROP TABLE pay_idem`.
- Đổi JS/CSS thì tăng `?v=`; file trong `public/lib/` được trình duyệt giữ tối đa 1 giờ (README mục Giới hạn).
- Kiểm tra sau khi lên: `GET /api/mua-nhanh/config` trả JSON; trang chủ có nút "⚡ Mua nhanh"; `/thanh-toan` có lựa chọn chuyển khoản (nếu đã bật); đặt 1 đơn thử Mua nhanh rồi huỷ; bảng `pay_idem` có dòng tương ứng.

## 5. Thông tin bí mật cần chủ shop cung cấp

Gói này **không có mật khẩu hay khoá bí mật nào**. Các giá trị dưới là thông tin riêng của shop (không bí mật), để ở biến môi trường cho khỏi ghi cứng vào code. Bản thử và kiểm thử chạy được khi để trống hết (dùng tài khoản ngân hàng giả).

| Biến môi trường | Dùng để làm gì | Lấy ở đâu | Bắt buộc hay tuỳ chọn | Để trống thì sao |
|---|---|---|---|---|
| `POLOME_PAY_BANK_BIN` (không bí mật) | Mã ngân hàng trong mã QR | Ngân hàng của tài khoản nhận tiền → tra bảng: Vietcombank 970436, Techcombank 970407, MB 970422, VietinBank 970415, Agribank 970405, ACB 970416, TPBank 970423, VPBank 970432. Ngân hàng khác: hỏi dev tra trên vietqr.io | Bắt buộc nếu muốn nhận chuyển khoản | Ẩn lựa chọn chuyển khoản, chỉ còn COD |
| `POLOME_PAY_BANK_ACCOUNT` (không bí mật) | Số tài khoản nhận tiền | 1. Mở app ngân hàng. 2. Vào trang tài khoản thanh toán. 3. Chép số tài khoản (chỉ chữ số). Nên dùng tài khoản đứng tên shop/công ty | Bắt buộc nếu muốn nhận chuyển khoản | Như trên |
| `POLOME_PAY_BANK_HOLDER` (không bí mật) | Tên chủ tài khoản hiện cho khách đối chiếu | Đúng tên in trong app ngân hàng, viết hoa không dấu | Tuỳ chọn (nên có) | Không hiện dòng "Chủ tài khoản" |
| `POLOME_PAY_BANK_NAME` (không bí mật) | Tên ngân hàng hiện cho khách | Tự đặt, VD "Vietcombank" | Tuỳ chọn | Tự lấy theo BIN |
| `POLOME_PAY_HOTLINE` (không bí mật) | Số Zalo nhận ảnh chụp giao dịch, hiện dưới mã QR | Số Zalo bán hàng của shop | Tuỳ chọn | Câu hướng dẫn ghi "gửi shop" |
| `POLOME_PAY_SHOP_NAME` (không bí mật) | Tên shop trong câu "… chỉ dùng duy nhất số tài khoản này" | – | Tuỳ chọn | "Polome" |
| `POLOME_PAY_TRANSFER_FORMAT` (không bí mật) | Mẫu nội dung chuyển khoản | Chủ shop chọn (mục 6) | Tuỳ chọn | `{name}_thanhtoan_{code}` như shop cũ |
| `POLOME_PAY_NOTE_MAX` (không bí mật) | Độ dài tối đa nội dung CK | Đặt 25 nếu thử thấy app ngân hàng cắt nội dung | Tuỳ chọn | 50 |
| `POLOME_PAY_FEATURES` (không bí mật) | Bật/tắt từng tính năng: `quick,bank,reorder,queue` | – | Tuỳ chọn | Bật cả 4 |
| `POLOME_PAY_QUEUE_MAX_HOURS` (không bí mật) | Đơn mất mạng quá bao lâu thì thôi tự gửi | Chủ shop chọn (mục 6) | Tuỳ chọn | 72 giờ |

Mẫu đầy đủ: `.env.example`. Không ghi giá trị thật vào repo.

## 6. Chủ shop chưa quyết (đừng tự đoán, hỏi khi cần)

1. **Tài khoản nhận tiền:** ngân hàng nào, số tài khoản, tên chủ tài khoản. Tài khoản cá nhân hay công ty.
2. **Nội dung chuyển khoản:** giữ mẫu shop cũ `TÊN KHÁCH_thanhtoan_MÃĐƠN` không. Theo đặc tả EMVCo trường này tối đa 25 ký tự, mẫu shop cũ thường dài 30–40 ký tự; gói đã đảm bảo mã đơn không bao giờ bị cắt. Sau khi quét thử ở bước 6, nếu app nào cắt nội dung thì đặt `POLOME_PAY_NOTE_MAX=25` (gói tự bỏ tên, còn `thanhtoan_MÃĐƠN`).
3. **Ai đối soát và bấm "Đã nhận tiền"**, và đơn chuyển khoản chưa thấy tiền sau bao lâu thì gọi khách / huỷ.
4. **Bật chuyển khoản khi nào:** khuyên đợi có tên miền + HTTPS (mục 4).
5. Đơn mất mạng quá **72 giờ** thì bỏ và trả hàng về giỏ – giữ con số này không.
6. Nút "Mua nhanh" hiện trên **mọi thẻ sản phẩm** (mỗi thẻ có 2 nút) hay chỉ ở trang sản phẩm.
7. Shop cũ có ô mã giảm giá / SĐT người giới thiệu / dùng điểm ngay trong Mua nhanh; gói này **chưa có** (chờ gói ví voucher, giới thiệu bạn bè). Có cần không.

## 7. Phụ thuộc gói khác

- **01 Đối tác affiliate:** đơn Mua nhanh phải đi qua cùng chỗ gọi `aff.orderCreated` (xem bước 3). Gói này truyền `req` thật vào `createOrder` nên cookie `pl_aff` còn nguyên.
- **Địa chỉ 2 cấp** (chưa làm): khi Polome đổi sang tỉnh + phường/xã, bảng Mua nhanh cần thêm cách chọn phường/xã; hàm đoán tỉnh `guessProvince` và danh sách 34 tỉnh (`public/lib/quick-buy.js`) dùng lại được.
- **Phí ship và hoả tốc** (chưa làm): nếu ship tính theo tỉnh thì `/api/quote` cần nhận thêm `province`; bảng Mua nhanh đang gọi `/api/quote` chỉ với `items`.
- **Ví voucher / giới thiệu bạn bè / điểm** (chưa làm): ô mã trong Mua nhanh (mục 6.7).
- **Trang tài khoản / OTP** (chưa làm): dải Mua lại tự chèn sau `h1` của `/tai-khoan`; trang mới thì thêm `<div id="plReorder"></div>`. `getCurrentUser` nên trả cả `address`, `province` để điền sẵn.
- **Gọi lại cho tôi** (chưa làm): shop cũ có nút "Gọi lại tôi", "Đặt qua Zalo" ngay trong bảng Mua nhanh; gắn thêm khi gói đó xong.

## 8. Báo lại cho chủ shop khi xong

Gồm 4 ý:
- đã gắn gì, ở file nào của Polome (hook `createOrder` gọi hàm nào, layout nào);
- kết quả `node --test` (39/39) và kết quả thử tay ở bước 6, **kèm tên các app ngân hàng đã quét thử mã QR**;
- những gì còn chờ chủ shop quyết (mục 6);
- đã đẩy lên web chưa, và cách tắt nhanh: bỏ 2 dòng ở layout, hoặc `POLOME_PAY_FEATURES=` chỉ để phần muốn giữ; tắt riêng chuyển khoản: xoá `POLOME_PAY_BANK_ACCOUNT` rồi khởi động lại.

Chuẩn mã QR thanh toán tham chiếu: EMVCo Merchant-Presented Mode, tiêu chuẩn cơ sở TCCS 03:2018/NHNNVN và đặc tả VietQR của NAPAS (nêu để tra cứu, không phải tư vấn pháp lý).
