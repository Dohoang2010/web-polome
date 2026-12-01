// Máy chủ web: cửa hàng + trang quản trị
try { process.loadEnvFile(); } catch {}
const path = require('path');
const express = require('express');
const compression = require('compression');
const { get, settings } = require('./src/db');
const { money, readSession } = require('./src/util');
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
app.use((req, res, next) => {
  res.locals.site = settings();
  res.locals.money = money;
  res.locals.path = req.path;
  res.locals.query = req.query;
  res.locals.STATUS = shop.STATUS;
  res.locals.baseUrl = process.env.SITE_URL || `${req.protocol}://${req.get('host')}`;
  const cid = readSession(req, 'cus');
  res.locals.customer = req.customer = cid ? get('SELECT id, name, phone, email, address, province FROM customers WHERE id = ?', cid) : null;
  next();
});

app.use('/admin', require('./src/routes-admin'));
app.use('/', require('./src/routes-shop'));

app.use((req, res) => res.status(404).render('page', { title: 'Không tìm thấy trang', page: { title: 'Không tìm thấy trang', content: '<p>Trang bạn tìm không tồn tại. <a href="/">Về trang chủ</a></p>' }, noindex: true }));
app.use((err, req, res, next) => {
  console.error(err);
  if (req.path.startsWith('/api/')) return res.status(400).json({ error: err.message });
  res.status(500).send('Có lỗi xảy ra, vui lòng thử lại.');
});

const PORT = process.env.PORT || 3000;
if (require.main === module) app.listen(PORT, () => console.log('Web chạy tại http://localhost:' + PORT));
module.exports = app;
