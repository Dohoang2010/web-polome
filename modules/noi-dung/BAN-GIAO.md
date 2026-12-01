# Bàn giao: gói "Nội dung & ảnh" (banner, thư viện ảnh, Cẩm nang, menu, SEO, ảnh bìa) cho Polome

File này viết cho Claude (hoặc dev) sẽ gắn gói này vào code thật của Polome. Đọc hết file này, rồi đọc `README.md` (file, hook, API, bảng dữ liệu, tách nền AI). Trả lời chủ shop bằng tiếng Việt, ngắn gọn, không dùng thuật ngữ khó: chủ shop không rành kỹ thuật.

## 1. Bối cảnh

- **Polome** là shop online bán đặc sản, thực phẩm và hàng mẹ bé. Web chạy ở `http://160.250.4.124` (Node sau nginx trên Ubuntu, HTML render phía máy chủ). Chưa có tên miền, chưa có HTTPS.
- Gói chuyển các mục "Website" của trang quản trị shop cũ **Hương Chất Kids** (HCK, cùng chủ, bản code 20/10/2026): banner (`js/admin/m-website.js`), bài Cẩm nang (`m-content.js`), menu (`m-menu.js`), SEO (`m-seo.js`, `js/seo.js`), ảnh WebP (`tools/may-chu-vps/src/anh-webp.js`), tự làm ảnh bìa + tách nền AI (`anh-bia.js`, `tach-nen.mjs`).
- **Polome đã có trang admin** (`/admin` → `/admin/login`). Người làm gói không xem được nó; CSS của Polome cho thấy đã có danh sách banner, lưới ảnh có ô kéo thả và khung soạn chữ. Vì vậy **Bước 0 là so sánh, rồi gộp**, không dựng song song.
- Quan sát từ ngoài (01/12/2026): trang chủ có slider `div.slider[data-slider] > a.slide[style=--bg] > .slide-txt(.eyebrow, h2, p, span.btn) + img`; menu `nav.nav > .wrap.nav-in > a` (mục "🔥 Giảm giá" có class `hot`); đã có `<link rel="canonical">`, thẻ `og:*`, JSON-LD `Store`, `/sitemap.xml`, `/robots.txt` (chặn /admin, /gio-hang, /thanh-toan, /tai-khoan); `/trang/<slug>` cho 9 trang chính sách; **chưa có** `/cam-nang`.
- Trạng thái: `node --test` đạt **49/49** (01/12/2026, Node 24). Bản thử chạy được, đã kiểm bằng `curl` (trang, API, quyền, tải ảnh, làm ảnh bìa, chặn đi ngược thư mục). **Chưa kiểm:** `server/express-router.js` chưa chạy với Express thật (máy làm gói không cài Express; đã thử bằng một "express giả" trong `test/express-router.test.mjs`); trang quản trị chưa mở bằng trình duyệt (máy làm gói thiếu RAM; đã chạy thử 7 tab và vài nút bằng DOM giả nối API thật của bản thử); adapter AI chỉ thử với tiến trình con giả (không cài @imgly ở đây); nhánh có `sharp` chỉ thử bằng sharp giả lập.

## 2. Gói làm gì (tóm tắt)

- Trang quản trị `/admin/noi-dung`, 7 tab: Banner, Thư viện ảnh, Cẩm nang & trang, Menu, SEO, Ảnh bìa, Nhật ký.
- **Banner**: banner chữ hoặc banner ảnh (ảnh máy tính + điện thoại), link, màu nền, thứ tự ↑ ↓, **hẹn giờ** hiện từ / đến, bật / tắt. In ra đúng markup slider của Polome (`nd.publicBanners().html`).
- **Thư viện ảnh**: tải nhiều ảnh, **mô tả ảnh bắt buộc**; nhận diện ảnh theo nội dung, không nhận SVG; tự làm bản WebP 400 / 800 / 1600px khi có `sharp`, không có thì thu nhỏ PNG bằng Node thuần, JPG giữ nguyên.
- **Cẩm nang & trang**: khung soạn có định dạng, ảnh từ thư viện, thẻ sản phẩm `[[sp:slug]]`, nháp / hẹn giờ / nổi bật, SEO riêng từng bài. HTML **được lọc bằng bộ lọc tự viết** (allow-list) trước khi lưu. Trang khách `/cam-nang`, `/cam-nang/<slug>` có canonical, Open Graph, JSON-LD BlogPosting + Breadcrumb, câu bắt buộc theo nhóm hàng (Sữa, Vitamin).
- **Menu**: menu chính + menu thả xuống, tên ngắn cho màn hẹp, mục nổi bật, ẩn tạm. Chưa lưu lần nào thì Polome giữ menu cũ.
- **SEO**: tiêu đề / mô tả / canonical / ảnh chia sẻ / noindex theo đường dẫn; sitemap chèn thêm bài Cẩm nang vào `/sitemap.xml` sẵn có.
- **Ảnh bìa**: ảnh sản phẩm ở giữa nền màu Polome + tên sản phẩm, không ghi giá. Tách nền AI là **adapter tuỳ chọn** (hàng đợi 1 việc, hạn giờ 120 giây, tiến trình con). Không có AI: "Xoá nền trắng" / "Giữ nguyên nền". Không gọi API trả phí.

## 3. Việc cần làm, theo thứ tự

**Bước 0 – Khảo sát code Polome và so với admin đang có. Chưa sửa gì.**
- Framework (Express hay khác; khác thì viết adapter từ `server/routes.js` theo mẫu `express-router.js`), loại CSDL, layout chung (header / footer), cách sinh `/sitemap.xml`, chỗ in thẻ `<title>` / `og:*` / canonical.
- Session admin và phân quyền. Nếu đã gắn gói 11 (`11-admin-san-pham-phan-quyen`): dùng `qt.isAdmin`, `qt.can`, `qt.adminName` của gói 11 làm hook.
- **Admin cũ đang làm được gì** với: banner trang chủ, ảnh (tải lên ở đâu, lưu thư mục nào / bảng nào, có tạo cỡ nhỏ / WebP không), soạn nội dung (trang `/trang/<slug>` lưu ở đâu, khung soạn có lọc HTML không), menu, SEO. Lập bảng 3 cột cho từng mục: *Polome đã có* · *gói có* · *đề xuất* (giữ cũ / dùng gói / gộp).
- Quy tắc gộp, **không làm trùng**:
  - Mục Polome đã có và chạy tốt: giữ của Polome, chỉ lấy phần gói có mà Polome thiếu (ví dụ: hẹn giờ banner, alt bắt buộc, bộ lọc HTML, các cỡ ảnh WebP). Có thể gọi thẳng các hàm thuần của gói (`sanitizeHtml`, `normalizeBanner`, `makeVariants`, `renderHeadTags`…) từ code admin cũ.
  - Polome đã có bảng ảnh / banner: viết `store` của gói đọc/ghi **bảng sẵn có** (cùng tên hàm như `store-json.js`) thay vì chạy `schema.sql` tạo bảng mới. Polome đã có thư mục ảnh: truyền `hooks.files` trỏ vào đó.
  - Một trang chủ chỉ có **một** nguồn banner, một nguồn menu, một chỗ in thẻ SEO. Không để slider cũ và slider gói cùng hiện.
  - Trang `/trang/<slug>` của Polome giữ nguyên (gói mặc định không phục vụ `/trang/*`, `POLOME_ND_SERVE_PAGES` để trống).
- Báo chủ shop kết quả trong 5–7 dòng (kèm bảng 3 cột ngắn) và **chờ chủ shop chọn** trước khi sửa.

**Bước 1 – Kho dữ liệu.** Sao lưu CSDL. Theo kết quả Bước 0: chạy `server/schema.sql` (PostgreSQL; MySQL xem ghi chú đầu file) hoặc nối bảng sẵn có. Viết `store-postgres.js` có **đúng các hàm** của `server/store-json.js` (cùng tên, async, cùng kiểu trả về, thời gian là số mili-giây). `withLock(fn)` là transaction. **Không** dùng `store-json.js` trên web thật.

**Bước 2 – Khởi tạo và gắn router.** Làm theo README "Gắn vào Polome" bước 3. Hook bắt buộc: `isAdmin(req)`. Nên có: `can(req, perm)`, `adminName`, `renderLayout` (bọc `/cam-nang` bằng header/footer Polome), `listProducts`. Gắn router **trước** route 404. `createNoiDungAnh` là hàm async (chờ nó trước khi `app.listen`).

**Bước 3 – Trang chủ, menu, SEO, sitemap** (chỉ phần chủ shop chọn ở Bước 0). README bước 4–7. Thêm "📖 Cẩm nang" vào menu nếu chủ shop đồng ý. Thêm link "Nội dung & ảnh" vào menu admin.

**Bước 4 – Ảnh.** Cấu hình nginx phục vụ `POLOME_ND_MEDIA_DIR` (README "Ảnh: các cỡ, WebP, nginx"). Thư mục ảnh phải nằm ngoài thư mục code (không bị xoá khi deploy) và có trong bản sao lưu. Nếu Polome đã có `sharp` thì gói tự dùng; chưa có thì hỏi chủ shop trước khi `npm i sharp`.

**Bước 5 – Tách nền AI (chỉ khi chủ shop đồng ý, VPS ≥ 2 GB RAM).** README "Tách nền AI". Cài `@imgly/background-removal-node@1.4.5`, đặt `POLOME_ND_BG_REMOVAL=imgly`. Thử 1 ảnh, xem RAM bằng `free -m` trong lúc chạy. Chạy pm2 cluster thì chỉ bật ở một tiến trình.

**Bước 6 – Kiểm thử.** `node --test` trong thư mục gói phải đạt 49/49. Chạy test sẵn có của Polome, không được hỏng gì. Mở `/admin/noi-dung` bằng trình duyệt (gói chưa được mở bằng trình duyệt lần nào): thử từng tab, thêm banner hẹn giờ, tải ảnh thiếu mô tả (phải bị chặn), dán bài có `<script>` (phải bị lọc), làm ảnh bìa, xem `/cam-nang` trên điện thoại.

## 4. Lưu ý khi đẩy lên web thật

- **Không deploy, không push, không chạy SQL trên máy chủ thật, không `npm i` trên VPS khi chủ shop chưa đồng ý rõ ràng.** Trước khi làm, nói rõ sẽ đổi gì.
- **Sao lưu** CSDL và thư mục ảnh trước khi chạy `schema.sql` hay đổi slider / menu. Gói chỉ thêm bảng `nd_*`, không sửa bảng của Polome.
- **Gỡ / quay lại nhanh:** bỏ dòng `app.use(nd.router(...))` và trả slider / menu / thẻ SEO về code cũ (nên đặt sau một cờ cấu hình). Xoá bảng `nd_*` chỉ khi chắc không cần dữ liệu. Tắt AI: bỏ `POLOME_ND_BG_REMOVAL` rồi khởi động lại.
- Thẻ SEO: kiểm tra mỗi trang chỉ có **một** `<title>`, một canonical, một bộ `og:*` (xem nguồn trang sau khi gắn).
- Đổi JS/CSS trong `public/` thì tăng `?v=` trong `admin-noi-dung.html`.
- Khi có tên miền: đổi `POLOME_ND_SITE_URL` rồi kiểm tra canonical và sitemap.
- Kiểm tra sau khi lên:
  - `GET /cam-nang` trả 200 (hoặc trang trống "Chưa có bài viết nào");
  - `GET /api/noi-dung/banners` trả JSON;
  - `/admin/noi-dung` chỉ vào được khi đã đăng nhập admin; API quản trị không đăng nhập trả 403;
  - `/sitemap.xml` vẫn có các link cũ của Polome;
  - một ảnh tải lên mở được ở `/media/nd/...` và có header `X-Content-Type-Options: nosniff`.

## 5. Thông tin bí mật cần chủ shop cung cấp

Gói **không có mật khẩu hay khoá bí mật nào**. Các giá trị dưới đây đều "không bí mật", để trong file môi trường của Polome (danh sách đủ ở `.env.example`).

| Biến môi trường | Dùng để làm gì | Lấy ở đâu | Bắt buộc hay tuỳ chọn | Để trống thì sao |
|---|---|---|---|---|
| `POLOME_ND_SITE_URL` (không bí mật) | Địa chỉ web dùng trong canonical, sitemap, ảnh chia sẻ | Khi mua tên miền xong, báo dev tên miền (ví dụ `https://polome.vn`) | Tuỳ chọn (nên điền khi có tên miền) | Dùng `http://160.250.4.124` |
| `POLOME_ND_SHOP_NAME` (không bí mật) | Tên in trên ảnh bìa và sau tiêu đề trang | Chủ shop chọn | Tuỳ chọn | "Polome" |
| `POLOME_ND_BRAND_COLOR` (không bí mật) | Màu nền ảnh bìa | Mã màu thương hiệu (dev biết, đang là #E8552B) | Tuỳ chọn | #E8552B |
| `POLOME_ND_MEDIA_DIR`, `POLOME_ND_MEDIA_URL` (không bí mật) | Thư mục lưu ảnh và đường dẫn công khai | Dev chọn trên VPS | Tuỳ chọn | `<app>/uploads/noi-dung`, `/media/nd` |
| `POLOME_ND_MAX_UPLOAD_MB` (không bí mật) | Dung lượng tối đa mỗi ảnh | Chủ shop chọn | Tuỳ chọn | 8 MB |
| `POLOME_ND_ARTICLE_PATH`, `POLOME_ND_ARTICLE_TITLE` (không bí mật) | Đường dẫn và tên mục bài viết | Chủ shop chọn | Tuỳ chọn | `/cam-nang`, "Cẩm nang" |
| `POLOME_ND_BG_REMOVAL` và các biến `POLOME_ND_BG_*` (không bí mật) | Bật tách nền AI, thư mục cài thư viện, mô hình, hạn giờ, RAM tối thiểu, số ảnh chờ | Chủ shop chỉ cần trả lời "có bật không"; dev điền phần còn lại sau khi cài thư viện trên VPS | Tuỳ chọn | Tắt AI; ảnh bìa dùng "Xoá nền trắng" / "Giữ nguyên nền" |

## 6. Chủ shop chưa quyết (đừng tự đoán, hỏi khi cần)

1. Với từng mục (banner, ảnh, soạn bài, menu, SEO): giữ admin cũ của Polome, dùng gói này, hay gộp? (Kết quả Bước 0.)
2. Mở mục bài viết "Cẩm nang" ở `/cam-nang` không, có thêm vào menu không.
3. Bật tách nền AI không (cần VPS ≥ 2 GB RAM, cài thêm khoảng 300–400 MB, giấy phép AGPL-3.0 – không phải tư vấn pháp lý, nên hỏi luật sư nếu lo).
4. Cài `sharp` trên VPS không (để có ảnh WebP và ảnh bìa JPG chia sẻ được lên Facebook / Zalo).
5. Có chép bài viết cũ của HCK không. Gói không tự chép; bài HCK có tên / hotline / địa chỉ HCK phải sửa trước (có hàm `linesToHtml` để chuyển định dạng).
6. Ai được sửa banner, bài viết, menu, SEO, làm ảnh bìa (quyền ở gói 11).
7. Câu bắt buộc: đang in theo nhóm hàng `sua` và `vitamin`. Nhóm khác (ví dụ `cho-me`) có cần câu nào không? Nên hỏi luật sư: HCK in hai câu này ở chân trang, quy định liên quan thường được nhắc là Nghị định 15/2018/NĐ-CP (thực phẩm bảo vệ sức khoẻ) và Nghị định 100/2014/NĐ-CP (sữa cho trẻ nhỏ). Đây không phải tư vấn pháp lý.

**Chưa làm (có thể làm sau):** kéo thả để đổi thứ tự (đang dùng ↑ ↓); cắt / xoay ảnh trong trình duyệt; giải mã JPG khi không có sharp (JPG giữ nguyên, không có cỡ nhỏ); xem trước banner trên điện thoại trong admin; chuyển hướng 301 tự động khi đổi slug (gói chỉ cảnh báo); khôi phục bài đã xoá; ảnh bìa có khung / logo riêng của Polome (đang là nền màu + tên).

## 7. Phụ thuộc gói khác

- **Gói 11 (`11-admin-san-pham-phan-quyen`)**: nên dùng `qt.isAdmin`, `qt.can`, `qt.adminName` làm hook. Tên quyền của gói này theo đúng HCK / gói 11: `content.view`, `content.update`, `banner.update`, `seo.update`, `product.update`. Danh mục quyền của gói 11 hiện chỉ liệt kê `banner.view`, `content.view`, `seo.view` (vai trò dùng `banner.*`, `content.*`, `seo.*` nên vẫn khớp); nếu chủ shop muốn tích quyền từng người, thêm `banner.update`, `content.update`, `seo.update` vào danh mục quyền của gói 11. Nhật ký: có thể gọi thêm `qt.ghiNhatKy` trong hook `onContentChanged`.
- **Gói 13 (`13-giao-dien-phien-ban-sao-luu`)**: gói 13 ghi rằng nội dung menu nên thuộc gói nội dung / menu, tức gói này. Màu, phông, bố cục thuộc gói 13. Nếu gói 13 có phiên bản / xuất bản giao diện, thống nhất ai giữ menu để không sửa hai nơi.
- **Gói 09 (`09-khuyen-mai-su-kien`)**: trang sự kiện có banner riêng ở `/su-kien/<slug>` và tự thêm vào sitemap. Banner sự kiện trên **trang chủ** nên tạo ở đây (banner hẹn giờ) hoặc ở gói 09, chọn một. Sitemap: gọi cả `km.sitemap()` và `nd.sitemap()`.
- **Gói 03 (`03-sua-loi-truoc-khi-len-web`, nginx)**: `client_max_body_size 20m` trong cấu hình nginx của gói 03 đủ cho ảnh 8 MB. Khối `location /media/nd/` của gói này có `add_header` riêng nên phải tự thêm `nosniff` (đã có trong mẫu README), vì nginx không kế thừa `add_header` của khối cha.
- Không phụ thuộc bắt buộc gói nào: thiếu gói 11 thì dùng `isAdmin` của Polome.

## 8. Báo lại cho chủ shop khi xong

Gồm 4 ý:
- đã gắn gì, ở file nào của Polome, và mục nào giữ admin cũ (theo bảng Bước 0);
- kết quả `node --test` và kết quả thử tay (banner hẹn giờ, tải ảnh, lọc bài, ảnh bìa);
- những gì còn chờ chủ shop quyết (mục 6);
- đã đẩy lên web chưa, và cách tắt nhanh: bỏ dòng gắn router và trả slider / menu / thẻ SEO về code cũ; tắt AI bằng cách bỏ `POLOME_ND_BG_REMOVAL`.
