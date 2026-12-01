// QUÀ TẶNG & VỊ QUÀ (thuần) – chuyển từ HCK giftBox(g, chonVi, viDangChon, chonGiam) (js/app.js) và phần gửi đơn
// qua: { soQua, ten, vi, chuongTrinh, moTa: `${moTa} (${vi})` } (checkout.html). Việc chọn quà nào / mốc nào do gói 09 (tinhGio) làm.

/**
 * Dữ liệu khối quà ở giỏ / thanh toán, từ kết quả gift của gói 09.
 * @param {object|null} g r.gift của tinhGio (gói 09)
 * @returns {null | { state:'gift'|'hint'|'blocked', title, reason, hint, blockedReason, choice, orDiscountPct, orDiscountAmount,
 *   items:[{ programmeId, name, qty, options:string[], chosen }], text }}
 */
export function giftView(g) {
  if (!g) return null;
  if (g.blockedReason) return { state: 'blocked', title: 'Quà tặng', blockedReason: g.blockedReason, hint: '', items: [], text: '' };
  if (!g.qty) return g.hint ? { state: 'hint', title: 'Quà tặng của shop', hint: g.hint, items: [], text: '' } : null;
  const items = [{ programmeId: g.programmeId, name: g.name, qty: g.qty, options: g.options || [], chosen: g.chosen || '' },
    ...(g.extras || []).map((x) => ({ programmeId: x.programmeId, name: x.name, qty: x.qty, options: x.options || [], chosen: x.chosen || '' }))];
  return { state: 'gift', title: `Đơn này được tặng ${g.description}`, reason: g.reason || '', hint: g.hint || '', blockedReason: '',
    choice: g.choice === 'giam' ? 'giam' : 'qua', orDiscountPct: g.orDiscountPct || 0, orDiscountAmount: g.orDiscountAmount || 0,
    items, text: g.text || '' };
}

/**
 * Câu quà tặng để in vào tin báo đơn (Zalo / email / Telegram của shop) và cột "Quà tặng" ở trang quản trị đơn.
 * Nhận k.summary của gói 09 (placeOrder) hoặc đơn Polome đã lưu summary trong cột promo / km.
 * @returns {string} '' khi đơn không có quà
 */
export function orderGiftText(summary) {
  const g = summary && (summary.gift || (summary.km && summary.km.gift));
  if (!g) return '';
  if (g.text) return g.text;
  return [g.description, g.chosen].filter(Boolean).join(' – ');   // đơn lưu trước khi có gift.text
}
