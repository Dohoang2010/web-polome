# Module Đối tác (affiliate) cho Polome

Gói rời, chuyển từ cách site cũ Hương Chất Kids (HCK, bản code 20/10/2026) đang làm. Polome chưa có tính năng này. Dev của Polome chép thư mục này vào code Polome và gắn theo mục "Gắn vào Polome" bên dưới.

- Không cần cài thêm gì: Node 18 trở lên, không có thư viện ngoài (Express do Polome truyền vào).
- Mọi dữ liệu mẫu đều là giả. Không có khách, đối tác, logo, hotline hay tài khoản ngân hàng nào của HCK.

---

## Dành cho chủ shop

### Module này làm gì

1. **Trang `/doi-tac`**: giới thiệu chương trình, cơ chế hoa hồng, form đăng ký đối tác (khách đăng nhập tài khoản Polome rồi điền form).
2. **Bảng điều khiển của đối tác** (cũng ở `/doi-tac`, sau khi được duyệt): link riêng, chọn sản phẩm và copy link, lượt bấm 14 ngày, đơn được ghi nhận, hoa hồng đang chờ giao / chờ hết đổi trả / sắp trả / đã nhận, các kỳ thanh toán.
3. **Ghi nhận đơn**: khách bấm link của đối tác rồi đặt trong 7 ngày thì đơn tính cho đối tác đó, kể cả khi khách đặt ở máy khác (nếu đã gõ số điện thoại trên máy bấm link).
4. **Trang quản trị `/admin/doi-tac`** có 6 mục:
   - **Đối tác**: duyệt, từ chối, khoá, mở khoá, đổi hình thức thuế.
   - **Đơn & nguồn**: đơn theo nguồn kèm bằng chứng (bấm lúc nào, đặt sau bao lâu), gán tay đơn Zalo / gọi điện.
   - **Hoa hồng sản phẩm**: % theo từng sản phẩm và theo nhóm hàng.
   - **Chiến dịch riêng**: % riêng cho một vài đối tác, có ngày bắt đầu / kết thúc.
   - **Hoa hồng & thuế**: kỳ thanh toán theo tháng, thuế TNCN, nút "Đã trả", xuất bảng kê thuế ra Excel.
   - **Cấu hình**: bật/tắt chương trình, các mức %, số ngày, ngày trả, thuế, nội dung trang đối tác, nhật ký thao tác.
5. **Tự chốt kỳ ngày 10 hằng tháng**: gom đơn đã giao quá 7 ngày, trừ đơn hoàn hàng, tính thuế, chờ shop chuyển khoản.

### Chạy thử trên máy (không đụng web thật)

Cần cài Node.js (bản 18 trở lên). Mở cửa sổ lệnh trong thư mục này rồi gõ:

```
node demo/server.mjs
```

Sau đó mở trình duyệt vào **http://127.0.0.1:5190/demo**. Đây là "Bảng thử":

1. Chọn người dùng giả (khách, đối tác, quản trị) thay cho việc đăng nhập.
2. Bấm "Bấm link của MAITHU", chọn số lượng, bấm "Đặt hàng thử".
3. Quay lại Bảng thử, bấm "Giao" cho đơn vừa đặt.
4. Đổi sang "Chị Mai Thử", mở "Trang đối tác" để xem hoa hồng.
5. Bấm "Tới ngày chốt kế tiếp" (tua thời gian tới ngày 10), đổi sang "Quản Trị Thử", mở tab "Hoa hồng & thuế" để thấy kỳ mới và bấm "Đã trả".

Lần chạy đầu tự tạo dữ liệu giả của 45 ngày qua (khoảng 120 đơn). Muốn làm lại từ đầu: `node demo/server.mjs --reset`. Dừng bằng Ctrl+C. Bản thử chỉ mở trên máy của bạn (127.0.0.1), không gửi email thật (email chỉ in ra cửa sổ lệnh).

### Quy tắc lấy từ HCK

| Quy tắc | Cách làm (giống HCK, trừ chỗ ghi "mới") |
|---|---|
| Đăng ký | Khách điền họ tên, SĐT, email, mã mong muốn (3–12 chữ/số; để trống thì tự tạo từ tên), kênh bán, ngân hàng, số tài khoản, chủ tài khoản, CCCD hoặc MST, hình thức thuế. Trạng thái "Chờ duyệt". Mỗi SĐT / tài khoản chỉ đăng ký một lần. |
| Duyệt | Shop bấm Duyệt (đối tác nhận email kèm mã) hoặc Từ chối (kèm lý do). Khoá: link ngừng ghi nhận đơn mới, hoa hồng đã phát sinh vẫn trả. |
| Link | `…/san-pham/<sản-phẩm>?aff=MÃ` hoặc link ngắn `…/r/MÃ/<sản-phẩm>`, `…/r/MÃ` (trang chủ). |
| Lượt bấm | Máy chủ cấp mã lượt bấm và ghi sổ (không làm giả được ở trình duyệt). Tải lại trang trong 60 giây không tính thêm. |
| Hạn ghi nhận | 7 ngày tính từ lần bấm **gần nhất**. Hai đối tác: tính cho người được bấm **sau cùng**. |
| Đặt ở máy khác | Khách gõ SĐT trên máy đã bấm link → đặt ở máy khác bằng SĐT đó trong hạn vẫn tính ("Qua link – khác máy"). |
| Tự mua | SĐT đặt hàng trùng SĐT đối tác (hoặc cùng tài khoản) → "Tự mua", 0đ. |
| Tiền tính hoa hồng | Tiền hàng khách thực trả: sau giảm giá, không gồm phí ship. Chia cho từng sản phẩm theo giá × số lượng. |
| % hoa hồng | Chiến dịch riêng (lấy mức cao nhất) → % của sản phẩm → **% của nhóm hàng (mới)** → sản phẩm chưa tham gia = 0%. Đơn đã ghi nhận giữ % lúc đặt. |
| % mặc định theo nguồn | Qua link 10%, khác máy 10%, Zalo có mã 8%, gán tay 5% (dùng khi sản phẩm có trong chương trình nhưng chưa đặt % riêng, và cho đơn gán tay). |
| Huỷ | Huỷ trước khi giao → không tính. |
| Hoàn hàng | Chưa vào kỳ → bỏ. Đã trả rồi → trừ lại ở kỳ sau. Kỳ sau âm → dồn sang tháng tiếp. |
| Khi nào được trả | Đã giao + qua 7 ngày đổi trả → vào kỳ chốt ngày 10 hằng tháng (máy nghỉ ngày 10 thì ngày 11 vẫn chốt). |
| Thanh toán | Shop chuyển khoản, nhập mã giao dịch, bấm "Đã trả" → đối tác nhận email. |
| Thuế TNCN | Cá nhân: khấu trừ 10% nếu khoản trả mỗi lần từ 2.000.000đ. Không khấu trừ nếu đã nộp cam kết 08/CK-TNCN, hoặc là doanh nghiệp / hộ kinh doanh xuất hoá đơn. |
| Bảo mật | CCCD và số tài khoản chỉ hiện đủ cho người có quyền thanh toán; mỗi lần xem được ghi nhật ký. Đối tác chỉ thấy SĐT khách đã che. |

### Về thuế TNCN – đọc kỹ

- Code và hướng dẫn của HCK dựa trên **Thông tư 111/2013/TT-BTC, Điều 25**: khấu trừ 10% trên khoản chi từ 2.000.000đ/lần cho cá nhân không ký hợp đồng lao động; cá nhân đủ điều kiện nộp **mẫu 08/CK-TNCN** thì không khấu trừ.
- HCK cũng nhắc: cấp chứng từ khấu trừ điện tử theo **Nghị định 123/2020/NĐ-CP**, kê khai **05/KK-TNCN** và quyết toán **05/QTT-TNCN**. File "Bảng kê thuế TNCN (CSV)" có sẵn các cột cần cho việc này.
- Module chỉ làm lại cách HCK đang làm. **Đây không phải tư vấn pháp lý hay thuế.** Luật thuế TNCN có thể đã sửa đổi sau năm 2013. Chủ shop cần nhờ kế toán xác nhận tỉ lệ, ngưỡng và mẫu biểu đang áp dụng trước khi trả kỳ đầu. Tỉ lệ và ngưỡng đổi được trong tab Cấu hình, không cần sửa code.
- Form đăng ký có ô đồng ý riêng cho việc dùng CCCD và tài khoản ngân hàng (chỉ để trả tiền và khai thuế), theo tinh thần luật bảo vệ dữ liệu cá nhân. Chính sách bảo mật của Polome nên thêm một đoạn về dữ liệu đối tác; nên hỏi luật sư.

### Câu hỏi chủ shop cần trả lời

1. **Tên miền và HTTPS trước khi phát link.** Link đối tác tạo ra theo địa chỉ web. Nếu phát link khi web còn là `http://160.250.4.124`, sau này đổi sang tên miền thì link cũ sẽ hỏng. Nên có tên miền trước.
2. Sản phẩm / nhóm hàng nào tham gia, mức % bao nhiêu? (Mặc định: chỉ sản phẩm shop đã thêm mới có hoa hồng.)
3. Giữ 7 ngày ghi nhận, 7 ngày đổi trả, trả ngày 10 như HCK không?
4. Đối tác đang làm với HCK có được chuyển sang Polome không? Module **không** nhập dữ liệu của HCK; muốn chuyển thì đối tác đăng ký lại.
5. Đồng ý cho đối tác đăng nhập bằng chính tài khoản khách Polome (không có mật khẩu riêng như HCK)?
6. Kế toán xác nhận cách tính thuế TNCN (câu hỏi ở mục trên).
7. Ai trong shop được quyền xem CCCD / số tài khoản và bấm "Đã trả"?
8. Polome đã có chỗ gửi email chưa (hotro@polome.vn)? Nếu chưa, đối tác sẽ không nhận email duyệt / đã trả.
9. Đối tác bị từ chối có được tự đăng ký lại không? (HCK: không; shop bấm "Duyệt lại" nếu đổi ý.)

---

## Dành cho dev Polome

### Các file

```
01-doi-tac-affiliate/
  README.md
  package.json              "type": "module", không có dependency; npm test = node --test
  server/
    index.js                cửa vào: createAffiliate(...) → { service, router(), orderCreated(), orderStatusChanged(), runScheduled() }
    service.js              nghiệp vụ: đăng ký, duyệt, lượt bấm, ghi nhận đơn, chốt kỳ, trả tiền, báo cáo, CSV
    commission.js           (thuần) tính % và hoa hồng theo sản phẩm / nhóm hàng / chiến dịch / nguồn
    attribution.js          (thuần) chọn lượt bấm, nguồn đơn, tự mua
    payout.js               (thuần) trạng thái đơn, kỳ thanh toán, thuế TNCN, ngày chốt
    config.js               cấu hình mặc định + kiểm tra giá trị
    labels.js               mã trạng thái + nhãn tiếng Việt + quyền
    util.js                 giờ Việt Nam (UTC+7), che dữ liệu, CSV an toàn
    routes.js               bảng API dùng chung cho Express và bản thử
    express-router.js       adapter Express (nhận `express` từ Polome)
    store-json.js           kho dữ liệu file JSON (chỉ để thử) – mẫu giao diện cho kho thật
    schema.sql              bảng PostgreSQL (kèm ghi chú MySQL)
  public/
    doi-tac.html/.css/.js   trang đối tác công khai + form đăng ký
    doi-tac-dash.js         bảng điều khiển đối tác
    admin-doi-tac.html/.css trang quản trị
    admin-core.js, admin-partners.js, admin-rates.js, admin-payouts.js
    ref-capture.js          đoạn script gắn mọi trang
  demo/                     bản thử node:http (server.mjs, seed.mjs, data.mjs, pages.mjs)
  test/                     node --test: commission, attribution, payout, service
```

### Gắn vào Polome (theo thứ tự)

**1. Bảng dữ liệu.** Chạy `server/schema.sql` trên PostgreSQL. Viết `store-postgres.js` có **đúng các hàm** của `server/store-json.js` (cùng tên, cùng kiểu trả về, đều async). `withLock(fn)` = một transaction có khoá chung (`pg_advisory_xact_lock`). Thời gian trong code là mili-giây; cách đổi ghi ở đầu `schema.sql`.

**2. Khởi tạo** (một lần, lúc dựng app):

```js
import express from 'express';
import { createAffiliate } from './modules/01-doi-tac-affiliate/server/index.js';
import { createPgAffStore } from './store-postgres.js';   // dev tự viết ở bước 1

const aff = createAffiliate({
  store: createPgAffStore(pool),
  siteUrl: 'https://polome.vn',                    // gốc web dùng để tạo link, không có "/" cuối
  hooks: {
    listProducts: async () => (await db.products.all()).map((p) => ({
      id: p.id, name: p.name, slug: p.slug, price: p.price, category: p.categorySlug, image: p.image, hidden: !p.active,
    })),
    sendEmail: async ({ to, subject, text }) => mailer.send({ to, subject, text }),   // không bắt buộc
    notifyShop: async (text) => {},                                                    // không bắt buộc (vd báo Zalo)
    shopName: 'Polome',
  },
});
```

**3. Gắn router** (trước các route 404 của Polome):

```js
app.use(aff.router({
  express,
  hooks: {
    getCurrentUser: (req) => req.session?.user ? { id: req.session.user.id, phone: req.session.user.phone, name: req.session.user.name, email: req.session.user.email } : null,
    isAdmin: (req) => !!req.session?.admin,
    can: (req, perm) => !!req.session?.admin,     // tuỳ chọn: phân quyền affiliate.view / .update / .settings / .pay
    adminName: (req) => req.session?.admin?.username || 'quản trị',
  },
}));
```

Router thêm các đường dẫn: `/api/doi-tac/*`, `/r/:code`, `/r/:code/:slug`, trang `/doi-tac`, `/admin/doi-tac` và file tĩnh `/doi-tac/assets/*`. Không muốn router phục vụ trang thì truyền `pages: false` và tự render.

**4. Script ghi nhận link trên mọi trang bán hàng.** Thêm vào layout chung của Polome, trước `</body>`:

```html
<script src="/doi-tac/assets/ref-capture.js?v=1" defer></script>
```

Script này xin mã lượt bấm khi URL có `?aff=MÃ`; máy chủ đặt cookie `pl_aff` (HttpOnly, SameSite=Lax). Vì `/js/app.js` của Polome gọi `POST /api/orders` bằng `fetch` cùng tên miền, cookie tự đi theo: **không phải sửa `/js/app.js`**. Script cũng nối SĐT khi khách gõ vào ô `input[name=phone]` hoặc `input[type=tel]`.

**5. HOOK 1 – khi tạo đơn.** Trong route `POST /api/orders` của Polome, **sau khi đã lưu đơn thành công**:

```js
// q = kết quả tính tiền của Polome (cùng cách /api/quote tính): lines, subtotal, discount, shipping, total
aff.orderCreated(req, {
  code: order.code,
  phone: order.phone,
  userId: req.session?.user?.id,                   // để nhận ra đối tác tự mua bằng tài khoản của mình
  items: q.lines.map((l) => ({ productId: l.id, qty: l.qty, price: l.price, category: l.categorySlug, name: l.name })),
  goodsTotal: q.subtotal - q.discount,             // SAU giảm giá, KHÔNG gồm ship
  orderTotal: q.total,
});                                                // không cần await; hàm không bao giờ ném lỗi
```

Gọi cho **mọi** đơn web. Module tự quyết đơn có tính cho đối tác nào không. Gọi hai lần cùng mã đơn không tạo trùng. Thiếu `category` / `name` thì module tự tra từ `listProducts`.

**6. HOOK 2 – khi trạng thái đơn đổi.** Ở mọi chỗ Polome đổi trạng thái đơn (admin bấm, hãng vận chuyển báo về):

```js
await aff.orderStatusChanged(order.code, 'delivered');   // hoặc 'cancelled' / 'returned'
// hoàn một phần trước khi giao xong: aff.orderStatusChanged(code, 'delivered', { goodsTotal: tienHangConLai })
```

Nên truyền đúng 3 mã trên. Chữ tiếng Việt kiểu "Đã giao", "Đã huỷ", "Đã hoàn hàng" cũng đọc được, nhưng "Hoàn hàng" trống trơn sẽ bị hiểu là "yêu cầu hoàn" và chưa trừ. Đơn không gắn đối tác thì hàm bỏ qua.

**7. Chạy nền.** Gọi định kỳ để tự chốt kỳ ngày 10:

```js
setInterval(() => aff.runScheduled().catch(console.error), 30 * 60 * 1000);
```

Chạy nhiều tiến trình (cluster / pm2) thì chỉ cho **một** tiến trình gọi, hoặc dùng cron. Hàm an toàn khi gọi lặp (mỗi tháng chỉ chốt một lần).

**8. Menu quản trị.** Thêm mục "Đối tác (affiliate)" vào menu admin của Polome, trỏ tới `/admin/doi-tac`.

**9. Header / footer.** `public/doi-tac.html` có header và footer tạm. Khi gắn, thay bằng partial thật của Polome, giữ các thẻ `<link>` / `<script>` của module. Trang đăng ký trỏ tới `/dang-nhap?next=/doi-tac` và `/dang-ky?next=/doi-tac`; nếu Polome chưa hỗ trợ `next`, sửa thuộc tính `data-login` / `data-signup` ở cuối file HTML.

**10. Kiểm tra.** `node --test` trong thư mục module, rồi thử tay theo kịch bản ở Bảng thử.

### API

Mọi lệnh ghi (`POST`) chỉ nhận `Content-Type: application/json` (chặn CSRF cơ bản), trả `{ ok, msg? }`; lỗi kiểm tra trả 400, chưa đăng nhập 401, thiếu quyền 403.

| Method | Đường dẫn | Ai gọi | Việc |
|---|---|---|---|
| GET | `/api/doi-tac/public` | ai cũng được | cấu hình công khai (giới thiệu, cơ chế, ngày trả…) |
| POST | `/api/doi-tac/click` | ref-capture.js | `{code, vid, page, device}` → cấp mã lượt bấm, đặt cookie `pl_aff` |
| POST | `/api/doi-tac/link-phone` | ref-capture.js | `{phone}` → nối SĐT với lượt bấm trong cookie |
| GET | `/r/:code`, `/r/:code/:slug` | khách | chuyển tới `/?aff=` hoặc `/san-pham/:slug?aff=` (chỉ trong web, slug `a-z0-9-`) |
| GET | `/api/doi-tac/me` | khách đã đăng nhập | trạng thái đối tác; đã duyệt thì kèm bảng điều khiển |
| POST | `/api/doi-tac/register` | khách đã đăng nhập | form đăng ký |
| GET | `/api/doi-tac/admin/me` | view | quyền của người đang xem |
| GET | `/api/doi-tac/admin/partners` | view | danh sách + thống kê (che CCCD/STK nếu thiếu quyền pay) |
| POST | `/api/doi-tac/admin/partners/:code` | update | `{action: approve\|reject\|lock\|unlock\|update, note?, taxType?}` |
| GET | `/api/doi-tac/admin/orders?month&partner&source&status` | view | đơn theo nguồn + tổng theo nguồn |
| POST | `/api/doi-tac/admin/orders/manual` | update | gán tay `{orderCode, phone, partnerCode, goodsTotal, source: zalo\|manual, reason, rate?, items?}` |
| GET | `/api/doi-tac/admin/rates` | view | sản phẩm, % sản phẩm, % nhóm hàng, hiệu quả |
| POST | `/api/doi-tac/admin/rates/products` | settings | `{ids:[], action: set\|default\|exclude\|restore, rate?}` |
| POST | `/api/doi-tac/admin/rates/categories` | settings | `{category, action: set\|exclude\|clear, rate?}` |
| GET / POST | `/api/doi-tac/admin/campaigns` | view / settings | danh sách / tạo hoặc sửa `{id?, name, partners[], allProducts, allRate, rates{}, start, end, formId}` |
| POST | `/api/doi-tac/admin/campaigns/:id/status`, `/:id/delete` | settings | `{action: stop\|run}` / xoá |
| GET | `/api/doi-tac/admin/periods?month=YYYY-MM` | view | kỳ thanh toán + tổng thuế theo tháng |
| POST | `/api/doi-tac/admin/periods/close` | pay | chốt kỳ ngay |
| POST | `/api/doi-tac/admin/periods/:id/pay` | pay | `{txnRef}` đánh dấu đã trả |
| GET / POST | `/api/doi-tac/admin/config` | view / settings | đọc / lưu cấu hình |
| GET | `/api/doi-tac/admin/log` | view | 200 dòng nhật ký gần nhất |
| GET | `/api/doi-tac/admin/export/partners\|orders\|tax?month=` | view | file CSV (Excel mở được, chặn chèn công thức) |

Quyền: `affiliate.view`, `affiliate.update`, `affiliate.settings`, `affiliate.pay`. Không truyền `hooks.can` thì mọi người qua `isAdmin` đều có đủ quyền.

### Bảng dữ liệu

`aff_partners` (đối tác), `aff_clicks` (lượt bấm), `aff_orders` (đơn gắn đối tác, kèm chi tiết từng dòng hoa hồng), `aff_periods` (kỳ thanh toán), `aff_product_rates`, `aff_category_rates`, `aff_campaigns`, `aff_settings` (cấu hình + tháng đã tự chốt), `aff_log` (nhật ký). Chi tiết cột và chỉ mục trong `server/schema.sql`. Module không sửa bảng đơn hàng của Polome.

### Cấu hình (tab Cấu hình, lưu ở `aff_settings`)

| Khoá | Mặc định | Ý nghĩa |
|---|---|---|
| `enabled` | `true` | Tắt: không ghi nhận lượt bấm / đơn mới; đơn cũ vẫn xử lý và trả |
| `windowDays` | `7` | Hạn ghi nhận tính từ lượt bấm gần nhất (1–90) |
| `rates` | `link 10, other_device 10, zalo 8, manual 5` | % mặc định theo nguồn (0–50) |
| `returnDays` | `7` | Số ngày chờ đổi trả sau khi giao (0–60) |
| `payDay` | `10` | Ngày chốt / trả hằng tháng (1–28) |
| `taxRate` | `10` | % khấu trừ thuế TNCN |
| `taxThreshold` | `2000000` | Khấu trừ khi khoản trả mỗi lần từ mức này |
| `onlyListedProducts` | `true` | Chỉ sản phẩm / nhóm hàng đã thêm mới có hoa hồng |
| `showRates` | `false` | Hiện bảng % theo nguồn trên trang đối tác |
| `intro`, `mechanism` | chữ mẫu | Lời giới thiệu và cơ chế hiện trên `/doi-tac` (`**chữ**` = in đậm) |

### Chạy bản thử và kiểm thử

```
node demo/server.mjs            # http://127.0.0.1:5190/demo
node demo/server.mjs --reset    # tạo lại dữ liệu giả
node --test                     # 37 bài kiểm thử
```

Kết quả `node --test` ngày 01/12/2026 (Node 24): **37 bài, 37 đạt, 0 lỗi**. Bài kiểm thử phủ: tính hoa hồng (sản phẩm, nhóm hàng, chiến dịch, nguồn, chia tiền theo dòng), hạn 7 ngày và người bấm sau cùng, đặt ở máy khác, tự mua, khoá đối tác, huỷ / hoàn hàng / hoàn một phần, trừ kỳ sau, thuế (ngưỡng, cam kết 08, doanh nghiệp), mốc chốt kỳ theo giờ Việt Nam, trọn luồng đăng ký → trả tiền, quyền API, link rút gọn, CSV.

### Giới hạn và việc dev còn phải làm

- **Đăng nhập**: module dùng tài khoản khách và phiên admin sẵn có của Polome qua `getCurrentUser` / `isAdmin` / `can`. HCK có mật khẩu và OTP riêng cho đối tác; phần đó không làm lại.
- **Cơ sở dữ liệu thật**: phải viết `store-postgres.js` theo `store-json.js` (kho JSON chỉ để thử, một tiến trình).
- **Trạng thái đơn**: HCK tự kéo trạng thái từ CRM mỗi 30 phút (và đặt "Không tính" nếu sau 7 ngày không thấy đơn trong CRM). Polome tự cập nhật đơn, nên dev gọi HOOK 2; phần đồng bộ CRM không chuyển.
- **Email và báo shop**: HCK gửi mail bằng Google MailApp và báo qua Zalo bot. Ở đây là hook `sendEmail` / `notifyShop`, không truyền thì bỏ qua.
- **Menu admin, header/footer, tham số `next` ở trang đăng nhập**: xem bước 8–9.
- **Phát link khi chưa có tên miền**: xem câu hỏi 1 cho chủ shop.
- **Chống gian lận** chỉ ở mức HCK: giới hạn số lượt bấm theo máy, số lần nối SĐT, số đơn theo SĐT (trong bộ nhớ, reset khi khởi động lại). Chạy nhiều tiến trình thì giới hạn tính riêng từng tiến trình.
- **Nhóm hàng**: phần % theo nhóm hàng là phần thêm cho Polome, HCK không có.
