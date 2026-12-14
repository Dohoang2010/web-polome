// Nhãn nhỏ dưới thẻ sản phẩm: "👶 1 tuổi → cả gia đình" (theo nhãn độ tuổi gói 04), không có nhãn tuổi → "Cả gia đình".
const START = { '0-6m': 'Sơ sinh', '6-12m': '6 tháng', '1-3y': '1 tuổi', '3-6y': '3 tuổi', '6-12y': '6 tuổi', '12-18y': '12 tuổi' };
const END = { '0-6m': '6 tháng', '6-12m': '12 tháng', '1-3y': '3 tuổi', '3-6y': '6 tuổi', '6-12y': '12 tuổi' };
const ORDER = Object.keys(START);
let map = null;
// Mỹ phẩm / thời trang không có nhãn tuổi → không hiện nhãn ("Cả gia đình" trên áo ngực, nước hoa nghe lạ).
module.exports = function cardTag(slug, catSlug) {
  if (!map) { map = new Map(); try { for (const x of require('../modules/loc-ship/data/san-pham-meta.json').sanPham) map.set(x.slug, x.doTuoi || []); } catch { /* không có file */ } }
  const ages = ORDER.filter(k => (map.get(slug) || []).includes(k));
  if (!ages.length) return ['my-pham', 'thoi-trang'].includes(catSlug) ? '' : '👨‍👩‍👧 Cả gia đình';
  const a = ages[0], b = ages[ages.length - 1];
  return '👶 ' + START[a] + ' → ' + (b === '12-18y' ? 'cả gia đình' : END[b]);
};
