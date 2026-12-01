// LUẬT VÍ ĐIỂM + THƯỞNG GIỚI THIỆU (thuần, không I/O) – như `viDiem`, `ghiDiem`, `apiGtGiuCho`, `xuLyDiemGT` của shop cũ.
import { int } from './util.js';
import { HOLD, LEDGER } from './labels.js';

/**
 * Số dư của 1 khách từ sổ cái (như `viDiem`).
 * entries: các dòng sổ điểm của khách; holds: các giữ chỗ của khách.
 * khaDung = soDu − điểm đang giữ cho đơn chưa xử lý.
 */
export function walletSummary(entries, holds = []) {
  const w = { balance: 0, earned: 0, spent: 0, held: 0, count: 0, lastAt: null };
  for (const e of entries) {
    const d = int(e.points); w.balance += d; w.count++;
    if (e.type === LEDGER.EARN || (e.type === LEDGER.ADJUSTMENT && d > 0)) w.earned += d;
    if (e.type === LEDGER.SPEND) w.spent += -d;
    if (e.type === LEDGER.REFUND) w.spent -= d;
    if (!w.lastAt || e.at > w.lastAt) w.lastAt = e.at;
  }
  for (const h of holds) if (h.status === HOLD.HELD) w.held += int(h.points);
  w.available = Math.max(0, w.balance - w.held);
  return w;
}

/** Một giao dịch mới có hợp lệ không: điểm khác 0, số dư không bao giờ âm (như `ghiDiem`). */
export function checkLedgerWrite(balanceBefore, points) {
  const d = int(points);
  if (!d) return { ok: true, noop: true };
  if (balanceBefore + d < 0) return { ok: false, code: 'INSUFFICIENT', msg: `Số điểm vượt quá số dư (${balanceBefore} điểm)` };
  return { ok: true, after: balanceBefore + d };
}

/**
 * Số điểm được dùng cho 1 đơn (như `apiGtGiuCho`):
 * ≤ điểm khách muốn dùng, ≤ điểm khả dụng,
 * ≤ (tiền hàng − giảm giới thiệu − giảm khác − giảm voucher) / giá trị điểm,
 * ≤ tiền hàng × % tối đa / giá trị điểm.
 */
export function maxRedeemPoints({ goodsTotal, referralDiscount = 0, otherDiscount = 0, voucherDiscount = 0, maxPercent, pointValue, available, wanted }) {
  const gtd = Number(pointValue) || 1; const g = Math.max(0, int(goodsTotal));
  const cap = Math.min(Math.floor(Math.max(0, g - int(referralDiscount) - int(otherDiscount) - int(voucherDiscount)) / gtd), Math.floor(g * (Number(maxPercent) || 0) / 100 / gtd));
  return Math.max(0, Math.min(int(wanted), int(available), cap));
}

/** Tiền giảm giới thiệu cho đơn đầu: làm tròn tiền hàng × %giảm. */
export const referralDiscount = (goodsTotal, pct) => Math.round(Math.max(0, int(goodsTotal)) * (Number(pct) || 0) / 100);

/** Điểm thưởng giới thiệu: làm tròn xuống (giá trị tính thưởng × %thưởng / giá trị điểm). */
export const referralRewardPoints = (base, pct, pointValue) => Math.floor(Math.max(0, int(base)) * (Number(pct) || 0) / 100 / (Number(pointValue) || 1));

/**
 * Giá trị tính thưởng thực tế: tổng đơn cuối thấp hơn tổng lúc đặt quá 1.000đ (hoàn một phần) → trừ phần chênh.
 * finalTotal = 0 / không có → giữ nguyên.
 */
export function effectiveBase(base, orderTotal, finalTotal) {
  const b = int(base); const o = int(orderTotal); const f = int(finalTotal);
  return o && f && o - f > 1000 ? Math.max(0, b - (o - f)) : b;
}

/**
 * Thu hồi điểm thưởng (như phần "Đã thưởng" của `xuLyDiemGT`):
 * cần thu `awarded − target`, nhưng chỉ thu được tối đa số dư hiện còn (khách có thể đã dùng bớt).
 */
export function reversal(awarded, target, balance) {
  const need = int(awarded) - int(target);
  if (need <= 0) return { take: 0, need: 0, partial: false };
  const take = Math.min(need, Math.max(0, int(balance)));
  return { take, need, partial: take < need };
}
