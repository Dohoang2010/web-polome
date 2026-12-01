# Gói 13 – Giao diện · Bản nháp & phiên bản · Sao lưu tự động (Polome)

Gói rời, chuyển từ cách site cũ Hương Chất Kids (HCK, bản code 20/10/2026) đang làm. Dev Polome chép thư mục này vào code Polome và gắn theo mục "Gắn vào Polome".

- Không cần cài thêm gì: Node 18 trở lên, không có thư viện ngoài (Express do Polome truyền vào). Sao lưu dùng bash, gpg/openssl, tar, systemd có sẵn trên Ubuntu.
- Mọi dữ liệu mẫu đều là giả. Không có tên, logo, hotline, khách hay tài khoản nào của HCK.

---

## Dành cho chủ shop

### Gói này làm gì

1. **Chỉnh giao diện** ở `/admin/giao-dien`, mục "Màu, phông, bố cục":
   - 6 màu (màu chính, màu phụ, màu nhấn, màu chữ, nền, nền mềm) và 5 bộ màu có sẵn.
   - Phông chữ nội dung và tiêu đề (8 phông có tiếng Việt), cỡ chữ 16–20px, bo góc.
   - Bố cục: độ rộng trang, số cột sản phẩm trên điện thoại và máy tính, header dính hay không, ẩn/hiện ô tìm kiếm, giỏ hàng, tài khoản.
   - Thứ tự và ẩn/hiện các khối trang chủ.
2. **Giao diện ngày lễ** tự bật, tự tắt theo lịch: 19 ngày lễ có sẵn, gồm Tết Nguyên Đán, Giỗ Tổ và Trung Thu tính theo âm lịch Việt Nam, cùng 8/3, 20/10, Giáng sinh… Hiện một dải chào mừng đầu trang và hiệu ứng rơi nhẹ. **Chỉ là trang trí: không đổi giá, giỏ hàng, mã giảm giá hay đơn hàng.** Trang thanh toán không trang trí.
3. **Bản nháp → Xem thử → Xuất bản.** Sửa gì cũng vào bản nháp trước, khách chưa thấy. Khung bên phải hiện ngay bản nháp trên chính website. Bấm **Xuất bản** thì khách mới thấy.
4. **Phiên bản và khôi phục.** Mỗi lần Xuất bản là một phiên bản. Bấm **So sánh** để xem khác gì (viết bằng tiếng Việt, ví dụ "Màu chính: #E8552B → #2F6FDB"). Bấm **Khôi phục** để đưa bản cũ về bản nháp, rồi Xuất bản lại.
5. **Link xem thử** gửi cho người khác xem bản nháp. Link có mã riêng, tự hết hạn (mặc định 7 ngày), thu hồi được, Google không đánh chỉ mục.
6. **Sao lưu tự động** trên máy chủ: 3 giờ sáng mỗi đêm sao lưu cơ sở dữ liệu và cấu hình. Ảnh tải lên được sao lưu mỗi Chủ nhật. Ngày 1 hằng tháng gói một bản tháng có khoá và tự thử khôi phục để chắc bản sao lưu dùng được. Lỗi thì báo cho shop.

### Chạy thử trên máy (không đụng web thật)

Cần Node.js 18 trở lên. Mở cửa sổ lệnh trong thư mục này rồi gõ:

```
node demo/server.mjs
```

Mở trình duyệt vào **http://127.0.0.1:5210/demo** ("Bảng thử"):

1. Chọn "Quản Trị Thử" (thay cho đăng nhập).
2. Mở "Trang quản trị /admin/giao-dien", đổi màu chính hoặc chọn một bộ màu. Khung bên phải đổi theo, còn "Trang chủ shop GIẢ" (bản thật) chưa đổi.
3. Bấm **Xuất bản**, mở lại trang chủ: đã đổi.
4. Mục "Phiên bản & xem thử": bấm So sánh, Khôi phục, Tạo link xem thử.
5. Ở Bảng thử, tua đồng hồ tới 2027-02-06 rồi mở trang chủ để thấy giao diện Tết.

Thử thêm "Biên Tập Thử": người này sửa được nhưng nút Xuất bản bị khoá. Làm lại từ đầu: `node demo/server.mjs --reset`. Dừng bằng Ctrl+C.

### Quy tắc lấy từ HCK

| Quy tắc | Cách làm (giống HCK, trừ chỗ ghi "mới") |
|---|---|
| Giờ tính ngày | Giờ Việt Nam (UTC+7), không theo múi giờ máy chủ hay máy khách. |
| Âm lịch | Tính thiên văn theo múi giờ +7 (khác lịch Trung Quốc ở vài năm, vd Tết 2030). Đối chiếu bảng ngày đã công bố (Tết 2024–2035, Giỗ Tổ 2023–2028, Trung Thu 2023–2030). Lệch bảng thì không bật ngày lễ đó và báo lỗi. |
| Khi nào hiện | Từ 00:00 ngày (sự kiện − 3 ngày, sửa được) đến hết ngày kết thúc. Trùng nhau: ưu tiên cao hơn thắng; bằng nhau thì ngày lễ đứng trước thắng. |
| Ngày theo quy tắc | Ngày của Mẹ: Chủ nhật thứ 2 tháng 5. Ngày của Cha: Chủ nhật thứ 3 tháng 6. Black Friday: thứ Sáu sau thứ Năm thứ 4 tháng 11, kéo tới Cyber Monday. |
| Nhập tay | Sửa ngày riêng cho một năm; năm khác vẫn tự tính. |
| Hiệu ứng | Tắt khi khách chọn giảm chuyển động, máy yếu, tiết kiệm dữ liệu. Ít hạt trên điện thoại. Trang chủ chạy liên tục, trang khác dừng sau 60 giây. Khách đóng dải chào thì tắt luôn hiệu ứng trong phiên. |
| Màu khi đổi màu chính | Sắc nhạt/đậm tự tính. Màu nút được làm đậm tới khi chữ trắng đạt tương phản ≥ 4.6:1. |
| Bản nháp | Mọi thay đổi là bản nháp; khách chỉ thấy sau khi Xuất bản. |
| Khôi phục | Đưa phiên bản cũ về **bản nháp**, không lên web ngay. |
| Link xem thử | Chụp lại bản nháp lúc tạo, mã riêng, sống 7 ngày, có dải "BẢN XEM THỬ – CHƯA XUẤT BẢN", không cho Google đánh chỉ mục. **Mới:** có chữ ký chống sửa mã, thu hồi được, bấm sang trang khác vẫn xem thử. |
| Sao lưu đêm | 03:00 mỗi đêm; tự kiểm tra bản CSDL đọc lại được rồi mới giữ; giữ 30 ngày, luôn giữ ít nhất 7 bản mới nhất. |
| Ảnh tải lên | Sao lưu mỗi Chủ nhật (HCK: ảnh chat), hoặc mỗi đêm nếu bật. |
| Bản tháng | Ngày 1 hằng tháng 04:00, mã hoá AES-256. Chưa có mật khẩu thì không tạo, chỉ báo nhắc. **Mới:** gửi ra ngoài bằng rclone thay cho gửi Gmail, tự thử khôi phục. |

---

## Dành cho dev

### Tệp

| Tệp | Vai trò |
|---|---|
| `server/index.js` | `createGiaoDien({ store, config, hooks })` → `{ settings, router, headTags, bodyTop, htmlClass, getTheme, homeBlocks, holiday, themeCss, pageHeaders, readOverrides, runScheduled }` |
| `server/settings.js` | Kho cấu hình có phiên bản, dùng chung: nháp, xuất bản, lịch sử, so sánh, khôi phục, link xem thử |
| `server/theme.js` | Thuần: chuẩn hoá cấu hình giao diện, sinh CSS biến, sắc độ, tương phản WCAG, link Google Fonts |
| `server/am-lich.js`, `server/le-hoi.js`, `server/le-hoi-mac-dinh.js` | Thuần: âm lịch Việt Nam, chọn ngày lễ, 19 ngày lễ mặc định |
| `server/diff.js`, `server/token.js` | Thuần: so sánh dễ đọc; ký/kiểm mã link xem thử (HMAC-SHA256) |
| `server/routes.js`, `server/express-router.js` | Bảng route không phụ thuộc framework; adapter Express |
| `server/store-json.js`, `server/schema.sql` | Kho JSON (chỉ thử); bảng PostgreSQL `ht_*` |
| `public/le-hoi.js`, `public/le-hoi.css` | Lớp trang trí ngày lễ trên trình duyệt |
| `public/admin-*.{html,css,js}` | Trang `/admin/giao-dien` |
| `sao-luu/*` | Script sao lưu, khôi phục, thử khôi phục, cài đặt, systemd, `giu-lai.mjs` (đặt tên, chọn bản xoá) |
| `demo/`, `test/` | Bản chạy thử (cổng 5210), kiểm thử `node --test` |

### Gắn vào Polome

1. Chạy `server/schema.sql` (sao lưu CSDL trước). Viết `store-postgres.js` có đúng các hàm của `server/store-json.js`.
2. Khởi tạo và gắn router **trước** các route trang của Polome:

```js
import { createGiaoDien } from './modules/13-giao-dien-phien-ban-sao-luu/server/index.js';
const gd = createGiaoDien({ store, hooks: { isAdmin, can, adminName } });   // biến môi trường POLOME_HT_* tự đọc
app.use(gd.router({ express }));
setInterval(() => gd.runScheduled(), 24 * 3600e3);                          // dọn link xem thử hết hạn
```

3. Trong layout chung (mọi trang khách, không áp cho trang quản trị):

```js
res.set(await gd.pageHeaders(req));                         // xem thử → noindex, không cache
`<html lang="vi" class="${await gd.htmlClass(req)}">
<head> … CSS chính của Polome …
${await gd.headTags(req)}                                    // phông, /giao-dien/theme.css?v=…, le-hoi.css, le-hoi.js
</head><body>${await gd.bodyTop(req)} …`                     // dải "BẢN XEM THỬ" / "BẢN NHÁP" (rỗng khi xem bản thật)
```

4. Trang chủ vẽ khối theo `await gd.homeBlocks(req)`; header đọc `(await gd.getTheme(req)).boCuc.header` để ẩn ô tìm kiếm, giỏ hàng, tài khoản.
5. Đối chiếu tên biến CSS: gói xuất `--primary` (giữ đúng tên Polome đang dùng) và các biến mới `--primary-strong`, `--secondary`, `--accent`, `--ink`, `--bg`, `--bg-soft`, `--font-body`, `--font-head`, `--fs-base`, `--radius`, `--container`, `--grid-cols-*`. Muốn áp thẳng lên HTML có sẵn thì truyền `config.selectors` (`body`, `heading`, `container`, `productGrid`, `header`).

**Hook**

| Hook | Bắt buộc | Trả về |
|---|---|---|
| `isAdmin(req)` | có | đang đăng nhập trang quản trị |
| `can(req, perm)` | không (mặc định = isAdmin) | quyền `giao-dien.view`, `giao-dien.edit`, `giao-dien.publish`, hoặc quyền riêng của gói khác |
| `adminName(req)` | không | tên người thao tác, ghi vào lịch sử |
| `adminLoginUrl` | không | mặc định `/admin/login` |

### API

| Method | Đường dẫn | Quyền | Việc |
|---|---|---|---|
| GET | `/giao-dien/theme.css?v=` | công khai | CSS giao diện (`?v=` đúng → cache 1 năm; `?xem=` / `?nhap=1` → không cache) |
| GET | `/api/giao-dien/le-hoi?path=` | công khai | ngày lễ đang chạy cho trang `path`; `le`, `le_ngay` chỉ dùng khi đang xem thử |
| GET | `/api/giao-dien/admin/me` | view | người dùng + quyền theo từng mục |
| GET | `/api/giao-dien/admin/thong-tin` | view | danh sách màu, bộ màu, phông, chủ đề, hiệu ứng |
| GET | `/api/giao-dien/admin/cai-dat/:key` | xem (của mục) | bản nháp + bản đang chạy + cảnh báo |
| GET | `/api/giao-dien/admin/cai-dat/:key/mac-dinh` | xem | cấu hình mặc định |
| POST | `/api/giao-dien/admin/cai-dat/:key/nhap` | sửa | `{data}` lưu bản nháp |
| POST | `/api/giao-dien/admin/cai-dat/:key/bo-nhap` | sửa | bỏ bản nháp |
| POST | `/api/giao-dien/admin/cai-dat/:key/xuat-ban` | xuất bản | `{note}` xuất bản |
| GET | `/api/giao-dien/admin/cai-dat/:key/lich-su` | xem | danh sách phiên bản |
| GET | `/api/giao-dien/admin/cai-dat/:key/so-sanh?tu=&den=` | xem | so sánh: số phiên bản, `published`, `draft`, `default` |
| POST | `/api/giao-dien/admin/cai-dat/:key/khoi-phuc` | sửa | `{version}` → bản nháp |
| GET / POST | `/api/giao-dien/admin/xem-thu` | view / edit | danh sách / tạo link `{keys, hours}` |
| POST | `/api/giao-dien/admin/xem-thu/:id/thu-hoi` | edit | thu hồi link |
| GET | `/api/giao-dien/admin/le-hoi/lich?nam=` | view | lịch ngày lễ cả năm (theo bản nháp) |
| GET | `/api/giao-dien/admin/nhat-ky` | view | nhật ký thao tác |
| GET | `/admin/giao-dien` | view | trang quản trị |

Lệnh ghi chỉ nhận `Content-Type: application/json` (chặn CSRF cơ bản). Mở `/?xem=<mã>` đặt cookie `pl_xem` (HttpOnly, hết hạn theo link); `?xem=thoat` để thoát.

### Kho cấu hình có phiên bản cho gói khác

```js
gd.settings.register('doi-tac', {
  label: 'Đối tác affiliate', defaults: () => DEFAULT_CONFIG, normalize: normalizeConfig,
  labels: { enabled: 'Bật chương trình', 'rates.link': '% qua link' }, perms: { edit: 'affiliate.settings', publish: 'affiliate.settings' },
});
const cfg = (await gd.settings.getPublished('doi-tac')).data;   // gói đó đọc cấu hình đang chạy
```

Mục mới tự hiện ở tab "Phiên bản & xem thử" (lịch sử, so sánh, khôi phục, link xem thử). Màn sửa riêng của gói đó gọi `POST …/cai-dat/doi-tac/nhap` thay vì ghi thẳng.

### Bảng dữ liệu

`ht_cai_dat` (bản nháp, số phiên bản đang chạy), `ht_phien_ban` (mỗi lần xuất bản 1 dòng, giữ 100 bản mỗi mục), `ht_xem_thu` (link xem thử + bản nháp chụp lại), `ht_nhat_ky`. Chi tiết trong `server/schema.sql`.

### Sao lưu tự động

**Cài** (root, trên máy chủ, khi chủ shop đồng ý): `cd sao-luu && sudo bash cai-dat.sh`. Script chép các tệp vào `/opt/polome-sao-luu`, tạo `/etc/polome/sao-luu.env` (quyền 600) và bật `polome-sao-luu.timer` (03:00) cùng `polome-sao-luu-thang.timer` (ngày 1, 04:00), theo giờ Việt Nam.

| Tệp trong `/var/backups/polome` | Nội dung |
|---|---|
| `csdl/polome-csdl-YYYYMMDD-HHMMSS.dump.gpg` | PostgreSQL `pg_dump -Fc` (MySQL: `.sql.gz.gpg`), đã kiểm tra đọc lại được |
| `cau-hinh/polome-cau-hinh-….tar.gz.gpg` | các tệp trong `POLOME_HT_TEP_CAU_HINH` |
| `upload/polome-upload-….tar.gz.gpg` | thư mục ảnh tải lên (Chủ nhật) |
| `thang/polome-thang-….tar.gpg` | gói tháng: bản CSDL + cấu hình + ảnh mới nhất |
| `lan-cuoi.txt`, `lan-cuoi-thang.txt`, `thu-khoi-phuc-lan-cuoi.txt` | kết quả lần chạy gần nhất |

- Mã hoá: `gpg --symmetric --cipher-algo AES256` hoặc `openssl enc -aes-256-cbc -pbkdf2 -iter 200000`. Mật khẩu đi qua đầu vào chuẩn hoặc biến môi trường, không lên dòng lệnh. Chưa có mật khẩu: bản đêm vẫn lưu trên máy (chỉ root đọc) nhưng không gửi ra ngoài; bản tháng không tạo.
- Giữ lại: `giu-lai.mjs` chọn bản xoá theo **ngày giờ trong tên tệp**: giữ 30 ngày và luôn giữ 7 bản mới nhất; bản tháng giữ 12 tháng. Tệp lạ không bao giờ bị xoá. Không có `node` thì không xoá gì.
- Ra ngoài: có `POLOME_HT_RCLONE_REMOTE` thì `rclone copy` tệp đã mã hoá vào `<remote>/ngay` và `<remote>/thang`. Bản ở `ngay` xoá sau 90 ngày, ở `thang` không tự xoá.
- Báo lỗi: luôn ghi `journalctl -t polome-sao-luu`; thêm `POLOME_HT_LENH_BAO_LOI` (chương trình) hoặc `POLOME_HT_WEBHOOK_BAO_LOI` (POST `{"text": …}`) nếu có. Ổ đĩa còn dưới 1024MB thì dừng.
- MySQL: đặt `POLOME_HT_DB_LOAI=mysql` và tạo `/etc/polome/mysql-sao-luu.cnf` (quyền 600) gồm `[client]`, `user=…`, `password=…`. Dump dùng `--single-transaction --routines --triggers --events`, kiểm tra dòng `Dump completed`.

**Khôi phục** (root, chỉ khi chủ shop đồng ý):

```
sudo bash /opt/polome-sao-luu/khoi-phuc.sh csdl /var/backups/polome/csdl/polome-csdl-<ngày>.dump.gpg
#   hỏi gõ "KHOI PHUC" → dừng web (POLOME_HT_DICH_VU_APP) → chụp bản hiện tại vào truoc-khoi-phuc-*.dump → pg_restore --clean → bật web
sudo bash /opt/polome-sao-luu/khoi-phuc.sh csdl <tệp> --vao polome_kiem_tra          # nạp vào CSDL khác để xem trước
sudo bash /opt/polome-sao-luu/khoi-phuc.sh upload <tệp>                              # chép lại ảnh, không xoá ảnh đang có
sudo bash /opt/polome-sao-luu/khoi-phuc.sh cau-hinh <tệp> --dich /root/xem-cau-hinh  # giải nén ra để chép tay
sudo bash /opt/polome-sao-luu/khoi-phuc.sh thang <tệp-tháng> --dich /root/goi-thang  # mở gói tháng, rồi khôi phục từng tệp
```

Máy chủ mới hoàn toàn: cài Polome, cài gói này (`cai-dat.sh`), điền `/etc/polome/sao-luu.env` với **cùng mật khẩu sao lưu**, chép gói tháng (từ rclone) về, chạy `khoi-phuc.sh thang`, rồi `khoi-phuc.sh csdl`, `upload`, `cau-hinh`.

**Thử khôi phục** (làm ngay sau khi cài; sau đó tự chạy mỗi tháng):

1. `sudo bash /opt/polome-sao-luu/thu-khoi-phuc.sh`: lấy bản CSDL mới nhất, giải mã, nạp vào CSDL tạm `polome_thu_kp_<số>`, đếm bảng và số dòng, so số bảng với CSDL thật, rồi xoá CSDL tạm. Không đụng CSDL thật.
2. `cat /var/backups/polome/thu-khoi-phuc-lan-cuoi.txt` phải bắt đầu bằng `OK`.
3. Mỗi quý thử tay thêm một lần: `khoi-phuc.sh csdl <tệp> --vao polome_kiem_tra`, mở vài đơn hàng, khách, sản phẩm và so với web thật, rồi `dropdb polome_kiem_tra`.
4. Mở thử một bản ở máy khác bằng mật khẩu chủ shop giữ: `gpg -d polome-csdl-….dump.gpg > thu.dump` (Windows dùng Gpg4win). Mở được nghĩa là mật khẩu còn đúng.

### Kiểm thử

```
node --test        # 65 bài: âm lịch + ngày lễ (port HCK), giao diện, phiên bản, link xem thử, route, sao lưu
npm run check:sh   # bash -n cho các script sao lưu (cũng nằm trong node --test nếu máy có bash)
```

Script sao lưu không chạy trong kiểm thử. Chỉ phần thuần (đặt tên, chọn bản xoá) và cú pháp được kiểm.
