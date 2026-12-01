// HTML RENDER SẴN PHÍA MÁY CHỦ cho trang sản phẩm (Polome render HTML ở máy chủ → Google đọc được điểm và đánh giá ngay).
// public/danh-gia.js chạy sau đó để thêm form viết đánh giá và cập nhật danh sách.
import { jsonForScript } from './reviews.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dateVN = (t) => { const d = new Date(Number(t) + 7 * 3600e3); return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`; };

/** Hàng sao dạng chữ (★ đầy theo điểm làm tròn), có nhãn cho trình đọc màn hình. */
export function starsHtml(v) {
  const n = Math.round(Number(v) || 0);
  return `<span class="cskh-stars" role="img" aria-label="${esc(String(v).replace('.', ','))} trên 5 sao">${'★'.repeat(n)}<span class="cskh-stars__off">${'★'.repeat(5 - n)}</span></span>`;
}

export function reviewItemHtml(r, shopName = 'Shop') {
  return `<li class="cskh-rv__item"><div class="cskh-rv__meta">${starsHtml(r.stars)}<b>${esc(r.name)}</b>${r.verified ? '<span class="cskh-rv__buyer">Đã mua hàng</span>' : ''}<time datetime="${new Date(r.createdAt).toISOString().slice(0, 10)}">${dateVN(r.createdAt)}</time></div>
<p>${esc(r.text).replace(/\n/g, '<br>')}</p>${r.photos && r.photos.length ? `<div class="cskh-rv__photos">${r.photos.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Ảnh khách gửi" width="88" height="88" loading="lazy"></a>`).join('')}</div>` : ''}${r.reply ? `<div class="cskh-rv__reply"><b>${esc(shopName)} trả lời:</b> ${esc(r.reply).replace(/\n/g, '<br>')}</div>` : ''}</li>`;
}

/**
 * Khối "Đánh giá của khách" render sẵn + thẻ JSON-LD (chỉ khi có đánh giá thật đang hiện).
 * @param {{summary, list, jsonLd}} data kết quả service.reviews.blockData(product)
 * @param {{id, name}} product
 * @param {{shopName?:string, withJsonLd?:boolean}} [o] withJsonLd=false khi Polome đã có JSON-LD Product riêng (gộp aggregateRating vào đó)
 */
export function reviewBlockHtml(data, product, { shopName = 'Polome', withJsonLd = true } = {}) {
  const { summary: s, list } = data;
  const bars = [5, 4, 3, 2, 1].map((n) => { const c = s.hist[n - 1] || 0; const w = s.count ? Math.round((c * 100) / s.count) : 0;
    return `<div class="cskh-rv__bar"><span>${n} ★</span><i><b style="width:${w}%"></b></i><small>${c}</small></div>`; }).join('');
  const html = `<section class="cskh-rv" id="cskhReviews" data-product-id="${esc(product.id)}" data-product-name="${esc(product.name)}" aria-labelledby="cskhRvTitle">
<h2 id="cskhRvTitle">Đánh giá của khách</h2>
<div class="cskh-rv__head"><div class="cskh-rv__score">${s.count ? `<b>${String(s.avg.toFixed(1)).replace('.', ',')}</b>${starsHtml(s.avg)}<small>${s.count} đánh giá</small>` : '<b>–</b><small>Chưa có đánh giá</small>'}</div>
<div class="cskh-rv__bars">${bars}</div>
<div class="cskh-rv__cta" data-cskh-rv-cta><p>Bạn đã dùng sản phẩm này? Chia sẻ cảm nhận để người khác tham khảo nhé.</p></div></div>
<div data-cskh-rv-form></div>
<ol class="cskh-rv__list">${list.map((r) => reviewItemHtml(r, shopName)).join('')}</ol>
</section>`;
  const ld = withJsonLd && data.jsonLd ? `<script type="application/ld+json" id="cskhRvLd">${jsonForScript(data.jsonLd)}</script>` : '';
  return html + ld;
}
