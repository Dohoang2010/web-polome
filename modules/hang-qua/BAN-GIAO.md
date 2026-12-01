# Bàn giao: gói "Hạng khách & quà tặng" cho Polome

File này viết cho Claude (hoặc dev) sẽ gắn gói vào code thật của Polome. Đọc hết file này, rồi đọc `README.md` (hook, API, dữ liệu, bản vá `app.js`). Trả lời chủ shop bằng tiếng Việt, ngắn gọn, không dùng thuật ngữ khó: chủ shop không rành kỹ thuật.

## 1. Bối cảnh

- **Polome** là shop online bán đặc sản, thực phẩm và hàng mẹ bé, chạy ở `http://160.250.4.124` (Node sau nginx trên Ubuntu, HTML render phía máy chủ). Khách có tài khoản số điện thoại + mật khẩu; thanh toán COD.
- Gói chuyển mục "Khách hàng thân thiết, OTP & quà tặng" của shop cũ **Hương Chất Kids** (cùng chủ, cùng nguồn hàng), bản 20/10/2026: `README.md` của shop cũ, `js/app.js` (tierOf, giftBox, chọn vị), `cart.html`, `checkout.html` (calc: hạng hay mã), `account.html` (thẻ thành viên, tiến độ lên hạng), `tools/apps-script.gs` (tinhChiTieu).
- Gói làm phần còn thiếu quanh **gói 09** (khuyến mãi). Gói 09 đã có bảng hạng, áp % hạng trong `tinhGio`, các chương trình quà. Gói này thêm:
  - tính tổng chi tiêu từ đơn của Polome;
  - luật xác thực;
  - khối "Hạng của bạn";
  - dòng giải thích hạng và mã ở giỏ;
  - chọn vị quà.

  Gói có sửa nhỏ gói 09, chỉ cộng thêm (`09-khuyen-mai-su-kien/CHANGELOG.md`).
- Trạng thái (01/12/2026, Node 24):
  - Gói 16: `node --test` đạt 10/10. Bản thử ở cổng 5213 đã kiểm bằng `curl`: hạng Gold, hạng hay mã, chọn vị Cam vào đơn và tin báo.
  - Gói 09: đạt 42/42 sau khi sửa.
  - Phần chưa chạy: `express-router.js` mới chạy với "Express giả", chưa chạy với Express thật. Trang chưa mở bằng trình duyệt (máy làm gói thiếu RAM).

## 2. Gói làm gì

- **Tổng chi tiêu → hạng**:
  - Tính từ đơn của Polome qua hook `listOrders({ phone })`. Bỏ đơn huỷ / hoàn / "gọi lại" như shop cũ.
  - Giữ trong bộ nhớ 5 phút. Đơn đổi thì xoá ngay.
  - Mốc và % lấy từ gói 09: **bảng hạng chỉ có một nơi**.
- **Luật xác thực**: chỉ giảm theo hạng khi khách **đăng nhập** (gói 06) và **SĐT đặt hàng = SĐT tài khoản**. Bật `POLOME_HQ_REQUIRE_OTP=1` thì tài khoản còn phải đã xác thực SĐT bằng OTP.
  - Chưa xác thực thì gói **không trả chi tiêu** cho gói 09. Người lạ gõ số của khách khác không dò được hạng của họ.
- **Khối "Hạng của bạn"** ở `/tai-khoan`:
  - tổng đã chi;
  - hạng hiện tại, thanh tiến độ;
  - "Mua thêm X để lên hạng Y – giảm Z% mọi đơn";
  - bậc các hạng.

  Chưa đăng nhập thì hiện giới thiệu các hạng và nút đăng nhập.
- **Dòng hạng – mã ở giỏ / thanh toán**: hạng và mã **không cộng dồn**. Web lấy mức lợi hơn, bằng nhau giữ hạng (như shop cũ). Dòng này nói rõ đơn đang dùng gì và vì sao. Nó cũng nhắc khách đăng nhập, dùng đúng số, hoặc xác thực OTP khi cần.
- **Quà có chọn vị**:
  - Khách chọn vị ngay ở giỏ (vd "Hồng – tăng cân" / "Cam – đề kháng" như shop cũ). Chưa chọn thì lấy vị **mặc định**: admin đánh dấu ở gói 09, không đánh dấu thì lấy vị đầu.
  - Quà cộng dồn chọn vị riêng. Chọn "giảm % thay quà" thì không hỏi vị quà chính.
  - Vị đi vào đơn: `k.summary.gift.text` = "10 gói nước ép Lotte (Cam – đề kháng)". Polome in câu này vào tin báo đơn, email và cột "Quà tặng" ở quản trị đơn.

Luật shop cũ đã chép (mỗi dòng một luật):
- Tổng chi tiêu: cộng tiền các đơn của SĐT, bỏ đơn có trạng thái chứa "huỷ / hoàn" và dòng "gọi lại" (`tinhChiTieu`).
- Hạng: Khách mới < 5tr; Silver 5tr 5%; Gold 20tr 7%; Diamond 40tr 10%; Platinum 100tr 12% (bảng ở gói 09 `DEFAULT_TIERS`).
- Ưu đãi hạng chỉ tính khi khách đã xác thực đúng SĐT đặt hàng (README HCK; `checkout.html` "chỉ tính khi số điện thoại đang nhập đã xác thực OTP").
- Không lộ hạng trước khi xác thực ("Xác thực số điện thoại để xem mẹ đang ở hạng nào", `account.html`).
- Hạng và mã không cộng dồn, lấy mức lợi hơn, bằng nhau giữ hạng (`checkout.html` calc, `ketHop().hangMa`).
- Tiến độ: "Mua thêm X để lên hạng Y"; hạng cao nhất thì cảm ơn (`account.html` thangHang).
- Khách chọn vị quà ở giỏ, mặc định vị đầu; vị đi kèm đơn dạng `moTa (vi)` (`giftBox`, `checkout.html` dòng 452, README HCK).
- Chọn "giảm % thay quà" thì quà chính không đi kèm (`giamQua`).

## 3. Việc cần làm, theo thứ tự

**Bước 0 – Khảo sát code Polome, chưa sửa gì.** Tìm và ghi lại:
- bảng / cột đơn hàng: SĐT, tổng tiền, **danh sách trạng thái đơn thật**.
  - **Quan trọng:** luật shop cũ bỏ mọi trạng thái chứa chữ "hoàn". Nếu Polome có trạng thái "Hoàn tất" / "Hoàn thành" (= giao xong) thì phải đặt `POLOME_HQ_EXCLUDE_STATUSES=huy,hoan hang,hoan tien,goi lai`. Không đặt thì đơn đã giao **bị bỏ** khỏi hạng.
- `getCurrentUser(req)` trả gì. Cần `phone`, và nếu có gói 06 thì cần `verifiedBy: 'otp'` hoặc `phoneVerified: true`.
- gói 09 đã gắn chưa (gói này cần gói 09);
- trong `/js/app.js`: chỗ dựng body `/api/quote` và `/api/orders`, khung giỏ và thanh toán;
- chỗ gửi tin báo đơn cho shop, email xác nhận, trang danh sách / chi tiết đơn ở admin;
- **mọi** chỗ đổi trạng thái đơn.

Báo chủ shop kết quả trong 5–7 dòng trước khi sửa.

**Bước 1 – Khởi tạo, nối với gói 09, gắn router** (trước route 404):
```js
import { createPromo, configFromEnv as kmEnv } from './modules/09-khuyen-mai-su-kien/server/index.js';
import { createHangQua, configFromEnv as hqEnv, orderGiftText } from './modules/16-hang-khach-qua-tang/server/index.js';
const km = createPromo({ ...kmEnv(), store, hooks: { listProducts, shippingFor, customerInfo: (phone, user) => hq.customerInfo(phone, user) } });
const hq = createHangQua({ config: { ...hqEnv(), loginUrl: '/dang-nhap?back=/tai-khoan' }, hooks: {
  listOrders: ({ phone }) => db.ordersByPhone(phone),            // [{ code, phone, total, status, createdAt }]
  getTierSettings: async () => (await km.service.loadPromo()).settings.tiers,
  quote: (body, user) => km.service.quote(body, user),
  // isPhoneVerified: (user, phone) => …                         // tuỳ chọn, khi bật POLOME_HQ_REQUIRE_OTP
} });
app.use(km.router({ express, hooks: { getCurrentUser, isAdmin, can, adminName, renderPage } }));
app.use(hq.router({ express, hooks: { getCurrentUser } }));
```

**Bước 2 – Trang tài khoản.** Trong `/tai-khoan` in `await hq.accountBlockHtml(user)` (máy chủ in sẵn), hoặc đặt `<div data-hq-hang></div>` và nạp:
```html
<link rel="stylesheet" href="/hang-qua/assets/hang-qua.css">
<script src="/hang-qua/assets/hang-qua.js" defer></script>
```

**Bước 3 – Giỏ hàng và thanh toán.**
- Đặt `<div data-hq-gio></div>` gần phần tổng tiền ở `/gio-hang` và `/thanh-toan`. Nạp 2 file như trên.
- Sửa `/js/app.js`, 2 dòng. Ở chỗ dựng body `/api/quote` **và** `/api/orders`, thêm `...(window.PolomeHQ ? PolomeHQ.orderFields() : {})`.
- Thêm `document.addEventListener('hq:qua-doi', <hàm tính lại giỏ>)`: chọn "giảm % thay quà" làm đổi tổng tiền.
- Ô số điện thoại ở thanh toán phải là `input[name="phone"]` trong `form`.
- Đổi giỏ xong có thể gọi `document.dispatchEvent(new Event('hq:refresh'))` cho khối cập nhật ngay. Không gọi thì khối tự kiểm 1,5 giây một lần, chỉ gọi máy chủ khi có thay đổi.
- Gói 05 (mua nhanh) có đường đặt đơn riêng: thêm `giftOptions` y như vậy nếu có quà.

**Bước 4 – Đặt đơn, tin báo, quản trị đơn.**
- Trong `POST /api/orders`, gọi `km.placeOrder` như CLAUDE.md gói 09. Lưu `k.summary` vào đơn, có `gift.text` và `gift.lines`.
- Tin báo cho shop, email xác nhận, cột "Quà tặng" ở trang quản trị đơn: in `orderGiftText(k.summary)` (hoặc `orderGiftText(đơn.summary)` với đơn đã lưu).
- Sau khi lưu đơn, và ở **mọi** chỗ đổi trạng thái đơn, gọi `hq.orderChanged({ phone })`. Gọi cạnh `km.orderStatusChanged(...)`. Hạng cập nhật ngay, không chờ hết 5 phút.

**Bước 5 – Kiểm thử.** `node --test` trong cả thư mục 16 và 09 phải đạt hết. Thử tay trên máy local với dữ liệu giả:
- khách Gold đăng nhập đúng số → giảm 7%; nhập mã nhỏ hơn → giữ hạng; mã lớn hơn → dùng mã;
- chưa đăng nhập → không giảm, có nhắc;
- chọn vị Cam → đơn và tin báo ghi Cam;
- huỷ đơn → tổng chi tiêu giảm ngay.

## 4. Lưu ý khi đẩy lên web

- **Không deploy, không push, không chạy migration trên máy chủ thật khi chủ shop chưa đồng ý rõ ràng.** Nói trước sẽ đổi gì.
- Gói không tạo bảng. Chỉ có một chỉ mục gợi ý trên `orders(phone)` (`server/schema.sql`), xem kỹ trước khi chạy và **sao lưu CSDL trước**.
- Giữ bản sao `app.js`, template tài khoản / giỏ / thanh toán trước khi sửa. Gỡ: bỏ dòng `app.use(hq.router(...))`, bỏ `customerInfo` khỏi hook gói 09 (gói 09 coi mọi khách là khách mới: không giảm hạng), bỏ 2 thẻ nạp file. Đơn cũ vẫn giữ chữ quà.
- Hạng khách ở gói 09 **tắt sẵn**: đẩy lên khi chưa bật thì khách chỉ thấy khối quà và tổng chi tiêu, không ai được giảm.
- Đổi JS/CSS của gói thì tăng `?v=`.
- Kiểm tra sau khi lên:
  - `GET /api/hang-qua/hang-cua-toi` khi chưa đăng nhập: chỉ có bậc hạng, không có số tiền.
  - Đăng nhập: ra đúng tổng chi tiêu.
  - Giỏ có quà: hiện ô chọn vị.
  - Đơn thử: tin báo có vị quà.

## 5. Thông tin bí mật cần chủ shop cung cấp

Gói **không có bí mật nào** (không API trả phí, không mật khẩu). Chỉ có 3 lựa chọn của shop, đều tuỳ chọn:

| Biến môi trường | Dùng để làm gì | Lấy ở đâu | Bắt buộc? | Để trống thì sao |
|---|---|---|---|---|
| `POLOME_HQ_CACHE_SECONDS` (không bí mật) | Số giây web nhớ tổng chi tiêu của khách trước khi đếm lại | Chủ shop không cần đổi. Dev đặt nếu muốn hạng cập nhật nhanh / chậm hơn | Tuỳ chọn | 300 giây (5 phút); đơn mới hoặc đơn đổi trạng thái vẫn cập nhật ngay |
| `POLOME_HQ_EXCLUDE_STATUSES` (không bí mật) | Trạng thái đơn nào **không** tính vào hạng | 1) Mở trang quản trị đơn của Polome. 2) Xem danh sách trạng thái (vd "Đã huỷ", "Hoàn hàng", "Hoàn tất"). 3) Báo dev những trạng thái nào là đơn không thành. Dev ghi chữ không dấu, cách nhau dấu phẩy | Tuỳ chọn, **nhưng phải kiểm tra** (mục 3, Bước 0) | Bỏ mọi trạng thái chứa "huỷ", "hoàn", "gọi lại", như shop cũ |
| `POLOME_HQ_REQUIRE_OTP` (không bí mật) | `1` = chỉ tài khoản đã xác thực số điện thoại bằng mã OTP mới được giảm theo hạng | Chủ shop chọn (mục 6) | Tuỳ chọn | Chỉ cần đăng nhập đúng số là được giảm |

Mốc và % các hạng **không** nằm ở đây: chủ shop sửa ở `/admin/khuyen-mai` → tab "Hạng & quy tắc" (gói 09).

## 6. Chủ shop chưa quyết (đừng tự đoán, hỏi khi cần)

1. **Bật giảm giá theo hạng chưa**, mốc và % có giữ như shop cũ không. Gói 09 mặc định tắt.
2. **Đơn nào được tính vào hạng.** Shop cũ tính mọi đơn chưa huỷ / hoàn, kể cả đơn đang chờ giao. Muốn chỉ tính đơn "Đã giao" thì đổi `POLOME_HQ_EXCLUDE_STATUSES`. Tổng tính theo số tiền khách trả của đơn: có trừ phí ship hay không tuỳ cột `total` Polome đưa vào.
3. **Bắt buộc OTP hay chỉ cần đăng nhập.** Tài khoản Polome cũ đăng ký bằng mật khẩu, chưa chắc đã xác thực số. Shop cũ bắt OTP.
4. **Tên vị quà.** "Hồng – tăng cân" / "Cam – đề kháng" chép từ shop cũ. Đây là câu nói về công dụng, không phải chữa bệnh, nhưng phải khớp nhãn / bản công bố của sản phẩm. Chủ shop xác nhận hoặc đổi thành "Vị hồng" / "Vị cam" ở `/admin/khuyen-mai` → Quà tặng. Gói không tự viết công dụng nào.
5. **Khách quen của shop cũ.** Có cho hạng ở Polome theo chi tiêu ở shop cũ không. Gói **không** chép dữ liệu khách của shop cũ. Muốn làm thì chủ shop quyết, cần sự đồng ý của khách (Luật Bảo vệ dữ liệu cá nhân). Đây không phải tư vấn luật.
6. Giảm giá theo hạng là một hình thức khuyến mại. Quy định khuyến mại xem mục 6 CLAUDE.md gói 09. Đây không phải tư vấn luật: hỏi luật sư hoặc kế toán.

**Chưa làm (có thể làm sau):**
- ưu đãi sinh nhật theo hạng, điểm thưởng, ví voucher của shop cũ (ngoài phạm vi);
- màu / biểu tượng riêng cho từng hạng;
- trang quản trị riêng: mốc hạng sửa ở gói 09; danh sách khách theo hạng thuộc gói 10;
- gửi tin "chúc mừng lên hạng";
- chạy với Express thật và mở bằng trình duyệt.

## 7. Phụ thuộc gói khác

- **Gói 09 – bắt buộc**, bản có `CHANGELOG.md` mục 01/12/2026. Gói này đã sửa gói 09, chỉ cộng thêm (kiểm thử gói 09: 38 → 42 đạt):
  - `customerInfo(phone, user)` nhận thêm user và có thể trả `verified:false`;
  - lựa chọn quà có cờ `isDefault`;
  - `tinhGio` nhận `ctx.giftOptions`, trả `gift.lines`, `gift.text`;
  - `orderSummary` có `gift.text`, `gift.lines`;
  - admin có ô "Mặc định khi khách chưa chọn".

  Kiểm thử của gói 16 import thẳng `../../09-khuyen-mai-su-kien/server/index.js`: giữ hai thư mục cạnh nhau.
- **Gói 06 – đăng nhập / OTP.** `getCurrentUser(req)` phải trả `phone`. Khi bật `POLOME_HQ_REQUIRE_OTP`, tài khoản tạo bằng OTP cần có `verifiedBy: 'otp'` (gói 06 truyền khi `createUser`), hoặc Polome truyền hook `isPhoneVerified`.
- **Gói 03** – bản vá `app.js` phải chạy được (giỏ và thanh toán dùng `app.js`).
- **Gói 10 – quản trị đơn hàng.** Cột / ô "Quà tặng" nên in `orderGiftText(đơn.summary)`. Gói này không sửa gói 10.
- **Gói 05 – mua nhanh.** Gửi thêm `giftOptions` khi đặt đơn nếu muốn khách chọn vị ở đó.

## 8. Báo lại cho chủ shop khi xong

Gồm 4 ý:
- đã gắn gì, ở file nào của Polome;
- kết quả `node --test` (gói 16 và 09) và kết quả thử tay (hạng, mã, chọn vị, huỷ đơn);
- những gì còn chờ chủ shop quyết (mục 6), nhất là danh sách trạng thái đơn và tên vị quà;
- đã đẩy lên web chưa, và cách tắt nhanh: tắt hạng ở `/admin/khuyen-mai` → "Hạng & quy tắc", hoặc bỏ dòng gắn router của gói 16.
