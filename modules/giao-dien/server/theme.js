// TRÌNH CHỈNH GIAO DIỆN – màu, phông chữ, bố cục. Logic thuần, không I/O.
// Chuyển từ HCK js/admin/m-theme.js (bảng chỉnh) + js/app.js apTheme() (cách tính sắc độ, tương phản WCAG).
// Cấu hình lưu dạng JSON (khoá 'giao-dien' trong kho phiên bản), xuất ra 1 file CSS chỉ gồm biến CSS (+ vài luật áp trực tiếp
// theo bộ chọn cấu hình được). Không đụng giá, giỏ hàng hay dữ liệu nghiệp vụ.
import { bad, clampInt } from './util.js';

/** Phông được phép (đều có tiếng Việt trên Google Fonts). Danh sách trắng: không cho gõ tên phông tuỳ ý vào CSS. */
export const FONTS = {
  'Be Vietnam Pro': { q: 'Be+Vietnam+Pro:wght@400;500;600;700', fallback: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" },
  'Lora': { q: 'Lora:wght@400;500;600;700', fallback: 'Georgia, serif' },
  'Baloo 2': { q: 'Baloo+2:wght@500;600;700;800', fallback: 'system-ui, sans-serif' },
  'Quicksand': { q: 'Quicksand:wght@500;600;700', fallback: 'system-ui, sans-serif' },
  'Nunito': { q: 'Nunito:wght@400;600;700;800', fallback: 'system-ui, sans-serif' },
  'Inter': { q: 'Inter:wght@400;500;600;700', fallback: 'system-ui, sans-serif' },
  'Roboto': { q: 'Roboto:wght@400;500;700', fallback: 'system-ui, sans-serif' },
  'Montserrat': { q: 'Montserrat:wght@400;500;600;700', fallback: 'system-ui, sans-serif' },
};

/** Các màu chỉnh được. `--primary` giữ đúng tên biến Polome đang dùng; các biến khác cần đối chiếu CSS thật (Bước 0). */
export const COLORS = [
  { k: 'primary', t: 'Màu chính', mo: 'nút, giá, nhãn, link' },
  { k: 'secondary', t: 'Màu phụ', mo: 'nhãn "sạch", trạng thái tốt' },
  { k: 'accent', t: 'Màu nhấn', mo: 'nhãn giảm giá, cảnh báo nhẹ' },
  { k: 'ink', t: 'Màu chữ', mo: 'chữ chính trên trang' },
  { k: 'bg', t: 'Nền trang', mo: 'nền chính' },
  { k: 'bg-soft', t: 'Nền mềm', mo: 'nền các khối xen kẽ' },
];

export const PRESETS = [
  { t: 'Cam Polome (mặc định)', m: { primary: '#E8552B', secondary: '#2F7D4F', accent: '#F6B93B', ink: '#2A1E17', bg: '#FFF9F3', 'bg-soft': '#FFFFFF' } },
  { t: 'Xanh lá tự nhiên', m: { primary: '#2E9E5B', secondary: '#0F9488', accent: '#E8A317', ink: '#1C2A22', bg: '#FFFFFF', 'bg-soft': '#F2FBF5' } },
  { t: 'Xanh dương tin cậy', m: { primary: '#2F6FDB', secondary: '#17A398', accent: '#FFB020', ink: '#1C2333', bg: '#FFFFFF', 'bg-soft': '#F3F7FF' } },
  { t: 'Đỏ ấm ngày Tết', m: { primary: '#C8102E', secondary: '#2E7D5B', accent: '#F6B800', ink: '#241A1A', bg: '#FFFFFF', 'bg-soft': '#FFF6F2' } },
  { t: 'Nâu đất mộc', m: { primary: '#A0522D', secondary: '#5B7F3A', accent: '#D99A2B', ink: '#2A211B', bg: '#FFFFFF', 'bg-soft': '#FBF6EF' } },
];

/** Khối trang chủ (đoán theo trang chủ Polome nhìn từ ngoài – dev đối chiếu tên khối thật ở Bước 0). */
// Polome: đúng các khối thật của trang chủ (views/home/<key>.ejs)
export const HOME_BLOCKS = [
  { key: 'banner', ten: 'Banner đầu trang' }, { key: 'danh-muc', ten: 'Danh mục' }, { key: 'theo-tuoi', ten: 'Chọn sản phẩm theo tuổi bé' },
  { key: 'chu-luc', ten: 'Sản phẩm chủ lực (miến)' }, { key: 'flash', ten: 'Flash sale / Giá sốc' }, { key: 'do-chi-so', ten: 'Nút Đo chỉ số cho bé' },
  { key: 'nhom-hang', ten: 'Sản phẩm theo danh mục' }, { key: 'ban-chay', ten: 'Bán chạy nhất' },
];

export const DEFAULT_THEME = {
  mau: { ...PRESETS[0].m },
  chu: { body: 'Be Vietnam Pro', heading: 'Be Vietnam Pro', co: 16 },
  bo: { radius: 12 },
  boCuc: {
    rongToiDa: 1200,
    cotSanPham: { mobile: 2, desktop: 4 },
    header: { sticky: true, hienTimKiem: true, hienGioHang: true, hienTaiKhoan: true },
    khoi: HOME_BLOCKS.map((b) => ({ ...b, bat: true })),
  },
};

/* ---------- Màu: trộn, làm tối, tương phản theo công thức WCAG ---------- */
export function rgb(h) { const s = String(h).replace('#', ''); const n = s.length === 3 ? s.split('').map((x) => x + x).join('') : s; return [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) || 0); }
export const hex = (a) => '#' + a.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('').toUpperCase();
/** Pha với trắng: t = tỉ lệ màu gốc còn lại (0.14 → rất nhạt). */
export const pha = (h, t) => hex(rgb(h).map((c) => c + (255 - c) * (1 - t)));
/** Làm tối t phần (0.12 → tối hơn 12%). */
export const toi = (h, t) => hex(rgb(h).map((c) => c * (1 - t)));
export const doSang = (h) => { const [R, G, B] = rgb(h).map((c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * R + 0.7152 * G + 0.0722 * B; };
export const tuongPhan = (a, b) => { const x = doSang(a), y = doSang(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** Làm đậm dần tới khi chữ trắng trên màu đó đạt tương phản ≥ min (mặc định 4.6:1, như HCK; WCAG AA cần 4.5:1). */
export const datTuongPhan = (h, min = 4.6) => { let c = hex(rgb(h)), i = 0; while (tuongPhan(c, '#FFFFFF') < min && i++ < 60) c = toi(c, 0.03); return c; };

const normHex = (v) => {
  const s = String(v || '').trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) return hex(rgb(s));
  return null;
};

/** Chuẩn hoá cấu hình giao diện trước khi lưu. Thiếu → lấy mặc định; sai kiểu → HttpError 400. */
export function normalizeTheme(input) {
  const t = input && typeof input === 'object' ? input : {};
  const d = DEFAULT_THEME;
  const mau = {};
  for (const { k, t: ten } of COLORS) {
    const v = t.mau && t.mau[k] != null ? normHex(t.mau[k]) : d.mau[k];
    if (!v) throw bad(`${ten}: mã màu phải dạng #RRGGBB`);
    mau[k] = v;
  }
  const chu = { ...d.chu, ...(t.chu || {}) };
  for (const k of ['body', 'heading']) if (!FONTS[chu[k]]) throw bad('Phông chữ không có trong danh sách: ' + String(chu[k]).slice(0, 40));
  chu.co = clampInt(chu.co, 16, 20, 16);            // chữ nội dung tối thiểu 16px (dễ đọc trên điện thoại)
  const bc = t.boCuc || {};
  const header = { ...d.boCuc.header };
  Object.keys(header).forEach((k) => { if (bc.header && typeof bc.header[k] === 'boolean') header[k] = bc.header[k]; });
  const known = new Map(HOME_BLOCKS.map((b) => [b.key, b.ten]));
  const khoi = [];
  (Array.isArray(bc.khoi) ? bc.khoi : d.boCuc.khoi).forEach((b) => {
    const key = String((b && b.key) || '').toLowerCase();
    if (!/^[a-z0-9-]{1,40}$/.test(key) || khoi.some((x) => x.key === key)) return;
    khoi.push({ key, ten: String((b && b.ten) || known.get(key) || key).slice(0, 60), bat: !(b && b.bat === false) });
  });
  HOME_BLOCKS.forEach((b) => { if (!khoi.some((x) => x.key === b.key)) khoi.push({ ...b, bat: true }); });   // khối mới (bản cũ chưa biết) → thêm cuối
  return {
    mau, chu,
    bo: { radius: clampInt(t.bo && t.bo.radius, 0, 24, d.bo.radius) },
    boCuc: {
      rongToiDa: clampInt(bc.rongToiDa, 960, 1600, d.boCuc.rongToiDa),
      cotSanPham: { mobile: clampInt(bc.cotSanPham && bc.cotSanPham.mobile, 1, 2, 2), desktop: clampInt(bc.cotSanPham && bc.cotSanPham.desktop, 2, 6, 4) },
      header, khoi,
    },
  };
}

/** Cảnh báo tương phản (không chặn lưu, chỉ báo cho quản trị). */
export function contrastWarnings(theme) {
  const m = theme.mau; const out = [];
  const r1 = tuongPhan(m.ink, m.bg); if (r1 < 4.5) out.push(`Màu chữ trên nền trang chỉ đạt ${r1.toFixed(2)}:1 (cần ≥ 4.5:1).`);
  const r2 = tuongPhan(m.ink, m['bg-soft']); if (r2 < 4.5) out.push(`Màu chữ trên nền mềm chỉ đạt ${r2.toFixed(2)}:1 (cần ≥ 4.5:1).`);
  const r3 = tuongPhan(m.primary, '#FFFFFF');
  if (r3 < 4.5) out.push(`Chữ trắng trên Màu chính đạt ${r3.toFixed(2)}:1. Nút và giá nên dùng biến --primary-strong (${datTuongPhan(m.primary)}) đã được làm đậm đủ 4.6:1.`);
  return out;
}

/** Bộ chọn CSS để áp trực tiếp. Dev sửa theo HTML thật của Polome (Bước 0). Để trống một mục = không sinh luật đó. */
export const DEFAULT_SELECTORS = { body: 'body', heading: 'h1, h2, h3', container: '', productGrid: '', header: '' };

/** Băm ngắn (FNV-1a) để làm ?v= cho file CSS. */
export function shortHash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); }

/** Sinh nội dung file CSS từ cấu hình (đã chuẩn hoá). */
export function buildCss(input, { selectors = DEFAULT_SELECTORS, version = '' } = {}) {
  const t = normalizeTheme(input); const m = t.mau; const sel = { ...DEFAULT_SELECTORS, ...selectors };
  const font = (name) => `'${name}', ${FONTS[name].fallback}`;
  const v = {
    '--primary': m.primary, '--primary-50': pha(m.primary, 0.055), '--primary-100': pha(m.primary, 0.14),
    '--primary-600': toi(m.primary, 0.12), '--primary-700': toi(m.primary, 0.24), '--primary-strong': datTuongPhan(m.primary),
    '--secondary': m.secondary, '--secondary-100': pha(m.secondary, 0.14), '--secondary-strong': datTuongPhan(m.secondary),
    '--accent': m.accent, '--accent-100': pha(m.accent, 0.18),
    '--ink': m.ink, '--bg': m.bg, '--bg-soft': m['bg-soft'],
    '--font-body': font(t.chu.body), '--font-head': font(t.chu.heading), '--fs-base': t.chu.co + 'px',
    '--radius': t.bo.radius + 'px', '--radius-sm': Math.max(t.bo.radius ? 4 : 0, Math.round(t.bo.radius * 0.62)) + 'px',
    // Polome: tên biến CSS sẵn có (style.css)
    '--font': font(t.chu.body), '--display': font(t.chu.heading), '--r': t.bo.radius + 'px', '--r-sm': Math.max(t.bo.radius ? 4 : 0, Math.round(t.bo.radius * 0.7)) + 'px',
    '--container': t.boCuc.rongToiDa + 'px', '--grid-cols-mobile': String(t.boCuc.cotSanPham.mobile), '--grid-cols-desktop': String(t.boCuc.cotSanPham.desktop),
  };
  const lines = [`/* Polome – giao diện tự sinh từ trang quản trị${version ? ' (phiên bản ' + version + ')' : ''}. Không sửa tay: sửa ở /admin/giao-dien. */`,
    ':root {', ...Object.entries(v).map(([k, x]) => `  ${k}: ${x};`), '}'];
  if (sel.body) lines.push(`${sel.body} { font-family: var(--font-body); font-size: var(--fs-base); color: var(--ink); background: var(--bg); }`);
  if (sel.heading) lines.push(`${sel.heading} { font-family: var(--font-head); }`);
  if (sel.container) lines.push(`${sel.container} { max-width: var(--container); }`);
  if (sel.productGrid) lines.push(`${sel.productGrid} { display: grid; grid-template-columns: repeat(var(--grid-cols-mobile), minmax(0, 1fr)); }`,
    `@media (min-width: 1024px) { ${sel.productGrid} { grid-template-columns: repeat(var(--grid-cols-desktop), minmax(0, 1fr)); } }`);
  if (sel.header && !t.boCuc.header.sticky) lines.push(`${sel.header} { position: static !important; }`);
  return lines.join('\n') + '\n';
}

/** Link Google Fonts cho đúng các phông đang dùng (display=swap: không chặn hiển thị chữ). */
export function fontHref(input) {
  const t = normalizeTheme(input);
  const fams = [...new Set([t.chu.body, t.chu.heading])].map((f) => 'family=' + FONTS[f].q);
  return 'https://fonts.googleapis.com/css2?' + fams.join('&') + '&display=swap';
}

/** Lớp gắn vào thẻ <html> để template / CSS của Polome ẩn hiện phần header. */
export function htmlClasses(input) {
  const h = normalizeTheme(input).boCuc.header; const c = [];
  if (!h.sticky) c.push('pl-no-sticky'); if (!h.hienTimKiem) c.push('pl-an-tim'); if (!h.hienGioHang) c.push('pl-an-gio'); if (!h.hienTaiKhoan) c.push('pl-an-tk');
  return c;
}

/** Thứ tự khối trang chủ đang bật (template trang chủ vẽ theo thứ tự này). */
export const homeBlocks = (input) => normalizeTheme(input).boCuc.khoi.filter((k) => k.bat).map((k) => k.key);

/** Nhãn tiếng Việt cho trang so sánh phiên bản. */
export const THEME_LABELS = {
  ...Object.fromEntries(COLORS.map((c) => ['mau.' + c.k, c.t])),
  'chu.body': 'Phông chữ nội dung', 'chu.heading': 'Phông chữ tiêu đề', 'chu.co': 'Cỡ chữ nền (px)', 'bo.radius': 'Bo góc (px)',
  'boCuc.rongToiDa': 'Độ rộng tối đa (px)', 'boCuc.cotSanPham.mobile': 'Số cột sản phẩm trên điện thoại', 'boCuc.cotSanPham.desktop': 'Số cột sản phẩm trên máy tính',
  'boCuc.header.sticky': 'Header dính khi cuộn', 'boCuc.header.hienTimKiem': 'Hiện ô tìm kiếm', 'boCuc.header.hienGioHang': 'Hiện giỏ hàng', 'boCuc.header.hienTaiKhoan': 'Hiện tài khoản',
  'boCuc.khoi': 'Khối trang chủ',
};
