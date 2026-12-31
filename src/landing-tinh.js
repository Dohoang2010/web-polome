// Landing tĩnh chạy quảng cáo dạng "1 sản phẩm, nhiều gói" (10/12/2026):
//   https://polome.vn/gac-huou-non/     ← qanh140303-design/gac-huou-sumo-landing   (Gạc hươu non Sumo, id 19)
//   https://polome.vn/vang-sua-canxi/   ← qanh140303-design/vang-sua-canxi-landing (Váng sữa canxi Calciumore, id 24)
//   https://polome.vn/lotte/            ← qanh140303-design/nuoc-ep-lotte-landing  (Nước ép hữu cơ Lotte 3 vị, id 13) – nút a[data-v] (+ data-q)
// Mã trang để nguyên ở landing/<thư mục> (không đưa vào git). Cập nhật: sudo -u polome sh /opt/polome/tools/landing-update.sh trên VPS.
// Máy chủ chỉ sửa lúc trả trang: gắn Meta Pixel; nút mua [data-mua="0|1|…|g"] → tìm đúng phân loại THEO TÊN trên web
// (không phụ thuộc thứ tự phân loại mà trang ghi cứng), bỏ vào giỏ rồi sang trang thanh toán. Không tìm thấy gói → để code của trang tự xử lý.
const fs = require('fs'), path = require('path'), ejs = require('ejs'), express = require('express');
const { settings, get } = require('./db');
const { BAT } = require('./free-ship');

const LANDINGS = [
  { url: '/gac-huou-non', env: 'LANDING_SUMO_DIR', folder: 'gac-huou-non', slug: 'gac-huou-non-tang-can-sumo', name: 'Gạc hươu non Sumo',
    goi: [/^\s*10 gói/i, /^\s*20 gói/i, /^\s*30 gói/i, /thùng\s*40/i] },          // data-g / data-mua của trang: 10, 20, 30 gói, thùng 40
  { url: '/vang-sua-canxi', env: 'LANDING_VS_DIR', folder: 'vang-sua-canxi', slug: 'vang-sua-canxi-huu-co-calciumore', name: 'Váng sữa canxi Calciumore',
    sua: [['<span>chưa gồm phí giao</span>', '<span>Freeship từ 1 hộp</span>'], ['1 hộp váng sữa và 1 lọ D3K2</span></p>', '1 hộp váng sữa và 1 lọ D3K2, freeship</span></p>'], ['<p class="nho">Thanh toán khi nhận hàng', '<p class="nho"><b>Freeship cả đơn khi mua từ 1 hộp 90 gói.</b> Thanh toán khi nhận hàng']],
    goi: [/^\s*1 hộp(?!.*d3k2)/i, /^\s*2 hộp/i, /d3k2/i, /30 gói/i, /^\s*3 hộp/i, /^\s*4 hộp/i] }, // 1 hộp, 2 hộp, 1 hộp + D3K2, 30 gói, 3 hộp, 4 hộp
  { url: '/lotte', env: 'LANDING_LOTTE_DIR', folder: 'lotte', slug: 'nuoc-ep-lotte-hoa-qua-va-rau-cu-organic-ho-tro-be-phat-trien-chieu-cao-an-ngon-m', name: 'Nước ép hữu cơ Lotte', nut: 'v',
    goi: [/^xanh(?!.*thùng)/i, /^hồng(?!.*thùng)/i, /^cam(?!.*thùng)/i, /^xanh.*thùng/i, /^hồng.*thùng/i, /^cam.*thùng/i, /mix.*thùng/i] }, // data-v của trang: xanh/hồng/cam hộp 10 gói, xanh/hồng/cam thùng 30, mix thùng
];

const dirOf = (L) => process.env[L.env] || path.join(__dirname, '..', 'landing', L.folder);

/** { id, goi: [{ v, gia } | null, …] } theo phân loại thật trên web; null khi sản phẩm ẩn / không có. */
function sanPham(L) {
  const p = get('SELECT id, price, variants FROM products WHERE slug = ? AND active = 1', L.slug);
  if (!p) return null;
  let vs = []; try { vs = JSON.parse(p.variants || '[]'); } catch { /* phân loại hỏng: coi như không có */ }
  const goi = L.goi.map((re, i) => {
    if (!vs.length) return i === 0 ? { v: 0, gia: p.price } : null;
    const v = vs.findIndex((x) => re.test(String(x.label)));
    return v < 0 ? null : { v, gia: vs[v].price };
  });
  return { id: p.id, goi };
}

function page(L) {
  const file = path.join(dirOf(L), 'index.html');
  if (!fs.existsSync(file)) return null;
  const sp = sanPham(L), first = sp && sp.goi.find(Boolean);
  const pixel = ejs.render(fs.readFileSync(path.join(__dirname, '..', 'views', 'partials', 'pixel.ejs'), 'utf8'),
    { site: settings(), px: [['ViewContent', { content_ids: [String(sp ? sp.id : '')], content_type: 'product', content_name: L.name, currency: 'VND', value: first ? first.gia : 0 }]] });
  // Bắt trước code của trang (capture). [data-mua="số"] = gói cố định; [data-mua="g"] = gói đang chọn ([data-g][aria-pressed=true]) × số ở #sl.
  // Kiểu nút 'v' (trang Lotte): a[data-v] = thứ tự gói trong L.goi, data-q = số lượng.
  const buy = `<script>(function(){var SP=${JSON.stringify(sp)},V=${L.nut === 'v'};
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest(V?'a[data-v]':'[data-mua]');if(!a||!SP||e.ctrlKey||e.metaKey)return;
var g=!V&&a.dataset.mua==='g',i=V?+a.dataset.v:+a.dataset.mua,n=V?Math.min(20,Math.max(1,+a.dataset.q||1)):1;if(g){var c=document.querySelector('[data-g][aria-pressed="true"]');i=c?+c.dataset.g:0;var o=document.getElementById('sl');n=Math.min(20,Math.max(1,parseInt(o&&o.textContent,10)||1))}
var s=SP.goi[i];if(!s)return;e.preventDefault();e.stopImmediatePropagation();
var k=[];try{k=JSON.parse(localStorage.getItem('cart')||'[]')}catch(_){}var f=k.filter(function(x){return x.id==SP.id&&(+x.v||0)==s.v})[0];
if(f)f.q=Math.max(+f.q||0,n);else k.push({id:SP.id,v:s.v,q:n});localStorage.setItem('cart',JSON.stringify(k));
try{var _d={content_ids:[String(SP.id)],content_type:'product',currency:'VND',value:s.gia*n,num_items:n};window.fbq&&fbq('track','AddToCart',_d);window.adsKhac&&adsKhac('AddToCart',_d)}catch(_){}location.href='/thanh-toan';},true)})();</script>`;
  const html = (BAT && L.sua || []).reduce((s, [a, b]) => s.replace(a, () => b), fs.readFileSync(file, 'utf8')); // ghi freeship canxi
  return html.replace('</head>', pixel + '</head>').replace('</body>', buy + '</body>');
}

const q = (req) => { const i = req.originalUrl.indexOf('?'); return i < 0 ? '' : req.originalUrl.slice(i); }; // giữ ?utm_…, fbclid
const router = express.Router({ strict: true });
for (const L of LANDINGS) {
  router.get(L.url, (req, res) => res.redirect(301, L.url + '/' + q(req)));
  router.get(L.url + '/', (req, res, next) => { const h = page(L); if (!h) return next(); res.set('Cache-Control', 'no-cache').type('html').send(h); });
  router.use(L.url, (req, res, next) => express.static(dirOf(L), { index: false, maxAge: '30d', dotfiles: 'deny' })(req, res, next));
}

module.exports = { router, page, sanPham, LANDINGS };
