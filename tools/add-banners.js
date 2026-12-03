// Thêm 4 banner trang chủ (12/2026). Chạy lại không bị trùng. Dùng: node tools/add-banners.js
try { process.loadEnvFile(); } catch {}
const { get, insert } = require('../src/db');
[
  ['Cơm cháy giòn rụm – ăn là ghiền', 'Cơm cháy chà bông, phô mai & BBQ – nhâm nhi cả nhà đều mê', '/img/sample/com-chay-phomai.jpg', '/san-pham/com-chay-nuong-vi-pho-mai-bbq-200g', 'Mua ngay', '#FFF0C9'],
  ['Lợn đen khói mơ Tây Bắc', 'Gác bếp chuẩn vị núi rừng – đãi khách, làm quà đều sang', '/img/sample/lon-den-khoi-mo.jpg', '/san-pham/lon-den-khoi-mo-tay-bac-200g', 'Xem ngay', '#F6DCCB'],
  ['Sữa & dinh dưỡng cho bé', 'Sữa dê, nước ép hữu cơ, vitamin – chọn đúng cho bé yêu', '/img/sample/13899935993.jpg', '/danh-muc/cho-be', 'Khám phá', '#E3EEFB'],
  ['Đẹp da mỗi ngày', 'Kem dưỡng, mặt nạ, collagen chính hãng – giá tốt', '/uploads/mx4bv3i5ca4fbe.jpg', '/danh-muc/my-pham', 'Xem ngay', '#FCE4EC'],
].forEach(([title, subtitle, image, link, button, color], i) => {
  if (get('SELECT 1 FROM banners WHERE title = ?', title)) return;
  insert('banners', { title, subtitle, image, link, button, color, position: 'hero', sort: 4 + i, active: 1 });
  console.log('+ ' + title);
});
