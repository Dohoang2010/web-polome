// Landing page áo lót MaBelle (5 mẫu trên bàn xoay 3D) để chạy quảng cáo: https://polome.vn/mabelle/
// Mã trang lấy nguyên từ repo qanh140303-design/ao-lot-mabelle, đặt ở landing/mabelle (không đưa vào git).
// Cập nhật trang: sudo -u polome sh /opt/polome/tools/landing-update.sh trên VPS. Máy chủ chỉ sửa lúc trả trang:
// gắn Meta Pixel; nút mua → tìm đúng phân loại "Màu · Size" theo tên trên web (không phụ thuộc thứ tự), bỏ vào giỏ, sang thanh toán.
const fs = require('fs'), path = require('path'), ejs = require('ejs'), express = require('express');
const { settings, get } = require('./db');

const URL = '/mabelle';
const dir = () => process.env.LANDING_MB_DIR || path.join(__dirname, '..', 'landing', 'mabelle');
const SLUGS = ['ao-lot-khong-gong-mabelle-5992', 'ao-lot-lien-mach-khong-gong-mabelle-5997', 'ao-nguc-co-gong-mabelle-5038',
  'ao-nguc-chong-han-mabelle-5790', 'ao-nguc-chong-tu-mabelle-5192'];

/** { slug: { id, gia, pl: ['Đen · 34', …] } } theo dữ liệu thật trên web. Thiếu sản phẩm → nút giữ cách mua gốc của trang. */
function sanPham() {
  const out = {};
  for (const slug of SLUGS) {
    const p = get('SELECT id, price, variants FROM products WHERE slug = ? AND active = 1', slug);
    if (!p) continue;
    let vs = []; try { vs = JSON.parse(p.variants || '[]'); } catch { /* phân loại hỏng: coi như không có */ }
    out[slug] = { id: p.id, gia: p.price, pl: vs.map(x => [String(x.label), x.price]) };
  }
  return out;
}

function page() {
  const file = path.join(dir(), 'index.html');
  if (!fs.existsSync(file)) return null;
  const sp = sanPham();
  const pixel = ejs.render(fs.readFileSync(path.join(__dirname, '..', 'views', 'partials', 'pixel.ejs'), 'utf8'),
    { site: settings(), px: [['ViewContent', { content_ids: Object.values(sp).map(x => String(x.id)), content_type: 'product', content_name: 'Áo lót MaBelle', currency: 'VND', value: 330000 }]] });
  // Bắt trước code của trang (capture). Nút [data-mua] có aria-label "Mua <tên>, màu <màu>, size <size>" và href = trang sản phẩm.
  // Phân loại: "Màu · Size" (hoặc "Size 34" khi web chưa chia màu). Không tìm được → để code của trang tự xử lý.
  const buy = `<script>(function(){var SP=${JSON.stringify(sp)};
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[data-mua]');if(!a||e.ctrlKey||e.metaKey)return;
var s=SP[(a.getAttribute('href')||'').split('?')[0].split('/').pop()],m=/màu (.+), size (\\d+)/.exec(a.getAttribute('aria-label')||'');if(!s||!m)return;
var mau=m[1].trim().toLowerCase(),sz=m[2],v=-1,g=s.gia,i,p;
for(i=0;i<s.pl.length;i++){p=s.pl[i][0].toLowerCase().split('·').map(function(x){return x.trim()});
if(p.length>1?(p[0]==mau&&p[1]==sz):(p[0]==sz||p[0]=='size '+sz)){v=i;g=s.pl[i][1]||g;break}}
if(s.pl.length&&v<0)return;if(v<0)v=0;e.preventDefault();e.stopImmediatePropagation();
var n=1;if('day' in a.dataset){var q=document.querySelector('[data-sl]');n=Math.min(20,Math.max(1,parseInt(q&&q.textContent,10)||1))}
var k=[];try{k=JSON.parse(localStorage.getItem('cart')||'[]')}catch(_){}var f=k.filter(function(x){return x.id==s.id&&(+x.v||0)==v})[0];
if(f)f.q=Math.max(+f.q||0,n);else k.push({id:s.id,v:v,q:n});localStorage.setItem('cart',JSON.stringify(k));
try{var _d={content_ids:[String(s.id)],content_type:'product',currency:'VND',value:g*n,num_items:n};window.fbq&&fbq('track','AddToCart',_d);window.adsKhac&&adsKhac('AddToCart',_d)}catch(_){}location.href='/thanh-toan';},true)})();</script>`;
  return fs.readFileSync(file, 'utf8').replace('</head>', pixel + '</head>').replace('</body>', buy + '</body>');
}

const q = req => { const i = req.originalUrl.indexOf('?'); return i < 0 ? '' : req.originalUrl.slice(i); }; // giữ ?utm_…, fbclid
const router = express.Router({ strict: true });
router.get(URL, (req, res) => res.redirect(301, URL + '/' + q(req)));
router.get(URL + '/', (req, res, next) => { const h = page(); if (!h) return next(); res.set('Cache-Control', 'no-cache').type('html').send(h); });
router.use(URL, (req, res, next) => express.static(dir(), { index: false, maxAge: '30d', dotfiles: 'deny' })(req, res, next));

module.exports = { router, page, sanPham };
