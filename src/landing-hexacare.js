// Landing page Hexacare (4 chai trên bàn xoay 3D) để chạy quảng cáo: https://polome.vn/hexacare/
// Mã trang lấy nguyên từ repo qanh140303-design/hexacare-landing, đặt ở landing/hexacare (không đưa vào git).
// Cập nhật trang: sudo -u polome sh /opt/polome/tools/landing-update.sh trên VPS. Máy chủ chỉ sửa lúc trả trang:
// gắn Meta Pixel, nút mua của từng chai → bỏ đúng sản phẩm / loại / số lượng vào giỏ và sang trang thanh toán của web.
// Link cũ /hexacare-be-gai/ (trang bé gái trước 08/12/2026) chuyển sang /hexacare/#be.
const fs = require('fs'), path = require('path'), ejs = require('ejs'), express = require('express');
const { settings, get } = require('./db');

const URL = '/hexacare';
const dir = () => process.env.LANDING_HX_DIR || path.join(__dirname, '..', 'landing', 'hexacare');
// mã chai trong trang (HX4.chai[].ma) → sản phẩm trên web + chữ nhận ra loại "1 chai" trong danh sách phân loại
const CHAI = {
  hong: { slug: 'dung-dich-ve-sinh-hexacare-phap-200ml', ph: 'pH 4.5' },
  cam: { slug: 'dung-dich-ve-sinh-hexacare-phap-200ml', ph: 'pH 3.6' },
  xanh: { slug: 'dung-dich-ve-sinh-hexacare-phap-200ml', ph: 'pH 5.0' },
  be: { slug: 'dung-dich-ve-sinh-hexacare-be-gai-200ml', ph: '' },
};

/** { hong: { id, v, gia }, … } theo dữ liệu thật trên web. Thiếu sản phẩm → bỏ chai đó (nút giữ link gốc). */
function sanPham() {
  const out = {};
  for (const [ma, c] of Object.entries(CHAI)) {
    const p = get('SELECT id, price, variants FROM products WHERE slug = ? AND active = 1', c.slug);
    if (!p) continue;
    let vs = []; try { vs = JSON.parse(p.variants || '[]'); } catch { /* phân loại hỏng: coi như không có */ }
    let v = 0;
    if (vs.length) {
      v = vs.findIndex(x => (!c.ph || String(x.label).includes(c.ph)) && /(^|\D)1 chai/.test(x.label));
      if (v < 0) v = vs.findIndex(x => !c.ph || String(x.label).includes(c.ph));
      if (v < 0) continue;
    }
    out[ma] = { id: p.id, v, gia: vs.length ? vs[v].price : p.price };
  }
  return out;
}

function page() {
  const file = path.join(dir(), 'index.html');
  if (!fs.existsSync(file)) return null;
  const sp = sanPham(), ids = [...new Set(Object.values(sp).map(x => String(x.id)))];
  const pixel = ejs.render(fs.readFileSync(path.join(__dirname, '..', 'views', 'partials', 'pixel.ejs'), 'utf8'),
    { site: settings(), px: [['ViewContent', { content_ids: ids, content_type: 'product', content_name: 'Hexacare 200ml', currency: 'VND', value: 195000 }]] });
  // Bắt trước code của trang (capture). Chai nào nhận ra theo chữ trên nút ("Mua chai Hồng…", aria-label "Mua chai Hồng dịu ẩm…"),
  // không nhận ra thì theo trang sản phẩm của link. Nút to ở phần mua lấy số lượng ở ô [data-sl].
  const buy = `<script>(function(){var SP=${JSON.stringify(sp)};
function chai(a){var D=window.HX4&&HX4.chai||[],t=((a.getAttribute('aria-label')||'')+' '+a.textContent).toLowerCase(),i;
for(i=0;i<D.length;i++){var c=D[i];if(t.indexOf(('chai '+c.goi).toLowerCase())>=0||t.indexOf(c.ten.toLowerCase())>=0)return c.ma}
return /hexacare-be-gai/.test(a.href)?'be':''}
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href*="/san-pham/dung-dich-ve-sinh-hexacare"]');if(!a)return;
var s=SP[chai(a)];if(!s)return;e.preventDefault();var n=1;if(a.hasAttribute('data-mua-to')){var q=document.querySelector('[data-sl]');n=Math.min(20,Math.max(1,parseInt(q&&q.textContent,10)||1))}
var k=[];try{k=JSON.parse(localStorage.getItem('cart')||'[]')}catch(_){}var f=k.filter(function(x){return x.id==s.id&&(+x.v||0)==s.v})[0];
if(f)f.q=Math.max(+f.q||0,n);else k.push({id:s.id,v:s.v,q:n});localStorage.setItem('cart',JSON.stringify(k));
try{var _d={content_ids:[String(s.id)],content_type:'product',currency:'VND',value:s.gia*n,num_items:n};window.fbq&&fbq('track','AddToCart',_d);window.adsKhac&&adsKhac('AddToCart',_d)}catch(_){}location.href='/thanh-toan';},true)})();</script>`;
  return fs.readFileSync(file, 'utf8').replace('</head>', pixel + '</head>').replace('</body>', buy + '</body>');
}

const q = req => { const i = req.originalUrl.indexOf('?'); return i < 0 ? '' : req.originalUrl.slice(i); }; // giữ ?utm_…, fbclid
const router = express.Router({ strict: true });
router.get(URL, (req, res) => res.redirect(301, URL + '/' + q(req)));
router.get(URL + '/', (req, res, next) => { const h = page(); if (!h) return next(); res.set('Cache-Control', 'no-cache').type('html').send(h); });
router.use(URL, (req, res, next) => express.static(dir(), { index: false, maxAge: '30d', dotfiles: 'deny' })(req, res, next));
router.get(['/hexacare-be-gai', '/hexacare-be-gai/'], (req, res) => res.redirect(301, URL + '/' + q(req) + '#be'));

module.exports = { router, page, sanPham };
