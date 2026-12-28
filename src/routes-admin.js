// Trang quản trị
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const { all, get, run, insert, update, settings, saveSettings } = require('./db');
const { int, slugify, searchText, cleanPhone, hashPassword, checkPassword, setSession, readSession, tooMany, addFail, clearFail } = require('./util');
const shop = require('./shop');

const r = express.Router();
const UP = path.join(__dirname, '..', 'public', 'uploads');

// Upload ảnh: chỉ nhận jpg/png/webp/gif/svg, tối đa 8MB
const upload = multer({
  storage: multer.diskStorage({
    destination: UP,
    filename: (req, f, cb) => cb(null, Date.now().toString(36) + crypto.randomBytes(3).toString('hex') + (path.extname(f.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.jpg')),
  }),
  limits: { fileSize: 40 * 1024 * 1024 },
  // Ảnh: jpg/png/webp/gif/svg/ico. Giấy tờ sản phẩm (ô docfiles): thêm PDF, Word
  fileFilter: (req, f, cb) => cb(null, /^image\/(jpeg|png|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon)$/.test(f.mimetype)
    || (f.fieldname === 'docfiles' && /^application\/(pdf|msword|vnd\.openxmlformats-officedocument\.wordprocessingml\.document)$/.test(f.mimetype))),
});
const saveMedia = files => (files || []).map(f => { const url = '/uploads/' + f.filename; insert('media', { url, name: f.originalname.slice(0, 120), size: f.size }); return url; });

// Phân quyền: admin = toàn quyền; staff = bán hàng (không cài đặt, tài khoản, nội dung web)
// Vai trò & quyền, nhật ký, đăng nhập 2 lớp (src/bao-mat.js)
const bm = require('./bao-mat');
const can = (u, area) => !!u && bm.canRole(u.role, area);

r.use((req, res, next) => {
  res.locals.layout = 'admin';
  const id = readSession(req, 'adm');
  req.user = res.locals.user = id ? get('SELECT id, username, name, role FROM users WHERE id = ? AND active = 1', id) : null;
  res.locals.can = area => can(req.user, area);
  res.locals.roleName = req.user ? (bm.ROLES[req.user.role] || {}).name || req.user.role : '';
  res.locals.newOrders = req.user ? get("SELECT COUNT(*) n FROM orders WHERE status = 'pending'").n : 0;
  res.set('X-Robots-Tag', 'noindex');
  next();
});
const LOG_AREA = { products: 'Sản phẩm', orders: 'Đơn hàng', customers: 'Khách hàng', categories: 'Danh mục', banners: 'Banner', pages: 'Trang nội dung',
  media: 'Thư viện ảnh', settings: 'Cài đặt', users: 'Tài khoản', pixel: 'Cấu hình Ads', crm: 'Kết nối CRM', contacts: 'Tin nhắn', profile: 'Bảo mật', 'bao-mat': 'Bảo mật' };
const LOG_ACT = { save: 'Lưu', delete: 'Xoá', toggle: 'Ẩn / hiện', quick: 'Sửa nhanh giá, tồn kho', copy: 'Nhân bản', status: 'Đổi trạng thái', info: 'Sửa thông tin giao hàng',
  key: 'Tạo khoá API', off: 'Đóng / tắt', webhook: 'Lưu webhook', secret: 'Đổi mã ký', test: 'Gửi thử', add: 'Thêm', upload: 'Tải ảnh lên' };
r.use((req, res, next) => {
  if (req.method !== 'POST' || !req.user) return next();
  res.on('finish', () => {
    if (res.statusCode >= 400 || /[?&]ok=[^&]*(kh%C3%B4ng|thi%E1%BA%BFu|sai|l%E1%BB%97i)/i.test(res.get('location') || '')) return; // bỏ qua lỗi
    const seg = req.path.split('/').filter(Boolean), area = LOG_AREA[seg[0]] || seg[0], last = seg[seg.length - 1];
    const b = req.body || {}, id = seg.find(x => /^\d+$/.test(x)) || b.id || '';
    const o = seg[0] === 'orders' && id ? get('SELECT code FROM orders WHERE id = ?', id) : null;
    const detail = [o ? 'Đơn ' + o.code : id ? '#' + id : '', b.status ? '→ ' + (shop.STATUS[b.status] || b.status) : '', b.name || b.username || (seg.includes('2fa') ? '' : b.code) || b.title || ''].filter(Boolean).join(' ');
    bm.log(req, area, (LOG_ACT[last] || LOG_ACT[seg[1]] || 'Cập nhật') + (seg[0] === 'settings' ? ' cài đặt cửa hàng' : ''), detail);
  });
  next();
});
const need = area => (req, res, next) => {
  if (!req.user) return res.redirect('/admin/login');
  if (!can(req.user, area)) return res.status(403).render('admin/denied', { title: 'Không có quyền' });
  next();
};
// Xuất file CSV mở bằng Excel (có BOM để giữ tiếng Việt, chặn chèn công thức)
const csv = (res, name, head, rows) => {
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"` });
  res.send('\uFEFF' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n'));
};
const flash = (res, url, msg) => res.redirect(url + (url.includes('?') ? '&' : '?') + 'ok=' + encodeURIComponent(msg));

// Đăng nhập
r.get('/login', (req, res) => res.render('admin/login', { err: '', step2: false }));
r.post('/login', (req, res) => {
  if (tooMany(req.ip)) return res.render('admin/login', { err: 'Sai quá nhiều lần, vui lòng đợi 15 phút.', step2: false });
  // Bước 2: mã 6 số từ ứng dụng xác thực
  if (req.body.code !== undefined) {
    const uid = readSession(req, 'adm2'), u = uid && get('SELECT * FROM users WHERE id = ? AND active = 1', uid), t = uid && get('SELECT secret FROM admin_2fa WHERE user_id = ?', uid);
    if (!u || !t) return res.render('admin/login', { err: 'Phiên đăng nhập hết hạn, đăng nhập lại', step2: false });
    if (!bm.checkTotp(t.secret, req.body.code)) { addFail(req.ip); bm.log(req, 'Bảo mật', 'Sai mã đăng nhập 2 lớp', '', u.username); return res.render('admin/login', { err: 'Mã không đúng hoặc đã hết hạn', step2: true }); }
    clearFail(req.ip); res.clearCookie('adm2'); setSession(res, 'adm', u.id, 7); bm.log(req, 'Bảo mật', 'Đăng nhập (2 lớp)', '', u.username); return res.redirect('/admin');
  }
  const u = get('SELECT * FROM users WHERE username = ? AND active = 1', String(req.body.username || '').trim());
  if (!u || !checkPassword(req.body.password, u.password)) { addFail(req.ip); bm.log(req, 'Bảo mật', 'Đăng nhập sai', 'Tài khoản: ' + String(req.body.username || '').slice(0, 40), ''); return res.render('admin/login', { err: 'Sai tài khoản hoặc mật khẩu', step2: false }); }
  if (get('SELECT 1 FROM admin_2fa WHERE user_id = ?', u.id)) { setSession(res, 'adm2', u.id, 5 / 1440); return res.render('admin/login', { err: '', step2: true }); }
  clearFail(req.ip); setSession(res, 'adm', u.id, 7); bm.log(req, 'Bảo mật', 'Đăng nhập', '', u.username); res.redirect('/admin');
});
r.get('/logout', (req, res) => { if (req.user) bm.log(req, 'Bảo mật', 'Đăng xuất'); res.clearCookie('adm'); res.redirect('/admin/login'); });

// Dashboard
// Tổng quan: số liệu theo kỳ do public/js/admin-tong-quan.js tải từ gói Báo cáo; ở đây chỉ trạng thái đơn + đơn mới nhất
r.get('/', need('dashboard'), (req, res) => {
  res.render('admin/dashboard', {
    title: 'Tổng quan',
    byStatus: all('SELECT status, COUNT(*) n FROM orders GROUP BY status'),
    recent: all('SELECT * FROM orders ORDER BY id DESC LIMIT 8'),
  });
});

// ===== Sản phẩm =====
function productList(req) {
  const q = String(req.query.q || ''), cat = int(req.query.cat), st = req.query.st || '';
  const w = ['1'], a = [];
  if (q) { w.push('(p.search LIKE ? OR p.sku LIKE ? OR p.slug LIKE ?)'); a.push('%' + searchText(q) + '%', '%' + q + '%', '%' + q + '%'); }
  if (cat) { w.push('p.category_id = ?'); a.push(cat); }
  if (st === 'on') w.push('p.active = 1'); if (st === 'off') w.push('p.active = 0'); if (st === 'low') w.push('p.stock <= 5'); if (st === 'out') w.push('p.stock <= 0');
  const items = all(`SELECT p.*, c.name cat_name FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE ${w.join(' AND ')} ORDER BY p.priority DESC, p.id DESC`, ...a).map(shop.prep);
  return { q, cat, st, items };
}
const MOI_TRANG = 10; // số sản phẩm / đơn hàng mỗi trang ở danh sách quản trị (file Excel vẫn xuất đủ)
r.get('/products', need('products'), (req, res) => {
  const ds = productList(req), total = ds.items.length, pages = Math.max(1, Math.ceil(total / MOI_TRANG));
  const page = Math.min(pages, Math.max(1, int(req.query.page, 1)));
  res.render('admin/products', { title: 'Sản phẩm', cats: all('SELECT * FROM categories ORDER BY sort'), ...ds, items: ds.items.slice((page - 1) * MOI_TRANG, page * MOI_TRANG), total, page, pages, per: MOI_TRANG });
});
r.get('/products/export', need('products'), (req, res) => csv(res, 'san-pham',
  ['ID', 'Mã SKU', 'Tên sản phẩm', 'Danh mục', 'Giá bán', 'Giá gốc', 'Tồn kho', 'Đã bán trên web', 'Đã bán ngoài web', 'Phân loại', 'Hiển thị', 'Đường dẫn'],
  productList(req).items.map(p => [p.id, p.sku, p.name, p.cat_name, p.price, p.old_price, p.stock, p.sold, p.sold_ngoai, p.variants.map(v => `${v.label}: ${v.price}`).join(' | '), p.active ? 'Có' : 'Ẩn', '/san-pham/' + p.slug])));
r.post('/products/:id/copy', need('products'), (req, res) => {
  const p = get('SELECT * FROM products WHERE id = ?', int(req.params.id)); if (!p) return flash(res, '/admin/products', 'Không thấy sản phẩm');
  let slug = p.slug + '-ban-sao', i = 2; while (get('SELECT 1 FROM products WHERE slug = ?', slug)) slug = p.slug + '-ban-sao-' + i++;
  const { id, created_at, updated_at, ...rest } = p;
  const nid = insert('products', { ...rest, name: p.name + ' (bản sao)', slug, sku: '', sold: 0, sold_ngoai: 0, active: 0, priority: 0 });
  flash(res, '/admin/products/' + nid, 'Đã nhân bản – bản sao đang ẩn, sửa xong bật "Hiển thị trên web"');
});
r.get('/products/new', need('products'), (req, res) => res.render('admin/product-form', { title: 'Thêm sản phẩm', p: { images: [], variants: [], active: 1, stock: 100, rating: 5 }, cats: all('SELECT * FROM categories ORDER BY sort') }));
r.get('/products/:id', need('products'), (req, res, next) => {
  const p = shop.prep(get('SELECT * FROM products WHERE id = ?', req.params.id)); if (!p) return next();
  res.render('admin/product-form', { title: 'Sửa sản phẩm', p, cats: all('SELECT * FROM categories ORDER BY sort') });
});
const soBan = x => Math.min(9999999, Math.max(0, int(x)));
r.post('/products/save', need('products'), upload.fields([{ name: 'files', maxCount: 20 }, { name: 'docfiles', maxCount: 20 }]), (req, res) => {
  const b = req.body, id = int(b.id);
  // Ảnh phân loại / ảnh bìa: chỉ nhận đường dẫn nội bộ /uploads/…, /img/…
  const vImg = (u) => { const s = String(u || '').trim().replace(/\?v=\d+$/, ''); return /^\/(uploads|img)\/[^\s"'<>?#]+$/.test(s) ? s : ''; };
  // Ảnh bìa riêng (18/12/2026): lưu ở cột cover và đứng đầu danh sách ảnh → thẻ sản phẩm, ảnh lớn, chia sẻ, CRM… đều lấy ảnh bìa
  const cover = vImg(b.cover);
  const images = [].concat(b.images || []).filter(Boolean).map(u => u.replace(/\?v=\d+$/, '')).concat(saveMedia(req.files.files)).filter(u => u !== cover);
  if (cover) images.unshift(cover);
  // Giấy tờ: giữ các dòng cũ (đổi tên được), thêm file mới (tên lấy theo tên file)
  const titles = [].concat(b.doc_title || []);
  const docs = [].concat(b.doc_url || []).map((url, i) => ({ title: String(titles[i] || '').trim() || 'Giấy tờ', url })).filter(d => d.url)
    .concat((req.files.docfiles || []).map(f => ({ title: f.originalname.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '), url: '/uploads/' + f.filename })));
  const variants = [].concat(b.v_label || []).map((label, i) => {
    const v = { label: String(label).trim(), price: int([].concat(b.v_price)[i]), old_price: int([].concat(b.v_old)[i]) };
    const image = vImg([].concat(b.v_img || [])[i]); if (image) v.image = image;
    if ([].concat(b.v_oos || [])[i] === '1') v.oos = true; // màu / loại này tạm hết
    return v;
  }).filter(v => v.label && v.price > 0);
  let slug = slugify(b.slug || b.name);
  if (get('SELECT 1 FROM products WHERE slug = ? AND id != ?', slug, id)) slug += '-' + Date.now().toString(36).slice(-4);
  const data = {
    name: String(b.name || '').trim() || 'Sản phẩm mới', slug, category_id: int(b.category_id) || null, brand: b.brand || '', sku: b.sku || '',
    price: variants[0] ? variants[0].price : int(b.price), old_price: variants[0] ? variants[0].old_price : int(b.old_price),
    stock: int(b.stock), sold_ngoai: soBan(b.sold_ngoai), rating: Math.min(5, Math.max(0, parseFloat(b.rating) || 5)),
    short_desc: b.short_desc || '', description: b.description || '', usage: b.usage || '', highlights: b.highlights || '',
    images: JSON.stringify(images), cover, variants: JSON.stringify(variants), unit: b.unit || '', origin: b.origin || '',
    responsible: b.responsible || '', ages: b.ages || '', needs: b.needs || '', expiry: b.expiry || '', docs: JSON.stringify(docs),
    featured: b.featured ? 1 : 0, tpcn: b.tpcn ? 1 : 0, preorder: b.preorder ? 1 : 0, khong_uu_dai: b.khong_uu_dai ? 1 : 0, priority: int(b.priority), active: b.active ? 1 : 0, seo_title: b.seo_title || '', seo_desc: b.seo_desc || '',
  };
  data.search = searchText(data.name, data.short_desc, data.brand, data.sku);
  if (id) { update('products', id, { ...data, updated_at: new Date().toLocaleString('sv-SE') }); return flash(res, '/admin/products/' + id, 'Đã lưu sản phẩm'); }
  flash(res, '/admin/products/' + insert('products', data), 'Đã thêm sản phẩm');
});
r.post('/products/:id/toggle', need('products'), (req, res) => { run('UPDATE products SET active = 1 - active WHERE id = ?', req.params.id); res.redirect('back'); });
// Lượt bán ngoài web (theo sổ giấy của shop) – không đụng số đơn web
r.post('/products/:id/da-ban', need('products'), (req, res) => {
  const p = get('SELECT sold FROM products WHERE id = ?', int(req.params.id)); if (!p) return res.status(404).json({ ok: false });
  const ngoai = soBan(req.body.so);
  update('products', int(req.params.id), { sold_ngoai: ngoai });
  res.json({ ok: true, web: p.sold, ngoai, tong: p.sold + ngoai });
});
r.post('/products/:id/quick', need('products'), (req, res) => {
  update('products', req.params.id, { price: int(req.body.price), stock: int(req.body.stock) });
  const back = (String(req.get('referer') || '').match(/\/admin\/products(\?[^#]*)?$/) || ['/admin/products'])[0].replace(/[?&]ok=[^&]*/, ''); // ở lại đúng trang / bộ lọc đang xem
  flash(res, back, 'Đã cập nhật giá / tồn kho');
});
r.post('/products/:id/delete', need('products'), (req, res) => { run('DELETE FROM products WHERE id = ?', req.params.id); flash(res, '/admin/products', 'Đã xoá sản phẩm'); });

// ===== Danh mục =====
r.get('/categories', need('categories'), (req, res) => res.render('admin/categories', {
  title: 'Danh mục', items: all('SELECT c.*, (SELECT COUNT(*) FROM products WHERE category_id = c.id) n FROM categories c ORDER BY sort, id'),
  edit: req.query.edit ? get('SELECT * FROM categories WHERE id = ?', req.query.edit) : null,
}));
r.post('/categories/save', need('categories'), upload.single('file'), (req, res) => {
  const b = req.body, id = int(b.id);
  let slug = slugify(b.slug || b.name);
  if (get('SELECT 1 FROM categories WHERE slug = ? AND id != ?', slug, id)) slug += '-' + Date.now().toString(36).slice(-3);
  const data = { name: b.name || 'Danh mục', slug, icon: b.icon || '', description: b.description || '', sort: int(b.sort), tpcn: b.tpcn ? 1 : 0, active: b.active ? 1 : 0, image: req.file ? saveMedia([req.file])[0] : (b.image || '') };
  id ? update('categories', id, data) : insert('categories', data);
  flash(res, '/admin/categories', 'Đã lưu danh mục');
});
r.post('/categories/:id/delete', need('categories'), (req, res) => { run('DELETE FROM categories WHERE id = ?', req.params.id); flash(res, '/admin/categories', 'Đã xoá danh mục'); });

// ===== Đơn hàng =====
function orderFilter(req) {
  const q = String(req.query.q || '').trim(), st = req.query.st || '', days = req.query.days === undefined ? 30 : int(req.query.days);
  const w = ['1'], a = [];
  if (days) { w.push("created_at >= datetime('now','localtime', ?)"); a.push(`-${days} days`); }
  const kw = [...w], ka = [...a]; // điều kiện kỳ (cho thẻ số liệu)
  if (q) { w.push('(code LIKE ? OR phone LIKE ? OR name LIKE ?)'); a.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (st) { w.push('status = ?'); a.push(st); }
  const ma = String(req.query.ma || '').trim().slice(0, 40); // đơn đã dùng 1 mã giảm giá (nút "Đơn hàng" ở Mã giảm giá)
  if (ma) { w.push('UPPER(coupon) = UPPER(?)'); a.push(ma); }
  return { q, st, ma, days, where: w.join(' AND '), a, kwhere: kw.join(' AND '), ka };
}
r.get('/don/:code', need('orders'), (req, res, next) => { const o = get('SELECT id FROM orders WHERE code = ?', String(req.params.code).toUpperCase()); o ? res.redirect('/admin/orders/' + o.id) : next(); });
r.get('/orders/export', need('orders'), (req, res) => {
  const f = orderFilter(req);
  const rows = all(`SELECT o.*, (SELECT GROUP_CONCAT(name || CASE WHEN variant != '' THEN ' – ' || variant ELSE '' END || ' x' || qty, ' | ') FROM order_items WHERE order_id = o.id) items FROM orders o WHERE ${f.where} ORDER BY id DESC`, ...f.a);
  csv(res, 'don-hang', ['Mã đơn', 'Thời gian', 'Khách hàng', 'SĐT', 'Tỉnh', 'Địa chỉ', 'Sản phẩm', 'Tạm tính', 'Giảm giá', 'Mã giảm', 'Phí ship', 'Tổng tiền', 'Thanh toán', 'Trạng thái', 'Ghi chú khách', 'Ghi chú nội bộ'],
    rows.map(o => [o.code, o.created_at, o.name, o.phone, o.province, o.address, o.items, o.subtotal, o.discount, o.coupon, o.shipping, o.total, o.payment, shop.STATUS[o.status], o.note, o.admin_note]));
});
r.get('/orders', need('orders'), (req, res) => {
  const { q, st, ma, days, where, a, kwhere, ka } = orderFilter(req);
  const total = get(`SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE ${where}`, ...a);
  const per = MOI_TRANG, pages = Math.max(1, Math.ceil(total.n / per)), page = Math.min(pages, Math.max(1, int(req.query.page, 1)));
  const stats = get(`SELECT COUNT(*) n, COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total END), 0) revenue,
    SUM(status = 'pending') pending, SUM(status = 'shipping') shipping, SUM(status = 'done') done, SUM(status = 'cancelled') cancelled FROM orders WHERE ${kwhere}`, ...ka);
  const w = where; // giữ tên biến cũ cho truy vấn dưới
  res.render('admin/orders', {
    title: 'Đơn hàng', q, st, ma, days, stats, page, pages, per, total,
    items: all(`SELECT o.*, (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) qty FROM orders o WHERE ${w} ORDER BY id DESC LIMIT ? OFFSET ?`, ...a, per, (page - 1) * per),
    counts: all('SELECT status, COUNT(*) n FROM orders GROUP BY status'),
  });
});
r.get('/orders/:id', need('orders'), (req, res, next) => {
  const o = get('SELECT * FROM orders WHERE id = ?', req.params.id); if (!o) return next();
  res.render('admin/order', { transfer: o.payment === 'bank' ? require('../modules/mua-nhanh/server/index.js').transferInfo({ name: o.name, code: o.code }) : '',
    title: 'Đơn ' + o.code, o, items: all('SELECT * FROM order_items WHERE order_id = ?', o.id), logs: all('SELECT * FROM order_logs WHERE order_id = ? ORDER BY id DESC', o.id),
    history: get('SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE customer_id = ? AND status != ?', o.customer_id, 'cancelled'),
    print: req.query.print === '1',
  });
});
r.post('/orders/:id/status', need('orders'), (req, res) => {
  const back = req.query.back === 'list' ? (String(req.get('referer') || '').match(/\/admin\/orders(\?[^#]*)?$/) || ['/admin/orders'])[0].replace(/[?&]ok=[^&]*/, '') : '/admin/orders/' + req.params.id;
  try { shop.setOrderStatus(int(req.params.id), req.body.status, String(req.body.note || '').slice(0, 500), req.user.name || req.user.username); }
  catch (e) { return flash(res, back, e.message); }
  flash(res, back, 'Đã cập nhật đơn hàng');
});
r.post('/orders/:id/info', need('orders'), (req, res) => {
  const b = req.body;
  update('orders', int(req.params.id), { name: b.name || '', phone: cleanPhone(b.phone), address: b.address || '', province: b.province || '', admin_note: b.admin_note || '' });
  run("UPDATE orders SET updated_at = datetime('now','localtime') WHERE id = ?", int(req.params.id));
  const o = get('SELECT code FROM orders WHERE id = ?', int(req.params.id)); if (o) crm.notify('order.updated', o.code);
  flash(res, '/admin/orders/' + req.params.id, 'Đã lưu thông tin giao hàng');
});
r.post('/orders/:id/delete', need('orders'), (req, res) => {
  const o = get('SELECT status, code FROM orders WHERE id = ?', req.params.id);
  if (o && o.status !== 'cancelled') shop.setOrderStatus(int(req.params.id), 'cancelled', 'Xoá đơn', req.user.username); // hoàn kho trước khi xoá
  run('DELETE FROM orders WHERE id = ?', req.params.id);
  if (o) crm.notify('order.deleted', o.code);
  flash(res, '/admin/orders', 'Đã xoá đơn hàng');
});

// ===== Khách hàng =====
r.get('/customers', need('customers'), (req, res) => {
  const q = String(req.query.q || '').trim();
  const items = all(`SELECT c.*, COUNT(o.id) orders, COALESCE(SUM(CASE WHEN o.status != 'cancelled' THEN o.total END),0) spent, MAX(o.created_at) last
    FROM customers c LEFT JOIN orders o ON o.customer_id = c.id WHERE c.phone LIKE ? OR c.name LIKE ? GROUP BY c.id ORDER BY spent DESC, c.id DESC LIMIT 500`, `%${q}%`, `%${q}%`);
  res.render('admin/customers', { title: 'Khách hàng', items, q });
});
r.get('/customers/:id', need('customers'), (req, res, next) => {
  const c = get('SELECT * FROM customers WHERE id = ?', req.params.id); if (!c) return next();
  res.render('admin/customer', { title: c.name || c.phone, c, orders: all('SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC', c.id), provinces: require('./provinces.json') });
});
r.post('/customers/:id', need('customers'), (req, res) => {
  const b = req.body;
  update('customers', int(req.params.id), { name: b.name || '', email: b.email || '', address: b.address || '', province: b.province || '', note: b.note || '' });
  flash(res, '/admin/customers/' + req.params.id, 'Đã lưu khách hàng');
});
r.post('/customers/:id/delete', need('customers'), (req, res) => { run('DELETE FROM customers WHERE id = ?', req.params.id); flash(res, '/admin/customers', 'Đã xoá khách hàng'); });

// ===== Banner =====
r.get('/banners', need('banners'), (req, res) => res.render('admin/banners', { title: 'Banner', items: all('SELECT * FROM banners ORDER BY position, sort, id'), edit: req.query.edit ? get('SELECT * FROM banners WHERE id = ?', req.query.edit) : null }));
r.post('/banners/save', need('banners'), upload.single('file'), (req, res) => {
  const b = req.body, id = int(b.id);
  const data = { title: b.title || '', subtitle: b.subtitle || '', link: b.link || '', button: b.button || '', color: b.color || '', den: /^\d{4}-\d{2}-\d{2}$/.test(b.den || '') ? b.den : '', position: b.position === 'side' ? 'side' : 'hero', sort: int(b.sort), active: b.active ? 1 : 0, image: req.file ? saveMedia([req.file])[0] : (b.image || '') };
  id ? update('banners', id, data) : insert('banners', data);
  flash(res, '/admin/banners', 'Đã lưu banner');
});
r.post('/banners/:id/delete', need('banners'), (req, res) => { run('DELETE FROM banners WHERE id = ?', req.params.id); flash(res, '/admin/banners', 'Đã xoá banner'); });

// ===== Trang nội dung =====
r.get('/pages', need('pages'), (req, res) => res.render('admin/pages', { title: 'Trang nội dung', items: all('SELECT * FROM pages ORDER BY sort, id') }));
r.get('/pages/:id', need('pages'), (req, res) => res.render('admin/page-form', { title: 'Sửa trang', pg: req.params.id === 'new' ? { in_footer: 1 } : get('SELECT * FROM pages WHERE id = ?', req.params.id) }));
r.post('/pages/save', need('pages'), (req, res) => {
  const b = req.body, id = int(b.id);
  let slug = slugify(b.slug || b.title);
  if (get('SELECT 1 FROM pages WHERE slug = ? AND id != ?', slug, id)) slug += '-2';
  const data = { title: b.title || 'Trang', slug, content: b.content || '', in_footer: b.in_footer ? 1 : 0, sort: int(b.sort), updated_at: new Date().toLocaleString('sv-SE') };
  id ? update('pages', id, data) : insert('pages', data);
  flash(res, '/admin/pages', 'Đã lưu trang');
});
r.post('/pages/:id/delete', need('pages'), (req, res) => { run('DELETE FROM pages WHERE id = ?', req.params.id); flash(res, '/admin/pages', 'Đã xoá trang'); });

// ===== Mã giảm giá =====
r.get('/coupons', (req, res) => res.redirect('/admin/ma-giam-gia')); // mã giảm giá nay ở Khuyến mãi (gói 09)

// ===== Thư viện ảnh =====
r.get('/media', need('media'), (req, res) => res.render('admin/media', { title: 'Thư viện ảnh', items: all('SELECT * FROM media ORDER BY id DESC'), pick: req.query.pick === '1' }));
r.get('/media.json', need('media'), (req, res) => res.json(all('SELECT id, url, name FROM media ORDER BY id DESC')));
r.post('/media/upload', need('media'), upload.array('files', 30), (req, res) => {
  const urls = saveMedia(req.files);
  if (req.query.json) return res.json({ urls });
  flash(res, '/admin/media', `Đã tải lên ${urls.length} ảnh`);
});
r.post('/media/:id/delete', need('media'), (req, res) => {
  const m = get('SELECT * FROM media WHERE id = ?', req.params.id);
  if (m) { run('DELETE FROM media WHERE id = ?', m.id); if (m.url.startsWith('/uploads/')) fs.rm(path.join(UP, path.basename(m.url)), () => {}); }
  flash(res, '/admin/media', 'Đã xoá ảnh');
});

// ===== Liên hệ =====
r.get('/contacts', need('contacts'), (req, res) => res.render('admin/contacts', { title: 'Tin nhắn liên hệ', items: all('SELECT * FROM contacts ORDER BY done, id DESC LIMIT 300') }));
r.post('/contacts/:id/done', need('contacts'), (req, res) => { run('UPDATE contacts SET done = 1 - done WHERE id = ?', req.params.id); res.redirect('/admin/contacts'); });
r.post('/contacts/:id/delete', need('contacts'), (req, res) => { run('DELETE FROM contacts WHERE id = ?', req.params.id); res.redirect('/admin/contacts'); });

// ===== Cài đặt cửa hàng =====
const SETTING_KEYS = ['pay_bank_bin', 'pay_bank_account', 'pay_bank_holder', 'pay_bank_name', 'distributor', 'expiry_note', 'price_note', 'company', 'company_en', 'tax_code', 'license', 'representative', 'bct_link', 'name', 'slogan', 'hotline', 'email', 'address', 'hours', 'zalo', 'facebook', 'tiktok', 'youtube', 'instagram', 'topbar', 'primary', 'seo_title', 'seo_desc', 'flash_title', 'flash_end', 'food_title', 'food_img'];
r.get('/doi-tac', need('affiliate'), (req, res) => res.render('admin/doi-tac', { title: 'Đối tác (affiliate)' }));
// Trang quản trị của các gói rời: hiện trong khung admin chung (khung tải trang gốc với ?raw=1)
const EMBED = {
  '/mua-kem': ['affiliate', 'Mua kèm & tương tự'], '/loc-ship': ['affiliate', 'Phí ship & nhãn lọc'],
  '/danh-gia': ['orders', 'Đánh giá sản phẩm'], '/goi-lai': ['orders', 'Yêu cầu gọi lại'], '/chat': ['orders', 'Chat với khách'],
  '/khuyen-mai': ['coupons', 'Khuyến mãi'], '/bao-cao': ['dashboard', 'Báo cáo'], '/noi-dung': ['pages', 'Nội dung'], '/giao-dien': ['settings', 'Giao diện'], '/tich-diem': ['customers', 'Tích điểm'], '/bao-don': ['settings', 'Báo đơn mới'],
};
const KM_TABS = { '/flash-sale': ['flash', 'Flash Sale'], '/combo': ['combo', 'Combo'], '/qua-tang': ['gift', 'Quà tặng & hạng'], '/ma-giam-gia': ['coupon', 'Mã giảm giá'], '/su-kien': ['event', 'Trang sự kiện'] };
r.get(Object.keys(EMBED), (req, res, next) => {
  if (req.query.raw) return next(); // để router của gói trả trang gốc
  const [area, title] = EMBED[req.path];
  need(area)(req, res, () => res.render('admin/embed', { title, src: '/admin' + req.path + '?raw=1', hide: '' }));
});
r.get('/thong-ke', need('dashboard'), (req, res) => res.render('admin/embed', { title: 'Thống kê bán hàng', src: '/admin/bao-cao?raw=1#tong-quan', hide: '.bc-top,.bc-in>h1,#bcTabs a[href="#khach-hang"]{display:none!important}' }));
r.get('/thanh-vien', need('customers'), (req, res) => res.render('admin/embed', { title: 'Thành viên', src: '/admin/bao-cao?raw=1#khach-hang', hide: '.bc-top,.bc-in>h1,#bcTabs{display:none!important}' }));
const ND_TABS = { '/cam-nang-admin': ['bai', 'Nội dung (Cẩm nang)', 'pages'], '/menu': ['menu', 'Menu', 'pages'], '/seo': ['seo', 'SEO', 'pages'], '/anh-bia': ['bia', 'Ảnh bìa sản phẩm', 'products'] };
r.get(Object.keys(ND_TABS), (req, res) => {
  const [tab, title, area] = ND_TABS[req.path];
  const hide = tab === 'bai' ? '.nd-top__in,#ndTitle,#ndTabs a[href="#banner"],#ndTabs a[href="#menu"],#ndTabs a[href="#seo"],#ndTabs a[href="#bia"]{display:none!important} .nd-top{position:static!important;background:none!important;box-shadow:none!important}' : '.nd-top,#ndTitle{display:none!important}';
  need(area)(req, res, () => res.render('admin/embed', { title, src: '/admin/noi-dung?raw=1#' + tab, hide }));
});
const GD_TABS = { '/trinh-chinh-giao-dien': ['giao-dien', 'Trình chỉnh sửa giao diện'], '/giao-dien-ngay-le': ['le-hoi', 'Giao diện ngày lễ'], '/phien-ban': ['phien-ban', 'Phiên bản & xem thử'] };
r.get(Object.keys(GD_TABS), need('settings'), (req, res) => {
  const [tab, title] = GD_TABS[req.path];
  res.render('admin/embed', { title, src: '/admin/giao-dien?raw=1#' + tab, hide: 'body>header.top,nav.tabs{display:none!important}' });
});
r.get('/diem-danh-voucher', need('customers'), (req, res) => res.render('admin/embed', { title: 'Điểm danh & Voucher', src: '/admin/tich-diem?raw=1#diem-danh', hide: '.ta-top,.ta-in>h1,.ta-in>h1+p,#taTabs a[href="#gioi-thieu"],#taTabs a[href="#vi-diem"]{display:none!important}' }));
r.get('/gioi-thieu-diem', need('customers'), (req, res) => res.render('admin/embed', { title: 'Giới thiệu & điểm', src: '/admin/tich-diem?raw=1#gioi-thieu', hide: '.ta-top,.ta-in>h1,.ta-in>h1+p,#taTabs a[href="#diem-danh"]{display:none!important}' }));
r.get(Object.keys(KM_TABS), need('coupons'), (req, res) => {
  const [tab, title] = KM_TABS[req.path];
  res.render('admin/embed', { title, src: '/admin/khuyen-mai?raw=1#/' + tab, hide: '#kmTabs,#kmClock{display:none!important}' });
});

// CTKM Foods (src/ctkm.js) – bảng luật dạng "số:giá trị" để chủ shop tự sửa
const ctkm = require('./ctkm');
const pairs = s => String(s || '').split(/[,;\n]/).map(x => x.split(':').map(Number)).filter(([a, b]) => a > 0 && b >= 0).sort((a, b) => a[0] - b[0]);
r.get('/ctkm', need('coupons'), (req, res) => res.render('admin/ctkm', { title: 'CTKM Foods', c: ctkm.raw(), dot: ctkm.raw().dot || null, dangDot: ctkm.inDot(ctkm.raw()), on: ctkm.active(ctkm.cfg()) }));
r.post('/ctkm', need('coupons'), (req, res) => {
  const b = req.body;
  ctkm.save({ ...(ctkm.raw().dot ? { dot: ctkm.raw().dot } : {}), on: !!b.on, saleDay: !!b.saleDay, name: String(b.name || '').slice(0, 80) || ctkm.DEFAULT.name, from: b.from || '', to: b.to || '',
    boSlugs: String(b.boSlugs || '').slice(0, 500), mienSlug: String(b.mienSlug || '').trim(), mienPrice2: int(b.mienPrice2), mienGiftFrom: int(b.mienGiftFrom) || 999,
    mienGift: String(b.mienGift || '').slice(0, 120), saleGift: String(b.saleGift || '').slice(0, 120),
    bo: pairs(b.bo), combo: pairs(b.combo), mienShip: pairs(b.mienShip) });
  flash(res, '/admin/ctkm', 'Đã lưu CTKM');
});

// Cấu hình Ads: Meta, Google Ads, Google Analytics, TikTok, Zalo, kênh khác (đọc mã ở src/ads.js, gắn ra web ở views/partials/pixel.ejs)
r.get('/pixel', need('settings'), (req, res) => res.render('admin/pixel', { title: 'Cấu hình Ads', ads: settings().ads || {}, suaKhac: can(req.user, 'users'),
  meta: (settings().pixels || []).filter(x => x.on).map(x => x.id).join(', ') }));
r.post('/pixel', need('settings'), (req, res) => {
  const { ads, pixels, loi } = require('./ads').doc(req.body, settings().ads || {}, settings().pixels || [], can(req.user, 'users'));
  saveSettings({ ads, pixels });
  flash(res, '/admin/pixel', loi.length ? 'Chưa nhận được mã ở ô: ' + loi.join(', ') + '. Các ô khác đã lưu.' : 'Đã lưu, mã đã gắn lên web');
});

// Kết nối CRM
const crm = require('./crm');
const nhanh = require('./nhanh');
r.get('/crm', need('settings'), (req, res) => res.render('admin/crm', { title: 'Kết nối CRM', c: crm.admin.info(), nh: nhanh.info(), newKey: '' }));
r.post('/crm/key', need('settings'), (req, res) => res.render('admin/crm', { title: 'Kết nối CRM', newKey: crm.admin.newKey(), c: crm.admin.info(), nh: nhanh.info() }));
// Nhanh.vn: lưu App ID + Secret → bấm Kết nối (đăng nhập Nhanh) → Nhanh trả về /admin/nhanh/callback
const nhanhBack = req => (process.env.SITE_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '') + '/admin/nhanh/callback';
r.post('/nhanh/keys', need('settings'), (req, res) => { nhanh.setKeys(req.body.appId, req.body.secretKey); flash(res, '/admin/crm', 'Đã lưu App ID / Secret Key – bấm "Kết nối Nhanh"'); });
r.post('/nhanh/connect', need('settings'), (req, res) => { const i = nhanh.info(); if (!i.appId || !i.hasSecret) return flash(res, '/admin/crm', 'Nhập App ID và Secret Key trước'); res.redirect(nhanh.authUrl(nhanhBack(req))); });
r.get('/nhanh/callback', need('settings'), async (req, res) => {
  try { await nhanh.getToken(String(req.query.accessCode || '')); flash(res, '/admin/crm', '✅ Đã kết nối Nhanh.vn'); } catch (e) { flash(res, '/admin/crm', e.message); }
});
r.post('/nhanh/stock-on', need('settings'), (req, res) => { nhanh.setStockOn(req.body.on === '1'); flash(res, '/admin/crm', req.body.on === '1' ? 'Đã bật lấy tồn kho từ Nhanh' : 'Đã tắt lấy tồn kho'); });
r.post('/nhanh/sync', need('settings'), async (req, res) => { const x = await nhanh.syncStock(); flash(res, '/admin/crm', (x.ok ? '✅ ' : '❌ ') + x.msg); });
r.post('/nhanh/retry', need('settings'), async (req, res) => { await nhanh.retryFailed(); flash(res, '/admin/crm', 'Đã gửi lại các đơn lỗi – xem bảng bên dưới'); });
r.post('/nhanh/off', need('settings'), (req, res) => { nhanh.disconnect(); flash(res, '/admin/crm', 'Đã ngắt kết nối Nhanh'); });
r.post('/crm/off', need('settings'), (req, res) => { crm.admin.off(); flash(res, '/admin/crm', 'Đã đóng cổng CRM (khoá cũ không dùng được nữa)'); });
r.post('/crm/webhook', need('settings'), (req, res) => {
  try { crm.admin.setWebhook(req.body.webhook); } catch (e) { return flash(res, '/admin/crm', e.message); }
  flash(res, '/admin/crm', 'Đã lưu địa chỉ webhook');
});
r.post('/crm/secret', need('settings'), (req, res) => { crm.admin.newSecret(); flash(res, '/admin/crm', 'Đã đổi mã ký – nhớ báo bên CRM'); });
r.post('/crm/test', need('settings'), async (req, res) => { await crm.admin.test(); flash(res, '/admin/crm', 'Đã gửi thử – xem kết quả ở dòng "Lần gửi gần nhất"'); });
r.post('/orders/:id/paid', need('orders'), (req, res) => {
  run("UPDATE orders SET paid_at = CASE WHEN paid_at = '' THEN datetime('now','localtime') ELSE '' END, updated_at = datetime('now','localtime') WHERE id = ?", int(req.params.id));
  flash(res, '/admin/orders/' + req.params.id, 'Đã cập nhật trạng thái nhận tiền');
});
r.get('/settings', need('settings'), (req, res) => res.render('admin/settings', { title: 'Cài đặt cửa hàng' }));
r.post('/settings', need('settings'), upload.fields([{ name: 'logo_file', maxCount: 1 }, { name: 'favicon_file', maxCount: 1 }]), async (req, res) => {
  const b = req.body, s = {};
  for (const k of SETTING_KEYS) if (b[k] !== undefined) s[k] = String(b[k]).trim();
  if (req.files.logo_file) s.logo = saveMedia(req.files.logo_file)[0]; else if (b.remove_logo) s.logo = '';
  if (req.files.favicon_file) s.favicon = saveMedia(req.files.favicon_file)[0];
  saveSettings(s);
  if (b.hop_qua_form) await require('./hop-qua').dat(!!b.hop_qua);
  require('./mua-nhanh').rebuild(); // tài khoản chuyển khoản mới áp dụng ngay
  flash(res, '/admin/settings', 'Đã lưu cài đặt');
});

// ===== Tài khoản quản trị =====
r.get('/users', need('users'), (req, res) => res.render('admin/users', { title: 'Người dùng', ROLES: bm.ROLES, last: Object.fromEntries(all("SELECT username, MAX(at) at FROM admin_log WHERE action LIKE 'Đăng nhập%' GROUP BY username").map(x => [x.username, x.at])), twofa: all('SELECT user_id FROM admin_2fa').map(x => x.user_id), items: all('SELECT id, username, name, role, active, created_at FROM users ORDER BY id'), edit: req.query.edit ? get('SELECT id, username, name, role, active FROM users WHERE id = ?', req.query.edit) : null }));
r.post('/users/save', need('users'), (req, res) => {
  const b = req.body, id = int(b.id), username = String(b.username || '').trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
  if (!username) return flash(res, '/admin/users', 'Thiếu tên đăng nhập');
  if (get('SELECT 1 FROM users WHERE username = ? AND id != ?', username, id)) return flash(res, '/admin/users', 'Tên đăng nhập đã có');
  const data = { username, name: b.name || '', role: bm.ROLES[b.role] ? b.role : 'staff', active: b.active ? 1 : 0 };
  if (id === req.user.id) { data.role = 'admin'; data.active = 1; } // không tự khoá mình
  if (b.password) { if (String(b.password).length < 8) return flash(res, '/admin/users', 'Mật khẩu tối thiểu 8 ký tự'); data.password = hashPassword(b.password); }
  if (id) update('users', id, data);
  else { if (!data.password) return flash(res, '/admin/users', 'Cần nhập mật khẩu cho tài khoản mới'); insert('users', data); }
  flash(res, '/admin/users', 'Đã lưu tài khoản');
});
r.post('/users/:id/delete', need('users'), (req, res) => {
  if (int(req.params.id) === req.user.id) return flash(res, '/admin/users', 'Không thể xoá chính mình');
  run('DELETE FROM users WHERE id = ?', req.params.id); flash(res, '/admin/users', 'Đã xoá tài khoản');
});
r.get('/vai-tro', need('users'), (req, res) => res.render('admin/vai-tro', { title: 'Vai trò & phân quyền', ROLES: bm.ROLES, AREAS: bm.AREAS }));
function logQuery(req) {
  const w = ['1'], a = [], q = String(req.query.q || '').trim(), area = String(req.query.area || ''), days = req.query.days === undefined ? 30 : int(req.query.days);
  if (q) { w.push('(username LIKE ? OR action LIKE ? OR detail LIKE ?)'); a.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (area) { w.push('area = ?'); a.push(area); }
  if (days) { w.push("at >= datetime('now','localtime', ?)"); a.push(`-${days} days`); }
  return { q, area, days, rows: all(`SELECT * FROM admin_log WHERE ${w.join(' AND ')} ORDER BY id DESC LIMIT 500`, ...a) };
}
r.get('/nhat-ky', need('users'), (req, res) => res.render('admin/nhat-ky', { title: 'Nhật ký hoạt động', ...logQuery(req), areas: all('SELECT DISTINCT area FROM admin_log ORDER BY area').map(x => x.area), check: req.query.kiem ? bm.verifyLog() : null }));
r.get('/nhat-ky/export', need('users'), (req, res) => { bm.log(req, 'Bảo mật', 'Xuất nhật ký ra Excel'); csv(res, 'nhat-ky', ['Thời gian', 'Người thực hiện', 'Mục', 'Việc', 'Chi tiết', 'IP'], logQuery(req).rows.map(x => [x.at, x.username, x.area, x.action, x.detail, x.ip])); });
r.get('/bao-mat', need('profile'), (req, res) => res.render('admin/bao-mat', { title: 'Bảo mật hệ thống', on2fa: !!get('SELECT 1 FROM admin_2fa WHERE user_id = ?', req.user.id), pending: null, bots: can(req.user, 'settings') ? require('./bao-don').secretHints() : null,
  events: can(req.user, 'users') ? all("SELECT * FROM admin_log WHERE area = 'Bảo mật' ORDER BY id DESC LIMIT 30") : [] }));
r.post('/bao-mat/2fa/start', need('profile'), (req, res) => {
  const secret = bm.newSecret(), label = encodeURIComponent(`${res.locals.site.name}:${req.user.username}`);
  res.cookie('adm2k', secret, { httpOnly: true, sameSite: 'strict', maxAge: 600e3 });
  res.render('admin/bao-mat', { title: 'Bảo mật hệ thống', on2fa: false, events: [], bots: null, pending: { secret, uri: `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(res.locals.site.name)}` } });
});
r.post('/bao-mat/2fa/on', need('profile'), (req, res) => {
  const secret = String(req.headers.cookie || '').match(/(?:^|; )adm2k=([A-Z2-7]{32})/)?.[1];
  if (!secret || !bm.checkTotp(secret, req.body.code)) return flash(res, '/admin/bao-mat', 'Mã không đúng – bấm Bật lại và nhập mã mới nhất trong ứng dụng');
  run('INSERT OR REPLACE INTO admin_2fa (user_id, secret) VALUES (?, ?)', req.user.id, secret); res.clearCookie('adm2k');
  bm.log(req, 'Bảo mật', 'Bật đăng nhập 2 lớp'); flash(res, '/admin/bao-mat', 'Đã bật đăng nhập 2 lớp');
});
r.post('/bao-mat/2fa/off', need('profile'), (req, res) => {
  const t = get('SELECT secret FROM admin_2fa WHERE user_id = ?', req.user.id);
  if (t && !bm.checkTotp(t.secret, req.body.code)) return flash(res, '/admin/bao-mat', 'Mã không đúng');
  run('DELETE FROM admin_2fa WHERE user_id = ?', req.user.id); bm.log(req, 'Bảo mật', 'Tắt đăng nhập 2 lớp'); flash(res, '/admin/bao-mat', 'Đã tắt đăng nhập 2 lớp');
});
r.post('/bao-mat/bot', need('settings'), (req, res) => { require('./bao-don').saveSecrets(req.body); bm.log(req, 'Bảo mật', 'Đổi mã bot báo đơn'); flash(res, '/admin/bao-mat', 'Đã lưu mã bot – vào Báo đơn mới bấm "Gửi thử"'); });
r.post('/users/:id/reset-2fa', need('users'), (req, res) => { run('DELETE FROM admin_2fa WHERE user_id = ?', int(req.params.id)); flash(res, '/admin/users', 'Đã gỡ đăng nhập 2 lớp của tài khoản (người đó bật lại ở mục Bảo mật)'); });
r.get('/profile', need('profile'), (req, res) => res.render('admin/profile', { title: 'Đổi mật khẩu' }));
r.post('/profile', need('profile'), (req, res) => {
  const u = get('SELECT * FROM users WHERE id = ?', req.user.id);
  if (!checkPassword(req.body.old, u.password)) return flash(res, '/admin/profile', 'Mật khẩu hiện tại không đúng');
  if (String(req.body.password || '').length < 8) return flash(res, '/admin/profile', 'Mật khẩu mới tối thiểu 8 ký tự');
  update('users', u.id, { password: hashPassword(req.body.password), name: req.body.name || u.name });
  flash(res, '/admin/profile', 'Đã đổi mật khẩu');
});

module.exports = r;
