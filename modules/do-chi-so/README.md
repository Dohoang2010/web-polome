# Module 02 – Đo chỉ số cho bé (chuẩn WHO) cho Polome

Gói rời để gắn vào site Polome. Chuyển từ tính năng "Theo dõi sức khỏe con" của shop cũ (bản 20/10/2026), đổi sang giao diện Polome, bỏ toàn bộ tên và thông tin liên hệ của shop cũ.

## 1. Tính năng làm gì

Mẹ nhập **giới tính, ngày sinh, chiều cao (cm), cân nặng (kg)** và tên bé nếu muốn. Công cụ:

- So với chuẩn tăng trưởng WHO: **cân nặng theo tuổi** (0–10 tuổi), **chiều cao theo tuổi** và **BMI theo tuổi** (0–19 tuổi). Dưới 5 tuổi dùng WHO Child Growth Standards 2006, 5–19 tuổi dùng WHO Growth Reference 2007. Không đo vòng đầu (bản cũ cũng không có).
- Mỗi chỉ số có: nhãn theo ngưỡng WHO (thấp còi, nhẹ cân, gầy còm, nguy cơ thừa cân, thừa cân, béo phì…), mức x/100 so với trẻ cùng tuổi, thang màu, khoảng chuẩn −2SD đến +2SD.
- Đánh giá chi tiết bằng lời, **đà tăng trưởng** so với lần đo trước, lời khuyên theo tình trạng.
- **Biểu đồ tăng trưởng** (SVG) có vùng chuẩn WHO và các lần đo của bé.
- Dinh dưỡng mỗi ngày, chế độ ăn, thực đơn mẫu, vận động theo 6 nhóm tuổi (có môn riêng cho bé trai / bé gái từ 3 tuổi).
- **Gợi ý sản phẩm Polome** hợp tuổi và tình trạng của bé.
- Form **"Nhờ tư vấn cho bé"**: gửi số điện thoại + số đo về máy chủ của shop, **chỉ khi mẹ tích ô đồng ý**.

Số đo chỉ lưu trên máy của mẹ (localStorage, khoá `polome_do_chi_so`) khi mẹ tích "Lưu thông tin bé". Có nút "Xoá thông tin bé trên máy này".

## 2. Các tệp

```
02-do-chi-so-be/
  README.md
  public/
    do-chi-so.html              trang mẫu /do-chi-so (cũng là trang demo)
    do-chi-so/
      do-chi-so.js              widget: tự nạp các tệp bên dưới, form, kết quả, lưu trên máy
      do-chi-so.css             giao diện (mọi lớp bắt đầu bằng .dcs, dùng biến màu/phông của Polome)
      cau-hinh.js               ← SỬA Ở ĐÂY: hotline, Zalo, API tư vấn, danh sách sản phẩm gợi ý
      noi-dung.js               ← câu chữ: dinh dưỡng, ăn, vận động, lời khuyên, câu bắt buộc
      tinh-toan.js              phép tính WHO (LMS, z-score, bách phân vị, phân loại, tuổi, kiểm tra nhập)
      goi-y.js                  chọn sản phẩm gợi ý
      ve.js                     dựng HTML/SVG kết quả và biểu đồ
      who-growth.js             bảng LMS của WHO (tự sinh, đừng sửa tay)
  server/tu-van.mjs             nhận "Nhờ tư vấn cho bé" (node:http, không thư viện ngoài)
  demo/server.mjs               máy chủ demo 127.0.0.1:5191
  test/*.test.mjs               kiểm thử: node --test
  tools/tao-who-growth.mjs      sinh lại who-growth.js từ dữ liệu gốc của WHO
```

Không cần `npm install`, không có bước build. Tổng JS 130 KB chưa nén, khoảng 43 KB khi gzip (bảng WHO 28 KB, gzip 11 KB). Chỉ nạp ở trang `/do-chi-so`.

## 3. Gắn vào Polome (dành cho dev)

### Bước 1 – Chép tệp tĩnh
Chép cả thư mục `public/do-chi-so/` vào thư mục tĩnh của Polome sao cho mở được `http://<site>/do-chi-so/do-chi-so.js`.
Đặt ở chỗ khác cũng được: script tự tìm các tệp anh em theo đường dẫn của chính nó.

### Bước 2 – Trang `/do-chi-so`
Thêm route `GET /do-chi-so` render bằng layout chung của Polome (header, footer, menu). Phần nội dung chép từ `<main>` của `public/do-chi-so.html`:

```html
<!-- trong <head> -->
<title>Đo chỉ số cho bé theo chuẩn WHO – Polome</title>
<meta name="description" content="Đo chiều cao, cân nặng, BMI của bé từ 0 đến 19 tuổi theo chuẩn tăng trưởng WHO. Miễn phí, kết quả hiện ngay, số đo chỉ lưu trên máy của mẹ.">
<link rel="canonical" href="http://160.250.4.124/do-chi-so">
<link rel="stylesheet" href="/do-chi-so/do-chi-so.css?v=20261201">

<!-- trong <main> -->
<nav class="crumb" aria-label="Đường dẫn"><a href="/">Trang chủ</a> › Đo chỉ số cho bé</nav>
<h1>Đo chỉ số cho bé theo chuẩn WHO</h1>
<p>So chiều cao, cân nặng và BMI của bé từ 0 đến 19 tuổi với chuẩn tăng trưởng của WHO. Kết quả chỉ để tham khảo, không thay thế tư vấn của bác sĩ.</p>
<div data-do-chi-so></div>

<!-- cuối <body> -->
<script src="/do-chi-so/do-chi-so.js?v=20261201" defer></script>
```

- H1 và đoạn giới thiệu nằm sẵn trong HTML (tốt cho SEO); widget chỉ dùng h2/h3.
- Thêm `/do-chi-so` vào `sitemap.xml`.
- Sửa JS/CSS thì đổi số `?v=` ở cả trang và hằng `VER` trong `do-chi-so.js`.

### Bước 3 – Lối vào
Menu chính (cạnh "Chăm sóc bé") và menu điện thoại: `<a href="/do-chi-so">📏 Đo chỉ số cho bé</a>`.

Trang chủ, gần nhóm hàng mẹ và bé (cần nạp `do-chi-so.css` ở trang chủ, hoặc chép 4 dòng `.dcs-teaser` cuối tệp CSS vào CSS của Polome):

```html
<a class="dcs-teaser" href="/do-chi-so">
  <span><b>Đo chỉ số cho bé theo chuẩn WHO</b><span>Chiều cao, cân nặng, BMI 0–19 tuổi · miễn phí · số đo chỉ lưu trên máy mẹ</span></span>
  <em>Đo ngay</em>
</a>
```

Tuỳ chọn: trên trang sản phẩm cho bé (vitamin, sữa, nước ép, rong biển) thêm link "Đo chỉ số để biết bé đang phát triển thế nào" về `/do-chi-so` (shop cũ có).

### Bước 4 – Máy chủ nhận "Nhờ tư vấn cho bé" (tuỳ chọn)
Shop cũ gửi số đo + SĐT về máy chủ (ghi vào bảng tính, báo Zalo và email). Polome muốn làm giống thì gắn `server/tu-van.mjs`:

```js
import { taoXuLyTuVan, luuVaoTepJsonl, donDepTep } from './modules/02-do-chi-so-be/server/tu-van.mjs';
const tep = '/var/lib/polome/tu-van-do-chi-so.jsonl';
const xuLyTuVan = taoXuLyTuVan({
  luu: luuVaoTepJsonl(tep),              // hoặc async (banGhi) => INSERT vào CSDL của Polome
  baoShop: async (b) => { /* gửi Zalo/email cho shop: tên bé, tuổi, số đo, SĐT */ },
  tinProxy: true,                        // sau nginx: lấy IP từ X-Real-IP
});
// http thuần:
if (req.method === 'POST' && req.url === '/api/do-chi-so/tu-van') return xuLyTuVan(req, res);
// Express (đừng đặt express.json() trước route này):
app.post('/api/do-chi-so/tu-van', xuLyTuVan);
// Mỗi đêm xoá yêu cầu cũ hơn 180 ngày:
setInterval(() => donDepTep(tep, 180), 24 * 3600e3);
```

Máy chủ: bắt buộc `dongY: true`, chuẩn hoá SĐT Việt Nam, giới hạn 5 lần/SĐT/giờ và 20 lần/IP/giờ, chặn gửi từ tên miền khác, giới hạn 4 KB, có ô bẫy bot, chặn công thức khi mở bằng Excel, không ghi log dữ liệu cá nhân. Mỗi bản ghi lưu thời điểm và phiên bản câu đồng ý.

**Chưa gắn máy chủ thì đặt `apiTuVan: ''`** trong `cau-hinh.js`: form ẩn đi, chỉ còn nút Zalo và gọi hotline.

### Bước 5 – CSP (nếu Polome bật)
Widget không dùng script nội dòng hay `onerror`; cần `script-src 'self'`, `connect-src 'self'` và `style-src` cho phép thuộc tính `style` (thang màu và vị trí chấm dùng `style="left:…"`).

### Sự kiện cho thống kê
Widget phát `document` event `polome:do-chi-so` với `detail.loai` = `ket-qua` | `tu-van-da-gui` | `da-xoa`, kèm nhóm tuổi và tình trạng. **Không** kèm tên, ngày sinh hay số đo.

### API cho trang tài khoản (module sau)
`PolomeDCS.docHoSo()` trả hồ sơ bé trên máy này (hoặc `null`), `PolomeDCS.xoaHoSo()` xoá. `PolomeDCS.mount(el)` gắn widget vào phần tử tạo sau khi trang tải.

## 4. Cấu hình (chủ shop sửa được, không cần dev)

Mở `public/do-chi-so/cau-hinh.js`:

- `shop`: tên, hotline, link Zalo, link Chính sách bảo mật. **Hiện đang là số giả 0900 000 000 như trên site Polome.**
- `apiTuVan`: địa chỉ nhận form tư vấn; `''` để tắt form.
- `tuVan`: tiêu đề, mô tả, chữ trên nút. Đổi câu đồng ý thì đổi luôn `phienBanDongY`.
- `goiY.uuTien`: sản phẩm luôn đứng đầu "Gợi ý cho bé" khi hợp tuổi (đang để Váng sữa Calciumore như shop cũ).
- `goiY.soChon`, `goiY.soThem`: số món ở hai khối gợi ý.
- `sanPham`: danh sách sản phẩm. Mỗi dòng có `slug` (phần cuối link `/san-pham/<slug>`), `ten` ngắn, `anh`, `tuoi`, `nhuCau`, `nhom`. Thêm sản phẩm mới = thêm một dòng. Ghi chú đầu tệp giải thích từng trường.
- `layThongTinSanPham` (cho dev): hàm trả giá và tình trạng còn hàng thật. Để `null` thì thẻ sản phẩm không hiện giá, tránh hiện giá cũ sai.

Câu chữ nằm ở `noi-dung.js`. Các câu bắt buộc ở `CAU_BAT_BUOC`, giữ nguyên chữ.

Dev muốn ghi đè mà không sửa tệp: đặt `window.POLOME_DCS_CAU_HINH = { apiTuVan: '', shop: { hotline: '…' } }` trước khi nạp `do-chi-so.js`.

### Bảng ghép sản phẩm (shop cũ → Polome, kiểm ngày 01/12/2026)

Tất cả 23 sản phẩm cho bé mà công cụ cũ có thể gợi ý đều có trên Polome:

| Nhóm | Sản phẩm Polome (slug) |
|---|---|
| Vitamin, bổ sung | `vang-sua-canxi-huu-co-calciumore`, `vitamin-d3k2-pure-vitality-30ml`, `kem-zinc-pure-vitality-30ml`, `men-vi-sinh-sysy-pasteur-baby-0-kids-24m`, `hong-sam-chuchu-ho-tro-an-ngon-phuc-hoi-sau-om`, `hong-sam-sieu-tri-tue-rich-kid-kinigini-hop-10-goi`, `gac-huou-non-tang-can-sumo`, `combo-vang-sua-canxi-calciumore-d3k2` |
| Nước ép Lotte | `nuoc-ep-lotte-hoa-qua-va-rau-cu-organic-ho-tro-be-phat-trien-chieu-cao-an-ngon-m`, `nuoc-ep-huu-co-lotte-tao-cu-den-xanh`, `nuoc-ep-huu-co-lotte-le-hoa-chuong-cam`, `nuoc-ep-huu-co-lotte-nho-man-hong`, `combo-nuoc-ep-lotte-tao-cu-den-d3k2` |
| Sữa | `sua-de-lotte-kid-a-760g`, `sua-de-biostime-800g`, `sua-tuoi-tiet-trung-norco-nguyen-kem-noi-dia-uc-1l`, `sua-xanh-lotte-organic-125ml-thung-24-hop` |
| Rong biển, ngũ cốc, ăn vặt | `rong-bien-tang-cao-busan-tron-com`, `rong-bien-vun-sung-gyung`, `granola-fuwa-saku-nhat-ban-200g`, `ngu-coc-bap-thien-ma-kitea-900g-50-goi`, `com-chay-nuong-vi-pho-mai-bbq-200g`, `com-chay-cha-bong-noi-oi-300g` |
| Chỉ Polome có (cần chủ shop xác nhận tuổi, nhu cầu) | `gac-nhung-huou-canxi-sumo`, `lotte-hau-an-nuoc-uong-loi-khuan-bareun-mokjang-thung-24-hop`, `combo-vang-sua-canxi-men-sysy` |

Tuổi và nhu cầu lấy y nguyên từ dữ liệu shop cũ. Không đưa vào: dung dịch vệ sinh Hexacare (không phải thực phẩm), các món không có độ tuổi ở shop cũ (miến gà, bò khô, lợn đen, muối, táo đỏ).

## 5. Dữ liệu cá nhân của bé

- Mặc định **mọi thứ ở trên máy của mẹ**: tính toán chạy trong trình duyệt, không gửi gì đi. Trên màn hình có dòng "Số đo của bé chỉ lưu trên máy này khi mẹ tích chọn, không gửi đi đâu".
- Chỉ lưu khi mẹ tích "Lưu thông tin bé"; không tích thì chỉ xem (tra hộ người thân). Lưu 1 bé mỗi máy như bản cũ; nhập bé khác mà tích lưu thì hỏi trước khi thay.
- Có nút xoá thông tin bé trên máy.
- Gửi về shop **chỉ** qua form tư vấn, **phải tích ô đồng ý** (ghi rõ gửi gì, để làm gì, link Chính sách bảo mật). Gửi tuổi thay cho ngày sinh, không gửi lịch sử các lần đo.
- Dữ liệu sức khỏe của trẻ em là dữ liệu cá nhân nhạy cảm theo Luật Bảo vệ dữ liệu cá nhân. Shop cần ghi mục này vào Chính sách bảo mật (mục đích, thời gian giữ, cách yêu cầu xoá) và nên hỏi luật sư. Module chỉ nêu rủi ro, không phải tư vấn luật.

## 6. Chạy demo và kiểm thử

```
cd clients/polome/modules/02-do-chi-so-be
node demo/server.mjs          # mở http://127.0.0.1:5191/do-chi-so
node --test                   # chạy toàn bộ test/*.test.mjs
node tools/tao-who-growth.mjs # (khi cần) sinh lại bảng WHO, cần mạng
```

Demo phục vụ `public/`, nhận form tư vấn vào bộ nhớ (xem ở `http://127.0.0.1:5191/demo/tu-van`), ảnh và link sản phẩm chuyển sang site Polome thật để xem (chỉ GET). Chạy `node demo/server.mjs --khong-site-that` để không gọi tới site thật.

Kiểm thử (44 bài; `node --test` báo 45 vì đếm cả tệp phụ `test/nap.mjs`) gồm: đối chiếu số WHO đã công bố (cân nặng, chiều dài 12 tháng và lúc sinh; BMI 5 tuổi 1 tháng, 8 tuổi, 10 tuổi; trai và gái), z-score, bách phân vị, hiệu chỉnh SD23, mốc 24 tháng, phân loại; tuổi (ngày sinh hôm nay, cuối tháng, 29/2, sinh nhật), nhập số (dấu phẩy, gõ nhầm mét/gam); luật gợi ý sản phẩm; câu bắt buộc; không còn thông tin shop cũ; máy chủ tư vấn.

## 7. Cách tính

- Tuổi = số ngày từ ngày sinh tới ngày đo; tháng tuổi = ngày / 30,4375 (như WHO Anthro).
- Bảng LMS theo tháng (0–60 tháng lấy từ bảng theo ngày của WHO 2006, 61–228 tháng từ WHO 2007), nội suy tuyến tính giữa 2 tháng.
- z = ((x/M)^L − 1) / (L·S); cân nặng và BMI ngoài ±3SD hiệu chỉnh theo khoảng SD23 như WHO Anthro. Bách phân vị = phân phối chuẩn tích luỹ của z.
- Ngưỡng: chiều cao < −2SD thấp còi, < −3SD thấp còi nặng; cân nặng < −2SD nhẹ cân; BMI dưới 5 tuổi > +1 nguy cơ thừa cân, > +2 thừa cân, > +3 béo phì; từ 5 tuổi > +1 thừa cân, > +2 béo phì; < −2 gầy (còm).
- Nguồn dữ liệu: kho GitHub chính thức của WHO (`WorldHealthOrganization/anthro` và `anthroplus`). Bảng ở module này trùng 100% với bảng của shop cũ ở mọi tháng tròn, chỉ thêm hàng "đo nằm" 24 tháng (xem mục 8).

## 8. Khác bản cũ

Sửa lỗi:
1. **Bé 23–24 tháng bị tính lệch chiều cao và BMI.** Bản cũ nội suy từ hàng đo nằm (23 tháng) tới hàng đo đứng (24 tháng), nên trung vị chỉ tăng 0,2 cm thay vì 0,9 cm (lệch khoảng 0,1–0,2 SD). Nay nội suy tới hàng đo nằm 24 tháng; từ đúng 24 tháng dùng bảng đo đứng.
2. **Nhập bé khác (có tích lưu) thì xoá mất bé đã lưu mà không hỏi.** Nay hỏi trước.
3. **Đúng z = −2 thì nhãn ghi "Bình thường, hơi thấp" mà nhận xét ghi "đang thấp còi".** Nay ngưỡng âm dùng "<" đúng định nghĩa WHO.
4. **Đúng ngày sinh nhật 1 tuổi bé vẫn bị xếp nhóm 6–12 tháng** (365/30,4375 = 11,99). Nhóm tuổi và các mốc 6, 24 tháng nay tính theo tháng tròn trên lịch; z-score vẫn tính theo WHO.
5. Form tư vấn **không có ô đồng ý** dù gửi dữ liệu của trẻ. Nay bắt buộc tích đồng ý, máy chủ cũng kiểm tra.
6. Câu sữa mẹ chưa đúng chữ quy định. Nay dùng "Sữa mẹ là thức ăn tốt nhất cho sức khỏe và sự phát triển toàn diện của trẻ nhỏ."

Thay đổi khác:
- **Không gợi ý sản phẩm cho bé dưới 6 tháng, không gợi ý sữa cho bé dưới 24 tháng** (bản cũ gợi ý cả sữa dê Biostime cho bé 0–6 tháng). Luật Quảng cáo cấm quảng cáo sữa thay thế sữa mẹ cho trẻ dưới 24 tháng.
- Gợi ý có câu "Công dụng sản phẩm theo thông tin của nhà sản xuất"; có thực phẩm bảo vệ sức khỏe thì thêm câu "Thực phẩm này không phải là thuốc…". Nhãn nhu cầu viết dạng "Hỗ trợ…".
- Gõ nhầm mét/gam thì gợi ý đổi đơn vị (bản cũ chỉ báo "ngoài khoảng").
- Bỏ khối "bán chạy theo số đã bán trên Shopee" (Polome chưa có số liệu), gộp vào "Gợi ý thêm".
- Bỏ phần trang trí riêng của shop cũ (hero thú bông, ảnh nhân vật 3D, khối "Bé nhà mình đang cần gì?" vì cần bộ lọc theo nhu cầu – module sau). Form nằm ngay trong trang thay cho cửa sổ bật lên.
- Sự kiện thống kê không còn kèm dữ liệu của bé.

## 9. Giới hạn

- Không đo vòng đầu, cân nặng theo chiều cao, không có tuổi hiệu chỉnh cho bé sinh non.
- Ngày đo luôn là hôm nay (như bản cũ); chưa nhập được lần đo trong quá khứ.
- Mỗi máy lưu 1 bé.
- Giá và tình trạng còn hàng chỉ hiện khi dev nối `layThongTinSanPham`.
- Ảnh sản phẩm dùng đường dẫn ảnh trên site Polome ngày 01/12/2026; Polome đổi ảnh thì sửa `anh` trong `cau-hinh.js`.
- Nút chính dùng màu cam đậm `--primary-d` của Polome để chữ trắng đạt tương phản WCAG (cam `#E8552B` với chữ trắng chỉ 3,6:1).

## 10. Cần chủ shop trả lời

1. Hotline, link Zalo thật (đang là 0900 000 000 giống site Polome).
2. Có bật form "Nhờ tư vấn cho bé" không? Nếu có: ai gọi lại (nhân viên bán hàng hay chuyên gia dinh dưỡng), trong giờ nào, nhận báo qua Zalo hay email, giữ dữ liệu bao lâu (đang đề xuất 180 ngày).
3. Giữ Váng sữa Calciumore luôn đứng đầu gợi ý như shop cũ không?
4. Tuổi và nhu cầu của 3 sản phẩm chỉ Polome có (gạc nhung hươu canxi Sumo, Lotte Háu Ăn, combo Calciumore + men Sysy).
5. Đồng ý chặn gợi ý sữa cho bé dưới 24 tháng và mọi sản phẩm cho bé dưới 6 tháng không (nên hỏi luật sư nếu muốn nới)?
6. Ảnh sản phẩm trên Polome (ví dụ Calciumore, D3K2, sữa dê Lotte, combo Calciumore + Sysy) vẫn in chữ và khẩu hiệu của shop cũ; cần làm ảnh mới.
7. Trang sữa dê Biostime trên Polome chưa có câu "Sữa mẹ là thức ăn tốt nhất…", trang combo nước ép Lotte + D3K2 chưa có câu "không phải là thuốc".
