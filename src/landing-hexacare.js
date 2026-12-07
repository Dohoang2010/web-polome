// Landing page Hexacare bé gái để chạy quảng cáo: https://polome.vn/hexacare-be-gai/
// Mã trang lấy nguyên từ repo qanh140303-design/hexacare-landing, đặt ở landing/hexacare-be-gai (không đưa vào git).
// Cập nhật trang: sudo -u polome sh /opt/polome/tools/landing-update.sh trên VPS. Máy chủ chỉ sửa lúc trả trang:
// gắn Meta Pixel, nút "Mua tại Polome" → bỏ đúng số chai vào giỏ và sang trang thanh toán của web.
const fs = require('fs'), path = require('path'), ejs = require('ejs'), express = require('express');
const { settings, get } = require('./db');

const SLUG = 'dung-dich-ve-sinh-hexacare-be-gai-200ml';
const URL = '/hexacare-be-gai';
const dir = () => process.env.LANDING_HX_DIR || path.join(__dirname, '..', 'landing', 'hexacare-be-gai');

function page() {
  const file = path.join(dir(), 'index.html');
  if (!fs.existsSync(file)) return null;
  const p = get('SELECT id, price FROM products WHERE slug = ? AND active = 1', SLUG);
  const id = p ? p.id : 0, gia = p ? p.price : 195000;
  const pixel = ejs.render(fs.readFileSync(path.join(__dirname, '..', 'views', 'partials', 'pixel.ejs'), 'utf8'),
    { site: settings(), px: [['ViewContent', { content_ids: [String(id)], content_type: 'product', content_name: 'Hexacare bé gái 200ml', currency: 'VND', value: gia }]] });
  // Bắt trước code của trang (capture): chưa có sản phẩm trên web thì để link gốc của trang chạy như cũ.
  const buy = `<script>document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('#di-mua');if(!b)return;var id=${id};if(!id)return;e.preventDefault();
var c=document.querySelector('.chon button[aria-pressed="true"]'),n=Math.max(1,+(c&&c.dataset.n)||1),k=[];try{k=JSON.parse(localStorage.getItem('cart')||'[]')}catch(_){}
var f=k.filter(function(x){return x.id==id&&(+x.v||0)==0})[0];if(f)f.q=Math.max(+f.q||0,n);else k.push({id:id,v:0,q:n});localStorage.setItem('cart',JSON.stringify(k));
try{window.fbq&&fbq('track','AddToCart',{content_ids:[String(id)],content_type:'product',currency:'VND',value:${gia}*n,num_items:n})}catch(_){}location.href='/thanh-toan';},true);</script>`;
  return fs.readFileSync(file, 'utf8').replace('</head>', pixel + '</head>').replace('</body>', buy + '</body>');
}

const router = express.Router({ strict: true });
router.get(URL, (req, res) => res.redirect(301, req.originalUrl.replace(URL, URL + '/'))); // giữ ?utm_…, fbclid
router.get(URL + '/', (req, res, next) => { const h = page(); if (!h) return next(); res.set('Cache-Control', 'no-cache').type('html').send(h); });
router.use(URL, (req, res, next) => express.static(dir(), { index: false, maxAge: '30d', dotfiles: 'deny' })(req, res, next));

module.exports = { router, page, SLUG };
