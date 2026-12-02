// Đặt banner miến gà (CTKM) lên đầu trang Giới thiệu; đã có banner cũ thì thay bằng bản mới.
// Dùng: node tools/add-about-banner.js
try { process.loadEnvFile(); } catch {}
const { get, run } = require('../src/db');
const { BANNER } = require('../src/policies');

const p = get("SELECT id, content FROM pages WHERE slug = 'gioi-thieu'");
if (!p) { console.log('Không có trang gioi-thieu'); process.exit(0); }
const rest = p.content.replace(/<a class="about-banner"[\s\S]*?<\/a>\n?/, '');
run("UPDATE pages SET content = ?, updated_at = datetime('now','localtime') WHERE id = ?", BANNER + '\n' + rest, p.id);
console.log('Đã đặt banner miến (CTKM) lên trang Giới thiệu.');
