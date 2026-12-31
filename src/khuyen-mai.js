// Nối gói 09 "Khuyến mãi & sự kiện" (modules/khuyen-mai) với Polome.
// Tiền giỏ (flash sale, combo, mã giảm giá, quà tặng) do gói này tính; phí ship lấy từ gói 04.
// Mã giảm giá cũ của Polome (bảng coupons) được chuyển sang gói này 1 lần, kèm số lượt đã dùng.
const { createPromo, createJsonStore, configFromEnv, normalizeCoupon } = require('../modules/khuyen-mai/server/index.js');
const { all, get } = require('./db');
const { dataFile, imgV } = require('./util');
const loc = require('./loc-ship');

const store = createJsonStore(dataFile('khuyen-mai'));
const products = () => all('SELECT p.*, c.slug cat_slug FROM products p LEFT JOIN categories c ON c.id = p.category_id').map(p => {
  const imgs = JSON.parse(p.images || '[]'), vs = JSON.parse(p.variants || '[]');
  return { id: p.id, name: p.name, short_desc: p.short_desc, slug: p.slug, price: p.price, image: imgV(imgs[0] || '/img/no-image.svg'), stock: p.stock, ban: p.sold + p.sold_ngoai, hidden: !p.active, noPromo: !!p.khong_uu_dai, compareAt: p.old_price, tag: require('./card-tag')(p.slug, p.cat_slug),
    variants: vs.map(v => ({ label: v.label, price: v.price, compareAt: v.old_price, oos: !!v.oos })) };
});

const km = createPromo({
  ...configFromEnv(process.env),
  store,
  hooks: {
    listProducts: async () => products(),
    // Chi tiêu & hạng khách do gói 16 tính (chỉ trả khi khách đăng nhập đúng SĐT – người lạ không dò được hạng)
    customerInfo: async (phone, user) => {
      const info = await require('./hang-qua').customerInfo(phone, user);
      const n = get("SELECT COUNT(*) n FROM orders WHERE phone = ? AND status != 'cancelled'", phone).n;
      return { ...info, hasOrdered: n > 0 };
    },
    // Phí ship tiêu chuẩn theo tỉnh (gói 04); mức miễn phí do gói 09 áp (cùng ngưỡng của gói 04)
    shippingFor: async ({ items, province }) => {
      const bySlug = new Map(all('SELECT id, slug, price, variants FROM products').map(p => [p.id, p]));
      const lines = items.map(i => { const p = bySlug.get(Number(i.id)); if (!p) return null; const vs = JSON.parse(p.variants || '[]'), v = vs[Number(i.v) || 0];
        return { slug: p.slug, label: v ? v.label : '', qty: Number(i.q) || 1, price: v ? v.price : p.price, basePrice: vs[0] ? vs[0].price : p.price }; }).filter(Boolean);
      if (lines.some(l => require('./free-ship').coHop(l.slug, l.label))) return { fee: 0, freeshipMin: 0 }; // có từ 1 hộp canxi: freeship cả đơn
      const s = await loc.quote({ province, method: 'standard', subtotal: 0, lines });
      return { fee: s.fee == null ? s.shipFrom : s.fee, freeshipMin: s.freeshipFrom };
    },
  },
});

// Chuyển mã giảm giá cũ sang gói 09 (chỉ khi gói chưa có mã nào)
km.ready = (async () => {
  if ((await store.listItems('coupon')).length) return;
  for (const c of all('SELECT * FROM coupons')) {
    // Mã miễn ship để "riêng tư": gói 09 tự áp mã miễn ship công khai cho mọi đơn đủ điều kiện – Polome cũ bắt khách tự nhập mã
    const { rec, errors } = normalizeCoupon({ code: c.code, scope: c.type === 'ship' ? 'private' : 'shop', type: c.type, value: c.value, max: c.max_discount, min: c.min_order, totalLimit: c.usage_limit,
      start: c.starts_at, end: c.ends_at, description: c.description, name: c.description, off: !c.active });
    if (errors.length) { console.warn('[khuyen-mai] bỏ mã', c.code, errors.join('; ')); continue; }
    await store.upsertItem('coupon', rec);
    for (const o of all("SELECT code, phone FROM orders WHERE coupon = ? AND status != 'cancelled'", c.code))
      await store.insertCouponUse({ code: rec.code, phone: o.phone, orderCode: o.code, at: Date.now(), status: 'used', discount: 0 });
  }
})();

km.dataStore = store; // trang 12.12 đọc danh sách chương trình (chỉ đọc)
module.exports = km;

// Giá đang hiện khi có flash sale: { idSảnPhẩm: [ {price, strike, pctOff, flash} theo từng phân loại ] } – chỉ sản phẩm đang flash sale
const { displayPrice } = require('../modules/khuyen-mai/server/index.js');
km.flashMap = async () => {
  const promo = await km.service.loadPromo(), t = Date.now(), out = {};
  if (!promo.flashSales.length) return out;
  for (const p of products()) {
    const vs = (p.variants.length ? p.variants : [0]).map((_, i) => displayPrice(p, i, promo, t));
    if (vs.some(d => d && d.flash)) out[p.id] = vs;
  }
  return out;
};

// Trang sản phẩm: các chương trình quà tặng đang chạy có áp cho sản phẩm này → ['Mua 2 hộp tặng …', …]
const giftMod = require('../modules/khuyen-mai/server/gift.js');
const { pausingEvent } = require('../modules/khuyen-mai/server/flash.js');
// Chương trình chỉ tính vài phân loại → 'Chỉ áp dụng: …' (' · ' trong tên đổi thành ', ' vì trang sản phẩm tách dòng theo ' · ')
km.ghiChuPL = (g, id) => { const ls = (g.mainVariants || {})[id]; return ls && ls.length ? 'Chỉ áp dụng: ' + ls.map((x) => x.replaceAll(' · ', ', ')).join('; ') : ''; };
km.giftsFor = async (id, t = Date.now()) => {
  await km.ready;
  const [gifts, events] = await Promise.all([store.listItems('gift'), store.listItems('event')]);
  const ps = products(), byId = (pid) => ps.find(p => p.id === Number(pid));
  if ((byId(id) || {}).noPromo) return [];
  return giftMod.activeGifts(gifts, t, { pausing: pausingEvent(events, t), productById: byId })
    .filter(({ g }) => g.scope === 'products' && (g.mainProducts || []).map(Number).includes(Number(id)))
    .map(({ g }) => [giftMod.giftText(g), km.ghiChuPL(g, id)].filter(Boolean).join(' · '));
};
