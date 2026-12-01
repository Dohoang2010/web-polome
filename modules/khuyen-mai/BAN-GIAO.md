# Bàn giao: gói "Khuyến mãi & sự kiện" cho Polome

File này viết cho Claude (hoặc dev) sẽ gắn gói vào code thật của Polome. Đọc hết file này, rồi đọc `README.md` (thứ tự tính tiền, API, dữ liệu, bản vá `app.js`). Trả lời chủ shop bằng tiếng Việt, ngắn gọn, không dùng thuật ngữ khó: chủ shop không rành kỹ thuật.

## 1. Bối cảnh

- **Polome** là shop online bán đặc sản, thực phẩm và hàng mẹ bé, chạy ở `http://160.250.4.124` (Node sau nginx trên Ubuntu, HTML render phía máy chủ). Chưa có tên miền, chưa có HTTPS.
- Gói chuyển phần khuyến mãi từ shop cũ **Hương Chất Kids** (cùng chủ, cùng nguồn hàng), bản code 20/10/2026: `js/admin/m-marketing.js`, `m-qua-tang.js`, `m-voucher.js`, phần tính tiền trong `js/app.js` + `checkout.html`, bài kiểm thử `tools/kiem-thu/gia-gio-hang.test.js`, tab sự kiện `js/su-kien.js`, trang `2010/index.html`, README mục quà tặng / hạng khách.
- Gói được viết khi **chưa có code Polome**: mọi chỗ nối với Polome đều qua hook. Việc đầu tiên của bạn là đối chiếu với code thật.
- Trạng thái (01/12/2026, Node 24): `node --test` đạt 38/38 (37 bài + file dữ liệu giả `test/_du-lieu.mjs` được tính là 1). Bản thử chạy được ở cổng 5206. `express-router.js` mới chạy với một "Express giả" trong kiểm thử, **chưa chạy với Express thật**. Trang quản trị mới kiểm cú pháp và API, **chưa mở bằng trình duyệt** (máy làm gói thiếu RAM).

## 2. Gói làm gì

- **Quản trị `/admin/khuyen-mai`**, 8 tab: Flash sale · Combo · Mã giảm giá · Quà tặng · Trang sự kiện · Hạng & quy tắc · Tính thử · Nhật ký.
- **Flash sale có giờ thật:** bắt đầu / kết thúc, tuỳ chọn khung giờ mỗi ngày (như "giờ vàng" shop cũ). Khối trang chủ in `data-end` = giờ kết thúc thật, nên đồng hồ của bản vá gói 03 đếm đúng và tự ẩn khi hết. Không có đợt nào thì không in khối / đồng hồ.
- **Combo:** khách bỏ đủ bộ vào giỏ (hoặc bấm "Mua combo") là được giá combo. Không cần đổi cách Polome lưu giỏ (`[{id, v, q}]`).
- **Mã giảm giá:** toàn shop, theo sản phẩm, riêng tư; giảm %, giảm tiền, miễn ship; đơn tối thiểu, giảm tối đa, hạn dùng, chỉ đơn đầu, tổng lượt, mỗi SĐT 1 lần.
- **Quà tặng:** theo tiền hoặc theo số lượng (thùng), nhiều mốc, chỉ sản phẩm chính hoặc cả đơn trừ hàng loại trừ, quà cộng dồn, "giảm % thay quà", "chỉ khách chưa có hạng".
- **Hạng khách:** mốc và % như shop cũ, **TẮT SẴN** (chủ shop chưa chọn bật). Chỉ cấu hình + tính thử; bật thì cần xác nhận.
- **Một hàm tính tiền thuần `tinhGio(cart, ctx)`** áp mọi thứ theo thứ tự và luật không cộng dồn của shop cũ (README mục "Thứ tự tính tiền").
- **Trang sự kiện `/su-kien/<slug>`:** tên, khẩu hiệu, banner, giờ hiện trang / bắt đầu / kết thúc, đếm ngược, thể lệ, sản phẩm, khối nội dung, mã công khai, quà và flash sale gắn sự kiện, tuỳ chọn noindex (mặc định bật như trang 20/10 shop cũ), xem trước khi mở (`?xem-thu=1`).
- **Giá gạch ngang chỉ là giá thật** (giá thường ngày khi đang flash sale, hoặc "giá trước giảm" admin tự nhập khi bật). Không bao giờ nhân 1,25.

Luật shop cũ đã chép (mỗi dòng một luật):
- Giờ vàng: giảm thẳng % trong khung giờ, làm tròn 100đ, không áp cho combo (`js/app.js` giamGia, gioVangHopLe).
- Mỗi đơn 1 mã; mã không phân biệt hoa thường; đơn tối thiểu; % có trần; giảm tiền không quá tiền hàng; câu báo lỗi giữ nguyên (`applyCoupon`).
- Mã theo sản phẩm chỉ tính trên phần tiền sản phẩm áp dụng; mã riêng tư không hiện công khai (`m-voucher.js`, `couponsFor`).
- Mã freeship công khai tự áp khi đơn đủ điều kiện, không chiếm chỗ 1 mã (`maShipTuDong`) – gói chỉ tự áp mã không giới hạn lượt.
- Giới hạn tổng lượt và 1 lần mỗi SĐT (`maGioiHan`); đơn huỷ/hoàn trả lượt (gói thêm, có khoá chống vượt lượt).
- Hạng: Khách mới < 5tr; Silver 5–20tr 5%; Gold 20–40tr 7%; Diamond 40–100tr 10%; Platinum ≥ 100tr 12%; tính trên đơn không huỷ/hoàn; chỉ khi khách xác thực đúng SĐT (README HCK).
- Hạng không cộng dồn với mã: lấy mức lợi hơn, bằng nhau giữ hạng (`checkout.html` calc).
- Quà: các chương trình không cộng dồn, lấy chương trình quà giá trị cao nhất; chương trình cộng dồn ghép thêm; gợi ý "Mua thêm … để được tặng …" (`giftForGop`).
- Mã giảm tiền không dùng chung quà, mã chỉ freeship thì được (`giftFor`, `maChoQua`, `ketHop`).
- Khách VIP nhận chiết khấu thay quà ở chương trình "chỉ khách mới" (`chiKhachMoi`).
- Mua thùng tặng gói: chỉ đếm phân loại có chữ "thùng"; "2 thùng" tính 2 (`giftForCu`, `heSoMacDinh`).
- Combo đã giảm giá không nhận quà (`laComboGiam`).
- "Hoặc giảm %" thay quà, khách chọn ở thanh toán (`hoacGiam`, `giamQua`).
- Sự kiện có thể tạm dừng quà / giờ vàng thường ngày trong giờ sự kiện (`suKienDangChay`, `giuCT`).
- "Mua từ 2 giảm 3%" (`MULTI_RATE`): có sẵn nhưng **tắt**.
- Giá niêm yết chỉ hiện khi bật (`SITE.showOldPrice = false`).

## 3. Việc cần làm, theo thứ tự

**Bước 0 – Khảo sát code Polome, chưa sửa gì.** Tìm và ghi lại:
- framework (Express hay khác; khác thì viết adapter từ `server/routes.js` theo mẫu `express-router.js`), loại CSDL, dạng session khách và admin;
- code của `POST /api/quote` và `POST /api/orders` (tính tiền, mã giảm giá hiện có ở đâu, lưu những cột nào);
- Polome đã có bảng mã giảm giá / flash sale chưa (để chuyển dữ liệu, không chạy 2 hệ thống song song);
- template trang chủ (khối "Giá sốc hôm nay", `[data-countdown]`), thẻ sản phẩm, trang sản phẩm (`#pPrice`, `#pOld`, `data-price` / `data-old` của phân loại);
- **mọi** chỗ đổi trạng thái đơn; layout chung và menu admin; cách sinh `sitemap.xml`.

Báo chủ shop kết quả trong 5–7 dòng trước khi sửa.

**Bước 1 – Kho dữ liệu thật.** Chạy `server/schema.sql` (PostgreSQL; MySQL xem ghi chú đầu file). Viết `store-postgres.js` có **đúng các hàm** của `server/store-json.js` (gợi ý câu lệnh ở cuối `schema.sql`). `withLock(fn)` phải là transaction có khoá. Không dùng `store-json.js` trên web thật.

**Bước 2 – Khởi tạo và gắn router**, trước route 404:
```js
import { createPromo, configFromEnv } from './modules/09-khuyen-mai-su-kien/server/index.js';
const km = createPromo({ ...configFromEnv(), store, hooks: { listProducts, customerInfo, shippingFor } });
app.use(km.router({ express, hooks: { getCurrentUser, isAdmin, can, adminName, renderPage } }));
```
- `listProducts()` → `{ id, name, slug, price, image, stock, hidden, compareAt?, variants: [{label, price, oos?}] }`.
- `customerInfo(phone)` → `{ spend, hasOrdered }` (tổng tiền đơn không huỷ/hoàn; đã từng đặt chưa).
- `shippingFor({ items, province, subtotal })` → `{ fee, freeshipMin }` theo cách Polome đang tính ship.
- `renderPage({ title, head, body })` bọc trang sự kiện bằng header/footer Polome; nhớ nạp `/khuyen-mai/assets/su-kien.css` (đã có trong `head`).
- Quyền: `promo.view`, `promo.edit` (không có `can` thì mọi admin đều sửa được).

**Bước 3 – Tính tiền giỏ.** Trong `POST /api/quote` trả `await km.quote(req.body, user)` thay phần tính tiền cũ (cùng dạng JSON). Nếu Polome đang có mã giảm giá riêng: chuyển mã sang tab Mã giảm giá rồi bỏ đường cũ – đừng để 2 nơi cùng giảm. Muốn hiện từng dòng giảm và quà: sửa `sumRows` theo README.

**Bước 4 – Đặt đơn.** Trong `POST /api/orders`, **trước** khi lưu: `const k = await km.placeOrder(code, req.body, user)`. `k.ok === false` → trả lỗi `k.msg` cho khách, không lưu. Lưu đơn bằng `k.quote.total` (giá máy chủ tính, không tin giá trình duyệt gửi) và lưu `k.summary` (mã, quà, combo, flash) vào đơn. Lưu lỗi → `km.orderStatusChanged(code, 'cancelled')`. Ở **mọi** chỗ đổi trạng thái đơn gọi `km.orderStatusChanged(code, status)` với `'cancelled'` / `'returned'`.

**Bước 5 – Trang chủ, thẻ và trang sản phẩm.**
- Khối flash sale: in `await km.flashBlockHtml()`, hoặc giữ khối cũ và chỉ in thuộc tính từ `await km.countdownAttr()` (`null` → ẩn cả khối).
- Giá: dùng `km.displayPrices(ids)` (hoặc `displayPrice` trong `server/flash.js`) cho `.price b/s`, `.tag-off`, `#pPrice`, `#pOld`, `data-old` của phân loại. Chỉ in `<s>` / `-%` khi `strike > 0`.
- Khối combo (tuỳ chọn): `GET /api/khuyen-mai/combo`; nút "Mua combo" gọi `Cart.add` từng món rồi về `/gio-hang` (mẫu trong `demo/pages.mjs` + `demo/tai-nguyen/app.js`).

**Bước 6 – Menu admin, sitemap.** Thêm link "Khuyến mãi" → `/admin/khuyen-mai`. Thêm `await km.sitemap()` vào `sitemap.xml`.

**Bước 7 – Kiểm thử.** `node --test` trong thư mục gói phải đạt hết. Chạy test sẵn có của Polome. Thử tay trên máy local với dữ liệu giả: flash sale tới giờ / hết giờ; combo; mã hết lượt; quà theo thùng; trang sự kiện trước / trong / sau giờ; đặt đơn rồi huỷ.

## 4. Lưu ý khi đẩy lên web

- **Không deploy, không push, không chạy migration trên máy chủ thật khi chủ shop chưa đồng ý rõ ràng.** Nói trước sẽ đổi gì.
- **Sao lưu CSDL** trước khi chạy `schema.sql`. Gói chỉ thêm bảng `km_*`. Gỡ: bỏ dòng gắn router + trả `/api/quote`, `/api/orders` về code cũ (giữ bản sao file cũ trước khi sửa); xoá bảng `km_*` nếu muốn.
- Đẩy lên khi chưa có chương trình nào: web chạy y như cũ. Hạng khách tắt sẵn.
- **Gói 03 phải sửa trước** (mục 7): bản `app.js` đang làm hỏng cả giỏ hàng và thanh toán.
- Đổi JS/CSS của gói thì tăng `?v=`. Trang sự kiện cache 60 giây.
- Kiểm tra sau khi lên: `GET /api/khuyen-mai/flash-sale` trả JSON; `/admin/khuyen-mai` chỉ vào được khi đăng nhập admin; `/su-kien/khong-co` ra trang 404 của Polome; giỏ thử có mã + quà tính đúng như tab "Tính thử".

## 5. Thông tin bí mật cần chủ shop cung cấp

Gói **không có bí mật nào** (không API trả phí, không mật khẩu). Chỉ có vài giá trị riêng của shop, đều tuỳ chọn:

| Biến môi trường | Dùng để làm gì | Lấy ở đâu | Bắt buộc? | Để trống thì sao |
|---|---|---|---|---|
| `POLOME_KM_SITE_URL` (không bí mật) | Link chuẩn của trang sự kiện khi chia sẻ Facebook / Google | Khi mua tên miền xong, gõ đúng địa chỉ web, vd `https://polome.vn` (có https, không có / ở cuối) | Tuỳ chọn | Link chia sẻ không có tên miền đầy đủ; trang vẫn chạy |
| `POLOME_KM_SHOP_NAME` (không bí mật) | Tên shop ở tiêu đề trang sự kiện | Tên bạn muốn hiện trên tab trình duyệt | Tuỳ chọn | Hiện "Polome" |
| `POLOME_KM_SHIP_FEE` (không bí mật) | Phí ship dự phòng | Phí ship hiện tại của shop (đồng) | Tuỳ chọn | 30.000đ – chỉ dùng khi dev chưa nối cách tính ship của Polome |
| `POLOME_KM_FREESHIP_MIN` (không bí mật) | Mức miễn phí ship dự phòng | Mức đơn được miễn ship (đồng) | Tuỳ chọn | 500.000đ – như trên |

## 6. Chủ shop chưa quyết (đừng tự đoán, hỏi khi cần)

1. Có bật giảm giá theo hạng không, mốc và % có giữ như shop cũ không. Mặc định: tắt.
2. Giữ luật shop cũ "mã giảm tiền thì không kèm quà", "hạng và mã lấy mức lợi hơn" không.
3. Có dùng "mua từ 2 giảm 3%" không (mặc định tắt).
4. Có in "giá trước giảm" không, và giá nào là giá đã thật sự bán (gói 03, mục 3.3). Mặc định: chỉ gạch giá khi đang flash sale.
5. Polome có tính năng xác thực SĐT (OTP) chưa. Gói coi "đã xác thực" = đang đăng nhập đúng SĐT đặt hàng.
6. Pháp lý khuyến mại: shop cũ không ghi quy định nào về khuyến mại. Khuyến mại ở Việt Nam có quy định riêng (Luật Thương mại và nghị định hướng dẫn về khuyến mại: mức giảm tối đa, tổng thời gian giảm giá trong năm, giá trị quà, thông báo với Sở Công Thương). **Gói không tự chặn theo các mức này.** Đây không phải tư vấn luật: hỏi luật sư hoặc kế toán trước đợt khuyến mại đầu tiên.

**Chưa làm (có thể làm sau):** giới hạn số suất giá flash (vd 50 suất đầu) và số cái mỗi đơn; ưu đãi sinh nhật theo hạng, điểm thưởng, mã giới thiệu, ví voucher và "tự chọn mã tốt nhất" của shop cũ (không thuộc phạm vi gói); hệ số quy đổi thùng (`factors`) chỉ sửa được qua API, chưa có ô trong trang quản trị; tải ảnh banner (admin dán đường dẫn ảnh); khối combo trên trang sự kiện.

## 7. Phụ thuộc gói khác

- **Gói 03 – ĐÃ SỬA ngày 01/12/2026 lúc 18:10** (gói 03 đóng lại bản mới; kiểm tra lại: file phải có `$$('[data-countdown]')` và `$$('b', el)`). Ghi chú cũ: dòng 51–52 dùng `$('[data-countdown]').forEach` và `$('b', el)`. Trong `app.js` của Polome, `$` là `querySelector` (trả 1 phần tử hoặc `null`), không có `.forEach`. Kết quả: lỗi ngay khi chạy, **mọi đoạn phía sau dừng** – ô tìm kiếm, trang sản phẩm, giỏ hàng, thanh toán đều hỏng trên mọi trang. Sửa: đổi lại thành `$$('[data-countdown]')` và `$$('b', el)` như bản gốc (`app.goc.js` dòng 47–48). Gói này chưa sửa file đó (không được ghi ngoài thư mục gói). `demo/tai-nguyen/app.js` có bản đúng để đối chiếu.
- Gói 03 mục 3.2: đồng hồ đọc `data-end` – gói này in đúng thuộc tính đó (`flashBlockHtml`, `countdownAttr`).
- Gói 03 mục 3.3: giá gạch ngang – gói này chỉ in giá thật. Khi đã nối `displayPrice`, có thể bỏ phần `.price s, #pOld, .tag-off` trong `an-tam-thoi.css` (giữ `.card-meta` cho tới khi có số "đã bán" thật).
- Gói 01 (đối tác): hoa hồng tính trên tiền hàng **sau giảm** → truyền `k.quote.subtotal - k.quote.discount` làm `goodsTotal` cho `aff.orderCreated`.
- Gói OTP (nếu có sau này): khi có, `verified` trong `customerInfo` / báo giá nên lấy từ OTP thay cho "đang đăng nhập".
- **Gói 16 – Hạng khách & quà tặng (thêm 01/12/2026, chi tiết ở `CHANGELOG.md`).** Gói 16 sửa gói này, chỉ cộng thêm. Kiểm thử sau khi sửa: 42/42 đạt (38 cũ + 4 mới).
  - **Hạng khách.** Gói 16 cung cấp hook `customerInfo(phone, user)`: tính tổng chi tiêu từ đơn hàng của Polome (bỏ đơn huỷ/hoàn) và có bộ nhớ tạm. Hook trả `verified: false` khi khách chưa đủ điều kiện xác thực (gói 06 đăng nhập / OTP). Gói này đã sửa `customerCtx` để truyền `user` và tôn trọng `verified: false`. Gắn: `createPromo({ hooks: { listProducts, customerInfo: hq.customerInfo, shippingFor } })`.
  - **Bảng hạng chỉ có ở đây** (`settings.tiers` của gói này). Gói 16 đọc bảng qua `km.service.loadPromo()`, không chép.
  - **Vị quà.** Lựa chọn quà có thêm cờ `isDefault`, sửa được trong trang quản trị. `tinhGio` nhận `ctx.giftOptions` (vị cho từng chương trình) và trả `gift.lines`, `gift.text`. `orderSummary` có `gift.text`, `gift.lines`. Polome in `k.summary.gift.text` vào tin báo đơn và trang quản trị đơn.
  - **Body từ trình duyệt.** Body `/api/quote` và `/api/orders` nhận thêm `giftOptions` (gói 16 gửi từ `localStorage`).

## 8. Báo lại cho chủ shop khi xong

Gồm 4 ý:
- đã gắn gì, ở file nào của Polome;
- kết quả `node --test` và kết quả thử tay (flash sale, combo, mã, quà, trang sự kiện);
- những gì còn chờ chủ shop quyết (mục 6);
- đã đẩy lên web chưa, và cách tắt nhanh: tắt từng chương trình trong `/admin/khuyen-mai`, hoặc bỏ dòng gắn router và trả `/api/quote` về code cũ.
