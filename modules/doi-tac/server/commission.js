// TÍNH HOA HỒNG (thuần: chỉ nhận dữ liệu, trả kết quả, không đọc/ghi kho).
//
// Mức % cho mỗi dòng sản phẩm của đơn, theo thứ tự (giống HCK `tinhHH`, shop cũ chốt 07/10/2026):
//   1) Chiến dịch riêng đang chạy có đối tác + sản phẩm đó → lấy mức CAO NHẤT nếu có nhiều chiến dịch.
//   2) % riêng của sản phẩm; sản phẩm bị "Loại bỏ" → 0%.
//   3) [Bổ sung cho Polome] % của nhóm hàng (danh mục); nhóm bị loại bỏ → 0%.
//   4) Sản phẩm chưa thêm vào chương trình → 0% (hoặc % mặc định theo nguồn nếu tắt "chỉ sản phẩm đã thêm").
// Khi đã có (1), (2) hoặc (3) thì mọi nguồn dùng chung mức đó. Đơn gán tay không có chi tiết sản phẩm
// (dòng '*') dùng chiến dịch "toàn bộ sản phẩm" nếu có, không thì % mặc định của nguồn.
// Đối tác tự mua → 0.
// Tiền tính cho từng dòng = tiền hàng khách trả (sau giảm, không ship) chia theo tỉ lệ giá × số lượng.
import { CAMPAIGN_STATUS } from './labels.js';

/** Chiến dịch đang áp dụng cho đối tác tại thời điểm `ts`. */
export function activeCampaigns(campaigns, partnerCode, ts) {
  return (campaigns || []).filter((c) => c && c.status === CAMPAIGN_STATUS.RUNNING
    && (c.partners || []).includes(partnerCode)
    && (!c.start || c.start <= ts) && (!c.end || c.end >= ts));
}

/**
 * Mức % cho một sản phẩm.
 * @param {{productId:string, category?:string, source:string}} line
 * @param {{config:object, productRates:object, categoryRates:object, campaigns:object[]}} ctx
 *   campaigns: đã lọc bằng activeCampaigns
 * @returns {{rate:number, basis:string, campaign:string}}
 */
export function resolveRate({ productId, category, source }, ctx) {
  const { config, productRates = {}, categoryRates = {}, campaigns = [] } = ctx;
  const id = String(productId);
  const sourceDefault = Number(config.rates?.[source]) || 0;
  let best = null, cd = '';
  for (const c of campaigns) {
    const v = c.allProducts ? c.allRate : (c.rates && c.rates[id] != null ? Number(c.rates[id]) : null);
    if (v != null && Number.isFinite(Number(v)) && (best === null || Number(v) > best)) { best = Number(v); cd = c.id; }
  }
  if (best !== null) return { rate: best, basis: 'campaign', campaign: cd };
  if (id === '*') return { rate: sourceDefault, basis: 'default', campaign: '' };
  const pr = productRates[id];
  if (pr && pr.excluded) return { rate: 0, basis: 'product_excluded', campaign: '' };
  if (pr) return { rate: pr.rate != null ? Number(pr.rate) : sourceDefault, basis: 'product', campaign: '' };
  const cr = category != null ? categoryRates[String(category)] : null;
  if (cr && cr.excluded) return { rate: 0, basis: 'category_excluded', campaign: '' };
  if (cr) return { rate: cr.rate != null ? Number(cr.rate) : sourceDefault, basis: 'category', campaign: '' };
  return config.onlyListedProducts === false
    ? { rate: sourceDefault, basis: 'default', campaign: '' }
    : { rate: 0, basis: 'not_listed', campaign: '' };
}

/**
 * Chia tiền hàng khách trả cho từng dòng theo giá × SL; dòng cuối nhận phần dư để tổng khớp tuyệt đối.
 * Mọi giá = 0 → chia đều.
 */
export function splitBase(items, goodsTotal) {
  const total = Math.max(0, Math.round(Number(goodsTotal) || 0));
  const weight = (x) => Math.max(0, Number(x.qty) || 1) * Math.max(0, Number(x.price) || 0);
  const sum = items.reduce((a, x) => a + weight(x), 0);
  let given = 0;
  return items.map((x, i) => {
    const share = i === items.length - 1 ? total - given
      : sum ? Math.round(weight(x) * total / sum) : Math.round(total / items.length);
    given += share;
    return share;
  });
}

/**
 * Hoa hồng cho cả đơn.
 * @param {{items:Array<{productId:string|number, qty?:number, price?:number, category?:string}>, goodsTotal:number,
 *          source:string, partnerCode:string, ts:number}} order
 * @param {{config:object, productRates:object, categoryRates:object, campaigns:object[]}} ctx  campaigns = TẤT CẢ chiến dịch
 * @returns {{rate:number, commission:number, lines:object[], campaigns:string[]}}
 *   rate = % bình quân (2 chữ số), lines = chi tiết từng dòng (để đối soát).
 */
export function computeCommission({ items, goodsTotal, source, partnerCode, ts }, ctx) {
  if (source === 'self') return { rate: 0, commission: 0, lines: [], campaigns: [] };
  const base = Math.max(0, Math.round(Number(goodsTotal) || 0));
  const camps = activeCampaigns(ctx.campaigns, partnerCode, ts);
  const c2 = { ...ctx, campaigns: camps };
  const list = (items || []).filter((x) => x && x.productId != null && x.productId !== '').slice(0, 100);
  if (!list.length) {
    const m = resolveRate({ productId: '*', source }, c2);
    const h = Math.round(base * m.rate / 100);
    return { rate: m.rate, commission: h, lines: [{ productId: '*', base, rate: m.rate, commission: h, basis: m.basis, campaign: m.campaign }], campaigns: m.campaign ? [m.campaign] : [] };
  }
  const shares = splitBase(list, base);
  const lines = []; const used = new Set(); let total = 0;
  list.forEach((x, i) => {
    const m = resolveRate({ productId: String(x.productId), category: x.category, source }, c2);
    const h = Math.round(shares[i] * m.rate / 100);
    total += h; if (m.campaign) used.add(m.campaign);
    lines.push({ productId: String(x.productId), qty: Math.max(1, Number(x.qty) || 1), base: shares[i], rate: m.rate, commission: h, basis: m.basis, campaign: m.campaign });
  });
  return { rate: base ? Math.round(total / base * 10000) / 100 : 0, commission: total, lines, campaigns: [...used] };
}

/** Mức % đối tác thấy trên trang "lấy link" cho một sản phẩm (null = không có hoa hồng). */
export function partnerProductRate(product, partnerCode, ts, ctx) {
  const m = resolveRate({ productId: String(product.id), category: product.category, source: 'link' },
    { ...ctx, campaigns: activeCampaigns(ctx.campaigns, partnerCode, ts) });
  return m.rate > 0 ? m : null;
}
