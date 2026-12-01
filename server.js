// Máy chủ web: cửa hàng + trang quản trị
try { process.loadEnvFile(); } catch {}
const path = require('path');
const express = require('express');
const compression = require('compression');
const { get, all, settings } = require('./src/db');
const { money, readSession, imgV } = require('./src/util');
// Chỉ Quản trị viên mới vào được mục Đối tác (xem CCCD, số tài khoản, bấm "Đã trả")
const adminUser = req => { const id = readSession(req, 'adm'); return id ? get("SELECT username FROM users WHERE id = ? AND active = 1 AND role = 'admin'", id) : null; };
const staffUser = req => { const id = readSession(req, 'adm'); return id ? get('SELECT username FROM users WHERE id = ? AND active = 1', id) : null; };
const shop = require('./src/shop');
require('./src/seed')();

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(compression());
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '7d' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));
app.use(express.json({ limit: '1mb' }));

// Chặn gửi form từ trang web khác (chống CSRF)
app.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const o = req.headers.origin;
  if (o && new URL(o).host !== req.headers.host) return res.status(403).send('Yêu cầu không hợp lệ');
  next();
});

// Biến dùng chung cho mọi trang
app.use(async (req, res, next) => {
  res.locals.site = settings();
  const ship = await require('./src/loc-ship').config(); // phí ship & freeship do gói 04 quản lý
  res.locals.site.ship_fee = ship.homeFixedFee; res.locals.site.freeship_min = ship.freeshipFrom;
  res.locals.money = money;
  res.locals.imgV = imgV;
  res.locals.path = req.path;
  res.locals.query = req.query;
  res.locals.STATUS = shop.STATUS;
  res.locals.baseUrl = process.env.SITE_URL || `${req.protocol}://${req.get('host')}`;
  const cid = readSession(req, 'cus');
  res.locals.customer = req.customer = cid ? get('SELECT id, name, phone, email, address, province FROM customers WHERE id = ?', cid) : null;
  next();
});

app.use('/admin', require('./src/routes-admin'));

// Trang khách: danh mục, trang chân trang, menu & SEO do quản trị sửa (gói 12)
const ndReady = require('./src/noi-dung');
app.use(async (req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/admin')) return next();
  res.locals.cats = shop.categories();
  res.locals.footerPages = all('SELECT slug, title FROM pages WHERE in_footer = 1 ORDER BY sort, id');
  try { const nd = await ndReady; res.locals.ndMenu = await nd.publicMenu(req.path); res.locals.seo = await nd.seoFor(req.path); } catch (e) { console.error('[noi-dung]', e.message); }
  next();
});
const gd = require('./src/giao-dien'); // gói 13: giao diện, ngày lễ, phiên bản
app.use(gd.router({ express }));
app.use(async (req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/admin')) return next();
  try {
    res.set(await gd.pageHeaders(req));
    res.locals.gdHead = await gd.polomeHead(req); res.locals.gdClass = await gd.htmlClass(req); res.locals.gdTop = await gd.bodyTop(req);
    res.locals.gdBlocks = await gd.homeBlocks(req);
  } catch (e) { console.error('[giao-dien]', e.message); }
  next();
});
let ndRouter; // router gói 12: /cam-nang, /admin/noi-dung, API
app.use((req, res, next) => ndReady.then(nd => (ndRouter ||= nd.router({ express, hooks: {
  isAdmin: r => !!staffUser(r), adminName: r => (staffUser(r) || {}).username,
  renderLayout: ({ req: r, status, title, headHtml, bodyHtml }) => new Promise((ok, no) => r.app.render('raw-page', { ...r.res.locals, title, extraHead: headHtml, body: bodyHtml, seoDone: true }, (e, h) => { if (e) return no(e); r.res.status(status || 200); ok(h); })),
} }))(req, res, next)).catch(next));

// Đối tác (affiliate) + Đo chỉ số cho bé – gói rời trong modules/
const aff = require('./src/aff');
app.use(aff.router({
  express, pages: false,
  hooks: {
    getCurrentUser: req => req.customer ? { id: req.customer.id, phone: req.customer.phone, name: req.customer.name, email: req.customer.email } : null,
    isAdmin: req => !!adminUser(req),
    adminName: req => (adminUser(req) || {}).username,
  },
}));
const loc = require('./src/loc-ship');
app.use(loc.router({ express, hooks: { isAdmin: req => !!adminUser(req), adminName: req => (adminUser(req) || {}).username } }));
// Gói 08: đánh giá + gọi lại – nhân viên cũng xử lý được
app.use(require('./src/cskh').router({ express, hooks: {
  getCurrentUser: req => req.customer ? { id: req.customer.id, phone: req.customer.phone, name: req.customer.name } : null,
  isAdmin: req => !!staffUser(req), adminName: req => (staffUser(req) || {}).username,
} }));
const km = require('./src/khuyen-mai');
app.use(km.router({ express, hooks: {
  getCurrentUser: req => req.customer ? { id: req.customer.id, phone: req.customer.phone, name: req.customer.name } : null,
  isAdmin: req => !!staffUser(req), adminName: req => (staffUser(req) || {}).username,
  renderPage: ({ title, head, body, req }) => new Promise((ok, no) => req.app.render('raw-page', { ...req.res.locals, title, extraHead: head, body }, (e, h) => (e ? no(e) : ok(h)))),
} }));
app.use(async (req, res, next) => { res.locals.fp = req.path.startsWith('/admin') || req.path.startsWith('/api') ? {} : await km.flashMap(); next(); });
app.use('/api/crm', require('./src/crm').api); // cổng kết nối CRM (khoá API)
const reports = require('./src/bao-cao'); // gói 10: thống kê, nguồn khách, thành viên
app.use(reports.router({ express, hooks: { isAdmin: req => !!staffUser(req), adminName: req => (staffUser(req) || {}).username, clientIp: req => req.ip } }));
const mk = require('./src/mua-kem');
app.use(mk.router({ express, hooks: { isAdmin: req => !!adminUser(req), adminName: req => (adminUser(req) || {}).username } }));
app.use('/doi-tac/assets', express.static(path.join(__dirname, 'modules/doi-tac/public'), { index: false, maxAge: '1h' }));
app.use('/do-chi-so', express.static(path.join(__dirname, 'modules/do-chi-so/public/do-chi-so'), { index: false, redirect: false, maxAge: '7d' }));

app.use('/', require('./src/routes-shop'));

app.use((req, res) => res.status(404).render('page', { title: 'Không tìm thấy trang', page: { title: 'Không tìm thấy trang', content: '<p>Trang bạn tìm không tồn tại. <a href="/">Về trang chủ</a></p>' }, noindex: true }));
app.use((err, req, res, next) => {
  console.error(err);
  if (req.path.startsWith('/api/')) return res.status(400).json({ error: err.message });
  res.status(500).send('Có lỗi xảy ra, vui lòng thử lại.');
});

const PORT = process.env.PORT || 3000;
if (require.main === module) {
  app.listen(PORT, () => console.log('Web chạy tại http://localhost:' + PORT));
  setInterval(() => aff.runScheduled().catch(console.error), 30 * 60 * 1000); // tự chốt kỳ hoa hồng ngày 10
  setInterval(() => Promise.resolve(reports.runScheduled()).catch(console.error), 24 * 3600e3); // dọn số liệu truy cập cũ
  setInterval(() => Promise.resolve(gd.runScheduled()).catch(console.error), 24 * 3600e3); // dọn link xem thử hết hạn
}
module.exports = app;
