// BANNER TRANG CHỦ – luật thuần. Chép từ HCK m-website.js (banner chữ + ảnh, link, thứ tự bằng ↑ ↓)
// và lịch hiện của banner sự kiện (HCK `hienTu` → `ketThuc`). Thêm: bật/tắt, bắt buộc mô tả ảnh.
import { oneLine, colorOk, safeLink, parseVnTime, randomId } from './util.js';
import { altError } from './media.js';

export const MAX_BANNERS = 12;
export const MAX_LIVE = 8;   // số banner chạy cùng lúc trên trang chủ (nhiều hơn khách không xem hết)

/**
 * Chuẩn hoá banner do quản trị gửi lên. Trả { banner, errors[] }.
 * Hai kiểu như HCK: (1) banner ảnh: ảnh máy tính (+ ảnh điện thoại tuỳ chọn), link, mô tả ảnh;
 * (2) banner chữ: dòng nhỏ (eyebrow), tiêu đề, mô tả, chữ trên nút, màu nền, ảnh bên cạnh.
 * Polome đang vẽ slider kiểu (2): `a.slide[style=--bg] > .slide-txt(.eyebrow, h2, p, .btn) + img`.
 */
export function normalizeBanner(input = {}, existing = null) {
  const b = input || {}; const errors = [];
  const out = {
    id: existing ? existing.id : randomId('bn_', 10),
    title: oneLine(b.title, 80),
    eyebrow: oneLine(b.eyebrow, 40),
    sub: oneLine(b.sub, 160),
    cta: oneLine(b.cta, 24),
    link: safeLink(b.link),
    bg: colorOk(b.bg, '#FFE3C2'),
    imageId: oneLine(b.imageId, 40),
    imageMobileId: oneLine(b.imageMobileId, 40),
    alt: oneLine(b.alt, 180),
    startAt: parseVnTime(b.startAt),
    endAt: parseVnTime(b.endAt),
    active: b.active === undefined ? true : !!b.active,
    order: Number.isFinite(Number(b.order)) ? Number(b.order) : (existing ? existing.order : 999),
    createdAt: existing ? existing.createdAt : null,
  };
  if (String(b.link || '').trim() && !out.link) errors.push('Link không hợp lệ: dùng đường dẫn trong web (/san-pham/...) hoặc https://...');
  if (!out.link) errors.push('Cần link khi bấm (ví dụ /danh-muc/dac-san).');
  if (!out.imageId && !out.title) errors.push('Banner cần ảnh hoặc tiêu đề.');
  if (out.imageId) { const ae = altError(out.alt); if (ae) errors.push(ae); }
  if (Number.isNaN(out.startAt)) errors.push('Ngày bắt đầu không đúng dạng.');
  if (Number.isNaN(out.endAt)) errors.push('Ngày kết thúc không đúng dạng.');
  if (out.startAt && out.endAt && out.endAt <= out.startAt) errors.push('Ngày kết thúc phải sau ngày bắt đầu.');
  return { banner: out, errors };
}

/** Banner đang hiện cho khách lúc `now`: đang bật và trong khoảng [startAt, endAt). */
export function isLive(b, now) {
  if (!b || !b.active) return false;
  if (b.startAt && now < b.startAt) return false;
  if (b.endAt && now >= b.endAt) return false;
  return !!(b.imageId || b.title);
}

/** Trạng thái để hiện trong trang quản trị. */
export function bannerStatus(b, now) {
  if (!b.active) return { key: 'off', label: 'Đang tắt' };
  if (b.endAt && now >= b.endAt) return { key: 'expired', label: 'Đã hết hạn' };
  if (b.startAt && now < b.startAt) return { key: 'scheduled', label: 'Hẹn giờ' };
  return { key: 'live', label: 'Đang chạy' };
}

/** Sắp theo thứ tự (số nhỏ lên trước), cùng thứ tự thì banner mới tạo trước. */
export const sortBanners = (list) => [...list].sort((a, b) => (a.order - b.order) || ((b.createdAt || 0) - (a.createdAt || 0)));

/** Danh sách banner cho trang chủ. */
export function liveBanners(list, now, max = MAX_LIVE) {
  return sortBanners(list).filter((b) => isLive(b, now)).slice(0, max);
}

/**
 * Đổi thứ tự theo mảng id (kéo thả hoặc ↑ ↓). Id lạ bị bỏ qua, banner không có trong mảng xếp xuống cuối.
 * @returns {Array<{id:string, order:number}>}
 */
export function reorder(list, ids) {
  const known = new Set(list.map((b) => b.id)); const seen = new Set(); const out = [];
  for (const id of Array.isArray(ids) ? ids : []) if (known.has(id) && !seen.has(id)) { seen.add(id); out.push(id); }
  for (const b of sortBanners(list)) if (!seen.has(b.id)) out.push(b.id);
  return out.map((id, i) => ({ id, order: (i + 1) * 10 }));
}
