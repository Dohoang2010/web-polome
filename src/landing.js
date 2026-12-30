// Landing page Miến gà để chạy quảng cáo: https://polome.vn/mien-ga/
// Mã trang lấy nguyên từ repo qanh140303-design/mien-ga-landing, đặt ở thư mục landing/mien-ga (không đưa vào git vì ~200MB ảnh).
// Cập nhật trang: bash tools/landing-update.sh trên VPS. Máy chủ chỉ sửa lúc trả trang:
// điền thông tin shop, nút "Đặt hàng ngay" → giỏ hàng + trang thanh toán của web, gắn Meta Pixel.
const fs = require('fs'), path = require('path'), ejs = require('ejs'), express = require('express');
const { settings, get } = require('./db');

const SLUG = 'mien-ga-say-thang-hoa-masterchef-pham-tuan-hai';
const dir = () => process.env.LANDING_DIR || path.join(__dirname, '..', 'landing', 'mien-ga');
// Ảnh KOC / KOL review miến (ảnh bìa video TikTok, lưu ở public/img/koc): [ảnh, tên, @kênh, mã video]
const KOC = [
  ['huyenhaman', 'Huyền Ham Ăn', 'huyen.ham.an', '7696167038196174088'], ['changgne', 'changgne68', 'changgne68', '7693937207257615624'],
  ['ancungkieu', 'Ăn Cùng Kiều', 'ancungkieu', '7693091077930093830'], ['nhiandit', 'Nhi Ăn Ít', 'nhi.an.it.2k', '7703917027689352456'],
  ['quynhtrang', 'Quỳnh Trang', 'quynhtrang.2326', '7698330919735659797'], ['nganne', 'Ngân nè', 'nganne1199', '7696319466627845396'],
  ['beothichan', 'Beo Thích Ăn', 'beothichan.2k', '7695287564101553428'], ['dungtran', 'dungtran83.86', 'dungtran.8386', '7691719520603409672'],
  ['tungbi', 'Tùng food Hoàng Mai', 'tungbi3456', '7700148222026714386'], ['chaothichan', 'Ăn cùng Thảo Phát', 'chaothichan', '7691228016717991188'],
  ['monngon', 'Món Ngon Review', 'monngon.review', '7697978742622309639'],
];
const kocHtml = () => `<section class="mg-sec mg-koc" id="koc" aria-labelledby="h-koc"><div class="container">
  <p class="mg-kicker">KOC · KOL đã ăn thử</p><h2 class="mg-h2" id="h-koc">${KOC.length} kênh ẩm thực đã review Miến gà</h2>
  <ul class="mg-koc__list">${KOC.map(([img, name, h, id]) => `<li><a href="https://www.tiktok.com/@${h}/video/${id}" target="_blank" rel="noopener nofollow">
    <img src="/img/koc/${img}.webp" alt="${esc(name)} review Miến gà sấy thăng hoa" width="540" height="960" loading="lazy" decoding="async">
    <span class="mg-koc__play" aria-hidden="true">▶</span><b>${esc(name)}</b><small>@${esc(h)}</small></a></li>`).join('')}</ul>
  <p class="mg-fine">Ảnh lấy từ video review của các kênh trên TikTok. Bấm vào ảnh để xem video gốc.</p>
</div></section>`;
const KOC_CSS = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap"><style>
.mg, .mg *, .mg-dialog, .mg-dialog *, .mg-sticky, .mg-sticky * { font-family: 'Montserrat', system-ui, sans-serif !important; }
.mg-koc__list { list-style: none; margin: 18px 0 8px; padding: 0 0 8px; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(160px, 22%); gap: 12px; overflow-x: auto; scroll-snap-type: x mandatory; }
.mg-koc__list li { scroll-snap-align: start; }
.mg-koc__list a { position: relative; display: block; border-radius: 16px; overflow: hidden; color: #fff; text-decoration: none; background: #000; }
.mg-koc__list img { display: block; width: 100%; height: auto; aspect-ratio: 9/16; object-fit: cover; }
.mg-koc__list a::after { content: ''; position: absolute; inset: 55% 0 0; background: linear-gradient(transparent, rgba(0,0,0,.75)); }
.mg-koc__list b, .mg-koc__list small { position: absolute; left: 12px; right: 12px; z-index: 1; }
.mg-koc__list b { bottom: 30px; font-size: 14px; line-height: 1.25; } .mg-koc__list small { bottom: 12px; font-size: 11px; opacity: .85; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.mg-koc__play { position: absolute; top: 10px; right: 10px; z-index: 1; width: 34px; height: 34px; border-radius: 50%; background: rgba(0,0,0,.45); display: grid; place-items: center; font-size: 13px; }
@media (max-width: 760px) { .mg-koc__list { grid-auto-columns: 44%; } }
</style>`;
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
try{var _d={content_ids:[String(id)],content_type:'product',currency:'VND',value:v?780000:435000};window.fbq&&fbq('track','AddToCart',_d);window.adsKhac&&adsKhac('AddToCart',_d)}catch(_){}location.href='/thanh-toan';});</script>`;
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
    .replace('<!-- ===== 5. Thông tin mua hàng ===== -->', kocHtml() + '\n  <!-- ===== 5. Thông tin mua hàng ===== -->')
    .replace('</head>', '<link rel="canonical" href="https://polome.vn/mien-ga/">' + KOC_CSS + pixel + '</head>')
    .replace('</body>', buy + '</body>');
}

const router = express.Router({ strict: true });
router.get('/mien-ga', (req, res) => res.redirect(301, req.originalUrl.replace(/^\/mien-ga/, '/mien-ga/'))); // giữ ?utm_…, fbclid
router.get('/mien-ga/', (req, res, next) => { const h = page(); if (!h) return next(); res.set('Cache-Control', 'no-cache').type('html').send(h); });
router.use('/mien-ga', (req, res, next) => express.static(dir(), { index: false, maxAge: '30d',
  setHeaders: (r, f) => { if (f.endsWith('.avif')) r.setHeader('Content-Type', 'image/avif'); } })(req, res, next));

module.exports = { router, page, KOC };
