// Cấu hình chương trình đối tác. Giá trị mặc định lấy theo hệ thống cũ (Hương Chất Kids, bản 20/10/2026),
// chỉ đổi lời giới thiệu sang Polome. Chủ shop sửa được trong Quản trị › Đối tác › Cấu hình.
import { clampNum, cut } from './util.js';

export const MAX_RATE = 50;   // trần % hoa hồng (HCK chặn 0–50%)

export const DEFAULT_CONFIG = Object.freeze({
  enabled: true,                // Tắt: không ghi nhận lượt bấm / đơn mới; đơn đã ghi nhận vẫn xử lý và trả bình thường
  windowDays: 7,                // Hạn ghi nhận: tính từ lượt bấm GẦN NHẤT
  rates: Object.freeze({        // % mặc định theo nguồn (dùng khi sản phẩm không có mức riêng)
    link: 10,                   // khách bấm link rồi mua trên cùng máy
    other_device: 10,           // bấm link, sau đó mua ở máy khác (nối bằng SĐT)
    zalo: 8,                    // đơn Zalo / gọi điện có mã đối tác, shop gán tay
    manual: 5,                  // gán tay khác
  }),
  returnDays: 7,                // Chờ hết hạn đổi trả sau khi giao (Polome: "Đổi trả 7 ngày")
  payDay: 10,                   // Ngày chốt kỳ + trả hằng tháng
  taxRate: 10,                  // % khấu trừ thuế TNCN
  taxThreshold: 2000000,        // Khấu trừ khi khoản chi mỗi lần từ mức này (đồng)
  onlyListedProducts: true,     // Chỉ sản phẩm (hoặc nhóm hàng) shop đã thêm vào chương trình mới có hoa hồng
  showRates: false,             // Hiện bảng % theo nguồn trên trang đối tác
  intro: 'Chia sẻ link sản phẩm Polome, nhận hoa hồng cho mỗi đơn giao thành công.',
  mechanism: [
    'Bạn nhận hoa hồng cho mỗi đơn khách mua qua link của bạn và **giao thành công**.',
    'Đơn được ghi nhận cho bạn nếu khách đặt trong **7 ngày** kể từ lần bấm link gần nhất. Khách bấm link của đối tác khác sau bạn thì đơn tính cho người sau cùng.',
    'Hoa hồng tính trên tiền hàng khách thực trả (sau giảm giá, không gồm phí ship). Đơn huỷ hoặc hoàn hàng không có hoa hồng.',
    'Sau khi giao 7 ngày (hết hạn đổi trả), hoa hồng được cộng vào kỳ thanh toán **ngày 10 hằng tháng**.',
    'Shop khấu trừ thuế TNCN theo quy định trước khi chuyển khoản.',
  ].join('\n'),
});

/**
 * Gộp cấu hình đã lưu với mặc định và ép mọi số về khoảng hợp lệ (như HCK `apiQtAffCauHinh`).
 * @param {object} saved cấu hình đã lưu (có thể thiếu trường)
 * @param {object} [base] cấu hình gốc để lấy giá trị khi trường sai
 */
export function normalizeConfig(saved = {}, base = DEFAULT_CONFIG) {
  const s = saved || {};
  const rates = {};
  for (const k of Object.keys(DEFAULT_CONFIG.rates)) {
    rates[k] = clampNum(s.rates?.[k], 0, MAX_RATE, base.rates?.[k] ?? DEFAULT_CONFIG.rates[k]);
  }
  const bool = (v, d) => (v == null ? d : v === true || v === '1' || v === 1 || v === 'true');
  return {
    enabled: bool(s.enabled, base.enabled),
    windowDays: clampNum(s.windowDays, 1, 90, base.windowDays),
    rates,
    returnDays: clampNum(s.returnDays, 0, 60, base.returnDays),
    payDay: Math.round(clampNum(s.payDay, 1, 28, base.payDay)),
    taxRate: clampNum(s.taxRate, 0, 50, base.taxRate),
    taxThreshold: Math.round(clampNum(s.taxThreshold, 0, 1e9, base.taxThreshold)),
    onlyListedProducts: bool(s.onlyListedProducts, base.onlyListedProducts),
    showRates: bool(s.showRates, base.showRates),
    intro: s.intro != null ? cut(s.intro, 500) : base.intro,
    mechanism: s.mechanism != null ? cut(s.mechanism, 3000) : base.mechanism,
  };
}
