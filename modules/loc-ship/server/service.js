// NGHIỆP VỤ của gói: báo giá ship, kiểm địa chỉ, lọc sản phẩm, nhãn sản phẩm, cấu hình. Không biết gì về HTTP.
import { DEFAULT_SHIP_CONFIG, normalizeShipConfig, configFromEnv, contactFromEnv } from './config.js';
import { quoteShipping, shipText, shipFromFee } from './ship.js';
import { normalizeAddress, parseAddress, fullAddress, splitFreeAddress, provinceFromText } from './address.js';
import { AGES, NEEDS, BRANDS, AGE_KEYS, NEED_KEYS, BRAND_KEYS } from './taxonomy.js';
import { parseFilterQuery, enrichProducts, filterProducts, facetCounts, filterTitle, renderFilterGroups, renderActiveChips, renderBabyCallout, renderAgeChooser } from './filter.js';
import { loadDiaChi, loadProductMeta } from './data.js';
import { HttpError } from './util.js';

/**
 * @param {object} o
 * @param {object} o.store kho (createJsonStore khi thử; kho PostgreSQL khi chạy thật)
 * @param {object} [o.config] cấu hình ship gốc của dev (đè lên mặc định, dưới biến môi trường)
 * @param {object} [o.hooks] { listProducts() → [{id, slug, name, category, price, variants?:[{name, price}], hidden?}] }
 * @param {object} [o.env] mặc định process.env (đọc POLOME_SHIP_*)
 * @param {Array} [o.diaChi] danh mục địa chỉ (mặc định data/dia-chi.json)
 * @param {Array} [o.productMeta] nhãn sản phẩm gốc (mặc định data/san-pham-meta.json)
 * @param {object} [o.contact] { hotline, zalo } cho lời nhắc "Bé dưới 1 tuổi" (mặc định lấy POLOME_SHIP_HOTLINE, POLOME_SHIP_ZALO_URL)
 * @param {boolean} [o.hideInfantFormula=true] ẩn sữa công thức khỏi chặng 0–6 / 6–12 tháng (khác HCK, xem chú thích bên dưới)
 * @param {() => number} [o.now]
 */
export function createLocShipService(o = {}) {
  const store = o.store; if (!store) throw new Error('Thiếu store');
  const hooks = o.hooks || {};
  const env = o.env || process.env;
  const now = o.now || Date.now;
  const diaChi = o.diaChi || loadDiaChi();
  const baseMeta = o.productMeta || loadProductMeta();
  const baseCfg = normalizeShipConfig(configFromEnv(env), normalizeShipConfig(o.config || {}, DEFAULT_SHIP_CONFIG));
  const contact = { ...contactFromEnv(env), ...(o.contact || {}) };

  const listProducts = async () => (hooks.listProducts ? (await hooks.listProducts()) || [] : []);
  async function getShipConfig() { return normalizeShipConfig((await store.getConfig()) || {}, baseCfg); }
  async function metaMap() {
    const ov = (await store.listMetaOverrides()) || {};
    const m = new Map(baseMeta.map((x) => [x.slug, x]));
    for (const [slug, r] of Object.entries(ov)) m.set(slug, { ...(m.get(slug) || { slug }), ...r });
    return m;
  }
  const visible = (list) => list.filter((p) => !p.hidden);
  // Khác HCK (thận trọng): sữa công thức không hiện ở chặng 0–6 và 6–12 tháng của bộ lọc / khối chọn tuổi,
  // vì quy định quảng cáo sản phẩm dinh dưỡng cho trẻ nhỏ (xem gói 03). Tắt bằng hideInfantFormula: false nếu luật sư cho phép.
  const hideInfantFormula = o.hideInfantFormula !== false;
  const INFANT = ['0-6m', '6-12m'];
  const enrich = async (list) => enrichProducts(visible(list || []), await metaMap())
    .map((p) => (hideInfantFormula && p.needs.includes('sua-cong-thuc') ? { ...p, ages: p.ages.filter((a) => !INFANT.includes(a)) } : p));
  const basePriceOf = (p) => (p && Array.isArray(p.variants) && p.variants[0] && Number(p.variants[0].price)) || (p && Number(p.price)) || 0;

  /**
   * Báo giá ship khi dev đã có dòng hàng và tiền hàng (dùng trong POST /api/quote và POST /api/orders của Polome).
   * @param {{province?:string, method?:string, subtotal:number, lines?:Array<{slug?:string, category?:string, qty:number, price?:number, basePrice?:number}>, freeshipCoupon?:boolean}} q
   *   subtotal = tiền hàng SAU giảm giá, không gồm ship.
   */
  async function quote(q = {}) {
    const cfg = await getShipConfig(); const m = await metaMap();
    const lines = (q.lines || []).map((l) => { const x = m.get(l.slug) || {}; return { ...l, grams: l.grams ?? x.gram ?? null, dai: l.dai ?? x.dai ?? null, rong: l.rong ?? x.rong ?? null, cao: l.cao ?? x.cao ?? null, category: l.category || x.danhMuc || '' }; });
    const r = quoteShipping(cfg, { ...q, lines });
    return { ok: true, ...r, text: shipText(r) };
  }

  /** Báo giá từ giỏ dạng Polome [{id, v, q}] – tự lấy giá qua hooks.listProducts (API công khai, bản thử). */
  async function quoteCart(b = {}) {
    const items = Array.isArray(b.items) ? b.items.slice(0, 100) : [];
    const products = await listProducts(); const byId = new Map(products.map((p) => [String(p.id), p]));
    let subtotal = 0; const lines = [];
    for (const it of items) {
      const p = byId.get(String(it && it.id)); const qty = Math.max(0, Math.min(999, Math.floor(Number(it && (it.q ?? it.qty)) || 0)));
      if (!p || p.hidden || !qty) continue;
      const v = Array.isArray(p.variants) && p.variants[Number(it.v) || 0]; const price = Number(v ? v.price : p.price) || 0;
      subtotal += price * qty; lines.push({ slug: p.slug, category: p.category, qty, price, basePrice: basePriceOf(p) });
    }
    const discount = Math.max(0, Math.min(subtotal, Math.round(Number(b.discount) || 0)));
    return quote({ province: b.province, method: b.method || b.shipMethod, subtotal: subtotal - discount, lines, freeshipCoupon: !!b.freeshipCoupon });
  }

  /** Kiểm địa chỉ khách gửi lên: { province, ward, address } → { ok, tinh, xa, chiTiet, stored:'Tỉnh|Xã|Số nhà', full } */
  const checkAddress = (b = {}, opt) => normalizeAddress(diaChi, b, opt);

  /** Dữ liệu lọc cho trang danh sách. products = danh sách Polome đã lọc theo danh mục/giá/khuyến mãi của trang. */
  async function listing({ products, query, path = '/san-pham' }) {
    const state = parseFilterQuery(query);
    const all = await enrich(products);
    const list = filterProducts(all, state);
    const counts = facetCounts(all);
    return {
      state, list, counts, active: state.age.length + state.need.length + state.brand.length > 0, title: filterTitle(state),
      html: { groups: renderFilterGroups({ path, query, state, counts }), chips: renderActiveChips({ path, query, state }), callout: renderBabyCallout(state, contact) },
    };
  }

  /** HTML khối "Chọn sản phẩm theo tuổi bé" cho trang chủ. */
  async function homeAgeChooser(opt = {}) {
    const all = await enrich(opt.products || (await listProducts()));
    const momCat = opt.momCategory === undefined ? 'cho-me' : opt.momCategory;
    const mom = momCat ? { href: `/danh-muc/${momCat}`, count: all.filter((p) => p.category === momCat).length } : null;
    return renderAgeChooser({ products: all, listPath: opt.listPath || '/san-pham', mom: mom && mom.count ? mom : null, title: opt.title, sub: opt.sub });
  }

  /** API lọc cho trang dùng JS: trả slug sản phẩm khớp + số đếm. */
  async function filterApi(query) {
    const r = await listing({ products: await listProducts(), query, path: '/san-pham' });
    return { ok: true, state: r.state, total: r.list.length, slugs: r.list.map((p) => p.slug), counts: r.counts, title: r.title };
  }

  const taxonomy = () => ({ ok: true, ages: AGES, needs: NEEDS, brands: BRANDS });

  /** Cấu hình cho script trang thanh toán (không có gì bí mật). */
  async function publicConfig() {
    const c = await getShipConfig();
    return { ok: true, freeshipFrom: c.freeshipFrom, shipFrom: shipFromFee(c), carrier: c.carrier, standardLabel: c.standardLabel, standardNote: c.standardNote,
      express: { enabled: c.express.enabled, fee: c.express.fee, provinces: c.express.provinces, label: c.express.label, note: c.express.note } };
  }

  // ----------------------------------------------------------------- quản trị
  async function log(action, detail, actor) { await store.addLog({ at: now(), actor: String(actor || 'quản trị').slice(0, 60), action, detail: String(detail || '').slice(0, 500) }); }

  async function adminConfig() {
    return { ok: true, config: await getShipConfig(), base: baseCfg, envKeys: Object.keys(env).filter((k) => k.startsWith('POLOME_SHIP_') && String(env[k]).trim() !== '') };
  }
  async function saveConfig(body, actor) {
    return store.withLock(async () => {
      const cur = await getShipConfig();
      const next = normalizeShipConfig(body || {}, cur);
      await store.saveConfig(next);
      const diff = ['freeshipFrom', 'homeFixedFee', 'minFee'].filter((k) => cur[k] !== next[k]).map((k) => `${k}: ${cur[k]} → ${next[k]}`);
      if (cur.express.fee !== next.express.fee) diff.push(`express.fee: ${cur.express.fee} → ${next.express.fee}`);
      if (cur.express.enabled !== next.express.enabled) diff.push(`express.enabled: ${next.express.enabled}`);
      await log('luu-cau-hinh-ship', diff.join('; ') || 'lưu (không đổi số tiền chính)', actor);
      return { ok: true, config: next };
    });
  }
  async function resetConfig(actor) {
    await store.saveConfig(null); await log('dat-lai-cau-hinh-ship', 'về mặc định', actor);
    return { ok: true, config: await getShipConfig() };
  }

  /** Bảng nhãn: mọi sản phẩm Polome đang có + nhãn hiện tại; sản phẩm mới chưa có nhãn đánh dấu "chua-co-nhan". */
  async function adminMeta() {
    const m = await metaMap(); const ov = (await store.listMetaOverrides()) || {};
    const products = await listProducts();
    const rows = products.map((p) => {
      const x = m.get(p.slug);
      return { id: p.id, slug: p.slug, name: p.name, category: p.category, hidden: !!p.hidden,
        ages: x ? x.doTuoi || [] : [], needs: x ? x.nhuCau || [] : [], brand: x ? x.thuongHieu || '' : '', grams: x ? x.gram ?? null : null,
        dai: x ? x.dai ?? null : null, rong: x ? x.rong ?? null : null, cao: x ? x.cao ?? null : null,
        status: x ? x.trangThai || '' : 'chua-co-nhan', source: x ? x.nguon || '' : '', note: x ? x.ghiChu || '' : '', edited: !!ov[p.slug] };
    });
    return { ok: true, rows, ages: AGES, needs: NEEDS, brands: BRANDS };
  }
  async function saveMeta(slug, body = {}, actor) {
    const s = String(slug || '').toLowerCase();
    if (!/^[a-z0-9-]{1,150}$/.test(s)) throw new HttpError(400, 'Mã sản phẩm (slug) không hợp lệ');
    const pick = (arr, valid) => [...new Set((Array.isArray(arr) ? arr : []).map(String).filter((k) => valid.includes(k)))];
    const brand = String(body.brand || '');
    if (brand && !BRAND_KEYS.includes(brand)) throw new HttpError(400, 'Thương hiệu không có trong danh sách');
    const g = body.grams === '' || body.grams == null ? null : Math.round(Number(body.grams));
    if (g !== null && !(g > 0 && g <= 1e6)) throw new HttpError(400, 'Cân nặng phải là số gram > 0');
    const cm = (k, ten) => { const v = body[k]; if (v === '' || v == null) return null; const n = Math.round(Number(v) * 10) / 10; if (!(n > 0 && n <= 500)) throw new HttpError(400, ten + ' phải là số cm từ 0,1 đến 500'); return n; };
    const dai = cm('dai', 'Chiều dài'), rong = cm('rong', 'Chiều rộng'), cao = cm('cao', 'Chiều cao');
    const rec = { doTuoi: pick(body.ages, AGE_KEYS), nhuCau: pick(body.needs, NEED_KEYS), thuongHieu: brand, gram: g, dai, rong, cao,
      trangThai: 'chu-shop-da-sua', capNhat: new Date(now()).toISOString(), nguoiSua: String(actor || '').slice(0, 60) };
    await store.upsertMetaOverride(s, rec);
    await log('sua-nhan-san-pham', `${s}: tuổi [${rec.doTuoi}] · nhu cầu [${rec.nhuCau}] · hãng ${rec.thuongHieu || '–'} · ${rec.gram ?? 'gram theo danh mục'}${dai && rong && cao ? ` · ${dai}×${rong}×${cao}cm` : ''}`, actor);
    return { ok: true, slug: s, meta: rec };
  }
  async function resetMeta(slug, actor) {
    const s = String(slug || '').toLowerCase();
    await store.deleteMetaOverride(s); await log('bo-sua-nhan-san-pham', s, actor);
    return { ok: true };
  }

  return {
    getShipConfig, quote, quoteCart, checkAddress, listing, homeAgeChooser, filterApi, taxonomy, publicConfig,
    adminConfig, saveConfig, resetConfig, adminMeta, saveMeta, resetMeta, listLog: (n) => store.listLog(n),
    // tiện ích địa chỉ cho dev (đơn cũ, hồ sơ khách cũ)
    parseAddress, fullAddress, splitFreeAddress: (t) => splitFreeAddress(diaChi, t), provinceFromText: (t) => provinceFromText(diaChi, t),
    diaChi, contact,
  };
}
