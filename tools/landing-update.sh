#!/bin/sh
# Tải / cập nhật các landing chạy quảng cáo từ GitHub vào /opt/polome/landing/:
#   https://polome.vn/mien-ga/          ← qanh140303-design/mien-ga-landing
#   https://polome.vn/hexacare/         ← qanh140303-design/hexacare-landing
#   https://polome.vn/mabelle/          ← qanh140303-design/ao-lot-mabelle
#   https://polome.vn/d3k2/             ← qanh140303-design/d3k2-landing
#   https://polome.vn/gac-huou-non/     ← qanh140303-design/gac-huou-sumo-landing
#   https://polome.vn/vang-sua-canxi/   ← qanh140303-design/vang-sua-canxi-landing
#   https://polome.vn/lotte/            ← qanh140303-design/nuoc-ep-lotte-landing
#   https://polome.vn/bo-3/             ← qanh140303-design/bo-3-landing
# Chạy trên VPS: sudo -u polome sh /opt/polome/tools/landing-update.sh
set -e
B=/opt/polome/landing
lay() { # thư mục, repo
  D="$1"
  if [ -d "$D/.git" ]; then git -C "$D" pull -q --ff-only; else mkdir -p "$(dirname "$D")"; git clone -q --depth 1 "https://github.com/qanh140303-design/$2" "$D"; fi
  echo "$2 đã cập nhật: $(git -C "$D" log -1 --format='%h %s')"
}
lay "${LANDING_DIR:-$B/mien-ga}" mien-ga-landing
lay "${LANDING_HX_DIR:-$B/hexacare}" hexacare-landing
lay "${LANDING_MB_DIR:-$B/mabelle}" ao-lot-mabelle
lay "${LANDING_D3_DIR:-$B/d3k2}" d3k2-landing
lay "${LANDING_SUMO_DIR:-$B/gac-huou-non}" gac-huou-sumo-landing
lay "${LANDING_VS_DIR:-$B/vang-sua-canxi}" vang-sua-canxi-landing
lay "${LANDING_LOTTE_DIR:-$B/lotte}" nuoc-ep-lotte-landing
lay "${LANDING_BO3_DIR:-$B/bo-3}" bo-3-landing
rm -rf "$B/hexacare-be-gai" # trang bé gái cũ (trước 08/12/2026), nay là /hexacare/#be
