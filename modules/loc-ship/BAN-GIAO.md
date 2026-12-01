# Bàn giao: gói 04 "Lọc theo tuổi – Địa chỉ 2 cấp – Phí ship" cho Polome

File này viết cho Claude (hoặc dev) sẽ gắn gói vào code thật của Polome. Đọc hết file này, rồi đọc `README.md` (API, hàm, cấu hình, bảng dữ liệu). Trả lời chủ shop bằng tiếng Việt, ngắn gọn, không dùng thuật ngữ khó: chủ shop không rành kỹ thuật.

## 1. Bối cảnh

- **Polome** là shop online bán đặc sản, thực phẩm và hàng mẹ bé, đang chạy ở `http://160.250.4.124` (Node sau nginx, HTML render phía máy chủ). Chưa có tên miền, chưa có HTTPS.
- Gói làm lại 4 tính năng của shop cũ **Hương Chất Kids** (HCK, cùng chủ, cùng hàng), bản code 20/10/2026: chọn sản phẩm theo tuổi bé, lọc theo nhu cầu / thương hiệu / độ tuổi, địa chỉ 2 cấp tỉnh → xã, phí ship theo tỉnh + freeship + hoả tốc Hà Nội.
- Gói được viết khi **chưa có code Polome**. Mọi chỗ nối với Polome là hook hoặc vài dòng sửa ghi rõ bên dưới. Những gì biết về Polome chỉ là quan sát từ ngoài (mục con bên dưới).
- Trạng thái: **29/29 bài `node --test` đạt** (01/12/2026, Node 24). Bản thử chạy được, đã gọi thử bằng curl: trang chủ, lọc, thanh toán, `/api/quote`, `/api/orders`, quyền quản trị. **Chưa kiểm**: `server/express-router.js` chưa chạy với Express thật; giao diện chưa mở bằng trình duyệt (máy làm gói thiếu RAM), mới kiểm HTML trả về.

### Điều đã biết về Polome (quan sát từ ngoài, 01/12/2026, cần kiểm lại trong code)

- Trang `/san-pham` có 4 trang (`?page=`), cột `aside.filters` gồm Danh mục (link `/danh-muc/<slug>`), Khoảng giá (`?min=&max=`), `?sale=1`; thanh sắp xếp `?sort=`. Lưới `.grid.g4 > article.card`.
- Mỗi trang sản phẩm đã có "Thương hiệu" và "Xuất xứ" trong `dl.specs`. Tên hãng Polome ghi **trùng khớp** nhãn hãng trong gói (đã so 66/69; 3 sản phẩm Polome không ghi hãng). Nếu CSDL Polome có cột hãng, có thể dùng cột đó thay `thuongHieu` của gói.
- `/thanh-toan`: `form#checkout` có `select[name=province]` với **đúng 34 tên tỉnh** trùng `data/dia-chi.json`, `input[name=address]` ("Số nhà, đường, phường/xã"), mục "Thanh toán" là `<h2>`. Tóm tắt đơn ở `aside.summary .sum-rows`.
- `/js/app.js`: `refresh()` gọi `POST /api/quote` với `{ items, coupon }`, nhận `{ lines, subtotal, discount, coupon, couponMsg, shipping, total, freeshipMin, errors }`. Submit gửi `{ ...FormData, items, coupon }` lên `POST /api/orders`, nhận `{ ok, url }`. Lưu `localStorage.ship = { name, phone, email, province, address }`.
- Thanh trên cùng và chân trang ghi "Freeship đơn từ 500K". Hotline 0900 000 000 là số tạm.

## 2. Gói làm gì (tóm tắt)

- Trang chủ: khối "Chọn sản phẩm theo tuổi bé" (6 chặng tuổi + "Mẹ bầu & mẹ bỉm"), HTML do máy chủ tạo.
- `/san-pham` và `/danh-muc/<slug>`: thêm 3 nhóm lọc Độ tuổi / Nhu cầu / Thương hiệu vào `aside.filters` sẵn có, dạng link như nhóm "Khoảng giá" (chạy không cần JS, giữ tham số `q`, `min`, `max`, `sale`, `sort`). Chip "đang lọc", lời nhắc khi lọc bé dưới 1 tuổi.
- `/thanh-toan`: script thêm ô "Phường / Xã" (3.321 xã), mục "Vận chuyển" (tiêu chuẩn / hoả tốc), ô ẩn `addressStored = "Tỉnh|Xã|Số nhà"`.
- Máy chủ: `loc.quote()` tính phí ship, `loc.checkAddress()` kiểm địa chỉ. Hà Nội 30.000đ cố định; tỉnh khác theo bảng GHN, tối thiểu 30.000đ; miễn phí từ 500.000đ (sau giảm giá); hoả tốc Hà Nội 35.000đ, không miễn phí.
- `/admin/loc-ship`: sửa mức phí, bảng giá, nhãn từng sản phẩm, xem nhật ký.
- `data/san-pham-meta.json`: nhãn + cân nặng của đủ 69 sản phẩm Polome: 53 chép từ HCK (cùng sản phẩm), 16 máy gợi ý, chờ chủ shop xác nhận.

## 3. Việc cần làm, theo thứ tự

**Bước 0 – Khảo sát code Polome, chưa sửa gì.** Ghi lại: framework (Express hay khác; khác thì viết adapter theo `server/routes.js` + `express-router.js`), loại CSDL, cách render trang `/`, `/san-pham`, `/danh-muc/:slug`; code của `POST /api/quote` và `POST /api/orders` (tính tiền hàng, mã giảm giá, phí ship hiện tại, cột lưu địa chỉ); bảng sản phẩm có cột hãng, phân loại (giá phân loại đầu) không; session admin. Báo chủ shop 5–7 dòng trước khi sửa.

**Bước 1 – Kho dữ liệu.** Chạy `server/schema.sql` (PostgreSQL; MySQL xem ghi chú). Viết `store-postgres.js` có **đúng các hàm** của `server/store-json.js` (cuối `schema.sql` có bảng ánh xạ). Không dùng `store-json.js` trên web thật.

**Bước 2 – Khởi tạo, gắn router.**

```js
import { createLocShip } from './modules/04-loc-dia-chi-ship/server/index.js';
const loc = createLocShip({ store, hooks: { listProducts } });   // listProducts() → [{ id, slug, name, category, price, variants?:[{name, price}], hidden }]
app.use(loc.router({ express, hooks: { isAdmin, can, adminName } }));   // trước route 404
```

**Bước 3 – Trang chủ và trang danh sách (máy chủ).**
- Trang chủ: `const ageHtml = await loc.homeAgeChooser();` chèn sau khối danh mục (`section.cats-strip`).
- `/san-pham`, `/danh-muc/:slug`: sau khi lọc theo danh mục/giá/khuyến mãi, **trước** sắp xếp và chia trang: `const f = await loc.listing({ products, query: req.query, path: req.path });` rồi dùng `f.list` thay `products`; chèn `f.html.groups` cuối `aside.filters`, `f.html.chips` + `f.html.callout` trên lưới; `f.title` (nếu có) làm H1 và `<title>`. Thêm `<meta name="robots" content="noindex,follow">` khi `f.active` (tránh Google lập chỉ mục mọi tổ hợp lọc). Link chia trang phải giữ `age`, `need`, `brand`.
- Thêm `<link rel="stylesheet" href="/loc-ship/assets/loc-ship.css?v=1">` vào layout chung.
- Tuỳ chọn: nhãn tuổi trên thẻ sản phẩm bằng `renderAgeChip(p)` (sản phẩm đã qua `listing`), chèn vào `.card-meta`.

**Bước 4 – Trang thanh toán (trình duyệt).** Thêm `<script src="/loc-ship/assets/dia-chi-checkout.js?v=1" defer></script>` vào `/thanh-toan` (và `/gio-hang` để giỏ hiện phí theo tỉnh đã lưu), đặt **trước** thẻ `/js/app.js` (cả hai `defer` → chạy đúng thứ tự, `window.PolomeShip` có sẵn khi app.js gọi `/api/quote` lần đầu). Sửa 3 chỗ trong `/js/app.js` (mẫu đầy đủ: `demo/assets/polome-lite.js`, tìm `[GÓI 04]`):
1. `refresh()`: `post('/api/quote', { items: Cart.get(), coupon: Cart.coupon.get(), ...(window.PolomeShip ? PolomeShip.quoteFields() : {}) })`.
2. `sumRows()`: ô phí ship hiện `q.shippingText || (q.shipping ? money(q.shipping) : 'Miễn phí')` (để thấy "từ 30.000₫ · theo địa chỉ" khi chưa chọn tỉnh).
3. Trong `refresh()` sau khi có `q`: `window.PolomeShip && PolomeShip.setQuote(q.ship);` và trong khối trang thanh toán: `document.addEventListener('polome-ship:change', () => refresh(render));`.

**Bước 5 – Máy chủ `/api/quote` và `/api/orders`.** Mẫu chạy được: `demo/server.mjs` hàm `polomeQuote` và nhánh `/api/orders`.
- `/api/quote`: sau khi có `subtotal`, `discount`: `const ship = await loc.quote({ province: body.province, method: body.shipMethod, subtotal: subtotal - discount, freeshipCoupon, lines })`. Trả thêm `shipping: ship.fee || 0`, `shippingText: ship.text`, `freeshipMin: ship.method === 'express' ? 0 : ship.freeshipFrom`, `total: subtotal - discount + (ship.fee || 0)`, `ship`. `lines` cần `slug, category, qty, price, basePrice` (basePrice = giá phân loại đầu). `freeshipCoupon` = mã giảm giá của Polome là loại miễn phí ship (nếu có).
- `/api/orders`: `const addr = loc.checkAddress(body, { requireWard: 'ward' in body });` sai thì trả `{ ok:false, error: addr.msg }`. Lưu `addr.stored` vào cột địa chỉ của đơn (hoặc thêm cột `ward` nếu Polome tách cột). **Tính lại ship ở máy chủ** bằng `loc.quote` (không tin số từ trình duyệt); `ship.fee === null` thì từ chối. Lưu `ship.method` và `ship.fee` vào đơn. Nếu đã gắn gói 01 (đối tác): `goodsTotal` vẫn là tiền hàng không gồm ship.
- `requireWard: 'ward' in body`: khi script chưa tải được (không có ô xã), đơn vẫn đặt được với địa chỉ `Tỉnh||Số nhà`.

**Bước 6 – Menu admin.** Thêm link "Phí ship & nhãn lọc" → `/admin/loc-ship`. Quyền: `locship.view`, `locship.settings` (không có `can` thì dùng `isAdmin`).

**Bước 7 – Kiểm thử.** `node --test` trong thư mục gói: phải 29/29. Chạy test sẵn có của Polome. Thử tay ở 390px và 1280px: chọn tỉnh → xã → hoả tốc (chỉ Hà Nội bấm được) → mã freeship → đặt đơn; đơn ở tỉnh xa, đơn nặng; lọc tuổi + nhu cầu + hãng rồi chuyển trang 2; zoom 200%; dùng bàn phím. So phí với bảng ở `README.md`.

## 4. Lưu ý khi đẩy lên web thật

- **Không deploy, không push, không chạy migration trên máy chủ thật khi chủ shop chưa đồng ý rõ ràng.** Nói rõ sẽ đổi gì trước khi làm.
- **Sao lưu CSDL** trước khi chạy `schema.sql`. Gói chỉ thêm bảng `loc_*`. Sao lưu `/js/app.js` và các file trang trước khi sửa.
- **Đổi phí ship là đổi tiền khách trả.** Trước khi lên: chủ shop xác nhận ngưỡng freeship và bảng giá (mục 6). Sau khi lên: đặt 2–3 đơn thử (Hà Nội, tỉnh miền Bắc, TP.HCM) rồi huỷ.
- Kiểm tra sau khi lên: `GET /api/loc-ship/config` trả JSON; `/loc-ship/assets/dia-chi.json` tải được; `/admin/loc-ship` chỉ vào được khi đăng nhập admin; `/san-pham?age=1-3y` có nhóm lọc; trang thanh toán có ô xã.
- **Gỡ nhanh**: bỏ thẻ `<script>` trang thanh toán + bỏ 3 dòng sửa trong `app.js` + bỏ phí `loc.quote` (quay lại cách tính cũ) + bỏ `app.use(loc.router(...))`. Bảng `loc_*` để lại không sao.
- Đổi JS/CSS của gói thì tăng `?v=`. `dia-chi.json` được giữ 1 ngày trong trình duyệt.

## 5. Thông tin bí mật cần chủ shop cung cấp

Gói **không có bí mật nào** (không API trả phí, không mật khẩu). Các giá trị dưới đây đều "không bí mật"; để trống thì dùng mặc định. Chủ shop cũng sửa được các mức phí ở `/admin/loc-ship` mà không cần đụng biến môi trường.

| Biến môi trường | Dùng để làm gì | Lấy ở đâu | Bắt buộc? | Để trống thì sao |
|---|---|---|---|---|
| `POLOME_SHIP_FREESHIP_FROM` (không bí mật) | Đơn từ bao nhiêu đồng thì miễn phí ship | Chủ shop quyết, ghi số đồng không dấu chấm (vd 500000) | Tuỳ chọn | 500.000đ |
| `POLOME_SHIP_HANOI_FEE` (không bí mật) | Phí ship cố định Hà Nội | Chủ shop quyết theo hợp đồng vận chuyển | Tuỳ chọn | 30.000đ |
| `POLOME_SHIP_MIN_FEE` (không bí mật) | Phí ship tối thiểu tỉnh khác | Như trên | Tuỳ chọn | 30.000đ |
| `POLOME_SHIP_HOME_PROVINCES` (không bí mật) | Tỉnh gửi hàng ("nội tỉnh") | Nơi đặt kho, vd `Hà Nội` | Tuỳ chọn | Hà Nội |
| `POLOME_SHIP_CARRIER` (không bí mật) | Tên hãng hiện cạnh phí | Tên hãng đang dùng (GHN, GHTK…) | Tuỳ chọn | GHN |
| `POLOME_SHIP_EXPRESS_ENABLED` (không bí mật) | Bật/tắt giao hoả tốc | `1` = có, `0` = không | Tuỳ chọn | Bật |
| `POLOME_SHIP_EXPRESS_FEE` (không bí mật) | Phí hoả tốc | Giá shipper nội thành shop đang trả | Tuỳ chọn | 35.000đ |
| `POLOME_SHIP_EXPRESS_PROVINCES` (không bí mật) | Tỉnh có hoả tốc | Danh sách cách nhau dấu phẩy | Tuỳ chọn | Hà Nội |
| `POLOME_SHIP_HOTLINE` (không bí mật) | Nút "Gọi" ở lời nhắc bé dưới 1 tuổi | Số hotline thật của shop | Tuỳ chọn | Ẩn nút gọi |
| `POLOME_SHIP_ZALO_URL` (không bí mật) | Nút "Nhắn Zalo" ở lời nhắc | Mở Zalo OA/Zalo shop → Chia sẻ → Sao chép link (bắt đầu `https://zalo.me/`) | Tuỳ chọn | Ẩn nút Zalo |

## 6. Chủ shop chưa quyết (đừng tự đoán, hỏi khi cần)

1. **Ngưỡng miễn phí ship**: 500.000đ (web Polome đang ghi) hay 3.000.000đ (HCK)? Gói đặt 500.000đ.
2. **Hãng và bảng giá vận chuyển** của Polome; gửi hàng từ đâu (gói giả định Hà Nội, bảng GHN của HCK 07/11/2025).
3. **Hoả tốc**: có làm không, phí 35.000đ, chỉ Hà Nội? Chữ "đặt trước 16h" chỉ là ghi chú, gói không chặn theo giờ.
4. **16 sản phẩm cần xác nhận nhãn** (dòng vàng ở `/admin/loc-ship` › Nhãn sản phẩm): Lotte Háu Ăn, gạc nhung hươu canxi Sumo, combo váng sữa + men Sysy, Hexacare bé gái, 2 DayCell, AVCA, 6 MaBelle, nước tẩy trang Hiskin, ELBAONO, Diego dalla Palma. (Gói 02 cũng hỏi tuổi của 3 sản phẩm đầu: trả lời một lần cho cả hai.)
5. **Cân nặng**: miến gà (Polome bán theo thùng, HCK tính 600g/gói), váng sữa Calciumore (HCK 700g, Polome bán hộp 90 gói), 14 sản phẩm chưa có cân (dùng mức theo danh mục). Nhờ kho cân lại các sản phẩm bán nhiều.
6. **Sữa công thức ở chặng 0–6 và 6–12 tháng**: gói đang **ẩn** (khác HCK) vì quy định quảng cáo sữa cho trẻ nhỏ; hỏi luật sư. Đây không phải tư vấn pháp lý.
7. **Hotline / Zalo thật** cho nút ở lời nhắc "Bé dưới 1 tuổi" (`POLOME_SHIP_HOTLINE`, `POLOME_SHIP_ZALO_URL`). Lời nhắc ghi "Shop tư vấn miễn phí": Polome có người tư vấn không?
8. Bắt buộc chọn phường/xã khi đặt hàng (gói đang bắt buộc khi script chạy)?
9. Thảm ngải cứu: HCK để hãng "Nhập khẩu" nhưng trang Polome ghi xuất xứ Việt Nam.

## 7. Phụ thuộc gói khác

- **Gói 02 (đo chỉ số bé)** có danh sách tuổi/nhu cầu sản phẩm riêng (`public/do-chi-so/cau-hinh.js`, cùng mã tuổi, cùng slug). Nên dùng **một nguồn**: gói 02 đọc nhãn từ gói này (`GET /api/loc-ship/products?age=…` hoặc `data/san-pham-meta.json` + bảng `loc_product_meta`), để chủ shop chỉ sửa ở `/admin/loc-ship`.
- **Gói 03 (sửa lỗi trước khi lên web)**: quy định về sữa cho trẻ dưới 24 tháng; hotline/Zalo thật lấy từ thông tin người bán (gói 05).
- **Gói 01 (đối tác)**: không phụ thuộc; chỉ cần giữ `goodsTotal` không gồm ship.
- Gói này **không cần** gói nào khác để chạy.

**Chưa làm:** kho PostgreSQL thật; nối địa chỉ 2 cấp vào trang `/tai-khoan` phía máy chủ (script tự gắn vào mọi `select[name=province]`, nhưng lưu hồ sơ cần dev nối `checkAddress`); chèn nhãn tuổi vào thẻ sản phẩm (có hàm `renderAgeChip`, chưa gắn); máy tính thử phí trong trang quản trị; chặn hoả tốc theo giờ; kiểm giao diện bằng trình duyệt.

## 8. Báo lại cho chủ shop

Gồm 4 ý:
- đã gắn gì, ở file nào của Polome;
- kết quả `node --test` và kết quả thử tay (kèm 3 đơn thử và phí ship của từng đơn);
- những gì còn chờ chủ shop quyết (mục 6);
- đã đẩy lên web chưa, và cách gỡ nhanh (mục 4).
