// Landing page Vitamin D3 K2 Pure Vitality (lọ 3D xoay) để chạy quảng cáo: https://polome.vn/d3k2/
// Mã trang lấy nguyên từ repo qanh140303-design/d3k2-landing, đặt ở landing/d3k2 (không đưa vào git).
// Cập nhật trang: sudo -u polome sh /opt/polome/tools/landing-update.sh trên VPS. Máy chủ chỉ sửa lúc trả trang:
// gắn Meta Pixel; nút mua → tìm đúng phân loại theo TÊN trên web (không phụ thuộc thứ tự), bỏ vào giỏ, sang thanh toán.
const fs = require('fs'), path = require('path'), ejs = require('ejs'), express = require('express');
const { settings, get } = require('./db');
const { BAT } = require('./free-ship');

const URL = '/d3k2';
const SLUG = 'vitamin-d3k2-pure-vitality-30ml';
const dir = () => process.env.LANDING_D3_DIR || path.join(__dirname, '..', 'landing', 'd3k2');
// Gói trong trang (data-g / data-mua = 0, 1, 2) → chữ nhận ra phân loại trên web
const GOI = [/^\s*1 lọ\s*$/i, /^\s*2 lọ\s*$/i, /váng sữa/i];

// Ghi freeship canxi (src/free-ship.js): chỉ combo có hộp váng sữa mới được, 1–2 lọ D3K2 vẫn tính ship
const SUA = [['<span>chưa gồm phí giao</span>', '<span>chưa gồm phí giao, riêng combo freeship</span>'], ['1 lọ D3K2 và 1 hộp váng sữa</span></p>', '1 lọ D3K2 và 1 hộp váng sữa, freeship</span></p>'],
  ['<span>Váng sữa canxi Calciumore, 90 gói</span>', '<span>Váng sữa canxi Calciumore, 90 gói. Freeship</span>']];

/** { id, goi: [{ v, gia } | null, …] } theo dữ liệu thật trên web; null khi không có sản phẩm. */
function sanPham() {
  const p = get('SELECT id, price, variants FROM products WHERE slug = ? AND active = 1', SLUG);
  if (!p) return null;
  let vs = []; try { vs = JSON.parse(p.variants || '[]'); } catch { /* phân loại hỏng: coi như không có */ }
  const goi = GOI.map((re, i) => {
    if (!vs.length) return i === 0 ? { v: 0, gia: p.price } : null;
    const v = vs.findIndex(x => re.test(String(x.label)));
    return v < 0 ? null : { v, gia: vs[v].price };
  });
  return { id: p.id, goi };
}

function page() {
  const file = path.join(dir(), 'index.html');
  if (!fs.existsSync(file)) return null;
  const sp = sanPham();
  const pixel = ejs.render(fs.readFileSync(path.join(__dirname, '..', 'views', 'partials', 'pixel.ejs'), 'utf8'),
    { site: settings(), px: [['ViewContent', { content_ids: [String(sp ? sp.id : '')], content_type: 'product', content_name: 'Vitamin D3 K2 Pure Vitality 30ml', currency: 'VND', value: 390000 }]] });
  // Bắt trước code của trang (capture). Nút [data-mua="0|1|2"] = gói cố định; [data-mua="g"] = gói đang chọn ([data-g][aria-pressed=true]) × số ở #sl.
  // Gói không có trên web → để code của trang tự xử lý (mở trang sản phẩm).
  const buy = `<script>(function(){var SP=${JSON.stringify(sp)};
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[data-mua]');if(!a||!SP||e.ctrlKey||e.metaKey)return;
var g=a.dataset.mua==='g',i=+a.dataset.mua,n=1;if(g){var c=document.querySelector('[data-g][aria-pressed="true"]');i=c?+c.dataset.g:0;var o=document.getElementById('sl');n=Math.min(20,Math.max(1,parseInt(o&&o.textContent,10)||1))}
var s=SP.goi[i];if(!s)return;e.preventDefault();e.stopImmediatePropagation();
var k=[];try{k=JSON.parse(localStorage.getItem('cart')||'[]')}catch(_){}var f=k.filter(function(x){return x.id==SP.id&&(+x.v||0)==s.v})[0];
if(f)f.q=Math.max(+f.q||0,n);else k.push({id:SP.id,v:s.v,q:n});localStorage.setItem('cart',JSON.stringify(k));
try{var _d={content_ids:[String(SP.id)],content_type:'product',currency:'VND',value:s.gia*n,num_items:n};window.fbq&&fbq('track','AddToCart',_d);window.adsKhac&&adsKhac('AddToCart',_d)}catch(_){}location.href='/thanh-toan';},true)})();</script>`;
  const html = (BAT ? SUA : []).reduce((s, [a, b]) => s.replace(a, () => b), fs.readFileSync(file, 'utf8'));
  return html.replace('</head>', pixel + '</head>').replace('</body>', buy + '</body>');
}

const q = req => { const i = req.originalUrl.indexOf('?'); return i < 0 ? '' : req.originalUrl.slice(i); }; // giữ ?utm_…, fbclid
const router = express.Router({ strict: true });
router.get(URL, (req, res) => res.redirect(301, URL + '/' + q(req)));
router.get(URL + '/', (req, res, next) => { const h = page(); if (!h) return next(); res.set('Cache-Control', 'no-cache').type('html').send(h); });
router.use(URL, (req, res, next) => express.static(dir(), { index: false, maxAge: '30d', dotfiles: 'deny' })(req, res, next));

module.exports = { router, page, sanPham };
