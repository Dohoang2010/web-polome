# Gói 04 – Lọc theo tuổi bé, địa chỉ 2 cấp, phí ship (Polome)

Gói rời, làm lại 4 tính năng của shop cũ Hương Chất Kids (HCK, bản code 20/10/2026) cho Polome. Dev của Polome chép thư mục này vào code Polome và gắn theo `CLAUDE.md`.

- Không cần cài thêm gì: Node 18 trở lên, không có thư viện ngoài (Express do Polome truyền vào).
- Không có bí mật nào: mọi biến môi trường chỉ là số tiền, tên tỉnh, hotline.
- Dữ liệu trong bản thử là giả (giá giả). Tên và slug 69 sản phẩm lấy từ trang công khai `http://160.250.4.124/san-pham` ngày 01/12/2026.

---

## Dành cho chủ shop

### Gói này làm gì

1. **Chọn sản phẩm theo tuổi bé** (trang chủ): 6 chặng 0–6 tháng, 6–12 tháng, 1–3, 3–6, 6–12, 12–18 tuổi, cộng ô "Mẹ bầu & mẹ bỉm". Bấm chặng → danh sách hợp tuổi. Chặng chỉ có 1 sản phẩm thì mở thẳng sản phẩm đó.
2. **Lọc theo độ tuổi, nhu cầu, thương hiệu** ở trang Sản phẩm và từng Danh mục, thêm vào cột lọc Polome đang có (danh mục, khoảng giá). Có hàng chip "đang lọc" và nút "Xoá lọc". Lọc bé dưới 1 tuổi thì hiện lời nhắc hỏi bác sĩ / chuyên gia trước khi dùng thực phẩm bổ sung, kèm câu bắt buộc về sữa mẹ.
3. **Địa chỉ 2 cấp tỉnh → xã/phường** (sau sáp nhập 2025: 34 tỉnh/thành, 3.321 xã/phường/đặc khu) ở trang Thanh toán. Khách chọn tỉnh, chọn xã, gõ số nhà. Đơn lưu địa chỉ dạng `Tỉnh|Xã|Số nhà, đường`.
4. **Phí ship theo tỉnh, freeship, hoả tốc Hà Nội**, tính ở máy chủ:
   - Hà Nội: cố định 30.000đ.
   - Tỉnh khác: theo bảng giá GHN (theo vùng và cân nặng đơn) nhưng không thấp hơn 30.000đ.
   - Đơn từ 500.000đ (tiền hàng sau giảm giá): miễn phí giao tiêu chuẩn.
   - Giao hoả tốc 2–4h: chỉ Hà Nội, 35.000đ, không được miễn phí.
5. **Trang quản trị `/admin/loc-ship`**: sửa mọi mức phí, bảng giá hãng, tỉnh có hoả tốc; sửa nhãn tuổi / nhu cầu / thương hiệu / cân nặng của từng sản phẩm; nhật ký ai sửa gì.

### Chạy thử trên máy (không đụng web thật)

Cần Node.js 18 trở lên. Mở cửa sổ lệnh trong thư mục này rồi gõ:

```
node demo/server.mjs
```

Mở trình duyệt vào **http://127.0.0.1:5201/demo** ("Bảng thử"):

1. Bấm "Trang chủ" để xem khối "Chọn sản phẩm theo tuổi bé".
2. Thử các link lọc: bé 0–6 tháng, 1–3 tuổi + tăng chiều cao, nước ép Lotte.
3. Bấm "Bỏ 3 sản phẩm vào giỏ", mở "Thanh toán": chọn tỉnh, chọn xã, đổi giao tiêu chuẩn / hoả tốc, thử mã `FREESHIP` và `GIAM50K`, rồi đặt hàng. Trang cuối hiện địa chỉ đã lưu và phí ship.
4. Bấm "đăng nhập quản trị giả" rồi mở `/admin/loc-ship`.

Dừng bằng Ctrl+C. Bản thử chỉ mở trên máy của bạn (127.0.0.1) và không gửi gì lên web thật.

### Quy tắc lấy từ HCK

| Quy tắc | Cách làm (giống HCK, trừ chỗ ghi "khác HCK") |
|---|---|
| Nhóm tuổi | 0–6 tháng (Sơ sinh), 6–12 tháng (Ăn dặm), 1–3 tuổi (Tập đi), 3–6 tuổi (Mầm non), 6–12 tuổi (Tiểu học), 12–18 tuổi (Tuổi teen). |
| Nhu cầu | 16 nhu cầu của HCK (tăng chiều cao, đề kháng, tăng cân, canxi, D3K2, tiêu hoá, ăn dặm, organic, dành cho mẹ, làm đẹp…). |
| Thương hiệu | Danh sách của HCK + 5 hãng chỉ Polome có (DayCell, AVCA, MaBelle, ELBAONO, Diego dalla Palma). Chỉ hiện hãng đang có hàng. |
| Luật lọc | Trong một nhóm là "hoặc" (1–3 tuổi **hoặc** 3–6 tuổi), giữa các nhóm là "và" (tuổi **và** nhu cầu **và** hãng). |
| Ghi dải tuổi | Gộp như HCK: "6 tháng – 6 tuổi", "0–12 tháng", "Sơ sinh – 3 tuổi". |
| Bé dưới 1 tuổi | Lời nhắc hỏi chuyên gia; **khác HCK**: sữa công thức không hiện ở chặng 0–6 và 6–12 tháng (thận trọng về quảng cáo sữa cho trẻ nhỏ; chờ luật sư). |
| Địa chỉ | 34 tỉnh, 3.321 xã (nguồn provinces.open-api.vn, như HCK). Lưu `Tỉnh\|Xã\|Số nhà`. Đọc được dạng cũ `Tỉnh\|Số nhà` và địa chỉ một dòng. |
| Ship Hà Nội | Cố định 30.000đ, không theo cân nặng. |
| Ship tỉnh khác | Gói đầu tới 2kg theo vùng (nội tỉnh 15.500đ, nội vùng miền Bắc 18.000đ, liên vùng 19.000đ) + mỗi 500g thêm (3.500đ, từ 4kg 5.000đ); không thấp hơn 30.000đ. |
| Cân nặng đơn | Cân 1 sản phẩm (theo sản phẩm, hoặc theo danh mục) × số lượng, phân loại đắt hơn quy đổi theo giá, cộng 100g thùng. |
| Freeship | Tiền hàng sau giảm giá từ ngưỡng → 0đ. **Khác HCK**: ngưỡng 500.000đ (HCK 3.000.000đ) vì web Polome đang ghi "Freeship đơn từ 500K". |
| Hoả tốc | 35.000đ, chỉ Hà Nội, không freeship. Tỉnh khác: ô hoả tốc bị khoá; máy chủ tự đổi về tiêu chuẩn. |
| Chưa chọn tỉnh | Hiện "từ 30.000₫ · theo địa chỉ". |

Bảng giá GHN là của HCK (trên Nhanh.vn, hiệu lực 07/11/2025, đã gồm VAT, gửi từ Hà Nội). Phí thu hộ COD của GHN shop chịu, không cộng vào phí của khách. Polome cần kiểm lại hợp đồng vận chuyển của mình.

### Câu hỏi chủ shop cần trả lời

Xem `CLAUDE.md` mục 6.

---

## Dành cho dev

### File

| File | Việc |
|---|---|
| `server/index.js` | Cửa vào: `createLocShip({ store, hooks, config?, env? })` |
| `server/service.js` | Nghiệp vụ: báo giá, kiểm địa chỉ, lọc, nhãn, cấu hình, nhật ký |
| `server/ship.js` | Hàm thuần tính phí ship (vùng, cân nặng, bảng giá, freeship, hoả tốc) |
| `server/address.js` | Hàm thuần địa chỉ 2 cấp (đọc, lưu, kiểm, đoán tỉnh, tách địa chỉ một dòng) |
| `server/filter.js` | Hàm thuần lọc + HTML nhóm lọc, chip, lời nhắc, khối chọn tuổi, nhãn tuổi trên thẻ |
| `server/taxonomy.js` | Danh sách tuổi, nhu cầu, thương hiệu |
| `server/config.js` | Cấu hình ship mặc định, chuẩn hoá, đọc biến `POLOME_SHIP_*` |
| `server/data.js` | Đọc `data/dia-chi.json` và `data/san-pham-meta.json` |
| `server/routes.js` | Bảng route không phụ thuộc framework |
| `server/express-router.js` | Gắn vào Express (Polome truyền `express` vào) |
| `server/store-json.js` | Kho file JSON (chỉ bản thử / kiểm thử) |
| `server/schema.sql` | Bảng PostgreSQL `loc_*` (+ ghi chú MySQL) |
| `data/dia-chi.json` | 34 tỉnh, 3.321 xã (65 KB) |
| `data/san-pham-meta.json` | Nhãn + cân nặng của 69 sản phẩm Polome (53 theo HCK, 16 cần chủ shop xác nhận) |
| `public/dia-chi-checkout.js` | Script trang thanh toán: ô xã, mục Vận chuyển, `window.PolomeShip` |
| `public/loc-ship.css` | CSS cho nhóm lọc, chip, khối tuổi, mục Vận chuyển (class `lc-*`) |
| `public/admin-loc-ship.*` | Trang quản trị |
| `demo/` | Bản thử `node:http` cổng 5201; `demo/assets/polome-lite.js` = app.js Polome rút gọn có 3 chỗ sửa `[GÓI 04]` |
| `test/*.test.mjs` | 29 bài kiểm thử |

### API

| Method | Đường dẫn | Quyền | Việc |
|---|---|---|---|
| GET | `/api/loc-ship/taxonomy` | công khai | Danh sách tuổi, nhu cầu, thương hiệu |
| GET | `/api/loc-ship/config` | công khai | Ngưỡng freeship, phí từ, hoả tốc (cho script thanh toán) |
| GET | `/api/loc-ship/products?age=&need=&brand=` | công khai | Slug sản phẩm khớp + số đếm (trang dùng JS) |
| POST | `/api/loc-ship/quote` | công khai | Báo giá ship từ giỏ `{ items:[{id,v,q}], province, shipMethod, discount? }` (giá lấy qua `listProducts`) |
| POST | `/api/loc-ship/address/check` | công khai | Kiểm `{ province, ward, address }` → `{ ok, stored, full }` |
| GET/POST | `/api/loc-ship/admin/config` | `locship.view` / `locship.settings` | Xem / lưu cấu hình ship |
| POST | `/api/loc-ship/admin/config/reset` | `locship.settings` | Về mặc định (+ biến môi trường) |
| GET | `/api/loc-ship/admin/meta` | `locship.view` | Bảng nhãn mọi sản phẩm |
| POST | `/api/loc-ship/admin/meta/:slug` | `locship.settings` | Sửa nhãn `{ ages, needs, brand, grams }` |
| POST | `/api/loc-ship/admin/meta/:slug/reset` | `locship.settings` | Bỏ sửa, về nhãn gốc |
| GET | `/api/loc-ship/admin/log` | `locship.view` | Nhật ký |
| GET | `/admin/loc-ship` | `locship.view` | Trang quản trị |
| GET | `/loc-ship/assets/*` | công khai | CSS, JS, `dia-chi.json` |

POST chỉ nhận `Content-Type: application/json` (chặn CSRF cơ bản). `can(req, perm)` không có thì dùng `isAdmin(req)`.

### Hàm dev gọi trong code Polome

```js
const loc = createLocShip({ store, hooks: { listProducts } });

// POST /api/quote và POST /api/orders – subtotal = tiền hàng SAU giảm giá, không gồm ship
const ship = await loc.quote({ province, method: body.shipMethod, subtotal: subtotal - discount, freeshipCoupon,
  lines: lines.map((l) => ({ slug: l.slug, category: l.category, qty: l.qty, price: l.price, basePrice: l.basePrice })) });
// → { fee: number|null, text, method, free, reason, zone, zoneLabel, grams, note, msg?, freeshipFrom, missingToFree, shipFrom, expressAvailable, expressFee }

// POST /api/orders
const addr = loc.checkAddress(body, { requireWard: 'ward' in body });
// → { ok:true, tinh, xa, chiTiet, stored:'Hà Nội|Phường Ba Đình|1 Hoàng Diệu', full } | { ok:false, field, msg }

// GET /san-pham, /danh-muc/:slug – products = danh sách trang đã lọc theo danh mục/giá/khuyến mãi
const f = await loc.listing({ products, query: req.query, path: req.path });
// → { list, state, counts, active, title, html: { groups, chips, callout } }

// GET / – HTML khối "Chọn sản phẩm theo tuổi bé"
const ageHtml = await loc.homeAgeChooser();
```

Tiện ích địa chỉ cho dữ liệu cũ: `loc.service.splitFreeAddress('Số 1 Hoàng Diệu, Phường Ba Đình, Hà Nội')`, `loc.service.provinceFromText(...)`, `parseAddress`, `fullAddress`. Nhãn tuổi trên thẻ sản phẩm: `renderAgeChip(p)` (import từ `server/index.js`).

### Cấu hình

Thứ tự ưu tiên: mặc định trong `server/config.js` → `createLocShip({ config })` → biến `POLOME_SHIP_*` (xem `.env.example`) → mức chủ shop lưu ở `/admin/loc-ship`. Đã lưu trong Quản trị thì biến môi trường không còn tác dụng cho tới khi bấm "Về mặc định".

Trường chính: `freeshipFrom` (0 = tắt), `homeFixedFee`, `minFee`, `homeProvinces`, `regionProvinces`, `rates.{noiTinh,noiVung,lienVung}.{base,per500,per500Heavy}`, `firstWeight`, `heavyFrom`, `packaging`, `defaultGrams`, `gramsByCategory`, `express.{enabled,fee,provinces,label,note}`.

Tuỳ chọn khác của `createLocShip`: `hideInfantFormula` (mặc định `true`), `contact: { hotline, zalo }`.

### Bảng dữ liệu

`server/schema.sql`: `loc_ship_config` (1 dòng JSONB), `loc_product_meta` (nhãn chủ shop sửa, khoá slug), `loc_log`. Gói **không** sửa bảng đơn hàng của Polome: địa chỉ `stored` và phí ship ghi vào cột sẵn có của đơn (xem `CLAUDE.md` bước 5).

### Kiểm thử

```
node --test
```

29 bài: luật ship (Hà Nội cố định, bảng giá + mức tối thiểu, freeship sau giảm giá, hoả tốc, chưa chọn tỉnh, cân nặng, cấu hình), địa chỉ (34/3.321, lưu/đọc, kiểm xã thuộc tỉnh, đoán tỉnh), lọc (URL, hoặc/và, đếm, dải tuổi, HTML có mã hoá), file nhãn 69 sản phẩm, route và quyền quản trị.
