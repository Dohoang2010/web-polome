// NGHIỆP VỤ của gói: ghép dữ liệu Polome (qua hook) + luật gợi ý + thiết lập của shop.
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HttpError, cut, pid, uniq } from './util.js';
import { DEFAULT_CONFIG, normalizeConfig, configFromEnv } from './config.js';
import { enrichProducts, isAvailable, pickBundle, similarProducts, autoCompanions, normCombo } from './goi-y.js';
import { renderBundleBlock, renderSimilarBlock } from './render.js';

const MODULE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
/** Mặc định đọc nhãn sản phẩm của gói 04 (không chép file này sang gói 14). */
export const DEFAULT_META_FILE = join(MODULE_DIR, '..', 'loc-ship', 'data', 'san-pham-meta.json');

/**
 * @param {object} o
 * @param {object} o.store kho (createJsonStore khi thử; kho PostgreSQL khi chạy thật)
 * @param {object} o.hooks
 *   listProducts() → [{ id, slug, name, image, price, compareAt?, stock?, hidden?, category, sold?, isCombo?,
 *                       variants?: [{label, price, oos?, compareAt?}] }]                         BẮT BUỘC
 *   listCombos?() → combo đang bán của gói 09: km.service.combos() → .list   (thiếu → không bao giờ hiện "tiết kiệm")
 *   getProductMeta?() → [{slug, danhMuc, doTuoi, nhuCau}]   nhãn đã sửa ở gói 04 (thiếu → đọc file của gói 04)
 *   freeshipFrom?() → number   ngưỡng freeship thật (gói 04: (await loc.service.getShipConfig()).freeshipFrom); chỉ dùng khi cấu hình freeshipFrom = 0
 * @param {object} [o.config] cấu hình gốc; @param {object} [o.env] mặc định process.env
 * @param {string} [o.metaFile] đường dẫn san-pham-meta.json (mặc định: biến POLOME_MK_META_FILE, rồi file của gói 04)
 * @param {boolean} [o.hideInfantFormula=true] như gói 04
 */
export function createMuaKemService(o = {}) {
  const { store, hooks = {} } = o;
  if (!store) throw new Error('Thiếu store');
  if (typeof hooks.listProducts !== 'function') throw new Error('Cần hooks.listProducts');
  const env = o.env || process.env;
  const now = o.now || Date.now;
  const baseCfg = normalizeConfig(configFromEnv(env), normalizeConfig(o.config || {}, DEFAULT_CONFIG));
  const metaFileRaw = o.metaFile || env.POLOME_MK_META_FILE || DEFAULT_META_FILE;
  const metaFile = isAbsolute(metaFileRaw) ? metaFileRaw : resolve(metaFileRaw);
  let fileMeta = null; let warned = false;

  function readMetaFile() {
    if (fileMeta) return fileMeta;
    if (!existsSync(metaFile)) { if (!warned) { console.warn('[mua-kem] không thấy file nhãn sản phẩm:', metaFile, '→ chỉ dùng danh mục'); warned = true; } return []; }
    fileMeta = JSON.parse(readFileSync(metaFile, 'utf8')).sanPham || [];
    return fileMeta;
  }
  async function getConfig() { return normalizeConfig((await store.getConfig()) || {}, baseCfg); }
  async function products() {
    const meta = hooks.getProductMeta ? (await hooks.getProductMeta()) || [] : readMetaFile();
    return enrichProducts((await hooks.listProducts()) || [], meta, { hideInfantFormula: o.hideInfantFormula });
  }
  async function combos() {
    if (!hooks.listCombos) return [];
    try { const r = await hooks.listCombos(); return (Array.isArray(r) ? r : (r && r.list) || []).filter((c) => normCombo(c)); }
    catch (e) { console.error('[mua-kem] listCombos', e && e.message); return []; }   // lỗi gói 09 không làm hỏng trang sản phẩm
  }
  const findProduct = (all, key) => {
    const k = String(key ?? '').trim();
    return all.find((p) => (pid(k) && Number(p.id) === pid(k)) || (k && p.slug === k)) || null;
  };

  /**
   * Hai khối cho trang /san-pham/<slug>. Gọi trong template trang sản phẩm của Polome.
   * @param {number|string} key id hoặc slug
   * @returns {Promise<{ok:boolean, bundle:object|null, similar:Array, html:{bundle:string, similar:string}}>}
   */
  async function productBlocks(key) {
    const [all, cfg, cb] = await Promise.all([products(), getConfig(), combos()]);
    if (!(cfg.freeshipFrom > 0) && hooks.freeshipFrom) { try { cfg.freeshipFrom = Math.max(0, Number(await hooks.freeshipFrom()) || 0); } catch { /* bỏ qua */ } }
    const p = findProduct(all, key);
    if (!p || p.hidden) return { ok: false, bundle: null, similar: [], html: { bundle: '', similar: '' } };
    const ov = await store.getOverride(p.id);
    const byId = new Map(all.map((x) => [Number(x.id), x]));
    const bundle = pickBundle(p, all, { override: ov, combos: cb, cfg });
    const similar = cfg.similarEnabled ? similarProducts(p, all, { max: cfg.similarMax, pins: (ov && ov.pins) || [], fillByAge: cfg.similarFillByAge }) : [];
    return {
      ok: true,
      bundle,
      similar: similar.map((x) => ({ id: x.id, slug: x.slug, name: x.name })),
      html: { bundle: renderBundleBlock({ bundle, byId, combos: cb, cfg }), similar: renderSimilarBlock({ title: cfg.similarTitle, products: similar }) },
    };
  }

  // ----- Quản trị -----
  const log = (action, target, actor, detail) => store.addLog({ at: now(), action, target: String(target), by: actor || 'quản trị', detail: detail || '' });

  async function adminData() {
    const [all, cfg, ovs, cb] = await Promise.all([products(), getConfig(), store.listOverrides(), combos()]);
    const rows = all.map((p) => {
      const auto = autoCompanions(p, all, cfg.bundleSize).map((x) => x.id);
      const ov = ovs[String(p.id)] || null;
      const b = pickBundle(p, all, { override: ov, combos: cb, cfg });
      const sim = similarProducts(p, all, { max: cfg.similarMax, pins: (ov && ov.pins) || [], fillByAge: cfg.similarFillByAge }).map((x) => x.id);
      return { id: p.id, slug: p.slug, name: p.name, category: p.category, hidden: !!p.hidden, available: isAvailable(p),
        ages: p.ages, needs: p.needs, variants: (p.variants || []).map((v) => v.label || v.name || ''),
        auto, bundle: b ? { source: b.source, comboId: b.comboId || '', ids: b.items.slice(1).map((i) => i.id) } : null, similar: sim, override: ov };
    });
    return { ok: true, config: cfg, defaults: DEFAULT_CONFIG, rows, combos: cb.map((c) => ({ id: c.id, name: c.name })), metaSource: hooks.getProductMeta ? 'hook' : metaFile };
  }

  async function saveOverride(productId, body = {}, actor) {
    const all = await products(); const cfg = await getConfig();
    const p = findProduct(all, productId); if (!p) throw new HttpError(404, 'Không có sản phẩm này');
    const byId = new Map(all.map((x) => [Number(x.id), x]));
    const errors = [];
    const companions = [];
    for (const c of Array.isArray(body.companions) ? body.companions : []) {
      const id = pid(c && (c.productId ?? c.id)); if (!id) continue;
      const x = byId.get(id);
      if (!x) { errors.push(`Không có sản phẩm mã ${id}`); continue; }
      if (id === Number(p.id)) { errors.push('Không chọn chính sản phẩm này làm món kèm'); continue; }
      if (companions.some((k) => k.productId === id)) continue;
      const nv = (x.variants || []).length; let v = Math.max(0, Math.round(Number(c.variant) || 0)); if (nv && v >= nv) v = 0;
      companions.push({ productId: id, variant: nv ? v : 0 });
    }
    if (companions.length > cfg.bundleSize) errors.push(`Tối đa ${cfg.bundleSize} món kèm (sửa ở Cấu hình)`);
    const pins = uniq((Array.isArray(body.pins) ? body.pins : []).map(pid).filter(Boolean));
    pins.forEach((id) => { if (!byId.has(id)) errors.push(`Không có sản phẩm mã ${id}`); if (id === Number(p.id)) errors.push('Không ghim chính sản phẩm này'); });
    if (pins.length > 12) errors.push('Ghim tối đa 12 sản phẩm');
    if (errors.length) throw new HttpError(400, uniq(errors).join('. '));
    const rec = { productId: Number(p.id), companions, bundleOff: body.bundleOff === true || body.bundleOff === '1', pins: pins.filter((id) => id !== Number(p.id)), note: cut(body.note, 200), updatedAt: now(), by: actor || 'quản trị' };
    await store.upsertOverride(p.id, rec);
    await log('sua-bo-mua-kem', p.id, actor, `${companions.length} món kèm, ${rec.pins.length} ghim${rec.bundleOff ? ', tắt mua kèm' : ''}`);
    return { ok: true, override: rec };
  }
  async function resetOverride(productId, actor) {
    const id = pid(productId); if (!id) throw new HttpError(400, 'Mã sản phẩm sai');
    await store.deleteOverride(id); await log('bo-thiet-lap-rieng', id, actor);
    return { ok: true };
  }
  async function saveConfig(body = {}, actor) {
    const cfg = normalizeConfig({ ...(await getConfig()), ...body }, baseCfg);
    await store.saveConfig(cfg); await log('sua-cau-hinh', 'config', actor);
    return { ok: true, config: cfg };
  }
  async function resetConfig(actor) { await store.saveConfig(null); await log('ve-mac-dinh', 'config', actor); return { ok: true, config: await getConfig() }; }

  return { getConfig, products, productBlocks, adminData, saveOverride, resetOverride, saveConfig, resetConfig, listLog: (n) => store.listLog(n) };
}
