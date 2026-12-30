// Ảnh người dùng thật gắn vào khối chương trình ở tab Tết. Hiện chỉ có miến: ảnh bìa video TikTok của các kênh đã ăn thử (danh sách ở src/landing.js).
// KHÔNG dùng ảnh KOC / KOL / khách của Hương Chất Kids trên Polome (chủ shop yêu cầu 30/12/2026).
const { KOC } = require('./landing');
const MIEN = { tua: `${KOC.length} kênh ẩm thực đã ăn thử`, anh: KOC.map(([img, ten, kenh, id]) => ({ src: `/img/koc/${img}.webp`, ten, link: `https://www.tiktok.com/@${kenh}/video/${id}` })) };
const anhThat = b => (b.products[0] && b.products[0].priority >= 100 ? MIEN : null);
module.exports = { anhThat };
