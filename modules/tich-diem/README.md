# Gói Điểm danh, ví voucher, giới thiệu bạn bè, ví điểm cho Polome

Gói rời, chuyển từ cách site cũ Hương Chất Kids (HCK, bản code 20/10/2026) đang làm: phần "ĐIỂM DANH HÀNG NGÀY + VÍ VOUCHER KHÁCH" và "GIỚI THIỆU BẠN BÈ + ĐIỂM" trong `tools/apps-script.gs`, trang `diem-danh.html`, `vi-voucher.html`, ví điểm trong `account.html`, khối `GT`/`DD` trong `js/app.js`, quản trị `js/admin/m-diem-danh.js` và `js/admin/m-gioi-thieu.js`.

- Không cần cài thêm gì: Node 18 trở lên, không có thư viện ngoài (Express do Polome truyền vào).
- Mọi dữ liệu mẫu đều là giả. Không có khách, logo, hotline, địa chỉ hay tài khoản nào của HCK.
- Lưu ý tên file HCK: `gioi-thieu.html` của HCK là trang **"Giới thiệu về shop"** (About), không phải giới thiệu bạn bè. Phần giới thiệu bạn bè của HCK nằm trong `account.html` + `js/app.js` (khối `GT`) + máy chủ. `js/su-kien.js` là tab sự kiện trang chủ, không liên quan (gói "trang sự kiện" khác lo).
- **Khác hẳn gói 01 (đối tác affiliate):** affiliate dùng `?aff=MÃ`, cookie `pl_aff`, trả **tiền hoa hồng** hằng tháng. Giới thiệu bạn bè dùng `?ref=SĐT`, nhớ ở localStorage `pl_ref`, thưởng **điểm** vào ví. Hai gói chạy song song, không đọc dữ liệu của nhau.

---

## Dành cho chủ shop

### Gói này làm gì
- **Điểm danh mỗi ngày** (`/diem-danh`): khách đăng nhập (tự điểm danh) hoặc bấm nút, mỗi ngày lần đầu được 1.000 điểm. Ngày đôi (01/01 … 12/12) được voucher 30.000đ. Điểm danh liền trong tháng đủ 10 / 20 / 30 ngày được voucher 10.000đ / 20.000đ / 30.000đ. Có lịch tháng, chuỗi hiện tại, mốc sắp đạt.
- **Ví voucher** (`/vi-voucher`): voucher chưa dùng / đang giữ / đã dùng / hết hạn / thu hồi; báo voucher sắp hết hạn.
- **Giới thiệu bạn bè** (`/gioi-thieu-ban-be`): mã = SĐT của khách, link `?ref=SĐT`, lời mời để chép. Bạn bè (khách mới chưa từng mua) được giảm 5% đơn đầu; đơn giao xong người giới thiệu được 5% giá trị đơn thành điểm.
- **Ví điểm** (`/vi-diem`): số dư, đang giữ, khả dụng, lịch sử. 1 điểm = 1đ, mỗi đơn dùng tối đa 10% tiền hàng.
- **Quản trị** (`/admin/tich-diem`): thống kê điểm danh và voucher, cấu hình phần thưởng (có khung xem trước), lịch sử điểm danh, voucher đã cấp (thu hồi có lý do), quan hệ giới thiệu, top người giới thiệu, ví điểm từng khách, sổ giao dịch, cộng / trừ điểm tay có lý do, nhật ký, xuất Excel (CSV).

### Chạy thử trên máy (không đụng web thật)
```
cd 07-diem-danh-gioi-thieu
node demo/server.mjs --reset
```
Mở http://127.0.0.1:5204/demo. Chọn khách giả, bấm "Đăng nhập (tự điểm danh)", tua ngày để thử chuỗi, đặt đơn thử có voucher / điểm / mã giới thiệu, rồi bấm Giao / Huỷ / Hoàn. Đóng vai "Chủ shop (giả)" để vào `/admin/tich-diem`. Dừng bằng Ctrl+C.

### Quy tắc lấy từ HCK (giữ nguyên)
| Việc | Quy tắc |
|---|---|
| Ngày điểm danh | Theo giờ Việt Nam, máy chủ tự tính (không tin giờ máy khách). Mỗi khách mỗi ngày 1 lần. |
| Điểm mỗi ngày | 1.000 điểm (sửa được). Ngày lễ có thể đặt số điểm riêng (HCK: 20/10 = 50.000 điểm) – ở gói này là danh sách "Ngày đặc biệt" trong cấu hình. |
| Ngày đôi | Ngày = tháng → 1 voucher 30.000đ, mỗi ngày đôi 1 lần. |
| Chuỗi | Chỉ đếm trong cùng tháng; bỏ 1 ngày là tính lại; sang tháng mới tính lại. Mốc 10/20/30 mỗi mốc 1 lần / tháng, cộng dồn. |
| Chống trùng | Mọi phần thưởng có khoá riêng (DD:sdt:ngày, CHECKIN:sdt:ngày, NGUỒN:sdt:kỳ); gọi lại chỉ cấp phần còn thiếu. |
| Voucher | Giảm tiền cố định, đơn từ 200.000đ, hạn 30 ngày từ lúc nhận, mỗi đơn 1 voucher, phạm vi mọi sản phẩm / danh mục / sản phẩm. Áp sau giảm giới thiệu. |
| Trạng thái voucher | AVAILABLE → RESERVED (giữ cho đơn) → USED. Đơn huỷ / quá hạn giữ chỗ → trả lại nếu còn hạn. Thu hồi / hết hạn không bao giờ tự quay lại. Voucher đã dùng không thu hồi được. |
| Mã giới thiệu | = SĐT 10 số của người giới thiệu. Người giới thiệu phải đã là khách của shop, không bị khoá. Không tự giới thiệu. |
| Người được giới thiệu | Khách mới chưa từng mua, không bị khoá; mỗi người chỉ gắn với 1 người giới thiệu; ưu đãi chỉ 1 lần cho đơn đầu. |
| Giảm / thưởng | Giảm 5% tiền hàng đơn đầu (đơn tối thiểu 0đ). Đơn **đã giao** → người giới thiệu nhận 5% giá trị tính thưởng thành điểm (làm tròn xuống). |
| Huỷ / hoàn | Huỷ trước khi giao → ưu đãi được dùng lại ở đơn đầu tiếp theo. Đã thưởng mà hoàn hàng (trong 60 ngày) → thu hồi điểm; hoàn một phần (tổng cuối thấp hơn quá 1.000đ) → thu hồi phần chênh; khách đã dùng bớt thì chỉ thu tới số dư còn lại và ghi chú. |
| Ví điểm | Sổ cái chỉ thêm (EARN, SPEND, REFUND, REVERSE, ADJUSTMENT); số dư không bao giờ âm; điểm đang giữ cho đơn không dùng được cho đơn khác. |
| Dùng điểm | Tối đa 10% tiền hàng và không quá phần còn lại sau các giảm khác. Dùng điểm / voucher phải đăng nhập đúng SĐT đặt hàng. |
| Giữ chỗ | Ưu đãi của 1 đơn được giữ khi đặt; quá 72 giờ chưa thấy đơn thì trả lại. Bấm đặt lại cùng đơn thì tính lại, không giữ trùng. |
| Chống lạm dụng | Kiểm tra mã giới thiệu tối đa 20 lần / giờ mỗi cặp SĐT–mã; bấm điểm danh tối đa 20 lần / 10 phút; khách bị khoá không điểm danh, không giới thiệu, không nhận ưu đãi; tuỳ chọn bắt người mới đăng nhập mới được giảm giới thiệu. |
| Cộng / trừ tay | Bắt buộc lý do (≥ 3 ký tự), tối đa 100 triệu điểm một lần, không trừ quá số dư, bấm 2 lần chỉ ghi 1 lần, ghi nhật ký người làm. |

### Câu hỏi chủ shop cần trả lời
Xem `CLAUDE.md` mục 6.

---

## Dành cho dev Polome

### Các file
| File | Việc |
|---|---|
| `server/index.js` | Cửa vào: `createLoyalty({ store, siteUrl, shopName, referralLandingPath, hooks })`, `configFromEnv()` |
| `server/service.js` | Ghép các phần nghiệp vụ trên cùng kho / hook / đồng hồ; `addPoints`, `setVoucher`, `releaseVoucher` |
| `server/svc-checkin.js` | Điểm danh, cấp voucher, tổng quan tháng, ví voucher, voucher hết hạn |
| `server/svc-referral.js` | Kiểm tra mã, liên kết khi đăng ký, trang giới thiệu, ví điểm của khách |
| `server/svc-checkout.js` | Giữ chỗ ưu đãi (`reserve` / `quote`), `orderCreated`, `release`, `orderStatusChanged`, `runScheduled` |
| `server/svc-admin.js` | Thống kê, cấu hình, lịch sử, voucher, giới thiệu, ví, cộng / trừ điểm, nhật ký, CSV |
| `server/checkin.js`, `voucher.js`, `points.js`, `referral.js` | Luật thuần (không I/O), có kiểm thử |
| `server/config.js` | Cấu hình mặc định như HCK + chuẩn hoá khi quản trị lưu |
| `server/labels.js` | Mã trạng thái, nhãn tiếng Việt, quyền |
| `server/routes.js` | Bảng API không phụ thuộc framework |
| `server/express-router.js` | Gắn bảng API + trang vào Express |
| `server/store-json.js` | Kho JSON cho bản thử (1 tiến trình). **Không dùng trên web thật.** |
| `server/schema.sql` | Bảng PostgreSQL `loyal_*` (ghi chú MySQL ở đầu file) |
| `public/diem-danh.html` + `.js`, `vi-voucher.html` + `.js`, `vi-diem.html` + `.js`, `gioi-thieu-ban-be.html` + `gioi-thieu.js`, `tich-diem.css`, `tich-diem.js` | 4 trang khách |
| `public/bat-ma-gioi-thieu.js` | Bắt `?ref=SĐT` trên mọi trang, nhớ 30 ngày, tự điền ô `name="ref"` |
| `public/uu-dai-thanh-toan.js` | Khối "Ưu đãi của bạn" gắn sẵn cho `/thanh-toan` (mã giới thiệu, chọn voucher, dùng điểm, xem trước) |
| `public/admin-tich-diem.html`, `admin-core.js`, `admin-diem-danh.js`, `admin-gioi-thieu.js`, `admin-diem.js`, `admin-tich-diem.css` | Trang quản trị |
| `demo/` | Bản thử `node:http` cổng 5204 + dữ liệu giả |
| `test/` | `node --test` (44 bài) |

### Gắn vào Polome (theo thứ tự)

**1. Bảng dữ liệu.** Chạy `server/schema.sql`. Viết `store-postgres.js` có **đúng các hàm** của `server/store-json.js` (cùng tên, async, cùng kiểu trả về, thời gian là mili-giây). `withLock(fn)` = transaction + `pg_advisory_xact_lock`. Các hàm `insert*` có khoá duy nhất phải trả `false` khi trùng (dùng `ON CONFLICT DO NOTHING` rồi xem số dòng).

**2. Khởi tạo:**
```js
import express from 'express';
import { createLoyalty, configFromEnv } from './modules/07-diem-danh-gioi-thieu/server/index.js';
const loyal = createLoyalty({
  store: createPgLoyalStore(pool),          // dev viết ở bước 1
  ...configFromEnv(),                       // POLOME_LOYAL_SITE_URL, _SHOP_NAME, _REF_LANDING
  hooks: {
    // BẮT BUỘC: hồ sơ khách theo SĐT – có tài khoản / đã mua bao nhiêu đơn / bị khoá không
    findCustomer: async (phone) => { const u = await db.users.byPhone(phone); const n = await db.orders.countByPhone(phone);
      return u || n ? { exists: !!u, name: u?.name || '', email: u?.email || '', blocked: !!u?.locked, orderCount: n } : null; },
    customerNames: async (phones) => db.users.namesByPhones(phones),   // tuỳ chọn: {sđt: tên} cho trang quản trị
    sendEmail: async ({ to, subject, text }) => mailer.send({ to, subject, text }),   // tuỳ chọn
    notifyShop: async (text) => {},                                                    // tuỳ chọn (Zalo / Telegram của shop)
  },
});
```
`orderCount` phải đếm **mọi đơn không huỷ** của SĐT đó (kể cả khách không đăng nhập) – đây là chốt chặn "chỉ khách mới".

**3. Router** (trước route 404):
```js
app.use(loyal.router({ express, hooks: {
  getCurrentUser: (req) => req.session?.user ? { id: req.session.user.id, phone: req.session.user.phone, name: req.session.user.name, email: req.session.user.email } : null,
  isAdmin: (req) => !!req.session?.admin,
  can: (req, perm) => !!req.session?.admin,   // tuỳ chọn: phân quyền theo bảng quyền bên dưới
  adminName: (req) => req.session?.admin?.username || 'quản trị',
} }));
```
Thêm: `/api/tich-diem/*`, trang `/diem-danh`, `/vi-voucher`, `/vi-diem`, `/gioi-thieu-ban-be`, `/admin/tich-diem`, file tĩnh `/tich-diem/assets/*`. Không muốn router phục vụ trang thì `pages: false`.

**4. Đăng nhập / đăng ký.**
```js
// ngay sau khi đăng nhập thành công (mật khẩu hoặc OTP) – không bao giờ ném lỗi, không làm chậm đáng kể
const dd = await loyal.afterLogin({ phone: user.phone });   // null hoặc { isNew, points, vouchers, message }
// trả dd.message cho trình duyệt để hiện thông báo nhỏ "Điểm danh thành công! +1.000 điểm"
// ngay sau khi tạo tài khoản mới, nếu form có ô ref (bat-ma-gioi-thieu.js tự điền từ link ?ref=)
const gt = await loyal.afterSignup({ phone: user.phone }, req.body.ref);   // null | {ok:true,…} | {ok:false,msg} – tài khoản vẫn tạo bình thường
```

**5. Thanh toán (quan trọng nhất).** Trong `POST /api/orders`:
```js
const user = getCurrentUser(req);
const lines = cart.items.map((i) => ({ productId: i.id, category: i.categorySlug, total: i.price * i.qty, noPromo: !!i.noPromo }));   // tính ở MÁY CHỦ
const u = await loyal.reserve(user, { orderCode, phone, goodsTotal /* tiền hàng sau giảm sản phẩm, chưa ship */, otherDiscount /* mã giảm giá */,
  orderTotal, lines, voucherCode: body.loyalty?.voucherCode, points: body.loyalty?.points, useReferral: body.loyalty?.useReferral, referralCode: body.loyalty?.referralCode });
if (!u.ok) return res.status(400).json({ ok: false, msg: u.msg });     // mã lỗi ở u.code; riêng u.code === 'ERROR' (lỗi nội bộ) nên cho đặt đơn không ưu đãi
order.discountLoyalty = u.totalDiscount;  // = referralDiscount + voucherDiscount + pointsDiscount
try { await saveOrder(order); } catch (e) { await loyal.release(orderCode); throw e; }
await loyal.orderCreated(orderCode);      // trừ điểm đang giữ, voucher → USED
```
Trong `/api/quote` gọi `loyal.quote(user, {...})` (không ghi) để hiện số giảm trước. Trang `/thanh-toan` có thể dùng khối gắn sẵn `public/uu-dai-thanh-toan.js` (hướng dẫn ở đầu file) và gửi `PolomeUuDai.value()` vào `body.loyalty`. `points: 999999999` nghĩa là "dùng tối đa được phép".

`noPromo: true` = dòng hàng không được giảm / dùng điểm / tính thưởng (vd sản phẩm pháp luật cấm khuyến mại – chờ chủ shop xác nhận danh sách, xem CLAUDE.md mục 6). HCK không có phần này; không đánh dấu dòng nào thì chạy y như HCK.

Thứ tự giảm như HCK: giảm sản phẩm / mã giảm giá (Polome) → giảm giới thiệu % trên tiền hàng → voucher trên phần còn lại → điểm. Voucher có cộng dồn với ưu đãi hạng thành viên không do cờ `ketHopHang` (kết quả có `combineWithTier`); Polome chưa có hạng thì bỏ qua.

**6. Trạng thái đơn.** Ở **mọi** chỗ đổi trạng thái đơn:
```js
await loyal.orderStatusChanged(orderCode, 'delivered' | 'cancelled' | 'returned' | 'confirmed', { finalTotal });
```
`finalTotal` = tổng tiền cuối khi hoàn một phần (để thu hồi phần thưởng chênh). Báo 2 lần không sao (có khoá chống trùng).

**7. Chạy nền.** `setInterval(() => loyal.runScheduled(), 30 * 60e3)` **ở một tiến trình** (pm2 cluster thì dùng cron riêng). Việc: voucher quá hạn → EXPIRED; giữ chỗ quá `giuChoGio` giờ → trả lại; giới thiệu "Chờ giao" mồ côi → "Đã liên kết".

**8. Layout và menu.** Thêm `<script src="/tich-diem/assets/bat-ma-gioi-thieu.js?v=1" defer></script>` vào layout chung. Thay header / footer tạm trong 4 trang khách bằng partial thật. Thêm link "Điểm danh", "Ví voucher", "Ví điểm", "Giới thiệu bạn bè" vào `/tai-khoan`, và mục "Điểm danh & giới thiệu" vào menu admin → `/admin/tich-diem`. Trang khách dùng `/dang-nhap?back=` (đúng tham số của Polome).

### API
| Phương thức | Đường dẫn | Ai gọi | Việc |
|---|---|---|---|
| GET | `/api/tich-diem/diem-danh/cau-hinh` | công khai | Cấu hình hiển thị + hôm nay |
| GET | `/api/tich-diem/diem-danh?thang=YYYY-MM` | khách | Tổng quan tháng, lịch, chuỗi, mốc, voucher nhận |
| POST | `/api/tich-diem/diem-danh` | khách | Điểm danh hôm nay (20 lần / 10 phút) |
| GET | `/api/tich-diem/voucher` | khách | Ví voucher |
| POST | `/api/tich-diem/voucher/kiem-tra` | khách | `{code, goodsTotal, lines, orderCode?}` → `{discount}` |
| GET | `/api/tich-diem/gioi-thieu/cau-hinh` | công khai | % giảm, % thưởng, giá trị điểm… |
| POST | `/api/tich-diem/gioi-thieu/kiem-tra` | công khai | `{ref, phone}` (20 lần / giờ / cặp) |
| GET | `/api/tich-diem/gioi-thieu` | khách | Mã, link, lời mời, danh sách (SĐT che) |
| GET | `/api/tich-diem/diem` | khách | Ví điểm + 100 giao dịch |
| POST | `/api/tich-diem/uu-dai/xem-truoc` | công khai* | Xem trước giảm (dùng điểm / voucher cần đăng nhập đúng SĐT) |
| GET | `/api/tich-diem/admin/me` | quản trị | Quyền của người đang xem |
| GET | `…/admin/diem-danh/tong-quan?tu&den` | loyalty.view | Thống kê |
| GET / POST | `…/admin/diem-danh/cau-hinh` | loyalty.view / loyalty.update | Cấu hình điểm danh |
| GET | `…/admin/diem-danh/lich-su?tu&den&sdt&trang` | loyalty.view | Lịch sử |
| GET | `…/admin/voucher?tu&den&sdt&nguon&trangThai&trang` | loyalty.view | Voucher đã cấp |
| POST | `…/admin/voucher/:code/thu-hoi` | loyalty.update | `{reason}` |
| GET | `…/admin/gioi-thieu` | referral.view | Quan hệ, top 10, tổng điểm, lần chạy nền |
| GET / POST | `…/admin/gioi-thieu/cau-hinh` | referral_settings.view / .update | Cấu hình giới thiệu |
| POST | `…/admin/gioi-thieu/xu-ly` | referral.update | Chạy việc nền ngay |
| GET | `…/admin/diem`, `…/admin/diem/lich-su?sdt` | points.view | Ví, sổ, giữ chỗ |
| POST | `…/admin/diem/dieu-chinh` | points.adjust | `{phone, points, reason, requestId}` |
| GET | `…/admin/nhat-ky` | một quyền xem | 300 dòng nhật ký |
| GET | `…/admin/xuat/{gioi-thieu,vi-diem,giao-dich,diem-danh,voucher}.csv` | referral.export / points.export / loyalty.view | CSV mở bằng Excel |

Lệnh ghi chỉ nhận `Content-Type: application/json` (415 nếu khác) – chặn CSRF cơ bản. Lỗi nghiệp vụ trả 400 kèm `code` (vd `VOUCHER_MIN`, `REFERRAL_ALREADY_USED`, `INSUFFICIENT`), quá giới hạn trả 429.

### Quyền (tên như HCK)
`loyalty.view`, `loyalty.update`, `referral.view`, `referral.update`, `referral.export`, `referral_settings.view`, `referral_settings.update`, `points.view`, `points.adjust`, `points.export`. Không truyền `can` thì mọi quyền = `isAdmin`.

### Bảng dữ liệu
`loyal_checkins`, `loyal_vouchers`, `loyal_voucher_log`, `loyal_ledger` (sổ cái chỉ thêm), `loyal_holds`, `loyal_referrals`, `loyal_config`, `loyal_meta`, `loyal_log`. Chi tiết cột trong `server/schema.sql`.

### Cấu hình (sửa ở trang quản trị, lưu ở `loyal_config`)
Điểm danh: `bat`, `tuDong`, `ten`, `moTa`, `mau`, `diemNgay` 1000, `ngayDoi` {bat, 30000}, `moc` m10/m20/m30 {bat, 10000/20000/30000}, `hanNgay` 30, `donToiThieu` 200000, `phamVi` {loai: tatca|danhmuc|sanpham, ds}, `batDau`, `ketThuc`, `ketHopHang` false, `ngayDacBiet` [], `thongBao`, `theLe`.
Giới thiệu: `bat`, `giam` 5 (0–50), `thuong` 5 (0–50), `giaTriDiem` 1, `diemToiDaPhanTram` 10, `donToiThieu` 0, `canXacThuc` false, `giuChoGio` 72, `theoDoiNgay` 60, `nhoLinkNgay` 30, `noiDungChiaSe`.
Biến môi trường: xem `.env.example` (không có bí mật).

### Chạy bản thử và kiểm thử
```
node --test                       # 44 bài, không cần mạng, không cần biến môi trường
node demo/server.mjs --reset      # http://127.0.0.1:5204/demo
```
Bản thử lưu dữ liệu ở `demo/.du-lieu-demo.json` và `demo/.don-demo.json` (đã có trong `.gitignore`).

### Giới hạn và việc dev còn phải làm
- `express-router.js` chưa chạy với Express thật (máy làm gói không cài Express); bản thử dùng cùng bảng route qua `node:http`.
- Giao diện mới kiểm bằng `curl` + kiểm cú pháp, **chưa mở bằng trình duyệt** (máy làm gói thiếu RAM). Dev mở thử cả 4 trang khách và trang quản trị ở 390px và 1440px trước khi lên web.
- Bộ đếm giới hạn số lần nằm trong bộ nhớ một tiến trình, tính theo SĐT (như shop cũ, không theo IP); chạy nhiều tiến trình thì đưa vào Redis / bảng. Nên thêm giới hạn theo IP ở nginx cho `/api/tich-diem/gioi-thieu/kiem-tra` và `/api/tich-diem/uu-dai/xem-truoc` (hai chỗ này cho biết một SĐT đã từng mua hay chưa).
- Danh sách admin (ví, giao dịch) đọc cả bảng rồi lọc trong Node: đủ cho shop nhỏ; khi vài chục nghìn khách thì chuyển sang truy vấn SQL có `SUM … GROUP BY phone` và phân trang.
- Chưa có: quà điểm ngày lễ khi đăng nhập / email chúc mừng ngày lễ của HCK (`thuongLe_`, `guiMailLe_`), ưu đãi sinh nhật – thuộc gói "trang sự kiện" / chăm sóc khách.
