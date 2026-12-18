// Nối gói 12 "Nội dung & ảnh" (modules/noi-dung) với Polome.
// Dùng: Cẩm nang (bài viết /cam-nang), Menu chính, SEO từng trang, Ảnh bìa (tách nền AI TẮT).
// Không dùng: Banner, Thư viện ảnh, trang /trang/* của gói – Polome đã có (Admin › Banner, Thư viện ảnh, Trang nội dung).
// Trả về Promise (gói khởi tạo bất đồng bộ).
const path = require('path');
const { createNoiDungAnh, createJsonStore } = require('../modules/noi-dung/server/index.js');
const { all, get, update, settings } = require('./db');
const { dataFile, imgV } = require('./util');

// Ảnh của bài viết: trong public/uploads (nginx phục vụ, có trong bản sao lưu hằng ngày)
process.env.POLOME_ND_MEDIA_DIR ||= path.join(__dirname, '..', 'public', 'uploads', 'noi-dung');
process.env.POLOME_ND_MEDIA_URL ||= '/uploads/noi-dung';
process.env.POLOME_ND_SITE_URL ||= process.env.SITE_URL || 'https://polome.vn';
process.env.POLOME_ND_SHOP_NAME ||= settings().name;

module.exports = createNoiDungAnh({
  store: createJsonStore(dataFile('noi-dung')),
  // Đầu ảnh bìa: logo vương miện + "POLOME VIỆT NAM" (font Cinzel vẽ sẵn thành PNG, vì ảnh SVG không tải được font web)
  config: { brandHeader: { light: path.join(__dirname, '..', 'public', 'img', 'cover-brand-light.png'), dark: path.join(__dirname, '..', 'public', 'img', 'cover-brand-dark.png') } },
  hooks: {
    imageLib: null, // chưa cài sharp: PNG thu nhỏ bằng Node, JPG giữ nguyên
    listProducts: async () => all('SELECT p.*, c.slug cat FROM products p LEFT JOIN categories c ON c.id = p.category_id').map(p => ({
      id: p.id, name: p.name, slug: p.slug, price: p.price, oldPrice: p.old_price, category: p.cat || '',
      image: imgV(JSON.parse(p.images || '[]')[0] || ''), hidden: !p.active })),
    // "Dùng ảnh này" ở Admin › Ảnh bìa sản phẩm → thành ảnh bìa của sản phẩm (ô Ảnh bìa ở trang sửa sản phẩm), đứng đầu danh sách ảnh
    setProductCover: async (productId, { url }) => {
      const p = get('SELECT id, cover, images FROM products WHERE id = ?', Number(productId)); if (!p || !url) return;
      const cover = String(url).replace(/\?v=\d+$/, '');
      const rest = JSON.parse(p.images || '[]').filter(u => u !== cover && u !== p.cover);
      update('products', p.id, { cover, images: JSON.stringify([cover, ...rest]) });
    },
  },
});
