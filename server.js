// Máy chủ web: cửa hàng + trang quản trị
try { process.loadEnvFile(); } catch {}
const path = require('path');
const express = require('express');
const compression = require('compression');
const { get, all, settings } = require('./src/db');
const { money, readSession, imgV, imgNho } = require('./src/util');
// Chỉ Quản trị viên mới vào được mục Đối tác (xem CCCD, số tài khoản, bấm "Đã trả")
// Quyền vào trang quản trị của các gói rời theo vai trò (Admin › Vai trò & phân quyền)
const { userCan, adminOf } = require('./src/bao-mat');
const by = area => ({ isAdmin: req => userCan(req, area), adminName: req => (adminOf(req) || {}).username });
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
  res.locals.site.ship_fee = ship.homeFixedFee || ship.minFee; res.locals.site.freeship_min = ship.freeshipFrom; // HN theo cân (homeFixedFee 0) → hiện mức tối thiểu
  res.locals.money = money;
  res.locals.imgV = imgV; res.locals.imgNho = imgNho;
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
  res.locals.cardTag = require('./src/card-tag'); res.locals.theMon = require('./src/mon-that').theMon;
  res.locals.su1212 = require('./src/su-kien-1212').navOn(); // tab 12.12 trên menu (tới hết 12/12/2026)
  res.locals.tetEnd = require('./src/tet-duong').dangMo(); // tab + dải đếm ngược Tết Dương lịch (tự tắt 0h 2/1/2027)
  res.locals.ctUrl = require('./src/su-kien-1212').ctUrl(); // nút "CT đang giảm giá"
  res.locals.navProds = o => shop.listProducts({ per: 8, ...o }).items; // menu xổ sản phẩm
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
  ...by('pages'),
  renderLayout: ({ req: r, status, title, headHtml, bodyHtml }) => new Promise((ok, no) => r.app.render('raw-page', { ...r.res.locals, title, extraHead: headHtml, body: bodyHtml, seoDone: true }, (e, h) => { if (e) return no(e); r.res.status(status || 200); ok(h); })),
} }))(req, res, next)).catch(next));

// Đối tác (affiliate) + Đo chỉ số cho bé – gói rời trong modules/
const aff = require('./src/aff');
app.use(aff.router({
  express, pages: false,
  hooks: {
    getCurrentUser: req => req.customer ? { id: req.customer.id, phone: req.customer.phone, name: req.customer.name, email: req.customer.email } : null,
    ...by('affiliate'),
  },
}));
const loc = require('./src/loc-ship');
app.use(loc.router({ express, hooks: by('affiliate') }));
// Gói 08: đánh giá + gọi lại – nhân viên cũng xử lý được
app.use(require('./src/cskh').router({ express, hooks: {
  getCurrentUser: req => req.customer ? { id: req.customer.id, phone: req.customer.phone, name: req.customer.name } : null,
  ...by('orders'),
} }));
const km = require('./src/khuyen-mai');
app.use(km.router({ express, hooks: {
  getCurrentUser: req => req.customer ? { id: req.customer.id, phone: req.customer.phone, name: req.customer.name } : null,
  ...by('coupons'),
  renderPage: ({ title, head, body, req }) => new Promise((ok, no) => req.app.render('raw-page', { ...req.res.locals, title, extraHead: head, body }, (e, h) => (e ? no(e) : ok(h)))),
} }));
app.use(async (req, res, next) => { res.locals.fp = req.path.startsWith('/admin') || req.path.startsWith('/api') ? {} : await km.flashMap(); next(); });
app.use('/api/crm', require('./src/crm').api); // cổng kết nối CRM (khoá API)
const chatCrm = require('./src/chat-crm'); // chat website ↔ CRM (chatApi)
app.get('/api', chatCrm.api);
app.post('/api', chatCrm.guiTep); // CRM gửi ảnh / video cho khách
app.get('/js/data.js', chatCrm.dataJs);
app.get('/product.html', chatCrm.productLink);
const reports = require('./src/bao-cao'); // gói 10: thống kê, nguồn khách, thành viên
// Robot (quảng cáo Facebook meta-externalads, Google…) chạy cả script theo dõi → không đếm là khách, không ghi file thống kê
const BOT_UA = /bot|crawl|spider|slurp|facebookexternalhit|meta-external|headless|lighthouse|preview/i;
app.post('/api/admin-bao-cao/su-kien', (req, res, next) => (BOT_UA.test(req.get('user-agent') || '') ? res.json({ ok: true, skipped: true }) : next()));
app.use(reports.router({ express, hooks: { ...by('dashboard'), clientIp: req => req.ip } }));
app.use(require('./src/hang-qua').router({ express, hooks: { // gói 16: hạng khách, chọn vị quà
  getCurrentUser: req => req.customer ? { id: req.customer.id, phone: req.customer.phone, name: req.customer.name } : null } }));
const loyal = require('./src/tich-diem'); // gói 07: điểm danh, giới thiệu bạn bè, ví điểm / voucher
for (const [p, file] of Object.entries({ '/diem-danh': 'diem-danh.html', '/vi-voucher': 'vi-voucher.html', '/vi-diem': 'vi-diem.html', '/gioi-thieu-ban-be': 'gioi-thieu-ban-be.html' }))
  app.get(p, (req, res) => { const x = loyal.pagePart(file); res.render('raw-page', { title: x.title, extraHead: x.head, body: x.body, noindex: true }); });
app.use(loyal.router({ express, hooks: { ...by('customers'),
  getCurrentUser: req => req.customer ? { id: req.customer.id, phone: req.customer.phone, name: req.customer.name, email: req.customer.email } : null } }));
const bdon = require('./src/bao-don'); // gói 15: báo đơn mới qua Telegram / Zalo
let bdRouter = null, bdInst = null;
app.use((req, res, next) => { const i = bdon.get(); if (i !== bdInst) { bdInst = i; bdRouter = i.router({ express, hooks: by('settings') }); } bdRouter(req, res, next); });
const mn = require('./src/mua-nhanh'); // gói 05: mua nhanh, VietQR, mua lại, đơn mất mạng
let mnRouter = null, mnInst = null;
app.use((req, res, next) => { const i = mn.get(); if (i !== mnInst) { mnInst = i; mnRouter = i.router({ express, hooks: {
  getCurrentUser: r => r.customer ? { id: r.customer.id, phone: r.customer.phone, name: r.customer.name, address: r.customer.address, province: r.customer.province } : null } }); } mnRouter(req, res, next); });
const mk = require('./src/mua-kem');
app.use(mk.router({ express, hooks: by('affiliate') }));
app.use('/doi-tac/assets', express.static(path.join(__dirname, 'modules/doi-tac/public'), { index: false, maxAge: '1h' }));
app.use('/do-chi-so', express.static(path.join(__dirname, 'modules/do-chi-so/public/do-chi-so'), { index: false, redirect: false, maxAge: '7d' }));

app.use(require('./src/landing').router); // landing Miến gà chạy ads: /mien-ga/
app.use(require('./src/landing-hexacare').router); // landing Hexacare 4 chai chạy ads: /hexacare/ (link cũ /hexacare-be-gai → /hexacare/#be)
app.use(require('./src/landing-mabelle').router); // landing áo lót MaBelle 5 mẫu chạy ads: /mabelle/
app.use(require('./src/landing-d3k2').router); // landing Vitamin D3 K2 chạy ads: /d3k2/
app.use(require('./src/landing-bo3').router); // landing Bộ 3 canxi + D3K2 + men Sysy: /bo-3/
app.use(require('./src/landing-tinh').router); // landing Gạc hươu Sumo /gac-huou-non/ + Váng sữa canxi /vang-sua-canxi/ + Nước ép Lotte /lotte/
app.use(require('./src/noel').router); // tab Noel: /noel (hết 25/12/2026)
app.use(require('./src/tet-duong').router); // tab Tết Dương lịch: /tet-duong-lich (hết 1/1/2027)
app.use(require('./src/su-kien-1212').router); // trang sự kiện Ngày đôi 12.12: /12-12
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
  setInterval(() => Promise.resolve(loyal.runScheduled()).catch(console.error), 30 * 60e3); // voucher hết hạn, trả điểm giữ chỗ
  bdon.start(); // gửi tin báo đơn trong hàng đợi, tổng kết cuối ngày
  setInterval(() => Promise.resolve(mn.get().runScheduled()).catch(console.error), 24 * 3600e3); // dọn bảng chống trùng cũ
}
module.exports = app;
