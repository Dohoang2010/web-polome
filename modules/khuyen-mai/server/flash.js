// FLASH SALE, GIÁ HIỂN THỊ, SỰ KIỆN ĐANG CHẠY (thuần, không I/O).
import { int, isoVN, vnMinuteOfDay, hhmm, VN_OFFSET_MS } from './util.js';

/** Sự kiện đang diễn ra có bật "tạm dừng chương trình thường ngày" (HCK suKienDangChay). */
export function pausingEvent(events, now) {
  return (events || []).find((e) => e && !e.hidden && e.pauseRegular && e.start != null && e.end != null && now >= e.start && now < e.end) || null;
}
/** Chương trình (flash / quà) có được chạy trong lúc này không, xét sự kiện tạm dừng (HCK: sk ? c.suKien === sk.id : …). */
export function allowedByEvent(prog, pausing) {
  return pausing ? prog.eventId === pausing.id : true;
}

/** Đợt flash sale đang chạy: trong [start, end) và (nếu có) trong khung giờ mỗi ngày theo giờ Việt Nam. */
export function flashActive(f, now) {
  if (!f || f.off || f.end == null) return false;
  if ((f.start != null && now < f.start) || now >= f.end) return false;
  const from = hhmm(f.dailyFrom), to = hhmm(f.dailyTo);
  if (from != null && to != null) { const m = vnMinuteOfDay(now); return m >= from && m < to; }
  return true;
}

/** Thời điểm kết thúc THẬT của lượt đang chạy (khung giờ hôm nay nếu có, không vượt end). Dùng cho data-end. */
export function flashEndsAt(f, now) {
  if (!flashActive(f, now)) return null;
  const to = hhmm(f.dailyTo);
  if (to == null || !f.dailyFrom) return f.end;
  const dayStart = Math.floor((now + VN_OFFSET_MS) / 864e5) * 864e5 - VN_OFFSET_MS;
  return Math.min(f.end, dayStart + to * 60000);
}

/** Lượt kế tiếp sẽ bắt đầu (để hiện "Sắp diễn ra"). null nếu đã hết hẳn. */
export function flashNextStart(f, now) {
  if (!f || f.off || f.end == null || now >= f.end) return null;
  const from = hhmm(f.dailyFrom), to = hhmm(f.dailyTo);
  let t = f.start != null && now < f.start ? f.start : now;
  if (from == null || to == null) return t > now ? t : null;
  for (let i = 0; i < 400; i++) {
    const dayStart = Math.floor((t + VN_OFFSET_MS) / 864e5) * 864e5 - VN_OFFSET_MS;
    const s = dayStart + from * 60000;
    if (s >= t && s < f.end) return s > now ? s : null;
    t = dayStart + 864e5;
  }
  return null;
}

/** Giá bán thường ngày của sản phẩm / phân loại (giá do shop nhập). null = phân loại không tồn tại. */
export function regularPrice(p, v = 0) {
  if (!p) return null;
  if (Array.isArray(p.variants) && p.variants.length) { const x = p.variants[Number(v) || 0]; return x ? int(x.price) : null; }
  return int(p.price);
}
const variantOf = (p, v) => (p && Array.isArray(p.variants) && p.variants.length ? p.variants[Number(v) || 0] || null : null);

/** Làm tròn giá giảm % về 100đ như HCK giờ vàng (giamGia). */
export const pctPrice = (reg, pct) => Math.round(reg * (1 - pct / 100) / 100) * 100;

/**
 * Giá flash thấp nhất cho 1 sản phẩm / phân loại trong các đợt đang chạy.
 * @returns {{price:number, flash:object}|null}  null = không có flash hoặc flash không rẻ hơn giá thường.
 */
export function flashPriceFor(p, v, flashSales, now, pausing = null) {
  const reg = regularPrice(p, v); if (reg == null || reg <= 0 || p.noPromo) return null; // noPromo: shop không cho áp ưu đãi
  let best = null;
  for (const f of flashSales || []) {
    if (!flashActive(f, now) || !allowedByEvent(f, pausing)) continue;
    for (const it of f.items || []) {
      if (Number(it.productId) !== Number(p.id)) continue;
      if (it.variant != null && Number(it.variant) !== (Number(v) || 0)) continue;
      const price = it.price != null && it.price > 0 ? int(it.price) : it.pct != null ? pctPrice(reg, it.pct) : null;
      if (price == null || price > reg || price < 0) continue; // = giá thường: shop để giảm 0% (chỉ hiện trong khu Flash Sale)
      if (!best || price < best.price) best = { price, flash: f };
    }
  }
  return best;
}

/**
 * Giá để in ra thẻ sản phẩm / trang sản phẩm (máy chủ Polome gọi khi render).
 * strike (giá gạch ngang) CHỈ là giá thật: giá thường ngày khi đang flash sale, hoặc compareAt admin nhập khi bật display.showCompareAt.
 * Không tự nhân 1,25 – trả 0 khi không có giá thật để gạch.
 */
export function displayPrice(p, v, promo, now) {
  const reg = regularPrice(p, v); if (reg == null) return null;
  const pausing = pausingEvent(promo.events, now);
  const fl = flashPriceFor(p, v, promo.flashSales, now, pausing);
  const price = fl ? fl.price : reg;
  let strike = 0;
  if (fl && fl.price < reg) strike = reg;
  else if (promo.settings && promo.settings.display && promo.settings.display.showCompareAt) {
    const va = variantOf(p, v); const cmp = int((va && va.compareAt) || p.compareAt);
    if (cmp > price) strike = cmp;
  }
  return { price, regular: reg, strike, pctOff: strike ? Math.round((1 - price / strike) * 100) : 0,
    flash: fl ? { id: fl.flash.id, name: fl.flash.name, end: isoVN(flashEndsAt(fl.flash, now)) } : null };
}

/** Đợt flash sale để hiện ở trang chủ: đang chạy (ưu tiên) hoặc sắp chạy gần nhất. */
export function homeFlash(flashSales, now, events = []) {
  const pausing = pausingEvent(events, now);
  const list = (flashSales || []).filter((f) => f.showOnHome !== false && allowedByEvent(f, pausing));
  const live = list.filter((f) => flashActive(f, now)).sort((a, b) => flashEndsAt(a, now) - flashEndsAt(b, now))[0];
  if (live) return { state: 'live', flash: live, end: flashEndsAt(live, now) };
  const next = list.map((f) => ({ f, s: flashNextStart(f, now) })).filter((x) => x.s != null).sort((a, b) => a.s - b.s)[0];
  return next ? { state: 'soon', flash: next.f, start: next.s } : null;
}
