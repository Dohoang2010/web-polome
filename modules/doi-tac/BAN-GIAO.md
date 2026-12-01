# Bàn giao: gói "Đối tác affiliate" cho Polome

File này viết cho Claude (hoặc dev) sẽ gắn gói này vào code thật của Polome. Đọc hết file này, rồi đọc `README.md` (chi tiết API, bảng dữ liệu, cấu hình). Trả lời chủ shop bằng tiếng Việt, ngắn gọn, không dùng thuật ngữ khó: chủ shop không rành kỹ thuật.

## 1. Bối cảnh

- **Polome** là shop online bán đặc sản, thực phẩm và hàng mẹ bé. Web hiện chạy ở `http://160.250.4.124` (Node sau nginx trên Ubuntu, HTML render phía máy chủ). **Chưa có tên miền, chưa có HTTPS.**
- Gói này chuyển tính năng affiliate từ shop cũ **Hương Chất Kids** (huongchatkids.vn, cùng chủ, cùng nguồn hàng), bản code 20/10/2026. Luật hoa hồng giữ như shop cũ, chỉ thêm % theo nhóm hàng.
- Gói được viết khi **chưa có code Polome**: mọi chỗ nối với Polome đều qua hook. Những gì biết về Polome chỉ là quan sát từ ngoài (mục 3). Việc đầu tiên của bạn là đối chiếu với code thật.
- Trạng thái: 37/37 bài `node --test` đạt (01/12/2026, Node 24), bản thử chạy được. **Chưa kiểm:** `server/express-router.js` chưa chạy với Express thật (máy làm gói không cài Express). Bản thử dùng cùng bảng route qua `node:http`.

## 2. Gói làm gì (tóm tắt)

- Trang `/doi-tac`: giới thiệu, đăng ký đối tác (khách đăng nhập tài khoản Polome rồi điền form), bảng điều khiển của đối tác (link riêng, lượt bấm, đơn, hoa hồng, kỳ trả).
- Ghi nhận đơn: link `?aff=MÃ` hoặc `/r/MÃ/<slug>`. Đơn đặt trong 7 ngày kể từ lần bấm gần nhất được tính cho đối tác (người bấm sau cùng thắng), kể cả khi khách đặt ở máy khác nhưng đã gõ SĐT trên máy bấm link. Tự mua thì 0đ.
- Admin `/admin/doi-tac`, 6 tab: duyệt đối tác, đơn theo nguồn, % sản phẩm và nhóm hàng, chiến dịch riêng, hoa hồng & thuế theo tháng, cấu hình.
- Tự chốt kỳ ngày 10 hằng tháng: lấy đơn đã giao quá 7 ngày, trừ hoàn hàng, khấu trừ thuế TNCN 10% khi một lần trả từ 2.000.000đ.

## 3. Điều đã biết về Polome (quan sát từ ngoài, ngày 01/12/2026, cần kiểm lại trong code)

- Route: `/`, `/san-pham`, `/san-pham/<slug>`, `/danh-muc/<slug>`, `/gio-hang`, `/thanh-toan`, `/dang-nhap`, `/dang-ky`, `/tai-khoan` (cần đăng nhập, chuyển về `/dang-nhap?back=/tai-khoan`), `/tra-cuu-don`, `/trang/<slug>`, `/admin` (→ `/admin/login`).
- Khách đăng nhập bằng SĐT + mật khẩu.
- `/js/app.js` giữ giỏ ở localStorage (`cart`, `coupon`, `ship`), gọi `POST /api/orders`, `/api/quote`, `GET /api/search?q=`.
- Thanh toán chỉ có COD. Màu chính `--primary:#E8552B`, phông Be Vietnam Pro + Lora.
- Trang đăng nhập dùng tham số `back=`, không phải `next=`. Gói đang trỏ `/dang-nhap?next=/doi-tac` → sửa `data-login` / `data-signup` ở cuối `public/doi-tac.html` thành `?back=`.

## 4. Việc cần làm, theo thứ tự

**Bước 0 – Khảo sát code Polome, chưa sửa gì.** Tìm và ghi lại:
- framework: Express hay khác; nếu không phải Express thì viết adapter từ `server/routes.js`, theo mẫu `express-router.js`;
- loại CSDL và cách kết nối;
- dạng session của khách và của admin;
- chỗ lưu đơn trong `POST /api/orders`, và **mọi** chỗ đổi trạng thái đơn;
- layout chung (header/footer), menu admin, có gửi email được chưa.

Báo chủ shop kết quả trong 5–7 dòng trước khi sửa.

**Bước 1 – Kho dữ liệu thật.** Chạy `server/schema.sql`: PostgreSQL; nếu là MySQL, xem ghi chú trong file. Viết `store-postgres.js` (hoặc `store-mysql.js`) có **đúng các hàm** của `server/store-json.js`: cùng tên, async, cùng kiểu trả về. `withLock(fn)` phải là một transaction có khoá. **Không** dùng `store-json.js` trên web thật: nó chỉ chạy được một tiến trình.

**Bước 2 – Khởi tạo và gắn router.** Làm theo README mục "Gắn vào Polome", bước 2–3. Hook bắt buộc:
- `getCurrentUser(req)` → `{id, phone, name, email}` hoặc `null`;
- `isAdmin(req)`;
- `listProducts()` → `{id, name, slug, price, category, image, hidden}`.

Hook tuỳ chọn: `can(req, perm)`, `sendEmail`, `notifyShop`. Gắn router **trước** route 404.

**Bước 3 – Script bắt link.** Thêm `<script src="/doi-tac/assets/ref-capture.js?v=1" defer></script>` vào layout chung, trước `</body>`. Không cần sửa `/js/app.js`: cookie `pl_aff` tự đi theo `fetch` cùng tên miền.

**Bước 4 – Hai hook đơn hàng (quan trọng nhất).**
- Hook 1: sau khi lưu đơn thành công, gọi `aff.orderCreated(req, {...})`. `goodsTotal` = tiền hàng **sau giảm giá, không gồm ship**.
- Hook 2: ở **mọi** chỗ đổi trạng thái đơn, gọi `aff.orderStatusChanged(code, 'delivered' | 'cancelled' | 'returned')`.

Thiếu một chỗ đổi trạng thái là hoa hồng tính sai.

**Bước 5 – Chạy nền.** Gọi `aff.runScheduled()` mỗi 30 phút, **chỉ ở một tiến trình**. Nếu chạy pm2 cluster thì dùng cron riêng.

**Bước 6 – Menu admin, header/footer, `back=`.** Xem README bước 8–9 và mục 3 ở trên.

**Bước 7 – Kiểm thử.** Chạy `node --test` trong thư mục gói, phải đạt 37/37. Chạy test sẵn có của Polome, không được hỏng gì. Thử tay cả luồng trên máy local với dữ liệu giả: bấm link → đặt đơn → giao → tua ngày chốt → trả tiền; thử thêm tự mua, huỷ, hoàn hàng.

## 5. Lưu ý khi đẩy lên web thật

- **Không deploy, không push, không chạy migration trên máy chủ thật khi chủ shop chưa đồng ý rõ ràng.** Trước khi làm, nói rõ sẽ đổi gì.
- **Tên miền và HTTPS trước khi phát link đối tác.** Link tạo theo `siteUrl`: phát link `http://160.250.4.124/...` rồi đổi tên miền thì link cũ hỏng. Form đăng ký gửi CCCD và số tài khoản: không cho chạy trên HTTP.
- Đẩy lên với `enabled: false` (tab Cấu hình) cho tới khi chủ shop xác nhận % hoa hồng và kế toán xác nhận thuế.
- **Sao lưu CSDL** trước khi chạy `schema.sql`. Gói chỉ thêm bảng `aff_*`, không sửa bảng đơn hàng của Polome. Muốn gỡ thì xoá các bảng `aff_*` và bỏ router.
- **Bí mật** (mật khẩu CSDL, SMTP) để trong biến môi trường, không ghi vào code hay repo.
- Sau nginx: kiểm tra IP khách đọc đúng (X-Forwarded-For / X-Real-IP) để giới hạn lượt bấm theo máy hoạt động.
- Đổi JS/CSS của gói thì tăng `?v=` để trình duyệt tải bản mới.
- Kiểm tra sau khi lên:
  - `GET /doi-tac` trả 200;
  - `GET /api/doi-tac/public` trả JSON;
  - mở `/?aff=MÃ_THỬ` thì có cookie `pl_aff`;
  - `/admin/doi-tac` chỉ vào được khi đã đăng nhập admin;
  - đặt một đơn thử rồi huỷ, nhật ký `aff_log` có dòng tương ứng.

## 6. Pháp lý (nêu rủi ro, không phải tư vấn luật)

- Thuế TNCN theo Thông tư 111/2013/TT-BTC, Điều 25 (như shop cũ). **Kế toán phải xác nhận** tỉ lệ, ngưỡng và mẫu biểu hiện hành trước kỳ trả đầu. Tỉ lệ và ngưỡng sửa ở tab Cấu hình.
- CCCD và số tài khoản là dữ liệu cá nhân: chỉ người có quyền `affiliate.pay` xem được đủ, mỗi lần xem có ghi nhật ký. Chính sách bảo mật của Polome cần thêm đoạn về dữ liệu đối tác.

## 7. Chủ shop chưa quyết (đừng tự đoán, hỏi khi cần)

1. Tên miền và HTTPS.
2. Sản phẩm hoặc nhóm hàng nào tham gia, % bao nhiêu. Mặc định: chưa thêm thì 0%.
3. Giữ 7 ngày ghi nhận / 7 ngày đổi trả / chốt ngày 10 không.
4. Đối tác shop cũ có chuyển sang không. Gói không nhập dữ liệu shop cũ.
5. Đối tác dùng chung tài khoản khách Polome, không có mật khẩu riêng: chủ shop có đồng ý không.
6. Kế toán xác nhận thuế.
7. Ai có quyền xem CCCD và bấm "Đã trả".
8. Polome đã gửi email được chưa.
9. Đối tác bị từ chối có được tự đăng ký lại không.

## 8. Báo lại cho chủ shop khi xong

Gồm 4 ý:
- đã gắn gì, và ở file nào của Polome;
- kết quả `node --test` và kết quả thử tay;
- những gì còn chờ chủ shop quyết (mục 7);
- đã đẩy lên web chưa, và cách tắt nhanh: đặt `enabled: false`, hoặc bỏ dòng gắn router.
