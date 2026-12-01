// Điền bảng "Thông tin sản phẩm" (thương hiệu, độ tuổi, nhu cầu, đơn vị chịu trách nhiệm, giấy tờ) cho sản phẩm đã có.
// CHỈ ĐIỀN Ô ĐANG TRỐNG – không ghi đè những gì đã sửa trong Admin. Khớp sản phẩm theo tên đầy đủ.
// Dùng: node tools/import-info.js <info.json> <thư mục giấy tờ>
// JSON: [{ name, brand, ages, needs, responsible, docs: [{ title, file (đường dẫn trong thư mục giấy tờ) }] }]
try { process.loadEnvFile(); } catch {}
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { get, update, tx } = require('../src/db');

const [file, dir] = process.argv.slice(2);
if (!file || !dir) { console.log('Dùng: node tools/import-info.js <info.json> <thư mục giấy tờ>'); process.exit(1); }
const OUT = path.join(__dirname, '..', 'public', 'uploads', 'giay-to');
fs.mkdirSync(OUT, { recursive: true });

// Chép file giấy tờ; file trùng nội dung chỉ lưu 1 lần
function copyDoc(rel) {
  const src = path.join(dir, rel);
  if (!fs.existsSync(src)) { console.log('  ! thiếu file', rel); return null; }
  const hash = crypto.createHash('sha1').update(fs.readFileSync(src)).digest('hex').slice(0, 8);
  const name = hash + '-' + path.basename(rel).toLowerCase().replace(/[^a-z0-9.-]+/g, '-');
  if (!fs.existsSync(path.join(OUT, name))) fs.copyFileSync(src, path.join(OUT, name));
  return '/uploads/giay-to/' + name;
}

let done = 0, notFound = 0;
tx(() => {
  for (const it of JSON.parse(fs.readFileSync(file, 'utf8'))) {
    const p = get('SELECT * FROM products WHERE name = ?', it.name);
    if (!p) { notFound++; continue; }
    const data = {};
    for (const k of ['brand', 'ages', 'needs', 'responsible']) if (!p[k] && it[k]) data[k] = it[k];
    if ((p.docs || '[]') === '[]' && it.docs && it.docs.length) {
      const docs = [...it.docs].sort((a, b) => a.file.localeCompare(b.file)).map(d => ({ title: d.title, url: copyDoc(d.file) })).filter(d => d.url);
      if (docs.length) data.docs = JSON.stringify(docs);
    }
    if (Object.keys(data).length) { update('products', p.id, data); done++; }
  }
});
console.log(`Đã điền thông tin cho ${done} sản phẩm. Không tìm thấy (khác tên): ${notFound}.`);
