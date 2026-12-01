// Dữ liệu mẫu: chạy tự động lần đầu (DB trống). `npm run seed` = xoá sạch và tạo lại.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { db, get, insert, run, saveSettings } = require('./db');
const { slugify, searchText, hashPassword } = require('./util');

function seed({ reset = false } = {}) {
  if (reset) {
    for (const t of ['order_logs', 'order_items', 'orders', 'customers', 'products', 'categories', 'banners', 'pages', 'coupons', 'contacts', 'media', 'settings']) run(`DELETE FROM ${t}`);
  }
  if (get('SELECT COUNT(*) n FROM categories').n) return;

  // Danh mục: nhóm đồ ăn (Food) luôn đứng đầu, miến số 1
  const CATS = [
    ['Food – đồ ăn vặt', 'food', '🍜', 'Miến gà, bò xuyên tiêu, cơm cháy, ngũ cốc'],
    ['Dành cho bé', 'cho-be', '🧸', 'Sữa, nước ép, rong biển, vitamin cho bé'],
    ['Mỹ phẩm', 'my-pham', '💄', 'Chăm sóc da, tóc và cơ thể'],
    ['Thời trang', 'thoi-trang', '👗', 'Đồ lót, thời trang cho mẹ'],
  ];
  // Danh mục trong sample-products.json → 4 danh mục chính
  const GROUP = { mien: 'food', 'dac-san': 'food', 'ngu-coc': 'food', 'rong-bien': 'cho-be', sua: 'cho-be', 'do-uong': 'cho-be', vitamin: 'cho-be' };
  const catId = {};
  CATS.forEach(([name, slug, icon, description], i) => { catId[slug] = insert('categories', { name, slug, icon, description, sort: i + 1 }); });

  const products = JSON.parse(fs.readFileSync(path.join(__dirname, 'sample-products.json'), 'utf8'));
  for (const p of products) {
    const variants = p.variants.map(v => ({ ...v, old_price: v.old_price || 0 }));
    const slug = slugify(p.short || p.name);
    insert('products', {
      name: p.name, slug, category_id: catId[GROUP[p.cat]], tpcn: p.cat === 'vitamin' ? 1 : 0, price: variants[0] ? variants[0].price : p.price, old_price: variants[0] ? variants[0].old_price : p.old_price,
      stock: p.stock, sold: 0, rating: 0, short_desc: p.short || '', description: p.description, usage: p.usage, highlights: p.highlights,
      images: JSON.stringify(p.images), variants: JSON.stringify(variants), unit: p.unit, origin: p.origin, featured: p.featured, priority: p.priority,
      search: searchText(p.name, p.short, slug),
    });
  }

  // Banner: miến là banner chính đầu tiên
  const mien = get("SELECT slug, images FROM products WHERE priority = 100");
  const mienImg = mien ? JSON.parse(mien.images)[0] : '';
  const byPri = n => { const r = get('SELECT images FROM products WHERE priority = ?', n); return r ? JSON.parse(r.images)[0] : ''; };
  [
    { title: 'Miến gà sấy thăng hoa', subtitle: 'Nước dùng ninh 8 giờ · gà, măng, nấm thật · chín sau 3 phút', image: mienImg, link: '/san-pham/' + (mien ? mien.slug : ''), button: 'Mua ngay', color: '#FFE3C2', position: 'hero', sort: 1 },
    { title: 'Đặc sản Tây Bắc & đồ ăn vặt', subtitle: 'Bò xuyên tiêu, lợn đen khói mơ, cơm cháy giòn rụm', image: byPri(90), link: '/danh-muc/food', button: 'Khám phá', color: '#FBD9D0', position: 'hero', sort: 2 },
    { title: 'Bữa sáng 5 phút cho cả nhà', subtitle: 'Ngũ cốc, granola, táo đỏ Hotan – giảm đến 20%', image: byPri(60), link: '/danh-muc/food', button: 'Xem ngay', color: '#E4EDD3', position: 'hero', sort: 3 },
    { title: 'Miến gà – quà ấm cho gia đình', subtitle: 'Mua 2 hộp freeship toàn quốc', image: mienImg, link: '/danh-muc/food', button: 'Đặt ngay', color: '#FFF1D6', position: 'side', sort: 1 },
    { title: 'Nhập mã POLOME10', subtitle: 'Giảm 10% cho đơn đầu tiên', image: byPri(85), link: '/san-pham', button: 'Mua sắm', color: '#DDEFE9', position: 'side', sort: 2 },
  ].forEach(b => insert('banners', b));

  // Trang nội dung
  require('./policies').forEach((p, i) => insert('pages', { slug: p.slug, title: p.title, content: p.content.trim(), sort: i + 1, in_footer: 1 }));

  // Mã giảm giá mẫu
  insert('coupons', { code: 'POLOME10', type: 'percent', value: 10, max_discount: 100000, description: 'Giảm 10% (tối đa 100K) cho mọi đơn' });
  insert('coupons', { code: 'GIAM50K', type: 'fixed', value: 50000, min_order: 400000, description: 'Giảm 50K cho đơn từ 400K' });
  insert('coupons', { code: 'FREESHIP', type: 'ship', value: 0, min_order: 200000, description: 'Miễn phí giao hàng cho đơn từ 200K' });

  saveSettings({});

  // Đưa ảnh mẫu vào Thư viện ảnh để chọn lại khi sửa
  const dir = path.join(__dirname, '..', 'public', 'img', 'sample');
  for (const f of fs.readdirSync(dir)) insert('media', { url: '/img/sample/' + f, name: f, size: fs.statSync(path.join(dir, f)).size });

  // Tài khoản quản trị đầu tiên
  if (!get('SELECT COUNT(*) n FROM users').n) {
    let pass = process.env.ADMIN_PASS;
    if (!pass) {
      pass = crypto.randomBytes(6).toString('base64url');
      fs.writeFileSync(path.join(__dirname, '..', 'data', 'admin-password.txt'), `Tài khoản: ${process.env.ADMIN_USER || 'admin'}\nMật khẩu: ${pass}\n(Đổi mật khẩu trong Quản trị › Tài khoản rồi xoá file này)\n`);
      console.log('Đã tạo tài khoản quản trị – xem mật khẩu trong data/admin-password.txt');
    }
    insert('users', { username: process.env.ADMIN_USER || 'admin', name: 'Quản trị viên', password: hashPassword(pass), role: 'admin' });
  }
  console.log('Đã tạo dữ liệu mẫu:', products.length, 'sản phẩm');
}

if (require.main === module) {
  try { process.loadEnvFile(); } catch {}
  seed({ reset: process.argv.includes('--reset') });
}
module.exports = seed;
