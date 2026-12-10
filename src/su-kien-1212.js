// Trang sự kiện "Ngày đôi 12.12" (10/12/2026): https://polome.vn/12-12
// Đầu trang: đếm ngược tới 12/12. Phía dưới: TỰ liệt kê các chương trình đang chạy thật trên web
// (CTKM Foods, quà tặng theo số lượng, giá sốc có giảm thật, combo, mã giảm giá công khai) kèm sản phẩm.
// Không có luật giá riêng: giá / quà vẫn do máy chủ tính lúc vào giỏ (src/shop.js, khuyen-mai, ctkm).
const express = require('express');
const { all } = require('./db');
const shop = require('./shop');
const ctkm = require('./ctkm');
const { money } = require('./util');

const START = Date.parse('2026-12-12T00:00:00+07:00');
const END = Date.parse('2026-12-12T23:59:59+07:00');
const URL = '/12-12';
// Tab 12.12 trên menu: hiện tới hết ngày 13/12
const navOn = (now = Date.now()) => now < END + 864e5;

const dm = (ts) => { const d = new Date(Number(ts) + 7 * 36e5); return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`; };
const dmStr = (s) => { const [, m, d] = String(s).split('-'); return `${Number(d)}/${Number(m)}`; };
const range = (a, b) => (a && b ? `${a} – ${b}` : b ? `đến ${b}` : a ? `từ ${a}` : '');

function products(where, args) {
  return all(`SELECT p.*, c.slug cat_slug, c.name cat_name FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.active = 1 AND ${where} ORDER BY p.priority DESC, p.id`, ...args).map(shop.prep);
}
const byIds = (ids) => (ids.length ? products(`p.id IN (${ids.map(() => '?').join(',')})`, ids.map(Number)) : []);
const bySlugs = (slugs) => (slugs.length ? products(`p.slug IN (${slugs.map(() => '?').join(',')})`, slugs) : []);

const live = (x, now) => x && !x.off && !x.hidden && (x.end == null || Number(x.end) > now) && (x.start == null || Number(x.start) <= END);

// Các khối chương trình: { icon, tag, date, title, head, sub, lines[], products[] }
async function blocks(now = Date.now()) {
  const out = [];
  const c = ctkm.cfg();
  if (ctkm.active(c)) {
    const date = range(c.from && dmStr(c.from), c.to && dmStr(c.to));
    const mien = bySlugs([c.mienSlug]);
    const bo = bySlugs(String(c.boSlugs || '').split(',').map((s) => s.trim()).filter(Boolean));
    if (mien.length) {
      const ship = (c.mienShip || []).map(([n, fee]) => `${n} thùng${n === Math.max(...c.mienShip.map((x) => x[0])) ? ' trở lên' : ''}: ${fee ? 'phí ship ' + money(fee) : 'FREESHIP'}`);
      out.push({ icon: '🍜', tag: 'Miến gà', date, title: mien[0].short_desc || mien[0].name, head: `Chỉ ${money(c.mienPrice2)}/thùng`, sub: 'khi mua từ 2 thùng',
        lines: [...ship, c.mienGiftFrom ? `Từ ${c.mienGiftFrom} thùng: tặng ${c.mienGift}` : ''].filter(Boolean), products: mien });
    }
    if (bo.length && (c.bo || []).length) {
      out.push({ icon: '🥩', tag: 'Bò xuyên tiêu', date, title: bo[0].short_desc || bo[0].name, head: `Giảm đến ${Math.max(...c.bo.map((x) => x[1]))}%`,
        lines: c.bo.map(([n, pct]) => `Mua ${n} gói giảm ${pct}%`), products: bo });
    }
    if (mien.length && bo.length) {
      out.push({ icon: '🎁', tag: 'Combo Bò + Miến', date, title: 'Combo khởi đầu cho cả nhà', head: money(bo[0].price + c.mienPrice2), sub: '1 gói Bò + 1 thùng Miến',
        lines: [...(c.combo || []).map(([n, pct]) => `Tổng ${n} món trở lên (gói Bò + thùng Miến) giảm ${pct}%`)], products: [mien[0], bo[0]] });
    }
    if (c.saleDay && c.saleGift) out.push({ icon: '🧂', tag: 'Quà ngày sale', date: 'Hôm nay', title: 'Quà tặng kèm đơn Foods', head: `Tặng ${c.saleGift}`, lines: ['Áp dụng cùng các ưu đãi Foods ở trên'], products: [] });
  }
  const km = require('./khuyen-mai');
  await km.ready;
  for (const g of await km.dataStore.listItems('gift')) {
    if (!live(g, now) || !(g.tiers || []).length) continue;
    const ps = g.scope === 'products' ? byIds(g.mainProducts || []) : [];
    const gift = g.giftName || 'quà';
    const unit = g.unit || 'sản phẩm';
    const line = (t) => (g.kind === 'count' ? `Mua ${t.min} ${unit} tặng ${t.qty} ${unit}` : `Đơn từ ${money(t.min)} tặng ${t.qty} ${gift}`);
    const t0 = g.tiers[0];
    out.push({ icon: '🎀', tag: g.name.split(/[–-]/)[0].trim().slice(0, 30), date: range(g.start && dm(g.start), g.end && dm(g.end)), title: ps[0] ? ps[0].short_desc || ps[0].name : g.name,
      head: g.kind === 'count' ? `Mua ${t0.min} tặng ${t0.qty}` : `Tặng ${gift}`, sub: g.kind === 'count' ? '' : `cho đơn từ ${money(t0.min)}`,
      lines: g.tiers.map(line), products: ps });
  }
  for (const f of await km.dataStore.listItems('flash')) {
    if (!live(f, now)) continue;
    const it = (f.items || []).filter((i) => Number(i.pct) > 0 || Number(i.price) > 0);
    if (!it.length) continue;
    const top = Math.max(0, ...it.map((i) => Number(i.pct) || 0));
    out.push({ icon: '⚡', tag: f.name || 'Giá sốc', date: range(f.start && dm(f.start), f.end && dm(f.end)), title: `${it.length} sản phẩm giá sốc`, head: top ? `Giảm đến ${top}%` : 'Giá sốc',
      sub: f.dailyFrom && f.dailyTo && !(f.dailyFrom === '00:00' && f.dailyTo === '23:59') ? `${f.dailyFrom}–${f.dailyTo} mỗi ngày` : '', lines: [], products: byIds([...new Set(it.map((i) => i.productId))]).slice(0, 8) });
  }
  for (const cb of await km.dataStore.listItems('combo')) {
    if (!live(cb, now)) continue;
    const ids = (cb.items || cb.products || []).map((i) => (typeof i === 'object' ? i.productId : i)).filter(Boolean);
    out.push({ icon: '🧺', tag: 'Combo', date: range(cb.start && dm(cb.start), cb.end && dm(cb.end)), title: cb.name, head: cb.price ? money(cb.price) : 'Combo ưu đãi', lines: [cb.description].filter(Boolean), products: byIds(ids) });
  }
  const codes = (await km.dataStore.listItems('coupon')).filter((x) => !x.off && x.scope === 'shop' && (x.end == null || Number(x.end) > now) && !x.firstOrderOnly);
  if (codes.length) out.push({ icon: '🏷️', tag: 'Mã giảm giá', date: '', title: 'Nhập mã ở bước thanh toán', head: codes.length === 1 ? codes[0].code : `${codes.length} mã giảm giá`,
    lines: codes.map((x) => `${x.code}: ${x.description || x.name}`), products: [] });
  return out;
}

const router = express.Router();
router.get(['/1212', '/12.12'], (req, res) => res.redirect(301, URL));
router.get(URL, async (req, res, next) => {
  try {
    const now = Date.now();
    const st = now < START ? 'soon' : now <= END ? 'on' : 'ended';
    res.render('su-kien-1212', { title: 'Ngày đôi 12.12 – Sale cuối năm', desc: 'Ngày đôi 12.12 tại Polome: tổng hợp ưu đãi đang chạy – Miến gà, Bò xuyên tiêu, quà tặng, mã giảm giá.',
      st, start: new Date(START).toISOString(), end: new Date(END).toISOString(), blocks: await blocks(now), extraCss: ['/css/su-kien-1212.css?v=1'] });
  } catch (e) { next(e); }
});

module.exports = { router, navOn, blocks, START, END, URL };
