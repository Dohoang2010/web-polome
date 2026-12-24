// CTKM ngành Foods (theo thông báo tháng 12/2026): giá theo số lượng Bò, Miến gà theo thùng, combo Bò + Miến, phí ship theo số thùng, quà.
// Luật & con số sửa ở Admin › CTKM Foods (lưu settings.ctkm_foods). Máy chủ tính, không tin trình duyệt.
// Không cộng dồn với mã giảm giá % / tiền: web chọn ưu đãi lợi hơn cho khách.
const { settings, saveSettings } = require('./db');

const DEFAULT = {
  on: true, from: '2026-12-01', to: '2026-12-31', name: 'CTKM Foods tháng 12',
  boSlugs: 'bo-xuyen-tieu-chef-hai-200g',               // các sản phẩm Bò (xuyên tiêu, sa hoả, men tỏi…), cách nhau dấu phẩy
  mienSlug: 'mien-ga-say-thang-hoa-masterchef-pham-tuan-hai',
  bo: [[2, 5], [3, 8], [5, 10]],                         // [từ số gói, % giảm]
  mienPrice2: 390000,                                    // giá/thùng khi mua từ 2 thùng (hoặc trong combo)
  mienShip: [[3, 0]],                                    // [từ số thùng, phí ship] – chỉ áp khi rẻ hơn phí ship thường. 17/12/2026: chủ giữ freeship từ 3 thùng, bỏ ship 20k cho 2 thùng
  mienGiftFrom: 5, mienGift: '1 hộp Miến gà sấy thăng hoa',
  combo: [[3, 8], [4, 10]],                              // combo Bò + Miến: [từ tổng số món (gói Bò + thùng Miến), % giảm]; 1 Bò + 1 Miến = Bò giá gốc + Miến giá thùng combo
  saleDay: false, saleGift: '1 lọ muối xuyên tiêu',      // bật "Hôm nay là ngày sale" → tặng thêm
  saleDates: '2026-12-12',                               // ngày sale tự bật (YYYY-MM-DD, cách nhau dấu phẩy) – không cần bấm tay
};
const today = () => new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 10);
// Luật gốc (trang admin sửa luật này). `dot` = đợt sale hẹn ngày { from, to, name, bo… }: trong đợt thì đè lên luật gốc, hết đợt tự về luật gốc.
const raw = () => ({ ...DEFAULT, ...(settings().ctkm_foods || {}) });
const inDot = c => !!(c.dot && c.dot.from && c.dot.to && today() >= c.dot.from && today() <= c.dot.to);
const cfg = () => { const c = raw(); return inDot(c) ? { ...c, ...c.dot } : c; };
const active = c => c.on && (!c.from || today() >= c.from) && (!c.to || today() <= c.to);
// Ngày sale: bấm tay ở Admin, hoặc hôm nay trùng 1 ngày trong saleDates
const saleDates = c => String(c.saleDates || '').split(/[\s,;]+/).filter(Boolean);
const saleToday = c => !!c.saleDay || saleDates(c).includes(today());
const tier = (list, n) => list.filter(([min]) => n >= min).reduce((v, [, x]) => x, null);
// "2 gói", "2 thùng miến" → 2; không có số → 1
const unitsOf = label => { const m = String(label || '').match(/^\s*(\d+)/); return m ? Number(m[1]) : 1; };

/**
 * Áp CTKM lên báo giá q (dạng Polome) – sửa q tại chỗ: discount, shipping, total, ctkm {discount, text, gifts}.
 * @param {object} q kết quả shop.quoteFull (trước khi tính lại tổng)
 * @param {Array} lines dòng hàng gốc (slug, variant, qty, price)
 */
function apply(q, lines) {
  const c = cfg(); if (!active(c)) return null;
  lines = lines.filter(l => !l.noPromo); // sản phẩm shop đánh dấu "không áp dụng ưu đãi"
  const boSet = new Set(String(c.boSlugs).split(',').map(s => s.trim()).filter(Boolean));
  const bo = lines.filter(l => boSet.has(l.slug)), mien = lines.filter(l => l.slug === c.mienSlug);
  const boN = bo.reduce((n, l) => n + unitsOf(l.variant) * l.qty, 0), mienN = mien.reduce((n, l) => n + unitsOf(l.variant) * l.qty, 0);
  if (!boN && !mienN) return null;
  const boTotal = bo.reduce((s, l) => s + l.price * l.qty, 0), mienTotal = mien.reduce((s, l) => s + l.price * l.qty, 0);
  const mienAt = n => Math.max(0, mienTotal - c.mienPrice2 * n); // phần giảm khi tính Miến theo giá thùng ưu đãi
  let discount = 0, text = '';
  if (boN && mienN) {
    const pct = tier(c.combo, boN + mienN);
    if (pct) { discount = Math.round((boTotal + mienTotal) * pct / 100); text = `Combo Bò + Miến ${boN + mienN} món: giảm ${pct}%`; }
    const starter = mienAt(mienN); // Bò giá gốc + Miến giá thùng combo
    if (starter > discount) { discount = starter; text = `Combo Bò + Miến: Miến gà ${c.mienPrice2.toLocaleString('vi-VN')}₫/thùng`; }
  } else if (boN) {
    const pct = tier(c.bo, boN);
    if (pct) { discount = Math.round(boTotal * pct / 100); text = `Mua ${boN} gói Bò: giảm ${pct}%`; }
  } else if (mienN >= 2) { discount = mienAt(mienN); text = `Mua ${mienN} thùng Miến gà: ${c.mienPrice2.toLocaleString('vi-VN')}₫/thùng`; }
  // phí ship theo số thùng Miến (chỉ khi rẻ hơn phí ship đang tính)
  let ship = null;
  if (mienN && !boN) { const f = tier(c.mienShip, mienN); if (f !== null && f < q.shipping) ship = f; }
  const gifts = [];
  if (mienN >= c.mienGiftFrom && c.mienGift) gifts.push(c.mienGift);
  if (saleToday(c) && c.saleGift) gifts.push(c.saleGift + ' (ngày sale)');
  if (!discount && ship === null && !gifts.length) return null;
  return { name: c.name, discount: Math.round(discount), ship, gifts, text: [text, ship !== null ? `phí ship ${ship ? ship.toLocaleString('vi-VN') + '₫' : 'miễn phí'}` : '', gifts.length ? 'tặng ' + gifts.join(' + ') : ''].filter(Boolean).join(' · ') };
}

module.exports = { DEFAULT, raw, inDot, cfg, active, saleDates, saleToday, apply, unitsOf, save: c => saveSettings({ ctkm_foods: c }) };
