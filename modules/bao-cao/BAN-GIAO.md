# Bàn giao: gói "Admin – đơn hàng, thống kê, thành viên" cho Polome

File này viết cho Claude (hoặc dev) sẽ gắn gói này vào code thật của Polome. Đọc hết file này, rồi đọc `README.md` (hook, API, luật tính số, bảng dữ liệu). Trả lời chủ shop bằng tiếng Việt, ngắn gọn, không dùng thuật ngữ khó: chủ shop không rành kỹ thuật.

## 1. Bối cảnh

- **Polome** là shop online bán đặc sản, thực phẩm và hàng mẹ bé, chạy ở `http://160.250.4.124` (Node sau nginx trên Ubuntu, HTML render phía máy chủ). **Chưa có tên miền, chưa có HTTPS.** Khách đăng nhập bằng SĐT + mật khẩu, chỉ thanh toán COD.
- Gói này chuyển phần quản trị số liệu và đơn hàng của shop cũ **Hương Chất Kids** (cùng chủ, cùng nguồn hàng), bản code 20/10/2026: `js/admin/m-dashboard.js`, `m-thong-ke-ban.js`, `m-orders.js`, `m-customers.js`, `core.js`, phía máy chủ `apiThongKe`, `apiQtBaoCaoBan`, `apiDoiTrangThai`, `tinhChiTieu`, `hangTheoTien` (`tools/apps-script.gs`) và đoạn đo nguồn khách trong `js/app.js`.
- **Polome đã có trang `/admin`** (cần đăng nhập, người làm gói không xem được). File công khai `/css/admin.css` của Polome có các lớp `.kpis/.kpi`, `.chart`, `.status-row`, `.st-pending`, `.order-hd`, `.totals`, `.print-only/.no-print` (in), `.logs`, `.pager`, `.tabs`, `.modal` → **rất có thể Polome đã có thẻ số liệu, biểu đồ, danh sách đơn có trạng thái và nút in đơn**. Vì vậy gói chỉ đọc dữ liệu Polome qua hook và đứng riêng ở `/admin/bao-cao`; bạn phải so với admin có sẵn trước (Bước 0).
- Trạng thái (01/12/2026, Node 24): `node --test` đạt **28/28**. Bản thử chạy ở `http://127.0.0.1:5207/`, đã thử bằng curl: đăng nhập theo 3 vai trò, chặn quyền, 4 API báo cáo, đổi trạng thái + lịch sử, CSV, trang in, luồng "bấm link Facebook → thêm giỏ → đặt đơn → báo cáo ghi đúng nguồn". Các hàm vẽ giao diện đã chạy thử với DOM giả và dữ liệu thật của bản thử (không lỗi). **Chưa kiểm:** chưa mở bằng trình duyệt thật (máy làm gói yếu RAM, quy ước cấm mở trình duyệt) nên giao diện, biểu đồ và bản in **chưa được nhìn và bấm bằng tay**; `server/express-router.js` mới thử với express giả trong test.

## 2. Gói làm gì (tóm tắt)

- **Tổng quan:** doanh thu, số đơn, giá trị TB/đơn, khách mua, khách lần đầu mua, tài khoản mới, đơn huỷ/hoàn, so với kỳ trước, biểu đồ doanh thu, giờ khách đặt hàng, sản phẩm bán chạy, sắp hết hàng, đơn gần đây. Lọc: hôm nay / 7 / 30 / 90 ngày / tháng này / tự chọn, theo giờ Việt Nam.
- **Nguồn khách:** phễu vào web → xem sản phẩm → thêm giỏ → mở thanh toán → đặt đơn; nguồn (Facebook, Zalo, Google…); bài đăng / chiến dịch ra đơn; chương trình (mã giảm giá, ưu đãi) ra đơn; sản phẩm xem → mua; nút tạo link theo dõi. Cần script nhỏ `public/theo-doi.js` gắn vào trang khách.
- **Đơn hàng:** danh sách, lọc, tìm; đổi trạng thái (8 trạng thái như shop cũ) có lịch sử ai đổi, lúc nào, ghi chú; in phiếu bán hàng / phiếu đóng gói (1 hoặc nhiều đơn, A4/A5/A6); xuất CSV.
- **Thành viên:** danh sách khách (gộp tài khoản và khách đặt không đăng nhập theo SĐT), số đơn, tổng chi tiêu, hạng (tự tính, **chỉ hiển thị**, không giảm giá), lịch sử mua, xuất CSV.
- Gói **không lưu và không sửa trực tiếp** đơn hàng hay khách hàng của Polome. Đổi trạng thái đi qua hook `updateOrderStatus` do bạn viết. Gói chỉ thêm 5 bảng `bc_*` (truy cập ẩn danh, nguồn đơn, lịch sử trạng thái, nhật ký, meta).

## 3. Việc cần làm, theo thứ tự

**Bước 0 – Khảo sát code Polome và admin có sẵn, chưa sửa gì.**
- Ghi lại: framework (Express hay khác; khác thì viết adapter từ `server/routes.js` theo mẫu `express-router.js`), loại CSDL, cách admin đăng nhập và phân quyền, bảng / model đơn hàng (tên trường, **các giá trị trạng thái**), bảng khách, bảng sản phẩm (có `stock` không), chỗ lưu đơn trong `POST /api/orders`, **mọi** chỗ đổi trạng thái đơn, cấu trúc giỏ trong localStorage `cart` của `/js/app.js`.
- **So từng phần của gói với admin Polome đang có**, rồi chọn cho mỗi phần: *bỏ* (Polome đã có đủ), *gộp* (thêm phần còn thiếu vào trang Polome, dùng lại hàm thuần của gói), hoặc *thêm* (dùng trang `/admin/bao-cao` của gói):

| Phần của gói | Kiểm tra admin Polome có chưa | Gợi ý |
|---|---|---|
| Tổng quan (thẻ số, biểu đồ) | `.kpis`, `.chart` trong admin.css | Có rồi → so luật tính (bỏ đơn huỷ/hoàn, khách lần đầu mua, kỳ trước, giờ VN). Thiếu gì thì gộp từ `server/stats.js`. |
| Nguồn khách, phễu | Không thấy dấu hiệu trong admin.css | Nhiều khả năng phải thêm. Cần cả script `theo-doi.js` và hook `orderCreated`. |
| Đơn hàng: trạng thái, lịch sử, in, CSV | `.status-row`, `.st-pending`, `.order-hd`, `.totals`, `.print-only` | Nếu Polome đã có danh sách + đổi trạng thái + in thì **đừng làm trùng**: chỉ thêm phần thiếu (lịch sử trạng thái, in nhiều đơn, phiếu đóng gói, CSV). Hai nơi cùng đổi trạng thái thì phải đi chung một hàm. |
| Thành viên, hạng, lịch sử mua | Không rõ | Có trang khách rồi thì gộp cột tổng chi tiêu / hạng / lịch sử từ `server/customers.js`. |

- Báo chủ shop kết quả trong 5–7 dòng (Polome đã có gì, định bỏ / gộp / thêm phần nào) **trước khi sửa**. Tab nào bỏ thì xoá dòng `<script>` của tab đó trong `public/admin-bao-cao.html` (các tab độc lập).

**Bước 1 – Kho dữ liệu thật.** Sao lưu CSDL, chạy `server/schema.sql` (PostgreSQL; MySQL xem ghi chú đầu file). Viết `server/store-postgres.js` (hoặc mysql) có **đúng các hàm** của `server/store-json.js` (cùng tên, async, cùng kiểu trả về – danh sách ở cuối `schema.sql`). **Không** dùng `store-json.js` trên web thật.

**Bước 2 – Hook dữ liệu (quan trọng nhất).** Viết adapter trả đơn Polome về dạng chuẩn (README mục "Hook"):
- `listOrders(filter)`: dùng `since`/`until` để lọc bằng SQL khi được, nhưng Tổng quan cần cả đơn trước kỳ và Thành viên cần mọi đơn. Shop lớn dần (vài chục nghìn đơn) thì chuyển các tổng sang câu SQL gộp.
- Trạng thái: truyền thẳng mã của gói (`pending`, `confirmed`…) nếu được; nếu Polome dùng chữ riêng, kiểm tra `mapHostStatus` đọc đúng (thêm test). Polome có ít trạng thái hơn thì báo chủ shop (mục 6).
- `updateOrderStatus(code, status, info)`: **gọi đúng hàm đổi trạng thái sẵn có của Polome** (để email báo khách, trả kho, gói đối tác… vẫn chạy), chỉ đổi khi trạng thái hiện tại vẫn là `info.from`, trả `{ ok:false, msg }` khi từ chối.
- `getOrder`, `listCustomers`, `listProducts` (có `slug`, `stock`, `hidden`), tuỳ chọn `listOrderHistory`, `notifyShop`.

**Bước 3 – Gắn router và quyền.** Làm theo README mục "Gắn vào Polome". `isAdmin(req)` bắt buộc; `can(req, perm)` nối với phân quyền của Polome cho 4 quyền: `dashboard.view` (Tổng quan, Nguồn khách), `order.view` (xem đơn, in, CSV), `order.update` (đổi trạng thái), `customer.view` (Thành viên, CSV khách). `adminName(req)` để lịch sử ghi đúng người. `clientIp(req)` đọc IP thật sau nginx (`app.set('trust proxy', 1)` hoặc `X-Real-IP`). Gắn router **trước** route 404. Thêm link "Báo cáo" vào menu admin của Polome.

**Bước 4 – Đo nguồn khách.**
- Thêm `<script src="/bao-cao/assets/theo-doi.js?v=1" defer></script>` vào layout chung của trang khách, trước `</body>` (không thêm vào trang admin).
- Trong `POST /api/orders`, ngay sau khi lưu đơn thành công: `reports.orderCreated(req, { code })` (không ném lỗi, không làm hỏng việc đặt hàng).
- Kiểm tra giỏ: script tự nhận "thêm giỏ" khi localStorage `cart` là mảng `{id, qty}` (hoặc `productId`/`quantity`, hoặc object `{id: qty}`). Nếu Polome lưu khác, gọi `window.plTrack('cart', { pid: id })` ở nút thêm giỏ trong `/js/app.js`.
- Trang sản phẩm phải là `/san-pham/<slug>` và thanh toán `/thanh-toan`; khác thì đổi `config.paths`.

**Bước 5 – Lịch sử trạng thái đủ và dọn dữ liệu.** Ở **mọi** chỗ đổi trạng thái ngoài trang của gói (admin cũ của Polome, đồng bộ hãng ship…), gọi `reports.orderStatusChanged(code, status, { from, by })`. Gọi `reports.runScheduled()` mỗi ngày 1 lần, **chỉ ở một tiến trình** (pm2 cluster thì dùng cron riêng).

**Bước 6 – Thông tin in phiếu.** Đặt các biến `POLOME_ADMIN_SHOP_*` (mục 5). In thử một phiếu trên đúng máy in của shop (A5 thường, hoặc A6 = giấy nhiệt 100×150).

**Bước 7 – Kiểm thử.** `node --test` trong thư mục gói phải đạt 28/28. Chạy test sẵn có của Polome, không được hỏng gì. Thử tay trên máy local với dữ liệu giả: mở `/?nguon=facebook&cd=thu` → thêm giỏ → đặt đơn → xem Nguồn khách "Hôm nay"; đổi trạng thái một đơn (xem lịch sử, email khách, gói đối tác nếu có); in 2 đơn; xuất CSV mở bằng Excel; đăng nhập bằng tài khoản nhân viên không có quyền và thấy bị chặn. Mở thử trên điện thoại (bảng cuộn ngang được, nút đủ to).

## 4. Lưu ý khi đẩy lên web thật

- **Không deploy, không push, không chạy migration trên máy chủ thật khi chủ shop chưa đồng ý rõ ràng.** Trước khi làm, nói rõ sẽ đổi gì.
- **HTTPS trước khi dùng.** Trang này hiện tên, SĐT, địa chỉ khách và cho tải CSV: chạy trên HTTP thì người cùng mạng có thể đọc được. Xem gói `03-sua-loi-truoc-khi-len-web/06-https-va-bao-mat`.
- **Sao lưu CSDL** trước khi chạy `schema.sql`. Gói chỉ thêm bảng `bc_*`, không sửa bảng của Polome. **Gỡ nhanh:** bỏ dòng `app.use(reports.router(...))`, bỏ thẻ script `theo-doi.js` và dòng `orderCreated`; muốn xoá hẳn thì DROP các bảng `bc_*`. Tắt riêng phần đo truy cập: `POLOME_ADMIN_TRACKING=off`.
- Không có bí mật mới: gói dùng kết nối CSDL sẵn có của Polome. Không ghi mật khẩu CSDL vào code hay repo.
- Sau nginx: kiểm tra IP khách đọc đúng (giới hạn 120 sự kiện/phút/IP dựa vào đó; sai IP thì mọi khách bị tính chung một IP và số liệu bị cắt).
- Đổi JS/CSS của gói thì tăng `?v=` để trình duyệt tải bản mới.
- Kiểm tra sau khi lên: `/admin/bao-cao` chuyển về đăng nhập khi chưa vào admin; `GET /api/admin-bao-cao/tong-quan` trả 403 khi chưa đăng nhập; đặt một đơn thử rồi huỷ: Tổng quan trừ đúng, lịch sử có dòng huỷ, bảng `bc_order_sources` có dòng của đơn đó; `POST /api/admin-bao-cao/su-kien` trả `{"ok":true}`.

**Pháp lý (nêu rủi ro, không phải tư vấn luật):**
- Phiếu bán hàng của gói **không thay hoá đơn**. Việc xuất hoá đơn điện tử theo Nghị định 123/2020/NĐ-CP (đã sửa bởi Nghị định 70/2025/NĐ-CP): **kế toán của shop phải xác nhận** shop cần xuất hoá đơn khi nào. Shop cũ không có quy định riêng cho phần này.
- Script đo nguồn chỉ dùng mã ngẫu nhiên, không lưu tên, SĐT, IP; tôn trọng "Do Not Track". Dù vậy, chính sách quyền riêng tư của Polome nên có một đoạn về cookie đo lường `pl_src` (và mục `pl_tc` lưu trong trình duyệt) theo Luật Bảo vệ dữ liệu cá nhân 2026. CSV đơn và khách chứa dữ liệu cá nhân: chỉ cấp quyền xuất cho người cần, mỗi lần xuất có ghi nhật ký. Nhờ luật sư xem lại nếu chủ shop cần chắc chắn.

## 5. Thông tin bí mật cần chủ shop cung cấp

Gói **không cần mật khẩu, khoá API hay dịch vụ trả phí nào**. Các biến dưới đây đều **không bí mật**, để trống vẫn chạy.

| Biến môi trường | Dùng để làm gì | Lấy ở đâu | Bắt buộc? | Để trống thì sao |
|---|---|---|---|---|
| `POLOME_ADMIN_SHOP_NAME` (không bí mật) | Tên shop in trên phiếu | Tên chủ shop muốn in, vd "Polome" | Tuỳ chọn | In "Polome" |
| `POLOME_ADMIN_SHOP_TAGLINE` (không bí mật) | Dòng giới thiệu dưới tên shop | Chủ shop chọn câu ngắn | Tuỳ chọn | In "Đặc sản ngon – thực phẩm sạch cho cả nhà" |
| `POLOME_ADMIN_SHOP_HOTLINE` (không bí mật) | Hotline in trên phiếu để khách gọi đổi trả | Số điện thoại / Zalo chăm sóc khách thật của shop (web đang để số mẫu 0900 000 000 – **chưa phải số thật**) | Nên có | Phiếu không in hotline |
| `POLOME_ADMIN_SHOP_EMAIL` (không bí mật) | Email hỗ trợ in trên phiếu | Hộp thư shop đang đọc hằng ngày | Tuỳ chọn | Không in |
| `POLOME_ADMIN_SHOP_ADDRESS` (không bí mật) | Địa chỉ shop / kho gửi hàng in trên phiếu | Địa chỉ đăng ký kinh doanh hoặc kho | Nên có | Không in |
| `POLOME_ADMIN_SHOP_WEBSITE` (không bí mật) | Địa chỉ web in trên phiếu | Tên miền sau khi mua, vd polome.vn | Tuỳ chọn | Không in |
| `POLOME_ADMIN_TRACKING` (không bí mật) | Bật/tắt đo nguồn khách và phễu (`on`/`off`) | Chủ shop quyết (mục 6) | Tuỳ chọn | Bật |
| `POLOME_ADMIN_EVENT_RETENTION_DAYS` (không bí mật) | Giữ dữ liệu truy cập bao nhiêu ngày | Chủ shop quyết (mục 6) | Tuỳ chọn | 400 ngày |

Cách đặt (dev làm, chủ shop chỉ cần đưa nội dung): thêm vào file `.env` trên máy chủ hoặc phần `env` của pm2, khởi động lại ứng dụng. Mẫu ở `.env.example`.

## 6. Chủ shop chưa quyết (đừng tự đoán, hỏi khi cần)

1. Polome đã có phần nào trong admin (thẻ số, biểu đồ, in đơn…): giữ cái của Polome hay dùng trang của gói (sau Bước 0).
2. Có dùng **hạng thành viên** không, tên và ngưỡng bao nhiêu. Mặc định đang theo shop cũ: Khách mới 0đ, Silver 5 triệu, Gold 20 triệu, Diamond 40 triệu, Platinum 100 triệu. Gói chỉ hiện hạng; **giảm giá theo hạng không nằm trong gói này**.
3. Ai được xem doanh thu, ai được đổi trạng thái đơn, ai được xuất danh sách khách (CSV có SĐT, địa chỉ).
4. Có bật đo nguồn khách không (cần thêm đoạn cookie vào chính sách quyền riêng tư); giữ dữ liệu truy cập bao lâu (mặc định 400 ngày).
5. Thông tin in trên phiếu (hotline, địa chỉ kho thật) và khổ giấy máy in (A5 hay giấy nhiệt A6).
6. Đơn "Yêu cầu hoàn hàng" đang **không** tính doanh thu (như shop cũ). Giữ vậy không.
7. Polome có đủ 8 trạng thái đơn không; nếu ít hơn thì gộp thế nào.
8. Kế toán xác nhận chuyện xuất hoá đơn điện tử (phiếu của gói không thay hoá đơn).

**Chưa làm (so với shop cũ):** khách đang online và thời gian xem trang (shop cũ có "Khách truy cập website" theo thời gian thực); sửa nội dung đơn (đổi sản phẩm, địa chỉ, tiền); khoá / mở tài khoản khách; đồng bộ CRM; thẻ "Đơn có quà" (Polome chưa có quà tặng); mốc 6 tháng / 1 năm (dùng "Tự chọn", tối đa 400 ngày).

## 7. Phụ thuộc gói khác

- **01 – Đối tác affiliate:** khi đổi trạng thái ở trang này, `updateOrderStatus` của Polome phải gọi tiếp `aff.orderStatusChanged(code, 'delivered' | 'cancelled' | 'returned')`, nếu không hoa hồng tính sai. Link `?aff=` được báo cáo ghi là nguồn "Đối tác".
- **06 – OTP & tài khoản:** cần đọc đơn theo khách (`listOrdersByUser`). Dùng chung một adapter đọc đơn với gói này cho khỏi lệch dữ liệu.
- **08 – Đánh giá, chat, gọi lại:** yêu cầu "gọi lại cho tôi" lưu ở gói 08, không phải đơn hàng. Muốn Tổng quan đếm "yêu cầu gọi lại" thì đưa chúng vào `listOrders` với `isCallback: true`; không thì bỏ qua.
- Các gói sau (ví voucher, điểm danh, giới thiệu bạn bè, phí ship): bảng "Chương trình nào ra đơn" đọc trường `coupon` và `promotions` của đơn. Gói nào áp ưu đãi thì ghi tên ưu đãi vào `promotions`.
- Không gói nào phụ thuộc vào gói này.

## 8. Báo lại cho chủ shop khi xong

Gồm 4 ý:
- đã gắn gì, ở file nào của Polome, phần nào bỏ / gộp với admin có sẵn (kết quả Bước 0);
- kết quả `node --test` và kết quả thử tay (đặt đơn thử, đổi trạng thái, in, CSV, chặn quyền);
- những gì còn chờ chủ shop quyết (mục 6);
- đã đẩy lên web chưa, và cách tắt nhanh: bỏ dòng gắn router; chỉ tắt đo truy cập thì đặt `POLOME_ADMIN_TRACKING=off`.
