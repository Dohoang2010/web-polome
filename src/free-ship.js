// Freeship cả đơn khi có từ 1 HỘP váng sữa canxi Calciumore 90 gói (chủ shop 31/12/2026, chạy đến khi báo tắt → BAT = false).
// Tính cả combo canxi + D3K2, canxi + men Sysy. KHÔNG tính gói lẻ "30 gói (không hộp)" hay men / D3K2 mua riêng.
// Nhận theo TÊN phân loại, không theo thứ tự. src/khuyen-mai.js trả phí ship 0 khi coHop → mọi chỗ báo giá và đặt đơn cùng ăn theo.
const BAT = true;
const CANXI = 'vang-sua-canxi-huu-co-calciumore';
const coHop = (slug, label) => {
  const t = String(label || '').normalize('NFC');
  return BAT && (/\d\s*hộp (lẻ )?váng sữa|váng sữa 90 gói/i.test(t) || (slug === CANXI && /^\s*\d+ hộp/i.test(t)));
};
/** Sản phẩm có ít nhất 1 phân loại được freeship → trang sản phẩm ghi dòng freeship. */
const coBan = (p) => (p.variants || []).some((v) => coHop(p.slug, v.label));
module.exports = { BAT, coHop, coBan };
