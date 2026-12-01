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
const PERM = { staff: ['dashboard', 'orders', 'products', 'categories', 'customers', 'media', 'contacts', 'coupons', 'profile'] };
const can = (u, area) => u && (u.role === 'admin' || (PERM[u.role] || []).includes(area));

r.use((req, res, next) => {
  res.locals.layout = 'admin';
  const id = readSession(req, 'adm');
  req.user = res.locals.user = id ? get('SELECT id, username, name, role FROM users WHERE id = ? AND active = 1', id) : null;
  res.locals.can = area => can(req.user, area);
  res.locals.newOrders = req.user ? get("SELECT COUNT(*) n FROM orders WHERE status = 'pending'").n : 0;
  res.set('X-Robots-Tag', 'noindex');
  next();
});
const need = area => (req, res, next) => {
  if (!req.user) return res.redirect('/admin/login');
  if (!can(req.user, area)) return res.status(403).render('admin/denied', { title: 'Không có quyền' });
  next();
};
const flash = (res, url, msg) => res.redirect(url + (url.includes('?') ? '&' : '?') + 'ok=' + encodeURIComponent(msg));

// Đăng nhập
r.get('/login', (req, res) => res.render('admin/login', { err: '' }));
r.post('/login', (req, res) => {
  if (tooMany(req.ip)) return res.render('admin/login', { err: 'Sai quá nhiều lần, vui lòng đợi 15 phút.' });
  const u = get('SELECT * FROM users WHERE username = ? AND active = 1', String(req.body.username || '').trim());
  if (!u || !checkPassword(req.body.password, u.password)) { addFail(req.ip); return res.render('admin/login', { err: 'Sai tài khoản hoặc mật khẩu' }); }
  clearFail(req.ip); setSession(res, 'adm', u.id, 7); res.redirect('/admin');
});
r.get('/logout', (req, res) => { res.clearCookie('adm'); res.redirect('/admin/login'); });

// Dashboard
r.get('/', need('dashboard'), (req, res) => {
  const ok = "status != 'cancelled'";
  const sum = w => get(`SELECT COALESCE(SUM(total),0) s, COUNT(*) n FROM orders WHERE ${ok} AND ${w}`);
  const days = all(`SELECT date(created_at) d, SUM(total) s, COUNT(*) n FROM orders WHERE ${ok} AND created_at >= date('now','localtime','-29 day') GROUP BY d`);
  const chart = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5 + 7 * 36e5).toISOString().slice(0, 10), f = days.find(x => x.d === d);
    chart.push({ d, s: f ? f.s : 0, n: f ? f.n : 0 });
  }
  res.render('admin/dashboard', {
    title: 'Tổng quan',
    today: sum("date(created_at) = date('now','localtime')"),
    month: sum("strftime('%Y-%m', created_at) = strftime('%Y-%m','now','localtime')"),
    all: sum('1'),
    customers: get('SELECT COUNT(*) n FROM customers').n,
    newCustomers: get("SELECT COUNT(*) n FROM customers WHERE strftime('%Y-%m', created_at) = strftime('%Y-%m','now','localtime')").n,
    byStatus: all('SELECT status, COUNT(*) n FROM orders GROUP BY status'),
    chart,
    recent: all('SELECT * FROM orders ORDER BY id DESC LIMIT 8'),
    top: all(`SELECT oi.name, SUM(oi.qty) q, SUM(oi.qty * oi.price) s FROM order_items oi JOIN orders o ON o.id = oi.order_id WHERE o.${ok} GROUP BY oi.product_id ORDER BY q DESC LIMIT 5`),
    lowStock: all('SELECT id, name, stock FROM products WHERE active = 1 AND stock <= 5 ORDER BY stock LIMIT 8'),
  });
});

// ===== Sản phẩm =====
r.get('/products', need('products'), (req, res) => {
  const q = String(req.query.q || ''), cat = int(req.query.cat), st = req.query.st || '';
  const w = ['1'], a = [];
  if (q) { w.push('(p.search LIKE ? OR p.sku LIKE ?)'); a.push('%' + searchText(q) + '%', '%' + q + '%'); }
  if (cat) { w.push('p.category_id = ?'); a.push(cat); }
  if (st === 'on') w.push('p.active = 1'); if (st === 'off') w.push('p.active = 0'); if (st === 'low') w.push('p.stock <= 5');
  const items = all(`SELECT p.*, c.name cat_name FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE ${w.join(' AND ')} ORDER BY p.priority DESC, p.id DESC`, ...a).map(shop.prep);
  res.render('admin/products', { title: 'Sản phẩm', items, cats: all('SELECT * FROM categories ORDER BY sort'), q, cat, st });
});
r.get('/products/new', need('products'), (req, res) => res.render('admin/product-form', { title: 'Thêm sản phẩm', p: { images: [], variants: [], active: 1, stock: 100, rating: 5 }, cats: all('SELECT * FROM categories ORDER BY sort') }));
r.get('/products/:id', need('products'), (req, res, next) => {
  const p = shop.prep(get('SELECT * FROM products WHERE id = ?', req.params.id)); if (!p) return next();
  res.render('admin/product-form', { title: 'Sửa sản phẩm', p, cats: all('SELECT * FROM categories ORDER BY sort') });
});
r.post('/products/save', need('products'), upload.fields([{ name: 'files', maxCount: 20 }, { name: 'docfiles', maxCount: 20 }]), (req, res) => {
  const b = req.body, id = int(b.id);
  const images = [].concat(b.images || []).filter(Boolean).map(u => u.replace(/\?v=\d+$/, '')).concat(saveMedia(req.files.files));
  // Giấy tờ: giữ các dòng cũ (đổi tên được), thêm file mới (tên lấy theo tên file)
  const titles = [].concat(b.doc_title || []);
  const docs = [].concat(b.doc_url || []).map((url, i) => ({ title: String(titles[i] || '').trim() || 'Giấy tờ', url })).filter(d => d.url)
    .concat((req.files.docfiles || []).map(f => ({ title: f.originalname.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '), url: '/uploads/' + f.filename })));
  const variants = [].concat(b.v_label || []).map((label, i) => ({ label: String(label).trim(), price: int([].concat(b.v_price)[i]), old_price: int([].concat(b.v_old)[i]) })).filter(v => v.label && v.price > 0);
  let slug = slugify(b.slug || b.name);
  if (get('SELECT 1 FROM products WHERE slug = ? AND id != ?', slug, id)) slug += '-' + Date.now().toString(36).slice(-4);
  const data = {
    name: String(b.name || '').trim() || 'Sản phẩm mới', slug, category_id: int(b.category_id) || null, brand: b.brand || '', sku: b.sku || '',
    price: variants[0] ? variants[0].price : int(b.price), old_price: variants[0] ? variants[0].old_price : int(b.old_price),
    stock: int(b.stock), sold: int(b.sold), rating: Math.min(5, Math.max(0, parseFloat(b.rating) || 5)),
    short_desc: b.short_desc || '', description: b.description || '', usage: b.usage || '', highlights: b.highlights || '',
    images: JSON.stringify(images), variants: JSON.stringify(variants), unit: b.unit || '', origin: b.origin || '',
    responsible: b.responsible || '', ages: b.ages || '', needs: b.needs || '', expiry: b.expiry || '', docs: JSON.stringify(docs),
    featured: b.featured ? 1 : 0, tpcn: b.tpcn ? 1 : 0, priority: int(b.priority), active: b.active ? 1 : 0, seo_title: b.seo_title || '', seo_desc: b.seo_desc || '',
  };
  data.search = searchText(data.name, data.short_desc, data.brand, data.sku);
  if (id) { update('products', id, { ...data, updated_at: new Date().toLocaleString('sv-SE') }); return flash(res, '/admin/products/' + id, 'Đã lưu sản phẩm'); }
  flash(res, '/admin/products/' + insert('products', data), 'Đã thêm sản phẩm');
});
r.post('/products/:id/toggle', need('products'), (req, res) => { run('UPDATE products SET active = 1 - active WHERE id = ?', req.params.id); res.redirect('back'); });
r.post('/products/:id/quick', need('products'), (req, res) => {
  update('products', req.params.id, { price: int(req.body.price), stock: int(req.body.stock) });
  flash(res, '/admin/products', 'Đã cập nhật giá / tồn kho');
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
r.get('/orders', need('orders'), (req, res) => {
  const q = String(req.query.q || '').trim(), st = req.query.st || '', from = req.query.from || '', to = req.query.to || '';
  const w = ['1'], a = [];
  if (q) { w.push('(code LIKE ? OR phone LIKE ? OR name LIKE ?)'); a.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  if (st) { w.push('status = ?'); a.push(st); }
  if (from) { w.push('date(created_at) >= ?'); a.push(from); }
  if (to) { w.push('date(created_at) <= ?'); a.push(to); }
  const page = Math.max(1, int(req.query.page, 1)), per = 30;
  const total = get(`SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE ${w.join(' AND ')}`, ...a);
  res.render('admin/orders', {
    title: 'Đơn hàng', q, st, from, to, page, pages: Math.max(1, Math.ceil(total.n / per)), total,
    items: all(`SELECT o.*, (SELECT SUM(qty) FROM order_items WHERE order_id = o.id) qty FROM orders o WHERE ${w.join(' AND ')} ORDER BY id DESC LIMIT ? OFFSET ?`, ...a, per, (page - 1) * per),
    counts: all('SELECT status, COUNT(*) n FROM orders GROUP BY status'),
  });
});
r.get('/orders/:id', need('orders'), (req, res, next) => {
  const o = get('SELECT * FROM orders WHERE id = ?', req.params.id); if (!o) return next();
  res.render('admin/order', {
    title: 'Đơn ' + o.code, o, items: all('SELECT * FROM order_items WHERE order_id = ?', o.id), logs: all('SELECT * FROM order_logs WHERE order_id = ? ORDER BY id DESC', o.id),
    history: get('SELECT COUNT(*) n, COALESCE(SUM(total),0) s FROM orders WHERE customer_id = ? AND status != ?', o.customer_id, 'cancelled'),
    print: req.query.print === '1',
  });
});
r.post('/orders/:id/status', need('orders'), (req, res) => {
  try { shop.setOrderStatus(int(req.params.id), req.body.status, String(req.body.note || '').slice(0, 500), req.user.name || req.user.username); }
  catch (e) { return flash(res, '/admin/orders/' + req.params.id, e.message); }
  flash(res, '/admin/orders/' + req.params.id, 'Đã cập nhật đơn hàng');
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
  const data = { title: b.title || '', subtitle: b.subtitle || '', link: b.link || '', button: b.button || '', color: b.color || '', position: b.position === 'side' ? 'side' : 'hero', sort: int(b.sort), active: b.active ? 1 : 0, image: req.file ? saveMedia([req.file])[0] : (b.image || '') };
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
r.get('/coupons', (req, res) => res.redirect('/admin/khuyen-mai')); // mã giảm giá nay ở Khuyến mãi (gói 09)

// ===== Thư viện ảnh =====
r.get('/media', need('media'), (req, res) => res.render('admin/media', { title: 'Thư viện ảnh', items: all('SELECT * FROM media ORDER BY id DESC'), pick: req.query.pick === '1' }));
r.get('/media.json', need('media'), (req, res) => res.json(all('SELECT id, url, name FROM media ORDER BY id DESC LIMIT 300')));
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
const SETTING_KEYS = ['distributor', 'expiry_note', 'price_note', 'company', 'tax_code', 'license', 'representative', 'bct_link', 'name', 'slogan', 'hotline', 'email', 'address', 'hours', 'zalo', 'facebook', 'tiktok', 'youtube', 'instagram', 'topbar', 'primary', 'seo_title', 'seo_desc', 'flash_title', 'flash_end', 'food_title'];
r.get('/doi-tac', need('affiliate'), (req, res) => res.render('admin/doi-tac', { title: 'Đối tác (affiliate)' }));
// Meta Pixel: dán mã hoặc ID → chỉ lưu dãy số Pixel ID
const pixels = () => settings().pixels || [];
r.get('/pixel', need('settings'), (req, res) => res.render('admin/pixel', { title: 'Meta Pixel', pixels: pixels() }));
r.post('/pixel/add', need('settings'), (req, res) => {
  const t = String(req.body.code || ''), m = t.match(/fbq\(\s*['"]init['"]\s*,\s*['"](\d{6,20})['"]/) || t.match(/[?&]id=(\d{6,20})/) || t.match(/\b(\d{10,20})\b/);
  if (!m) return flash(res, '/admin/pixel', 'Không thấy Pixel ID (dãy 10–20 chữ số) trong nội dung đã dán');
  const list = pixels();
  if (list.some(x => x.id === m[1])) return flash(res, '/admin/pixel', 'Pixel ' + m[1] + ' đã có rồi');
  list.push({ id: m[1], name: String(req.body.name || '').trim().slice(0, 60), on: true, addedAt: new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) });
  saveSettings({ pixels: list });
  flash(res, '/admin/pixel', 'Đã gắn pixel ' + m[1] + ' lên web');
});
r.post('/pixel/:i/toggle', need('settings'), (req, res) => { const l = pixels(), x = l[int(req.params.i)]; if (x) { x.on = !x.on; saveSettings({ pixels: l }); } flash(res, '/admin/pixel', 'Đã cập nhật'); });
r.post('/pixel/:i/delete', need('settings'), (req, res) => { const l = pixels(); l.splice(int(req.params.i), 1); saveSettings({ pixels: l }); flash(res, '/admin/pixel', 'Đã gỡ pixel'); });

// Kết nối CRM
const crm = require('./crm');
r.get('/crm', need('settings'), (req, res) => res.render('admin/crm', { title: 'Kết nối CRM', c: crm.admin.info(), newKey: '' }));
r.post('/crm/key', need('settings'), (req, res) => res.render('admin/crm', { title: 'Kết nối CRM', newKey: crm.admin.newKey(), c: crm.admin.info() }));
r.post('/crm/off', need('settings'), (req, res) => { crm.admin.off(); flash(res, '/admin/crm', 'Đã đóng cổng CRM (khoá cũ không dùng được nữa)'); });
r.post('/crm/webhook', need('settings'), (req, res) => {
  try { crm.admin.setWebhook(req.body.webhook); } catch (e) { return flash(res, '/admin/crm', e.message); }
  flash(res, '/admin/crm', 'Đã lưu địa chỉ webhook');
});
r.post('/crm/secret', need('settings'), (req, res) => { crm.admin.newSecret(); flash(res, '/admin/crm', 'Đã đổi mã ký – nhớ báo bên CRM'); });
r.post('/crm/test', need('settings'), async (req, res) => { await crm.admin.test(); flash(res, '/admin/crm', 'Đã gửi thử – xem kết quả ở dòng "Lần gửi gần nhất"'); });
r.get('/settings', need('settings'), (req, res) => res.render('admin/settings', { title: 'Cài đặt cửa hàng' }));
r.post('/settings', need('settings'), upload.fields([{ name: 'logo_file', maxCount: 1 }, { name: 'favicon_file', maxCount: 1 }]), (req, res) => {
  const b = req.body, s = {};
  for (const k of SETTING_KEYS) if (b[k] !== undefined) s[k] = String(b[k]).trim();
  if (req.files.logo_file) s.logo = saveMedia(req.files.logo_file)[0]; else if (b.remove_logo) s.logo = '';
  if (req.files.favicon_file) s.favicon = saveMedia(req.files.favicon_file)[0];
  saveSettings(s);
  flash(res, '/admin/settings', 'Đã lưu cài đặt');
});

// ===== Tài khoản quản trị =====
r.get('/users', need('users'), (req, res) => res.render('admin/users', { title: 'Tài khoản quản trị', items: all('SELECT id, username, name, role, active, created_at FROM users ORDER BY id'), edit: req.query.edit ? get('SELECT id, username, name, role, active FROM users WHERE id = ?', req.query.edit) : null }));
r.post('/users/save', need('users'), (req, res) => {
  const b = req.body, id = int(b.id), username = String(b.username || '').trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
  if (!username) return flash(res, '/admin/users', 'Thiếu tên đăng nhập');
  if (get('SELECT 1 FROM users WHERE username = ? AND id != ?', username, id)) return flash(res, '/admin/users', 'Tên đăng nhập đã có');
  const data = { username, name: b.name || '', role: b.role === 'admin' ? 'admin' : 'staff', active: b.active ? 1 : 0 };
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
r.get('/profile', need('profile'), (req, res) => res.render('admin/profile', { title: 'Đổi mật khẩu' }));
r.post('/profile', need('profile'), (req, res) => {
  const u = get('SELECT * FROM users WHERE id = ?', req.user.id);
  if (!checkPassword(req.body.old, u.password)) return flash(res, '/admin/profile', 'Mật khẩu hiện tại không đúng');
  if (String(req.body.password || '').length < 8) return flash(res, '/admin/profile', 'Mật khẩu mới tối thiểu 8 ký tự');
  update('users', u.id, { password: hashPassword(req.body.password), name: req.body.name || u.name });
  flash(res, '/admin/profile', 'Đã đổi mật khẩu');
});

module.exports = r;
