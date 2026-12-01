# Bàn giao: gói "Đánh giá – Chat – Gọi lại" (CSKH) cho Polome

File này viết cho Claude (hoặc dev) sẽ gắn gói này vào code thật của Polome. Đọc hết file này, rồi đọc `README.md` (hook, API, bảng dữ liệu, cấu hình). Trả lời chủ shop bằng tiếng Việt, ngắn gọn, không dùng thuật ngữ khó: chủ shop không rành kỹ thuật.

## 1. Bối cảnh

- **Polome** là shop online bán đặc sản, thực phẩm và hàng mẹ bé. Web hiện chạy ở `http://160.250.4.124` (Node sau nginx 1.24 trên Ubuntu, HTML render phía máy chủ). **Chưa có tên miền, chưa có HTTPS.**
- Gói này chuyển 4 tính năng từ shop cũ **Hương Chất Kids** (HCK, cùng chủ, cùng nguồn hàng), bản code 20/10/2026: đánh giá sản phẩm (`js/danh-gia.js`), duyệt đánh giá (`js/admin/m-danh-gia.js`), chat với shop (`js/chat.js`, `js/admin/m-chat.js`, `tools/may-chu-vps/CHAT-API.md`), gọi lại cho tôi (`openCallback` trong `js/app.js`); phía máy chủ là `apiDgGui`, `apiDgDs`, `apiChatGui`, `chatDs_`, `zaloBotGuiTin` trong `tools/apps-script.gs`.
- Gói được viết khi **chưa có code Polome**: mọi chỗ nối với Polome đều qua hook. Việc đầu tiên của bạn là đối chiếu với code thật.
- Trạng thái (01/12/2026, Node 24): `node --test` đạt **26/26**. Bản thử chạy được ở `http://127.0.0.1:5205/demo`, đã thử bằng curl: trang sản phẩm có JSON-LD, đánh giá, tải ảnh (chặn tệp HTML giả ảnh), chat, trả lời, gọi lại, quyền admin, chặn POST dạng form (415). **Chưa kiểm:** chạy với Express thật (chỉ thử với express giả trong test); chưa mở bằng trình duyệt (máy làm gói yếu RAM, quy ước cấm mở trình duyệt) nên giao diện chat / form đánh giá / trang quản trị **chưa được bấm thử bằng tay**.

## 2. Gói làm gì (tóm tắt)

- **Đánh giá:** khối "Đánh giá của khách" render sẵn ở trang `/san-pham/<slug>` (điểm, đếm sao, danh sách, ảnh, câu trả lời của shop) + JSON-LD `AggregateRating` chỉ khi có bài thật đang hiện. Khách đăng nhập viết / sửa bài (1–5 sao, 10–1500 ký tự, tối đa 4 ảnh). Đã mua → hiện ngay, nhãn "Đã mua hàng"; chưa mua → chờ duyệt.
- **Admin `/admin/danh-gia`:** lọc Chờ duyệt / Đang hiện / Đã ẩn / Tất cả; Cho hiện, Ẩn, Lưu trả lời.
- **Chat:** nút góc phải mọi trang; khách gửi chữ, ảnh/video, sản phẩm, đơn hàng; tự trả lời theo giờ 8:00–22:00; hỏi tin mới định kỳ (không WebSocket). **Admin `/admin/chat`:** danh sách cuộc chat có số chưa đọc, trả lời, câu mẫu, gửi / mời đặt sản phẩm. Báo shop qua Zalo bot, Telegram, email (đều tuỳ chọn). Cổng cho phần mềm chat ngoài (`/api/cskh/ext/*`, khoá riêng) + webhook.
- **Gọi lại cho tôi:** hộp chỉ có ô SĐT + câu đồng ý; giới hạn số lần; báo shop. **Admin `/admin/goi-lai`:** trạng thái Mới / Đã gọi / Không nghe máy / Xong / Rác, ghi chú.
- Quyền: `cskh.review`, `cskh.chat`, `cskh.callback` (mặc định ai là admin cũng có cả 3).

## 3. Việc cần làm, theo thứ tự

**Bước 0 – Khảo sát code Polome, chưa sửa gì.** Tìm và ghi lại:
- framework (Express hay khác; nếu khác thì viết adapter từ `server/routes.js` theo mẫu `express-router.js`) và có `app.set('trust proxy', …)` chưa;
- loại CSDL và cách kết nối;
- dạng session của khách (để viết `getCurrentUser`) và của admin (`isAdmin`, phân quyền nhân viên nếu có);
- bảng đơn hàng: cột nào nối đơn với tài khoản / SĐT, cột sản phẩm, trạng thái huỷ (để viết `hasPurchased`, `listMyOrders`);
- nơi lưu ảnh tải lên (đĩa, thư mục nginx phục vụ, S3…) để viết `saveUpload`;
- template trang sản phẩm (có JSON-LD Product chưa), layout chung, menu admin, đã gửi email được chưa;
- trang có sẵn nút chat / gọi lại nào không (tránh trùng).

Báo chủ shop kết quả trong 5–7 dòng trước khi sửa.

**Bước 1 – Kho dữ liệu thật.** Sao lưu CSDL, chạy `server/schema.sql` (PostgreSQL; MySQL xem ghi chú đầu file). Viết `store-postgres.js` có **đúng các hàm** của `server/store-json.js` (cùng tên, async, cùng kiểu trả; `insertMessage` trả lại tin có `id` tăng dần; `withLock` là transaction). **Không** dùng `store-json.js` trên web thật.

**Bước 2 – Khởi tạo và gắn router.** Theo README mục "Gắn vào Polome". Hook nên có: `listProducts`, `hasPurchased`, `saveUpload`; tuỳ chọn: `listMyOrders`, `sendEmail`, `notifyShop`, `productUrl`. Router cần `getCurrentUser`, `isAdmin`; tuỳ chọn `can`, `adminName`, `clientIp`. Gắn **trước** route 404. Đọc cấu hình bằng `configFromEnv(process.env)` và khoá bằng `secretsFromEnv(process.env)`.

**Bước 3 – Trang sản phẩm.** Chèn `await cskh.renderReviewBlock(product)` dưới mô tả sản phẩm (HTML render sẵn: Google đọc được). Nếu Polome đã có JSON-LD Product: dùng `{ withJsonLd: false }` và gộp `await cskh.aggregateRating(product)` vào JSON-LD sẵn có (không để 2 khối Product). Thêm `danh-gia.js`. Nút "Gọi lại tư vấn" cạnh nút mua: `data-cskh-goi-lai="<id>" data-cskh-name="<tên>"`. Kiểm tra trang đăng nhập nhận `?back=` (khối đánh giá dẫn khách chưa đăng nhập tới `/dang-nhap?back=...#cskhReviews`).

**Bước 4 – Layout chung.** Thêm `cskh.css`, `chat.js` (đặt `data-user="1"` khi khách đã đăng nhập), `goi-lai.js`. Nếu Polome đã có nút "Gọi lại" hay nút Zalo nổi thì đổi chúng sang `data-cskh-goi-lai` / `data-cskh-chat`, không để 2 nút nổi chồng nhau trên điện thoại. Thêm 3 mục vào menu admin; số đỏ lấy từ `GET /api/cskh/admin/summary`.

**Bước 5 – Nginx.** Đặt `client_max_body_size 26m;` cho `location /api/cskh/upload` (video chat tối đa 25MB) và giữ mức nhỏ cho chỗ khác. Thư mục ảnh tải lên: phục vụ tĩnh với `X-Content-Type-Options: nosniff`, không cho chạy script. Truyền `X-Real-IP` / `X-Forwarded-For` để giới hạn theo máy hoạt động đúng.

**Bước 6 – Kiểm thử.** `node --test` trong thư mục gói phải đạt 26/26. Chạy test sẵn có của Polome. Thử tay trên máy local với dữ liệu giả: khách đã mua viết đánh giá → hiện ngay; khách chưa mua → chờ duyệt → admin cho hiện → điểm và JSON-LD đổi; chat từ trình duyệt ẩn danh → admin trả lời → khách thấy sau ~5 giây, số chưa đọc đúng hai phía; đăng nhập 2 tài khoản khác nhau trên cùng máy → không đọc được chat của nhau; gọi lại → admin đổi trạng thái. Thử trên điện thoại (390px): khung chat toàn màn hình, nút không che nút "Thêm vào giỏ".

## 4. Lưu ý khi đẩy lên web thật

- **Không deploy, không push, không chạy migration trên máy chủ thật khi chủ shop chưa đồng ý rõ ràng.** Trước khi làm, nói rõ sẽ đổi gì.
- **Sao lưu CSDL** trước khi chạy `schema.sql`. Gói chỉ thêm bảng `cskh_*`, không sửa bảng của Polome. Gỡ: bỏ dòng gắn router + các thẻ script, rồi (nếu muốn) xoá bảng `cskh_*`.
- **HTTPS trước khi bật chat và gọi lại trên web thật**: khách gửi SĐT, ảnh, nội dung đơn hàng qua mạng; trên HTTP ai cùng mạng wifi cũng đọc được.
- **Bí mật** (token Zalo/Telegram, khoá API chat, mật khẩu CSDL) để trong biến môi trường hoặc file env có quyền `600`, không ghi vào code hay repo, không in ra log. Gói không bao giờ trả khoá về trình duyệt.
- Chạy nhiều tiến trình (pm2 cluster) thì bộ giới hạn số lần trong bộ nhớ không đủ: truyền `limiter` dùng Redis/CSDL (cùng hàm `hit(key, max, windowMs)`).
- Đổi JS/CSS của gói thì tăng `?v=` để trình duyệt tải bản mới.
- Kiểm tra sau khi lên: `GET /api/cskh/config` trả JSON không có token; trang sản phẩm có khối đánh giá; `/admin/danh-gia` chỉ vào được khi đăng nhập admin; gửi 1 tin chat thử → Zalo/Telegram nhận báo; gửi 1 yêu cầu gọi lại thử rồi đặt "Rác".
- Tắt nhanh: bỏ thẻ `chat.js` / `goi-lai.js` khỏi layout (khách không thấy nữa, dữ liệu vẫn giữ), hoặc bỏ dòng gắn router.

## 5. Thông tin bí mật cần chủ shop cung cấp

Mọi biến đều **tuỳ chọn**: để trống thì web vẫn chạy, chỉ tính năng đó tắt. Danh sách đầy đủ trong `.env.example`.

| Biến môi trường | Dùng để làm gì | Lấy ở đâu (từng bước) | Bắt buộc hay tuỳ chọn | Để trống thì sao |
|---|---|---|---|---|
| `POLOME_CSKH_ZALO_BOT_TOKEN` | Zalo bot nhắn báo cho shop khi có đánh giá, chat, yêu cầu gọi lại mới (như shop cũ) | 1. Mở Zalo trên điện thoại, tìm **Bot Creator** (https://zalo.me/s/botcreator/). 2. Bấm tạo bot, đặt tên, ví dụ "Polome báo đơn". 3. Zalo nhắn lại một dãy dạng `211668...:IEUc...` – đó là token. 4. Gửi token cho người cài web qua kênh riêng (không dán vào nhóm chat chung). | Tuỳ chọn (nên có) | Không có tin báo Zalo; shop phải tự mở trang quản trị để xem |
| `POLOME_CSKH_ZALO_BOT_CHAT_ID` | Cho bot biết nhắn vào cuộc trò chuyện nào | 1. Trong Zalo, mở đúng con bot vừa tạo, **nhắn cho bot 1 tin bất kỳ** (bot chỉ nhắn lại người đã nhắn nó). 2. Người cài web chạy `node tools/lay-chat-id.mjs zalo` trên máy chủ, chép số in ra. | Tuỳ chọn (cần nếu có token) | Bot không biết gửi cho ai, coi như tắt |
| `POLOME_CSKH_TELEGRAM_BOT_TOKEN` | Kênh báo thay thế hoặc thêm, nếu shop dùng Telegram | 1. Mở Telegram, tìm **@BotFather**. 2. Gõ `/newbot`, đặt tên và tên đăng nhập kết thúc bằng `bot`. 3. BotFather gửi token dạng `123456:ABC...`. | Tuỳ chọn | Không báo qua Telegram |
| `POLOME_CSKH_TELEGRAM_CHAT_ID` | Cuộc trò chuyện Telegram nhận báo | 1. Nhắn cho bot 1 tin (hoặc thêm bot vào nhóm của shop rồi nhắn 1 tin trong nhóm). 2. Người cài web chạy `node tools/lay-chat-id.mjs telegram`. | Tuỳ chọn (cần nếu có token) | Không báo qua Telegram |
| `POLOME_CSKH_CHAT_API_KEY` | Khoá cho phần mềm chat của nhân viên (Pancake, CRM…) đọc và trả lời chat web | Người cài web tự tạo một chuỗi ngẫu nhiên dài (ví dụ `openssl rand -hex 32`) và đưa cho bên phần mềm chat. | Tuỳ chọn | Cổng `/api/cskh/ext` tắt; nhân viên trả lời ở trang quản trị như bình thường |
| `POLOME_CSKH_CHAT_WEBHOOK` | Địa chỉ https của phần mềm chat để web đẩy tin khách sang ngay | Bên phần mềm chat cung cấp (phải bắt đầu bằng `https://`). | Tuỳ chọn | Không đẩy tin sang phần mềm ngoài |
| `POLOME_CSKH_HOTLINE` | Số hotline hiện trong khung chat và hộp "Gọi lại" (**không bí mật**) | Chủ shop cho số (hiện đang là chỗ trống 0900 000 000). | Tuỳ chọn | Không hiện dòng "Gọi ngay" |
| `POLOME_CSKH_ZALO_LINK` | Link "Nhắn Zalo" trong khung chat (**không bí mật**) | Zalo → Cá nhân → mã QR → chia sẻ link, dạng `https://zalo.me/...` | Tuỳ chọn | Không hiện link Zalo |
| `POLOME_CSKH_NOTIFY_EMAIL` | Email nhận báo (**không bí mật**) | Chủ shop cho địa chỉ, ví dụ hộp thư của người trực shop. Cần Polome đã gửi được email (hook `sendEmail`). | Tuỳ chọn | Không báo qua email |
| `POLOME_CSKH_SHOP_NAME` | Tên shop trong khung chat, câu trả lời đánh giá (**không bí mật**) | – | Tuỳ chọn | Dùng "Polome" |
| `POLOME_CSKH_SITE_URL` | Địa chỉ web làm link trong tin báo (**không bí mật**) | Tên miền khi có, ví dụ `https://polome.vn` | Tuỳ chọn | Link trong tin báo là đường dẫn ngắn `/admin/...` |

Sau khi đặt biến và khởi động lại web: chạy `node tools/thu-bao-tin.mjs` để gửi 1 tin thử.

## 6. Chủ shop chưa quyết (đừng tự đoán, hỏi khi cần)

1. **Khách đã mua thì đánh giá hiện ngay** (như shop cũ) hay **duyệt hết** trước khi hiện? Đổi bằng `review.autoApproveVerified`.
2. "Đã mua" tính thế nào: mọi đơn trong lịch sử (shop cũ) hay chỉ đơn **đã giao**? Gói gợi ý: đơn không huỷ.
3. Tên hiện dưới đánh giá: chỉ tên gọi ("Mai"), hay thêm "Chị/Anh/Mẹ"? Shop cũ dùng "Mẹ + tên".
4. Giờ làm việc để tự trả lời chat và hẹn gọi lại: giữ 8:00–22:00 như shop cũ?
5. Câu chào, nút chọn nhanh, câu mẫu của nhân viên (đang để câu chung, sửa ở `chat` trong cấu hình).
6. Cho khách gửi **video** trong chat không (tốn dung lượng máy chủ; shop cũ có cho).
7. Kênh báo: Zalo bot, Telegram hay email? Ai trực nhận báo?
8. **Câu đồng ý** ở hộp "Gọi lại" (dữ liệu cá nhân): giữ một dòng chữ như hiện tại hay bắt khách tick ô đồng ý. Chính sách bảo mật của Polome cần thêm đoạn về chat, ảnh khách gửi và SĐT gọi lại. **Giữ dữ liệu bao lâu** (chat, SĐT gọi lại) rồi xoá? Gói chưa tự xoá.
9. Có dùng phần mềm chat ngoài (Pancake, CRM…) không.
10. Nhân viên nào được duyệt đánh giá, ai được chat, ai xem danh sách gọi lại (3 quyền riêng).

**Pháp lý (nêu rủi ro, không phải tư vấn luật):** số điện thoại, nội dung chat, ảnh khách gửi là dữ liệu cá nhân. Theo hướng của Luật Bảo vệ dữ liệu cá nhân 2026, nên xin đồng ý rõ cho từng mục đích và nói rõ thời gian lưu. Đánh giá phải là của khách thật: không tự viết đánh giá giả, không ẩn bài chê chỉ vì chê (rủi ro theo quy định về thương mại điện tử và quảng cáo gây nhầm lẫn). Nên hỏi luật sư trước khi chạy thật. Shop cũ không có văn bản riêng cho phần này; câu đồng ý trong gói là đề xuất mới.

## 7. Phụ thuộc gói khác

- Không bắt buộc gói nào. Cần từ Polome: tài khoản khách (đăng nhập SĐT + mật khẩu), phiên admin, bảng đơn hàng, chỗ lưu ảnh, gửi email (nếu dùng).
- Gói 01 (đối tác) dùng cùng mẫu cấu trúc; không có dữ liệu chung.
- Nếu có gói OTP / email riêng của Polome: dùng hàm gửi email đó cho hook `sendEmail`.
- Chưa làm (để sau nếu chủ shop cần): xoá hẳn và tự xoá dữ liệu cũ; xuất CSV; trả lời chat bằng ảnh từ phía nhân viên; báo khách qua email khi shop trả lời đánh giá; điểm sao trên thẻ sản phẩm ở trang danh mục (API `/api/cskh/reviews/summary` đã có, chưa gắn giao diện); SSE thay cho hỏi định kỳ.

## 8. Báo lại cho chủ shop khi xong

Gồm 4 ý:
- đã gắn gì, và ở file nào của Polome;
- kết quả `node --test` và kết quả thử tay (đánh giá, chat, gọi lại, trên điện thoại);
- những gì còn chờ chủ shop quyết (mục 6) và các biến cần chủ shop đưa (mục 5);
- đã đẩy lên web chưa, và cách tắt nhanh: bỏ thẻ `chat.js` / `goi-lai.js`, hoặc bỏ dòng gắn router.
