// Tab Noel (24/12/2026): https://polome.vn/noel – đếm ngược tới hết 25/12, liệt kê chương trình đang chạy thật trên web.
// Không có luật giá riêng: giá / quà do máy chủ tính lúc vào giỏ như mọi ngày. Hết 25/12 mọi thứ tự tắt:
// tab, dải đếm ngược, trang (301 sang trang ưu đãi đang mở) và bộ banner Noel → banner cũ hiện lại.
const express = require('express');
const ev = require('./su-kien-1212');
const ctkm = require('./ctkm');
const shop = require('./shop');
const { all } = require('./db');
const { money } = require('./util');

const URL = '/noel';
const NGAY = '2026-12-25';
const MO = Date.parse(NGAY + 'T00:00:00+07:00'); // 0h 25/12: Sale cuối năm bắt đầu
const END = Date.parse(NGAY + 'T23:59:59+07:00');
const dangMo = (now = Date.now()) => (now <= END ? new Date(END).toISOString() : '');

// Banner Noel = ảnh tên /uploads/bn-noel-…; khi còn hạn (cột den) thì CHỈ hiện bộ này, hết hạn tự về các banner còn lại.
const laNoel = b => /\/bn-noel-/.test(b.image || '');
function locBanner(list, now = Date.now()) {
  const con = list.filter(b => ev.bannerCon(b, now)), noel = con.filter(laNoel);
  return noel.length && now <= END ? noel : con.filter(b => !laNoel(b));
}

// Chăn lông Nicolas: giá bán đang niêm yết, không kèm ưu đãi khác
function chan() {
  const ps = all("SELECT * FROM products WHERE active = 1 AND stock > 0 AND slug LIKE 'chan-%-nicolas' ORDER BY id").map(shop.prep);
  return ps.length ? [{ id: 'chan', icon: '🧣', tag: 'Chăn ấm Noel', title: 'Chăn lông Nicolas', head: `Từ ${money(Math.min(...ps.map(p => p.minPrice)))}`, lines: ['Kiểm tra hàng rồi mới trả tiền'], products: ps }] : [];
}

// { dang: chương trình chạy lúc này, sap: chương trình mở lúc 0h 25/12 (chỉ có trước giờ đó) }
async function khoi(now = Date.now()) {
  const dang = await ev.blocks(now, { s: now, e: now, ngaySale: false });
  let sap = [];
  if (now < MO) {
    const r = ctkm.raw(), dot = r.on && r.dot && r.dot.from === NGAY ? { ...r, ...r.dot } : null;
    const co = new Set(dang.map(b => b.id));
    sap = (await ev.blocks(MO, { s: MO, e: MO, ngaySale: false, ctkm: dot })).filter(b => b.id && !co.has(b.id));
  }
  return { dang: [...dang, ...chan()], sap };
}

const router = express.Router();
router.get(URL, async (req, res, next) => {
  try {
    const now = Date.now();
    if (ev.hetHan(req, res, now, END)) return;
    res.render('noel', { title: 'Ưu đãi Noel 2026', desc: 'Ưu đãi Noel tại Polome: tổng hợp quà tặng và giảm giá đang chạy – đồ ăn, đồ cho bé, mỹ phẩm, chăn ấm.',
      end: dangMo(now), ...(await khoi(now)), extraCss: ['/css/su-kien-1212.css?v=13', '/css/noel.css?v=2'] });
  } catch (e) { next(e); }
});

module.exports = { router, chan, dangMo, locBanner, khoi, URL, MO, END };
