// Tiện ích chung: bỏ dấu, slug, tiền, mật khẩu, cookie đăng nhập
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const unaccent = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const slugify = s => unaccent(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'muc';
const searchText = (...a) => unaccent(a.join(' ')).toLowerCase();
// Gắn số phiên bản vào link ảnh: thay ảnh cùng tên thì tăng IMG_V để trình duyệt tải ảnh mới
const IMG_V = 3;
const imgV = u => (u && /^\/(img|uploads)\//.test(u) && !u.includes('?') ? u + '?v=' + IMG_V : u);
// Ảnh nhẹ cho thẻ sản phẩm: /uploads/a.jpg → /uploads/nho/uploads-a.jpg.webp (rộng 600, tạo bằng tools/anh-nho.cjs). Chưa có, hoặc ảnh gốc mới hơn → dùng ảnh gốc.
const PUB = path.join(__dirname, '..', 'public'), nhoNho = new Map();
const imgNho = u => {
  const m = /^\/((?:img|uploads)\/[\w./-]+\.(?:jpe?g|png|webp))(?:\?v=\d+)?$/i.exec(u || ''); if (!m || m[1].includes('..')) return u;
  const c = nhoNho.get(m[1]); if (c && c.t > Date.now()) return c.co ? c.link : u;
  const ten = m[1].replace(/\//g, '-') + '.webp', mt = f => { try { return fs.statSync(f).mtimeMs; } catch { return 0; } };
  const nho = mt(path.join(PUB, 'uploads', 'nho', ten)), co = nho > 0 && nho >= mt(path.join(PUB, m[1])), link = `/uploads/nho/${ten}?v=${Math.round(nho / 1000)}`;
  if (nhoNho.size > 5000) nhoNho.clear(); nhoNho.set(m[1], { co, link, t: Date.now() + 60e3 });
  return co ? link : u;
};
// File dữ liệu JSON của các gói rời (cạnh shop.db; khi kiểm thử thì cạnh DB tạm)
const dataFile = name => process.env.DB_FILE ? process.env.DB_FILE.replace(/\.db$/, '') + '-' + name + '.json' : path.join(__dirname, '..', 'data', name + '.json');
const money = n => (Number(n) || 0).toLocaleString('vi-VN') + '₫';
const int = (v, d = 0) => { const n = parseInt(String(v ?? '').replace(/[^\d-]/g, ''), 10); return Number.isFinite(n) ? n : d; };
const phoneOk = p => /^0\d{9}$/.test(String(p || '').replace(/\s/g, ''));
const cleanPhone = p => String(p || '').replace(/\D/g, '');

// Mật khẩu: scrypt có sẵn trong Node
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(String(pw), salt, 64).toString('hex');
}
function checkPassword(pw, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const a = Buffer.from(hash, 'hex'), b = crypto.scryptSync(String(pw), salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Khoá bí mật ký cookie: lấy từ .env hoặc tự sinh một lần
function secret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const f = path.join(__dirname, '..', 'data', 'secret.txt');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'));
  return fs.readFileSync(f, 'utf8').trim();
}
const SECRET = secret();
const sign = v => v + '.' + crypto.createHmac('sha256', SECRET).update(v).digest('base64url');
function unsign(s) {
  if (!s) return null;
  const i = s.lastIndexOf('.'); if (i < 0) return null;
  const v = s.slice(0, i);
  const a = Buffer.from(sign(v)), b = Buffer.from(s);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? v : null;
}
function parseCookies(req) {
  const out = {};
  for (const p of (req.headers.cookie || '').split(';')) {
    const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  }
  return out;
}
// Phiên: "loại:id:hết hạn" có chữ ký
function setSession(res, name, id, days = 30) {
  const exp = Date.now() + days * 864e5;
  res.cookie(name, sign(`${id}:${exp}`), { httpOnly: true, sameSite: 'lax', maxAge: days * 864e5, secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== '0' });
}
function readSession(req, name) {
  const v = unsign(parseCookies(req)[name]); if (!v) return null;
  const [id, exp] = v.split(':');
  return Number(exp) > Date.now() ? Number(id) : null;
}

// Chống dò mật khẩu: tối đa 8 lần sai / 15 phút cho mỗi IP
const fails = new Map();
const tooMany = ip => { const f = fails.get(ip); return f && f.n >= 8 && Date.now() - f.t < 15 * 60e3; };
const addFail = ip => { const f = fails.get(ip) || { n: 0, t: Date.now() }; if (Date.now() - f.t > 15 * 60e3) { f.n = 0; f.t = Date.now(); } f.n++; fails.set(ip, f); };
const clearFail = ip => fails.delete(ip);

module.exports = { parseCookies, secret, dataFile, imgV, imgNho, unaccent, slugify, searchText, money, int, phoneOk, cleanPhone, hashPassword, checkPassword, setSession, readSession, tooMany, addFail, clearFail };
