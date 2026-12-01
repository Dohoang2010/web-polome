# Polome – đọc trước khi sửa

Chủ shop không rành kỹ thuật: trả lời **tiếng Việt**, ngắn gọn. Code đơn giản nhất có thể.

- Stack: Node 22.13+ · Express · EJS · `node:sqlite`. Không thêm thư viện nếu không thật cần.
- Tài liệu: `docs/PLAN.md` (kế hoạch, việc tiếp theo), `docs/KY-THUAT.md` (kiến trúc, DB), `docs/HUONG-DAN-ADMIN.md`, `docs/DEPLOY.md`.
- **Food lên đầu, miến là sản phẩm chủ lực** (yêu cầu của chủ shop): giữ sắp xếp mặc định theo `priority` (miến = 100).
- Giá / tồn kho / mã giảm giá luôn tính ở máy chủ (`src/shop.js`), không tin dữ liệu từ trình duyệt.
- Đổi file trong `public/css` hoặc `public/js` → tăng `?v=` trong `views/partials/head.ejs`, `footer.ejs`, `views/admin/_head.ejs`, `_foot.ejs`, `login.ejs`.
- Thêm chức năng → thêm bài trong `test/flow.test.js`, chạy `npm test` trước khi commit.
- Không commit `.env`, `data/*.db`, `data/secret.txt`, `public/uploads/`. Repo đích `Dohoang2010/web-ttt`. **Không sửa repo nguồn** `Dohoang2010/huongchatkids`.
- Triển khai: `git push origin main` (GitHub) rồi `git push vps main` (VPS tự kiểm thử + khởi động lại). VPS: `ssh polome`.
- Không chạy `npm run seed` trên VPS (xoá sạch dữ liệu thật).
