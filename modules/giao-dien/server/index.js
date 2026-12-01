// CỬA VÀO CỦA GÓI. Dev Polome chỉ cần import file này.
//   const gd = createGiaoDien({ store, hooks: { isAdmin, can, adminName } });
//   app.use(gd.router({ express }));
//   trong layout:  <html class="${await gd.htmlClass(req)}"> … <head> … ${await gd.headTags(req)} </head><body> ${await gd.bodyTop(req)} …
import { randomBytes } from 'node:crypto';
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { readEnv, secretWarning } from './config.js';
import { createSettingsService } from './settings.js';
import { DEFAULT_THEME, normalizeTheme, buildCss, fontHref, htmlClasses, homeBlocks, contrastWarnings, shortHash, THEME_LABELS, DEFAULT_SELECTORS } from './theme.js';
import { MAC_DINH, normalizeLeHoi, hienThi } from './le-hoi.js';
import { esc, vnDateTime } from './util.js';
import { createGiaoDienRouter } from './express-router.js';
import { PREVIEW_COOKIE, parseCookies, queryOf } from './routes.js';

export const LE_HOI_LABELS = { bat: 'Bật giao diện ngày lễ', hieuUng: 'Hiệu ứng rơi', chiDungNgayDoiChieu: 'Chỉ dùng ngày âm đã đối chiếu', ds: 'Chiến dịch',
  'ds.bat': 'Bật', 'ds.ten': 'Tên', 'ds.dai': 'Lời chào', 'ds.nut': 'Chữ trên nút', 'ds.link': 'Link', 'ds.uuTien': 'Ưu tiên', 'ds.truoc': 'Hiện trước (ngày)',
  'ds.soNgay': 'Số ngày', 'ds.chuDe': 'Chủ đề', 'ds.hieuUng': 'Hiệu ứng', 'ds.lich': 'Ngày diễn ra', 'ds.ghiDe': 'Ngày nhập tay', 'ds.denNgay': 'Kéo tới ngày' };

/**
 * @param {object} o
 * @param {object} o.store kho (createJsonStore khi thử; kho PostgreSQL cùng tên hàm khi chạy thật)
 * @param {object} [o.config] ghi đè cấu hình đọc từ biến môi trường (readEnv) + { selectors } bộ chọn CSS áp trực tiếp
 * @param {object} [o.hooks] { isAdmin(req), can?(req, perm), adminName?(req), adminLoginUrl? }
 * @param {() => number} [o.now]
 */
export function createGiaoDien(o) {
  const cfg = { ...readEnv(), ...(o.config || {}) };
  const hooks = o.hooks || {};
  const now = o.now || Date.now;
  const warn = secretWarning(cfg.previewSecret); if (warn) console.warn('[giao-dien] ' + warn);
  const secret = cfg.previewSecret || randomBytes(32).toString('hex');
  const selectors = { ...DEFAULT_SELECTORS, ...(cfg.selectors || {}) };
  let cssCache = null;   // { version, css, hash }

  const settings = createSettingsService({ store: o.store, secret, siteUrl: cfg.siteUrl, previewHours: cfg.previewHours, maxVersions: cfg.maxVersions, now,
    onPublished: async (key, data, version) => {
      if (key !== 'giao-dien') return;
      cssCache = null;
      if (cfg.cssFile) { await mkdir(dirname(cfg.cssFile), { recursive: true }); await writeFile(cfg.cssFile, buildCss(data, { selectors, version })); }
    } });
  settings.register('giao-dien', { label: 'Giao diện (màu, phông, bố cục)', defaults: () => DEFAULT_THEME, normalize: normalizeTheme, labels: THEME_LABELS, warnings: contrastWarnings });
  settings.register('le-hoi', { label: 'Giao diện ngày lễ', defaults: () => MAC_DINH, normalize: normalizeLeHoi, labels: LE_HOI_LABELS });

  const isAdmin = async (req) => !!(hooks.isAdmin && (await hooks.isAdmin(req)));

  /**
   * Bản đang xem của request này: link xem thử (?xem=… hoặc cookie đã đặt khi mở link), hoặc bản nháp (?nhap=1, chỉ quản trị).
   * @returns {Promise<null | {source:'xem'|'nhap', data:Record<string,any>, exp?:number, token?:string} | {source:'xem-loi', reason:string}>}
   */
  async function readOverrides(req) {
    const q = queryOf(req);
    const token = q.xem && q.xem !== 'thoat' ? q.xem : (q.xem === 'thoat' ? '' : parseCookies(req.headers && req.headers.cookie)[PREVIEW_COOKIE]);
    if (token) {
      const r = await settings.resolvePreview(token);
      return r.ok ? { source: 'xem', data: r.data, exp: r.exp, token } : { source: 'xem-loi', reason: r.reason };
    }
    if (q.nhap === '1' && (await isAdmin(req))) {
      const data = {}; for (const k of settings.keys()) data[k.key] = (await settings.getEditing(k.key)).data;
      return { source: 'nhap', data };
    }
    return null;
  }
  const pick = async (req, key) => { const ov = req ? await readOverrides(req) : null; return ov && ov.data && ov.data[key] !== undefined ? { data: ov.data[key], ov } : { data: (await settings.getPublished(key)).data, ov }; };

  async function publishedCss() {
    const p = await settings.getPublished('giao-dien');
    if (!cssCache || cssCache.version !== p.version) { const css = buildCss(p.data, { selectors, version: p.version }); cssCache = { version: p.version, css, hash: shortHash(css) }; }
    return cssCache;
  }

  /** CSS giao diện cho request (bản thật, hoặc bản xem thử / nháp). */
  async function themeCss(req) {
    const { data, ov } = await pick(req, 'giao-dien');
    if (ov && ov.data) { const css = buildCss(data, { selectors, version: ov.source }); return { css, hash: shortHash(css), preview: true }; }
    const c = await publishedCss(); return { css: c.css, hash: c.hash, preview: false };
  }

  /** Thẻ đặt trong <head> (sau CSS chính của Polome): phông, file CSS giao diện, lớp trang trí ngày lễ. */
  async function headTags(req) {
    const { data, ov } = await pick(req, 'giao-dien');
    const live = ov && ov.data;
    const cssHref = live ? (ov.source === 'xem' ? `/giao-dien/theme.css?xem=${encodeURIComponent(ov.token)}` : '/giao-dien/theme.css?nhap=1') : `/giao-dien/theme.css?v=${(await publishedCss()).hash}`;
    return [
      '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
      `<link rel="stylesheet" href="${esc(fontHref(data))}">`,
      `<link rel="stylesheet" href="${esc(cssHref)}">`,
      '<link rel="stylesheet" href="/giao-dien/assets/le-hoi.css?v=1">',
      '<script src="/giao-dien/assets/le-hoi.js?v=1" defer></script>',
      ov ? '<meta name="robots" content="noindex, nofollow">' : '',
    ].filter(Boolean).join('\n');
  }

  /** Dải "BẢN XEM THỬ – CHƯA XUẤT BẢN" đặt ngay sau <body> (rỗng khi xem bản thật). */
  async function bodyTop(req) {
    const ov = await readOverrides(req); if (!ov) return '';
    const st = 'position:sticky;top:0;z-index:99999;background:#14181F;color:#fff;text-align:center;font:700 13px/1.8 system-ui,sans-serif;padding:4px 12px';
    if (ov.source === 'xem-loi') return `<div role="status" style="${st}">Link xem thử ${ov.reason === 'het-han' ? 'đã hết hạn' : ov.reason === 'thu-hoi' ? 'đã bị thu hồi' : 'không đúng'} – đang hiện bản thật. <a href="?xem=thoat" style="color:#FFD36B">Đóng</a></div>`;
    if (ov.source === 'nhap') return `<div role="status" style="${st}">BẢN NHÁP – khách chưa thấy cho tới khi bấm Xuất bản</div>`;
    return `<div role="status" style="${st}">BẢN XEM THỬ – CHƯA XUẤT BẢN · hết hạn ${esc(vnDateTime(ov.exp))} · <a href="?xem=thoat" style="color:#FFD36B">Thoát xem thử</a></div>`;
  }

  /** Header cần thêm cho trang (xem thử thì không cho Google đánh chỉ mục, không cache). */
  async function pageHeaders(req) { const ov = await readOverrides(req); return ov ? { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store' } : {}; }

  return {
    settings, readOverrides, themeCss, headTags, bodyTop, pageHeaders,
    /** Lớp cho thẻ <html>: ẩn/hiện phần header theo cấu hình. */
    htmlClass: async (req) => { const { data, ov } = await pick(req, 'giao-dien'); return [...htmlClasses(data), ...(ov && ov.data ? ['pl-xem-thu'] : [])].join(' '); },
    /** Cấu hình giao diện đang áp cho request (template dùng để ẩn ô tìm kiếm, giỏ hàng…). */
    getTheme: async (req) => normalizeTheme((await pick(req, 'giao-dien')).data),
    /** Thứ tự khối trang chủ đang bật. */
    homeBlocks: async (req) => homeBlocks((await pick(req, 'giao-dien')).data),
    /** Ngày lễ đang chạy cho đường dẫn `path` (máy chủ dựng sẵn dải chào nếu muốn). */
    holiday: async (req, path, extra = {}) => hienThi((await pick(req, 'le-hoi')).data, now(), { path, shopName: cfg.shopName, ...extra }),
    router: (r = {}) => createGiaoDienRouter({ ...r, api: { settings, readOverrides, themeCss, now, shopName: cfg.shopName, hooks: { ...hooks, ...(r.hooks || {}) } } }),
    runScheduled: () => settings.cleanup(),
  };
}

export { createSettingsService } from './settings.js';
export { createJsonStore } from './store-json.js';
export { diffValues } from './diff.js';
export * as theme from './theme.js';
export * as leHoi from './le-hoi.js';
export * as amLich from './am-lich.js';
