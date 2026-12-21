// HTML CHO TRANG SẢN PHẨM – hàm thuần, trả chuỗi HTML. Thẻ sản phẩm theo đúng markup Polome (article.card).
// Câu bắt buộc giữ nguyên chữ (gói 03): chỉ chèn khi trong khối có sản phẩm thuộc loại đó.
import { esc, money } from './util.js';
import { priceOf, compareAtOf, bundleTotals } from './goi-y.js';
import monThat from '../../../src/mon-that.js';

export const LINE_SUA = 'Sữa mẹ là thức ăn tốt nhất cho sức khỏe và sự phát triển toàn diện của trẻ nhỏ.';
export const LINE_TPCN = 'Thực phẩm này không phải là thuốc, không có tác dụng thay thế thuốc chữa bệnh.';

const url = (p) => `/san-pham/${encodeURIComponent(String(p.slug || ''))}`;
const img = (p) => esc(p.image || '');

/** Ghi chú bắt buộc cho một nhóm sản phẩm (sữa công thức, thực phẩm bảo vệ sức khoẻ). */
export function noticeFor(products) {
  const out = [];
  if (products.some((p) => (p.needs || []).includes('sua-cong-thuc'))) out.push(LINE_SUA);
  if (products.some((p) => p.category === 'vitamin' || p.isSupplement === true)) out.push(LINE_TPCN);
  return out.length ? `<p class="mk-note">${out.map(esc).join('<br>')}</p>` : '';
}

/** Một thẻ sản phẩm kiểu Polome. Giá gạch / nhãn -% chỉ khi Polome có compareAt thật. */
export function renderCard(p) {
  const vs = Array.isArray(p.variants) ? p.variants.filter((v) => !v.oos) : [];
  const prices = vs.map((v) => Number(v.price) || 0);
  const from = prices.length > 1 && new Set(prices).size > 1;
  const price = from ? Math.min(...prices) : priceOf(p, 0);
  const old = from ? 0 : compareAtOf(p, 0);
  const off = old ? Math.round((1 - price / old) * 100) : 0;
  return `<article class="card">
  <a href="${url(p)}" class="card-img">
    <img src="${img(p)}" alt="${esc(p.name)}" loading="lazy" width="300" height="300">${monThat.theMon(p.slug, p.name)}
    ${off > 0 ? `<span class="tag-off">-${off}%</span>` : ''}
  </a>
  <div class="card-body">
    <a href="${url(p)}" class="card-name">${esc(p.name)}</a>
    ${p.ban >= 10 ? `<div class="da-ban">🔥 Đã bán ${Number(p.ban).toLocaleString('vi-VN')}</div>` : ''}
    ${p.tag ? '<div class="card-ok">✓ Chính hãng</div>' : ''}
    <div class="price"><b>${from ? 'Từ ' : ''}${money(price)}</b>${old ? `<s>${money(old)}</s>` : ''}</div>
    ${p.tag ? `<span class="card-tag">${esc(p.tag)}</span>` : ''}
    <div class="card-acts"><button class="btn btn-sm add-cart" data-id="${esc(p.id)}" aria-label="Thêm vào giỏ" title="Thêm vào giỏ"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6"/><circle cx="10" cy="20.5" r="1.3"/><circle cx="17" cy="20.5" r="1.3"/></svg></button></div>
  </div>
</article>`;
}

/** Khối "Sản phẩm tương tự" – thay khối "Sản phẩm cùng loại" hiện có của Polome. Không có món → ''. */
export function renderSimilarBlock({ title, products }) {
  if (!products || !products.length) return '';
  return `<section class="block mk-similar" data-mk-similar><div class="block-hd"><h2>${esc(title)}</h2></div><div class="grid g5">${products.map(renderCard).join('\n')}</div>${noticeFor(products)}</section>`;
}

/**
 * Khối "Mua kèm tiết kiệm".
 * @param {object} o
 * @param {{source:string, items:Array<{id, v, q, main?}>}} o.bundle kết quả pickBundle
 * @param {Map<number, object>} o.byId sản phẩm theo id
 * @param {Array} o.combos combo của gói 09 (để trình duyệt tự so khi khách bỏ tick)
 * @param {object} o.cfg cấu hình
 */
export function renderBundleBlock({ bundle, byId, combos = [], cfg }) {
  if (!bundle || bundle.items.length < 2) return '';
  const rows = bundle.items.map((it) => ({ ...it, p: byId.get(Number(it.id)) })).filter((r) => r.p);
  if (rows.length < 2) return '';
  const main = rows[0];
  const sel = rows.map((r) => ({ id: Number(r.id), v: r.v, q: r.q, price: priceOf(r.p, r.v) }));
  const t = bundleTotals(sel, combos);
  // Chỉ gửi xuống trình duyệt các combo có chứa sản phẩm này (để so khi khách bỏ tick / đổi phân loại)
  const mine = (combos || []).filter((c) => (c.items || []).some((i) => Number(i.id ?? i.productId) === Number(main.id)))
    .map((c) => ({ id: c.id, name: c.name, price: c.price, items: c.items.map((i) => ({ id: Number(i.id ?? i.productId), v: i.variant !== undefined ? i.variant : (i.v ?? null), q: Number(i.q ?? i.qty) || 1 })) }));
  const vLabel = (r) => { const v = (r.p.variants || [])[r.v]; return v && (r.p.variants || []).length > 1 ? ` · ${esc(v.label || v.name || '')}` : ''; };
  const item = (r, i) => `<li class="mk-item${r.main ? ' is-main' : ''}">
    <label class="mk-label">
      <input type="checkbox" checked${r.main ? ' disabled' : ''} data-mk-item data-id="${esc(r.id)}" data-v="${esc(r.v)}" data-q="${esc(r.q)}" data-price="${esc(priceOf(r.p, r.v))}"${r.main ? ' data-main' : ''} aria-label="${esc(r.p.name)}">
      <img src="${img(r.p)}" alt="${esc(r.p.name)}" width="64" height="64" loading="lazy">
      <span class="mk-text"><span class="mk-n">${r.main ? esc(r.p.name) : `<a href="${url(r.p)}">${esc(r.p.name)}</a>`}${r.main ? ' <small>(sản phẩm này)</small>' : ''}<span class="mk-var" data-mk-var>${vLabel(r)}</span></span>
      <span class="mk-p"><b data-mk-price>${money(priceOf(r.p, r.v))}</b>${r.q > 1 ? ` <small>× ${r.q}</small>` : ''}</span></span>
    </label>${i < rows.length - 1 ? '<span class="mk-plus" aria-hidden="true">+</span>' : ''}
  </li>`;
  const id = `mk-${esc(main.id)}`;
  return `<section class="mk-bundle" data-mk-bundle data-source="${esc(bundle.source)}" data-freeship="${esc(cfg.freeshipFrom || 0)}" data-combos="${esc(JSON.stringify(mine))}" aria-labelledby="${id}">
  <div class="mk-head"><h2 id="${id}">${esc(cfg.bundleTitle)}</h2>${cfg.bundleSub ? `<p>${esc(cfg.bundleSub)}</p>` : ''}</div>
  <ul class="mk-items">${rows.map(item).join('')}</ul>
  <div class="mk-foot">
    <div class="mk-tot">Tổng cộng: <s data-mk-old${t.combo ? '' : ' hidden'}>${t.combo ? money(t.total) : ''}</s> <b data-mk-total>${money(t.combo ? t.combo.price : t.total)}</b>
      <span class="mk-save" data-mk-save${t.combo ? '' : ' hidden'}>${t.combo ? `Giá combo “${esc(t.combo.name)}” · tiết kiệm ${money(t.combo.saving)}` : ''}</span>
      <span class="mk-ship" data-mk-ship></span></div>
    <button type="button" class="btn mk-add" data-mk-add>Thêm <span data-mk-count>${t.count}</span> sản phẩm vào giỏ</button>
  </div>
  <p class="mk-msg" data-mk-msg role="status" aria-live="polite"></p>
  ${noticeFor(rows.map((r) => r.p))}
</section>`;
}
