# Triển khai & vận hành Polome trên VPS

| | |
|---|---|
| VPS | Ubuntu 24.04 · `160.250.4.124` · 5 CPU · 12GB RAM |
| Vào VPS | `ssh polome` (khoá `~/.ssh/id_ed25519_polome_vps`, cấu hình trong `~/.ssh/config`) |
| Code chạy ở | `/opt/polome` (user `polome`, dịch vụ systemd `polome`, Node cổng 3000) |
| Repo nhận code trên VPS | `/srv/polome.git` – push vào nhánh `main` là tự triển khai |
| Dữ liệu | `/opt/polome/data/shop.db` (database) · `/opt/polome/public/uploads/` (ảnh) · `/opt/polome/.env` |
| Sao lưu | 3h sáng mỗi ngày → `/var/backups/polome/` (giữ 14 ngày) |
| Mã nguồn gốc | GitHub `Dohoang2010/web-ttt` (private) |

## 1. Cài lần đầu (đã làm ngày 01/12/2026)
```bash
scp -r deploy polome:/root/polome-deploy
ssh polome "bash /root/polome-deploy/setup-vps.sh"
git remote add vps polome:/srv/polome.git
git push vps main
```
Mật khẩu quản trị lần đầu được sinh ngẫu nhiên, xem bằng:
```bash
ssh polome cat /opt/polome/data/admin-password.txt
```
Đăng nhập `/admin` → đổi mật khẩu → xoá file đó: `ssh polome rm /opt/polome/data/admin-password.txt`.

## 2. Cập nhật code
Từ bất kỳ máy nào có khoá SSH vào VPS và quyền GitHub:
```bash
git clone https://github.com/Dohoang2010/web-ttt.git && cd web-ttt
git remote add vps polome:/srv/polome.git
# sửa code, chạy npm test
git push origin main   # sao lưu lên GitHub
git push vps main      # triển khai: VPS tự cài thư viện, chạy kiểm thử, khởi động lại
```
Nếu kiểm thử trên VPS lỗi, web **giữ bản cũ** và in lỗi ra màn hình.

## 3. Lệnh hay dùng trên VPS
```bash
systemctl status polome          # tình trạng
journalctl -u polome -f          # xem log
systemctl restart polome         # khởi động lại
polome-backup                    # sao lưu ngay
ls /var/backups/polome           # các bản sao lưu
```
Khôi phục: `systemctl stop polome && cp /var/backups/polome/shop-NGAY.db /opt/polome/data/shop.db && rm -f /opt/polome/data/shop.db-* && chown polome: /opt/polome/data/shop.db && systemctl start polome`.

Nên định kỳ tải bản sao lưu về máy khác / Google Drive (VPS hỏng là mất cả bản sao lưu trên đó):
```bash
scp polome:/var/backups/polome/shop-$(date +%F).db .
```

## 4. Nhập nhiều sản phẩm cùng lúc
Chuẩn bị `products.json` + thư mục ảnh (định dạng ghi ở đầu `tools/import-products.js`). Script **chỉ thêm mới**, sản phẩm trùng đường dẫn sẽ bị bỏ qua.
```bash
polome-backup                                        # (trên VPS) sao lưu trước
scp -r thu-muc-nhap polome:/tmp/nhap                 # (trên máy) gửi lên – để ở /tmp, user polome không đọc được /root
ssh polome "chown -R polome: /tmp/nhap && cd /opt/polome && sudo -u polome node tools/import-products.js /tmp/nhap/products.json /tmp/nhap/img && rm -rf /tmp/nhap"
```

## 5. Gắn tên miền + HTTPS (khi có tên miền)
1. Trỏ bản ghi **A** của tên miền (và `www`) về `160.250.4.124`.
2. Trên VPS:
```bash
apt-get install -y certbot python3-certbot-nginx
certbot --nginx -d tenmien.vn -d www.tenmien.vn --redirect -m email@cuaban --agree-tos
sed -i 's#^SITE_URL=.*#SITE_URL=https://tenmien.vn#' /opt/polome/.env && systemctl restart polome
```
Certbot tự gia hạn chứng chỉ. Sau khi có HTTPS, cookie đăng nhập tự bật chế độ Secure (NODE_ENV=production).

> Lưu ý: khi **chưa có HTTPS**, trình duyệt sẽ không gửi cookie Secure → không đăng nhập được. Vì vậy `.env` trên VPS
> có `COOKIE_SECURE=0` cho tới khi gắn HTTPS; gắn xong thì xoá dòng này và `systemctl restart polome`.

## Tên miền & HTTPS (đã làm 03/12/2026)
- polome.vn và www.polome.vn trỏ bản ghi A về 160.250.4.124 (DNS Vietnix).
- HTTPS bằng Let's Encrypt (certbot, tự gia hạn qua certbot.timer). Vào http hoặc bằng IP thì tự chuyển sang https://polome.vn.
- `.env` trên VPS: `SITE_URL=https://polome.vn`, cookie secure bật (đã bỏ `COOKIE_SECURE=0`).
