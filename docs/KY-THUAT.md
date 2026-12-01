# Tài liệu kỹ thuật

## Cấu trúc thư mục
```
server.js              Khởi động Express, middleware chung, chống CSRF, trang 404
src/db.js              Kết nối SQLite (node:sqlite), tạo bảng, hàm insert/update/tx, cài đặt cửa hàng
src/util.js            Bỏ dấu, slug, băm mật khẩu (scrypt), cookie ký HMAC, chống dò mật khẩu
src/shop.js            Nghiệp vụ: lọc/sắp xếp sản phẩm, mã giảm giá, tính giỏ, đặt hàng, đổi trạng thái đơn (hoàn kho)
src/routes-shop.js     Trang khách + API (/api/quote, /api/orders, /api/search), sitemap, robots
src/routes-admin.js    Trang quản trị /admin/*, upload ảnh (multer), phân quyền
src/seed.js            Dữ liệu mẫu (chạy tự động khi DB trống; `npm run seed` = xoá & tạo lại)
src/sample-products.json, src/provinces.json
views/                 Giao diện EJS cửa hàng (partials/ = header, footer, thẻ sản phẩm)
views/admin/           Giao diện EJS quản trị (_head/_foot = khung trang)
public/css, public/js  style.css + app.js (cửa hàng), admin.css + admin.js (quản trị)
public/img/sample/     Ảnh mẫu (có trong git)
public/uploads/        Ảnh admin tải lên (KHÔNG có trong git – sao lưu riêng)
data/shop.db           Database (KHÔNG có trong git)
deploy/                Script cài VPS, nginx, systemd, cập nhật, sao lưu
test/flow.test.js      Kiểm thử toàn luồng (node --test)
```

## Gói rời (`modules/`)
- `modules/doi-tac/` – Đối tác (affiliate), ESM, không thư viện ngoài. Nối với Polome ở `src/aff.js` (kho `store-sqlite.js` → bảng `aff_kv`, `aff_log` trong shop.db).
  Hook: tạo đơn (`/api/orders` → `aff.orderCreated`), đổi trạng thái (`shop.setOrderStatus` → `aff.statusChanged`: done = delivered, cancelled).
  Chốt kỳ: `aff.runScheduled()` mỗi 30 phút trong server.js. Chỉ Quản trị viên vào `/admin/doi-tac`. Script `ref-capture.js` ở footer. Chi tiết: `modules/doi-tac/README.md`.
- `modules/do-chi-so/` – Đo chỉ số cho bé, chỉ chạy trên trình duyệt. Tệp tĩnh phục vụ ở `/do-chi-so/*`, trang `views/do-chi-so.ejs`
  (hotline / Zalo lấy từ Cài đặt, `apiTuVan: ''` = tắt form tư vấn). Sản phẩm gợi ý sửa ở `public/do-chi-so/cau-hinh.js`.
- Đợt 1 bộ gói 04–16 (01/12/2026), dữ liệu mỗi gói ở `data/<gói>.json` (sao lưu hằng ngày cùng shop.db):
  - `modules/loc-ship/` (gói 04) ← `src/loc-ship.js`: lọc tuổi/nhu cầu/hãng ở `/san-pham`, khối chọn theo tuổi, ô phường/xã, phí ship (`/admin/loc-ship` là nơi sửa phí).
  - `modules/cskh/` (gói 08) ← `src/cskh.js`: đánh giá (`/admin/danh-gia`), gọi lại (`/admin/goi-lai`). Chat chưa bật cho khách (chờ HTTPS).
  - `modules/khuyen-mai/` (gói 09) ← `src/khuyen-mai.js`: `/api/quote` và đặt đơn tính tiền qua gói (shop.quoteFull), cột `orders.promo` lưu tóm tắt; mã giảm giá cũ đã chuyển sang, bảng `coupons` không còn dùng.
  - `modules/mua-kem/` (gói 14) ← `src/mua-kem.js`: 2 khối ở trang sản phẩm, `/admin/mua-kem`.
  - `modules/bao-cao/` (gói 10) ← `src/bao-cao.js`: Thống kê (`/admin/thong-ke`), Thành viên (`/admin/thanh-vien`); khách & chi tiêu cũ từ CRM ở bảng `crm_customers`.
  - `modules/noi-dung/` (gói 12) ← `src/noi-dung.js`: `/cam-nang`, Menu, SEO theo đường dẫn, Ảnh bìa; ảnh bài viết ở `public/uploads/noi-dung`.
  - `modules/giao-dien/` (gói 13) ← `src/giao-dien.js`: theme.css chỉ nạp sau lần Xuất bản đầu; trang chủ chia khối `views/home/*.ejs` theo thứ tự trong giao diện; ngày lễ.
- Gói 11 làm gọn trong `src/bao-mat.js`: 6 vai trò → khu vực (`canRole`), `userCan(req, area)` cho router các gói; nhật ký `admin_log` (trigger chặn UPDATE/DELETE, chuỗi băm sha256), đăng nhập 2 lớp TOTP (`admin_2fa`). Module `11-admin-san-pham-phan-quyen` gốc không chép vào vì trùng trang sản phẩm / đăng nhập của Polome.
- Gói 16 `src/hang-qua.js` (customerInfo cho gói 09), gói 07 `src/tich-diem.js` (giảm trong shop.quoteFull, 4 trang khách bọc layout bằng `pagePart`), gói 15 `src/bao-don.js` (mã bot ở `data/bot-secrets.json`, nhập ở /admin/bao-mat), gói 05 `src/mua-nhanh.js` (đặt đơn qua `routes-shop.placeOrder`, tài khoản CK ở Cài đặt; script gói bắt submit #checkout và đã sửa để giữ ward / shipMethod / giftOptions / loyalty).
- `data/*.json` KHÔNG đưa vào git (dữ liệu thật trên VPS).
- Trang quản trị của gói hiện trong khung chung: route trong `src/routes-admin.js` (EMBED, *_TABS) → `views/admin/embed.ejs` (iframe `?raw=1`).
- `npm test` chạy cả kiểm thử của các gói.

## Database (SQLite – 1 file `data/shop.db`)
| Bảng | Nội dung |
|---|---|
| settings | key/value JSON: tên shop, logo, hotline, phí ship… |
| categories | danh mục (sort, icon, image, active) |
| products | sản phẩm; `images`, `variants` dạng JSON; `priority` = thứ tự hiển thị; `search` = chuỗi không dấu để tìm |
| banners | position `hero`/`side` |
| pages | trang nội dung (HTML) |
| coupons | type `percent`/`fixed`/`ship`, min_order, max_discount, usage_limit, used, starts_at, ends_at |
| customers | khách theo SĐT (password rỗng = khách vãng lai) |
| orders, order_items, order_logs | đơn hàng, dòng hàng (lưu tên/giá lúc mua), lịch sử trạng thái |
| users | tài khoản quản trị, role `admin`/`staff` |
| media | thư viện ảnh |
| contacts | tin nhắn form liên hệ |

## Quy tắc nghiệp vụ
- **Giá luôn tính ở máy chủ** (`shop.quote`): trình duyệt chỉ gửi `{id, v, q}`; giá, tồn kho, mã giảm giá, phí ship lấy từ DB.
- Đặt hàng chạy trong transaction: tạo/cập nhật khách theo SĐT → tạo đơn → trừ `stock`, cộng `sold` → tăng `coupons.used`.
- Huỷ đơn: cộng lại kho; mở lại đơn đã huỷ: trừ lại kho.
- Freeship khi (tạm tính − giảm giá) ≥ `freeship_min` hoặc dùng mã loại ship.
- Xem đơn công khai cần đúng **mã + SĐT** (hoặc đăng nhập đúng chủ đơn).

## API công khai
| Method | URL | Mô tả |
|---|---|---|
| POST | /api/quote | `{items:[{id,v,q}], coupon}` → dòng hàng, tạm tính, giảm, ship, tổng |
| POST | /api/orders | thông tin giao hàng + items + coupon → `{ok, code, url}` |
| GET | /api/search?q= | 6 gợi ý tìm kiếm |

## Bảo mật
- Mật khẩu: `scrypt` + salt. Cookie `adm` (7 ngày) / `cus` (30 ngày): ký HMAC-SHA256, httpOnly, SameSite=Lax, Secure khi `NODE_ENV=production`.
- Chống CSRF: từ chối POST có header `Origin` khác host.
- Chống dò mật khẩu: 8 lần sai / 15 phút / IP.
- Upload: chỉ ảnh, ≤ 8MB, tên file ngẫu nhiên.
- Output EJS `<%= %>` tự escape; chỉ nội dung do admin soạn (mô tả, trang) được render HTML.
- `.env`, DB, `data/secret.txt`, uploads nằm trong `.gitignore`.

## Biến môi trường (`.env`)
`PORT`, `SESSION_SECRET` (trống → tự sinh `data/secret.txt`), `ADMIN_USER`, `ADMIN_PASS` (trống → tự sinh, ghi `data/admin-password.txt`),
`SITE_URL` (canonical/sitemap), `DB_FILE` (mặc định `data/shop.db`), `NODE_ENV=production` trên VPS.
