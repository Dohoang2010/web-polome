// Nhập thêm sản phẩm từ file JSON + thư mục ảnh. CHỈ THÊM MỚI: sản phẩm trùng slug thì bỏ qua, không xoá / ghi đè gì.
// Dùng: node tools/import-products.js <products.json> <thư mục ảnh>
// JSON: [{ name, short, cat (slug danh mục), price, old_price, stock, sold, rating, images: ['a.jpg'], description, highlights, usage, unit, origin, variants: [{label, price, old_price}] }]
try { process.loadEnvFile(); } catch {}
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { get, insert, tx } = require('../src/db');
const { slugify, searchText } = require('../src/util');

// Danh mục mới nếu chưa có (đứng sau nhóm Food)
const NEW_CATS = {
  'cham-soc-be': ['Chăm sóc bé', '🛁', 'Dung dịch vệ sinh, chăm sóc cho bé'],
  'thoi-trang': ['Thời trang', '👗', 'Đồ lót mỏng nhẹ, an toàn cho da'],
  'cho-me': ['Dành cho mẹ', '💆‍♀️', 'Chống nắng, serum, collagen, chăm sóc mẹ'],
};

const [file, imgDir] = process.argv.slice(2);
if (!file || !imgDir) { console.log('Dùng: node tools/import-products.js <products.json> <thư mục ảnh>'); process.exit(1); }
const items = JSON.parse(fs.readFileSync(file, 'utf8'));
const UP = path.join(__dirname, '..', 'public', 'uploads');
fs.mkdirSync(UP, { recursive: true });

let added = 0, skipped = 0;
tx(() => {
  const catId = slug => {
    let c = get('SELECT id FROM categories WHERE slug = ?', slug);
    if (!c && NEW_CATS[slug]) {
      const [name, icon, description] = NEW_CATS[slug];
      const sort = get('SELECT COALESCE(MAX(sort),0) + 1 s FROM categories').s;
      c = { id: insert('categories', { name, slug, icon, description, sort }) };
      console.log('+ danh mục', name);
    }
    return c ? c.id : null;
  };
  for (const p of items) {
    const slug = slugify(p.short || p.name);
    if (get('SELECT 1 FROM products WHERE slug = ?', slug)) { skipped++; continue; }
    // Chép ảnh vào uploads (tên ngẫu nhiên) và đưa vào Thư viện ảnh
    const images = (p.images || []).map(f => {
      const src = path.join(imgDir, f);
      if (!fs.existsSync(src)) return null;
      const name = Date.now().toString(36) + crypto.randomBytes(3).toString('hex') + path.extname(f).toLowerCase();
      fs.copyFileSync(src, path.join(UP, name));
      const url = '/uploads/' + name;
      insert('media', { url, name: f, size: fs.statSync(src).size });
      return url;
    }).filter(Boolean);
    const v0 = (p.variants || [])[0];
    insert('products', {
      name: p.name, slug, category_id: catId(p.cat), price: v0 ? v0.price : p.price, old_price: v0 ? v0.old_price || 0 : p.old_price || 0,
      stock: p.stock || 0, sold: p.sold || 0, rating: p.rating || 5, short_desc: p.short || '', description: p.description || '',
      usage: p.usage || '', highlights: p.highlights || '', images: JSON.stringify(images), variants: JSON.stringify(p.variants || []),
      unit: p.unit || '', origin: p.origin || '', priority: 0, featured: 0, active: 1, search: searchText(p.name, p.short, slug),
    });
    added++;
  }
});
console.log(`Đã thêm ${added} sản phẩm, bỏ qua ${skipped} sản phẩm đã có.`);
