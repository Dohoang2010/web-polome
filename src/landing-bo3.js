// Landing page Bộ 3 cho bé (canxi Calciumore + D3K2 + men Sysy, bục xoay 3D): https://polome.vn/bo-3/
// Mã trang để nguyên từ repo qanh140303-design/bo-3-landing, đặt ở landing/bo-3 (không đưa vào git).
// Cập nhật trang: sudo -u polome sh /opt/polome/tools/landing-update.sh trên VPS. Máy chủ chỉ sửa lúc trả trang:
// - gắn mã quảng cáo, ảnh xem trước khi dán link; nút mua tìm đúng phân loại theo TÊN trên web (không phụ thuộc thứ tự);
// - sửa chỗ trang ghi khác web: hotline cũ, mốc freeship 500.000₫ (web chỉ freeship khi có từ 1 hộp canxi); quà 2 hộp canxi tự ẩn khi hết hạn.
const fs = require('fs'), path = require('path'), ejs = require('ejs'), express = require('express');
const { settings, get } = require('./db');

const URL = '/bo-3', WEB = 'https://polome.vn';
const HET_QUA = Date.parse('2027-01-01T23:59:59+07:00'); // hạn quà "mua 2 hộp canxi" ghi trên trang
const dir = () => process.env.LANDING_BO3_DIR || path.join(__dirname, '..', 'landing', 'bo-3');

// mã sản phẩm + thứ tự phân loại mà trang ghi cứng → chữ nhận ra phân loại đó trên web
const GOI = {
  63: [/váng sữa.*kids.*20 gói/i, /váng sữa.*baby.*20 gói/i, /váng sữa.*kids.*60 gói/i, /váng sữa.*baby.*60 gói/i],
  62: [/^\s*1 hộp.*\+.*d3k2/i, /^\s*2 hộp.*tặng.*d3k2/i],
  24: [/^\s*1 hộp(?!.*d3k2)/i],
  15: [/^\s*1 lọ\s*$/i],
  65: [/^men baby(?!.*20 gói)/i, /^men kids(?!.*20 gói)/i, /20 gói.*kids/i, /20 gói.*baby/i],
};

/** { "63:2": { v, gia }, … } theo phân loại thật; món ẩn hoặc không tìm thấy thì không có khoá (nút mua sẽ mở trang sản phẩm). */
function bang() {
  const o = {};
  for (const [id, L] of Object.entries(GOI)) {
    const p = get('SELECT price, variants FROM products WHERE id = ? AND active = 1', +id);
    if (!p) continue;
    let vs = []; try { vs = JSON.parse(p.variants || '[]'); } catch { /* phân loại hỏng: coi như không có */ }
    L.forEach((re, i) => { const v = vs.findIndex(x => re.test(String(x.label))); if (v >= 0) o[id + ':' + i] = { v, gia: vs[v].price }; });
  }
  return o;
}

const SUA = {
  'index.html': [
    [/0393266266/g, '0393226266'], [/0393 266 266/g, '0393 226 266'],
    [/<meta name="claude:search"[^>]*>\s*/, ''],
    // Freeship khi có từ 1 hộp canxi (src/free-ship.js): các chỗ trang ghi freeship cho combo có canxi là đúng, chỉ sửa mốc 500.000₫
    ['Miễn phí giao hàng cho đơn từ 500.000₫', 'Freeship khi mua từ 1 hộp canxi'],
    ['Mốc 500.000₫ tính sau giảm giá.', 'Áp dụng cho cả đơn, tính cả combo có canxi 90 gói.'],
    ['Combo canxi + men Sysy: freeship cả đơn.', 'Đơn không có canxi: phí ship từ 30.000₫, tính theo cân nặng và địa chỉ.'],
  ],
  'js/site.js': [
    [/const GIAO = \{.*\};/, "const GIAO = { nhan: 'GIAO HÀNG', ve: ['Giao toàn quốc', 'Phí ship từ 30.000₫'], loi: 'Nhận hàng mới trả tiền. Phí ship từ 30.000₫.' }, CD = __CD__;"],
    // combo canxi + D3K2: giá thật trên web, freeship
    ['gia: CANXI + D3K2, ...GIAO,', "gia: CD, ...(CD < CANXI + D3K2 ? { le: CANXI + D3K2, ve: [`Giảm ${tien(CANXI + D3K2 - CD)}`, 'So với mua lẻ từng món', 'Freeship cả đơn'], loi: `Đã giảm ${tien(CANXI + D3K2 - CD)} so với mua lẻ. Freeship cả đơn.` } : { nhan: 'GIAO HÀNG', ve: ['Freeship cả đơn'], loi: 'Freeship cả đơn.' }),"],
    ['bo3 - CANXI - D3K2', 'bo3 - CD'],
    [/là đơn được miễn phí giao hàng/g, 'để giao chung một chuyến'], [', được miễn phí giao hàng.', '.'],
    ['Đơn dưới 500.000₫ chưa được miễn phí giao hàng.', 'Phí ship từ 30.000₫, tính theo địa chỉ.'],
    ['const vaoGio = (gio, link) => {', 'const vaoGio = (gio, link) => { if (window.BO3) { gio = window.BO3(gio); if (!gio) { location.href = link; return; } }'],
  ],
  'js/tu-van.js': [[/0393 266 266/g, '0393 226 266']],
};
const HET = { // sau hạn quà: bỏ thẻ ưu đãi, dòng noscript và lựa chọn "lấy 2 hộp canxi"
  'index.html': [[/<article class="ve lo">\s*<p class="loai">QUÀ TẶNG[\s\S]*?<\/article>/, ''], [/<p><a href="[^"]*">2 hộp canxi<\/a>.*<\/p>/, '']],
  'js/site.js': [['list = ds(tuoi, to);', "list = ds(tuoi, to).filter((c) => c.id !== 'b32');"]],
};

// Giá combo canxi + men và mức giảm trang ghi cứng → giá đang bán trên web (đổi giá trong admin là trang đổi theo)
const LE = { to: 3466000, nho: 2879000 }, vnd = n => n.toLocaleString('de-DE') + '₫';
function giaThat(s) {
  const B = bang(); s = s.replace('__CD__', B['62:0']?.gia || 2870000);
  const to = B['63:2']?.gia, nho = B['63:0']?.gia, d3 = B['15:0']?.gia || 390000;
  const doi = [...(to ? [['3.129.000₫', vnd(to)], ['3.519.000₫', vnd(to + d3)], ['337.000₫', vnd(LE.to - to)], ['to ? 3129000', 'to ? ' + to]] : []),
    ...(nho ? [['2.735.000₫', vnd(nho)], ['144.000₫', vnd(LE.nho - nho)], [': 2735000', ': ' + nho]] : [])];
  return s.replace(/3\.129\.000₫|3\.519\.000₫|337\.000₫|to \? 3129000|2\.735\.000₫|144\.000₫|: 2735000/g, m => doi.find(x => x[0] === m)?.[1] ?? m);
}

const daBao = new Set();
/** Đọc tệp của trang rồi sửa. Repo đổi câu chữ làm một chỗ sửa không còn khớp thì ghi log để biết mà xem lại. */
function doc(ten) {
  let s = fs.readFileSync(path.join(dir(), ten), 'utf8');
  for (const [a, b] of [...SUA[ten], ...(Date.now() > HET_QUA && HET[ten] || [])]) {
    const moi = s.replace(a, () => b);
    if (moi === s && !daBao.has(ten + a)) { daBao.add(ten + a); console.warn(`[bo-3] ${ten}: không còn thấy "${a}", xem lại src/landing-bo3.js`); }
    s = moi;
  }
  return giaThat(s);
}

function page() {
  if (!fs.existsSync(path.join(dir(), 'index.html'))) return null;
  const B = bang(), gia = B['63:2'] && B['15:0'] ? B['63:2'].gia + B['15:0'].gia : 0, h = doc('index.html');
  const pixel = ejs.render(fs.readFileSync(path.join(__dirname, '..', 'views', 'partials', 'pixel.ejs'), 'utf8'),
    { site: settings(), px: [['ViewContent', { content_ids: ['63', '15'], content_type: 'product', content_name: 'Bộ 3 canxi, D3K2, men Sysy', currency: 'VND', value: gia }]] });
  const og = `<link rel="canonical" href="${WEB}${URL}/"><meta property="og:type" content="website"><meta property="og:url" content="${WEB}${URL}/"><meta property="og:title" content="Bộ 3 cho bé: canxi, D3K2, men Sysy"><meta property="og:description" content="Chọn combo theo tuổi bé, giá và ưu đãi đang chạy trên Polome."><meta property="og:image" content="${WEB}/img/bo-3-og2.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`;
  // site.js gọi BO3(giỏ) trước khi ghi giỏ: đổi sang phân loại thật và báo AddToCart
  const mua = `<script>window.BO3=function(g){var B=${JSON.stringify(B)},t=0,k=[];for(var i=0;i<g.length;i++){var x=B[g[i][0]+':'+g[i][1]];if(!x)return null;t+=x.gia;k.push([g[i][0],x.v])}
try{var d={content_ids:k.map(function(x){return String(x[0])}),content_type:'product',currency:'VND',value:t,num_items:k.length};window.fbq&&fbq('track','AddToCart',d);window.adsKhac&&adsKhac('AddToCart',d)}catch(_){}return k}</script>`;
  return h.replace('</head>', () => og + pixel + mua + '</head>');
}

const q = req => { const i = req.originalUrl.indexOf('?'); return i < 0 ? '' : req.originalUrl.slice(i); }; // giữ ?utm_…, fbclid
const router = express.Router({ strict: true });
router.get(URL, (req, res) => res.redirect(301, URL + '/' + q(req)));
router.get(URL + '/', (req, res, next) => { const h = page(); if (!h) return next(); res.set('Cache-Control', 'no-cache').type('html').send(h); });
router.get([URL + '/js/site.js', URL + '/js/tu-van.js'], (req, res, next) => { const t = req.path.slice(URL.length + 1); if (!fs.existsSync(path.join(dir(), t))) return next(); res.set('Cache-Control', 'no-cache').type('js').send(doc(t)); });
router.use(URL, (req, res, next) => /\.md$/i.test(req.path) ? next() : express.static(dir(), { index: false, maxAge: '30d', dotfiles: 'deny' })(req, res, next));

module.exports = { router, page, doc, bang };
