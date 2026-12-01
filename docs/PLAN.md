# Kế hoạch dự án Polome

## 1. Mục tiêu
Website bán hàng cá nhân hoàn chỉnh, giao diện mới theo bố cục demo (huongchatkids.vn), có trang quản trị dễ dùng.
Chủ shop tự quản lý sản phẩm, đơn hàng, khách hàng, nội dung qua Admin – không cần sửa code.

- Tên web: **Polome** (phong cách riêng sẽ chỉnh sau – logo, màu, tên đổi được trong Admin › Cài đặt).
- **Ưu tiên nhóm Food**: danh mục đồ ăn đứng đầu menu; **Miến gà sấy thăng hoa** là sản phẩm chủ lực
  (banner chính đầu tiên, khối "Món ngon nổi bật" trên trang chủ, độ ưu tiên = 100).

## 2. Nguồn tham khảo
| | |
|---|---|
| Repo nguồn (chỉ đọc, không sửa) | github.com/Dohoang2010/huongchatkids |
| Repo đích | github.com/Dohoang2010/web-ttt |
| Demo giao diện | huongchatkids.vn |
| Máy chủ | VPS Ubuntu 24.04 – 160.250.4.124 |

## 3. Phân tích repo nguồn & cách tái sử dụng
Repo nguồn là **web tĩnh** (HTML/JS thuần, dữ liệu nằm trong `js/data.js`), máy chủ là Google Apps Script chạy giả lập trên VPS
riêng của Hương Chất Kids, trang quản trị ghi đè thẳng vào file JS rồi commit lên GitHub. Kiến trúc này gắn chặt với hạ tầng cũ
nên **không bê nguyên** được. Quyết định:

| Phần của repo nguồn | Cách dùng trong Polome |
|---|---|
| Dữ liệu sản phẩm (`js/data.js`) + ảnh `img/` | Lấy 20 sản phẩm làm **dữ liệu mẫu** (`src/sample-products.json`, `public/img/sample/`) |
| Danh sách 34 tỉnh/thành sau sáp nhập (`js/diachi.js`) | `src/provinces.json` cho form giao hàng |
| Logic giỏ hàng: giá theo phân loại, mã giảm giá %/tiền/freeship, ngưỡng freeship | Viết lại gọn trong `src/shop.js`, **tính giá ở máy chủ** (an toàn hơn bản cũ tính ở trình duyệt) |
| Luồng mua ít bước: Mua ngay → thanh toán 1 trang, không bắt đăng ký, nhớ thông tin giao hàng | Giữ nguyên trải nghiệm (`public/js/app.js`) |
| Nội dung chính sách (`js/policies.js`) | Rút gọn thành 7 trang nội dung, sửa được trong Admin |
| Bố cục demo: topbar, header tìm kiếm, menu danh mục, slider + banner phụ, flash sale đếm ngược, lưới sản phẩm, thanh mua dính mobile, bottom nav, nút Zalo nổi | Dựng lại với giao diện mới (màu cam đất, font Lora + Be Vietnam Pro) |
| Apps Script / Google Sheets / PostgreSQL / đồng bộ GitHub | **Thay** bằng Express + SQLite – đơn giản, 1 tiến trình, dễ sao lưu (1 file `.db`) |

## 4. Phạm vi đã làm (phiên bản 1.0 – 01/12/2026)
### Cửa hàng
- [x] Trang chủ: slider banner, 2 banner phụ, dải danh mục, sản phẩm chủ lực (miến), món ngon, giá sốc + đếm ngược, khối theo danh mục, bán chạy
- [x] Danh sách: tìm kiếm **không dấu**, gợi ý khi gõ, lọc danh mục / khoảng giá / hàng giảm giá, 6 kiểu sắp xếp, phân trang
- [x] Chi tiết: gallery ảnh, phân loại có giá riêng, số lượng, tồn kho, mô tả, cách dùng, sản phẩm cùng loại, thanh mua dính mobile
- [x] Giỏ hàng (lưu trên máy khách) – mã giảm giá – gợi ý "mua thêm X để freeship"
- [x] Thanh toán COD 1 trang, kiểm tra dữ liệu, trừ tồn kho, trang đặt hàng thành công
- [x] Tài khoản khách: đăng ký / đăng nhập bằng SĐT, lưu địa chỉ, lịch sử đơn (đăng ký bằng SĐT đã từng mua → thấy lại đơn cũ)
- [x] Tra cứu đơn bằng mã + SĐT, dòng thời gian trạng thái
- [x] Trang giới thiệu, liên hệ (form gửi tin), 5 trang chính sách
- [x] SEO: render máy chủ, title/description/canonical/Open Graph từng trang, JSON-LD Product & Store, sitemap.xml, robots.txt, URL tiếng Việt không dấu
- [x] Tốc độ: nén gzip, cache tĩnh 7 ngày, ảnh lazy-load, JS/CSS thuần (~30KB)
- [x] Mobile: menu trượt, bottom nav, thanh mua dính, lưới 2 cột

### Quản trị (`/admin`)
- [x] Dashboard: doanh thu hôm nay / tháng / tổng, đơn theo trạng thái, biểu đồ 30 ngày, top bán chạy, sắp hết hàng, đơn mới
- [x] Sản phẩm: thêm / sửa / xoá, nhiều ảnh (kéo thả sắp xếp), phân loại, giá gốc – giá KM, tồn kho, độ ưu tiên, nổi bật, ẩn/hiện, SEO; sửa nhanh giá & kho trên bảng
- [x] Danh mục, Banner, Trang nội dung (trình soạn thảo có định dạng), Mã giảm giá (%, tiền, freeship, hạn dùng, giới hạn lượt)
- [x] Đơn hàng: lọc trạng thái / ngày / tìm kiếm, xử lý từng bước, ghi chú, sửa địa chỉ, in hoá đơn, huỷ đơn tự hoàn kho
- [x] Khách hàng: danh sách theo tổng chi tiêu, hồ sơ + lịch sử mua
- [x] Thư viện ảnh: tải lên nhiều ảnh, kéo thả, copy link, chọn ảnh khi sửa sản phẩm / banner
- [x] Cài đặt: tên, logo, favicon, màu chủ đạo, hotline, email, địa chỉ, mạng xã hội, phí ship, ngưỡng freeship, SEO trang chủ
- [x] Tài khoản & phân quyền: Quản trị viên / Nhân viên; đổi mật khẩu; chống dò mật khẩu

### Kiểm thử
- [x] `npm test` – 11 bài: trang cửa hàng, thứ tự food/miến, tìm không dấu, tính giá + mã + freeship, đặt hàng + trừ kho,
  quyền xem đơn, đăng ký nhận đơn cũ, đăng nhập admin, xử lý/huỷ đơn hoàn kho, CRUD sản phẩm có upload, CRUD danh mục/banner/trang/mã/cài đặt, phân quyền nhân viên, chặn CSRF.
- [x] Kiểm tra tay trên trình duyệt: luồng Mua ngay → thanh toán → áp mã → đặt hàng; dashboard; giao diện mobile.

### Dữ liệu (01/12/2026)
- [x] 20 sản phẩm mẫu tạo lúc cài đặt (ảnh trong `public/img/sample/`). Đã bỏ giá gạch tự đặt (+25%), "Đã bán" chỉ đếm đơn thật, bỏ số sao (chưa có đánh giá) – bản lưu trước khi xoá: `/var/backups/polome/shop-truoc-xoa-gia-gach.db`.
- [x] Nhập thêm 49 sản phẩm còn lại từ Hương Chất Kids (trừ đồ lưu niệm) bằng `tools/import-products.js`, giữ nguyên giá gốc của shop cũ;
  thêm 3 danh mục *Dành cho mẹ*, *Thời trang*, *Chăm sóc bé* (đứng sau nhóm Food). Ảnh nằm trong `public/uploads/` trên VPS (không có trong git, đã được sao lưu hằng ngày).
  Bản DB trước khi nhập: `/var/backups/polome/shop-truoc-nhap-kids.db`. Tổng: 69 sản phẩm, 10 danh mục.
- [x] Ảnh còn logo Hương Chất Kids: đã thay 106 file (36 trong `public/img/sample/`, 70 trong `uploads/` trên VPS, bản cũ ở `/var/backups/polome/anh-truoc-sua-logo.tgz`) theo gói sửa lỗi 01/12/2026.
- [ ] 17 ảnh phụ cần xem tay (gói sửa lỗi, `danh-sach-anh.csv`); huy hiệu "Giao hàng hoả tốc" vẫn còn trên ảnh; lâu dài làm bộ ảnh Polome riêng.
- [x] Đồng hồ "Giá sốc" chỉ chạy khi Admin › Cài đặt có "Giá sốc kết thúc lúc".
- [x] 9 trang chính sách theo Luật TMĐT 2025, Luật BVQLNTD 2023, Luật BVDLCN 2025 (`src/policies.js`, cập nhật DB bằng `tools/update-pages.js`); thông tin pháp lý người bán ở Admin › Cài đặt + chân trang.
- [x] Bảng "Thông tin sản phẩm" + giấy tờ: 69 sản phẩm có đơn vị chịu trách nhiệm, thương hiệu, độ tuổi, nhu cầu; 61 sản phẩm có giấy tờ công bố / kiểm nghiệm (123 file, `public/uploads/giay-to/` trên VPS) – nhập bằng `tools/import-info.js` từ bộ giấy tờ Hương Chất Kids 01/12/2026.
- [ ] Giấy tờ đứng tên nhà sản xuất / nhập khẩu: chỉ đúng khi Polome lấy hàng từ đúng đơn vị đó, đúng lô; phiếu kiểm nghiệm cần cập nhật theo lô mới.
- [ ] Chủ shop nhập tên DN / MST / ngày cấp / người đại diện; thông báo website với Bộ Công Thương (online.gov.vn) rồi dán link vào Cài đặt; luật sư xem lại nội dung chính sách.
- [x] **Đối tác (affiliate)** – gói `modules/doi-tac` (chuyển từ Hương Chất Kids): trang `/doi-tac`, link `?aff=MÃ` / `/r/MÃ/<slug>`, ghi nhận đơn 7 ngày, hoa hồng theo sản phẩm / nhóm hàng / chiến dịch, chốt kỳ ngày 10, thuế TNCN, Admin › Đối tác. **Đang TẮT** (bật ở tab Cấu hình).
- [ ] Đối tác: chốt % hoa hồng, kế toán xác nhận thuế TNCN, có tên miền + HTTPS **trước khi** bật và phát link (form gửi CCCD + số tài khoản); thêm đoạn dữ liệu đối tác vào Chính sách bảo mật; chưa gửi email được (duyệt / đã trả phải báo tay).
- [x] **Đo chỉ số cho bé** (chuẩn WHO 0–19 tuổi) – gói `modules/do-chi-so`: trang `/do-chi-so`, menu, khối trên trang chủ, gợi ý sản phẩm. Số đo chỉ lưu trên máy khách. Form "Nhờ tư vấn" đang tắt.
- [ ] Đo chỉ số: chủ shop xác nhận tuổi / nhu cầu của 3 sản phẩm chỉ Polome có và việc ưu tiên Váng sữa Calciumore (`modules/do-chi-so/public/do-chi-so/cau-hinh.js`).
- [x] Đợt 1 bộ gói 04–16: 14 Mua kèm + tương tự, 04 Lọc tuổi + phường/xã + phí ship, 08 Đánh giá + Gọi lại, 09 Khuyến mãi (01/12/2026).
- [x] Admin kiểu mới (theo admin cũ HCK, màu Polome) + gói 10 (Thống kê, Thành viên), 12 (Cẩm nang, Menu, SEO, Ảnh bìa – AI tắt), 13 (Giao diện, Ngày lễ, Phiên bản – phần sao lưu chưa dùng) – 01/12/2026.
- [x] Gói 11 (vai trò, nhật ký, đăng nhập 2 lớp TOTP), 16 (hạng khách – giảm theo hạng TẮT), 07 (điểm danh / giới thiệu – TẮT), 15 (báo đơn – chờ mã bot), 05 (mua nhanh, mua lại, VietQR – chờ số tài khoản) – 01/12/2026.
- [ ] Chưa gắn: gói 06 (OTP, quên mật khẩu – cần dịch vụ email/SMS + HTTPS), chat của gói 08 (cần HTTPS), sao lưu ngoài máy chủ của gói 13, lịch đăng Facebook (không có gói).
- [ ] Đợt 2 (cần thông tin chủ shop): 15 báo đơn mới, 07 điểm danh/giới thiệu, 16 hạng khách, 11 phân quyền + đăng nhập 2 lớp, 13 sao lưu ngoài máy chủ + giao diện ngày lễ, 10 thống kê.
- [ ] Đợt 3 (cần tên miền + HTTPS): 06 OTP, 05 VietQR + mua nhanh, bật Đối tác, chat (gói 08), 12 cẩm nang/menu/ảnh bìa.
- [ ] Chủ shop xác nhận 16 nhãn sản phẩm "máy gợi ý" ở Admin › Phí ship & nhãn lọc; cân nặng thật nếu bật bảng giá theo vùng.

## 5. Việc tiếp theo (đề xuất)
1. **Thay dữ liệu thật**: sản phẩm, ảnh (ảnh mẫu hiện còn logo shop cũ), giá, mô tả, thông tin thương hiệu – làm trong Admin.
2. **Phong cách riêng Polome**: logo, màu, font, ảnh banner thiết kế riêng.
3. **Tên miền + HTTPS** (xem DEPLOY.md mục 5).
4. Thông báo đơn mới qua Zalo / Telegram / email cho chủ shop.
5. Thanh toán chuyển khoản VietQR (repo nguồn đã có sẵn thuật toán `vietqrPayload` để tái sử dụng).
6. Đánh giá sản phẩm của khách, bài viết / cẩm nang (blog) cho SEO.
7. Kết nối đơn vị vận chuyển (GHN / GHTK) để tạo vận đơn tự động.
