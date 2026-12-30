// Trang sự kiện "Ngày đôi 12.12" (10/12/2026): https://polome.vn/12-12
// Đầu trang: đếm ngược tới 12/12. Phía dưới: TỰ liệt kê các chương trình đang chạy thật trên web
// (CTKM Foods, quà tặng theo số lượng, giá sốc có giảm thật, combo) kèm sản phẩm.
// Không có luật giá riêng: giá / quà vẫn do máy chủ tính lúc vào giỏ (src/shop.js, khuyen-mai, ctkm).
const express = require('express');
const { all } = require('./db');
const shop = require('./shop');
const ctkm = require('./ctkm');
const { money } = require('./util');

const START = Date.parse('2026-12-12T00:00:00+07:00');
const END = Date.parse('2026-12-12T23:59:59+07:00');
const URL = '/12-12';
// Tab 12.12 trên menu: tắt cùng lúc trang đóng
const navOn = (now = Date.now()) => now <= END;

const dm = (ts) => { const d = new Date(Number(ts) + 7 * 36e5); return `${d.getUTCDate()}/${d.getUTCMonth() + 1}`; };
const dmStr = (s) => { const [, m, d] = String(s).split('-'); return `${Number(d)}/${Number(m)}`; };
const dmHet = (ts) => dm(Number(ts) - 1); // giờ kết thúc 0h ngày N = hết ngày N-1
const range = (a, b) => (a && b ? `${a} – ${b}` : b ? `đến ${b}` : a ? `từ ${a}` : '');

function products(where, args) {
  return all(`SELECT p.*, c.slug cat_slug, c.name cat_name FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.active = 1 AND ${where} ORDER BY p.priority DESC, p.id`, ...args).map(shop.prep);
}
const byIds = (ids) => (ids.length ? products(`p.id IN (${ids.map(() => '?').join(',')})`, ids.map(Number)) : []);
const bySlugs = (slugs) => (slugs.length ? products(`p.slug IN (${slugs.map(() => '?').join(',')})`, slugs) : []);

// w = khung thời gian của trang: 12.12 → [START, END]; trang Tháng mua sắm → [now, now] (chương trình đang chạy lúc này)
const live = (x, now, w = { s: START, e: END }) => x && !x.off && !x.hidden && (x.end == null || Number(x.end) > Math.max(now, w.s)) && (x.start == null || Number(x.start) <= w.e);

// Các khối chương trình: { icon, tag, date, title, head, sub, lines[], products[] }
async function blocks(now = Date.now(), w = { s: START, e: END, ngaySale: true }) {
  const out = [];
  const c = w.ctkm || ctkm.cfg(); // w.ctkm = luật Foods của đợt sắp mở (trang Noel, src/noel.js)
  if (w.ctkm || ctkm.active(c)) {
    const date = range(c.from && dmStr(c.from), c.to && dmStr(c.to));
    const mien = bySlugs([c.mienSlug]).filter((p) => !p.khong_uu_dai); // miến đánh dấu "không áp dụng ưu đãi" → không quảng cáo giá thùng / combo / quà
    const bo = bySlugs(String(c.boSlugs || '').split(',').map((s) => s.trim()).filter(Boolean));
    if (mien.length) {
      const ship = (c.mienShip || []).map(([n, fee]) => `${n} thùng${n === Math.max(...c.mienShip.map((x) => x[0])) ? ' trở lên' : ''}: ${fee ? 'phí ship ' + money(fee) : 'FREESHIP'}`);
      out.push({ icon: '🍜', tag: 'Miến gà', date, title: mien[0].short_desc || mien[0].name, head: `Chỉ ${money(c.mienPrice2)}/thùng`, sub: 'khi mua từ 2 thùng',
        lines: [...ship, c.mienGiftFrom ? `Từ ${c.mienGiftFrom} thùng: tặng ${c.mienGift}` : ''].filter(Boolean), products: mien });
    }
    if (bo.length && (c.bo || []).length) {
      out.push({ id: 'bo:' + c.from, icon: '🥩', tag: 'Bò xuyên tiêu', date, title: bo[0].short_desc || bo[0].name, head: `Giảm đến ${Math.max(...c.bo.map((x) => x[1]))}%`,
        lines: c.bo.map(([n, pct]) => `Mua ${n} gói giảm ${pct}%`), products: bo });
    }
    if (mien.length && bo.length) {
      out.push({ icon: '🎁', tag: 'Combo Bò + Miến', date, title: 'Combo khởi đầu cho cả nhà', head: money(bo[0].price + c.mienPrice2), sub: '1 gói Bò + 1 thùng Miến',
        lines: [...(c.combo || []).map(([n, pct]) => `Tổng ${n} món trở lên (gói Bò + thùng Miến) giảm ${pct}%`)], products: [mien[0], bo[0]] });
    }
    if (w.ngaySale && (c.saleDay || ctkm.saleDates(c).includes('2026-12-12')) && c.saleGift) out.push({ icon: '🧂', tag: 'Quà ngày sale', date: c.saleDay ? 'Hôm nay' : '12/12', title: 'Quà tặng kèm đơn Foods', head: `Tặng ${c.saleGift}`, lines: ['Áp dụng cùng các ưu đãi Foods ở trên'], products: [] });
  }
  const km = require('./khuyen-mai');
  await km.ready;
  for (const g of await km.dataStore.listItems('gift')) {
    if (!live(g, now, w) || !(g.tiers || []).length) continue;
    const ps = g.scope === 'products' ? byIds(g.mainProducts || []) : [];
    const gift = g.giftName || 'quà';
    const unit = g.unit || 'sản phẩm';
    const line = (t) => (g.kind === 'count' ? `Mua ${t.min} ${unit} tặng ${t.qty} ${gift}` : `Đơn từ ${money(t.min)} tặng ${t.qty} ${gift}`);
    const t0 = g.tiers[0];
    out.push({ id: g.id, icon: '🎀', tag: g.name.split(/[–-]/)[0].trim().slice(0, 30), date: range(g.start && dm(g.start), g.end && dmHet(g.end)), title: ps.length === 1 ? ps[0].short_desc || ps[0].name : g.name.split(/[–-]/).slice(1).join(' – ').trim() || g.name,
      head: g.kind === 'count' ? `Mua ${t0.min} tặng ${t0.qty}` : `Tặng ${gift}`, sub: g.kind === 'count' ? '' : `cho đơn từ ${money(t0.min)}`,
      lines: [...g.tiers.map(line), ...ps.map((p) => { const n = km.ghiChuPL(g, p.id); return n && ps.length > 1 ? `${p.short_desc || p.name} – ${n.toLowerCase()}` : n; }).filter(Boolean)], products: ps });
  }
  for (const f of await km.dataStore.listItems('flash')) {
    if (!live(f, now, w)) continue;
    const it = (f.items || []).filter((i) => Number(i.pct) > 0 || Number(i.price) > 0);
    if (!it.length) continue;
    const top = Math.max(0, ...it.map((i) => Number(i.pct) || 0));
    const [fTag, ...fRest] = String(f.name || 'Giá sốc').split(/s*[:–]s*/);
    out.push({ id: f.id, icon: '⚡', tag: fTag.slice(0, 40), date: range(f.start && dm(f.start), f.end && dmHet(f.end)), title: fRest.join(' – ') || `${new Set(it.map((i) => i.productId)).size} sản phẩm giá sốc`, head: top ? `Giảm đến ${top}%` : 'Giá sốc',
      sub: f.dailyFrom && f.dailyTo && !(f.dailyFrom === '00:00' && f.dailyTo === '23:59') ? `${f.dailyFrom}–${f.dailyTo} mỗi ngày` : '', lines: [], products: byIds([...new Set(it.map((i) => i.productId))]).slice(0, w.toiDa || 8) }); // w.toiDa: số sản phẩm hiện trên 1 khối
  }
  for (const cb of await km.dataStore.listItems('combo')) {
    if (!live(cb, now, w)) continue;
    const ids = (cb.items || cb.products || []).map((i) => (typeof i === 'object' ? i.productId : i)).filter(Boolean);
    out.push({ id: cb.id, icon: '🧺', tag: 'Combo', date: range(cb.start && dm(cb.start), cb.end && dmHet(cb.end)), title: cb.name, head: cb.price ? money(cb.price) : 'Combo ưu đãi', lines: [cb.description].filter(Boolean), products: byIds(ids) });
  }
  // Mã giảm giá KHÔNG hiện trên trang 12.12 (chủ shop bỏ 10/12/2026); mã vẫn dùng được ở bước thanh toán.
  return out;
}

const router = express.Router();
// Khách từ ngoài vào trang chủ → đưa thẳng tới tab sự kiện đang mở (chủ shop yêu cầu 10/12 và 29/12/2026). su = { URL, END, ck, han }:
// tự tắt sau END; đã chuyển rồi (cookie ck, còn trong han) thì thôi, không khai ck = lần nào vào cũng chuyển; bấm "Trang chủ" ngay trên web thì vẫn về trang chủ;
// không chuyển máy tìm kiếm / bot xem trước link. Trang khác (sản phẩm, landing) không bị đụng.
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|preview|lighthouse|headless/i;
const SU = { URL, END, ck: 'v1212', han: 30 * 864e5 };
const daXem = (req, su = SU) => !!su.ck && String(req.headers.cookie || '').split(/;\s*/).includes(su.ck + '=1');
const ghiNho = (res, su = SU) => res.cookie(su.ck, '1', { maxAge: su.han, sameSite: 'lax', path: '/' });
const tuTrongWeb = (req) => { if (req.headers['sec-fetch-site'] === 'same-origin') return true; try { return new globalThis.URL(req.headers.referer).host === req.headers.host; } catch { return false; } };
function dayVe(req, res, now = Date.now(), su = SU) {
  if (now > su.END || req.method !== 'GET' || daXem(req, su) || BOT.test(req.get('user-agent') || '')) return false;
  if (su.ck) ghiNho(res, su); if (tuTrongWeb(req)) return false;
  res.set('Cache-Control', 'no-store');
  const q = req.originalUrl.indexOf('?'); res.redirect(302, su.URL + (q < 0 ? '' : req.originalUrl.slice(q))); // giữ ?utm_…
  return true;
}
// Trang ưu đãi đang mở lúc này = nơi nút "Đang giảm giá" dẫn tới: 12.12 → Tháng mua sắm (hết 01/01/2027) → trang hàng giảm giá.
const URL_SALE = '/san-pham?sale=1';
const ctUrl = (now = Date.now()) => (now <= END ? URL : now <= END_CN ? URL_CN : URL_SALE);
// Trang hết hạn (12.12 từ 0h 13/12, Tháng mua sắm từ 0h 2/1): đóng, chuyển hẳn (301) sang trang ưu đãi đang mở.
// Google theo 301 mà bỏ trang cũ khỏi kết quả tìm kiếm; no-cache để năm sau mở lại được. Giữ ?utm_… của link quảng cáo cũ.
function hetHan(req, res, now = Date.now(), end = END) {
  if (now <= end) return false;
  const q = req.originalUrl.indexOf('?'), den = ctUrl(now);
  res.set('Cache-Control', 'no-cache');
  res.redirect(301, den + (q < 0 ? '' : (den.includes('?') ? '&' : '?') + req.originalUrl.slice(q + 1)));
  return true;
}
// Banner trỏ vào trang sự kiện đã đóng thì tự ẩn (ảnh ghi ngày hết); banner có ngày cuối (cột den) qua ngày cũng ẩn; banner khác không đụng
const bannerCon = (b, now = Date.now()) => { if (b.den && now > Date.parse(b.den + 'T23:59:59+07:00')) return false; const p = String(b.link || '').replace(/^https?:\/\/[^/]+/, '').split(/[?#]/)[0]; return !((p === URL && now > END) || (p === URL_CN && now > END_CN)); };
router.get(['/1212', '/12.12'], (req, res) => hetHan(req, res) || res.redirect(301, URL));
router.get(URL, async (req, res, next) => {
  try {
    const now = Date.now();
    if (hetHan(req, res, now)) return;
    if (!daXem(req)) ghiNho(res); // đã thấy trang 12.12 → về trang chủ không bị chuyển lại
    const st = now < START ? 'soon' : now <= END ? 'on' : 'ended';
    res.render('su-kien-1212', { title: 'Ngày đôi 12.12 – Sale cuối năm', desc: 'Ngày đôi 12.12 tại Polome: tổng hợp ưu đãi đang chạy – Miến gà, Bò xuyên tiêu, quà tặng.',
      st, start: new Date(START).toISOString(), end: new Date(END).toISOString(), blocks: await blocks(now), extraCss: ['/css/su-kien-1212.css?v=12'] });
  } catch (e) { next(e); }
});

// Trang "Chào mừng tháng mua sắm cuối năm" (14/12/2026): cùng giao diện trang 12.12, tự liệt kê chương trình ĐANG chạy.
// Nút "Đang giảm giá" trên menu và loạt banner cuối năm dẫn về đây.
const URL_CN = '/thang-mua-sam', END_CN = Date.parse('2027-01-01T23:59:59+07:00');
const EV_CN = { crumbB: '🛍️ Tháng mua sắm', crumbT: 'cuối năm', pSmall: 'Chào mừng tháng mua sắm', pBig: 'CUỐI NĂM', pEm: 'Ưu đãi cho cả nhà', hang: 'SALE',
  kicker: 'Chào mừng tháng mua sắm', big: 'CUỐI NĂM', bigTxt: true, slogan: 'Quà tặng & giá tốt đến hết 01/01', ...require('./hinh-sale') };
router.get(URL_CN, async (req, res, next) => {
  try {
    const now = Date.now();
    if (hetHan(req, res, now, END_CN)) return;
    res.render('su-kien-1212', { title: 'Chào mừng tháng mua sắm cuối năm', desc: 'Tháng mua sắm cuối năm tại Polome: tổng hợp ưu đãi, quà tặng đang chạy – Miến gà, Lotte, Váng sữa canxi, Gạc Sumo…',
      ev: EV_CN, st: 'on', start: new Date(now).toISOString(), end: new Date(END_CN).toISOString(),
      blocks: await blocks(now, { s: now, e: now, ngaySale: false }), extraCss: ['/css/su-kien-1212.css?v=12', '/css/sale-nam.css?v=1'] });
  } catch (e) { next(e); }
});

module.exports = { router, navOn, blocks, dayVe, hetHan, ctUrl, bannerCon, START, END, END_CN, URL, URL_CN, URL_SALE };
