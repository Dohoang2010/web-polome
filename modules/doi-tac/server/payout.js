// TRẠNG THÁI ĐƠN, KỲ THANH TOÁN, THUẾ TNCN (thuần).
// Quy tắc giống HCK (`xuLyAff`, `chotKy`):
//  - Đơn "Chờ giao" → shop báo Đã giao → chờ đủ N ngày đổi trả (mặc định 7) → vào kỳ thanh toán.
//  - Chờ giao mà huỷ → "Đã huỷ", không tính.
//  - Đã giao rồi hoàn hàng → "Hoàn hàng": chưa trả thì bỏ; đã vào kỳ rồi thì TRỪ LẠI ở kỳ sau.
//  - Chốt kỳ từ ngày trả hằng tháng (mặc định ngày 10), mỗi tháng một lần: mỗi đối tác (đã duyệt hoặc đã khoá) gom
//    đơn Đã giao có ngày giao ≤ (ngày chốt − N ngày) chưa vào kỳ nào, cộng khoản trừ do hoàn hàng.
//    Tổng ≤ 0 → không lập kỳ, dồn sang tháng sau.
//  - Thuế TNCN: cá nhân, khoản chi mỗi lần từ ngưỡng (mặc định 2.000.000đ) → khấu trừ tỉ lệ (mặc định 10%).
//    Không khấu trừ: đã nộp cam kết 08/CK-TNCN, hoặc doanh nghiệp / hộ kinh doanh xuất hoá đơn.
//    HCK dựa trên Thông tư 111/2013/TT-BTC, Điều 25. Kế toán cần xác nhận mức đang áp dụng.
import { DAY_MS, vnDay, vnMonth, vnYYMMDD } from './util.js';
import { ORDER_STATUS as OS, PARTNER_STATUS, PERIOD_STATUS } from './labels.js';

/**
 * Đổi trạng thái đơn của Polome (chữ tự do hoặc mã) về: delivered | cancelled | returned | return_requested | shipping | processing | ''.
 * Theo HCK `ttTuCRM`. Dev nên truyền thẳng 'delivered' / 'cancelled' / 'returned' cho chắc.
 */
export function mapHostStatus(raw) {
  const t = String(raw || '').normalize('NFC').toLowerCase().trim();
  if (!t) return '';
  if (['delivered', 'cancelled', 'returned'].includes(t)) return t;
  if (/huỷ|hủy|cancel/.test(t)) return 'cancelled';
  if (/đã hoàn hàng|hoàn hàng thành công|đã trả hàng|returned/.test(t)) return 'returned';
  if (/hoàn tất|thành công|đã giao|giao xong|đã nhận|success|delivered|completed/.test(t)) return 'delivered';
  if (/hoàn|trả hàng|return/.test(t)) return 'return_requested';
  if (/đang giao|vận chuyển|đang chuyển|đã gửi|bàn giao|shipping|in transit|giao hàng/.test(t)) return 'shipping';
  return 'processing';
}

/**
 * Áp trạng thái mới cho đơn đối tác.
 * @param {object} order bản ghi đơn đối tác
 * @param {string} rawStatus trạng thái từ Polome
 * @param {{at:number, goodsTotal?:number}} opt goodsTotal: tiền hàng cuối cùng nếu đã hoàn một phần trước khi giao xong
 * @returns {null | object} các trường cần cập nhật (null = không đổi)
 */
export function applyStatus(order, rawStatus, { at, goodsTotal } = {}) {
  const s = mapHostStatus(rawStatus);
  if (order.status === OS.PENDING && s === 'delivered') {
    const patch = { status: OS.DELIVERED, deliveredAt: at, updatedAt: at };
    const g = Number(goodsTotal);
    if (goodsTotal != null && Number.isFinite(g) && g >= 0 && g < order.goodsTotal) {
      // Hoàn một phần trước khi giao xong: tính lại theo % bình quân đã chốt lúc đặt (như HCK)
      patch.goodsTotal = Math.round(g);
      patch.commission = Math.round(patch.goodsTotal * Number(order.rate) / 100);
      patch.note = appendNote(order.note, `Tiền hàng giảm còn ${patch.goodsTotal} khi giao`);
    }
    return patch;
  }
  if (order.status === OS.PENDING && (s === 'cancelled' || s === 'returned')) {
    return { status: OS.CANCELLED, updatedAt: at };
  }
  if (order.status === OS.DELIVERED && (s === 'returned' || s === 'cancelled')) {
    return {
      status: OS.RETURNED, updatedAt: at,
      note: appendNote(order.note, order.periodId ? `Đã trả ở kỳ ${order.periodId} – trừ lại ở kỳ sau` : 'Hoàn hàng trước khi trả – không tính'),
    };
  }
  return null;
}
const appendNote = (a, b) => (a ? a + ' · ' : '') + b;

/** Thuế TNCN cho một lần chi trả. */
export function computeTax(taxable, taxType, config) {
  const t = Math.max(0, Math.round(Number(taxable) || 0));
  if (taxType === 'commit08') return { tax: 0, note: 'Không khấu trừ – đã có cam kết 08/CK-TNCN' };
  if (taxType === 'business') return { tax: 0, note: 'Không khấu trừ – doanh nghiệp / HKD xuất hoá đơn' };
  if (t >= Number(config.taxThreshold)) return { tax: Math.round(t * Number(config.taxRate) / 100), note: '' };
  return { tax: 0, note: `Dưới ngưỡng ${Number(config.taxThreshold).toLocaleString('vi-VN')}đ – không khấu trừ` };
}

/** Mốc ngày giao muộn nhất được vào kỳ chốt lúc `closeAt`. */
export const periodCutoff = (closeAt, returnDays) => closeAt - Number(returnDays) * DAY_MS;

/**
 * Lập kỳ thanh toán cho MỘT đối tác (chưa ghi gì).
 * @returns {null | {period:object, includeCodes:string[], deductCodes:string[]}}
 */
export function buildPeriod(partner, orders, { closeAt, config, takenIds = new Set() }) {
  if (![PARTNER_STATUS.APPROVED, PARTNER_STATUS.LOCKED].includes(partner.status)) return null;
  const cutoff = periodCutoff(closeAt, config.returnDays);
  const include = [], deduct = [];
  let gross = 0, adjustment = 0;
  for (const o of orders) {
    if (o.partnerCode !== partner.code) continue;
    if (o.status === OS.DELIVERED && !o.periodId && o.deliveredAt <= cutoff) { gross += o.commission; include.push(o.code); }
    if (o.status === OS.RETURNED && o.periodId && !o.deductedIn) { adjustment -= o.commission; deduct.push(o.code); }
  }
  if (!include.length && !deduct.length) return null;
  const taxable = gross + adjustment;
  if (taxable <= 0) return null;   // âm hoặc bằng 0 → dồn sang kỳ sau
  const { tax, note } = computeTax(taxable, partner.taxType, config);
  let id = `KY${vnYYMMDD(closeAt)}-${partner.code}`;
  for (let n = 2; takenIds.has(id); n++) id = `KY${vnYYMMDD(closeAt)}-${partner.code}-${n}`;
  return {
    period: {
      id, partnerCode: partner.code, closedAt: closeAt, month: vnMonth(closeAt),
      orderCount: include.length, gross, adjustment, taxable, tax, net: taxable - tax,
      taxType: partner.taxType, status: PERIOD_STATUS.UNPAID, paidAt: null, txnRef: '', paidBy: '',
      orderCodes: include, deductedCodes: deduct, note,
    },
    includeCodes: include, deductCodes: deduct,
  };
}

/** Đến lúc tự chốt kỳ chưa: từ ngày trả trong tháng, mỗi tháng 1 lần (máy chủ nghỉ ngày 10 thì ngày 11 vẫn chốt). */
export function isCloseDue(now, payDay, lastClosedMonth) {
  return vnDay(now) >= Number(payDay) && vnMonth(now) !== lastClosedMonth;
}

/**
 * Số liệu cho bảng điều khiển đối tác.
 * pending = chờ giao, inReturnWindow = đã giao nhưng chưa hết hạn đổi trả, payable = đủ điều kiện, sẽ vào kỳ tới,
 * awaitingTransfer = đã chốt kỳ, chờ shop chuyển khoản, paid = đã nhận (thực nhận sau thuế).
 */
export function partnerBuckets(orders, periods, { now, returnDays }) {
  const b = { orderCount: 0, pending: 0, inReturnWindow: 0, payable: 0, awaitingTransfer: 0, paid: 0, tax: 0 };
  for (const o of orders) {
    if (o.status !== OS.CANCELLED && o.status !== OS.NOT_COUNTED) b.orderCount++;
    if (o.status === OS.PENDING) b.pending += o.commission;
    if (o.status === OS.DELIVERED && !o.periodId) {
      if (now - o.deliveredAt < Number(returnDays) * DAY_MS) b.inReturnWindow += o.commission; else b.payable += o.commission;
    }
  }
  for (const p of periods) {
    if (p.status === PERIOD_STATUS.PAID) { b.paid += p.net; b.tax += p.tax; } else b.awaitingTransfer += p.net;
  }
  return b;
}
