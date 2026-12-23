// TÍNH TIỀN GIỎ HÀNG – một hàm thuần duy nhất tinhGio(cart, ctx). Không đọc/ghi gì bên ngoài, không dùng Date.now() (giờ lấy từ ctx.now).
//
// THỨ TỰ ÁP (theo HCK js/app.js + checkout.html calc()):
//  1. Giá đơn vị: flash sale đang chạy (lấy giá thấp nhất nếu nhiều đợt; % làm tròn 100đ).
//  2. Combo: đủ bộ trong giỏ thì cả bộ tính giá combo, CHỈ khi rẻ hơn giá đang tính (kể cả giá flash) → không cộng dồn với flash.
//  3. "Mua nhiều giảm %" theo dòng (HCK "mua từ 2 giảm 3%", tắt sẵn). Phần đã vào combo không tính.
//     → base = tạm tính − combo − mua nhiều.
//  4. Mỗi đơn 1 mã giảm giá (tính trên base; mã sản phẩm tính trên phần tiền sản phẩm áp dụng).
//     Ưu đãi hạng (tắt sẵn) = base × %. Hạng và mã KHÔNG cộng dồn (trừ khi bật): lấy mức lợi hơn, bằng nhau thì giữ hạng.
//  5. Quà tặng: 1 chương trình lợi nhất + chương trình cộng dồn. Mã giảm tiền chặn quà (mã chỉ freeship thì không);
//     khách có hạng không nhận chương trình "chỉ khách mới"; khách được chọn "giảm % thay quà" nếu chương trình cho.
//  6. Phí ship: miễn khi mã freeship / mã freeship tự áp / (tạm tính − giảm) ≥ mức miễn phí.
//  7. Tổng = max(0, tạm tính − giảm) + ship.
import { int } from './util.js';
import { flashPriceFor, pausingEvent, regularPrice } from './flash.js';
import { applyCoupon, autoFreeship } from './coupon.js';
import { activeGifts, giftBlockReason, pickGift } from './gift.js';
import { DEFAULT_SETTINGS } from './config.js';

/** Hạng theo tổng chi tiêu (HCK tierOf). */
export function tierOf(spend, levels) {
  const ls = [...(levels || [])].sort((a, b) => a.min - b.min);
  let t = ls[0] || { key: 'new', label: 'Khách mới', min: 0, pct: 0 };
  for (const l of ls) if (Number(spend) >= l.min) t = l;
  return t;
}

/** Combo đang bán lúc now. */
export const comboActive = (c, now) => !!c && !c.off && (c.start == null || now >= c.start) && (c.end == null || now < c.end);

/**
 * Ghép combo vào giỏ (tham lam: mỗi vòng lấy bộ tiết kiệm nhiều nhất, lấy món đắt nhất trước).
 * Sửa line.comboQty. Trả [{ id, name, sets, saving }].
 */
export function applyCombos(lines, combos, now) {
  const used = new Map();   // comboId → { sets, saving }
  const act = (combos || []).filter((c) => comboActive(c, now) && (c.items || []).length);
  for (let guard = 0; guard < 500; guard++) {
    let best = null;
    for (const c of act) {
      const take = [];   // [{ line, n }]
      let ok = true, cost = 0;
      const free = new Map(lines.map((l) => [l, l.qty - l.comboQty]));
      for (const it of c.items) {
        let need = it.qty;
        const match = lines.filter((l) => Number(l.id) === Number(it.productId) && (it.variant == null || Number(it.variant) === Number(l.v || 0))).sort((a, b) => b.price - a.price);
        for (const l of match) { const n = Math.min(need, free.get(l)); if (n > 0) { take.push({ line: l, n }); free.set(l, free.get(l) - n); cost += n * l.price; need -= n; } if (!need) break; }
        if (need) { ok = false; break; }
      }
      if (!ok) continue;
      const saving = cost - c.price;
      if (saving > 0 && (!best || saving > best.saving)) best = { c, take, saving };
    }
    if (!best) break;
    best.take.forEach(({ line, n }) => { line.comboQty += n; });
    const u = used.get(best.c.id) || { id: best.c.id, name: best.c.name, sets: 0, saving: 0 };
    u.sets += 1; u.saving += best.saving; used.set(best.c.id, u);
  }
  return [...used.values()];
}

/**
 * Tính tiền giỏ.
 * @param {Array<{id:number, v?:number, q:number}>} cart giỏ đúng dạng localStorage 'cart' của Polome ({id, v, q}); nhận cả {qty}
 * @param {object} ctx
 *   now: ms (bắt buộc truyền để kiểm thử được)
 *   products: Array | Map  sản phẩm Polome { id, name, slug, price, image, stock?, hidden?, variants?: [{label, price, oos?, compareAt?}] }
 *   promo: { flashSales, combos, coupons, gifts, events, settings }
 *   coupon: mã khách nhập
 *   customer: { phone?, verified?, spend?, hasOrdered? } | null   (spend = tổng chi tiêu đơn không huỷ/hoàn, dùng cho hạng)
 *   couponUsage: { total, byCustomer } lượt đã dùng của mã đang nhập
 *   shipping: { fee, freeshipMin }  phí ship Polome đã tính cho địa chỉ + mức miễn phí
 *   giftChoice: 'qua' | 'giam'  (chương trình cho chọn giảm % thay quà)
 *   giftOption: nhãn quà khách chọn
 *   giftOptions: { [programmeId]: nhãn } vị quà khách chọn cho từng chương trình (thêm cho gói 16; ưu tiên hơn giftOption)
 */
export function tinhGio(cart, ctx = {}) {
  const now = Number(ctx.now);
  if (!Number.isFinite(now)) throw new Error('tinhGio: thiếu ctx.now');
  const promo = { flashSales: [], combos: [], coupons: [], gifts: [], events: [], ...(ctx.promo || {}) };
  const D = DEFAULT_SETTINGS(), S = promo.settings || {};
  const settings = { tiers: { ...D.tiers, ...(S.tiers || {}) }, rules: { ...D.rules, ...(S.rules || {}) }, multiBuy: { ...D.multiBuy, ...(S.multiBuy || {}) }, display: { ...D.display, ...(S.display || {}) } };
  const byId = ctx.products instanceof Map ? (id) => ctx.products.get(Number(id)) : (() => { const m = new Map((ctx.products || []).map((p) => [Number(p.id), p])); return (id) => m.get(Number(id)); })();
  const pausing = pausingEvent(promo.events, now);
  const errors = [];

  // ---- 1. Dòng giỏ + giá flash ----
  const merged = new Map();
  for (const it of Array.isArray(cart) ? cart : []) {
    const id = Number(it && it.id), v = Number(it && it.v) || 0, q = Math.floor(Number(it && (it.q ?? it.qty)) || 0);
    if (!Number.isInteger(id) || id <= 0 || q <= 0) continue;
    const k = `${id}:${v}`; merged.set(k, { id, v, q: (merged.get(k)?.q || 0) + q });
  }
  const lines = [];
  for (const { id, v, q } of merged.values()) {
    const p = byId(id);
    if (!p || p.hidden) { errors.push(`${p ? p.name : 'Một sản phẩm'} hiện không còn bán, đã bỏ khỏi giỏ`); continue; }
    const va = Array.isArray(p.variants) && p.variants.length ? p.variants[v] : null;
    const reg = regularPrice(p, v);
    if (reg == null || (va && va.oos)) { errors.push(`${p.name}${va ? ' – ' + va.label : ''} đã hết hàng, đã bỏ khỏi giỏ`); continue; }
    let qty = Math.min(q, 999);
    if (p.stock != null && Number(p.stock) <= 0) { errors.push(`${p.name} đã hết hàng, đã bỏ khỏi giỏ`); continue; }
    if (p.stock != null && qty > Number(p.stock)) { qty = Number(p.stock); errors.push(`${p.name} chỉ còn ${qty} sản phẩm`); }
    const fl = flashPriceFor(p, v, promo.flashSales, now, pausing);
    const price = fl ? fl.price : reg;
    lines.push({ id, v, qty, name: p.name, slug: p.slug || '', image: p.image || '', variant: va ? va.label || '' : '', stock: p.stock ?? null,
      regularPrice: reg, price, strikePrice: fl && fl.price < reg ? reg : 0, flash: fl ? { id: fl.flash.id, name: fl.flash.name } : null, total: price * qty, comboQty: 0, ...(p.noPromo ? { noPromo: true } : {}) });
  }

  // ---- 2. Combo ----
  // noPromo: sản phẩm shop không cho áp ưu đãi – vẫn tính tiền hàng, nhưng đứng ngoài combo / mua nhiều / mã / hạng / quà / freeship
  const kmLines = lines.filter((l) => !l.noPromo), coNoPromo = kmLines.length < lines.length;
  const combos = applyCombos(kmLines, promo.combos, now);
  const comboDiscount = combos.reduce((s, c) => s + c.saving, 0);
  for (const l of lines) { l.eligibleQty = l.qty - l.comboQty; l.eligibleTotal = l.eligibleQty * l.price; }
  const subtotal = lines.reduce((s, l) => s + l.total, 0);

  // ---- 3. Mua nhiều ----
  const mb = settings.multiBuy || {};
  const multiBuyDiscount = mb.enabled ? kmLines.reduce((s, l) => s + (l.eligibleQty >= mb.minQty ? Math.round(l.eligibleTotal * mb.pct / 100) : 0), 0) : 0;
  const base = Math.max(0, kmLines.reduce((s, l) => s + l.total, 0) - comboDiscount - multiBuyDiscount);

  // ---- 4. Mã + hạng ----
  const code = String(ctx.coupon || '').trim();
  let cr = code && kmLines.length ? applyCoupon(code, base, kmLines, { coupons: promo.coupons, now, customer: ctx.customer, usage: ctx.couponUsage }) : null;
  if (code && lines.length && (!kmLines.length || (cr && cr.ok && cr.freeship && coNoPromo))) cr = { ok: false, code, discount: 0, msg: 'Sản phẩm trong giỏ không áp dụng mã giảm giá' };
  const couponAmt = cr && cr.ok ? cr.discount : 0;
  const T = settings.tiers || {};
  const cu = ctx.customer || null;
  const tier = tierOf(cu && cu.spend, T.levels);
  const tierEligible = !!(T.enabled && cu && (!T.verifiedOnly || cu.verified));
  const tierPct = tierEligible ? Number(tier.pct) || 0 : 0;
  const tierAmt = tierPct ? Math.round(base * tierPct / 100) : 0;
  let useTier = tierAmt > 0, useCoupon = couponAmt > 0;
  let couponMsg = cr ? (cr.ok ? '' : cr.msg) : '', couponReplaced = false;
  if (!settings.rules.tierWithCoupon && useTier && useCoupon) {
    if (tierAmt >= couponAmt) { useCoupon = false; couponReplaced = true; couponMsg = `Đơn đang được ưu đãi hạng ${tier.label} (−${tierPct}%) có lợi hơn mã ${cr.code} – mã không cộng dồn.`; }
    else useTier = false;
  }
  const couponKept = !!(cr && cr.ok && (useCoupon || cr.freeship));

  // ---- 5. Quà ----
  const vip = tierEligible && tierPct > 0;
  const active = activeGifts(promo.gifts, now, { pausing, productById: byId });
  let gift = kmLines.length ? pickGift(kmLines, active, { vip }) : null;
  if (gift && gift.qty) {
    const why = giftBlockReason(settings.rules, { coupon: cr, couponUsed: useCoupon, vip, tierLabel: tier.label, tierPct });
    if (why) gift = { qty: 0, hint: '', blockedReason: why };
    else {
      // Vị quà (thêm cho gói 16): ctx.giftOptions = { programmeId: nhãn } chọn riêng từng chương trình; ctx.giftOption = nhãn cho quà chính (cách cũ).
      // Khách chưa chọn / chọn nhãn không có → lựa chọn "mặc định" của chương trình (không đánh dấu thì lựa chọn đầu tiên, như HCK vi[0]).
      const per = ctx.giftOptions && typeof ctx.giftOptions === 'object' ? ctx.giftOptions : {};
      const pickOpt = (x, want) => (x.options.includes(want) ? want : x.defaultOption || x.options[0] || '');
      gift.chosen = pickOpt(gift, per[gift.programmeId] ?? ctx.giftOption);
      (gift.extras || []).forEach((x) => { x.chosen = pickOpt(x, per[x.programmeId]); });
    }
  }
  const giftDiscount = gift && gift.qty && gift.orDiscountAmount && ctx.giftChoice === 'giam' ? gift.orDiscountAmount : 0;
  if (gift && giftDiscount) gift.choice = 'giam'; else if (gift && gift.qty) gift.choice = 'qua';
  if (gift && gift.qty) {
    // Dòng quà đi kèm đơn (thêm cho gói 16) – Polome lưu vào đơn, tin báo và trang quản trị đơn đọc gift.text.
    // Chọn "giảm % thay quà" thì quà chính không đi kèm, chỉ còn quà cộng dồn (HCK checkout.html: giamQua → chỉ giữ quà cộng thêm).
    const all = [{ programmeId: gift.programmeId, name: gift.name, qty: gift.qty, options: gift.options, chosen: gift.chosen }, ...(gift.extras || [])];
    gift.lines = all.filter((x, i) => !(i === 0 && gift.choice === 'giam')).map((x) => ({ programmeId: x.programmeId, name: x.name, qty: x.qty, option: x.chosen || '' }));
    gift.text = gift.lines.map((l) => `${l.qty} ${l.name}${l.option && l.option !== l.name ? ` (${l.option})` : ''}`).join(' + ');   // HCK: `${moTa} (${vi})`
  }

  // ---- 6. Ship ----
  const discount = comboDiscount + multiBuyDiscount + (useTier ? tierAmt : 0) + (useCoupon ? couponAmt : 0) + giftDiscount;
  const sh = ctx.shipping || {};
  const fee = Math.max(0, int(sh.fee)), freeshipMin = Math.max(0, int(sh.freeshipMin));
  const auto = !(cr && cr.ok && cr.freeship) && lines.length && !coNoPromo ? autoFreeship(base, lines, { coupons: promo.coupons, now, customer: ctx.customer }) : null;
  const freeshipBy = !lines.length ? 'empty' : cr && cr.ok && cr.freeship ? 'coupon' : auto ? 'auto' : freeshipMin > 0 && subtotal - discount >= freeshipMin ? 'threshold' : '';
  const shipping = freeshipBy ? 0 : fee;
  const total = Math.max(0, subtotal - discount) + shipping;

  // ---- Dòng hiển thị ----
  const breakdown = [{ key: 'subtotal', label: 'Tạm tính', amount: subtotal }];
  combos.forEach((c) => breakdown.push({ key: 'combo', label: `Combo ${c.name}${c.sets > 1 ? ' × ' + c.sets : ''}`, amount: -c.saving }));
  if (multiBuyDiscount) breakdown.push({ key: 'multi', label: `Mua từ ${mb.minQty} giảm ${mb.pct}%`, amount: -multiBuyDiscount });
  if (useTier) breakdown.push({ key: 'tier', label: `Ưu đãi hạng ${tier.label} (−${tierPct}%)`, amount: -tierAmt });
  if (useCoupon) breakdown.push({ key: 'coupon', label: `Giảm giá (${cr.code})`, amount: -couponAmt });
  if (giftDiscount) breakdown.push({ key: 'gift', label: `Giảm ${gift.orDiscountPct}% thay quà`, amount: -giftDiscount });
  breakdown.push({ key: 'shipping', label: 'Phí giao hàng', amount: shipping, free: !!freeshipBy && lines.length > 0 });
  breakdown.push({ key: 'total', label: 'Tổng cộng', amount: total });

  return {
    lines: lines.map(({ eligibleTotal, ...l }) => l), errors,
    subtotal, combos, comboDiscount, multiBuyDiscount, base,
    // couponReplaced = mã hợp lệ nhưng ưu đãi hạng lợi hơn nên không tính (đặt đơn vẫn cho qua, không trừ lượt mã)
    coupon: couponKept ? cr.code : '', couponMsg, couponReplaced, couponDiscount: useCoupon ? couponAmt : 0, couponFreeship: !!(cr && cr.ok && cr.freeship),
    tier: { key: tier.key, label: tier.label, pct: Number(tier.pct) || 0, enabled: !!T.enabled, eligible: tierEligible, amount: useTier ? tierAmt : 0, applied: useTier },
    gift: gift || null, giftDiscount,
    discount, shipping, freeshipMin, freeshipBy, total, breakdown,
  };
}

/** Đổi kết quả sang đúng dạng /api/quote Polome đang trả (xem /js/app.js: lines, subtotal, discount, coupon, couponMsg, shipping, total, freeshipMin, errors). */
export function toPolomeQuote(r) {
  return {
    lines: r.lines.map((l) => ({ id: l.id, v: l.v, qty: l.qty, name: l.name, slug: l.slug, image: l.image, variant: l.variant, stock: l.stock, price: l.price, oldPrice: l.strikePrice || 0 })),
    subtotal: r.subtotal, discount: r.discount, coupon: r.coupon, couponMsg: r.couponMsg, shipping: r.shipping, total: r.total, freeshipMin: r.freeshipMin, errors: r.errors,
    // phần thêm của gói khuyến mãi – app.js cũ bỏ qua, bản vá sumRows đọc để in từng dòng giảm và quà
    km: { breakdown: r.breakdown, gift: r.gift, combos: r.combos, tier: r.tier },
  };
}
