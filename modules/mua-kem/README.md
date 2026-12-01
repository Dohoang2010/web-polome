# Gói 14 – Mua kèm tiết kiệm & Sản phẩm tương tự (Polome)

Hai khối trên trang `/san-pham/<slug>`, chuyển từ Hương Chất Kids (`product.html`, bản 20/10/2026), cộng trang quản trị `/admin/mua-kem`.
Node 18+, ESM, **không có dependency**, không bước build. Bàn giao và thứ tự gắn: xem `CLAUDE.md`.

## Chạy thử

```bash
node demo/server.mjs           # http://127.0.0.1:5211  (dữ liệu GIẢ; bản thử coi mọi người là quản trị)
node demo/server.mjs --reset   # xoá thiết lập đã lưu của bản thử
node --test                    # 22 bài kiểm thử
```

Trang thử: `/` (danh sách ca thử), `/san-pham/<slug>`, `/san-pham/<slug>?tai=api` (tải khối bằng API), `/gio-hang` (xem `localStorage.cart`), `/admin/mua-kem`.

## Luật (giữ như HCK, chỗ khác ghi rõ)

| Khối | Luật |
|---|---|
| Mua kèm – chọn món | (1) Bộ shop đặt ở `/admin/mua-kem` (bỏ món ẩn/hết; còn ≥1 món thì dùng). (2) *Polome thêm:* nếu bật `useCombos`, combo đang bán của gói 09 có chứa sản phẩm này (combo tiết kiệm nhất, mọi món còn bán). (3) Luật HCK: khác sản phẩm, **không phải combo**, **cùng ít nhất 1 độ tuổi**, **khác danh mục**, bán chạy nhất (`sold` giảm dần), lấy 2. Không có món nào → không hiện khối. |
| Mua kèm – tick | Sản phẩm đang xem luôn tick, không bỏ được; món kèm tick sẵn, bỏ được (HCK). |
| Mua kèm – tiền | Tổng = giá × số lượng các món đang tick. **"Tiết kiệm" chỉ hiện khi các món đang tick đúng bằng một combo của gói 09 và giá combo rẻ hơn tổng** (giá gạch = tổng thật, giá trả = giá combo). Không có combo → không có chữ tiết kiệm. Gói 09 tự áp giá combo khi tính giỏ (`applyCombos`), nên số trên khối khớp số ở giỏ. |
| Mua kèm – freeship | Như HCK: "Mua thêm X để được freeship" / "Đủ điều kiện freeship" khi có ngưỡng (cấu hình hoặc hook gói 04). |
| Mua kèm – nút | Thêm mọi món đang tick vào `localStorage.cart` = `[{id, v, q}]`, gộp dòng cùng `id` + `v` (đúng `Cart.add` của Polome `/js/app.js`; dùng `window.Cart` nếu có). Món chính lấy phân loại đang chọn ở `.variants`. Báo "Đã thêm N sản phẩm" + link Giỏ / Thanh toán. |
| Tương tự | Ghim của shop trước; rồi luật HCK: **cùng danh mục HOẶC cùng ít nhất 1 nhu cầu**, bán chạy nhất; *Polome thêm:* thiếu thì bù bằng món cùng độ tuổi (tắt được). Bỏ chính nó, hàng ẩn, hàng hết (tồn ≤ 0 hoặc mọi phân loại hết). Tối đa N (mặc định 5, 1–12). |
| Câu bắt buộc | Khối có sữa công thức (`nhuCau` có `sua-cong-thuc`) → in nguyên câu "Sữa mẹ là thức ăn tốt nhất…". Khối có hàng danh mục `vitamin` → in nguyên câu "Thực phẩm này không phải là thuốc…". |
| Sữa công thức | Như gói 04: sữa công thức không được gắn chặng 0–6 / 6–12 tháng khi so độ tuổi (`hideInfantFormula`, mặc định bật). |

Độ tuổi / nhu cầu / danh mục lấy từ `../04-loc-dia-chi-ship/data/san-pham-meta.json` (không chép sang gói này), hoặc từ hook `getProductMeta()` nếu dev muốn dùng cả nhãn đã sửa trong `/admin/loc-ship`. Danh mục ưu tiên `product.category` của Polome.

## Tệp

| Tệp | Việc |
|---|---|
| `server/index.js` | Cửa vào: `createMuaKem({ store, hooks, config? })` → `{ service, router(), productBlocks(key) }` |
| `server/goi-y.js` | Luật thuần: `enrichProducts`, `autoCompanions`, `pickBundle`, `similarProducts`, `matchCombo`, `bundleTotals`, `isAvailable` |
| `server/render.js` | HTML thuần: `renderCard` (markup `article.card` của Polome), `renderBundleBlock`, `renderSimilarBlock`, `noticeFor` |
| `server/service.js` | Ghép hook + luật + thiết lập; quản trị (`saveOverride`, `saveConfig`…) |
| `server/config.js` | Cấu hình mặc định, `normalizeConfig`, `configFromEnv` |
| `server/routes.js` | Bảng route không phụ thuộc framework, `PERMS` |
| `server/express-router.js` | Router Express (nhận `express` làm tham số) |
| `server/store-json.js` / `schema.sql` | Kho JSON (chỉ thử) / bảng PostgreSQL + ánh xạ hàm |
| `public/mua-kem.js`, `mua-kem.css` | Script + CSS trang sản phẩm |
| `public/admin-mua-kem.html/.css/.js` | Trang `/admin/mua-kem` |
| `demo/` | Bản thử `node:http` cổng 5211, dữ liệu giả |
| `test/` | `goi-y`, `service`, `client` (so `matchCombo` trình duyệt = máy chủ) |

## Hook

| Hook | Bắt buộc | Trả về |
|---|---|---|
| `listProducts()` | Có | `[{ id, slug, name, image, price, compareAt?, stock?, hidden?, category, sold?, isCombo?, variants?: [{label, price, oos?, compareAt?}] }]` – `price` nên là **giá đang hiện trên trang** (sau flash sale của gói 09) |
| `listCombos()` | Không | `(await km.service.combos()).list` của gói 09 (hoặc mảng combo dạng lưu `{id,name,price,items:[{productId,variant,qty}]}`). Thiếu → không bao giờ hiện "tiết kiệm". Lỗi → coi như không có combo. |
| `getProductMeta()` | Không | `[{ slug, danhMuc, doTuoi, nhuCau }]`. Thiếu → đọc file của gói 04. |
| `freeshipFrom()` | Không | Ngưỡng freeship (gói 04: `(await loc.service.getShipConfig()).freeshipFrom`). Chỉ dùng khi cấu hình `freeshipFrom = 0`. |
| Router: `isAdmin(req)` | Có | boolean |
| Router: `can(req, perm)` | Không | `mua-kem.view`, `mua-kem.update` (thiếu → `isAdmin`) |
| Router: `adminName(req)` | Không | tên ghi nhật ký |

## API

| Method | Đường dẫn | Quyền | Việc |
|---|---|---|---|
| GET | `/api/mua-kem/san-pham/:key` | công khai | `key` = id hoặc slug → `{ ok, bundle, similar, html: { bundle, similar } }`; 404 nếu không có/ẩn. Cache 60 giây. |
| GET | `/api/mua-kem/admin/data` | `mua-kem.view` | Cấu hình, mọi sản phẩm + bộ đang hiện + gợi ý tự động + thiết lập riêng, danh sách combo |
| POST | `/api/mua-kem/admin/san-pham/:id` | `mua-kem.update` | `{ companions:[{productId, variant}], bundleOff, pins:[id], note }` |
| POST | `/api/mua-kem/admin/san-pham/:id/reset` | `mua-kem.update` | Bỏ thiết lập riêng |
| POST | `/api/mua-kem/admin/config` | `mua-kem.update` | Lưu cấu hình (giá trị bị ép về khoảng hợp lệ) |
| POST | `/api/mua-kem/admin/config/reset` | `mua-kem.update` | Về mặc định |
| GET | `/api/mua-kem/admin/log` | `mua-kem.view` | 200 dòng nhật ký gần nhất |

Lệnh ghi chỉ nhận `Content-Type: application/json` (415 nếu khác) – chặn CSRF cơ bản. Trang: `GET /admin/mua-kem` (chưa đăng nhập → `/admin/login`), tệp tĩnh `/mua-kem/assets/*`.

## Cấu hình

| Khoá | Mặc định | Biến môi trường |
|---|---|---|
| `bundleEnabled` | `true` | – |
| `bundleSize` | `2` (1–4) | `POLOME_MK_BUNDLE_SIZE` |
| `useCombos` | `true` | – |
| `similarEnabled` | `true` | – |
| `similarMax` | `5` (1–12) | `POLOME_MK_SIMILAR_MAX` |
| `similarFillByAge` | `true` | – |
| `freeshipFrom` | `0` (= lấy hook / không nhắc) | `POLOME_MK_FREESHIP_FROM` |
| `bundleTitle`, `bundleSub`, `similarTitle` | "Mua kèm tiết kiệm", "Thêm cả bộ vào giỏ chỉ 1 chạm…", "Sản phẩm tương tự" | – |

Thứ tự ưu tiên: đã lưu ở Quản trị > biến môi trường > `config` truyền vào > mặc định. `POLOME_MK_META_FILE` đổi đường dẫn file nhãn.

## HTML chèn vào trang

- `html.bundle`: `section.mk-bundle[data-mk-bundle]` – danh sách `input[data-mk-item][data-id][data-v][data-q][data-price]`, tổng `[data-mk-total]`, giá gạch `[data-mk-old]`, tiết kiệm `[data-mk-save]`, nút `[data-mk-add]`. Combo có chứa sản phẩm này nằm trong `data-combos` (JSON đã escape) để trình duyệt so lại khi khách bỏ tick / đổi phân loại. Máy chủ đã tính sẵn số lúc đầu (không JS vẫn thấy đúng tổng).
- `html.similar`: `section.block.mk-similar > .block-hd h2 + .grid.g5 > article.card…` – đúng markup khối "Sản phẩm cùng loại" hiện có của Polome; nút `.add-cart[data-id]` do `/js/app.js` của Polome xử lý.
- Chưa chèn được ở máy chủ: đặt `<div data-mk-load="bundle" data-key="<slug>"></div>` và `<div data-mk-load="similar" data-key="<slug>"></div>`, `mua-kem.js` tự gọi API (1 lần cho cả 2).
