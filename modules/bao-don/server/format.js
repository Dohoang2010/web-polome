// SOẠN NỘI DUNG TIN BÁO – thuần logic, không I/O. Bố cục theo doPost() của HCK (tools/apps-script.gs):
//   "<Loại> <mã>" → Khách: tên – SĐT → Địa chỉ → từng món → 🎁 Quà tặng → Tổng (thanh toán) → Ghi chú
// Thêm (mới): giá từng món, tạm tính / giảm / ship, cách giao, nguồn / đối tác, link quản trị.
import { ORDER_TYPE_LABEL, STATUS_LABEL, normStatus } from './config.js';

export const VN_OFFSET_MS = 7 * 3600 * 1000;   // Việt Nam UTC+7, không đổi giờ mùa hè
const DAY = 86400000;

/** HCK tien(): 120000 → "120.000đ". */
export function money(n) {
  const v = Math.round(Number(n) || 0); const s = Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (v < 0 ? '-' : '') + s + 'đ';
}

/** HCK chuanSdt(): bỏ ký tự lạ, +84/84 → 0. */
export function normPhone(p) {
  let s = String(p ?? '').replace(/[^\d+]/g, '');
  if (s.startsWith('+84')) s = '0' + s.slice(3); else if (s.startsWith('84') && s.length >= 11) s = '0' + s.slice(2);
  return s.replace(/\D/g, '').slice(0, 15);
}
/** HCK anSdt(): 2 số đầu + **** + 2 số cuối. */
export function maskPhone(p) { const s = normPhone(p); return s.length >= 9 ? s.slice(0, 2) + '****' + s.slice(-2) : s; }

/** Ngày/giờ theo giờ Việt Nam. */
export function vnParts(ts) {
  const d = new Date(Number(ts) + VN_OFFSET_MS);
  const p2 = (n) => String(n).padStart(2, '0');
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(),
    date: `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`,
    text: `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())} ${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}` };
}
/** Mốc 00:00 giờ Việt Nam của ngày chứa ts (tính bằng ms UTC). */
export const vnDayStart = (ts) => Math.floor((Number(ts) + VN_OFFSET_MS) / DAY) * DAY - VN_OFFSET_MS;

const clean = (s, max = 500) => String(s ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/[ \t]+/g, ' ').trim().slice(0, max);
const oneLine = (s, max) => clean(s, max).replace(/\s*\n\s*/g, ' ');

/** Loại yêu cầu: 'order' | 'quick' | 'callback' (HCK: callback, quick, còn lại là đặt hàng). */
export const orderType = (o) => (o && (o.type === 'callback' || o.type === 'quick') ? o.type : 'order');

/** HCK: payment 'bank' → Chuyển khoản, có giá trị khác → COD. Polome hiện chỉ có COD. */
export function paymentLabel(p) {
  const s = String(p ?? '').toLowerCase();
  if (!s) return '';
  if (s === 'bank' || s === 'transfer' || s === 'chuyen-khoan') return 'Chuyển khoản';
  if (s === 'cod') return 'COD';
  return oneLine(p, 40);
}

/** Đối tác / nguồn: chấp nhận chuỗi hoặc { code, name }. */
const partnerText = (a) => (a && typeof a === 'object' ? [oneLine(a.code, 30), oneLine(a.name, 60)].filter(Boolean).join(' – ') : oneLine(a, 60));

/** Quà tặng: mảng [{name, qty}] hoặc kiểu HCK order.qua = { soQua, ten, moTa }. */
function giftsText(o) {
  if (Array.isArray(o.gifts) && o.gifts.length) return o.gifts.slice(0, 20).map((g) => (typeof g === 'string' ? oneLine(g, 120) : `${oneLine(g.name, 120)}${g.qty > 1 ? ' × ' + Number(g.qty) : ''}`)).filter(Boolean).join(', ');
  if (o.qua && o.qua.soQua) return oneLine(o.qua.moTa || `${o.qua.soQua} ${o.qua.ten || ''}`, 200);
  return '';
}

/** Link trang đơn trong quản trị Polome. */
export function adminLink(o, cfg) {
  if (o.adminUrl && /^https?:\/\//.test(o.adminUrl)) return String(o.adminUrl).slice(0, 300);
  if (!cfg.siteUrl || !o.code) return '';
  return cfg.siteUrl.replace(/\/+$/, '') + String(cfg.adminOrderPath || '/admin').replace('{code}', encodeURIComponent(o.code));
}

/**
 * Tin báo đơn mới / mua nhanh / yêu cầu gọi lại.
 * @param {object} o đơn (xem README "Dạng dữ liệu đơn")
 * @param {object} cfg cấu hình đã chuẩn hoá
 * @param {{phone?: 'full'|'masked'}} [opt]
 * @returns {{title:string, text:string, subject:string}}
 */
export function formatOrderMessage(o, cfg, opt = {}) {
  const t = orderType(o); const c = o.customer || {};
  const phone = opt.phone === 'masked' ? maskPhone(c.phone) : normPhone(c.phone);
  const L = [];
  const icon = t === 'callback' ? '📞' : t === 'quick' ? '⚡' : '🛒';
  const title = `${icon} ${ORDER_TYPE_LABEL[t]} ${oneLine(o.code, 40)}`.trim();
  L.push(title);
  if (o.createdAt) L.push(`Lúc: ${vnParts(new Date(o.createdAt).getTime() || Date.now()).text}`);
  L.push(`Khách: ${oneLine(c.name, 80) || '(chưa có tên)'}${phone ? ' – ' + phone : ''}`);
  if (c.address) L.push(`Địa chỉ: ${oneLine(c.address, 300)}`);
  const items = Array.isArray(o.items) ? o.items : [];
  for (const it of items.slice(0, 40)) {
    const qty = Math.max(1, Number(it.qty) || 1);
    const name = oneLine(it.short || it.name, 120) + (it.variant ? ' – ' + oneLine(it.variant, 60) : '');
    const price = Number(it.price);
    L.push(`• ${name} × ${qty}${Number.isFinite(price) && price > 0 ? ' = ' + money(price * qty) : ''}`);
  }
  if (items.length > 40) L.push(`… và ${items.length - 40} món khác`);
  const gifts = giftsText(o); if (gifts) L.push(`🎁 Quà tặng: ${gifts}`);
  if (o.hangLabel) L.push(`Hạng ${oneLine(o.hangLabel, 40)} – đã giảm ${money(o.giamHang)}`);   // HCK: giảm theo hạng thành viên
  const ship = o.shipping && typeof o.shipping === 'object' ? o.shipping : {};
  const shipFee = o.ship ?? ship.fee;
  if (t !== 'callback' && items.length) {
    if (o.subtotal != null) L.push(`Tạm tính: ${money(o.subtotal)}`);
    if (Number(o.discount)) L.push(`Giảm giá${o.coupon ? ' (mã ' + oneLine(o.coupon, 30) + ')' : ''}: -${money(Math.abs(o.discount))}`);
    if (shipFee != null) L.push(`Phí ship: ${Number(shipFee) ? money(shipFee) : 'Miễn phí'}`);
  }
  const pay = paymentLabel(o.payment);
  if (o.total != null && t !== 'callback') L.push(`Tổng: ${money(o.total)}${pay ? ' (' + pay + ')' : ''}`);
  const shipText = [ship.method, ship.carrier, ship.eta].map((x) => oneLine(x, 60)).filter(Boolean).join(' · ');
  if (shipText) L.push(`Giao hàng: ${shipText}`);
  if (o.note) L.push(`Ghi chú: ${clean(o.note, 500)}`);
  const src = [o.source ? 'Nguồn: ' + oneLine(o.source, 60) : '', o.affiliate ? 'Đối tác: ' + partnerText(o.affiliate) : ''].filter(Boolean).join(' · ');
  if (src) L.push(src);
  const link = adminLink(o, cfg); if (link) L.push(`Xem đơn: ${link}`);
  // HCK subject: '🛒 ' + loai + ' ' + code + ' – ' + tien(total)
  const subject = `${title}${o.total != null && t !== 'callback' ? ' – ' + money(o.total) : ''}`;
  return { title, text: L.join('\n'), subject };
}

/** HCK apiDoiTrangThai: '🔄 Đơn ' + ma + ': ' + cu + ' → ' + moi. Thêm lý do, người đổi, link (mới). */
export function formatStatusMessage(ev, cfg) {
  const lab = (s) => (cfg.statusLabels && cfg.statusLabels[normStatus(s)]) || STATUS_LABEL[normStatus(s)] || oneLine(s, 40);
  const title = `🔄 Đơn ${oneLine(ev.code, 40)}: ${ev.from ? lab(ev.from) + ' → ' : ''}${lab(ev.to)}`;
  const L = [title];
  if (ev.reason) L.push(`Lý do: ${oneLine(ev.reason, 300)}`);
  if (ev.by) L.push(`Người đổi: ${oneLine(ev.by, 60)}`);
  if (ev.total != null) L.push(`Giá trị đơn: ${money(ev.total)}`);
  const link = adminLink(ev, cfg); if (link) L.push(`Xem đơn: ${link}`);
  return { title, text: L.join('\n'), subject: title };
}

/**
 * Tổng kết ngày (mới). rows: [{code, type, total, status, createdAt, items:[{name, qty}]}] trong ngày.
 * Đơn huỷ không tính vào doanh thu.
 */
export function summarizeDay(rows, cancelled = ['cancelled', 'returned']) {
  const s = { order: 0, quick: 0, callback: 0, revenue: 0, cancelled: 0, top: [] };
  const byItem = new Map();
  for (const r of rows || []) {
    const t = orderType(r); s[t] += 1;
    if (cancelled.includes(normStatus(r.status))) { s.cancelled += 1; continue; }
    if (t !== 'callback') s.revenue += Number(r.total) || 0;
    for (const it of r.items || []) { const k = oneLine(it.name, 80); if (k) byItem.set(k, (byItem.get(k) || 0) + (Number(it.qty) || 1)); }
  }
  s.top = [...byItem.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5);
  return s;
}

export function formatDailyMessage(dateText, s, cfg) {
  const title = `📊 Tổng kết ngày ${dateText.split('-').reverse().join('/')} – ${cfg.shopName}`;
  const L = [title,
    `Đơn đặt hàng: ${s.order} · Mua nhanh: ${s.quick} · Yêu cầu gọi lại: ${s.callback}`,
    `Doanh thu tạm tính (không tính đơn huỷ): ${money(s.revenue)}`];
  if (s.cancelled) L.push(`Đơn huỷ / hoàn: ${s.cancelled}`);
  if (s.top.length) { L.push('Bán chạy:'); for (const [n, q] of s.top) L.push(`• ${n} × ${q}`); }
  if (!s.order && !s.quick && !s.callback) L.push('Hôm nay chưa có đơn nào.');
  if (cfg.siteUrl) L.push(`Quản trị: ${cfg.siteUrl.replace(/\/+$/, '')}/admin`);
  return { title, text: L.join('\n'), subject: title };
}

/** Cắt tin quá dài cho từng kênh (Telegram tối đa 4096 ký tự). */
export function fitText(text, max) {
  const s = String(text || '');
  if (s.length <= max) return s;
  const tail = '\n… (tin dài, xem đủ trong trang quản trị)';
  return s.slice(0, Math.max(0, max - tail.length)) + tail;
}

/** Tóm tắt đơn để giữ cho tổng kết ngày: KHÔNG có SĐT, tên, địa chỉ. */
export function orderDigest(o, now) {
  return {
    code: oneLine(o.code, 40), type: orderType(o), total: Number(o.total) || 0, status: normStatus(o.status || 'pending'),
    createdAt: new Date(o.createdAt || now).getTime() || now,
    items: (Array.isArray(o.items) ? o.items : []).slice(0, 40).map((it) => ({ name: oneLine(it.short || it.name, 80), qty: Math.max(1, Number(it.qty) || 1) })),
  };
}
