#!/bin/bash
# Cài Polome lên VPS Ubuntu 24.04 (chạy 1 lần bằng root): bash setup-vps.sh
# Tạo: user polome, repo git /srv/polome.git (push vào là tự deploy), app /opt/polome, dịch vụ systemd, nginx, tường lửa, sao lưu hằng ngày.
set -e
APP=/opt/polome
REPO=/srv/polome.git

export DEBIAN_FRONTEND=noninteractive
command -v node >/dev/null || { curl -fsSL https://deb.nodesource.com/setup_24.x | bash -; apt-get install -y nodejs; }
apt-get install -y -qq git nginx ufw

id polome >/dev/null 2>&1 || useradd --system --create-home --shell /usr/sbin/nologin polome
mkdir -p $APP /var/backups/polome
chown polome:polome $APP

# Repo nhận code: push vào nhánh main → hook triển khai
if [ ! -d $REPO ]; then
  git init --bare -b main $REPO
fi
cp "$(dirname "$0")/post-receive" $REPO/hooks/post-receive
chmod +x $REPO/hooks/post-receive

# .env cho web thật (chỉ tạo nếu chưa có – không ghi đè)
if [ ! -f $APP/.env ]; then
  cat > $APP/.env <<EOF
PORT=3000
NODE_ENV=production
SESSION_SECRET=$(openssl rand -hex 32)
ADMIN_USER=admin
ADMIN_PASS=
SITE_URL=http://160.250.4.124
COOKIE_SECURE=0
EOF
  chown polome:polome $APP/.env; chmod 600 $APP/.env
fi

cp "$(dirname "$0")/polome.service" /etc/systemd/system/polome.service
cp "$(dirname "$0")/nginx.conf" /etc/nginx/sites-available/polome
ln -sf /etc/nginx/sites-available/polome /etc/nginx/sites-enabled/polome
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
systemctl daemon-reload
systemctl enable polome

# Tường lửa: chỉ mở SSH + web
ufw allow OpenSSH >/dev/null; ufw allow 'Nginx Full' >/dev/null; ufw --force enable >/dev/null

# Sao lưu DB + ảnh lúc 3h sáng mỗi ngày, giữ 14 bản
cp "$(dirname "$0")/backup.sh" /usr/local/bin/polome-backup; chmod +x /usr/local/bin/polome-backup
echo "0 3 * * * root /usr/local/bin/polome-backup" > /etc/cron.d/polome-backup
echo "Xong. Từ máy có code: git remote add vps root@<IP>:$REPO && git push vps main"
