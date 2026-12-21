# Gói "Đánh giá – Chat – Gọi lại" (CSKH) cho Polome

Ba tính năng chăm sóc khách chuyển từ shop cũ Hương Chất Kids (HCK, bản code 20/10/2026), viết lại thành gói gắn vào Polome:

1. **Khách viết và xem đánh giá sản phẩm** – khối đánh giá trên trang sản phẩm, điểm trung bình, sao, ảnh, câu trả lời của shop, dữ liệu cho Google.
2. **Duyệt và trả lời đánh giá** – trang quản trị `/admin/danh-gia`.
3. **Chat với shop ngay trên web** – nút chat góc phải dưới, hộp thư cho nhân viên `/admin/chat`, báo shop qua Zalo bot / Telegram / email.
4. **Gọi lại cho tôi** – hộp chỉ cần số điện thoại, danh sách yêu cầu `/admin/goi-lai`.

Không có dependency (không `npm install`). Node 18 trở lên, ESM, không build.

---

## Dành cho chủ shop

### Gói này làm gì

- **Đánh giá:** khách phải đăng nhập mới viết được. Khách **đã mua** sản phẩm thì bài hiện ngay, có nhãn "Đã mua hàng". Khách **chưa mua** thì bài chờ shop duyệt. Mỗi khách 1 bài cho 1 sản phẩm; viết lại là sửa bài cũ. Shop cho hiện, ẩn, hoặc trả lời từng bài.
- **Điểm trên Google:** chỉ tính bài thật đang hiện. Sản phẩm chưa có bài nào thì không gửi điểm cho Google (không bao giờ có điểm giả).
- **Chat:** khách nhắn chữ, gửi ảnh/video, gửi sản phẩm đang hỏi, gửi đơn hàng (khi đã đăng nhập). Nhân viên trả lời ở trang quản trị, gửi câu mẫu, gửi sản phẩm hoặc "mời đặt hàng". Tin đầu tiên của mỗi lượt chat được báo qua Zalo bot (hoặc Telegram, email).
- **Gọi lại cho tôi:** khách chỉ nhập số điện thoại. Shop nhận báo ngay, xử lý ở danh sách có trạng thái: Mới, Đã gọi, Không nghe máy, Xong, Rác.

### Chạy thử trên máy (không đụng web thật)

```
cd modules/08-danh-gia-chat-goi-lai
node demo/server.mjs --reset
```

Mở `http://127.0.0.1:5205/demo`. Chọn người dùng giả, mở trang sản phẩm giả, thử viết đánh giá, chat, bấm "Gọi lại cho tôi". Trang quản trị: `/admin/danh-gia`, `/admin/chat`, `/admin/goi-lai`. Mọi dữ liệu là giả. Tin báo shop in ra cửa sổ dòng lệnh vì chưa cài khoá bot. Dừng bằng Ctrl+C.

### Quy tắc lấy từ HCK

| Quy tắc | HCK | Polome (gói này) |
|---|---|---|
| Ai được viết đánh giá | Khách đã đăng nhập | Như HCK |
| Khách đã mua | Hiện ngay + "Đã mua hàng" (dò tên sản phẩm trong lịch sử đơn) | Hiện ngay + "Đã mua hàng" (hook `hasPurchased` dò theo **mã sản phẩm**) |
| Khách chưa mua | Chờ duyệt | Như HCK |
| Số sao / nội dung | 1–5 sao, 10–1500 ký tự | Như HCK |
| Ảnh | Tối đa 4, thu nhỏ còn 1600px | Như HCK |
| Số bài | 1 bài / khách / sản phẩm, gửi lại = sửa | Như HCK, giữ câu trả lời của shop |
| Bài bị ẩn mà khách sửa | Về chờ duyệt | Như HCK |
| Giới hạn gửi | 15 lần / khách / giờ | Như HCK |
| Thứ tự hiện | Đã mua trước, có ảnh trước, mới trước | Như HCK |
| Tên hiện | "Mẹ + tên gọi", không có tên thì SĐT che | Tên gọi (tiền tố tuỳ chọn), không có tên thì SĐT che |
| Chat: tự trả lời | Tin đầu hoặc sau 30 phút im lặng, theo giờ 8:00–22:00 | Như HCK |
| Chat: báo shop | Zalo bot ở tin đầu / sau 30 phút | Zalo bot, Telegram, email, hook Polome |
| Chat: giới hạn | 40 tin / 10 phút / cuộc chat | Như HCK + 120 tin / 10 phút / máy |
| Chat: tệp | Ảnh/video ≤ 25MB, kiểm nội dung tệp | Như HCK; 15 tệp / cuộc chat, 40 tệp / máy trong 10 phút |
| Chat: hỏi tin mới | 5 giây khi mở, 60 giây khi đóng, dừng khi tab ẩn; nhân viên 8 giây | Như HCK |
| Chat: SĐT trong tin | Ghi lại cho nhân viên gọi | Như HCK, điền vào cuộc chat |
| Chat: phần mềm ngoài | `chatApi` + `CHAT_WEBHOOK` | `/api/cskh/ext/*` + webhook, khoá gửi ở header |
| Gọi lại: dữ liệu | Chỉ SĐT, kèm sản phẩm đang xem | Như HCK + trang đang xem + phiên bản câu đồng ý |
| Gọi lại: giới hạn | 8 / số / 10 phút, 150 / 10 phút toàn shop | Như HCK + 10 / máy / 10 phút |
| Gọi lại: báo shop | Email + Zalo bot | Zalo bot, Telegram, email, hook Polome |

**Khác HCK (chặt hơn):** mã cuộc chat do máy chủ tạo; cuộc chat đã gắn tài khoản thì chỉ tài khoản đó đọc được; ảnh đánh giá chỉ nhận ảnh chính khách vừa tải lên (không nhận link tuỳ ý); câu "trả lời tự động" của nút chọn nhanh do máy chủ soạn (HCK để trình duyệt gửi lên); gửi trùng "Gọi lại" khi yêu cầu cũ chưa xử lý (30 phút) không tạo dòng mới và không báo lại.

---

## Dành cho dev Polome

### Các file

```
server/
  index.js            cửa vào: createCskh({ store, config, secrets, hooks }) → { service, router(), renderReviewBlock(), aggregateRating() }
  config.js           cấu hình mặc định (số liệu HCK), nhãn, PERMS, configFromEnv(), secretsFromEnv()
  reviews.js          luật đánh giá (thuần): kiểm tra, tên công khai, trạng thái, thứ tự, điểm, JSON-LD
  chat.js             luật chat (thuần): mã cuộc chat, tự trả lời, đếm chưa đọc, mô tả đính kèm
  callback.js         luật gọi lại (thuần)
  upload.js           nhận diện tệp theo nội dung (thuần)
  ratelimit.js        giới hạn số lần trong bộ nhớ (1 tiến trình)
  notify.js           báo shop: Zalo bot, Telegram, email, hook; webhook chat
  service.js          ghép nghiệp vụ + tải tệp + số việc chờ
  service-reviews.js  service-chat.js  service-callback.js
  render.js           HTML khối đánh giá render sẵn phía máy chủ
  routes.js           bảng route không phụ thuộc framework
  express-router.js   gắn vào Express (Polome truyền `express` vào)
  store-json.js       kho JSON – CHỈ cho bản thử / kiểm thử
  schema.sql          bảng PostgreSQL (ghi chú MySQL)
public/
  cskh.css            giao diện khách (đánh giá, chat, gọi lại)
  danh-gia.js         khối đánh giá + form viết
  chat.js             khung chat
  goi-lai.js          hộp "Gọi lại cho tôi"
  admin-cskh.html|css, admin-core.js, admin-danh-gia.js, admin-chat.js, admin-goi-lai.js
demo/   server.mjs (node:http, cổng 5205), data.mjs (dữ liệu giả), pages.mjs
test/   rules.test.mjs, service.test.mjs, express-router.test.mjs
tools/  lay-chat-id.mjs (lấy mã cuộc trò chuyện của Zalo / Telegram bot), thu-bao-tin.mjs (gửi 1 tin báo thử)
.env.example
```

### Hook

**Khi khởi tạo** `createCskh({ hooks })`:

| Hook | Bắt buộc | Trả về | Dùng để |
|---|---|---|---|
| `listProducts()` | Nên có | `[{id, name, slug, price, image, hidden}]` | Kiểm sản phẩm có thật, tên sản phẩm, bảng chọn sản phẩm trong chat. Gói nhớ 60 giây. |
| `hasPurchased({ user, productId })` | Nên có | `boolean` | Nhãn "Đã mua hàng" + duyệt ngay. Thiếu hook → mọi bài chờ duyệt. Gợi ý: có đơn **không huỷ** của tài khoản (hoặc cùng SĐT) chứa sản phẩm. HCK tính mọi đơn trong lịch sử. |
| `saveUpload({ buffer, ext, mime, kind, purpose })` | Nên có | `{ url }` | Lưu ảnh/video (đĩa, S3…). Gói đã kiểm nội dung tệp. Thiếu hook → tắt ảnh. Phục vụ tệp với `X-Content-Type-Options: nosniff`. |
| `listMyOrders(user)` | Tuỳ chọn | `[{code, total, status, date, summary}]` | Khách gửi đơn vào chat. Thiếu hook → ẩn nút "Đơn hàng". |
| `findOrder(code, phone)` | Tuỳ chọn | như trên hoặc `null` | Khách chưa đăng nhập gửi đơn: đúng cả mã và SĐT. |
| `quoteCart({items, coupon}, user)` | Tuỳ chọn | `{lines:[{name,variant,qty,price,image,url}], discount, total}` | Khách gửi giỏ hàng vào chat, giá tính ở máy chủ. |
| `productUrl(product)` | Tuỳ chọn | `string` | Mặc định `/san-pham/<slug>`. |
| `sendEmail({ to, subject, text })` | Tuỳ chọn | – | Báo shop qua email (cần `POLOME_CSKH_NOTIFY_EMAIL`). |
| `notifyShop({ kind, title, text, link })` | Tuỳ chọn | – | Kênh báo riêng của Polome (nếu có). |

**Khi gắn router** `cskh.router({ express, hooks })`:

| Hook | Bắt buộc | Ghi chú |
|---|---|---|
| `getCurrentUser(req)` | Có | `{id, phone, name, blocked?}` hoặc `null` – tài khoản khách |
| `isAdmin(req)` | Có | đang đăng nhập quản trị |
| `can(req, perm)` | Tuỳ chọn | `cskh.review` · `cskh.chat` · `cskh.callback`; mặc định = `isAdmin` |
| `adminName(req)` | Tuỳ chọn | tên nhân viên hiện dưới tin trả lời |
| `clientIp(req)` | Tuỳ chọn | IP thật sau nginx; mặc định `req.ip` (nhớ `app.set('trust proxy', 1)`) |

### Gắn vào Polome

```js
import express from 'express';
import { createCskh, configFromEnv, secretsFromEnv } from './modules/08-danh-gia-chat-goi-lai/server/index.js';
import { createPgStore } from './cskh-store-pg.js';   // dev viết, cùng hàm với store-json.js

const cskh = createCskh({
  store: createPgStore(pool),
  config: { ...configFromEnv(process.env) },           // chỉnh thêm: { review: { namePrefix: '' }, hours: { open: 8, close: 22 } }
  secrets: secretsFromEnv(process.env),
  hooks: { listProducts, hasPurchased, saveUpload, listMyOrders, sendEmail },
});
app.use(cskh.router({ express, hooks: { getCurrentUser, isAdmin, can, adminName } }));   // trước route 404

// Trang /san-pham/:slug (render phía máy chủ), dưới mô tả:
const block = await cskh.renderReviewBlock({ id: p.id, name: p.name, url: canonicalUrl, image: p.image });
// Polome đã có JSON-LD Product riêng → renderReviewBlock(p, { withJsonLd: false }) và gộp:
//   const agg = await cskh.aggregateRating(p); if (agg) productLd.aggregateRating = agg;
```

Layout chung, trước `</body>`:

```html
<link rel="stylesheet" href="/cskh/assets/cskh.css?v=1">
<script src="/cskh/assets/chat.js?v=1" defer data-user="1 khi khách đang đăng nhập, để trống khi chưa"></script>
<script src="/cskh/assets/goi-lai.js?v=1" defer></script>
<!-- chỉ trang sản phẩm: -->
<script src="/cskh/assets/danh-gia.js?v=1" defer></script>
```

Nút "Gọi lại cho tôi" ở bất kỳ đâu: `<button data-cskh-goi-lai="MÃ_SP" data-cskh-name="Tên SP">Gọi lại cho tôi</button>`. Nút mở chat: `<button data-cskh-chat data-cskh-chat-text="Câu gõ sẵn">Chat với shop</button>`.

### API (tiền tố `/api/cskh`)

| Method | Đường dẫn | Quyền | Việc |
|---|---|---|---|
| GET | `/config` | công khai | cấu hình cho trình duyệt (không có khoá bí mật) |
| GET | `/reviews?productId=` | công khai | điểm, đếm sao, danh sách, `mine`, `loggedIn` |
| GET | `/reviews/summary?ids=a,b` | công khai | điểm nhiều sản phẩm (thẻ sản phẩm) |
| POST | `/reviews` | khách đăng nhập | `{productId, stars, text, name?, photos:[uploadId]}` |
| POST | `/upload?for=review\|chat&s=` | khách | thân là tệp, `Content-Type: application/octet-stream` → `{id, url, kind}` |
| GET | `/products?q=` | công khai | sản phẩm cho bảng chọn trong chat |
| POST | `/chat/start` | công khai | lấy mã cuộc chat `s` (trước khi gửi ảnh) |
| POST | `/chat/send` | công khai | `{s?, text?, topic?, attach?, page?}` → `{s, messages}` |
| GET | `/chat/poll?s=&after=` | công khai | tin sau mã `after`, `unread`, `inHours` |
| POST | `/chat/read` | công khai | `{s, upTo}` |
| POST | `/chat/orders` | khách | `{items, coupon, orders:[{code,phone}]}` → `{cart, list}` cho bảng chọn đơn |
| GET | `/chat/my-orders` | khách đăng nhập | đơn để gửi vào chat |
| POST | `/callback` | công khai | `{phone, productId?, page?}` |
| GET | `/admin/summary` | admin | số việc chờ, quyền, câu mẫu, kênh báo đang bật |
| GET/POST | `/admin/reviews`, `/admin/reviews/:id` | `cskh.review` | danh sách; `{action: approve\|hide\|pending, reply?}` |
| GET | `/admin/chats`, `/admin/chats/:id?after=` | `cskh.chat` | danh sách; mở (đánh dấu đã đọc) |
| POST | `/admin/chats/:id/reply` | `cskh.chat` | `{text, attach?: {type:'product', id, invite}}` |
| GET | `/admin/products?q=` | `cskh.chat` | bảng chọn sản phẩm của nhân viên |
| GET/POST | `/admin/callbacks`, `/admin/callbacks/:id` | `cskh.callback` | danh sách; `{status?, note?}` |
| GET | `/admin/log` | admin | nhật ký 200 dòng |
| GET | `/ext/chats`, `/ext/chats/:id` | header `X-Api-Key` | phần mềm chat ngoài (như HCK `chatApi ds/xem`) |
| POST | `/ext/chats/:id/reply` | header `X-Api-Key` | `{text, staff?, attach?}` (như HCK `traLoi`) |

Mọi lệnh POST chỉ nhận `application/json` (tải tệp: `application/octet-stream`) → trình duyệt không gửi chéo trang được nếu không qua CORS (chặn CSRF cơ bản). Không mở CORS cho `/api/cskh`. Bị giới hạn → HTTP 429.

Webhook (khi đặt `POLOME_CSKH_CHAT_WEBHOOK`, chỉ https): mỗi tin của khách POST `{ event: 'new_message', conversation, message }`.

### Bảng dữ liệu

Xem `server/schema.sql`: `cskh_reviews`, `cskh_uploads`, `cskh_conversations`, `cskh_messages`, `cskh_callbacks`, `cskh_log`. Kho thật phải có **đúng các hàm** của `server/store-json.js` (async, cùng tên, cùng kiểu trả). `insertMessage` trả lại tin kèm `id` tăng dần. `withLock(fn)` = transaction.

### Cấu hình (`config`, ghép vào `DEFAULT_CONFIG` trong `server/config.js`)

`shopName`, `hotline`, `zaloLink`, `notifyEmail`, `siteUrl`, `hours {open, close}`, `review {minChars, maxChars, maxPhotos, autoApproveVerified, perUserPerHour, namePrefix}`, `chat {greeting, autoReplyOpen, autoReplyClosed, quickTopics, staffTemplates, gapMinutes, perSession10m, perIp10m, poll…}`, `callback {perPhone10m, global10m, perIp10m, dedupeMinutes, consentText, consentVersion}`, `upload {maxImageBytes, maxVideoBytes, allowVideoInChat, perOwner10m, perIp10m}`. Đổi `consentText` thì tăng `consentVersion`.

### Chạy bản thử và kiểm thử

```
node --test                      # 26 bài
node demo/server.mjs --reset     # http://127.0.0.1:5205/demo
```

Bản thử chạy được khi **không** đặt biến môi trường nào.

### Giới hạn và việc dev còn phải làm

- `express-router.js` chỉ được thử với "express giả" trong `test/express-router.test.mjs`; chưa chạy với Express thật.
- Bộ giới hạn số lần và kho JSON chỉ đúng với **1 tiến trình**. Chạy pm2 cluster thì truyền `limiter` dùng Redis/CSDL.
- Đọc tin chat bằng hỏi định kỳ (không WebSocket, không SSE): đơn giản, chạy tốt sau nginx. Hơn ~200 khách mở khung chat cùng lúc thì cân nhắc SSE.
- Chưa có xoá hẳn đánh giá / cuộc chat (chỉ ẩn). Chưa có tự xoá dữ liệu cũ (xem CLAUDE.md mục 6).
- Màu nút dùng `#C0431F` (đậm hơn `--primary` `#E8552B`) vì chữ trắng trên `#E8552B` chỉ đạt 3,6:1, dưới mức WCAG AA 4,5:1.
