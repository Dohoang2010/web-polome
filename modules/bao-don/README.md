# Gói “Báo đơn mới” cho Polome

Có đơn mới, mua nhanh hay yêu cầu gọi lại thì shop nhận tin ngay qua **Zalo bot**, **Telegram bot**, **email** hoặc hook riêng của Polome. Gói cũng báo khi đơn đổi sang trạng thái chủ shop chọn (vd “Đã huỷ”) và gửi **tổng kết cuối ngày**.

Chuyển từ shop cũ (Hương Chất Kids, `tools/apps-script.gs`: `doPost`, `zaloBotGuiTin`, `zaloBotLayChatId`, `apiDoiTrangThai`). Shop cũ gửi 1 lần, lỗi thì mất tin. Gói này thêm hàng đợi, thử lại, chống trùng và mục “Tin lỗi”.

Không có dependency. Node 18+, ESM, không cần build.

## Chạy thử và kiểm thử

```bash
node --test                      # 31 bài kiểm thử, không cần mạng, không cần khoá
node demo/server.mjs             # http://127.0.0.1:5212/demo  ·  quản trị: http://127.0.0.1:5212/admin/bao-don
node demo/server.mjs --reset     # xoá dữ liệu thử
node demo/server.mjs --real      # dùng bot THẬT theo biến môi trường (chỉ để thử bot trên máy)
node tools/thu-kenh.mjs [gui|chat-id] [zalo|telegram]   # thử kênh trên máy chủ, không cần trình duyệt
```

Bản thử dùng bot giả (`demo/fake-bots.mjs`): không gọi mạng, có nút giả lập lỗi 503 / 429 / 401 / mất mạng để xem thử lại và “Tin lỗi”. Dữ liệu ghi ở `demo/.du-lieu-demo.json`.

## Các file

| File | Việc |
|---|---|
| `server/index.js` | Cửa vào: `createBaoDon({ store, env, config, hooks })` → `{ notifyNewOrder, notifyStatusChange, router, start, stop, service }` |
| `server/config.js` | Cấu hình mặc định, đọc biến môi trường (`POLOME_BD_*`, dự phòng `POLOME_CSKH_*`) |
| `server/format.js` | Soạn tin (thuần logic): đơn, đổi trạng thái, tổng kết ngày, che SĐT, giờ Việt Nam |
| `server/queue.js` | Luật hàng đợi (thuần logic): đọc phản hồi bot, giãn cách thử lại, khoá chống trùng, xoá token khỏi chuỗi lỗi |
| `server/channels.js` | Gửi qua Zalo bot / Telegram / `sendEmail` / `notifyShop`; lấy mã chat (`getUpdates`) |
| `server/service.js` | Nghiệp vụ: xếp hàng, máy gửi nền (`tick`), tổng kết ngày (`runScheduled`), trang quản trị |
| `server/routes.js` | Bảng API không phụ thuộc framework |
| `server/express-router.js` | Gắn vào Express của Polome (truyền `express` vào) |
| `server/store-json.js` | Kho JSON cho bản thử / kiểm thử. Bản thật: viết kho PostgreSQL cùng tên hàm |
| `server/schema.sql` | Bảng PostgreSQL (ghi chú MySQL), cách chạy nhiều tiến trình |
| `public/admin-bao-don.*` | Trang `/admin/bao-don` |
| `demo/*` | Bản chạy thử: máy chủ `node:http`, bot giả, đơn giả |
| `tools/thu-kenh.mjs` | Thử kênh / lấy mã chat bằng dòng lệnh |
| `test/*.test.mjs` | Kiểm thử `node --test` |

## Gắn vào Polome

```js
import express from 'express';
import { createBaoDon } from './modules/15-bao-don-moi/server/index.js';
import { createPgStore } from './store-bao-don-postgres.js';   // dev viết theo schema.sql

const bd = createBaoDon({
  store: createPgStore(pool),
  env: process.env,
  config: { adminOrderPath: '/admin/orders/{code}' },          // đúng đường dẫn trang đơn của Polome
  hooks: {
    sendEmail: ({ to, subject, text }) => mailer.send({ to, subject, text }),   // hàm gửi mail chung (SMTP gói 06)
    notifyShop: async ({ kind, title, text, link }) => {},                         // tuỳ chọn
    listOrdersBetween: async ({ from, to }) => db.ordersBetween(from, to),         // tuỳ chọn, cho tổng kết ngày
  },
});
app.use(bd.router({ express, hooks: { isAdmin, can, adminName } }));
bd.start();   // CHỈ ở 1 tiến trình

// Ngay sau khi LƯU đơn (cả mua nhanh và yêu cầu gọi lại). Không cần await, không bao giờ ném lỗi.
bd.notifyNewOrder(toBaoDonOrder(savedOrder));
// Mỗi khi đổi trạng thái đơn:
bd.notifyStatusChange({ code, from: oldStatus, to: newStatus, by: adminName, reason, total });
```

### Hook của Polome

| Hook | Bắt buộc | Dùng để |
|---|---|---|
| `isAdmin(req)` | Có | Chặn `/admin/bao-don` và API |
| `can(req, 'baodon.manage')` | Không | Phân quyền riêng; không có thì dùng `isAdmin` |
| `adminName(req)` | Không | Tên người bấm “Gửi thử” |
| `sendEmail({to, subject, text})` | Không | Kênh email. Cùng chữ ký với gói 06 / 08 / 01. Gói 06 có sẵn SMTP (`06-otp-tai-khoan/server/smtp.js`): Polome nên làm 1 hàm gửi mail chung rồi truyền cho mọi gói, đừng chép SMTP vào đây |
| `notifyShop({kind, title, text, link})` | Không | Chuông báo trong trang quản trị Polome (nếu có). Cùng chữ ký với gói 08 |
| `listOrdersBetween({from, to})` | Không | Tổng kết ngày lấy đơn thật từ Polome. Không có thì gói dùng tóm tắt tự giữ (không có SĐT, tên, địa chỉ) |

## Dạng dữ liệu đơn (`notifyNewOrder(order)`)

Dev chuyển đơn của Polome sang dạng này. Trường nào không có thì bỏ, tin tự bỏ dòng đó.

```js
{
  code: 'PL2612010001',          // BẮT BUỘC để chống trùng (yêu cầu gọi lại không có mã thì gói tự băm SĐT + 10 phút)
  type: 'order' | 'quick' | 'callback',   // đặt hàng | mua nhanh | yêu cầu gọi lại
  createdAt: '2026-12-01T03:15:00Z',
  customer: { name, phone, address, email },
  items: [{ name, short?, variant?, qty, price }],      // price = giá 1 món, đồng
  gifts: [{ name, qty }],        // hoặc kiểu shop cũ: qua: { soQua, ten, moTa }
  subtotal, discount, coupon, ship, total,              // đồng
  payment: 'cod' | 'bank',       // Polome hiện chỉ có COD
  shipping: { method, carrier, eta },
  note, source: 'facebook', affiliate: 'CTV01' | { code, name },
  status: 'pending',             // cho tổng kết ngày
  adminUrl: 'https://…'          // tuỳ chọn; không có thì ghép siteUrl + adminOrderPath
}
```

Tin mẫu (đơn giả):

```
🛒 Đặt hàng PL2612010001
Lúc: 10:15 01/12/2026
Khách: Nguyễn Thị Thử – 0912345678        (hoặc 09****78 nếu chọn che SĐT)
Địa chỉ: 12 Đường Giả, Phường Thử, TP. Demo
• Sữa hạt óc chó – Hộp 1L × 2 = 240.000đ
🎁 Quà tặng: Gói mì thử
Tạm tính: 285.000đ
Giảm giá (mã GIAM20): -20.000đ
Phí ship: 30.000đ
Tổng: 295.000đ (COD)
Giao hàng: Giao tiêu chuẩn · 2–3 ngày
Ghi chú: Gọi trước khi giao
Nguồn: facebook · Đối tác: CTV01 – Bạn Giả
Xem đơn: https://polome.vn/admin/don-hang/PL2612010001
```

## API (tất cả cần quyền `baodon.manage`, lệnh ghi chỉ nhận JSON)

| Method | Đường dẫn | Việc |
|---|---|---|
| GET | `/admin/bao-don` | Trang quản trị (chưa đăng nhập → `/admin/login`) |
| GET | `/api/bao-don/admin/state` | Kênh (không có token, chat id chỉ 4 số cuối), số tin, tin lỗi, tin chờ, tin đã gửi, cài đặt |
| POST | `/api/bao-don/admin/test/:channel` | Gửi thử ngay qua `zalo` / `telegram` / `email` / `host` (tối đa 10 lần / 10 phút) |
| POST | `/api/bao-don/admin/chat-id/:channel` | Đọc `getUpdates` của bot `zalo` / `telegram`, trả mã cuộc trò chuyện để chép vào env |
| POST | `/api/bao-don/admin/settings` | Lưu: bật/tắt kênh, che SĐT theo kênh, loại yêu cầu, trạng thái cần báo, tổng kết ngày |
| POST | `/api/bao-don/admin/jobs/:id/retry` | Đưa tin lỗi về hàng đợi |
| POST | `/api/bao-don/admin/jobs/:id/delete` | Xoá tin lỗi / tin chờ |
| POST | `/api/bao-don/admin/dead/retry-all` | Thử lại mọi tin lỗi |
| POST | `/api/bao-don/admin/daily-now` | Gửi ngay tổng kết từ 0 giờ hôm nay |
| POST | `/api/bao-don/admin/tick` | Chạy máy gửi 1 lượt (gỡ lỗi) |

## Hàng đợi và độ tin cậy

- `notifyNewOrder` chỉ soạn tin và ghi vào hàng đợi rồi trả về. Gửi thật chạy nền. Lỗi bên trong chỉ ghi log và trả `{ ok:false }`, **không bao giờ ném lỗi** cho việc đặt hàng.
- **Chống trùng:** khoá `order:<mã>:<kênh>` giữ 35 ngày. Web gửi lại cùng mã đơn thì không báo lần 2 (như `donDaNhan_` của shop cũ). Đổi trạng thái: mỗi đơn báo 1 lần cho mỗi trạng thái. Tổng kết: 1 lần mỗi ngày.
- **Thử lại:** lỗi mạng, quá giờ, HTTP 408 / 429 / 5xx → thử lại sau 30 giây, 2 phút, 10 phút, 30 phút, 1 giờ, 3 giờ (lệch ngẫu nhiên ±10%). Hết 7 lần thì vào **Tin lỗi**.
- **Sai khoá:** HTTP 400 / 401 / 403 / 404 → vào Tin lỗi ngay (thử lại vô ích), log ghi rõ “sai token” hoặc “sai chat id”.
- **Giới hạn tốc độ:** mỗi kênh bot cách nhau ≥ 1,1 giây (Telegram cho khoảng 1 tin/giây mỗi cuộc trò chuyện). Bot trả 429 kèm `retry_after` hoặc `Retry-After` thì **cả kênh** dừng đúng thời gian đó.
- Tin dài bị cắt theo kênh (Zalo 2.000, Telegram 4.000 ký tự) kèm câu “xem đủ trong trang quản trị”.
- Không kênh nào cài → tin in ra log máy chủ, SĐT che bớt.
- Token không bao giờ vào log, vào kho hay về trình duyệt (`scrub` xoá token khỏi chuỗi lỗi).

## Dữ liệu

| Bảng (`schema.sql`) | Hàm kho | Giữ bao lâu |
|---|---|---|
| `bd_jobs` | `addJob, getJob, updateJob, deleteJob, dueJobs, listJobs, countJobs, pruneSent` | Đã gửi: 7 ngày. Tin lỗi: tới khi xử lý |
| `bd_keys` | `hasKey, addKey, pruneKeys` | 35 ngày |
| `bd_digests` | `addDigest, setDigestStatus, digestsBetween, pruneDigests` | 40 ngày, không có SĐT / tên / địa chỉ |
| `bd_settings` | `getConfig, saveConfig, getMeta, setMeta` | – |

Cùng với `withLock(fn)` và `flush()` (bản JSON).

## Cấu hình (`server/config.js` → `DEFAULT_CONFIG`)

| Khoá | Mặc định | Nguồn |
|---|---|---|
| `notifyTypes` | báo cả đặt hàng, mua nhanh, gọi lại | Shop cũ |
| `statusNotify` | `cancelled`, `return_requested`, `returned` | Mới. Shop cũ báo **mọi** lần đổi trạng thái |
| `phoneMode` | Zalo, email: `full`; Telegram: `masked` | Shop cũ gửi đủ SĐT qua Zalo. Telegram đặt máy chủ ở nước ngoài nên mặc định che (09****78, như `anSdt`) |
| `daily` | bật, 21 giờ (giờ Việt Nam) | Mới |
| `queue.backoffSec` | 30, 120, 600, 1800, 3600, 10800 | Mới |
| `queue.minGapMs` | Zalo / Telegram 1.100 ms | Mới |
| `testPer10m` | 10 | Mới |

Mã trạng thái mặc định (`STATUS_LABEL`) theo `TRANG_THAI` của shop cũ: `pending` Chờ xác nhận, `confirmed` Đã xác nhận, `preparing` Đang chuẩn bị, `shipping` Đang giao, `delivered` Đã giao, `cancelled` Đã huỷ, `return_requested` Yêu cầu hoàn hàng, `returned` Đã hoàn hàng. Polome dùng tên khác thì truyền `config.statusLabels` hoặc thêm mã ở trang quản trị.
