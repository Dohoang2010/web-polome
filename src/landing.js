// Landing page Miến gà để chạy quảng cáo: https://polome.vn/mien-ga/
// Mã trang lấy nguyên từ repo qanh140303-design/mien-ga-landing, đặt ở thư mục landing/mien-ga (không đưa vào git vì ~200MB ảnh).
// Cập nhật trang: bash tools/landing-update.sh trên VPS. Máy chủ chỉ sửa lúc trả trang:
// điền thông tin shop, nút "Đặt hàng ngay" → giỏ hàng + trang thanh toán của web, gắn Meta Pixel.
const fs = require('fs'), path = require('path'), ejs = require('ejs'), express = require('express');
const { settings, get } = require('./db');

const SLUG = 'mien-ga-say-thang-hoa-masterchef-pham-tuan-hai';
const dir = () => process.env.LANDING_DIR || path.join(__dirname, '..', 'landing', 'mien-ga');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function page() {
  const file = path.join(dir(), 'index.html');
  if (!fs.existsSync(file)) return null;
  const s = settings(), p = get('SELECT id FROM products WHERE slug = ? AND active = 1', SLUG);
  const zalo = String(s.zalo || '').replace(/\D/g, ''), tel = String(s.hotline || '').replace(/[^\d+]/g, '');
  const pixel = ejs.render(fs.readFileSync(path.join(__dirname, '..', 'views', 'partials', 'pixel.ejs'), 'utf8'),
    { site: s, px: [['ViewContent', { content_ids: [String(p ? p.id : '')], content_type: 'product', content_name: 'Miến gà sấy thăng hoa', currency: 'VND', value: 435000 }]] });
  const buy = `<script>document.addEventListener('click',function(e){var b=e.target.closest('.js-dat');if(!b)return;e.preventDefault();var id=${p ? p.id : 0};if(!id){location.href='/san-pham/${SLUG}';return}
var c=document.querySelector('#datHang .chip.is-active'),v=c?+c.dataset.n:0,k=[];try{k=JSON.parse(localStorage.getItem('cart')||'[]')}catch(_){}
if(!k.some(function(x){return x.id==id&&(+x.v||0)==v}))k.push({id:id,v:v,q:1});localStorage.setItem('cart',JSON.stringify(k));
try{window.fbq&&fbq('track','AddToCart',{content_ids:[String(id)],content_type:'product',currency:'VND',value:v?780000:435000})}catch(_){}location.href='/thanh-toan';});</script>`;
  return fs.readFileSync(file, 'utf8')
    .replace('[CẦN NỘI DUNG: khu vực giao, thời gian, phí ship]', 'Toàn quốc, 1–5 ngày làm việc. Được mở hộp kiểm hàng, trả tiền khi nhận. <a href="/trang/chinh-sach-giao-hang">Chi tiết</a>')
    .replace('[CẦN NỘI DUNG: điều kiện đổi trả]', 'Đổi / trả miễn phí trong 7 ngày nếu hàng lỗi, móp vỡ khi vận chuyển hoặc giao sai. <a href="/trang/chinh-sach-doi-tra">Chi tiết</a>')
    .replace('[CẦN NỘI DUNG: tên đơn vị bán, địa chỉ, số điện thoại]', `Bán bởi <a href="/">${esc(s.name)}</a> · ${esc(s.address)} · Hotline ${esc(s.hotline)}`)
    .replace(/<div class="mg-dialog__acts">[\s\S]*?<\/div>/, `<div class="mg-dialog__acts">
      <button class="btn btn--primary btn--lg js-dat" type="button">Đặt hàng ngay – trả tiền khi nhận</button>
      ${zalo ? `<a class="btn btn--zalo btn--lg" href="https://zalo.me/${zalo}" target="_blank" rel="noopener">Nhắn Zalo đặt hàng</a>` : ''}
      ${tel ? `<a class="btn btn--outline btn--lg" href="tel:${tel}">Gọi ${esc(s.hotline)}</a>` : ''}
    </div>`)
    .replace('[CẦN NỘI DUNG: link Zalo và số điện thoại nhận đơn]', 'Giao toàn quốc · kiểm hàng trước khi trả tiền · đổi trả 7 ngày')
    .replace('</head>', pixel + '</head>')
    .replace('</body>', buy + '</body>');
}

const router = express.Router({ strict: true });
router.get('/mien-ga', (req, res) => res.redirect(301, req.originalUrl.replace(/^\/mien-ga/, '/mien-ga/'))); // giữ ?utm_…, fbclid
router.get('/mien-ga/', (req, res, next) => { const h = page(); if (!h) return next(); res.set('Cache-Control', 'no-cache').type('html').send(h); });
router.use('/mien-ga', (req, res, next) => express.static(dir(), { index: false, maxAge: '30d',
  setHeaders: (r, f) => { if (f.endsWith('.avif')) r.setHeader('Content-Type', 'image/avif'); } })(req, res, next));

module.exports = { router, page };
