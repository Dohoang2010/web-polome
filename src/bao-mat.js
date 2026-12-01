// Gói 11 (làm gọn theo admin Polome): vai trò & phân quyền, nhật ký hoạt động chống sửa lén, đăng nhập 2 lớp bằng ứng dụng xác thực.
const crypto = require('crypto');
const { db, all, get, run } = require('./db');
const { readSession } = require('./util');

// ----- Vai trò: mỗi vai trò được vào những "khu vực" nào của trang quản trị -----
const AREAS = {
  dashboard: 'Tổng quan, thống kê', orders: 'Đơn hàng, đánh giá, gọi lại', customers: 'Khách hàng, thành viên', contacts: 'Tin nhắn liên hệ',
  products: 'Sản phẩm, ảnh bìa', categories: 'Danh mục', coupons: 'Flash sale, combo, quà tặng, mã giảm giá, sự kiện', media: 'Thư viện ảnh',
  banners: 'Banner', pages: 'Trang nội dung, Cẩm nang, Menu, SEO', affiliate: 'Đối tác, mua kèm, phí ship',
  settings: 'Cài đặt, giao diện, Meta Pixel, CRM', users: 'Tài khoản, phân quyền, bảo mật, nhật ký', profile: 'Đổi mật khẩu của mình',
};
const ROLES = {
  admin: { name: 'Quản trị cao nhất', desc: 'Làm được mọi thứ, kể cả tạo tài khoản', areas: Object.keys(AREAS) },
  manager: { name: 'Quản lý', desc: 'Mọi nghiệp vụ bán hàng và website, không quản lý tài khoản', areas: Object.keys(AREAS).filter(a => a !== 'users') },
  order_staff: { name: 'Nhân viên đơn hàng', desc: 'Xem và đổi trạng thái đơn, xem khách hàng', areas: ['dashboard', 'orders', 'customers', 'contacts', 'profile'] },
  product_staff: { name: 'Nhân viên sản phẩm', desc: 'Sản phẩm, danh mục, flash sale, combo, mã giảm giá', areas: ['dashboard', 'products', 'categories', 'coupons', 'media', 'profile'] },
  content_staff: { name: 'Nhân viên nội dung', desc: 'Bài viết, banner, SEO, thư viện ảnh', areas: ['dashboard', 'pages', 'banners', 'media', 'profile'] },
  staff: { name: 'Nhân viên (cũ)', desc: 'Đơn hàng, khách, sản phẩm, danh mục, mã giảm giá, ảnh', areas: ['dashboard', 'orders', 'products', 'categories', 'customers', 'media', 'contacts', 'coupons', 'profile'] },
};
const canRole = (role, area) => !!(ROLES[role] && ROLES[role].areas.includes(area));
/** Người đang đăng nhập quản trị (hoặc null) */
const adminOf = req => { const id = readSession(req, 'adm'); return id ? get('SELECT id, username, name, role FROM users WHERE id = ? AND active = 1', id) : null; };
/** Dùng cho các gói rời: có quyền vào khu vực này không */
const userCan = (req, area) => { const u = adminOf(req); return !!(u && canRole(u.role, area)); };

// ----- Nhật ký: chỉ thêm; mỗi dòng có mã băm nối với dòng trước → sửa / xoá lén là phát hiện được -----
db.exec(`CREATE TABLE IF NOT EXISTS admin_log (id INTEGER PRIMARY KEY, at TEXT DEFAULT (datetime('now','localtime')), username TEXT DEFAULT '',
  area TEXT DEFAULT '', action TEXT DEFAULT '', detail TEXT DEFAULT '', ip TEXT DEFAULT '', hash TEXT DEFAULT '')`);
db.exec(`CREATE TRIGGER IF NOT EXISTS admin_log_no_update BEFORE UPDATE ON admin_log BEGIN SELECT RAISE(ABORT, 'Nhật ký chỉ được thêm'); END;
  CREATE TRIGGER IF NOT EXISTS admin_log_no_delete BEFORE DELETE ON admin_log BEGIN SELECT RAISE(ABORT, 'Nhật ký chỉ được thêm'); END;`);
const rowHash = (prev, r) => crypto.createHash('sha256').update([prev, r.at, r.username, r.area, r.action, r.detail, r.ip].join('|')).digest('hex');
function log(req, area, action, detail = '', username) {
  try {
    const u = username ?? (req && (req.user || adminOf(req)) || {}).username ?? '';
    const r = { at: new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }), username: String(u || ''), area, action, detail: String(detail).slice(0, 500), ip: req ? String(req.ip || '') : '' };
    const prev = (get('SELECT hash FROM admin_log ORDER BY id DESC LIMIT 1') || {}).hash || '';
    run('INSERT INTO admin_log (at, username, area, action, detail, ip, hash) VALUES (?, ?, ?, ?, ?, ?, ?)', r.at, r.username, area, action, r.detail, r.ip, rowHash(prev, r));
  } catch (e) { console.error('[nhat-ky]', e.message); }
}
/** Kiểm toàn vẹn: trả { ok, rows, bad: id dòng đầu tiên sai } */
function verifyLog() {
  let prev = '', n = 0;
  for (const r of all('SELECT * FROM admin_log ORDER BY id')) { if (rowHash(prev, r) !== r.hash) return { ok: false, rows: n, bad: r.id }; prev = r.hash; n++; }
  return { ok: true, rows: n };
}

// ----- Đăng nhập 2 lớp: mã 6 số từ ứng dụng Google Authenticator / Microsoft Authenticator (TOTP, RFC 6238) -----
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const newSecret = () => [...crypto.randomBytes(32)].map(b => B32[b & 31]).join('');
const b32decode = s => { let bits = ''; for (const c of s.replace(/=+$/, '')) bits += B32.indexOf(c).toString(2).padStart(5, '0'); return Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2))); };
function totp(secret, step) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', b32decode(secret)).update(msg).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}
/** Đúng mã (cho lệch ±30 giây) */
const checkTotp = (secret, code) => { const t = Math.floor(Date.now() / 30000); return [-1, 0, 1].some(d => totp(secret, t + d) === String(code || '').replace(/\D/g, '')); };
db.exec("CREATE TABLE IF NOT EXISTS admin_2fa (user_id INTEGER PRIMARY KEY, secret TEXT NOT NULL, on_at TEXT DEFAULT (datetime('now','localtime')))");

module.exports = { AREAS, ROLES, canRole, adminOf, userCan, log, verifyLog, newSecret, totp, checkTotp };
