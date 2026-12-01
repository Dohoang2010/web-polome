# Gói "Nội dung & ảnh" cho Polome (banner, thư viện ảnh, Cẩm nang, menu, SEO, ảnh bìa)

Gói rời, chuyển từ cách site cũ Hương Chất Kids (HCK, bản code 20/10/2026) đang làm. Dev Polome chép thư mục này vào code Polome và gắn theo mục "Gắn vào Polome" bên dưới.

- Không cần cài thêm gì: Node 18 trở lên, không có thư viện ngoài (Express do Polome truyền vào).
- Có `sharp` thì gói tự dùng để tạo ảnh WebP; không có thì vẫn chạy (đường lùi bằng Node thuần).
- Tách nền ảnh bằng AI là phần **tuỳ chọn**, chỉ bật khi dev cài thêm gói trên VPS. Không gọi dịch vụ trả phí nào.
- Mọi dữ liệu mẫu đều là giả. Không có tên, logo, hotline, địa chỉ hay ảnh nào của HCK.

---

## Dành cho chủ shop

### Gói này làm gì

Trang quản trị mới `/admin/noi-dung` có 7 mục:

1. **Banner**: các khung lớn đầu trang chủ. Mỗi banner có tiêu đề, dòng nhỏ, chữ trên nút, link, màu nền, ảnh máy tính, ảnh điện thoại, mô tả ảnh. Đổi thứ tự bằng ↑ ↓. **Hẹn giờ**: chọn ngày giờ bắt đầu / kết thúc (banner Tết, 12.12 tự hiện, tự tắt). Bật / tắt không cần xoá.
2. **Thư viện ảnh**: kéo thả nhiều ảnh, **bắt buộc ghi mô tả từng ảnh** (cho người khiếm thị và Google). Máy chủ tự làm các cỡ ảnh nhỏ (400, 800, 1600px) để web nhanh hơn trên điện thoại. Không xoá được ảnh đang dùng ở banner hay bài viết.
3. **Cẩm nang & trang**: viết bài có định dạng (đậm, tiêu đề, gạch đầu dòng, link, ảnh từ thư viện, thẻ sản phẩm). Bản nháp, hẹn giờ đăng, bài nổi bật, gắn sản phẩm, SEO riêng từng bài kèm xem trước Google. Máy chủ tự lọc bỏ mã độc khi lưu.
4. **Menu**: sửa thanh menu chính, tên ngắn cho màn hẹp, mục nổi bật, ẩn tạm, menu thả xuống.
5. **SEO**: tiêu đề và mô tả hiện trên Google / Facebook / Zalo cho từng trang. Sitemap tự thêm bài Cẩm nang.
6. **Ảnh bìa**: chọn ảnh sản phẩm → máy làm ảnh bìa vuông: sản phẩm ở giữa nền màu Polome, tên sản phẩm phía dưới, **không ghi giá**. Bấm "Dùng ảnh này" mới lưu.
7. **Nhật ký**: ai sửa gì, lúc nào.

Trang cho khách: `/cam-nang` (danh sách bài, lọc theo chuyên mục, 12 bài mỗi trang) và `/cam-nang/<tên-bài>`.

### Chạy thử trên máy (không đụng web thật)

Cần Node.js bản 18 trở lên. Mở cửa sổ lệnh trong thư mục này rồi gõ:

```
node demo/server.mjs
```

Mở trình duyệt vào **http://127.0.0.1:5209/demo** ("Bảng thử"):

1. Bấm "Quản Trị Thử" (người đăng nhập giả).
2. Mở "Trang quản trị". Thử thêm banner, tải ảnh (phải ghi mô tả), viết bài, sửa menu.
3. Mở "Trang chủ giả lập" để xem banner và menu; mở `/cam-nang` để xem bài.
4. Tab "Ảnh bìa": chọn một ảnh PNG nền trắng, gõ tên, bấm "Làm ảnh bìa".

Lần đầu chạy tự tạo dữ liệu giả. Làm lại từ đầu: `node demo/server.mjs --reset`. Dừng: Ctrl+C. Bản thử chỉ mở trên máy của bạn (127.0.0.1).

### Quy tắc lấy từ HCK

| Quy tắc | Cách làm (giống HCK, trừ chỗ ghi "mới") |
|---|---|
| Banner 2 kiểu | Banner chữ (tiêu đề, mô tả, chữ nút, nhãn, màu nền, ảnh) hoặc banner ảnh (ảnh máy tính + ảnh điện thoại + link + mô tả ảnh). |
| Thứ tự banner | Nút ↑ ↓, banner trên cùng hiện đầu tiên. |
| Lịch hiện banner | Như banner sự kiện HCK (`hienTu` → `ketThuc`): chỉ hiện trong khoảng [bắt đầu, kết thúc), giờ Việt Nam. **Mới**: áp dụng cho mọi banner, thêm nút bật/tắt. |
| Mô tả ảnh | HCK có ô "Mô tả ảnh (cho người khiếm thị / Google)" nhưng không bắt buộc. **Mới**: bắt buộc, ít nhất 3 ký tự, không được là tên file. |
| Ảnh WebP | Như HCK `anh-webp.js`: chất lượng 78 (JPG) / 85 (PNG), xoay đúng chiều, cạnh dài tối đa giữ nguyên; bản WebP không nhẹ hơn ảnh gốc thì bỏ. **Mới**: thêm cỡ 400 / 800 / 1600px và `srcset`. |
| Nén ảnh trước khi tải | HCK nén ở trình duyệt về 1600px. Ở đây máy chủ làm các cỡ (giữ ảnh gốc). |
| Bài viết | Tiêu đề, slug (đổi slug làm hỏng link cũ: có cảnh báo), chuyên mục, ngày đăng, bản nháp, **hẹn giờ** (ngày tương lai tự hiện), bài nổi bật, sản phẩm trong bài, tóm tắt, ảnh đại diện, SEO riêng + xem trước Google. |
| Nội dung bài | HCK: mỗi dòng một đoạn (`## ` tiêu đề, `- ` gạch đầu dòng, `![chú thích](ảnh)`, `[[sp:mã]]` thẻ sản phẩm). Ở đây: khung soạn có định dạng, lưu HTML đã lọc; `[[sp:slug]]` vẫn dùng được; có hàm `linesToHtml` chuyển bài kiểu HCK sang. |
| Menu | Tên hiển thị / tên vừa / tên ngắn nhất (màn hẹp), link, ↑ ↓, cột menu con nhập "Tên \| link" mỗi dòng. **Mới**: mục nổi bật, ẩn tạm. |
| SEO | Tiêu đề nên 50–60 ký tự, mô tả 120–155, xem trước Google. **Mới**: canonical, ảnh chia sẻ, noindex; thẻ in sẵn ở máy chủ (Facebook / Zalo không chạy JavaScript). |
| JSON-LD bài viết | Như HCK `seo.js`: BlogPosting + BreadcrumbList, không có điểm đánh giá giả. |
| Sitemap | Như HCK: tự thêm bài đã đăng, ngày sửa gần nhất. Bỏ bản nháp, bài hẹn giờ, trang noindex. Chèn vào sitemap sẵn có của Polome. |
| Ảnh bìa | Như HCK `anh-bia.js`: 3 cách (tách nền tự động / xoá nền trắng / giữ nguyên), mỗi lần 1 ảnh, quá 120 giây thì dừng, xem trước rồi mới lưu, **không ghi giá**. Xoá nền trắng: loang từ mép ảnh, điểm có R, G, B > 236 thành trong suốt. Khác: khung là nền màu Polome + tên sản phẩm (không có khung logo HCK). |
| Câu bắt buộc | **Mới** ở trang bài: bài gắn sản phẩm nhóm Sữa in "Sữa mẹ là thức ăn tốt nhất cho sức khỏe và sự phát triển toàn diện của trẻ nhỏ."; nhóm Vitamin in "Thực phẩm này không phải là thuốc, không có tác dụng thay thế thuốc chữa bệnh." HCK in hai câu này ở chân trang. |
| Lời hứa chữa bệnh | **Mới**: bài có cụm "chữa khỏi", "điều trị", "đặc trị"… thì trang quản trị cảnh báo (không chặn lưu). |

### Về tách nền bằng AI – đọc kỹ

- HCK dùng thư viện miễn phí **@imgly/background-removal-node** chạy ngay trên VPS (không gửi ảnh đi đâu, không tốn phí). Mỗi lần tách nền tốn khoảng **1 GB RAM** trong 10–60 giây.
- Gói này **không cài sẵn** thư viện đó. Không cài thì mục "Ảnh bìa" vẫn chạy với "Xoá nền trắng" (cho ảnh chụp trên nền trắng) và "Giữ nguyên nền".
- Muốn bật: VPS cần **ít nhất 2 GB RAM** (tốt nhất 4 GB) và dev cài thêm khoảng 300–400 MB thư viện. Xem mục "Tách nền AI" phía dưới.
- Giấy phép thư viện là **AGPL-3.0**. Dùng nội bộ trong trang quản trị thường không phải công bố mã nguồn web, nhưng đây **không phải tư vấn pháp lý**: nếu lo, hỏi luật sư trước khi bật.

### Câu hỏi chủ shop cần trả lời

1. Trang quản trị Polome hiện tại đã có banner / thư viện ảnh / soạn bài chưa? Nếu có: giữ cái cũ và chỉ thêm phần còn thiếu, hay chuyển hẳn sang gói này?
2. Tên mục bài viết: "Cẩm nang" ở `/cam-nang` được không?
3. Có bật tách nền AI không (cần VPS ≥ 2 GB RAM)?
4. Bài viết cũ của HCK có chép sang không? (Gói không tự chép; bài HCK có thể mang tên / thông tin HCK, cần sửa trước.)
5. Ai được sửa banner / bài viết / menu / SEO?
6. Khi có tên miền: đổi `POLOME_ND_SITE_URL` để canonical và sitemap đúng.

---


## Dành cho dev

### Các file

| File | Việc |
|---|---|
| `server/index.js` | Cửa vào: `createNoiDungAnh({ store, config?, hooks?, now? })` (async) |
| `server/config.js` | Đọc biến `POLOME_ND_*`, danh sách quyền `PERMS`, câu bắt buộc theo nhóm hàng |
| `server/sanitize.js` | Bộ lọc HTML tự viết (allow-list), `safeUrl`, `linesToHtml` (bài kiểu HCK) |
| `server/banners.js` · `content.js` · `seo.js` · `media.js` · `cover.js` | Luật thuần, không I/O (banner, bài + menu, SEO + sitemap, ảnh, ghép ảnh bìa SVG) |
| `server/png.js` | Đọc / ghi / thu nhỏ PNG bằng Node thuần + xoá nền trắng (đường lùi khi không có sharp) |
| `server/image-pipeline.js` | Tạo các cỡ ảnh: có sharp → WebP; không có → PNG thu nhỏ bằng Node; JPG giữ nguyên |
| `server/queue.js` | Hàng đợi một người làm, hạn giờ, giới hạn hàng chờ, dọn kết quả |
| `server/adapters/imgly-child.js` + `server/bg-worker.mjs` | Adapter tách nền AI tuỳ chọn, chạy ở tiến trình con |
| `server/service.js` · `cover-service.js` | Nghiệp vụ (đọc/ghi qua store, files, hooks) |
| `server/routes.js` · `express-router.js` | Bảng route không phụ thuộc framework + adapter Express |
| `server/store-json.js` · `schema.sql` | Kho JSON (chỉ để thử) + bảng PostgreSQL |
| `server/files-disk.js` | Kho file ảnh mặc định (ổ đĩa) |
| `server/render.js` | HTML cho khách: slider, menu (đúng markup Polome), danh sách + trang bài, thẻ sản phẩm, CSS tối thiểu |
| `public/admin-*.{html,css,js}` | Trang quản trị `/admin/noi-dung` (JS thuần, không build) |
| `demo/server.mjs` · `demo/seed.mjs` | Bản thử `node:http` cổng 5209 + dữ liệu giả |
| `test/*.test.mjs` · `test-fixtures/fake-worker.mjs` | Kiểm thử `node --test` (tiến trình con giả thay cho AI) |

### Gắn vào Polome

**Trước hết làm Bước 0 trong `CLAUDE.md`** (so với admin Polome đang có, gộp chứ không làm trùng).

1. Chép thư mục vào code Polome (ví dụ `modules/12-admin-noi-dung-anh/`).
2. Kho dữ liệu: chạy `server/schema.sql` (sao lưu CSDL trước), viết `store-postgres.js` có **đúng các hàm** của `store-json.js` (cùng tên, async, cùng kiểu trả về; thời gian là số mili-giây). `withLock(fn)` = transaction.
3. Khởi tạo và gắn router **trước** route 404:

```js
import express from 'express';
import { createNoiDungAnh } from './modules/12-admin-noi-dung-anh/server/index.js';
import { createPgStore } from './modules/12-admin-noi-dung-anh/server/store-postgres.js'; // dev viết

const nd = await createNoiDungAnh({
  store: createPgStore(pool),
  hooks: {
    listProducts: async () => (await db.products.all()).map((p) => ({ id: p.id, name: p.name, slug: p.slug, price: p.price,
      oldPrice: p.old_price, category: p.category_slug, image: p.image, hidden: !p.visible })),
    onContentChanged: async (kind) => cache.clear('home'),                      // tuỳ chọn
    setProductCover: async (id, { url, alt }) => db.products.setImage(id, url, alt), // tuỳ chọn
    // files: { save, read, remove }  – nếu Polome đã có kho ảnh riêng
  },
});
app.use(nd.router({ express, hooks: { isAdmin, can, adminName, renderLayout } }));
```

4. Trang chủ: thay vòng lặp slider cũ bằng `(await nd.publicBanners()).html` **chỉ khi** chủ shop chọn quản lý banner bằng gói này. `html` rỗng thì giữ slider cũ.
5. Menu: `const m = await nd.publicMenu(req.path); nav = m.menu ? m.html : menuCu;` (`m.menu === null` = chưa sửa lần nào → giữ menu Polome).
6. SEO: trong layout gọi `const s = await nd.seoFor(req.path, { defaults: { title, description, image } });`. Nếu `s.overridden` thì in `s.headHtml` **thay** cho title / description / canonical / og cũ. Không in hai lần.
7. Sitemap: khi tạo `/sitemap.xml`, gọi `(await nd.sitemap({ existingXml: xmlCu })).xml`.
8. Ảnh: nginx phục vụ thư mục `POLOME_ND_MEDIA_DIR` ở `POLOME_ND_MEDIA_URL` (cấu hình bên dưới), hoặc `nd.router({ ..., serveMedia: true })` để Node phục vụ.
9. Thêm link "Nội dung & ảnh" (`/admin/noi-dung`) vào menu admin Polome.

### Hook

| Hook | Bắt buộc | Dùng để |
|---|---|---|
| `isAdmin(req)` → boolean | có (router) | Chặn `/admin/noi-dung` và API quản trị |
| `can(req, perm)` → boolean | không (mặc định = isAdmin) | Quyền chi tiết: `content.view`, `banner.update`, `content.update` (bài, ảnh, menu), `seo.update`, `product.update` (ảnh bìa) – cùng tên quyền HCK / gói 11 |
| `adminName(req)` → string | không | Tên ghi vào nhật ký |
| `renderLayout({ req, status, title, headHtml, bodyHtml })` → string | nên có | Bọc `/cam-nang` bằng header/footer Polome. Không có thì dùng khung tối thiểu |
| `listProducts()` | nên có | Thẻ sản phẩm trong bài, câu bắt buộc theo nhóm hàng, chọn sản phẩm cho ảnh bìa |
| `files: { save({key, buffer, mime}) → {url}, read(key), remove(key) }` | không | Kho ảnh của Polome (mặc định ghi ổ đĩa) |
| `imageLib` | không | Truyền `sharp` hoặc `null`; mặc định tự tìm `sharp` |
| `bgAdapter` | không | Adapter tách nền tự viết (cùng giao diện `check()` + `removeBackground(buf, {signal})`) |
| `setProductCover(productId, {url, mediaId, alt})` | không | Gắn ảnh bìa vào sản phẩm khi bấm "Dùng ảnh này" |
| `onContentChanged(kind)` | không | Xoá cache khi banner / bài / menu / SEO đổi |

### API

Mọi lệnh ghi là `POST` JSON (gửi dạng khác → 415, chặn CSRF cơ bản như gói 01). API quản trị: thiếu quyền → 403.

| Method | Đường dẫn | Quyền | Việc |
|---|---|---|---|
| GET | `/api/noi-dung/banners` | công khai | Banner đang chạy + `html` slider |
| GET | `/api/noi-dung/menu?path=` | công khai | Menu đã sửa (hoặc `null`) + `html` |
| GET | `/api/noi-dung/admin/me` | content.view | Tên + quyền |
| GET / POST | `/api/noi-dung/admin/banners` | view / banner.update | Danh sách / lưu (có `id` = sửa) |
| POST | `/api/noi-dung/admin/banners/reorder` | banner.update | `{ ids: [...] }` |
| POST | `/api/noi-dung/admin/banners/:id/delete` | banner.update | Xoá |
| GET | `/api/noi-dung/admin/media?q=` | view | Thư viện ảnh |
| POST | `/api/noi-dung/admin/media` | content.update | `{ filename, alt, data: base64 }` (tối đa `MAX_UPLOAD_MB`) |
| POST | `/api/noi-dung/admin/media/:id` · `/:id/delete` | content.update | Sửa mô tả · xoá (từ chối nếu đang dùng) |
| GET | `/api/noi-dung/admin/posts?kind=article\|page&q=` · `/posts/:id` | view | Danh sách · một bài |
| POST | `/api/noi-dung/admin/posts` · `/posts/:id/delete` | content.update | Lưu (HTML được lọc, trả `warnings`) · xoá |
| POST | `/api/noi-dung/admin/sanitize` | content.update | Xem trước kết quả lọc HTML |
| GET / POST | `/api/noi-dung/admin/menu` | view / content.update | `{ menu: [...] }` |
| GET / POST | `/api/noi-dung/admin/seo` · POST `/seo/delete` | view / seo.update | Thẻ SEO theo đường dẫn |
| GET | `/api/noi-dung/admin/sitemap` · `/products` · `/log` | view | Xem trước sitemap · sản phẩm (hook) · nhật ký |
| GET | `/api/noi-dung/admin/cover` | product.update | Tình trạng AI, thư viện ảnh, hàng đợi |
| POST | `/api/noi-dung/admin/cover` | product.update | `{ data` hoặc `mediaId, mode: ai\|white\|keep, title, color?, productId? }` → `{ jobId }` |
| GET | `/api/noi-dung/admin/cover/:id` | product.update | Trạng thái; xong thì có `preview` (data URL) |
| POST | `/api/noi-dung/admin/cover/:id/use` | product.update | `{ alt }` → lưu vào thư viện (+ `setProductCover`) |
| GET | `/cam-nang?cm=<chuyên mục>&trang=<n>`, `/cam-nang/:slug` | công khai | Trang HTML (qua `renderLayout`); HTML bài được lọc lại lúc hiện |
| GET | `/admin/noi-dung`, `/noi-dung/assets/*` | isAdmin / công khai | Trang quản trị + file tĩnh |

### Bộ lọc HTML (`server/sanitize.js`)

- Thẻ cho phép: `p br hr h2 h3 h4 strong b em i u s sub sup small mark code pre blockquote ul ol li a img figure figcaption table thead tbody tr th td span`.
- Thuộc tính: `a[href title target]`, `img[src alt width height title]`, `h2-h4[id]`, `ol[start]`, `th/td[colspan rowspan]`, `th[scope]`. Không có `style`, `class`, `on*`.
- Link: chỉ `http(s)`, `mailto:`, `tel:` (ở thẻ a) và đường dẫn tương đối. Chặn `javascript:`, `data:`, `vbscript:`, `//host`, kể cả khi viết lắt léo bằng thực thể (`&#106;`, `&#x09;`, thiếu dấu `;`) hay ký tự ẩn. Link ngoài tự có `rel="noopener noreferrer nofollow" target="_blank"`. Ảnh tự có `loading="lazy"`.
- Bỏ cả nội dung: `script style iframe object embed svg math template noscript textarea select…`. Thẻ lạ (`div`, `font`…) bỏ vỏ, giữ chữ.
- Cách làm: đọc từng thẻ rồi **viết lại** từ đầu (escape mọi chữ và mọi giá trị), nên đầu ra luôn đúng cú pháp. Kiểm thử với 65 mẫu tấn công (OWASP, PortSwigger, mXSS) trong `test/sanitize.test.mjs`, kèm kiểm "lọc 2 lần cho cùng kết quả".
- Lọc khi **lưu** (HTML trong CSDL luôn sạch). Trình soạn lọc lại qua máy chủ trước khi đưa HTML tự gõ vào khung soạn.

### Ảnh: các cỡ, WebP, nginx

- Ảnh được nhận diện theo nội dung (không tin đuôi file): JPG, PNG, WebP, GIF. **Không nhận SVG** tải lên (SVG có thể chứa mã chạy). Ảnh bìa SVG do gói tự tạo thì được lưu (`generated: true`) và phục vụ kèm CSP chặn script.
- Có sharp: bản WebP 400 / 800 / 1600px + bản WebP cùng cỡ gốc (bỏ nếu không nhẹ hơn 8%). Không có sharp: PNG ≤ 12 MP được thu nhỏ bằng Node thành PNG; JPG / WebP / GIF giữ nguyên.
- Tên file `YYYY-MM/<tên-không-dấu>-<mã>.<đuôi>`, không bao giờ ghi đè, nên cache lâu được.

```nginx
location /media/nd/ {
  alias /var/lib/polome/uploads/noi-dung/;   # = POLOME_ND_MEDIA_DIR
  expires 30d;
  add_header Cache-Control "public, immutable";
  add_header X-Content-Type-Options nosniff;
  location ~ \.svg$ {
    add_header Content-Security-Policy "default-src 'none'; img-src data:; style-src 'unsafe-inline'";
    add_header X-Content-Type-Options nosniff;
  }
}
client_max_body_size 12m;   # ảnh 8 MB gửi dạng base64 ≈ 11 MB
```

### Tách nền AI (tuỳ chọn)

Giao diện adapter (`server/adapters/imgly-child.js`):

```js
{ name: 'imgly',
  check(): Promise<{ ok, msg }>,                                    // đã cài gói chưa, còn đủ RAM không
  removeBackground(input: Buffer, { signal, ext }): Promise<Buffer> } // PNG nền trong suốt; phải dừng ngay khi signal huỷ
```

Cài trên VPS (KHÔNG cài trên máy làm gói; chỉ làm khi chủ shop đồng ý):

```bash
cd /duong/dan/app-polome
npm i @imgly/background-removal-node@1.4.5   # bản HCK đang chạy; kéo theo onnxruntime-node + mô hình (khoảng 300–400 MB)
# thêm vào .env:
POLOME_ND_BG_REMOVAL=imgly
POLOME_ND_BG_CWD=/duong/dan/app-polome      # thư mục có node_modules
```

Ghi chú RAM và chạy an toàn:

- Mỗi lần tách nền chạy ở tiến trình con riêng (`server/bg-worker.mjs`). Mô hình `medium` cần khoảng **1 GB RAM** (HCK đo trên VPS); `small` ít hơn nhưng viền kém hơn. Xong việc tiến trình thoát, RAM trả lại hết.
- **Một việc một lúc** (hàng đợi), tối đa `BG_MAX_QUEUE` việc chờ. Quá `BG_TIMEOUT_SEC` (120 giây) thì giết tiến trình con (`SIGKILL`); việc quá giờ chưa dừng hẳn thì việc sau chờ thêm tối đa 10 giây.
- Trước mỗi lần chạy kiểm RAM trống ≥ `BG_MIN_FREE_MB` (1100 MB); thiếu thì báo bận, không chạy (tránh máy chủ bị hệ điều hành tắt vì hết RAM).
- VPS nên có ≥ 2 GB RAM + swap 1–2 GB. Nếu chạy pm2 cluster nhiều tiến trình thì mỗi tiến trình có hàng đợi riêng: chỉ bật `BG_REMOVAL=imgly` ở **một** tiến trình.
- Tiến trình con chỉ nhận vài biến môi trường (PATH, HOME, TMP…), không thấy mật khẩu CSDL.
- Lần chạy đầu nạp mô hình mất thêm 10–20 giây. Thư viện chạy offline, không gửi ảnh ra ngoài, không tốn phí. Giấy phép AGPL-3.0 (xem phần chủ shop).

Không bật AI: "Xoá nền trắng" vẫn chạy (PNG không cần sharp; JPG cần sharp). Kết quả là SVG (không có sharp) hoặc JPEG 800px + ảnh nhỏ 420px (có sharp). Facebook / Zalo không hiện ảnh SVG khi chia sẻ link, nên cài `sharp` nếu ảnh bìa dùng làm ảnh chia sẻ.

### Bảng dữ liệu

`nd_media`, `nd_banners`, `nd_posts` (duy nhất theo `kind, slug`), `nd_menu` (1 dòng), `nd_seo` (khoá `path`), `nd_log`. Chi tiết cột trong `server/schema.sql`.

### Cấu hình

Xem `.env.example` (mọi biến `POLOME_ND_*`, không có bí mật). Có thể ghi đè khi khởi tạo: `createNoiDungAnh({ config: { siteUrl, mediaDir, ... } })`.

### Kiểm thử

```
node --test
```

Gồm: lọc HTML (65 mẫu XSS), ảnh (nhận diện, mô tả bắt buộc, PNG, các cỡ, WebP giả lập), banner (lịch, thứ tự, link), bài viết (nháp / hẹn giờ / slug), menu, SEO (escape, JSON-LD, sitemap), ảnh bìa (SVG, hàng đợi, hạn giờ, tiến trình con giả), cả luồng qua bảng route, và `express-router.js` với một express giả.
