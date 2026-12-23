// HTML PHÍA MÁY CHỦ (thuần): trang sự kiện /su-kien/<slug>, khối flash sale trang chủ (có data-end thật), thẻ sản phẩm kiểu Polome.
// Nội dung chính nằm sẵn trong HTML (tốt cho SEO), không chờ JavaScript.
import { esc, money, isoVN, vnDateTime } from './util.js';
import { displayPrice, homeFlash, flashActive, flashEndsAt, pausingEvent } from './flash.js';
import { publicCoupons } from './coupon.js';
import { activeGifts, giftText } from './gift.js';
import monThat from '../../../src/mon-that.js';

/** Trạng thái trang sự kiện lúc now. */
export function eventState(ev, now) {
  if (!ev || ev.hidden) return 'hidden';
  if (ev.end != null && now >= ev.end) return 'ended';
  if (ev.start != null && now >= ev.start) return 'live';
  if (ev.showFrom == null || now >= ev.showFrom) return 'upcoming';
  return 'not-yet';   // chưa tới ngày hiện trang
}

/**
 * Thẻ sản phẩm đúng markup Polome: article.card > a.card-img img + span.tag-off, .card-body > a.card-name, .price b/s, button.add-cart[data-id].
 * "Đã bán" chỉ in khi web truyền p.ban ≥ 10 (đơn web + số shop điền theo sổ); KHÔNG in sao. Giá gạch + nhãn -% chỉ in khi có giá thật để gạch.
 */
export function productCard(p, dp) {
  const off = dp.strike ? `<span class="tag-off">-${dp.pctOff}%</span>` : '';
  return `<article class="card"><a class="card-img" href="/san-pham/${esc(p.slug)}"><img src="${esc(p.image || '')}" alt="${esc(p.name)}" loading="lazy" width="400" height="400">${monThat.theMon(p.slug, p.name)}${off}</a>` +
    `<div class="card-body"><a class="card-name" href="/san-pham/${esc(p.slug)}">${esc(p.short_desc || p.name)}</a>` +
    `${p.ban >= 10 ? `<div class="da-ban">🔥 Đã bán ${Number(p.ban).toLocaleString('vi-VN')}</div>` : ''}` +
    `${p.tag ? '<div class="card-ok">✓ Chính hãng</div>' : ''}` +
    `<div class="price"><b>${money(dp.price)}</b>${dp.strike ? ` <s>${money(dp.strike)}</s>` : ''}</div>` +
    `${p.tag ? `<span class="card-tag">${esc(p.tag)}</span>` : ''}` +
    `${dp.flash ? `<div class="km-flash-note">⚡ ${esc(dp.flash.name)}</div>` : ''}` +
    `<div class="card-acts"><button class="btn btn-sm add-cart" type="button" data-id="${esc(p.id)}" aria-label="Thêm vào giỏ" title="Thêm vào giỏ"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6"/><circle cx="10" cy="20.5" r="1.3"/><circle cx="17" cy="20.5" r="1.3"/></svg></button></div></div></article>`;
}

const visible = (p) => p && !p.hidden;
const coUuDai = (byId) => (id) => !(byId(id) || {}).noPromo; // sản phẩm "không áp dụng ưu đãi" không nằm trong khu Flash Sale
const cards = (ids, byId, promo, now) => ids.map(byId).filter(visible).map((p) => productCard(p, displayPrice(p, 0, promo, now))).join('');
const countdown = (label, ts) => `<div class="km-dem"><span>${esc(label)}</span> <span class="countdown" data-countdown data-end="${esc(isoVN(ts))}"><b>00</b>:<b>00</b>:<b>00</b></span></div>`;

/**
 * Khối flash sale cho trang chủ Polome. Đồng hồ dùng data-end = giờ kết thúc THẬT (bản vá /js/app.js của gói 03 đọc thuộc tính này).
 * Không có đợt nào → '' (máy chủ ẩn cả mục). Đợt sắp chạy → hiện giờ bắt đầu, không đếm ngược giả.
 */
export function renderFlashBlock(promo, products, now) {
  const h = homeFlash(promo.flashSales, now, promo.events); if (!h) return '';
  const byId = mapOf(products);
  const ids = [...new Set(h.flash.items.map((i) => i.productId))].filter(coUuDai(byId));
  const head = h.state === 'live'
    ? `<h2>⚡ ${esc(h.flash.name)}</h2>${countdown('Kết thúc sau', h.end)}`
    : `<h2>⚡ ${esc(h.flash.name)}</h2><p class="km-sap">Bắt đầu lúc ${esc(vnDateTime(h.start))}</p>`;
  return `<section class="km-flash" data-flash-id="${esc(h.flash.id)}"><div class="km-flash-head">${head}</div><div class="grid km-grid">${cards(ids, byId, promo, now)}</div></section>`;
}

/** { 'data-end': ISO } của đợt flash đang chạy – cho template trang chủ Polome đã có sẵn khối đồng hồ. null = không có đợt nào (ẩn đồng hồ). */
export function flashCountdownAttr(promo, now) {
  const h = homeFlash(promo.flashSales, now, promo.events);
  return h && h.state === 'live' ? { 'data-end': isoVN(h.end) } : null;
}

function mapOf(products) { const m = new Map((products || []).map((p) => [Number(p.id), p])); return (id) => m.get(Number(id)); }

/**
 * Trang sự kiện. Trả { status, title, head, body } – máy chủ Polome bọc bằng layout chung (header/footer) qua hook renderPage,
 * hoặc dùng htmlDocument() bên dưới nếu chưa có layout.
 * @param {object} ev sự kiện   @param {object} o { products, promo, now, siteUrl, shopName, preview }
 */
export function renderEventPage(ev, o) {
  const { products, promo, now, siteUrl = '', shopName = 'Polome', preview = false } = o;
  const st = eventState(ev, now);
  if ((st === 'hidden' || st === 'not-yet') && !preview) return { status: 404 };
  const canonical = `${siteUrl}/su-kien/${ev.slug}`;
  const title = `${ev.title} – ${shopName}`;
  const noindex = ev.noindex || st === 'ended' || preview;
  const head = [
    `<meta name="description" content="${esc(ev.description || ev.tagline || ev.title)}">`,
    `<link rel="canonical" href="${esc(canonical)}">`,
    noindex ? '<meta name="robots" content="noindex">' : '',
    `<meta property="og:title" content="${esc(ev.title)}">`, `<meta property="og:type" content="website">`, `<meta property="og:url" content="${esc(canonical)}">`,
    ev.banner ? `<meta property="og:image" content="${esc(ev.banner.startsWith('/') ? siteUrl + ev.banner : ev.banner)}">` : '',
    ev.description || ev.tagline ? `<meta property="og:description" content="${esc(ev.description || ev.tagline)}">` : '',
    '<link rel="stylesheet" href="/khuyen-mai/assets/su-kien.css?v=1">',
  ].filter(Boolean).join('\n');

  if (st === 'ended' && !preview) {
    return { status: 410, title, head, body: `<main class="km-su-kien container"><div class="km-ket-thuc"><h1>${esc(ev.title)}</h1><p>Chương trình đã kết thúc lúc ${esc(vnDateTime(ev.end))}. Cảm ơn bạn đã quan tâm!</p><p><a class="btn" href="/san-pham">Xem sản phẩm đang bán</a></p></div></main>` };
  }
  const byId = mapOf(products);
  const live = st === 'live';
  const badge = preview && (st === 'hidden' || st === 'not-yet') ? 'Bản xem thử – khách chưa thấy trang này' : live ? 'Đang diễn ra' : st === 'ended' ? 'Đã kết thúc' : 'Sắp diễn ra';
  const time = `${vnDateTime(ev.start)} – ${vnDateTime(ev.end)}`;
  const dem = st === 'ended' ? '' : live ? countdown('Kết thúc sau', ev.end) : countdown('Bắt đầu sau', ev.start);
  // Flash sale + quà gắn sự kiện (đang chạy hoặc sắp chạy)
  const fl = (promo.flashSales || []).filter((f) => f.eventId === ev.id && !f.off && f.end > now);
  const flashHtml = fl.map((f) => {
    const on = flashActive(f, now);
    return `<section class="km-khoi km-flash"><h2>⚡ ${esc(f.name)}</h2>${on ? countdown('Kết thúc sau', flashEndsAt(f, now)) : `<p class="km-sap">${esc(vnDateTime(f.start))} – ${esc(vnDateTime(f.end))}${f.dailyFrom ? ` · ${esc(f.dailyFrom)}–${esc(f.dailyTo)} mỗi ngày` : ''}</p>`}` +
      `<div class="grid km-grid">${cards([...new Set(f.items.map((i) => i.productId))].filter(coUuDai(byId)), byId, promo, now)}</div></section>`;
  }).join('');
  const qua = activeGifts((promo.gifts || []).filter((g) => g.eventId === ev.id || (!g.eventId && !(ev.pauseRegular && live))), Math.max(now, ev.start || now), { productById: byId, pausing: pausingEvent(promo.events, Math.max(now, ev.start || now)) })
    .map(({ g }) => `<li>🎁 ${esc(giftText(g))}</li>`).join('');
  const ma = publicCoupons(promo.coupons, now).map((c) => `<li><code>${esc(c.code)}</code> ${esc(c.text)}${c.end ? ` · đến ${esc(vnDateTime(c.end))}` : ''}</li>`).join('');
  const blocks = (ev.blocks || []).map((b) => `<section class="km-khoi">${b.title ? `<h2>${esc(b.title)}</h2>` : ''}${b.lines.length ? `<ul class="km-dong">${b.lines.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${b.products.length ? `<div class="grid km-grid">${cards(b.products, byId, promo, now)}</div>` : ''}</section>`).join('');
  const body = `<main class="km-su-kien container">
<header class="km-dau">${ev.banner ? `<img class="km-banner" src="${esc(ev.banner)}" alt="${esc(ev.bannerAlt || ev.title)}" width="1200" height="500" fetchpriority="high">` : ''}
<div class="km-dau-chu"><span class="km-trang km-trang--${live ? 'on' : 'off'}">${esc(badge)}</span><h1>${esc(ev.title)}</h1>${ev.tagline ? `<p class="km-khau">${esc(ev.tagline)}</p>` : ''}
<p class="km-gio">${esc(time)}</p>${dem}
${ev.rules.length ? `<ul class="km-luat">${ev.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}</div></header>
${qua || ma ? `<section class="km-khoi km-uu-dai"><h2>Ưu đãi trong chương trình</h2><ul>${qua}${ma}</ul></section>` : ''}
${flashHtml}
${ev.products.length ? `<section class="km-khoi"><h2>Sản phẩm trong chương trình</h2><div class="grid km-grid">${cards(ev.products, byId, promo, now)}</div></section>` : ''}
${blocks}
<p class="km-xem-them"><a class="btn" href="/san-pham">Xem tất cả sản phẩm</a></p>
</main>`;
  return { status: 200, title, head, body };
}

/** Tài liệu HTML đầy đủ khi Polome chưa truyền layout (bản thử dùng). */
export function htmlDocument({ title, head, body }, { scripts = ['/js/app.js'] } = {}) {
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap">
<link rel="stylesheet" href="/css/style.css">
${head}</head><body>${body}<div class="toast" hidden></div>${scripts.map((s) => `<script src="${esc(s)}" defer></script>`).join('')}</body></html>`;
}

/** Link trang sự kiện cho sitemap.xml: chỉ trang đang hiện, chưa kết thúc, không noindex. */
export function eventSitemap(events, now, siteUrl = '') {
  return (events || []).filter((e) => !e.noindex && ['upcoming', 'live'].includes(eventState(e, now))).map((e) => ({ loc: `${siteUrl}/su-kien/${e.slug}`, lastmod: isoVN(e.updatedAt || e.start).slice(0, 10) }));
}
