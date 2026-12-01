# Gói Khuyến mãi & sự kiện cho Polome

Flash sale có giờ bắt đầu/kết thúc thật, combo, mã giảm giá (toàn shop, theo sản phẩm, riêng tư), quà tặng theo đơn / theo thùng, hạng khách (tắt sẵn), và trang sự kiện riêng `/su-kien/<slug>`. Chuyển từ shop cũ Hương Chất Kids (bản 20/10/2026). Không có dependency, Node 18+, ESM, không cần build.

Đọc `CLAUDE.md` trước (thứ tự việc cần làm khi gắn vào Polome).

## Chạy thử

```bash
node demo/server.mjs --reset     # tạo dữ liệu giả rồi chạy  → http://127.0.0.1:5206/demo
node demo/server.mjs             # chạy lại với dữ liệu cũ
node --test                      # kiểm thử (trong thư mục gói)
```

- Bản thử chỉ nghe `127.0.0.1`. Dữ liệu ở `demo/.du-lieu-demo.json` (giả, xoá thoải mái).
- Ở `/demo` bấm "Chủ shop (thử)" để vào `/admin/khuyen-mai`; "Khách Gold (thử)" để thử hạng khách (phải bật hạng ở tab "Hạng & quy tắc").
- `demo/tai-nguyen/app.js` và `style.css` chỉ đứng thay `/js/app.js`, `/css/style.css` của Polome trong bản thử. Không chép lên Polome.

## Cấu trúc

| File | Việc |
|---|---|
| `server/pricing.js` | **`tinhGio(cart, ctx)`** – hàm thuần tính tiền giỏ; `toPolomeQuote()` đổi ra dạng `/api/quote`; `tierOf`, `applyCombos` |
| `server/flash.js` | flash sale đang chạy, khung giờ mỗi ngày, `displayPrice()` (giá + giá gạch thật), `homeFlash()` |
| `server/coupon.js` | `applyCoupon()`, mã freeship tự áp, `publicCoupons()` |
| `server/gift.js` | chương trình quà: đo mức đạt, chọn chương trình lợi nhất, cộng dồn, gợi ý, quy tắc chặn quà |
| `server/config.js` | mặc định (hạng, quy tắc), kiểm tra dữ liệu admin nhập (`normalizeXxx`), `configFromEnv()` |
| `server/render.js` | HTML trang sự kiện, khối flash sale trang chủ (có `data-end`), thẻ sản phẩm kiểu Polome, sitemap |
| `server/service.js` | nghiệp vụ có đọc/ghi kho: báo giá, đặt đơn (giữ lượt mã), quản trị, nhật ký |
| `server/routes.js` | bảng route không phụ thuộc framework |
| `server/express-router.js` | gắn vào Express của Polome (truyền `express` vào) |
| `server/store-json.js` | kho file JSON – **chỉ cho bản thử / kiểm thử** |
| `server/schema.sql` | bảng PostgreSQL `km_*` + gợi ý câu lệnh cho `store-postgres.js` |
| `server/index.js` | cửa vào: `createPromo(...)` |
| `public/admin-khuyen-mai.html`, `admin-km*.js`, `admin-km.css` | trang quản trị `/admin/khuyen-mai` |
| `public/su-kien.css` | kiểu trang sự kiện + khối flash (nạp sau `/css/style.css`) |
| `test/*.test.mjs` | kiểm thử `node --test`; `test/_du-lieu.mjs` là dữ liệu giả dùng chung |

## Thứ tự tính tiền và quy tắc không cộng dồn (theo HCK `js/app.js` + `checkout.html`)

1. **Giá đơn vị:** flash sale đang chạy. Nhiều đợt cùng sản phẩm → lấy giá thấp nhất. Giảm % làm tròn 100đ (như "giờ vàng" HCK). Giá flash ≥ giá thường thì bỏ qua.
2. **Combo:** đủ bộ trong giỏ thì cả bộ tính giá combo, **chỉ khi rẻ hơn** giá đang tính (kể cả giá flash). Nhiều bộ tranh cùng món → bộ tiết kiệm nhiều nhất trước.
3. **Mua nhiều giảm %** (HCK "mua từ 2 giảm 3%"), tắt sẵn. Phần đã vào combo không tính. → `base` = tạm tính − combo − mua nhiều.
4. **Mỗi đơn 1 mã.** Mã theo sản phẩm tính trên phần tiền của sản phẩm áp dụng (theo tỉ lệ, như HCK). **Ưu đãi hạng** = base × %; hạng và mã không cộng dồn (trừ khi bật): lấy mức lợi hơn, bằng nhau giữ hạng.
5. **Quà:** các chương trình không cộng dồn, lấy chương trình có giá trị quà cao nhất (số quà × giá trị 1 phần quà); chương trình "cộng dồn" ghép thêm. Mã giảm tiền chặn quà; mã chỉ freeship thì không. Khách có hạng không nhận chương trình "chỉ khách chưa có hạng". Khách được chọn "giảm % thay quà" nếu chương trình cho. Món trong combo không tính quà.
6. **Ship:** miễn khi mã freeship / mã freeship công khai tự áp (không giới hạn lượt) / tạm tính − giảm ≥ mức miễn phí.
7. **Tổng** = max(0, tạm tính − giảm) + ship.

Sự kiện bật "tạm dừng chương trình thường ngày": trong giờ sự kiện chỉ flash sale / quà gắn sự kiện đó chạy (HCK `SU_KIEN`).

### Giá gạch ngang
- Chỉ in **giá thật**: giá bán thường ngày khi sản phẩm đang flash sale; hoặc `compareAt` (giá trước giảm admin tự nhập) khi bật "In giá trước giảm" (tắt sẵn, như HCK `SITE.showOldPrice = false`); combo gạch tổng giá bán lẻ thật.
- Không bao giờ tự nhân 1,25. Không in `.card-meta` ("★ · Đã bán").

## `tinhGio(cart, ctx)`

```js
import { tinhGio } from './server/pricing.js';
const r = tinhGio([{ id: 1, v: 0, q: 2 }], {
  now: Date.now(),                    // bắt buộc
  products,                           // [{ id, name, slug, price, image, stock?, hidden?, compareAt?, variants?: [{label, price, oos?}] }]
  promo,                              // await km.service.loadPromo()
  coupon: 'GIAM10',
  customer: { phone, verified, spend, hasOrdered },   // hoặc null
  couponUsage: { total, byCustomer },
  shipping: { fee: 30000, freeshipMin: 500000 },
  giftChoice: 'qua' | 'giam', giftOption: 'Vị cam',
});
// r: lines[{id,v,qty,price,regularPrice,strikePrice,flash,comboQty,...}], errors, subtotal, combos, comboDiscount, multiBuyDiscount, base,
//    coupon, couponMsg, couponDiscount, couponFreeship, tier{label,pct,applied,amount}, gift{qty,description,options,chosen,hint,blockedReason,...},
//    giftDiscount, discount (tổng mọi khoản giảm), shipping, freeshipMin, freeshipBy, total, breakdown[{label, amount}]
```

## API

| Method | Đường dẫn | Quyền | Việc |
|---|---|---|---|
| GET | `/api/khuyen-mai/flash-sale` | công khai | đợt đang chạy (hoặc sắp chạy): `dataEnd`, sản phẩm + giá |
| GET | `/api/khuyen-mai/gia?ids=1,2` | công khai | giá hiển thị + giá gạch thật |
| GET | `/api/khuyen-mai/ma?sp=<id>` | công khai | mã công khai (không bao giờ có mã riêng tư) |
| GET | `/api/khuyen-mai/combo` | công khai | combo đang bán, rẻ hơn giá lẻ |
| POST | `/api/khuyen-mai/tinh-gio` | công khai | `{items, coupon, phone?, province?, giftChoice?, giftOption?}` → dạng `/api/quote` + khối `km` |
| GET | `/su-kien/:slug` | công khai | trang sự kiện (HTML). `?xem-thu=1` + quyền xem = xem trước khi mở |
| GET | `/admin/khuyen-mai` | `promo.view` | trang quản trị |
| GET | `/api/khuyen-mai/admin/all` | `promo.view` | toàn bộ dữ liệu + sản phẩm + số lượt mã |
| POST | `/api/khuyen-mai/admin/:kind` | `promo.edit` | lưu `flash` / `combo` / `coupon` / `gift` / `event` |
| POST | `/api/khuyen-mai/admin/:kind/:id/off` | `promo.edit` | `{off}` tắt/bật (sự kiện: ẩn/hiện) |
| POST | `/api/khuyen-mai/admin/:kind/:id/delete` | `promo.edit` | xoá |
| POST | `/api/khuyen-mai/admin/settings` | `promo.edit` | hạng khách, quy tắc dùng chung, mua nhiều, giá gạch |
| POST | `/api/khuyen-mai/admin/thu` | `promo.view` | tính thử một giỏ (không tạo đơn) |
| GET | `/api/khuyen-mai/admin/log` | `promo.view` | nhật ký thay đổi |

Lệnh ghi chỉ nhận `Content-Type: application/json` (chặn CSRF cơ bản). Trang sự kiện không tồn tại / chưa tới ngày hiện / đang ẩn → `next()` cho trang 404 của Polome; đã kết thúc → 410 + noindex.

## Hàm cho máy chủ Polome (`createPromo` trả về)

| Hàm | Gọi ở đâu |
|---|---|
| `km.quote(body, user)` | trong `POST /api/quote` – trả đúng dạng Polome đang dùng |
| `km.placeOrder(orderCode, body, user)` | trong `POST /api/orders`, **trước** khi lưu đơn. `ok:false` → báo khách, không lưu |
| `km.orderStatusChanged(code, status)` | mọi chỗ đổi trạng thái đơn (`cancelled` / `returned` trả lượt mã) |
| `km.countdownAttr()` | template trang chủ: `{ 'data-end': ISO }` hoặc `null` (ẩn đồng hồ) |
| `km.flashBlockHtml()` | template trang chủ: cả khối flash sale |
| `km.displayPrices(ids)` | thẻ / trang sản phẩm: giá + giá gạch thật |
| `km.sitemap()` | `sitemap.xml`: trang sự kiện được phép index |

Hook gói cần (truyền khi tạo): `listProducts()` bắt buộc; `customerInfo(phone)` → `{ spend, hasOrdered }` (tổng chi tiêu đơn không huỷ/hoàn – dùng cho hạng và mã "đơn đầu"); `shippingFor({ items, province, subtotal })` → `{ fee, freeshipMin }`. Hook router: `getCurrentUser(req)`, `isAdmin(req)`, `can?(req, perm)`, `adminName?(req)`, `renderPage?({ title, head, body, req })`.

## Bản vá `/js/app.js` của Polome (hiện từng dòng giảm và quà ở giỏ / thanh toán)

`/api/quote` mới vẫn trả `subtotal, discount, coupon, couponMsg, shipping, total, freeshipMin, lines, errors` nên `app.js` cũ chạy được, nhưng gộp mọi khoản giảm vào một dòng "Giảm giá (mã)". Muốn hiện từng dòng, thay thân hàm `sumRows(q)`:

```js
function sumRows(q) {
  const left = q.freeshipMin - (q.subtotal - q.discount);
  const rows = (q.km && q.km.breakdown) || [];
  const g = q.km && q.km.gift;
  return (q.shipping && left > 0 ? `<div class="ship-hint">🚚 Mua thêm <b>${money(left)}</b> để được miễn phí giao hàng</div>` : '') +
    (g && g.qty ? `<div class="gift">🎁 Tặng ${esc(g.description)}${g.options.length > 1 ? ' – chọn: ' + esc(g.options.join(' / ')) : ''}</div>` : g && g.hint ? `<div class="ship-hint">🎁 ${esc(g.hint)}</div>` : '') +
    rows.map((r) => `<div class="${r.key === 'total' ? 'total' : ''}"><span>${esc(r.label)}</span><span>${r.key === 'shipping' && r.free ? 'Miễn phí' : (r.amount < 0 ? '−' : '') + money(Math.abs(r.amount))}</span></div>`).join('');
}
```

Muốn khách chọn quà / "giảm % thay quà": gửi thêm `giftOption`, `giftChoice` trong body `/api/quote` và `/api/orders` (bản thử `demo/tai-nguyen/app.js` có ví dụ).

## Dữ liệu (xem chú thích trong `server/config.js`)

- **flash**: `{ id, name, start, end, dailyFrom, dailyTo, items: [{productId, variant|null, pct|price}], showOnHome, eventId, off }`
- **combo**: `{ id, name, price, items: [{productId, variant|null, qty}], start?, end?, note, off }`
- **coupon** (khoá = `code`): `{ code, name, scope: shop|product|private, type: percent|fixed|ship, value, max, min, start, end, products, firstOrderOnly, totalLimit, oncePerCustomer, description, off }`
- **gift**: `{ id, name, start, end, kind: amount|count, scope: products|order, tiers: [{min, qty}], mainProducts, exclude, unit, keyword, factors, giftName, giftOptions: [{label, productId?}], giftValue, stack, orDiscountPct, newCustomersOnly, eventId, off }`
- **event**: `{ id, slug, title, tagline, description, banner, bannerAlt, showFrom, start, end, products, blocks: [{title, lines, products}], rules, noindex (mặc định true), pauseRegular, hidden }`
- **settings**: `{ tiers: { enabled: false, verifiedOnly: true, levels }, rules: { tierWithCoupon, giftWithCoupon, giftWithFreeship, giftWithTier }, multiBuy, display: { showCompareAt } }`
- Giờ lưu là mili giây (UTC). Admin nhập `YYYY-MM-DDTHH:mm` được hiểu là **giờ Việt Nam**; HTML in ISO có `+07:00`.

## Cấu hình (biến môi trường, đều tuỳ chọn, không có bí mật)

| Biến | Mặc định | Việc |
|---|---|---|
| `POLOME_KM_SITE_URL` | trống | gốc web cho `canonical` / `og:url` trang sự kiện |
| `POLOME_KM_SHOP_NAME` | Polome | tên shop ở tiêu đề trang sự kiện |
| `POLOME_KM_SHIP_FEE` | 30000 | phí ship dự phòng khi chưa có `hooks.shippingFor` |
| `POLOME_KM_FREESHIP_MIN` | 500000 | mức miễn phí ship dự phòng |

Đọc bằng `configFromEnv()` rồi truyền vào `createPromo({ ...configFromEnv(), store, hooks })`.
