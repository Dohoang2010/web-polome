// Cập nhật thông tin công ty Polome + trang Chính sách thanh toán (12/2026). STK ngân hàng KHÔNG ở đây: nhập trong Admin › Cài đặt.
// Dùng: node tools/update-company.js
try { process.loadEnvFile(); } catch {}
const { all, run, saveSettings } = require('../src/db');
saveSettings({
  company: 'CÔNG TY CỔ PHẦN SẢN XUẤT VÀ THƯƠNG MẠI POLO ME', company_en: 'POLO ME PRODUCTION AND TRADING JOINT STOCK COMPANY',
  tax_code: '0111720758', representative: 'TA TẤN SANG', hotline: '0393 266 266', zalo: '0832144444', email: 'polome.jsc@gmail.com',
  address: 'Số 2A, đường 3.7/1 khu đô thị Gamuda Yên Sở, Phường Hoàng Mai, Thành phố Hà Nội, Việt Nam',
});
const pay = require('../src/policies').find(p => p.slug === 'chinh-sach-thanh-toan');
run('UPDATE pages SET content = ? WHERE slug = ?', pay.content.trim(), pay.slug);
const A = '<li>Tên người bán: <b>{company}</b> (tên giao dịch: {name})</li>';
for (const p of all('SELECT id, content FROM pages')) if (p.content.includes(A) && !p.content.includes('{company_en}'))
  run('UPDATE pages SET content = ? WHERE id = ?', p.content.replace(A, A + '\n<li>Tên tiếng Anh: {company_en}</li>'), p.id);
console.log('Đã cập nhật thông tin công ty + trang thanh toán');
