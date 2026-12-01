# Gói 16 – Hạng khách & quà tặng (Polome)

Tính hạng khách từ tổng chi tiêu, áp luật xác thực, in khối "Hạng của bạn" và khối hạng / quà ở giỏ. Khách chọn vị quà, vị đi vào đơn. Không có dependency, Node 18+ ESM, không build. **Cần gói `09-khuyen-mai-su-kien` ở thư mục bên cạnh**: bảng hạng, cách tính giỏ và chương trình quà đều nằm ở gói 09.

## Các file

| File | Việc |
|---|---|
| `server/index.js` | Cửa vào: `createHangQua({ hooks, config })` → `{ service, router, customerInfo, accountBlockHtml, orderChanged }` |
| `server/service.js` | Đọc đơn qua hook, bộ nhớ tạm, `customerInfo` cho gói 09, `myTier`, `cartBox` |
| `server/tier.js` | Thuần: `spendFromOrders`, `isCountedOrder`, `tierProgress`, `verification`, `tierCouponNote` |
| `server/gift-view.js` | Thuần: `giftView` (khối quà), `orderGiftText` (câu quà cho tin báo / quản trị đơn) |
| `server/render.js` | HTML khối "Hạng của bạn" và khối giỏ (mọi chữ đều esc) |
| `server/routes.js` | Bảng route không phụ thuộc framework |
| `server/express-router.js` | Gắn vào Express của Polome (truyền `express` vào) |
| `server/config.js` | Mặc định + đọc biến `POLOME_HQ_*` |
| `server/schema.sql` | Không có bảng; gợi ý chỉ mục `orders(phone)` |
| `public/hang-qua.js`, `public/hang-qua.css` | Phía trình duyệt: nạp khối, lưu vị quà ở `localStorage['hq_qua']`, `window.PolomeHQ.orderFields()` |
| `demo/` | Bản thử node:http cổng 5213, dữ liệu giả trong bộ nhớ, nối gói 09 thật |
| `test/` | `node --test` |

## Hook của Polome

| Hook | Bắt buộc | Trả về |
|---|---|---|
| `listOrders({ phone })` | có | `[{ code, phone, total, status, type?, createdAt }]` đơn của SĐT đó. `total` = tiền khách trả; `status` = chữ trạng thái Polome |
| `getTierSettings()` | có | `{ enabled, verifiedOnly, levels:[{key,label,min,pct}] }` = `(await km.service.loadPromo()).settings.tiers` (gói 09) |
| `quote(body, user)` | cho khối giỏ | `km.service.quote(body, user)` (kết quả `tinhGio` gói 09) |
| `isPhoneVerified(user, phone)` | không | `true` nếu SĐT tài khoản đã xác thực OTP (chỉ dùng khi `requireOtp`) |
| Router: `getCurrentUser(req)` | có | `{ id, phone, verifiedBy?, phoneVerified? }` hoặc `null` |

Gói 09 gọi lại gói này qua `customerInfo(phone, user)` → `{ spend, hasOrdered, verified }`:
- Chưa xác thực đúng số thì `spend = 0`, trừ khi gói 09 đặt `verifiedOnly: false`. Nhờ vậy không ai dò được hạng của số người khác.
- `hasOrdered` vẫn trả thật, để mã "chỉ đơn đầu" của gói 09 chạy đúng.

## API

| Method | Đường dẫn | Ai gọi | Vào → ra |
|---|---|---|---|
| GET | `/api/hang-qua/hang-cua-toi` | trang tài khoản | → `{ ok, html, data }`. Chưa đăng nhập: chỉ bậc hạng + nút đăng nhập |
| POST | `/api/hang-qua/gio` | giỏ / thanh toán (JSON) | `{ items, coupon, phone?, province?, giftChoice?, giftOptions? }` → `{ ok, note:{kind,text}\|null, gift, html }` |
| GET | `/hang-qua/assets/*` | trình duyệt | `hang-qua.js`, `hang-qua.css` |

Mọi phản hồi API có `Cache-Control: private, no-store`. POST chỉ nhận `application/json`.

`note.kind`:
- `tier`: đơn được giảm theo hạng.
- `tier-wins`: mã giảm ít hơn hạng nên không áp.
- `coupon-wins`: mã lợi hơn nên dùng mã.
- `both`: chủ shop cho cộng dồn.
- `new`: khách mới, kèm số tiền còn thiếu để lên hạng.
- `login` / `phone` / `otp`: chưa đủ điều kiện xác thực.

## Bản vá `/js/app.js` của Polome (2 chỗ)

```js
// chỗ dựng body cho /api/quote VÀ /api/orders
const body = { items, coupon, phone, /* … như cũ … */ ...(window.PolomeHQ ? PolomeHQ.orderFields() : {}) };   // + { giftOptions, giftChoice }
// khách chọn "giảm % thay quà" → tổng tiền đổi
document.addEventListener('hq:qua-doi', () => tinhLaiGio());
```

## Dữ liệu vị quà đi đâu

1. Khách bấm vị trong `<div data-hq-gio>` → `localStorage['hq_qua'] = { options: { idChươngTrình: 'Cam – đề kháng' }, choice: 'qua' }`.
2. `/api/quote`, `/api/orders` gửi `giftOptions` → gói 09 `tinhGio(ctx.giftOptions)` → `gift.chosen`, `gift.lines`, `gift.text`.
3. `km.placeOrder` → `k.summary.gift = { description, chosen, choice, programmeIds, text, lines }`. Polome lưu vào đơn.
4. Tin báo / email / quản trị đơn: `orderGiftText(summary)` → `"10 gói nước ép Lotte (Cam – đề kháng)"`.

Khách chưa chọn thì dùng vị mặc định: ô "Mặc định khi khách chưa chọn" ở tab Quà tặng của gói 09. Không đánh dấu thì lấy vị đầu tiên.

## Cấu hình (`.env.example`)

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `POLOME_HQ_CACHE_SECONDS` | 300 | Giây giữ tổng chi tiêu (0 = không giữ) |
| `POLOME_HQ_EXCLUDE_STATUSES` | `huy,hoan,cancel,return,refund,goi lai,callback` | Trạng thái chứa chữ này (không dấu) thì không tính. **Polome có "Hoàn tất" thì phải đổi** |
| `POLOME_HQ_REQUIRE_OTP` | tắt | `1` = cần SĐT tài khoản đã xác thực OTP |

Thêm trong code (không phải biến môi trường): `config.loginUrl` (mặc định `/dang-nhap?back=/tai-khoan`), `config.otpUrl` (trống = không hiện nút xác thực).

## Chạy thử

```bash
cd 16-hang-khach-qua-tang
node --test                      # kiểm thử (cần thư mục 09 bên cạnh)
node demo/server.mjs             # http://127.0.0.1:5213/demo
node demo/server.mjs --otp       # bắt buộc OTP
```

Bản thử có 3 khách giả. Gold có 22 triệu, đơn 30 triệu đã huỷ không tính. Khách mới có 1,2 triệu. Khách thứ ba chưa xác thực OTP.

Bản thử có:
- 2 chương trình quà như shop cũ: mua thùng Lotte tặng gói; đơn từ 1 triệu tặng gói, chỉ khách chưa có hạng, mặc định vị Cam;
- 2 mã giả: GIAM50K, GIAM300K;
- các trang: `/tai-khoan` (khối in bằng trình duyệt và bằng máy chủ), `/gio-hang` (chọn vị, đặt đơn giả), `/demo/don` (cột "Quà tặng").

Mỗi đơn giả in một dòng "tin báo đơn GIẢ" ra màn hình.
