// Cửa vào của gói "Mua kèm tiết kiệm – Sản phẩm tương tự". Dev Polome chỉ cần import file này.
import { createMuaKemService } from './service.js';
import { createMuaKemRouter } from './express-router.js';

/**
 * Tạo gói.
 * @param {object} o
 * @param {object} o.store kho dữ liệu (createJsonStore(...) khi thử, kho PostgreSQL khi chạy thật)
 * @param {object} o.hooks { listProducts, listCombos?, getProductMeta? } – xem service.js
 * @param {object} [o.config] cấu hình gốc (config.js); biến POLOME_MK_* đè lên
 * @param {string} [o.metaFile] đường dẫn san-pham-meta.json của gói 04 (mặc định ../04-loc-dia-chi-ship/data/)
 */
export function createMuaKem(o) {
  const service = createMuaKemService(o);
  return {
    service,
    /** Router Express: app.use(mk.router({ express, hooks: { isAdmin, can?, adminName? } })) */
    router: (r) => createMuaKemRouter({ ...r, service }),
    /**
     * Template trang /san-pham/<slug>: trả { html: { bundle, similar } }.
     * Chèn html.bundle ngay dưới .pd-info (sau nút Mua ngay), html.similar thay khối "Sản phẩm cùng loại".
     * Không bao giờ ném lỗi ra ngoài (lỗi → 2 chuỗi rỗng, trang vẫn chạy).
     */
    async productBlocks(key) {
      try { return await service.productBlocks(key); }
      catch (e) { console.error('[mua-kem] productBlocks', e && e.message); return { ok: false, bundle: null, similar: [], html: { bundle: '', similar: '' } }; }
    },
  };
}

export { createMuaKemService, DEFAULT_META_FILE } from './service.js';
export { createMuaKemRouter } from './express-router.js';
export { createJsonStore } from './store-json.js';
export { buildRoutes, matchRoute, runRoute, PERMS } from './routes.js';
export { DEFAULT_CONFIG, normalizeConfig, configFromEnv } from './config.js';
export { enrichProducts, autoCompanions, pickBundle, similarProducts, matchCombo, bundleTotals, isAvailable, isComboProduct, priceOf } from './goi-y.js';
export { renderCard, renderBundleBlock, renderSimilarBlock, noticeFor, LINE_SUA, LINE_TPCN } from './render.js';
