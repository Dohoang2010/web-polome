#!/bin/bash
# Sao lưu database + ảnh tải lên vào /var/backups/polome, giữ 14 ngày gần nhất
set -e
D=$(date +%F)
OUT=/var/backups/polome
mkdir -p $OUT
cd /opt/polome
node -e "new (require('node:sqlite').DatabaseSync)('data/shop.db').exec(\"VACUUM INTO '$OUT/shop-$D.db'\")" 2>/dev/null || cp data/shop.db $OUT/shop-$D.db
tar -czf $OUT/uploads-$D.tar.gz -C public uploads
# Dữ liệu các gói rời (mua kèm, lọc ship…) lưu ở data/*.json
ls data/*.json >/dev/null 2>&1 && tar -czf $OUT/data-json-$D.tar.gz data/*.json
find $OUT -type f -mtime +14 -delete
