// Các trang cửa hàng (khách)
const express = require('express');
const { all, get, run, insert, update } = require('./db');
const fs = require('fs'), path = require('path');
const { parseCookies, int, phoneOk, cleanPhone, hashPassword, checkPassword, setSession, tooMany, addFail, clearFail } = require('./util');
const shop = require('./shop');
const PROVINCES = require('./provinces.json');

const r = express.Router();
// Điền {hotline}, {company}… trong trang nội dung theo Cài đặt; ô chưa nhập hiện "(đang cập nhật)"
const fill = (html, s) => String(html || '').replace(/\{(\w+)\}/g, (m, k) => {
  if (k === 'bank') return s.pay_bank_account ? `<b>${s.pay_bank_name}</b> · Số tài khoản <b>${s.pay_bank_account}</b> · Chủ tài khoản <b>${s.pay_bank_holder}</b>` : '<em>(đang cập nhật)</em>';
  if (!(k in s)) return m;
  if (k === 'ship_fee' || k === 'freeship_min') return Number(s[k]).toLocaleString('vi-VN') + '₫';
  return s[k] === '' ? '<em>(đang cập nhật)</em>' : s[k];
});

const { MON, anhMon } = require('./mon-that'), MIEN = 'mien-ga-say-thang-hoa-masterchef-pham-tuan-hai';
// Trang chủ
r.get('/', async (req, res) => {
  if (require('./su-kien-1212').dayVe(req, res, Date.now(), require('./tet-duong').SU)) return; // khách từ ngoài vào → tab sự kiện đang mở (hết 1/1/2027); có tab mới thì đổi SU ở đây
  const cats = res.locals.cats;
  const ageHtml = await require('./loc-ship').homeAgeChooser(); // gói 04: Chọn sản phẩm theo tuổi bé
  const flashHtml = await require('./khuyen-mai').flashBlockHtml(); // gói 09: flash sale có giờ thật
  const hero = shop.listProducts({ per: 1 }).items[0]; // ưu tiên cao nhất → miến
  const posts = await (await require('./noi-dung')).service.latestArticles(4).catch(() => []); // khối Cẩm nang
  const mon = Object.keys(MON).map(s => get('SELECT * FROM products WHERE slug = ? AND active = 1', s)).filter(Boolean).map(p => ({ slug: p.slug, name: p.short_desc || p.name, img: anhMon(p.slug) }));
  const blocks = (res.locals.gdBlocks || []).map(b => b.key || b).filter(k => ['banner', 'danh-muc', 'chu-luc', 'flash', 'do-chi-so', 'nhom-hang', 'ban-chay'].includes(k));
  const cho = blocks.indexOf('nhom-hang'); blocks.splice(cho < 0 ? blocks.length : cho, 0, 'mua-dong'); // Bộ sưu tập mùa đông: ngay trước các nhóm hàng
  res.render('home', {
    mon, blocks, dd: hero ? await require('./tich-diem').bangNho(req.customer) : null,
    muaDong: shop.listProducts({ per: 10000 }).items.filter(p => /^(chan|bo-ga-goi)-/.test(p.slug)).slice(0, 8),
    hero, ageHtml, flashHtml, posts, koc: require('./landing').KOC, extraCss: ['/loc-ship/assets/loc-ship.css?v=1', '/khuyen-mai/assets/su-kien.css?v=1'],
    banners: require('./noel').locBanner(all("SELECT * FROM banners WHERE active = 1 AND position = 'hero' ORDER BY sort, id")),
    sides: require('./noel').locBanner(all("SELECT * FROM banners WHERE active = 1 AND position = 'side' ORDER BY sort, id")),
    sale: shop.listProducts({ sale: true, sort: 'sale', per: 10 }).items,
    best: shop.listProducts({ sort: 'best', per: 10 }).items.filter(p => p.ban > 0), // chỉ sản phẩm đã có người mua
    rows: cats.filter(c => c.n).slice(0, 4).map(c => ({ cat: c, items: shop.listProducts({ cat: c.slug, per: 5 }).items })),
  });
});

// Danh sách / tìm kiếm / danh mục
async function list(req, res, cat) {
  const q = String(req.query.q || '').slice(0, 100);
  const opt = { q, cat: cat ? cat.slug : '', min: int(req.query.min), max: int(req.query.max), sort: req.query.sort || 'pop', page: Math.max(1, int(req.query.page, 1)), per: 20, sale: req.query.sale === '1' };
  // Gói 04: lọc thêm theo độ tuổi / nhu cầu / thương hiệu rồi mới chia trang
  const f = await require('./loc-ship').listing({ products: shop.listProducts({ ...opt, page: 1, per: 10000 }).items, query: req.query, path: req.path });
  const pages = Math.max(1, Math.ceil(f.list.length / opt.per));
  const data = { items: f.list.slice((opt.page - 1) * opt.per, opt.page * opt.per), total: f.list.length, page: opt.page, pages };
  const title = f.title || (cat ? cat.name : q ? `Tìm kiếm: ${q}` : opt.sale ? 'Đang giảm giá' : 'Tất cả sản phẩm');
  const [desc, ...gt] = String((cat && cat.description) || '').split(/\n\s*\n/); // dòng đầu = mô tả ngắn; sau dòng trống = bài giới thiệu cuối trang (SEO)
  const intro = !f.active && opt.page === 1 && !q && !opt.sale && !opt.min && !opt.max ? gt.join('\n\n').trim() : '';
  res.render('list', { title, cat, opt, data, f, desc: desc.trim(), intro, noindex: f.active, extraCss: ['/loc-ship/assets/loc-ship.css?v=1'] });
}
r.get('/san-pham', (req, res) => list(req, res, null));
r.get('/danh-muc/:slug', (req, res, next) => {
  const cat = get('SELECT * FROM categories WHERE slug = ? AND active = 1', req.params.slug);
  if (cat) return list(req, res, cat);
  const moved = { mien: 'food', 'dac-san': 'food', 'ngu-coc': 'food', 'rong-bien': 'cho-be', sua: 'cho-be', 'do-uong': 'cho-be', vitamin: 'cho-be', 'cham-soc-be': 'cho-be', 'cho-me': 'my-pham' }[req.params.slug];
  moved ? res.redirect(301, '/danh-muc/' + moved) : next();
});

// Chi tiết sản phẩm
r.get('/san-pham/:slug', async (req, res, next) => {
  const p = shop.productBySlug(req.params.slug); if (!p) return next();
  const mk = (await require('./mua-kem').productBlocks(p.id)).html; // gói 14: Mua kèm + Sản phẩm tương tự
  const cskh = require('./cskh'), url = res.locals.baseUrl + '/san-pham/' + p.slug; // gói 08: đánh giá của khách
  const reviews = await cskh.renderReviewBlock({ id: p.id, name: p.name, url, image: p.image }, { withJsonLd: false });
  const rating = await cskh.aggregateRating({ id: p.id, name: p.name, url, image: p.image });
  const related = all('SELECT * FROM products WHERE category_id = ? AND id != ? AND active = 1 ORDER BY priority DESC, sold DESC LIMIT 5', p.category_id, p.id).map(shop.prep);
  const qua = await require('./khuyen-mai').giftsFor(p.id).catch(() => []); // quà tặng đang chạy cho sản phẩm này
  const _f = (res.locals.fp[p.id] || [])[p.v0], giaHien = _f && _f.flash ? _f.price : p.variants.length ? p.variants[p.v0].price : p.price; // giá đang hiện trên trang
  res.render('product', { p, giaHien, freeCanxi: require('./free-ship').coBan(p), koc: p.slug === MIEN ? require('./landing').KOC : null, related, mk, qua, reviews, rating, px: [['ViewContent', { content_ids: [String(p.id)], content_type: 'product', content_name: p.name, value: giaHien, currency: 'VND' }]], extraCss: ['/mua-kem/assets/mua-kem.css?v=1', '/cskh/assets/cskh.css?v=1'], extraJs: ['/mua-kem/assets/mua-kem.js?v=1', '/cskh/assets/danh-gia.js?v=1', '/cskh/assets/goi-lai.js?v=1'], title: p.seo_title || p.name, desc: p.seo_desc || p.short_desc || String(p.description).replace(/<[^>]+>/g, '').slice(0, 160), ogImage: p.image, ogType: 'product' });
});

r.get('/gio-hang', (req, res) => res.render('cart', { goiY: shop.listProducts({ cat: 'food', per: 4 }).items, title: 'Giỏ hàng', noindex: true, preJs: ['/loc-ship/assets/dia-chi-checkout.js?v=1', '/hang-qua/assets/hang-qua.js?v=1'], extraCss: ['/hang-qua/assets/hang-qua.css?v=1'] }));
r.get('/thanh-toan', (req, res) => res.render('checkout', { title: 'Thanh toán', noindex: true, px: [['InitiateCheckout', { currency: 'VND' }]], provinces: PROVINCES, extraCss: ['/loc-ship/assets/loc-ship.css?v=1', '/hang-qua/assets/hang-qua.css?v=1', '/tich-diem/assets/tich-diem.css?v=1'], preJs: ['/loc-ship/assets/dia-chi-checkout.js?v=1', '/hang-qua/assets/hang-qua.js?v=1', '/tich-diem/assets/uu-dai-thanh-toan.js?v=2'] }));

// API giỏ hàng & đặt hàng
r.post('/api/quote', async (req, res) => { try { res.json(await shop.quoteFull(req.body, req.customer)); } catch (e) { res.status(400).json({ error: e.message }); } });
// Đặt đơn: dùng chung cho POST /api/orders và Mua nhanh (gói 05)
async function placeOrder(req, body) {
  try {
    const o = await shop.createOrder(body, req.customer);
    const cat = id => (get('SELECT c.slug FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = ?', id) || {}).slug || '';
    require('./aff').orderCreated(req, { code: o.code, phone: o.phone, userId: req.customer && req.customer.id, orderTotal: o.q.total,
      goodsTotal: o.q.subtotal - o.q.discount, items: o.q.lines.map(l => ({ productId: l.id, qty: l.qty, price: l.price, name: l.name, category: cat(l.id) })) });
    require('./crm').notify('order.created', o.code); // báo CRM (nếu đã cài webhook)
    require('./nhanh').pushOrder(o.code).catch(() => {}); // tạo đơn bên Nhanh.vn (nếu đã kết nối)
    require('./bao-cao').orderCreated(req, { code: o.code }); // gói 10: ghi nguồn khách của đơn
    require('./bao-don').notifyNewOrder(o.code); // gói 15: báo đơn mới cho shop
    return { ok: true, code: o.code, total: o.total, url: `/don-hang/${o.code}?sdt=${cleanPhone(body.phone)}` };
  } catch (e) { return { ok: false, error: e.message }; }
}
r.post('/api/orders', async (req, res) => { const r2 = await placeOrder(req, req.body); res.status(r2.ok ? 200 : 400).json(r2); });
r.placeOrder = placeOrder;
// Mua nhanh: "Bạn đã từng mua tại shop?" – theo SĐT chỉ trả tên gọi (chữ cuối), tỉnh, phường/xã; KHÔNG trả họ tên đầy đủ / số nhà (tránh lộ thông tin khách)
const lookHits = new Map();
r.get('/api/khach-cu', (req, res) => {
  const k = req.ip, now = Date.now(), h = (lookHits.get(k) || []).filter(t => now - t < 600e3); h.push(now); lookHits.set(k, h);
  if (h.length > 20) return res.status(429).json({ found: false, error: 'Bạn thử lại sau ít phút nhé' });
  const phone = String(req.query.phone || '').replace(/\D/g, '');
  if (!/^0\d{9}$/.test(phone)) return res.json({ found: false });
  const o = get('SELECT name, province, address FROM orders WHERE phone = ? ORDER BY id DESC LIMIT 1', phone);
  if (!o) return res.json({ found: false });
  const ward = (String(o.address).split(',').map(x => x.trim()).reverse().find(x => /^(Phường|Xã|Đặc khu|Thị trấn)\s/i.test(x))) || '';
  res.json({ found: true, callName: String(o.name || '').trim().split(/\s+/).pop(), province: o.province || '', ward });
});

r.get('/api/search', (req, res) => {
  const items = shop.listProducts({ q: String(req.query.q || '').slice(0, 60), per: 6 }).items;
  res.json(items.map(p => ({ name: p.name, slug: p.slug, image: p.image, price: p.minPrice })));
});

// Xem / tra cứu đơn hàng: cần đúng mã + SĐT (hoặc là chủ tài khoản)
function findOrder(code, phone, customer) {
  const o = get('SELECT * FROM orders WHERE code = ?', String(code || '').trim().toUpperCase());
  if (!o) return null;
  if (cleanPhone(phone) === o.phone || (customer && customer.id === o.customer_id)) return o;
  return null;
}
function orderView(o) {
  return { o, items: all('SELECT * FROM order_items WHERE order_id = ?', o.id), logs: all('SELECT * FROM order_logs WHERE order_id = ? ORDER BY id', o.id) };
}
const HQ_CSS = ['/css/hop-qua.css?v=1'], HQ_JS = ['/js/hop-qua.js?v=1'];
const khoiQua = o => require('./hop-qua').khoi(o).catch(e => { console.error('[hop-qua]', e.message); return null; }); // lỗi trò chơi không được làm hỏng trang đơn
r.post('/don-hang/:code/mo-qua', async (req, res) => {
  const o = findOrder(req.params.code, req.body.sdt, req.customer);
  const hq = o && await require('./hop-qua').mo(o, req.body.hop).catch(e => { console.error('[hop-qua]', e.message); return null; });
  if (!hq) return res.status(400).json({ ok: false, error: 'Chưa mở được hộp quà, bạn tải lại trang rồi thử lại nhé' });
  res.render('partials/hop-qua', { hq }, (e, html) => (e ? res.status(500).json({ ok: false, error: 'Bạn tải lại trang để xem quà nhé' }) : res.json({ ok: true, html })));
});
r.get('/don-hang/:code', async (req, res, next) => {
  const o = findOrder(req.params.code, req.query.sdt || parseCookies(req).dh_sdt, req.customer); if (!o) return next();
  const v = orderView(o), justPlaced = req.query.moi === '1';
  // Trang vừa đặt xong: mã quảng cáo chạy nên trình duyệt bỏ ?sdt= khỏi địa chỉ (partials/pixel) → cookie này để tải lại trang vẫn xem được đơn
  if (req.query.sdt) res.cookie('dh_sdt', o.phone, { httpOnly: true, sameSite: 'lax', path: '/don-hang/' + o.code, maxAge: 7 * 864e5 });
  res.set('Referrer-Policy', 'origin'); // trang sau không thấy SĐT trong địa chỉ trang trước
  const px = justPlaced ? [['Purchase', { value: o.total, currency: 'VND', content_type: 'product', content_ids: v.items.map(i => String(i.product_id)), num_items: v.items.reduce((s, i) => s + i.qty, 0) }, o.code]] : [];
  res.render('order', { title: 'Đơn hàng ' + o.code, noindex: true, ...v, justPlaced, px, khongAds: !justPlaced, hq: await khoiQua(o), extraCss: HQ_CSS, extraJs: HQ_JS });
});
r.get('/tra-cuu-don', async (req, res) => {
  let o = null, err = '';
  if (req.query.ma) { o = findOrder(req.query.ma, req.query.sdt, req.customer); if (!o) err = 'Không tìm thấy đơn hàng với mã và số điện thoại này.'; }
  res.set('Referrer-Policy', 'origin');
  res.render('track', { khongAds: true, title: 'Tra cứu đơn hàng', err, ...(o ? { ...orderView(o), hq: await khoiQua(o) } : {}), extraCss: HQ_CSS, extraJs: HQ_JS });
});

// Tài khoản khách
r.get('/dang-nhap', (req, res) => res.render('auth', { title: 'Đăng nhập', mode: 'login', err: '', back: req.query.back || '/tai-khoan', noindex: true }));
r.get('/dang-ky', (req, res) => res.render('auth', { title: 'Đăng ký', mode: 'register', err: '', back: req.query.back || '/tai-khoan', noindex: true }));
const safeBack = b => (/^\/[^/\\]/.test(b || '') ? b : '/tai-khoan');
r.post('/dang-nhap', (req, res) => {
  const phone = cleanPhone(req.body.phone), back = safeBack(req.body.back);
  if (tooMany(req.ip)) return res.render('auth', { title: 'Đăng nhập', mode: 'login', err: 'Bạn thử sai quá nhiều lần, vui lòng đợi 15 phút.', back, noindex: true });
  const c = get('SELECT * FROM customers WHERE phone = ?', phone);
  if (!c || !checkPassword(req.body.password, c.password)) { addFail(req.ip); return res.render('auth', { title: 'Đăng nhập', mode: 'login', err: 'Số điện thoại hoặc mật khẩu không đúng', back, noindex: true }); }
  clearFail(req.ip); setSession(res, 'cus', c.id);
  require('./tich-diem').afterLogin({ phone: c.phone }).catch(() => {}); // gói 07: tự điểm danh (khi chương trình bật)
  res.redirect(back);
});
r.post('/dang-ky', (req, res) => {
  const phone = cleanPhone(req.body.phone), name = String(req.body.name || '').trim().slice(0, 100), back = safeBack(req.body.back);
  const fail = err => res.render('auth', { title: 'Đăng ký', mode: 'register', err, back, noindex: true });
  if (!name) return fail('Vui lòng nhập họ tên');
  if (!phoneOk(phone)) return fail('Số điện thoại chưa đúng (10 số, bắt đầu bằng 0)');
  if (String(req.body.password || '').length < 6) return fail('Mật khẩu tối thiểu 6 ký tự');
  const c = get('SELECT * FROM customers WHERE phone = ?', phone);
  if (c && c.password) return fail('Số điện thoại đã có tài khoản, vui lòng đăng nhập');
  // Khách đã từng đặt hàng (chưa có mật khẩu) → nhận lại lịch sử đơn
  const id = c ? (update('customers', c.id, { name, password: hashPassword(req.body.password) }), c.id) : insert('customers', { name, phone, email: String(req.body.email || '').slice(0, 100), password: hashPassword(req.body.password) });
  setSession(res, 'cus', id);
  Promise.resolve(require('./tich-diem').afterSignup({ phone }, req.body.ref)).catch(() => {}); // gói 07: mã giới thiệu
  res.redirect(back);
});
r.get('/dang-xuat', (req, res) => { res.clearCookie('cus'); res.redirect('/'); });

r.get('/tai-khoan', (req, res) => {
  if (!req.customer) return res.redirect('/dang-nhap?back=/tai-khoan');
  const orders = all('SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC', req.customer.id);
  res.render('account', { title: 'Tài khoản của tôi', orders, provinces: PROVINCES, saved: req.query.ok === '1', noindex: true, extraCss: ['/hang-qua/assets/hang-qua.css?v=1'], extraJs: ['/hang-qua/assets/hang-qua.js?v=1'] });
});
r.post('/tai-khoan', (req, res) => {
  if (!req.customer) return res.redirect('/dang-nhap');
  const b = req.body, data = { name: String(b.name || '').slice(0, 100), email: String(b.email || '').slice(0, 100), address: String(b.address || '').slice(0, 300), province: String(b.province || '').slice(0, 100) };
  if (b.password && String(b.password).length >= 6) data.password = hashPassword(b.password);
  update('customers', req.customer.id, data);
  res.redirect('/tai-khoan?ok=1');
});

// Trang nội dung + liên hệ
r.get('/trang/:slug', (req, res, next) => {
  const page = get('SELECT * FROM pages WHERE slug = ?', req.params.slug); if (!page) return next();
  page.content = fill(page.content, res.locals.site);
  res.render('page', { title: page.title, page, contactForm: page.slug === 'lien-he', sent: req.query.sent === '1' });
});
r.post('/lien-he', (req, res) => {
  const b = req.body;
  if (b.name && b.message && !b.website) insert('contacts', { name: String(b.name).slice(0, 100), phone: cleanPhone(b.phone).slice(0, 15), email: String(b.email || '').slice(0, 100), message: String(b.message).slice(0, 2000) });
  res.redirect('/trang/lien-he?sent=1');
});

// SEO
r.get('/doi-tac', (req, res) => res.render('doi-tac', { title: 'Đối tác bán hàng', desc: `Trở thành đối tác ${res.locals.site.name}: chia sẻ link sản phẩm, nhận hoa hồng cho mỗi đơn giao thành công.` }));
r.get('/do-chi-so', (req, res) => res.render('do-chi-so', { title: 'Đo chỉ số cho bé và bố mẹ – chuẩn WHO', desc: 'Đo chiều cao, cân nặng, BMI của bé 0–19 tuổi theo chuẩn WHO và BMI, cân nặng nên có, calo mỗi ngày cho bố mẹ. Miễn phí, kết quả hiện ngay.' }));
r.get('/robots.txt', (req, res) => res.type('text').send(`User-agent: *\nDisallow: /admin\nDisallow: /gio-hang\nDisallow: /thanh-toan\nDisallow: /tai-khoan\nSitemap: ${res.locals.baseUrl}/sitemap.xml\n`));
const LANDING = ['mien-ga', 'bo-3', 'd3k2', 'gac-huou-non', 'hexacare', 'lotte', 'mabelle', 'vang-sua-canxi']; // landing có mã trang trên máy chủ mới đưa vào sơ đồ
r.get('/sitemap.xml', async (req, res) => {
  const b = res.locals.baseUrl;
  const ev = (await require('./khuyen-mai').sitemap()).map(e => e.loc.replace(/^https?:\/\/[^/]+/, ''));
  const urls = ['/', '/san-pham', '/do-chi-so', '/doi-tac', ...res.locals.cats.map(c => '/danh-muc/' + c.slug), ...all('SELECT slug FROM products WHERE active = 1').map(p => '/san-pham/' + p.slug), ...res.locals.footerPages.map(p => '/trang/' + p.slug), ...ev, ...(require('./tet-duong').dangMo() ? ['/tet-duong-lich'] : []), ...LANDING.filter(x => fs.existsSync(path.join(__dirname, '..', 'landing', x, 'index.html'))).map(x => `/${x}/`), ...[require('./su-kien-1212')].filter(s => Date.now() <= s.END_CN).map(s => s.URL_CN)]; // trang Tháng mua sắm: hết hạn thì bỏ khỏi sitemap
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map(u => `<url><loc>${b}${u}</loc></url>`).join('')}</urlset>`;
  res.type('application/xml').send((await (await require('./noi-dung')).sitemap({ existingXml: xml })).xml); // + bài Cẩm nang (gói 12)
});

module.exports = r;
module.exports.placeOrder = placeOrder;
