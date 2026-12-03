# Polome – Website bán hàng + Trang quản trị

Website bán thực phẩm (miến gà sấy thăng hoa, đặc sản, đồ ăn vặt, ngũ cốc…) có giỏ hàng, đặt hàng COD,
tài khoản khách, tra cứu đơn và **trang quản trị** để tự thêm / sửa / xoá toàn bộ nội dung mà không cần sửa code.

- **Công nghệ**: Node.js 22.13+ · Express · EJS (render phía máy chủ – tốt cho SEO) · SQLite có sẵn trong Node (`node:sqlite`)
- **Chỉ 4 thư viện**: express, ejs, multer (upload ảnh), compression. Không cần build, không cần cài database riêng.
- **Web thật**: https://polome.vn (VPS `160.250.4.124`) (xem [docs/DEPLOY.md](docs/DEPLOY.md)).

## Tài liệu
| Tài liệu | Nội dung |
|---|---|
| [docs/PLAN.md](docs/PLAN.md) | Kế hoạch, phạm vi, phân tích tái sử dụng từ repo nguồn, việc tiếp theo |
| [docs/HUONG-DAN-ADMIN.md](docs/HUONG-DAN-ADMIN.md) | Hướng dẫn dùng trang quản trị cho chủ shop / nhân viên |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Cài đặt VPS, cập nhật code, sao lưu, tên miền & HTTPS |
| [docs/KY-THUAT.md](docs/KY-THUAT.md) | Kiến trúc, cấu trúc thư mục, database, API, bảo mật |

## Chạy thử trên máy
```bash
npm install
cp .env.example .env      # đặt ADMIN_PASS (mật khẩu quản trị lần đầu)
npm start                 # http://localhost:3000 – quản trị: http://localhost:3000/admin
npm test                  # 11 bài kiểm thử toàn bộ luồng (DB tạm, không đụng dữ liệu thật)
```
Lần chạy đầu tự tạo database `data/shop.db` + dữ liệu mẫu (20 sản phẩm, 7 danh mục, banner, trang chính sách, 3 mã giảm giá).
`npm run seed` = **xoá sạch** dữ liệu và tạo lại mẫu (cẩn thận trên web thật).

## Bảo mật
- Không đưa `.env`, `data/*.db`, `data/secret.txt`, `public/uploads/` lên GitHub (đã có trong `.gitignore`).
- Mật khẩu băm scrypt; cookie đăng nhập ký HMAC, httpOnly, SameSite=Lax; chặn form gửi từ web khác; khoá 15 phút khi sai mật khẩu 8 lần.
