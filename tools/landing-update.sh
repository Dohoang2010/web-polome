#!/bin/sh
# Tải / cập nhật landing Miến gà (https://polome.vn/mien-ga/) từ GitHub vào /opt/polome/landing/mien-ga.
# Chạy trên VPS: sudo -u polome sh /opt/polome/tools/landing-update.sh
set -e
D="${LANDING_DIR:-/opt/polome/landing/mien-ga}"
if [ -d "$D/.git" ]; then git -C "$D" pull -q --ff-only; else mkdir -p "$(dirname "$D")"; git clone -q --depth 1 https://github.com/qanh140303-design/mien-ga-landing "$D"; fi
echo "Landing đã cập nhật: $(git -C "$D" log -1 --format='%h %s')"
