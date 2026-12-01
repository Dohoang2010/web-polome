// Cửa vào của gói "Lọc theo tuổi – Địa chỉ 2 cấp – Phí ship". Dev Polome chỉ cần import file này.
import { createLocShipService } from './service.js';
import { createLocShipRouter } from './express-router.js';

/**
 * Tạo gói.
 * @param {object} o
 * @param {object} o.store kho dữ liệu (createJsonStore(...) khi thử, kho PostgreSQL khi chạy thật)
 * @param {object} [o.hooks] { listProducts }
 * @param {object} [o.config] cấu hình ship gốc (xem config.js); biến môi trường POLOME_SHIP_* đè lên
 * @param {object} [o.env] mặc định process.env
 */
export function createLocShip(o) {
  const service = createLocShipService(o);
  return {
    service,
    /** Router Express: app.use(loc.router({ express, hooks: { isAdmin, can?, adminName? } })) */
    router: (r) => createLocShipRouter({ ...r, service }),
    /** Gọi trong POST /api/quote và POST /api/orders của Polome: phí ship theo tỉnh, freeship, hoả tốc. */
    quote: service.quote,
    /** Gọi trong POST /api/orders: kiểm tỉnh/xã/số nhà, trả chuỗi lưu "Tỉnh|Xã|Số nhà". */
    checkAddress: service.checkAddress,
    /** Gọi trong trang /san-pham và /danh-muc/<slug>: lọc + HTML nhóm lọc. */
    listing: service.listing,
    /** Gọi trong trang chủ: HTML khối "Chọn sản phẩm theo tuổi bé". */
    homeAgeChooser: service.homeAgeChooser,
  };
}

export { createLocShipService } from './service.js';
export { createLocShipRouter } from './express-router.js';
export { createJsonStore } from './store-json.js';
export { buildRoutes, matchRoute, runRoute, PERMS } from './routes.js';
export { DEFAULT_SHIP_CONFIG, normalizeShipConfig, configFromEnv, contactFromEnv } from './config.js';
export { quoteShipping, standardFee, orderGrams, carrierFee, zoneOf, canExpress, shipFromFee, shipText } from './ship.js';
export { parseAddress, storeAddress, fullAddress, normalizeAddress, provinceFromText, splitFreeAddress, findProvince, findWard, stripVN, vnKey } from './address.js';
export { parseFilterQuery, enrichProducts, filterProducts, facetCounts, filterTitle, toggleUrl, clearUrl, renderFilterGroups, renderActiveChips, renderBabyCallout, renderAgeChip, renderAgeChooser } from './filter.js';
export { AGES, NEEDS, BRANDS, ageRange, ageLabel, needLabel, brandLabel } from './taxonomy.js';
export { loadDiaChi, loadProductMeta } from './data.js';
