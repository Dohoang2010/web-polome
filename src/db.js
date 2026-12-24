// Cơ sở dữ liệu SQLite (dùng node:sqlite có sẵn trong Node, không cần cài thêm)
const path = require('path');
const { DatabaseSync } = require('node:sqlite');

const file = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'shop.db');
const db = new DatabaseSync(file);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL, description TEXT DEFAULT '',
  image TEXT DEFAULT '', icon TEXT DEFAULT '', sort INTEGER DEFAULT 0, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  brand TEXT DEFAULT '', sku TEXT DEFAULT '', price INTEGER NOT NULL DEFAULT 0, old_price INTEGER DEFAULT 0,
  stock INTEGER DEFAULT 0, sold INTEGER DEFAULT 0, rating REAL DEFAULT 5,
  short_desc TEXT DEFAULT '', description TEXT DEFAULT '', usage TEXT DEFAULT '', highlights TEXT DEFAULT '',
  images TEXT DEFAULT '[]', variants TEXT DEFAULT '[]', unit TEXT DEFAULT '', origin TEXT DEFAULT '',
  featured INTEGER DEFAULT 0, priority INTEGER DEFAULT 0, active INTEGER DEFAULT 1, seo_title TEXT DEFAULT '', seo_desc TEXT DEFAULT '',
  search TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now','localtime')), updated_at TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS banners (
  id INTEGER PRIMARY KEY, title TEXT DEFAULT '', subtitle TEXT DEFAULT '', image TEXT DEFAULT '', link TEXT DEFAULT '',
  button TEXT DEFAULT '', color TEXT DEFAULT '', position TEXT DEFAULT 'hero', sort INTEGER DEFAULT 0, active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS pages (
  id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL, content TEXT DEFAULT '',
  in_footer INTEGER DEFAULT 1, sort INTEGER DEFAULT 0, updated_at TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS coupons (
  id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, type TEXT DEFAULT 'percent', value INTEGER DEFAULT 0,
  min_order INTEGER DEFAULT 0, max_discount INTEGER DEFAULT 0, usage_limit INTEGER DEFAULT 0, used INTEGER DEFAULT 0,
  starts_at TEXT DEFAULT '', ends_at TEXT DEFAULT '', description TEXT DEFAULT '', active INTEGER DEFAULT 1);
CREATE TABLE IF NOT EXISTS customers (
  id INTEGER PRIMARY KEY, name TEXT DEFAULT '', phone TEXT UNIQUE NOT NULL, email TEXT DEFAULT '', password TEXT DEFAULT '',
  address TEXT DEFAULT '', province TEXT DEFAULT '', note TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
  name TEXT, phone TEXT, email TEXT DEFAULT '', address TEXT, province TEXT DEFAULT '', note TEXT DEFAULT '',
  subtotal INTEGER DEFAULT 0, discount INTEGER DEFAULT 0, shipping INTEGER DEFAULT 0, total INTEGER DEFAULT 0,
  coupon TEXT DEFAULT '', payment TEXT DEFAULT 'cod', status TEXT DEFAULT 'pending', admin_note TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now','localtime')), updated_at TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY, order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE, product_id INTEGER,
  name TEXT, variant TEXT DEFAULT '', image TEXT DEFAULT '', price INTEGER, qty INTEGER);
CREATE TABLE IF NOT EXISTS order_logs (
  id INTEGER PRIMARY KEY, order_id INTEGER REFERENCES orders(id) ON DELETE CASCADE, status TEXT, note TEXT DEFAULT '',
  by_user TEXT DEFAULT '', created_at TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT DEFAULT '', password TEXT NOT NULL,
  role TEXT DEFAULT 'staff', active INTEGER DEFAULT 1, created_at TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS media (
  id INTEGER PRIMARY KEY, url TEXT NOT NULL, name TEXT DEFAULT '', size INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS contacts (
  id INTEGER PRIMARY KEY, name TEXT, phone TEXT, email TEXT DEFAULT '', message TEXT, done INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now','localtime')));
CREATE INDEX IF NOT EXISTS idx_products_cat ON products(category_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
`);

// Nâng cấp DB cũ: thêm cột mới nếu chưa có
const addCol = (t, c, def) => { if (!db.prepare(`PRAGMA table_info(${t})`).all().some(x => x.name === c)) db.exec(`ALTER TABLE ${t} ADD COLUMN ${c} ${def}`); };
addCol('categories', 'tpcn', 'INTEGER DEFAULT 0'); // 1 = cả danh mục là thực phẩm bảo vệ sức khoẻ
addCol('products', 'tpcn', 'INTEGER DEFAULT 0');
addCol('products', 'sold_ngoai', 'INTEGER DEFAULT 0'); // lượt bán ngoài web chủ shop điền theo sổ giấy; khách thấy sold + sold_ngoai
addCol('banners', 'den', "TEXT DEFAULT ''"); // ngày cuối hiện banner (YYYY-MM-DD), qua ngày tự ẩn; trống = luôn hiện
addCol('products', 'khong_uu_dai', 'INTEGER DEFAULT 0'); // 1 = không áp dụng chương trình nào (flash sale, mã, quà, combo, CTKM, voucher, điểm…)
addCol('products', 'preorder', 'INTEGER DEFAULT 0'); // 1 = hàng đặt trước (shop gọi xác nhận ngày giao)
// Bảng "Thông tin sản phẩm"
addCol('products', 'responsible', "TEXT DEFAULT ''"); // Tổ chức chịu trách nhiệm về hàng hoá
addCol('products', 'ages', "TEXT DEFAULT ''");        // Độ tuổi
addCol('products', 'needs', "TEXT DEFAULT ''");       // Nhu cầu
addCol('products', 'expiry', "TEXT DEFAULT ''");      // Hạn sử dụng (trống = dùng câu mặc định trong Cài đặt)
addCol('products', 'docs', "TEXT DEFAULT '[]'");      // Giấy tờ: [{title, url}]
addCol('products', 'cover', "TEXT DEFAULT ''");       // Ảnh bìa riêng (thẻ sản phẩm + ảnh đầu trang chi tiết); trống = ảnh đầu tiên
addCol('orders', 'promo', "TEXT DEFAULT ''");
addCol('orders', 'paid_at', "TEXT DEFAULT ''");          // Gói 05: đã nhận chuyển khoản lúc nào
addCol('orders', 'client_order_id', "TEXT DEFAULT ''");  // Gói 05: mã máy khách tạo – chống tạo trùng đơn
// Khách từ CRM: chi tiêu / số đơn mua trước khi có web (CRM đẩy qua /api/crm/customers)
db.exec(`CREATE TABLE IF NOT EXISTS crm_customers (phone TEXT PRIMARY KEY, name TEXT DEFAULT '', email TEXT DEFAULT '', address TEXT DEFAULT '',
  spent INTEGER DEFAULT 0, orders INTEGER DEFAULT 0, note TEXT DEFAULT '', updated_at TEXT DEFAULT (datetime('now','localtime')))`);         // Gói 09: tóm tắt khuyến mãi của đơn (mã, quà, combo, flash sale)

// Hàm tiện dụng
const all = (sql, ...p) => db.prepare(sql).all(...p);
const get = (sql, ...p) => db.prepare(sql).get(...p);
const run = (sql, ...p) => db.prepare(sql).run(...p);
function tx(fn) {
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

// Thêm / sửa theo object: chỉ nhận các cột cho phép
function insert(table, obj) {
  const k = Object.keys(obj);
  return run(`INSERT INTO ${table} (${k.join(',')}) VALUES (${k.map(() => '?').join(',')})`, ...k.map(x => obj[x])).lastInsertRowid;
}
function update(table, id, obj) {
  const k = Object.keys(obj);
  if (k.length) run(`UPDATE ${table} SET ${k.map(x => x + '=?').join(',')} WHERE id=?`, ...k.map(x => obj[x]), id);
}

// Cài đặt cửa hàng
const DEFAULT_SETTINGS = {
  name: 'Polome', slogan: 'Mua một nơi, chăm cả nhà', logo: '', favicon: '',
  hotline: '0393 226 266', email: 'polome.jsc@gmail.com', address: 'Số 2A, đường 3.7/1 khu đô thị Gamuda Yên Sở, Phường Hoàng Mai, Thành phố Hà Nội, Việt Nam', hours: '8:00 – 21:00 (T2 – CN)',
  zalo: '0393226266', facebook: '', tiktok: '', youtube: '', instagram: '',
  topbar: 'Miến gà sấy thăng hoa – nấu 3 phút như quán · Phí ship từ 30K · Thanh toán khi nhận hàng · Đổi trả 7 ngày',
  ship_fee: 30000, freeship_min: 0, primary: '#CC4318',
  seo_title: '', seo_desc: 'Miến gà sấy thăng hoa, đặc sản, đồ ăn vặt và thực phẩm chính hãng. Giao nhanh toàn quốc, thanh toán khi nhận hàng.',
  flash_title: 'Giá sốc hôm nay', flash_end: '', food_title: 'Món ngon nổi bật', food_img: '',
  // Thông tin pháp lý người bán – bắt buộc công khai trên website bán hàng (Luật Thương mại điện tử 2025)
  company: 'CÔNG TY CỔ PHẦN SẢN XUẤT VÀ THƯƠNG MẠI POLO ME', company_en: 'POLO ME PRODUCTION AND TRADING JOINT STOCK COMPANY',
  tax_code: '0111720758', license: '', representative: 'TA TẤN SANG', bct_link: '',
  // Bảng "Thông tin sản phẩm" – câu mặc định cho mọi sản phẩm
  distributor: '', expiry_note: 'Còn tối thiểu 6 tháng kể từ ngày giao',
  price_note: 'Đã bao gồm thuế (nếu có) và phí đóng gói, chưa bao gồm phí vận chuyển',
};
function settings() {
  const s = { ...DEFAULT_SETTINGS };
  for (const r of all('SELECT key, value FROM settings')) {
    try { s[r.key] = JSON.parse(r.value); } catch { s[r.key] = r.value; }
  }
  return s;
}
function saveSettings(obj) {
  const st = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  for (const [k, v] of Object.entries(obj)) st.run(k, JSON.stringify(v));
}

module.exports = { db, all, get, run, tx, insert, update, settings, saveSettings };
