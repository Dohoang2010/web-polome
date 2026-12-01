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
    ['Miến & món nước', 'mien', '🍜', 'Miến gà sấy thăng hoa – nấu 3 phút ngon như quán'],
    ['Đặc sản & đồ ăn vặt', 'dac-san', '🥓', 'Bò xuyên tiêu, cơm cháy, lợn đen gác bếp'],
    ['Ngũ cốc & thực phẩm', 'ngu-coc', '🥣', 'Ngũ cốc, granola, táo đỏ – bữa sáng nhanh gọn'],
    ['Rong biển & ăn dặm', 'rong-bien', '🍙', 'Rong biển rắc cơm, trộn cơm Hàn Quốc'],
    ['Sữa', 'sua', '🥛', 'Sữa tươi, sữa bột, sữa uống lợi khuẩn'],
    ['Nước ép & đồ uống', 'do-uong', '🧃', 'Nước ép hữu cơ cho bé và cả nhà'],
    ['Vitamin & bổ sung', 'vitamin', '💊', 'Vitamin, khoáng chất, hồng sâm'],
  ];
  const catId = {};
  CATS.forEach(([name, slug, icon, description], i) => { catId[slug] = insert('categories', { name, slug, icon, description, sort: i + 1 }); });

  const products = JSON.parse(fs.readFileSync(path.join(__dirname, 'sample-products.json'), 'utf8'));
  for (const p of products) {
    const variants = p.variants.map(v => ({ ...v, old_price: v.old_price || Math.round(v.price * 1.25 / 1000) * 1000 }));
    const slug = slugify(p.short || p.name);
    insert('products', {
      name: p.name, slug, category_id: catId[p.cat], price: variants[0] ? variants[0].price : p.price, old_price: variants[0] ? variants[0].old_price : p.old_price,
      stock: p.stock, sold: p.sold, rating: p.rating, short_desc: p.short || '', description: p.description, usage: p.usage, highlights: p.highlights,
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
    { title: 'Đặc sản Tây Bắc & đồ ăn vặt', subtitle: 'Bò xuyên tiêu, lợn đen khói mơ, cơm cháy giòn rụm', image: byPri(90), link: '/danh-muc/dac-san', button: 'Khám phá', color: '#FBD9D0', position: 'hero', sort: 2 },
    { title: 'Bữa sáng 5 phút cho cả nhà', subtitle: 'Ngũ cốc, granola, táo đỏ Hotan – giảm đến 20%', image: byPri(60), link: '/danh-muc/ngu-coc', button: 'Xem ngay', color: '#E4EDD3', position: 'hero', sort: 3 },
    { title: 'Miến gà – quà ấm cho gia đình', subtitle: 'Mua 2 hộp freeship toàn quốc', image: mienImg, link: '/danh-muc/mien', button: 'Đặt ngay', color: '#FFF1D6', position: 'side', sort: 1 },
    { title: 'Nhập mã POLOME10', subtitle: 'Giảm 10% cho đơn đầu tiên', image: byPri(85), link: '/san-pham', button: 'Mua sắm', color: '#DDEFE9', position: 'side', sort: 2 },
  ].forEach(b => insert('banners', b));

  // Trang nội dung
  const PAGES = [
    ['gioi-thieu', 'Giới thiệu', `<h2>Về chúng tôi</h2><p>{name} là cửa hàng thực phẩm trực tuyến chuyên các món ngon tiện lợi: miến gà sấy thăng hoa, đặc sản vùng miền, đồ ăn vặt, ngũ cốc và đồ dùng dinh dưỡng cho cả gia đình.</p><h2>Cam kết</h2><ul><li>Hàng chính hãng, có nguồn gốc rõ ràng, hạn dùng xa.</li><li>Giao hàng toàn quốc, kiểm tra hàng trước khi thanh toán.</li><li>Đổi trả trong 7 ngày nếu sản phẩm lỗi.</li></ul>`],
    ['lien-he', 'Liên hệ', `<p>Hotline: <b>{hotline}</b> ({hours})</p><p>Email: {email}</p><p>Địa chỉ: {address}</p>`],
    ['huong-dan-mua-hang', 'Hướng dẫn mua hàng', `<ol><li>Chọn sản phẩm, phân loại và số lượng → bấm <b>Thêm vào giỏ</b> hoặc <b>Mua ngay</b>.</li><li>Mở giỏ hàng, nhập mã giảm giá (nếu có) → <b>Thanh toán</b>.</li><li>Điền họ tên, số điện thoại, địa chỉ → <b>Đặt hàng</b>. Không bắt buộc tạo tài khoản.</li><li>Lưu lại mã đơn để <a href="/tra-cuu-don">tra cứu đơn hàng</a>.</li></ol><p>Chúng tôi sẽ gọi điện xác nhận đơn trong giờ làm việc.</p>`],
    ['chinh-sach-giao-hang', 'Chính sách giao hàng', `<p>Giao hàng toàn quốc qua đơn vị vận chuyển. Nội thành 1–2 ngày, các tỉnh 2–4 ngày làm việc.</p><p>Phí giao hàng đồng giá <b>{ship_fee}</b>, <b>miễn phí cho đơn từ {freeship_min}</b>. Phí được hiển thị rõ trước khi đặt hàng.</p><p>Khách được đồng kiểm (mở hộp kiểm tra) trước khi thanh toán.</p>`],
    ['chinh-sach-thanh-toan', 'Chính sách thanh toán', `<p>Hiện cửa hàng áp dụng <b>thanh toán khi nhận hàng (COD)</b>: khách kiểm tra hàng rồi trả tiền mặt cho nhân viên giao hàng.</p>`],
    ['chinh-sach-doi-tra', 'Chính sách đổi trả', `<p>Đổi trả miễn phí trong <b>7 ngày</b> kể từ khi nhận hàng nếu sản phẩm bị lỗi, hư hỏng do vận chuyển, giao sai mẫu hoặc hết hạn sử dụng.</p><p>Liên hệ hotline {hotline} kèm mã đơn và hình ảnh sản phẩm để được hỗ trợ.</p>`],
    ['chinh-sach-bao-mat', 'Chính sách bảo mật', `<p>Thông tin khách hàng (họ tên, số điện thoại, địa chỉ) chỉ dùng để xử lý đơn hàng và chăm sóc khách hàng, không chia sẻ cho bên thứ ba ngoài đơn vị vận chuyển.</p>`],
  ];
  PAGES.forEach(([slug, title, content], i) => insert('pages', { slug, title, content, sort: i + 1, in_footer: 1 }));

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
