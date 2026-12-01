# Bàn giao: gói "Điểm danh, ví voucher, giới thiệu bạn bè, ví điểm" cho Polome

File này viết cho Claude (hoặc dev) sẽ gắn gói này vào code thật của Polome. Đọc hết file này, rồi đọc `README.md` (chi tiết API, bảng dữ liệu, cấu hình, cách gắn từng bước). Trả lời chủ shop bằng tiếng Việt, ngắn gọn, không dùng thuật ngữ khó: chủ shop không rành kỹ thuật.

## 1. Bối cảnh

- **Polome** là shop online bán đặc sản, thực phẩm và hàng mẹ bé, web ở `http://160.250.4.124` (Node sau nginx trên Ubuntu, HTML render phía máy chủ). **Chưa có tên miền, chưa có HTTPS.** Khách đăng nhập bằng SĐT + mật khẩu, chỉ có COD.
- Gói này chuyển tính năng từ shop cũ **Hương Chất Kids** (cùng chủ), bản code 20/10/2026: điểm danh hằng ngày + ví voucher, giới thiệu bạn bè + ví điểm, và phần quản trị tương ứng (mục "Chat với khách, điểm giới thiệu, điểm danh" trên bảng chọn của chủ shop, **trừ chat** – gói khác làm, **trừ affiliate** – gói 01 đã làm). Luật giữ như shop cũ; chỗ nào khác đều ghi rõ.
- Gói được viết khi **chưa có code Polome**: mọi chỗ nối với Polome đều qua hook. Việc đầu tiên của bạn là đối chiếu với code thật.
- Trạng thái: **44/44 bài `node --test` đạt** (01/12/2026, Node 24). Bản thử chạy được ở cổng 5204, đã thử bằng `curl`: 4 trang khách, API khách, API quản trị (đủ / thiếu quyền), luồng đặt đơn có voucher + điểm → huỷ → hoàn; luồng giới thiệu → giao → cộng điểm. **Chưa kiểm:** `server/express-router.js` với Express thật; giao diện **chưa mở bằng trình duyệt** (máy làm gói thiếu RAM, chỉ kiểm cú pháp + `curl`).

## 2. Gói làm gì (tóm tắt)

- `/diem-danh`: mỗi ngày (giờ Việt Nam) lần đầu đăng nhập hoặc bấm nút → +1.000 điểm. Ngày đôi (01/01 … 12/12) → voucher 30.000đ. Liền trong tháng đủ 10 / 20 / 30 ngày → voucher 10k / 20k / 30k (mỗi mốc 1 lần / tháng). Lịch tháng, chuỗi, mốc sắp đạt.
- `/vi-voucher`: voucher của khách theo trạng thái. Voucher giảm tiền cố định, đơn từ 200.000đ, hạn 30 ngày, mỗi đơn 1 voucher.
- `/gioi-thieu-ban-be`: mã = SĐT khách, link `?ref=SĐT`. Bạn mới được giảm 5% đơn đầu; đơn **đã giao** → người giới thiệu được 5% giá trị đơn thành điểm. Huỷ / hoàn → thu hồi.
- `/vi-diem`: số dư, đang giữ, lịch sử. 1 điểm = 1đ; mỗi đơn dùng tối đa 10% tiền hàng.
- `/admin/tich-diem`: thống kê, cấu hình phần thưởng (có xem trước), lịch sử điểm danh, voucher đã cấp + thu hồi có lý do, quan hệ giới thiệu + top 10, ví điểm + sổ giao dịch, cộng / trừ điểm tay có lý do và nhật ký, xuất CSV. Phân quyền đúng tên quyền của shop cũ.
- Thanh toán: `reserve()` giữ chỗ ưu đãi (giảm giới thiệu, voucher, điểm) trong `POST /api/orders`, `orderStatusChanged()` khi đơn đổi trạng thái. Có khối giao diện gắn sẵn cho `/thanh-toan` (`public/uu-dai-thanh-toan.js`).
- Giới thiệu bạn bè **khác hẳn** affiliate (gói 01): `?ref=SĐT` + localStorage `pl_ref` + thưởng điểm, so với `?aff=MÃ` + cookie `pl_aff` + hoa hồng tiền. Một đơn có thể vừa có đối tác affiliate vừa có mã giới thiệu (shop cũ cũng vậy) – nếu chủ shop không muốn thì xem mục 6.

## 3. Việc cần làm, theo thứ tự

**Bước 0 – Khảo sát code Polome, chưa sửa gì.** Tìm và ghi lại:
- framework (Express hay khác; khác thì viết adapter từ `server/routes.js` theo mẫu `express-router.js`), loại CSDL, cách kết nối;
- session khách (lấy SĐT ở đâu) và session admin, có phân quyền nhân viên chưa;
- chỗ **đăng nhập thành công**, chỗ **tạo tài khoản**, `POST /api/orders` (lưu đơn ở đâu, tính tiền hàng / mã giảm giá / ship thế nào), `/api/quote`, và **mọi** chỗ đổi trạng thái đơn;
- đếm đơn theo SĐT được không (cần cho "chỉ khách mới"), khách có cờ khoá không;
- gói 01 (affiliate) đã gắn chưa, gắn ở đâu trong `POST /api/orders`;
- layout chung (header / footer), trang `/tai-khoan`, menu admin, gửi email được chưa.

Báo chủ shop kết quả trong 5–7 dòng trước khi sửa.

**Bước 1 – Kho dữ liệu thật.** Sao lưu CSDL, chạy `server/schema.sql` (PostgreSQL; MySQL xem ghi chú đầu file). Viết `store-postgres.js` có **đúng các hàm** của `server/store-json.js` (cùng tên, async, cùng kiểu trả về; `insert*` trả `false` khi trùng khoá). `withLock(fn)` = transaction + `pg_advisory_xact_lock`. **Không** dùng `store-json.js` trên web thật.

**Bước 2 – Khởi tạo và router.** README mục "Gắn vào Polome" bước 2–3. Hook bắt buộc: `findCustomer(phone)` (khách đã có / đã mua bao nhiêu đơn / bị khoá), `getCurrentUser(req)`, `isAdmin(req)`. Tuỳ chọn: `can`, `adminName`, `customerNames`, `sendEmail`, `notifyShop`. Gắn router **trước** route 404.

**Bước 3 – Đăng nhập, đăng ký.** Sau đăng nhập thành công gọi `loyal.afterLogin(user)` và trả `message` cho trình duyệt để hiện thông báo nhỏ. Thêm ô "Mã giới thiệu (không bắt buộc)" `name="ref"` vào `/dang-ky`; sau khi tạo tài khoản gọi `loyal.afterSignup(user, req.body.ref)`. Thêm `bat-ma-gioi-thieu.js` vào layout chung (tự điền ô ref từ link).

**Bước 4 – Thanh toán (quan trọng nhất).** Trong `POST /api/orders`: `reserve()` → lưu đơn (trừ `totalDiscount`) → `orderCreated()`; lưu lỗi thì `release()`. Trong `/api/quote`: `quote()`. Các con số **tính ở máy chủ** từ giỏ thật, không lấy từ trình duyệt. Gắn khối `uu-dai-thanh-toan.js` vào `/thanh-toan` (hoặc tự làm UI) và gửi `PolomeUuDai.value()` trong `body.loyalty`. Nếu có gói 01: gọi hook của gói 01 **sau** khi lưu đơn như README gói 01; tiền hàng gửi cho affiliate là tiền **sau** mọi giảm (kể cả giảm của gói này).

**Bước 5 – Trạng thái đơn.** Ở **mọi** chỗ đổi trạng thái gọi `loyal.orderStatusChanged(code, 'confirmed' | 'delivered' | 'cancelled' | 'returned', { finalTotal })`. Thiếu một chỗ là điểm / voucher / thưởng sai.

**Bước 6 – Chạy nền.** `loyal.runScheduled()` mỗi 30 phút, **một tiến trình**. Trang quản trị báo đỏ nếu quá 45 phút chưa chạy.

**Bước 7 – Giao diện.** Thay header / footer tạm của 4 trang khách bằng partial thật; thêm link 4 trang vào `/tai-khoan`; thêm mục "Điểm danh & giới thiệu" vào menu admin. Mở thử bằng trình duyệt ở 390px và 1440px (chưa ai mở), sửa chỗ vỡ.

**Bước 8 – Kiểm thử.** `node --test` trong thư mục gói phải đạt 44/44; test sẵn có của Polome không được hỏng. Thử tay trên máy local với dữ liệu giả: đăng nhập → điểm danh → tua đồng hồ (hoặc sửa dữ liệu thử) tới ngày đôi / chuỗi 10 → đặt đơn dùng voucher + điểm → huỷ (voucher, điểm quay lại); khách mới nhập mã giới thiệu → giao → người giới thiệu có điểm → hoàn hàng → bị thu hồi.

## 4. Lưu ý khi đẩy lên web thật

- **Không deploy, không push, không chạy migration trên máy chủ thật khi chủ shop chưa đồng ý rõ ràng.** Trước khi làm, nói rõ sẽ đổi gì.
- **Sao lưu CSDL** trước khi chạy `schema.sql`. Gói chỉ thêm bảng `loyal_*`, không sửa bảng của Polome.
- **Tên miền + HTTPS trước khi phát link giới thiệu**: link tạo theo `POLOME_LOYAL_SITE_URL`; phát link `http://160.250.4.124/?ref=…` rồi đổi tên miền thì link cũ hỏng.
- Đẩy lên với cả hai chương trình **tắt** (`bat: false` ở tab cấu hình) cho tới khi chủ shop chốt con số (mục 6) – chi phí điểm / voucher là tiền thật.
- **Cách tắt nhanh:** tab cấu hình → bỏ "Bật chương trình" (điểm danh và giới thiệu riêng). Gỡ hẳn: bỏ dòng gắn router + các lời gọi hook; dữ liệu `loyal_*` vẫn còn để bật lại. Các hook `orderCreated` / `orderStatusChanged` / `afterLogin` không bao giờ ném lỗi; `reserve` lỗi nội bộ trả `{ok:false, code:'ERROR'}` – khi đó Polome nên đặt đơn **không ưu đãi** (báo khách) thay vì chặn đơn.
- **Rollback dữ liệu:** sổ điểm chỉ thêm, không xoá. Sai thì cộng / trừ bù bằng "Cộng / trừ điểm tay" có lý do, không sửa thẳng CSDL.
- Sau nginx: nếu muốn giới hạn theo IP thì đọc đúng `X-Forwarded-For`. Bộ đếm giới hạn hiện ở bộ nhớ 1 tiến trình.
- Đổi JS/CSS của gói thì tăng `?v=` trong HTML.
- Kiểm tra sau khi lên: `GET /diem-danh` 200; `GET /api/tich-diem/diem-danh/cau-hinh` trả JSON; chưa đăng nhập gọi `POST /api/tich-diem/diem-danh` trả 401; `/admin/tich-diem` chỉ vào được khi đăng nhập admin; đặt 1 đơn thử dùng điểm rồi huỷ, sổ điểm có SPEND rồi REFUND.

## 5. Thông tin bí mật cần chủ shop cung cấp

Gói **không có mật khẩu, khoá hay token nào**. Email và tin báo shop đi qua hook của Polome (gói OTP / thông báo giữ SMTP, Zalo). Chỉ có vài giá trị riêng của shop, đều **không bí mật**:

| Biến môi trường | Dùng để làm gì | Lấy ở đâu | Bắt buộc? | Để trống thì sao |
|---|---|---|---|---|
| `POLOME_LOYAL_SITE_URL` (không bí mật) | Gốc web để tạo link giới thiệu `…/?ref=SĐT` | Là địa chỉ web shop, vd `https://polome.vn`. Chủ shop mua tên miền (mục 6), gắn HTTPS, rồi báo địa chỉ cho người làm web. | Bắt buộc khi mở chương trình giới thiệu | Link giới thiệu thiếu phần đầu (chỉ còn `/?ref=…`), khách chép gửi đi sẽ không mở được |
| `POLOME_LOYAL_SHOP_NAME` (không bí mật) | Tên shop trong lời mời chia sẻ và email báo điểm | Tên muốn hiện cho khách, vd "Polome" | Tuỳ chọn | Dùng "Polome" |
| `POLOME_LOYAL_REF_LANDING` (không bí mật) | Trang khách mở khi bấm link giới thiệu | Đường dẫn trên web, vd `/` hoặc `/dang-ky` | Tuỳ chọn | Mở trang chủ `/` |
| `POLOME_LOYAL_DEMO_PORT` (không bí mật) | Cổng bản chạy thử trên máy | Không cần chủ shop cung cấp | Tuỳ chọn, chỉ cho bản thử | Dùng 5204 |

Mọi con số chương trình (điểm, voucher, %) **không** nằm trong biến môi trường: chủ shop sửa ở trang quản trị.

## 6. Chủ shop chưa quyết (đừng tự đoán, hỏi khi cần)

1. **Giữ con số như shop cũ không?** 1.000 điểm/ngày (= 1.000đ), ngày đôi 30.000đ, mốc 10/20/30k, voucher đơn từ 200.000đ hạn 30 ngày; giới thiệu giảm 5% / thưởng 5%; 1 điểm = 1đ, dùng tối đa 10%/đơn. Chi phí tối đa cho 1 khách điểm danh đủ cả tháng: khoảng 30.000đ điểm + 60.000đ voucher mốc (10k + 20k + 30k) + 30.000đ voucher ngày đôi = khoảng 120.000đ/tháng, nếu khách dùng hết voucher (mỗi voucher cần đơn từ 200.000đ).
2. **Mã giới thiệu = số điện thoại** (như shop cũ): người nhận mã thấy SĐT người giới thiệu. Theo Luật Bảo vệ dữ liệu cá nhân, nên báo rõ cho khách (trang đã ghi) hoặc đổi sang mã riêng. Không phải tư vấn luật – nên hỏi luật sư.
3. Tự điểm danh khi đăng nhập (shop cũ: bật) hay bắt khách bấm nút?
4. Bắt người mới đăng nhập mới được giảm giới thiệu (shop cũ: không bắt)?
5. **Hàng không được khuyến mại:** Polome bán sữa và hàng mẹ bé. Quy định về sản phẩm dinh dưỡng cho trẻ nhỏ (Nghị định 100/2014/NĐ-CP) hạn chế khuyến mại với một số sản phẩm cho trẻ dưới 24 tháng. Shop cũ **không** xử lý việc này. Gói có sẵn cờ `noPromo` cho từng dòng hàng (không giảm, không dùng điểm, không tính thưởng) – cần chủ shop / luật sư xác nhận danh sách sản phẩm. Đây chỉ là nêu rủi ro, không phải tư vấn luật.
6. Điểm có hết hạn không? Shop cũ: không hết hạn.
7. Một đơn vừa có đối tác affiliate vừa dùng mã giới thiệu: cho cả hai (như shop cũ) hay chỉ một?
8. Chuyển điểm / voucher / quan hệ giới thiệu từ shop cũ sang không? Gói không nhập dữ liệu shop cũ.
9. Ngày lễ có điểm danh đặc biệt không (shop cũ: 20/10 = 50.000 điểm)? Nhập ở "Ngày đặc biệt" trong cấu hình.
10. Ai được cộng / trừ điểm tay, ai được thu hồi voucher (quyền `points.adjust`, `loyalty.update`).
11. Tên miền + HTTPS (dùng chung với các gói khác).

## 7. Phụ thuộc gói khác

- **Gói đăng nhập / OTP / tài khoản**: cung cấp `getCurrentUser`, chỗ gọi `afterLogin`, `afterSignup`, ô mã giới thiệu ở `/dang-ky`, link 4 trang trong `/tai-khoan`, và `sendEmail` (SMTP của gói OTP). Chưa có email thì gói vẫn chạy, chỉ không gửi mail báo điểm.
- **Gói 01 – đối tác affiliate**: không dùng chung dữ liệu. Cả hai gắn vào `POST /api/orders` và chỗ đổi trạng thái đơn; gọi gói này (`reserve`) **trước** khi lưu đơn, gọi gói 01 **sau** khi lưu đơn với tiền hàng đã trừ ưu đãi của gói này.
- **Gói chat với khách**: tách riêng; trang quản trị của gói này không có chat.
- **Gói trang sự kiện**: quà điểm ngày lễ khi đăng nhập và email chúc mừng ngày lễ của shop cũ (`thuongLe_`, `guiMailLe_`) **chưa làm** ở đây; gói sự kiện có thể cộng điểm qua quyền "Cộng / trừ điểm" hoặc gọi `service.ctx.addPoints` trong `withLock`.
- **Gói sao lưu tự động**: nên thêm các bảng `loyal_*` vào bản sao lưu.
- **Gói sửa lỗi trước khi lên web (03)**: HTTPS và header bảo mật.

## 8. Báo lại cho chủ shop khi xong

Gồm 4 ý:
- đã gắn gì, ở file nào của Polome;
- kết quả `node --test` và kết quả thử tay (luồng điểm danh, voucher, giới thiệu, huỷ / hoàn);
- những gì còn chờ chủ shop quyết (mục 6);
- đã đẩy lên web chưa, đang **bật hay tắt** chương trình, và cách tắt nhanh (tab cấu hình bỏ "Bật chương trình").
