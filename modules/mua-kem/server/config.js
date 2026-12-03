// Cấu hình gói "Mua kèm – Sản phẩm tương tự". Mặc định theo Hương Chất Kids (product.html, bản 20/10/2026).
// Chủ shop sửa được ở /admin/mua-kem › Cấu hình. Biến môi trường POLOME_MK_* đè lên giá trị gốc (không phải bí mật).
import { bool, clampNum, cut } from './util.js';

export const DEFAULT_CONFIG = Object.freeze({
  bundleEnabled: true,      // Hiện khối "Mua kèm tiết kiệm" trên trang sản phẩm
  bundleSize: 2,            // Số món đi kèm (HCK: sản phẩm này + 2 món = bộ 3)
  useCombos: true,          // Chưa có bộ do shop đặt → dùng combo đang bán (gói 09) có chứa sản phẩm này, trước luật tự động
  similarEnabled: true,     // Hiện khối "Sản phẩm tương tự"
  similarMax: 5,            // Số thẻ tối đa (HCK: 5)
  similarFillByAge: true,   // Chưa đủ thẻ theo danh mục/nhu cầu → bù bằng món cùng độ tuổi
  freeshipFrom: 0,          // >0: dưới tổng tiền bộ hiện "Mua thêm X để được freeship" như HCK. 0 = không hiện
  bundleTitle: '🎁 Khách thường mua kèm – thêm cả bộ vào giỏ chỉ 1 chạm',
  bundleSub: 'Bỏ tick món không cần.',
  similarTitle: 'Sản phẩm tương tự',
});

/**
 * Gộp cấu hình đã lưu với cấu hình gốc, ép số về khoảng hợp lệ.
 * @param {object} saved @param {object} [base]
 */
export function normalizeConfig(saved = {}, base = DEFAULT_CONFIG) {
  const s = saved || {};
  return {
    bundleEnabled: bool(s.bundleEnabled, base.bundleEnabled),
    bundleSize: Math.round(clampNum(s.bundleSize, 1, 4, base.bundleSize)),
    useCombos: bool(s.useCombos, base.useCombos),
    similarEnabled: bool(s.similarEnabled, base.similarEnabled),
    similarMax: Math.round(clampNum(s.similarMax, 1, 12, base.similarMax)),
    similarFillByAge: bool(s.similarFillByAge, base.similarFillByAge),
    freeshipFrom: Math.round(clampNum(s.freeshipFrom, 0, 1e8, base.freeshipFrom)),
    bundleTitle: s.bundleTitle != null && cut(s.bundleTitle, 80) ? cut(s.bundleTitle, 80) : base.bundleTitle,
    bundleSub: s.bundleSub != null ? cut(s.bundleSub, 200) : base.bundleSub,
    similarTitle: s.similarTitle != null && cut(s.similarTitle, 80) ? cut(s.similarTitle, 80) : base.similarTitle,
  };
}

/** Đọc biến môi trường POLOME_MK_* (đều không bí mật). Biến trống = bỏ qua. */
export function configFromEnv(env = {}) {
  const out = {};
  const map = { POLOME_MK_SIMILAR_MAX: 'similarMax', POLOME_MK_BUNDLE_SIZE: 'bundleSize', POLOME_MK_FREESHIP_FROM: 'freeshipFrom' };
  for (const [k, f] of Object.entries(map)) if (env[k] != null && String(env[k]).trim() !== '') out[f] = env[k];
  return out;
}
