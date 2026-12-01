# Gói 10 – Admin: đơn hàng, thống kê, thành viên (Polome)

Trang quản trị `/admin/bao-cao` gồm 4 mục, chuyển từ shop cũ Hương Chất Kids (bản 20/10/2026):

| Mục | Làm gì | Nguồn ở shop cũ |
|---|---|---|
| **Tổng quan** | Doanh thu, số đơn, giá trị TB/đơn, khách mua, khách lần đầu mua, tài khoản mới, đơn huỷ/hoàn, so với kỳ trước, biểu đồ doanh thu theo ngày/tuần/tháng, giờ khách đặt hàng, sản phẩm bán chạy, sắp hết hàng, đơn gần đây. Khoảng: hôm nay / 7 / 30 / 90 ngày / tháng này / tự chọn (giờ Việt Nam). | `js/admin/m-dashboard.js`, `apiThongKe` |
| **Nguồn khách** | Phễu vào web → xem sản phẩm → thêm giỏ → mở thanh toán → đặt đơn; khách đến từ đâu; bài đăng / chiến dịch nào ra đơn; chương trình (mã giảm giá, ưu đãi) nào ra đơn; sản phẩm xem → mua; tạo link theo dõi `?nguon=…&cd=…`. | `js/admin/m-thong-ke-ban.js`, `apiQtBaoCaoBan`, `js/app.js` (tcNguon, tcChoDon) |
| **Đơn hàng** | Danh sách, lọc theo ngày / trạng thái, tìm theo mã / tên / SĐT, đổi trạng thái (8 trạng thái, nút bước tiếp theo, ghi lịch sử người đổi + giờ + ghi chú), in phiếu bán hàng / phiếu đóng gói (1 hoặc nhiều đơn, khổ A4/A5/A6), xuất CSV. | `js/admin/m-orders.js`, `apiDoiTrangThai`, `LUONG` |
| **Thành viên** | Danh sách khách (gộp tài khoản và khách đặt không đăng nhập theo SĐT), số đơn, tổng chi tiêu, hạng (tự tính, chỉ hiển thị), nhóm lọc, lịch sử mua 30 đơn gần nhất, hay mua gì, còn bao nhiêu để lên hạng, xuất CSV. | `js/admin/m-customers.js`, `tinhChiTieu`, `hangTheoTien` |

Gói **không lưu đơn hàng hay khách hàng**: Polome giữ dữ liệu đó, gói đọc qua hook. Gói chỉ lưu dữ liệu truy cập ẩn danh, nguồn của từng đơn, lịch sử trạng thái và nhật ký.

Không có dependency. Node 18+ (ESM). Không cần build.

## Cấu trúc

```
server/
  index.js           cửa vào: createAdminReports({ store, hooks, config }) → { router, orderCreated, orderStatusChanged, runScheduled, service }
  service.js         nghiệp vụ: ghép hook Polome + kho của gói
  stats.js           (thuần) tổng quan doanh thu, biểu đồ, so kỳ trước
  sources.js         (thuần) tên nguồn, kiểm tra sự kiện, nguồn gắn vào đơn, báo cáo phễu
  orders.js          (thuần) chuẩn hoá đơn Polome, lọc, tìm, CSV
  customers.js       (thuần) gộp khách, tổng chi tiêu, hạng, nhóm, lịch sử mua
  statuses.js        (thuần) 8 trạng thái, bước gợi ý, đọc chữ trạng thái của Polome
  util.js            (thuần) giờ Việt Nam, khoảng ngày, CSV an toàn
  config.js          biến môi trường POLOME_ADMIN_*, danh sách quyền
  routes.js          bảng API không phụ thuộc framework
  express-router.js  gắn vào Express (nhận `express` làm tham số)
  store-json.js      kho file JSON – CHỈ cho demo / test
  schema.sql         bảng PostgreSQL (ghi chú MySQL) + danh sách hàm kho thật phải có
public/
  admin-bao-cao.html|css, admin-core.js, admin-tong-quan.js, admin-nguon-khach.js, admin-don-hang.js, admin-khach-hang.js
  admin-in-phieu.html|js   trang in phiếu
  theo-doi.js              script đo nguồn + phễu, gắn vào layout trang khách
demo/   server.mjs (node:http, cổng 5207), seed.mjs (dữ liệu giả), pages.mjs
test/   *.test.mjs (node --test)
```

## Chạy thử và kiểm thử

```bash
node --test                      # 28 bài
node demo/server.mjs             # http://127.0.0.1:5207/  (lần đầu tự tạo dữ liệu giả 120 ngày)
node demo/server.mjs --reset     # tạo lại dữ liệu giả
```

Trang `/` của bản thử có nút vào quản trị với 3 vai trò (chủ shop / nhân viên đơn / chỉ xem số) và một "cửa hàng giả" để thử script theo dõi: vào bằng link có `?nguon=facebook&cd=…`, thêm giỏ, đặt đơn, rồi xem tab Nguồn khách (khoảng "Hôm nay"). Dữ liệu demo nằm ở `demo/.du-lieu-demo.json` và `demo/.polome-gia.json` (đã có trong `.gitignore`).

## Hook dữ liệu Polome (truyền vào `createAdminReports({ hooks })`)

| Hook | Bắt buộc | Trả về / việc phải làm |
|---|---|---|
| `listOrders(filter)` | **có** | Mảng đơn. `filter` có thể có `since`, `until` (ms, `until` loại trừ) hoặc `code` – chỉ là gợi ý để lọc bằng SQL; gói tự lọc lại. Tổng quan cần cả đơn **trước** kỳ (để biết khách lần đầu mua), Thành viên cần **mọi** đơn. Dạng đơn: xem dưới. |
| `getOrder(code)` | nên có | Một đơn (cùng dạng) hoặc `null`. Thiếu thì gói tìm trong `listOrders({ code })`. |
| `updateOrderStatus(code, status, info)` | có, nếu muốn đổi trạng thái ở trang này | Ghi trạng thái mới vào CSDL Polome. `status` là mã của gói (bảng trạng thái dưới), `info = { from, label, by, note }`. Trả `{ ok: true }` hoặc `{ ok: false, msg }`. **Nên** chỉ đổi khi trạng thái hiện tại vẫn là `info.from` (tránh hai người đổi cùng lúc), và gọi tiếp các hook khác cần biết trạng thái đơn (vd gói đối tác: `aff.orderStatusChanged`). Thiếu hook → nút đổi trạng thái báo "Chưa nối" (501), trang vẫn xem được. |
| `listOrderHistory(code)` | tuỳ chọn | Lịch sử trạng thái Polome đã có sẵn: `[{ to, from?, at (ms), by? }]`, gộp chung với lịch sử của gói. |
| `listCustomers()` | nên có | Tài khoản khách: `[{ id, phone, name, email?, createdAt, address?, locked? }]`. Thiếu thì Thành viên chỉ có khách từ đơn hàng. |
| `listProducts()` | nên có | `[{ id, slug, name, price?, category?, stock?, hidden? }]` – để đổi slug trong đường dẫn thành mã sản phẩm, đếm "sắp hết hàng" (`stock` ≤ 5). |
| `notifyShop(text)` | tuỳ chọn | Báo cho shop khi đổi trạng thái (Zalo bot, email…). |

Hook cho router: `isAdmin(req)` (**bắt buộc**), `can(req, perm)` (mặc định = `isAdmin`), `adminName(req)` (tên ghi vào lịch sử), `clientIp(req)` (IP thật sau nginx, chỉ dùng giới hạn tần suất).

**Dạng đơn** (`server/orders.js` › `normalizeOrder` đọc cả vài tên trường hay gặp như `id`, `created_at`, `phone`, `quantity`, `shippingFee`):

```js
{ code, createdAt /* ms | ISO */, status /* mã gói hoặc chữ tiếng Việt/Anh */, customer: { name, phone, email, userId },
  address, items: [{ productId, name, qty, price }], subtotal, discount, shipping, total, payment: 'COD',
  coupon, promotions: ['tên ưu đãi khác'], note, isCallback /* yêu cầu gọi lại, không phải đơn mua */ }
```

## Trạng thái đơn (giữ đúng 8 trạng thái và nhãn của shop cũ)

| Mã | Nhãn | Bước gợi ý tiếp | Tính doanh thu |
|---|---|---|---|
| `pending` | Chờ xác nhận | Đã xác nhận, Đã huỷ | có |
| `confirmed` | Đã xác nhận | Đang chuẩn bị, Đã huỷ | có |
| `preparing` | Đang chuẩn bị | Đang giao, Đã huỷ | có |
| `shipping` | Đang giao | Đã giao, Yêu cầu hoàn hàng | có |
| `delivered` | Đã giao | Yêu cầu hoàn hàng | có |
| `cancelled` | Đã huỷ | Chờ xác nhận (khôi phục) | **không** |
| `return_requested` | Yêu cầu hoàn hàng | Đã hoàn hàng, Đã giao | **không** (như shop cũ) |
| `returned` | Đã hoàn hàng | Đã giao (khôi phục) | **không** |

Như shop cũ, quản trị chọn được **mọi** trạng thái (để sửa khi bấm nhầm); bước gợi ý chỉ là nút nhanh. Chữ trạng thái khác của Polome được đọc bằng `mapHostStatus` (theo `ttTuCRM` của shop cũ); không nhận ra → `pending`.

## API (`/api/admin-bao-cao`)

| Method | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| POST | `/su-kien` | công khai | Script theo-doi.js gửi `{t:'view'|'cart', vid, sid, page, pid?, src?, cd?, dev?}` hoặc `{events:[…]}` (tối đa 10). Giới hạn 120 lần/phút/IP. |
| GET | `/me` | 1 trong các quyền | Quyền của người đang xem, trạng thái, nhóm khách, bảng hạng, thông tin shop |
| GET | `/tong-quan?preset=&from=&to=` | `dashboard.view` | Tổng quan (đơn gần đây chỉ có khi thêm quyền `order.view`) |
| GET | `/nguon-khach?preset=&from=&to=` | `dashboard.view` | Nguồn khách, phễu, chiến dịch, chương trình, sản phẩm |
| GET | `/don-hang?preset=all|…&status=&q=&page=` | `order.view` | Danh sách đơn, 50 đơn/trang + đếm theo trạng thái |
| GET | `/don-hang.csv?…` | `order.view` | File CSV (có BOM cho Excel, chặn công thức `=+-@`), ghi nhật ký |
| GET | `/don-hang/:code` | `order.view` | Chi tiết + lịch sử trạng thái + nguồn đơn + thông tin shop (để in) |
| POST | `/don-hang/:code/trang-thai` | `order.update` | `{status, note?}` → gọi `updateOrderStatus` của Polome rồi ghi lịch sử |
| GET | `/khach-hang?group=&q=&sort=&page=` | `customer.view` | Danh sách thành viên + tổng hợp |
| GET | `/khach-hang.csv?…` | `customer.view` | File CSV khách, ghi nhật ký |
| GET | `/khach-hang/:phone` | `customer.view` | Hồ sơ, hạng kế tiếp, lịch sử mua, hay mua |
| GET | `/nhat-ky` | `order.update` | 200 dòng nhật ký gần nhất |

`preset`: `today` · `7` · `30` · `90` · `month` · `custom` (kèm `from`, `to` dạng `YYYY-MM-DD`, tối đa 400 ngày) · `all` (chỉ cho Đơn hàng). Mọi lệnh ghi chỉ nhận `Content-Type: application/json` (chặn CSRF cơ bản).

Trang: `GET /admin/bao-cao` và `GET /admin/bao-cao/in?ma=PL1,PL2&kieu=phieu|dong-goi&kho=A4|A5|A6` (cần `isAdmin`, không thì chuyển về `/admin/login`). File tĩnh: `/bao-cao/assets/*`.

## Luật tính số (giữ như shop cũ)

- **Doanh thu, số đơn, giá trị TB/đơn**: bỏ đơn Đã huỷ, Yêu cầu hoàn hàng, Đã hoàn hàng và yêu cầu gọi lại. TB/đơn = doanh thu ÷ số đơn, làm tròn.
- **Khách mua**: đếm theo SĐT. **Khách lần đầu mua**: SĐT chưa có đơn nào trước kỳ.
- **Kỳ trước**: cùng số ngày, ngay trước kỳ đang xem.
- **Biểu đồ**: ngày không có đơn = 0; kỳ ≤ 62 ngày vẽ theo ngày, ≤ 200 ngày theo tuần, dài hơn theo tháng.
- **Giờ đặt hàng, ngày**: theo giờ Việt Nam (UTC+7).
- **Sản phẩm bán chạy**: 12 dòng theo số lượng. **Sắp hết**: còn ≤ 5, bỏ hàng ẩn. **Đơn gần đây**: 15 đơn.
- **Phễu**: tính theo phiên (30 phút không hoạt động = phiên mới); nguồn của phiên = nguồn lượt xem đầu tiên; "Đặt đơn" = phiên có đơn (hook orderCreated). Tỉ lệ chốt = đơn ÷ lượt vào.
- **Nguồn của đơn**: nguồn gần nhất (không tính vào thẳng) trong 30 ngày, không có thì nguồn của phiên; đơn không có cookie → "Chưa rõ".
- **Tên nguồn**: Facebook (fb, messenger…), Google, Zalo, TikTok, Instagram, YouTube, Shopee, Cốc Cốc, Bing, Đối tác (`?aff=`), Email, QR / in ấn, SMS; còn lại giữ tên miền.
- **Thành viên**: tổng chi tiêu = tổng tiền đơn được tính; hạng = bảng shop cũ (Khách mới 0đ, Silver 5tr, Gold 20tr, Diamond 40tr, Platinum 100tr), đổi được qua `config.tiers`. Nhóm: chưa mua / 1–2 đơn / từ 3 đơn / đã lên hạng / lâu không mua > 90 ngày.

## Cấu hình

Biến môi trường (xem `.env.example`, đều **không bí mật**): `POLOME_ADMIN_SHOP_NAME`, `_SHOP_TAGLINE`, `_SHOP_HOTLINE`, `_SHOP_EMAIL`, `_SHOP_ADDRESS`, `_SHOP_WEBSITE` (in lên phiếu), `POLOME_ADMIN_TRACKING` (on/off), `POLOME_ADMIN_EVENT_RETENTION_DAYS`.

Tham số `config` khi khởi tạo (ghi đè): `shop`, `tiers` (`[{key, label, min}]`), `paths` (`{ productPrefix: '/san-pham/', checkoutPaths: ['/thanh-toan'] }`), `adminPath` (mặc định `/admin/bao-cao`), `adminLoginUrl`, `tracking`, `eventRetentionDays`, `eventRateLimit`.

## Gắn vào Polome (tóm tắt – chi tiết từng bước ở CLAUDE.md)

```js
import express from 'express';
import { createAdminReports } from './modules/10-admin-don-hang-thong-ke/server/index.js';
import { createPgStore } from './modules/10-admin-don-hang-thong-ke/server/store-postgres.js'; // dev tự viết theo schema.sql

const reports = createAdminReports({
  store: createPgStore(pool),
  hooks: { listOrders, getOrder, updateOrderStatus, listCustomers, listProducts, notifyShop },
});
app.use(reports.router({ express, hooks: { isAdmin, can, adminName, clientIp: (req) => req.ip } }));   // trước route 404

// trong POST /api/orders, sau khi lưu đơn thành công:
reports.orderCreated(req, { code: order.code });            // không bao giờ ném lỗi
// ở mọi chỗ đổi trạng thái đơn NGOÀI trang này (admin cũ, đồng bộ hãng ship):
reports.orderStatusChanged(order.code, newStatus, { from: oldStatus, by: adminName });
// mỗi ngày 1 lần, chỉ ở 1 tiến trình:
setInterval(() => reports.runScheduled(), 24 * 3600e3);
```

Layout trang khách, trước `</body>`: `<script src="/bao-cao/assets/theo-doi.js?v=1" defer></script>`.
