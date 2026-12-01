// Nối gói 13 "Giao diện – Ngày lễ – Phiên bản" (modules/giao-dien) với Polome.
// Dùng: Trình chỉnh sửa giao diện (màu, phông, bố cục, khối trang chủ), Giao diện ngày lễ, Phiên bản & xem thử.
// KHÔNG dùng phần sao lưu của gói (Polome đã sao lưu hằng ngày bằng deploy/backup.sh).
// Chưa bấm "Xuất bản" lần nào → web giữ nguyên màu / phông hiện tại (không nạp theme.css).
const crypto = require('crypto');
const { createGiaoDien, createJsonStore } = require('../modules/giao-dien/server/index.js');
const { dataFile, secret, readSession } = require('./util');
const { get } = require('./db');
const isAdmin = req => { const id = readSession(req, 'adm'); return !!(id && get("SELECT 1 FROM users WHERE id = ? AND active = 1 AND role = 'admin'", id)); };
const adminName = req => (get('SELECT username FROM users WHERE id = ?', readSession(req, 'adm') || 0) || {}).username || 'quản trị';

process.env.POLOME_HT_SITE_URL ||= process.env.SITE_URL || 'http://160.250.4.124';
// Khoá ký link xem thử: suy ra từ khoá bí mật sẵn có của web (không ghi vào code / repo)
process.env.POLOME_HT_PREVIEW_SECRET ||= crypto.createHmac('sha256', secret()).update('polome-xem-thu').digest('hex');

const gd = createGiaoDien({ store: createJsonStore(dataFile('giao-dien')), hooks: { isAdmin, adminName } });

// Thẻ <head> cho trang khách: bỏ file màu/phông khi chưa xuất bản giao diện lần nào (ngày lễ vẫn chạy)
gd.polomeHead = async req => {
  let tags = await gd.headTags(req);
  const pub = await gd.settings.getPublished('giao-dien');
  if (!pub.version && tags.includes('/giao-dien/theme.css?v=')) tags = tags.split('\n').filter(l => !/fonts\.g|theme\.css/.test(l)).join('\n');
  return tags;
};
module.exports = gd;
