# Bàn giao: gói 14 "Mua kèm tiết kiệm – Sản phẩm tương tự" cho Polome

File này viết cho Claude (hoặc dev) sẽ gắn gói vào code thật của Polome. Đọc hết file này, rồi đọc `README.md` (luật, hook, API, cấu hình). Trả lời chủ shop bằng tiếng Việt có dấu, câu ngắn, không thuật ngữ khó.

## 1. Bối cảnh

- **Polome** là shop online bán đặc sản, thực phẩm và hàng mẹ bé, đang chạy ở `http://160.250.4.124` (Node sau nginx, HTML render phía máy chủ). 69 sản phẩm, chỉ thanh toán khi nhận hàng.
- Gói làm lại 2 tính năng của shop cũ **Hương Chất Kids** (HCK, cùng chủ, cùng hàng), bản code 20/10/2026, file `product.html`: khối **"Mua kèm tiết kiệm"** (sản phẩm đang xem + 2 món, tick chọn, thêm cả bộ vào giỏ 1 chạm) và khối **"Sản phẩm tương tự"** (HCK gọi "Mẹ cũng hay xem").
- Gói được viết khi **chưa có code Polome**. Mọi chỗ nối là hook hoặc vài dòng chèn ghi rõ bên dưới.
- Trạng thái: **22/22 bài `node --test` đạt** (01/12/2026). Bản thử chạy được, đã gọi thử bằng curl: trang sản phẩm (bộ theo combo, bộ tự động, bộ shop đặt, không có bộ), API công khai, API quản trị (lưu, báo lỗi, chặn khi không gửi JSON), trang `/admin/mua-kem`, chặn đọc file ngoài thư mục. **Chưa thử bằng trình duyệt** (máy làm gói thiếu RAM): phần tick/bỏ tick, đổi phân loại và nút thêm giỏ chỉ được kiểm bằng kiểm thử hàm `matchCombo` và đọc mã. Cần thử tay ở bước 6.

### Điều đã biết về Polome (quan sát từ ngoài, 01/12/2026, cần kiểm lại trong code)

- `/js/app.js?v=3`: giỏ ở `localStorage.cart` = `[{id, v, q}]`, `window.Cart.add(id, v, q)` gộp dòng cùng `id` + `v`; thông báo bằng phần tử `.toast`; số trên icon giỏ là `.cart-count`. Nút `.add-cart[data-id]` thêm phân loại 0.
- Trang sản phẩm: `.pd-info` gồm `h1`, `#pPrice`, `#pOld`, `.variants > button[data-i][data-price][data-old]` (nút đang chọn có class `on`), `#pQty`, `#pAdd`, `#pBuy`. Sau phần mô tả có sẵn khối `section.block > .block-hd h2 "Sản phẩm cùng loại" + .grid.g5 > article.card ×5`.
- Thẻ sản phẩm: `article.card > a.card-img (img 300×300 lazy, span.tag-hot / tag-off) + .card-body > a.card-name, .price b (s), button.btn.btn-sm.btn-block.add-cart[data-id]`. Sản phẩm nhiều phân loại ghi giá "Từ …".
- Trang đã tải `/doi-tac/assets/ref-capture.js` (gói 01 đã được gắn) → các gói đang được gắn dần.

## 2. Gói làm gì (tóm tắt)

- **Mua kèm tiết kiệm** (dưới `.pd-info`): sản phẩm đang xem (luôn tick) + tối đa 2 món kèm (tick sẵn, bỏ được). Chọn món theo thứ tự: bộ shop đặt ở `/admin/mua-kem` → combo đang bán của gói 09 có chứa sản phẩm → luật HCK (cùng độ tuổi, khác danh mục, không phải combo, bán chạy). Không có món hợp thì không hiện khối (như HCK).
- Tổng tiền cập nhật khi tick. **"Tiết kiệm" chỉ hiện khi các món đang tick đúng bằng một combo của gói 09 và giá combo rẻ hơn** – không bao giờ tự đặt mức giảm. Nút thêm mọi món đang tick vào giỏ đúng định dạng Polome; món chính theo phân loại khách đang chọn.
- **Sản phẩm tương tự** (thay khối "Sản phẩm cùng loại"): ghim của shop → cùng danh mục hoặc cùng nhu cầu, bán chạy (HCK) → bù cùng độ tuổi. Bỏ hàng ẩn, hàng hết. Tối đa 5 (sửa được 1–12).
- **`/admin/mua-kem`**: cấu hình, đặt bộ riêng / tắt khối / ghim cho từng sản phẩm, xem bộ đang hiện và gợi ý tự động, nhật ký sửa.
- Câu bắt buộc in nguyên văn khi khối có sữa công thức hoặc hàng danh mục `vitamin`.

## 3. Việc cần làm, theo thứ tự

**Bước 0 – Khảo sát code Polome, chưa sửa gì.** Ghi lại: framework (Express hay khác; khác thì viết adapter theo `server/routes.js` + `express-router.js`), CSDL, cách render `/san-pham/:slug` và khối "Sản phẩm cùng loại", bảng sản phẩm có cột số đã bán (`sold`) và tồn kho không, cách đánh dấu sản phẩm ẩn, có cờ "combo" không, layout chung để thêm CSS/JS, cách kiểm đăng nhập admin. Xem gói 04 và 09 đã gắn chưa (mục 7).

**Bước 1 – Kho dữ liệu.** Sao lưu CSDL. Chạy `server/schema.sql` (chỉ thêm bảng `mk_*`). Viết `store-postgres.js` có **đúng các hàm** của `server/store-json.js` (cuối `schema.sql` có bảng ánh xạ).

**Bước 2 – Khởi tạo, gắn router.**

```js
import { createMuaKem } from './modules/14-mua-kem-tuong-tu/server/index.js';
const mk = createMuaKem({
  store,
  hooks: {
    listProducts,                                                    // xem README › Hook; price = giá đang hiện (sau flash sale gói 09)
    listCombos: async () => (await km.service.combos()).list,         // gói 09; chưa có gói 09 thì bỏ dòng này
    getProductMeta: undefined,                                        // bỏ trống = đọc ../04-loc-dia-chi-ship/data/san-pham-meta.json
    freeshipFrom: async () => (await loc.service.getShipConfig()).freeshipFrom,   // gói 04; không có thì bỏ
  },
});
app.use(mk.router({ express, hooks: { isAdmin, can, adminName } }));   // trước route 404
```

Nếu thư mục `modules/` của Polome không đặt gói 04 cạnh gói 14: đặt biến `POLOME_MK_META_FILE` trỏ tới `san-pham-meta.json` của gói 04 (không chép file).

**Bước 3 – Trang sản phẩm (máy chủ).** Trong route `/san-pham/:slug`:
```js
const blocks = await mk.productBlocks(product.id);   // không bao giờ ném lỗi; lỗi → 2 chuỗi rỗng
```
- In `blocks.html.bundle` ngay sau `</div>` của `.pd-info` (trước `.pd-tabs`).
- Thay cả khối `section.block` "Sản phẩm cùng loại" bằng `blocks.html.similar` (chuỗi rỗng → không có khối).
- Layout trang sản phẩm: `<link rel="stylesheet" href="/mua-kem/assets/mua-kem.css?v=1">` và `<script src="/mua-kem/assets/mua-kem.js?v=1" defer></script>` **sau** `/js/app.js` (để dùng `window.Cart`).
- Không sửa được template? Đặt 2 chỗ giữ `<div data-mk-load="bundle" data-key="<slug>"></div>` và `<div data-mk-load="similar" data-key="<slug>"></div>`; script tự tải qua API (kém hơn: nội dung không có sẵn trong HTML cho Google).

**Bước 4 – Không sửa `/js/app.js`.** Gói chỉ ghi giỏ qua `window.Cart.add`. Giá combo do gói 09 tính trong `/api/quote` (nếu gói 09 đã gắn). Chưa có gói 09 → khách vẫn thêm được cả bộ, chỉ không có chữ "tiết kiệm".

**Bước 5 – Menu admin.** Thêm link "Mua kèm & tương tự" → `/admin/mua-kem`. Quyền: `mua-kem.view`, `mua-kem.update` (không có `can` thì dùng `isAdmin`).

**Bước 6 – Kiểm thử.** `node --test` trong thư mục gói: phải 22/22. Thử tay ở 390px và 1280px trên 3 loại trang: (a) sản phẩm nằm trong 1 combo của gói 09 → thấy giá gạch + "tiết kiệm", bỏ tick 1 món → chữ tiết kiệm mất, tổng đổi đúng; (b) sản phẩm có độ tuổi → bộ tự động; (c) miến gà (không có độ tuổi) → không có khối mua kèm. Đổi phân loại → giá món chính trong bộ đổi theo. Bấm nút → `localStorage.cart` có đủ món, số trên icon giỏ tăng, `/gio-hang` hiện đủ và (có gói 09) dòng giảm combo. Thử bằng bàn phím: Tab tới từng ô tick, Space bỏ tick.

## 4. Lưu ý khi đẩy lên web thật

- **Không deploy, không push, không chạy migration trên máy chủ thật khi chủ shop chưa đồng ý rõ ràng.** Nói rõ sẽ đổi gì trước khi làm.
- **Sao lưu CSDL** trước khi chạy `schema.sql` và sao lưu template trang sản phẩm trước khi sửa.
- Gói không đổi giá, không đổi cách tính tiền. Chữ "tiết kiệm" dựa vào combo của gói 09: trước khi lên, mở 1 trang có combo, so số trên khối với số ở `/gio-hang` sau khi bấm thêm cả bộ.
- Kiểm tra sau khi lên: `GET /api/mua-kem/san-pham/<slug>` trả JSON; `/mua-kem/assets/mua-kem.js` tải được; `/admin/mua-kem` chỉ vào được khi đăng nhập admin; trang sản phẩm không lỗi console.
- **Gỡ nhanh**: bỏ 2 chỗ in `blocks.html.*` (trả lại khối "Sản phẩm cùng loại" cũ) + bỏ thẻ `<link>`/`<script>` + bỏ `app.use(mk.router(...))`. Bảng `mk_*` để lại không sao.
- Đổi JS/CSS của gói thì tăng `?v=`. API công khai được cache 60 giây.

## 5. Thông tin bí mật cần chủ shop cung cấp

Gói **không có bí mật nào** (không API trả phí, không mật khẩu, không gửi tin nhắn). Các giá trị dưới đây đều "không bí mật"; để trống thì dùng mặc định. Chủ shop cũng sửa được ở `/admin/mua-kem` › Cấu hình (mức đã lưu ở đó được ưu tiên).

| Biến môi trường | Dùng để làm gì | Lấy ở đâu | Bắt buộc? | Để trống thì sao |
|---|---|---|---|---|
| `POLOME_MK_SIMILAR_MAX` (không bí mật) | Số sản phẩm tối đa trong khối "Sản phẩm tương tự" | Chủ shop chọn 1–12 (web cũ: 5) | Tuỳ chọn | 5 |
| `POLOME_MK_BUNDLE_SIZE` (không bí mật) | Số món đi kèm trong bộ mua kèm | Chủ shop chọn 1–4 (web cũ: 2, tức bộ 3 món) | Tuỳ chọn | 2 |
| `POLOME_MK_FREESHIP_FROM` (không bí mật) | Ngưỡng để nhắc "Mua thêm X để được freeship" dưới tổng tiền bộ | Đúng ngưỡng freeship đang áp dụng (web Polome ghi 500.000đ); ghi số đồng không dấu chấm | Tuỳ chọn | Lấy từ gói 04 nếu dev đã nối; không thì không nhắc |
| `POLOME_MK_META_FILE` (không bí mật) | Đường dẫn file nhãn độ tuổi/nhu cầu của gói 04 | Dev điền nếu đặt gói 04 ở chỗ khác | Tuỳ chọn | `../04-loc-dia-chi-ship/data/san-pham-meta.json` |
| `POLOME_MK_DEMO_PORT` (không bí mật) | Cổng của bản chạy thử | Chỉ dùng trên máy dev | Tuỳ chọn | 5211 |

## 6. Chủ shop chưa quyết (đừng tự đoán, hỏi khi cần)

1. **Bộ mua kèm cho hàng không có độ tuổi.** 42/69 sản phẩm (miến, đặc sản, mỹ phẩm, đồ lót mẹ…) không có độ tuổi trong nhãn của gói 04, nên luật HCK **không tự gợi ý** được bộ nào → không hiện khối. Chủ shop muốn tự đặt bộ ở `/admin/mua-kem`, hay muốn thêm luật tự động riêng cho nhóm này (ví dụ cùng nhu cầu "Dành cho mẹ")?
2. **Combo thật để có chữ "tiết kiệm".** Gói chỉ hiện tiết kiệm khi có combo ở gói 09 (Quản trị › Khuyến mãi › Combo) gồm đúng các món trong bộ. Chủ shop có muốn tạo combo giá gộp cho các bộ hay bán không? Gói không tự đặt mức giảm.
3. **Dùng combo gói 09 làm bộ mua kèm** khi shop chưa đặt bộ riêng (đang **bật**, khác HCK). Tắt ở Cấu hình nếu chủ shop muốn chỉ dùng bộ tự đặt + luật HCK.
4. **"Bán chạy"**: HCK sắp theo số đã bán. Polome có lưu số đã bán không? Nếu không, khối giữ thứ tự sản phẩm Polome trả về (dev có thể tính `sold` từ đơn đã giao).
5. **Sản phẩm tương tự bù theo độ tuổi** khi thiếu (đang bật, khác HCK). Và có muốn bỏ các sản phẩm đã nằm trong bộ mua kèm khỏi khối tương tự không (HCK không bỏ; hàm `similarProducts` có sẵn tuỳ chọn `exclude`)?
6. **Tiêu đề khối**: "Mua kèm tiết kiệm" / "Sản phẩm tương tự" (HCK: "Mẹ thường mua kèm" / "Mẹ cũng hay xem"). Sửa ở Cấu hình.
7. **Sữa công thức ở chặng 0–12 tháng**: như gói 04, gói không dùng chặng này để ghép bộ với sữa công thức (quy định quảng cáo sữa cho trẻ nhỏ). Hỏi luật sư; đây không phải tư vấn pháp lý.

## 7. Phụ thuộc gói khác

- **Gói 04 (lọc theo tuổi, ship)**: nguồn độ tuổi / nhu cầu / danh mục là `04-loc-dia-chi-ship/data/san-pham-meta.json` (đọc trực tiếp, không chép). Nhãn chủ shop sửa ở `/admin/loc-ship` nằm trong kho của gói 04 và **gói 04 chưa có hàm công khai trả nhãn đã sửa**; muốn dùng thì dev thêm vào `04/server/service.js` một hàm trả `[...metaMap().values()]` rồi truyền làm `getProductMeta`. Ngưỡng freeship lấy qua hook `freeshipFrom` từ `loc.service.getShipConfig()`.
- **Gói 09 (khuyến mãi)**: combo đang bán qua `km.service.combos()` (đã lọc combo hết hạn, tắt, có món ẩn, không tiết kiệm). Giá combo được gói 09 áp trong `/api/quote` (`applyCombos`, chỉ khi rẻ hơn giá đang tính kể cả flash sale). Nếu flash sale làm món lẻ rẻ hơn combo, khối mua kèm có thể không hiện tiết kiệm (đúng) nhưng `listProducts` phải trả giá đang hiện để tổng khớp – xem README › Hook. `listProducts` nên trả giá theo `km.displayPrices`.
- **Gói 03 (sửa lỗi trước khi lên web)**: câu bắt buộc về sữa và thực phẩm bảo vệ sức khoẻ.
- Gói này **chạy được không cần** gói 04 và 09 (không có file nhãn → chỉ dùng danh mục; không có combo → không có chữ tiết kiệm).

**Chưa làm:** kho PostgreSQL thật; thử tay trên trình duyệt (máy làm gói thiếu RAM); luật tự động cho hàng không có độ tuổi (mục 6.1); chọn số lượng từng món trong bộ (đang 1 món mỗi loại, hoặc theo số lượng của combo).

## 8. Báo lại cho chủ shop

Gồm 4 ý:
- đã gắn gì, ở file nào của Polome;
- kết quả `node --test` và kết quả thử tay (3 trang ở bước 6, kèm số tiền trên khối và ở giỏ);
- những gì còn chờ chủ shop quyết (mục 6);
- đã đẩy lên web chưa, và cách gỡ nhanh (mục 4).
