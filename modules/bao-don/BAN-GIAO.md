# Bàn giao: gói "Báo đơn mới" cho Polome

Đọc file này trước, rồi `README.md` (chi tiết file, API, dạng dữ liệu đơn, hàng đợi). Gói nằm trong `modules/15-bao-don-moi/`, không có dependency, Node 18+ ESM.

## 1. Bối cảnh

- Polome (http://160.250.4.124) là shop mới của cùng chủ với shop cũ Hương Chất Kids (HCK). Chúng tôi **không có code Polome**; gói này là gói "thả vào", Claude bên máy Polome nối vào.
- Shop cũ báo đơn trong `doPost()` của `tools/apps-script.gs`: mỗi đơn, mua nhanh, yêu cầu gọi lại → email (`MailApp`) + Zalo bot (`zaloBotGuiTin`); đổi trạng thái → `'🔄 Đơn ' + mã + ': ' + cũ + ' → ' + mới`. Lấy mã chat bằng `zaloBotLayChatId()` (`getUpdates`, HTTP 408 = chưa có tin mới). Gửi 1 lần, lỗi thì chỉ ghi `Logger` → **mất tin**.
- Gói `08-danh-gia-chat-goi-lai` đã có bộ gửi Zalo / Telegram (`server/notify.js`) với biến `POLOME_CSKH_*`. Gói này **dùng lại đúng ý nghĩa và dạng** các biến đó để chủ shop chỉ cần 1 bot.

## 2. Gói làm gì

- `notifyNewOrder(order)`: Polome gọi ngay sau khi lưu đơn (cả mua nhanh và yêu cầu gọi lại). Soạn tin theo bố cục HCK (mã đơn, khách + SĐT đủ hoặc che, địa chỉ, từng món có phân loại / số lượng / giá, quà tặng, tạm tính / giảm / ship, tổng + cách thanh toán, cách giao, ghi chú, nguồn / đối tác, link quản trị) rồi xếp hàng cho mỗi kênh đang bật.
- `notifyStatusChange({code, from, to, ...})`: báo khi đơn đổi sang trạng thái chủ shop chọn (mặc định Đã huỷ, Yêu cầu hoàn hàng, Đã hoàn hàng).
- Tổng kết cuối ngày lúc giờ chủ shop chọn (mặc định 21:00 giờ Việt Nam): số đơn theo loại, doanh thu tạm tính trừ đơn huỷ, đơn huỷ, 5 món bán chạy.
- Độ tin cậy: hàng đợi, thử lại có giãn cách (30 giây → 3 giờ, 7 lần), chống trùng theo mã đơn, tôn trọng giới hạn tốc độ của bot (429 / `retry_after`), không bao giờ làm hỏng việc đặt hàng, mục **Tin lỗi** để thử lại hoặc xoá.
- Trang `/admin/bao-don`: tình trạng từng kênh, nút **Gửi thử** từng kênh, nút **Lấy mã chat** cho Zalo / Telegram, bật/tắt kênh, che SĐT theo kênh, chọn loại yêu cầu và trạng thái cần báo, giờ tổng kết, tin lỗi / đang chờ / đã gửi.

## 3. Việc cần làm, theo thứ tự

**Bước 0 – Khảo sát code Polome, chưa sửa gì.** Tìm và ghi lại:
- framework (Express hay khác; khác thì viết adapter từ `server/routes.js` theo mẫu `express-router.js`), loại CSDL;
- chỗ lưu đơn trong `POST /api/orders`, chỗ lưu **mua nhanh** và **yêu cầu gọi lại** (gói 05, gói 08 có thể đã thêm), và **mọi** chỗ đổi trạng thái đơn (gói 10 admin đơn hàng);
- Polome đã gửi được email chưa (hàm nào, SMTP nào); gói 06 / 08 đã được nối chưa và đã đặt biến `POLOME_CSKH_*` chưa;
- tên các trạng thái đơn của Polome; đường dẫn trang chi tiết đơn trong admin;
- chạy 1 hay nhiều tiến trình (PM2 cluster?).

Báo chủ shop kết quả trong 5–7 dòng trước khi sửa.

**Bước 1 – Kho dữ liệu thật.** Chạy `server/schema.sql` (ghi chú MySQL trong file). Viết `store-postgres.js` có **đúng các hàm** của `server/store-json.js` (cùng tên, async, cùng kiểu trả về). `withLock(fn)` = transaction có khoá. Không dùng `store-json.js` trên web thật.

**Bước 2 – Khởi tạo, gắn router, bật máy nền.** Theo README mục "Gắn vào Polome":
- `createBaoDon({ store, env: process.env, config: { adminOrderPath: '<đường dẫn trang đơn>/{code}' }, hooks: { sendEmail, notifyShop?, listOrdersBetween? } })`;
- `app.use(bd.router({ express, hooks: { isAdmin, can?, adminName? } }))` trước route 404;
- `bd.start()` **chỉ ở 1 tiến trình** (PM2 cluster: dùng biến `NODE_APP_INSTANCE === '0'` hoặc cron riêng; xem ghi chú nhiều tiến trình trong `schema.sql`).
- `sendEmail`: dùng chung 1 hàm gửi mail cho mọi gói. Gói 06 có SMTP (`06-otp-tai-khoan/server/smtp.js`): bọc nó thành `sendEmail({to, subject, text})` ở phía Polome rồi truyền vào, **đừng chép** SMTP sang gói này.

**Bước 3 – Gọi hook ở đúng chỗ (quan trọng nhất).**
- Sau khi **lưu xong** đơn / mua nhanh / yêu cầu gọi lại: `bd.notifyNewOrder(order)` với dạng dữ liệu trong README. Không cần `await`; hàm không bao giờ ném lỗi.
- Ở **mọi** chỗ đổi trạng thái: `bd.notifyStatusChange({ code, from, to, by, reason, total })`. Nếu mã trạng thái của Polome khác `STATUS_LABEL` thì truyền `config.statusLabels = { 'ma_polome': 'Nhãn tiếng Việt' }`.
- Đơn bị chặn vì spam (giới hạn 8 đơn / số / 10 phút như shop cũ) thì **không** gọi.

**Bước 4 – Menu admin.** Thêm mục "Báo đơn mới" → `/admin/bao-don` vào menu quản trị.

**Bước 5 – Kiểm thử.** `node --test` trong thư mục gói phải đạt 31/31. Chạy test sẵn có của Polome. Trên máy local: đặt 1 đơn giả, 1 mua nhanh, 1 gọi lại → thấy tin; huỷ đơn → thấy tin huỷ; tắt mạng / đặt sai token → tin vào "Tin lỗi", sửa lại rồi "Thử lại".

## 4. Lưu ý khi đẩy lên web thật

- **Không deploy, không push, không chạy migration trên máy chủ thật khi chủ shop chưa đồng ý rõ ràng.** Nói trước sẽ đổi gì.
- **Sao lưu CSDL** trước khi chạy `schema.sql`. Gói chỉ thêm bảng `bd_*`, không sửa bảng đơn của Polome. Gỡ bỏ: bỏ các dòng gọi hook + router + `bd.start()`, xoá bảng `bd_*`. Việc đặt hàng không phụ thuộc gói này nên gỡ không ảnh hưởng đơn.
- Token và chat id để trong biến môi trường (file env của PM2 / systemd), **không** ghi vào code, repo hay log. Đặt xong phải khởi động lại web.
- Nếu shop cũ (HCK) vẫn chạy và dùng **chung bot Zalo** thì tin hai shop vào chung 1 cuộc trò chuyện: nên tạo bot mới cho Polome.
- Kiểm tra sau khi lên: `/admin/bao-don` chỉ vào được khi đăng nhập admin; bấm "Gửi thử" từng kênh; đặt 1 đơn thử rồi huỷ; trang không lộ token (chat id chỉ hiện 4 số cuối).
- Trang quản trị chứa tên, SĐT, địa chỉ khách trong nội dung tin: chỉ cấp quyền `baodon.manage` cho người cần.

## 5. Thông tin bí mật cần chủ shop cung cấp

**Dùng chung bot với gói 08 hay đặt riêng?** Gói đọc theo thứ tự cho từng kênh (Zalo, Telegram riêng rẽ):
1. Có `POLOME_BD_..._TOKEN` → dùng **bot riêng** cho báo đơn, chat id lấy từ `POLOME_BD_..._CHAT_ID` (không lấy chat id của gói 08 vì chat id gắn với bot).
2. Không có token BD nhưng có `POLOME_CSKH_..._TOKEN` → **dùng chung bot của gói 08**. Chat id: `POLOME_BD_..._CHAT_ID` nếu có (vd nhóm "Đơn hàng" riêng), không thì `POLOME_CSKH_..._CHAT_ID`.
3. Không có token nào → kênh tắt.

**Khuyên dùng:** 1 bot cho cả shop. Đã đặt `POLOME_CSKH_*` cho gói 08 thì **không cần đặt gì thêm** cho Zalo / Telegram. Trang `/admin/bao-don` hiện rõ kênh đang lấy khoá từ đâu.

| Biến môi trường | Dùng để làm gì | Lấy ở đâu (từng bước) | Bắt buộc hay tuỳ chọn | Để trống thì sao |
|---|---|---|---|---|
| `POLOME_BD_ZALO_BOT_TOKEN` (bí mật) | Bot Zalo riêng nhắn báo đơn | 1. Mở Zalo trên điện thoại, tìm **Bot Creator** (https://zalo.me/s/botcreator/). 2. Bấm tạo bot, đặt tên, vd "Polome báo đơn". 3. Zalo nhắn lại một dãy dạng `211668...:IEUc...` – đó là token. 4. Gửi token cho người cài web qua kênh riêng (không dán vào nhóm chat chung). | Tuỳ chọn | Dùng bot của gói 08 (`POLOME_CSKH_ZALO_BOT_TOKEN`); cũng không có thì không báo qua Zalo |
| `POLOME_BD_ZALO_BOT_CHAT_ID` (bí mật) | Cuộc trò chuyện Zalo nhận báo đơn | 1. Mở đúng con bot trong Zalo, **nhắn cho bot 1 tin bất kỳ** (bot chỉ nhắn lại người đã nhắn nó). 2. Vào `/admin/bao-don` → thẻ Zalo → **Lấy mã chat** (lần đầu có thể báo "chưa có tin mới", bấm lại). 3. Bấm **Chép**, gửi mã cho người cài web. | Cần nếu có token | Dùng `POLOME_CSKH_ZALO_BOT_CHAT_ID` (khi dùng chung bot); không có thì Zalo tắt |
| `POLOME_BD_TELEGRAM_BOT_TOKEN` (bí mật) | Bot Telegram riêng (thêm hoặc thay Zalo) | 1. Mở Telegram, tìm **@BotFather**. 2. Gõ `/newbot`, đặt tên và tên đăng nhập kết thúc bằng `bot`. 3. BotFather gửi token dạng `123456:ABC...`. | Tuỳ chọn | Dùng `POLOME_CSKH_TELEGRAM_BOT_TOKEN`; cũng không có thì không báo qua Telegram |
| `POLOME_BD_TELEGRAM_CHAT_ID` (bí mật) | Cuộc trò chuyện hoặc nhóm Telegram nhận báo | 1. Nhắn cho bot 1 tin, hoặc thêm bot vào nhóm của shop rồi nhắn 1 tin trong nhóm. 2. `/admin/bao-don` → thẻ Telegram → **Lấy mã chat** → **Chép**. Mã nhóm bắt đầu bằng dấu `-`. | Cần nếu có token | Dùng `POLOME_CSKH_TELEGRAM_CHAT_ID` (khi dùng chung bot) |
| `POLOME_BD_NOTIFY_EMAIL` (**không bí mật**) | Email nhận báo đơn | Email chủ shop hay đọc | Tuỳ chọn | Dùng `POLOME_CSKH_NOTIFY_EMAIL`; không có thì không báo qua email |
| `POLOME_BD_SITE_URL` (**không bí mật**) | Ghép link "Xem đơn" trong tin | Địa chỉ web, vd `https://polome.vn` | Nên có | Dùng `POLOME_CSKH_SITE_URL`; không có thì tin không có link |
| `POLOME_BD_ADMIN_ORDER_PATH` (**không bí mật**) | Đường dẫn trang chi tiết đơn trong admin Polome | Người cài web điền theo code Polome, vd `/admin/don-hang/{code}` | Nên có | Dùng `/admin/don-hang/{code}` (có thể sai đường dẫn) |
| `POLOME_BD_SHOP_NAME` (**không bí mật**) | Tên shop trong tiêu đề email, tổng kết | – | Tuỳ chọn | "Polome" |
| `POLOME_BD_DAILY_HOUR` (**không bí mật**) | Giờ gửi tổng kết ngày (0–23, giờ VN) | Chủ shop chọn; sửa được ở `/admin/bao-don` | Tuỳ chọn | 21 giờ |

Email gửi qua hàm `sendEmail` của Polome (SMTP gói 06), gói này không cần mật khẩu SMTP riêng.

## 6. Chủ shop chưa quyết (đừng tự đoán, hỏi khi cần)

1. **Hiện đủ SĐT hay che bớt** trong tin báo? Mặc định: Zalo và email hiện đủ (như shop cũ), Telegram che `09****78` vì máy chủ Telegram ở nước ngoài. Tin còn có tên và địa chỉ khách. Theo Luật Bảo vệ dữ liệu cá nhân 2026, gửi dữ liệu khách qua dịch vụ nước ngoài có thể là chuyển dữ liệu ra nước ngoài, cần nêu trong chính sách quyền riêng tư. Đây không phải tư vấn luật, nên hỏi luật sư.
2. **Báo những trạng thái nào?** Shop cũ báo **mọi** lần đổi trạng thái. Gói mặc định chỉ báo Đã huỷ, Yêu cầu hoàn hàng, Đã hoàn hàng (đổi được ở `/admin/bao-don`).
3. **Giờ tổng kết** (mặc định 21:00) và có gửi ngày không có đơn không.
4. **Một bot hay hai bot** (CSKH và báo đơn tách nhau)? Một nhóm Zalo/Telegram cho cả shop hay riêng nhóm "Đơn hàng"?
5. Có dùng chung bot với shop cũ HCK không (khuyên **không**).

**Chưa làm (ngoài phạm vi hoặc chờ quyết):**
- Email xác nhận đơn **cho khách** (`guiEmailXacNhan` của shop cũ) – không thuộc gói này.
- Zalo OA / ZNS (tốn phí, shop cũ đã tắt) – không làm.
- Tin có ảnh (`sendPhoto`), nút bấm trong tin, trả lời tin từ Zalo / Telegram – không làm.
- Chưa có bài kiểm thử cho `express-router.js` với Express thật (không cài được Express ở đây).
- Tổng kết ngày bỏ lỡ nếu máy chủ tắt từ trước giờ hẹn tới hết ngày (không gửi bù ngày hôm trước).

## 7. Phụ thuộc gói khác

- **Không phụ thuộc cứng gói nào.**
- `08-danh-gia-chat-goi-lai`: dùng chung bot qua biến `POLOME_CSKH_*` (mục 5). Gói 08 báo đánh giá / chat / **gọi lại** của nó; nếu yêu cầu gọi lại đi qua gói 08 thì chọn **một** chỗ báo: hoặc tắt loại "Yêu cầu gọi lại" ở `/admin/bao-don`, hoặc không gọi `notifyNewOrder` cho yêu cầu đó, để khỏi nhận 2 tin.
- `06-otp-tai-khoan`: cung cấp SMTP; Polome bọc thành `sendEmail` dùng chung.
- `05-mua-nhanh-vietqr`: chỗ tạo đơn mua nhanh phải gọi `notifyNewOrder({ type: 'quick', ... })`.
- `10-admin-don-hang-thong-ke`: chỗ đổi trạng thái đơn phải gọi `notifyStatusChange`. Có thể cung cấp `listOrdersBetween` cho tổng kết ngày.
- `01-doi-tac-affiliate`: mã đối tác của đơn → trường `affiliate` trong tin.

## 8. Báo lại cho chủ shop khi xong

Trả lời ngắn: đã nối ở những chỗ nào (đơn, mua nhanh, gọi lại, đổi trạng thái), kênh nào đã gửi thử được, đang dùng chung bot gói 08 hay bot riêng, giờ tổng kết, và các câu hỏi ở mục 6 còn chờ chủ shop trả lời.
