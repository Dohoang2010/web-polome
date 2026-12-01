# Bàn giao: gói 13 "Giao diện · Bản nháp & phiên bản · Sao lưu tự động" cho Polome

File này viết cho Claude (hoặc dev) sẽ gắn gói này vào code thật của Polome. Đọc hết file này, rồi đọc `README.md` (API, bảng dữ liệu, cách sao lưu và khôi phục). Trả lời chủ shop bằng tiếng Việt, ngắn gọn, không dùng thuật ngữ khó: chủ shop không rành kỹ thuật.

## 1. Bối cảnh

- **Polome** là shop online bán đặc sản, thực phẩm và hàng mẹ bé, đang chạy ở `http://160.250.4.124` (Node sau nginx 1.24 trên Ubuntu, HTML render phía máy chủ). Chưa có tên miền, chưa có HTTPS.
- Gói này chuyển 3 tính năng từ shop cũ **Hương Chất Kids** (HCK, cùng chủ), bản code 20/10/2026:
  - trình chỉnh giao diện + giao diện ngày lễ (HCK `js/admin/m-theme.js`, `js/admin/m-le-hoi.js`, `js/le-hoi.js`, `js/app.js` hàm `apTheme`);
  - bản nháp → xem thử → xuất bản, phiên bản và khôi phục (HCK `js/admin/m-versions.js`, `js/admin/preview.js`);
  - sao lưu tự động (HCK `tools/may-chu-vps/he-thong/sao-luu*.sh`, `*.timer`, `cai-dat.sh`).
- Gói được viết khi **chưa có code Polome**: mọi chỗ nối với Polome đều qua hook hoặc hàm. Những gì biết về Polome chỉ là quan sát từ ngoài (route, `--primary:#E8552B`, phông Be Vietnam Pro + Lora). Việc đầu tiên của bạn là đối chiếu với code thật.
- Khác HCK về kỹ thuật: HCK lưu nháp trên máy trình duyệt và xuất bản bằng commit GitHub. Polome có máy chủ và CSDL, nên gói lưu nháp, phiên bản và link xem thử trong CSDL (bảng `ht_*`). Quy tắc nghiệp vụ giữ như HCK.
- Trạng thái ngày 01/12/2026 (Node 24): `node --test` đạt **65/65**. Bản thử chạy được ở cổng 5210, đã kiểm bằng curl. `bash -n` đạt cho cả 6 script. Hàm mã hoá/giải mã gpg và openssl đã chạy thử khứ hồi trên tệp tạm.
- **Chưa kiểm:**
  - `server/express-router.js` chưa chạy với Express thật (máy làm gói không cài Express).
  - Trang quản trị chưa mở bằng trình duyệt (máy yếu): mới kiểm cú pháp JS và API.
  - Script sao lưu chưa chạy thật: không có PostgreSQL và systemd ở máy làm gói.

## 2. Gói làm gì (tóm tắt)

- **Giao diện** (`/admin/giao-dien`, tab "Màu, phông, bố cục"): 6 màu và 5 bộ màu, 2 phông (8 phông có tiếng Việt), cỡ chữ 16–20px, bo góc, độ rộng trang, số cột sản phẩm, ẩn/hiện các phần header, thứ tự và ẩn/hiện khối trang chủ. Lưu thành cấu hình JSON, xuất ra file `/giao-dien/theme.css` chỉ gồm biến CSS. Màu nút (`--primary-strong`) tự làm đậm cho đủ tương phản 4.6:1 như HCK.
- **Ngày lễ** (tab "Ngày lễ"): 19 ngày lễ tự bật/tắt theo dương lịch, âm lịch Việt Nam (tính thiên văn UTC+7, có bảng đối chiếu `DOI_CHIEU`) và quy tắc. Chỉ thêm dải chào + hiệu ứng nhẹ, **không đụng giá, giỏ, mã giảm giá, đơn**. Trang `/thanh-toan` và `/admin` không trang trí.
- **Kho cấu hình có phiên bản** (`server/settings.js`), dùng chung cho gói khác:
  - bản nháp → xem thử (khung xem trước `?nhap=1`, chỉ quản trị thấy) → xuất bản;
  - lịch sử, so sánh viết bằng tiếng Việt, khôi phục về bản nháp;
  - link xem thử có chữ ký HMAC, hết hạn sau 7 ngày, thu hồi được, kèm `noindex`.
- **Sao lưu tự động** (`sao-luu/`):
  - 03:00 mỗi đêm: CSDL (PostgreSQL; MySQL tuỳ chọn) và cấu hình. Ảnh tải lên chạy mỗi Chủ nhật.
  - Mã hoá bằng gpg hoặc openssl. Giữ 30 ngày, luôn giữ 7 bản mới nhất.
  - Gói tháng mã hoá, giữ 12 tháng. Gửi ra ngoài bằng rclone (tuỳ chọn).
  - Có script khôi phục và tự thử khôi phục mỗi tháng. Lỗi thì báo qua lệnh hoặc webhook (tuỳ chọn).

## 3. Việc cần làm, theo thứ tự

**Bước 0 – Khảo sát code Polome, chưa sửa gì.** Tìm và ghi lại:
- framework (Express hay khác; khác thì viết adapter từ `server/routes.js` theo mẫu `express-router.js`);
- loại CSDL, tên CSDL, user hệ thống chạy web, tên dịch vụ systemd (hoặc pm2) của web;
- session admin: hàm nào biết "đang là quản trị", có phân quyền không;
- layout chung (header/footer), cách vẽ trang chủ (các khối), **tên biến CSS thật** (đã biết `--primary`), bộ chọn của body, tiêu đề, khung trang, lưới sản phẩm, header;
- thư mục ảnh tải lên và các tệp cấu hình (env, nginx) cần sao lưu;
- máy chủ đã có `gpg`, `node` ở `/usr/bin`, `rclone` chưa; đĩa còn trống bao nhiêu; đã có sao lưu nào đang chạy chưa (tránh chạy trùng).

Báo chủ shop kết quả trong 5–7 dòng trước khi sửa.

**Bước 1 – Kho dữ liệu thật.** Sao lưu CSDL, chạy `server/schema.sql`. Viết `store-postgres.js` (hoặc MySQL) có **đúng các hàm** của `server/store-json.js`. `withLock(fn)` = 1 transaction có `pg_advisory_xact_lock`. Không dùng `store-json.js` trên web thật.

**Bước 2 – Gắn router và layout.** Làm theo README mục "Gắn vào Polome":
- `app.use(gd.router({ express }))` đặt trước route trang;
- trong layout: `gd.pageHeaders`, `gd.htmlClass`, `gd.headTags` (sau CSS chính), `gd.bodyTop` (ngay sau `<body>`);
- trang chủ vẽ theo `gd.homeBlocks`, header đọc `gd.getTheme(req).boCuc.header`.

Hook bắt buộc là `isAdmin(req)`. Hook tuỳ chọn: `can(req, perm)` với quyền `giao-dien.view` / `.edit` / `.publish`, và `adminName(req)`.

**Bước 3 – Khớp CSS.** Đổi tên khối trong `HOME_BLOCKS` (`server/theme.js`) cho đúng khối thật. Truyền `config.selectors` để áp phông, độ rộng, lưới. Nếu CSS Polome dùng tên biến khác thì map trong `buildCss`. Màu phụ/nhấn/chữ/nền mặc định hiện là **đề xuất**: thay bằng màu thật đang dùng để lần đầu bật gói web không đổi màu.

**Bước 4 – Menu admin.** Thêm link "Giao diện & phiên bản" → `/admin/giao-dien`. Chạy `gd.runScheduled()` mỗi ngày một lần (dọn link hết hạn), chỉ ở một tiến trình.

**Bước 5 – Sao lưu** (chỉ khi chủ shop đồng ý):
1. Chép thư mục `sao-luu/` lên máy chủ. Chạy `sudo bash cai-dat.sh`.
2. Điền `/etc/polome/sao-luu.env` (mục 5). Chủ shop tự đặt mật khẩu sao lưu.
3. Chạy thử `systemctl start polome-sao-luu.service`, xem `cat /var/backups/polome/lan-cuoi.txt`.
4. Chạy `bash /opt/polome-sao-luu/thu-khoi-phuc.sh`. Kết quả phải là `OK`.

**Bước 6 – Kiểm thử.**
- Chạy `node --test` trong thư mục gói: phải đạt 65/65. Chạy cả test sẵn có của Polome.
- Thử tay trên máy local với dữ liệu giả:
  - đổi màu → khung xem trước đổi, web thật chưa đổi → Xuất bản → web đổi;
  - So sánh, Khôi phục, tạo link xem thử, mở ở trình duyệt ẩn danh;
  - tua ngày (đổi `now`) tới 24/12, Tết, 20/10 → có dải chào; trang thanh toán không có;
  - giá, giỏ hàng, nút "Thêm vào giỏ" vẫn chạy như cũ.

## 4. Lưu ý khi đẩy lên web

- **Không deploy, không push, không chạy migration hay `cai-dat.sh` trên máy chủ thật khi chủ shop chưa đồng ý rõ ràng.** Trước khi làm, nói rõ sẽ đổi gì.
- Sao lưu CSDL trước khi chạy `schema.sql`. Gói chỉ thêm bảng `ht_*`. Gỡ gói: bỏ dòng gắn router và các dòng trong layout. Xoá bảng `ht_*` chỉ khi chủ shop muốn.
- **Rollback giao diện:** vào tab "Phiên bản", Khôi phục bản trước rồi Xuất bản. Khẩn cấp thì bỏ dòng `gd.headTags` trong layout: web về CSS gốc.
- Lần đầu bật: chưa xuất bản lần nào thì gói dùng màu mặc định (cam `#E8552B`). Kiểm tra trang chủ và trang sản phẩm ở 390px và 1440px trước khi báo xong.
- Ngày lễ đang bật sẵn 19 ngày. Nếu chủ shop chưa muốn, tắt "Bật giao diện ngày lễ" rồi Xuất bản.
- Link xem thử phát ra theo `POLOME_HT_SITE_URL`: đổi sang tên miền thì link cũ hỏng (link chỉ sống 7 ngày nên ít ảnh hưởng).
- Đổi JS/CSS trong `public/` thì tăng `?v=` trong `admin-giao-dien.html` và trong `headTags` (`index.js`).
- Sao lưu:
  - **mật khẩu sao lưu mất là không mở được bản sao lưu nào**; chủ shop phải cất mật khẩu ở chỗ an toàn ngoài máy chủ;
  - bản chỉ nằm trên cùng máy chủ thì không cứu được khi máy chủ hỏng: nên bật rclone (quy tắc 3-2-1);
  - `khoi-phuc.sh csdl` ghi đè CSDL thật: luôn hỏi chủ shop, chạy `--vao <CSDL khác>` để xem trước.
- Kiểm tra sau khi lên:
  - `GET /giao-dien/theme.css` trả 200, `text/css`;
  - `GET /api/giao-dien/le-hoi?path=/` trả JSON;
  - `/admin/giao-dien` chỉ vào được khi đăng nhập admin;
  - `/?nhap=1` khi chưa đăng nhập hiện bản thật;
  - `systemctl list-timers 'polome-sao-luu*'` có 2 dòng.

## 5. Thông tin bí mật cần chủ shop cung cấp

Phần web đặt trong tệp env của Polome. Phần sao lưu đặt trong `/etc/polome/sao-luu.env` (quyền 600, chỉ root đọc). Danh sách đủ trong `.env.example`.

| Biến môi trường | Dùng để làm gì | Lấy ở đâu | Bắt buộc? | Để trống thì sao |
|---|---|---|---|---|
| `POLOME_HT_PREVIEW_SECRET` | Khoá ký link xem thử (chống làm giả link) | Không cần chủ shop làm gì: dev chạy `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` trên máy chủ rồi dán vào env | Bắt buộc khi chạy thật | Web tự tạo khoá tạm: link xem thử mất hiệu lực mỗi lần khởi động lại web |
| `POLOME_HT_SAO_LUU_MAT_KHAU` | Mật khẩu khoá mọi bản sao lưu | Chủ shop tự nghĩ một câu dài ≥ 16 ký tự (chữ không dấu, số), ghi ra giấy hoặc trình quản lý mật khẩu, đọc cho dev nhập thẳng vào máy chủ (không gửi qua Zalo/email) | Bắt buộc | Bản đêm lưu không mã hoá, chỉ trên máy chủ; không gửi ra ngoài; không có bản tháng; mỗi đêm báo nhắc |
| `POLOME_HT_DB_MAT_KHAU` | Mật khẩu CSDL khi CSDL ở máy khác | Dev lấy trong cấu hình Polome hiện có | Tuỳ chọn | CSDL cùng máy: dùng đăng nhập hệ thống, không cần |
| `POLOME_HT_RCLONE_REMOTE` | Nơi cất bản sao ra ngoài máy chủ | Chủ shop chọn nơi lưu (Google Drive riêng cho shop là dễ nhất). Dev chạy `rclone config` trên máy chủ, chủ shop đăng nhập Google khi được hỏi. Tên nhập vào dạng `gdrive:polome-sao-luu` | Tuỳ chọn, rất nên có | Bản sao lưu chỉ nằm trên máy chủ: máy chủ hỏng là mất |
| `POLOME_HT_WEBHOOK_BAO_LOI` | Nhận tin khi sao lưu lỗi | Link webhook của kênh chat shop dùng (vd Google Chat: Cài đặt không gian → Ứng dụng & tích hợp → Webhook → Thêm). Gửi link cho dev | Tuỳ chọn | Lỗi chỉ ghi trong nhật ký máy chủ, không ai được báo |
| `POLOME_HT_LENH_BAO_LOI` | Chương trình báo lỗi khác (vd gửi email bằng gói email của Polome) | Dev viết nếu Polome đã gửi email được | Tuỳ chọn | Như trên |
| `POLOME_HT_SITE_URL` | Gốc web để dựng link xem thử (không bí mật) | Tên miền khi có, vd `https://polome.vn`; trước đó là `http://160.250.4.124` | Nên có | Link xem thử chỉ có phần đường dẫn |
| `POLOME_HT_SHOP_NAME` | Tên shop trong lời chào ngày lễ (không bí mật) | Chủ shop xác nhận | Tuỳ chọn | Dùng "Polome" |
| `POLOME_HT_DB_TEN`, `POLOME_HT_DB_LOAI`, `POLOME_HT_DB_HOST`, `POLOME_HT_DB_USER`, `POLOME_HT_THU_MUC_UPLOAD`, `POLOME_HT_TEP_CAU_HINH`, `POLOME_HT_DICH_VU_APP` | Chỉ chỗ CSDL, ảnh, cấu hình, tên dịch vụ web (không bí mật) | Dev tìm ở Bước 0 | Bắt buộc (`TEP_CAU_HINH`, `THU_MUC_UPLOAD` nên có) | Mặc định `polome`, PostgreSQL cùng máy; không sao lưu ảnh và cấu hình; khôi phục không tự dừng web |

Không biến nào là dịch vụ trả phí. rclone với Google Drive dùng dung lượng miễn phí của tài khoản Google (15GB).

## 6. Chủ shop chưa quyết (đừng tự đoán, hỏi khi cần)

1. Màu phụ, màu nhấn, màu chữ, màu nền thật của Polome (gói mới chỉ biết màu chính `#E8552B`).
2. Bật giao diện ngày lễ ngay không, ngày nào giữ / bỏ. Lời chào mặc định đã bỏ khuyến mãi riêng của HCK (vd tặng điểm 20/10): Polome có muốn thêm lời mời mua hàng không.
3. Ai được sửa, ai được bấm Xuất bản (quyền `giao-dien.edit` / `giao-dien.publish`).
4. Nơi cất bản sao lưu ngoài máy chủ (Google Drive? tài khoản nào?) và ai giữ mật khẩu sao lưu.
5. Báo lỗi sao lưu qua đâu (Google Chat, Telegram, email).
6. Giữ bản sao lưu bao lâu (mặc định 30 ngày đêm, 12 tháng, 90 ngày ở ngoài).
7. Có cần gửi bản tháng về Gmail như HCK không (gói thay bằng rclone; Gmail giới hạn tệp 25MB).

## 7. Phụ thuộc gói khác / chưa làm

- Không bắt buộc gói nào. Gói khác **có thể** dùng kho phiên bản: `gd.settings.register('<khoá>', …)` (README mục "Kho cấu hình có phiên bản cho gói khác"). Ví dụ gói 01 (affiliate) có thể đăng ký cấu hình hoa hồng để có nháp/lịch sử/khôi phục. Chưa gói nào đăng ký sẵn.
- Sao lưu lấy cả CSDL nên đã gồm dữ liệu của mọi gói khác (bảng `aff_*`, …).
- Gói email (nếu có) có thể làm chương trình `POLOME_HT_LENH_BAO_LOI`.
- **Chưa chuyển từ HCK:**
  - "chế độ bấm để sửa" trong khung xem trước (bấm vào khối trên trang để nhảy tới mục sửa);
  - sửa cột link Footer và Header/Menu (nội dung menu, footer nên thuộc gói nội dung/menu);
  - nhập tay màu riêng cho từng ngày lễ trên giao diện (dữ liệu và máy chủ đã hỗ trợ trường `mau`, chưa có ô nhập);
  - sửa danh sách trang áp dụng của từng ngày lễ trên giao diện (mặc định: mọi trang trừ thanh toán; hiệu ứng ở trang chủ, sản phẩm, danh mục, trang nội dung).
- **Chưa có:** `store-postgres.js` (dev viết ở Bước 1); chưa thử Express thật; chưa mở trang quản trị bằng trình duyệt; script sao lưu chưa chạy trên máy Ubuntu thật.

## 8. Báo lại cho chủ shop khi xong

Gồm 4 ý:
- đã gắn gì, ở file nào của Polome; sao lưu đã cài chưa, lần chạy đầu và lần thử khôi phục đầu ra sao;
- kết quả `node --test` và kết quả thử tay;
- những gì còn chờ chủ shop quyết (mục 6);
- đã đẩy lên web chưa, và cách tắt nhanh:
  - giao diện: Khôi phục phiên bản trước rồi Xuất bản, hoặc bỏ dòng `gd.headTags` trong layout;
  - ngày lễ: tắt "Bật giao diện ngày lễ" rồi Xuất bản;
  - sao lưu: `systemctl disable --now polome-sao-luu.timer polome-sao-luu-thang.timer`.
