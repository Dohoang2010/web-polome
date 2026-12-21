// Ảnh món thật (không khung, không chữ) cho thẻ sản phẩm Food: rê chuột → đổi sang ảnh món; điện thoại → hiện sẵn ảnh món.
// Thêm món: chép ảnh vuông 480px vào public/img/mon rồi thêm 1 dòng slug: tên tệp.
const MON = {
  'mien-ga-say-thang-hoa-masterchef-pham-tuan-hai': 'mien-ga',
  'bo-xuyen-tieu-chef-hai-200g': 'bo-xuyen-tieu',
  'com-chay-cha-bong-noi-oi-300g': 'com-chay-cha-bong',
  'com-chay-nuong-vi-pho-mai-bbq-200g': 'com-chay-pho-mai',
  'granola-fuwa-saku-nhat-ban-200g': 'granola',
  'tao-do-hoang-gia-hotan-tan-cuong-goi-1kg': 'tao-do',
};
const anhMon = slug => (MON[slug] ? `/img/mon/${MON[slug]}.jpg?v=1` : '');
const theMon = (slug, ten = '') => (MON[slug] ? `<img class="mon" src="${anhMon(slug)}" alt="${String(ten).replace(/[&<>"]/g, " ")} – món thật" loading="lazy" width="300" height="300">` : '');
module.exports = { MON, anhMon, theMon };
