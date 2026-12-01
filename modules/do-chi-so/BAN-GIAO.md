# Bàn giao: gói "Đo chỉ số cho bé (chuẩn WHO)" cho Polome

File này viết cho Claude (hoặc dev) sẽ gắn gói này vào code thật của Polome. Đọc hết file này, rồi đọc `README.md` (chi tiết tệp, cấu hình, cách tính). Trả lời chủ shop bằng tiếng Việt, ngắn gọn, không dùng thuật ngữ khó: chủ shop không rành kỹ thuật.

## 1. Bối cảnh

- **Polome** là shop online bán đặc sản, thực phẩm và hàng mẹ bé. Web hiện chạy ở `http://160.250.4.124` (Node sau nginx trên Ubuntu, HTML render phía máy chủ). Chưa có tên miền, chưa có HTTPS.
- Gói này chuyển tính năng "Theo dõi sức khỏe con" của shop cũ **Hương Chất Kids** (huongchatkids.vn, cùng chủ), bản 20/10/2026. Bản đầu (13/10/2026) nằm ở repo `qanh140303-design/theo-doi-suc-khoe-cua-be`; bản này mới hơn và đã sửa 6 lỗi (README mục 8).
- Gói được viết khi **chưa có code Polome**. Những gì biết về Polome chỉ là quan sát từ ngoài.
- Trạng thái: `node --test` báo 45/45 đạt (44 bài thật cộng tệp phụ `test/nap.mjs`), ngày 01/12/2026. Kết quả khớp bảng WHO đã công bố. Đã thử trên trình duyệt ở 390 px và 1280 px, không lỗi console.

## 2. Gói làm gì (tóm tắt)

- Mẹ nhập giới tính, ngày sinh, chiều cao, cân nặng.
- Công cụ so với chuẩn WHO: cân nặng theo tuổi (0–10 tuổi), chiều cao và BMI theo tuổi (0–19 tuổi).
- Kết quả gồm: nhãn theo ngưỡng WHO, mức x/100, biểu đồ tăng trưởng, lời khuyên dinh dưỡng và vận động theo tuổi, gợi ý sản phẩm Polome hợp tuổi.
- **Chạy hoàn toàn trong trình duyệt.** Số đo chỉ lưu ở localStorage (`polome_do_chi_so`) khi mẹ tích "Lưu thông tin bé".
- Form "Nhờ tư vấn cho bé" gửi về máy chủ **chỉ khi mẹ tích đồng ý**. Phần máy chủ (`server/tu-van.mjs`) là tuỳ chọn.

## 3. Việc cần làm, theo thứ tự

**Bước 0 – Khảo sát code Polome, chưa sửa gì.** Tìm và ghi lại:
- thư mục tĩnh;
- cách thêm một route trang (template, layout chung có header/footer/menu);
- chỗ sinh `sitemap.xml`;
- Polome có bật CSP không.

**Bước 1 – Tệp tĩnh.** Chép `public/do-chi-so/` vào thư mục tĩnh, sao cho mở được `/do-chi-so/do-chi-so.js`. Script tự tìm các tệp anh em theo đường dẫn của chính nó.

**Bước 2 – Trang `/do-chi-so`.** Render bằng layout chung của Polome. Lấy phần `<head>` và `<main>` theo README mục 3, bước 2:
- `<div data-do-chi-so></div>`;
- thêm `do-chi-so.css` và `do-chi-so.js` (có `defer`);
- H1 nằm sẵn trong HTML;
- đổi `canonical` sang tên miền thật khi có;
- thêm `/do-chi-so` vào sitemap.

**Bước 3 – Lối vào.**
- Thêm link "📏 Đo chỉ số cho bé" vào menu chính và menu điện thoại, cạnh "Chăm sóc bé".
- Thêm khối `.dcs-teaser` trên trang chủ, gần nhóm hàng mẹ và bé (README bước 3).

**Bước 4 – Cấu hình.** Sửa `public/do-chi-so/cau-hinh.js`:
- `shop.hotline` và link Zalo thật (đang là số giả 0900 000 000);
- link Chính sách bảo mật;
- **`apiTuVan: ''` (tắt form tư vấn) cho tới khi chủ shop quyết bật**;
- nếu nối được giá và tình trạng còn hàng thật, viết `layThongTinSanPham`. Để `null` thì thẻ sản phẩm không hiện giá.

**Bước 5 – (Chỉ khi chủ shop bật form tư vấn) Máy chủ nhận form.**
- Gắn `server/tu-van.mjs` theo README bước 4, route `POST /api/do-chi-so/tu-van`.
- Với Express: **không** đặt `express.json()` trước route này, vì hàm tự đọc body.
- Lưu vào CSDL của Polome hoặc tệp JSONL ngoài thư mục web.
- `baoShop` gửi Zalo hoặc email cho shop.
- `tinProxy: true` vì chạy sau nginx.
- Dọn bản ghi quá 180 ngày.

**Bước 6 – Kiểm thử.**
- Chạy `node --test` trong thư mục gói, phải đạt 45/45.
- Chạy test sẵn có của Polome.
- Thử tay trên local ở 390 px và 1280 px: nhập bé 12 tháng, bé 8 tuổi, bé dưới 6 tháng (không được hiện gợi ý sản phẩm); thử lưu, xoá, nhập bé khác (phải hỏi trước khi thay); tích và không tích đồng ý ở form tư vấn.

## 4. Lưu ý khi đẩy lên web thật

- **Không deploy, không push khi chủ shop chưa đồng ý rõ ràng.** Trước khi làm, nói rõ sẽ đổi gì.
- Gói không cần `npm install`, không có bước build. Tổng JS khoảng 43 KB khi gzip, chỉ nạp ở `/do-chi-so`, và ở trang chủ nếu dùng `.dcs-teaser`.
- Đổi JS/CSS thì tăng `?v=` ở trang **và** hằng `VER` trong `do-chi-so.js`.
- Nếu Polome bật CSP, cần:
  - `script-src 'self'`;
  - `connect-src 'self'`;
  - `style-src` cho phép thuộc tính `style`, vì widget dùng `style="left:…"`.
- Nếu bật form tư vấn:
  - dữ liệu của trẻ là **dữ liệu cá nhân nhạy cảm**. Phải có HTTPS trước khi bật;
  - Chính sách bảo mật phải có mục riêng (mục đích, thời gian giữ, cách yêu cầu xoá);
  - không ghi dữ liệu này vào log.
- Ảnh sản phẩm trong `cau-hinh.js` trỏ vào ảnh trên Polome ngày 01/12/2026. Polome đổi ảnh thì sửa `anh`.
- Kiểm tra sau khi lên:
  - `GET /do-chi-so` trả 200;
  - `/do-chi-so/do-chi-so.js` và `/do-chi-so/who-growth.js` tải được;
  - nhập một bé mẫu thì ra kết quả và biểu đồ;
  - không lỗi console;
  - link sản phẩm gợi ý mở đúng trang `/san-pham/<slug>`.
- Gỡ nhanh: bỏ link menu và route `/do-chi-so`. Gói không đụng tới dữ liệu khác của Polome.

## 5. Quy định nội dung (giữ nguyên, đừng "làm đẹp" câu chữ)

- Không ghi công dụng chữa bệnh. Công dụng sản phẩm ghi "theo thông tin của nhà sản xuất". Nhãn nhu cầu viết dạng "Hỗ trợ…".
- Có thực phẩm bảo vệ sức khỏe trong gợi ý thì hiện câu "Thực phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh".
- Câu sữa mẹ đúng chữ: "Sữa mẹ là thức ăn tốt nhất cho sức khỏe và sự phát triển toàn diện của trẻ nhỏ."
- Không gợi ý sữa cho bé dưới 24 tháng, không gợi ý sản phẩm nào cho bé dưới 6 tháng (Luật Quảng cáo về sản phẩm thay thế sữa mẹ). Các câu bắt buộc nằm ở `CAU_BAT_BUOC` trong `noi-dung.js`.
- Luôn hiện "Kết quả chỉ để tham khảo, không thay thế tư vấn của bác sĩ".

## 6. Lỗi đang có trên Polome (ngoài phạm vi gói, báo chủ shop)

- Ảnh sản phẩm Calciumore, D3K2, sữa dê Lotte Kid A+, combo Calciumore + Sysy vẫn in tên và khẩu hiệu của shop cũ. Cần ảnh mới.
- Trang sữa dê Biostime thiếu câu sữa mẹ bắt buộc. Trang combo nước ép Lotte + D3K2 thiếu câu "không phải là thuốc".

## 7. Chủ shop chưa quyết (đừng tự đoán, hỏi khi cần)

1. Hotline và Zalo thật.
2. Có bật form "Nhờ tư vấn cho bé" không. Nếu bật: ai gọi lại, trong giờ nào, báo qua Zalo hay email, giữ dữ liệu bao lâu (đề xuất 180 ngày).
3. Giữ Váng sữa Calciumore luôn đứng đầu gợi ý không (`goiY.uuTien`).
4. Tuổi và nhu cầu của 3 sản phẩm chỉ Polome có (gạc nhung hươu canxi Sumo, Lotte Háu Ăn, combo Calciumore + men Sysy).
5. Đồng ý chặn gợi ý sữa dưới 24 tháng và mọi sản phẩm dưới 6 tháng không.

## 8. Báo lại cho chủ shop khi xong

Gồm 4 ý:
- đã gắn gì, và ở file nào của Polome;
- kết quả `node --test` và kết quả thử tay;
- những gì còn chờ chủ shop quyết (mục 7) và lỗi ở mục 6;
- đã đẩy lên web chưa, và cách gỡ nhanh.
