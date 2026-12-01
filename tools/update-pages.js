// Ghi nội dung trang chính sách mới nhất (src/policies.js) vào database đang chạy.
// Trang chưa có → thêm. Trang đã có → thay nội dung (sao lưu DB trước!). Trang khác do admin tự tạo không bị đụng tới.
// Dùng: node tools/update-pages.js
try { process.loadEnvFile(); } catch {}
const { get, insert, update } = require('../src/db');
const pages = require('../src/policies');
const now = new Date().toLocaleString('sv-SE');
pages.forEach((p, i) => {
  const old = get('SELECT id FROM pages WHERE slug = ?', p.slug);
  if (old) update('pages', old.id, { title: p.title, content: p.content.trim(), sort: i + 1, updated_at: now });
  else insert('pages', { slug: p.slug, title: p.title, content: p.content.trim(), sort: i + 1, in_footer: 1 });
  console.log((old ? '~ ' : '+ ') + p.title);
});
