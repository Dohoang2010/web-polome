// Trò "Mở hộp quà" (28/12/2026): đặt hàng xong khách chọn 1 trong 3 hộp, hộp nào cũng có CÙNG một mã giảm cho đơn sau (không may rủi).
// Mức giảm / đơn tối thiểu lấy từ mã chung HOPQUA ở Admin › Mã giảm giá. Mỗi khách nhận mã riêng QUAxxxxxx, chỉ dùng được khi:
// đơn đã nhận mã giao xong + đúng SĐT + chưa dùng + còn hạn. Sản phẩm "không ưu đãi" (miến, chăn) không được tính (luật của gói 09).
// "Đã dùng" đọc thẳng từ bảng orders: huỷ đơn đã dùng mã thì mã tự dùng lại được.
const crypto = require('crypto');
const { db, all, get, run, settings, saveSettings } = require('./db');
const { cleanPhone, phoneOk } = require('./util');

const MA_CHUNG = 'HOPQUA', HAN_NGAY = 30;
db.exec(`CREATE TABLE IF NOT EXISTS hop_qua (order_code TEXT PRIMARY KEY, phone TEXT NOT NULL, code TEXT UNIQUE NOT NULL, hop INTEGER DEFAULT 1,
  opened_at TEXT DEFAULT (datetime('now','localtime')), expires_on TEXT NOT NULL)`);

const chuan = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const tim = code => get('SELECT * FROM hop_qua WHERE code = ?', chuan(code));
const homNay = () => get("SELECT date('now','localtime') d").d;
const ngay = d => d.split('-').reverse().join('/');

// 'dung' = dùng được · 'cho' = chờ giao xong · 'da' = đã dùng · 'het' = hết hạn · 'huy' = đơn đã huỷ / xoá
function trangThai(h) {
  if (get("SELECT 1 FROM orders WHERE coupon = ? AND status != 'cancelled'", h.code)) return 'da';
  if (h.expires_on < homNay()) return 'het';
  const o = get('SELECT status FROM orders WHERE code = ?', h.order_code);
  return !o || o.status === 'cancelled' ? 'huy' : o.status === 'done' ? 'dung' : 'cho';
}
const LOI = { da: 'Mã quà này đã được dùng rồi', het: 'Mã quà đã hết hạn', huy: 'Mã quà không còn hiệu lực vì đơn nhận quà đã huỷ', cho: 'Mã quà dùng được sau khi đơn trước của bạn giao xong' };
function kiem(h, phone) {
  const p = cleanPhone(phone), tt = trangThai(h);
  if (phoneOk(p) && p !== h.phone) return { ok: false, msg: 'Mã quà chỉ dùng cho số điện thoại đã nhận quà' };
  return tt === 'dung' ? { ok: true } : { ok: false, msg: LOI[tt] };
}

// Mã chung còn bật → { value, min }; tắt trò chơi vẫn cho khách cũ dùng mã đã nhận
async function mucQua() {
  const km = require('./khuyen-mai'); await km.ready;
  const c = (await km.service.loadPromo()).coupons.find(x => x.code === MA_CHUNG);
  return c && !c.off && c.type === 'fixed' ? { value: c.value, min: c.min } : null;
}
// Bật: chỉ đơn đặt từ lúc này mới có hộp quà
async function dat(bat) {
  const dangBat = !!settings().hop_qua_tu;
  if (bat === dangBat) return;
  if (bat) {
    const km = require('./khuyen-mai'); await km.ready;
    if (!(await km.dataStore.getItem('coupon', MA_CHUNG))) await km.service.saveItem('coupon', { code: MA_CHUNG, name: 'Quà trong trò Mở hộp quà', scope: 'private', type: 'fixed', value: 30000, min: 300000,
      description: 'Mức giảm của trò Mở hộp quà. Khách không gõ mã này mà dùng mã riêng QUA…' });
  }
  saveSettings({ hop_qua_tu: bat ? get("SELECT datetime('now','localtime') t").t : '' });
}

// Dữ liệu hiện ở trang đơn: null = không hiện gì
async function khoi(o) {
  const muc = await mucQua(); if (!muc) return null;
  const h = get('SELECT * FROM hop_qua WHERE order_code = ?', o.code);
  if (!h) { const tu = settings().hop_qua_tu; return tu && o.status !== 'cancelled' && o.created_at >= tu ? { mo: false, order: o.code, phone: o.phone } : null; }
  const { prep } = require('./shop');
  const goiY = all(`SELECT p.* FROM products p JOIN categories c ON c.id = p.category_id WHERE p.active = 1 AND p.stock > 0 AND p.khong_uu_dai = 0
    AND c.slug != 'food' ORDER BY p.sold + p.sold_ngoai DESC, p.priority DESC LIMIT 12`).map(prep)
    .filter(p => !p.variants.length || p.variants.some(v => !v.oos)).slice(0, 4);
  return { mo: true, order: o.code, hop: h.hop, code: h.code, ...muc, han: ngay(h.expires_on), tt: trangThai(h), goiY };
}
async function mo(o, hop) {
  const k = await khoi(o); if (!k || k.mo) return k;
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code; do code = 'QUA' + Array.from({ length: 6 }, () => abc[crypto.randomInt(abc.length)]).join(''); while (tim(code));
  run(`INSERT OR IGNORE INTO hop_qua (order_code, phone, code, hop, expires_on) VALUES (?, ?, ?, ?, date('now','localtime','+${HAN_NGAY} days'))`, o.code, o.phone, code, [1, 2, 3].includes(Number(hop)) ? Number(hop) : 1);
  return khoi(o);
}

module.exports = { MA_CHUNG, chuan, tim, kiem, khoi, mo, dat };
