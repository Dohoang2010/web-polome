// Tab Tết Dương lịch (29/12/2026): https://polome.vn/tet-duong-lich – đếm ngược tới hết 01/01/2027.
// TỰ liệt kê chương trình đang chạy và sắp mở (tới hết 1/1) cài trong quản trị: thêm chương trình mới là trang tự hiện, không phải sửa ở đây.
// Không có luật giá riêng: giá / quà do máy chủ tính lúc vào giỏ. Hết 1/1 tab, dải đếm ngược và trang tự tắt (301 sang trang giảm giá).
const express = require('express');
const ev = require('./su-kien-1212');
const ctkm = require('./ctkm');
const noel = require('./noel');

const URL = '/tet-duong-lich';
const NGAY = '2027-01-01'; // ngày cuối của tab
const END = Date.parse(NGAY + 'T23:59:59+07:00');
const dangMo = (now = Date.now()) => (now <= END ? new Date(END).toISOString() : '');

// { dang: chương trình chạy lúc này, sap: chương trình sẽ mở từ giờ tới hết 1/1 }
async function khoi(now = Date.now()) {
  const dang = await ev.blocks(now, { s: now, e: now, ngaySale: false });
  const homNay = new Date(now + 7 * 36e5).toISOString().slice(0, 10);
  const r = ctkm.raw(), dot = r.on && r.dot && r.dot.from > homNay && r.dot.from <= NGAY ? { ...r, ...r.dot } : null;
  const co = new Set(dang.map(b => b.id));
  const sap = (await ev.blocks(now, { s: now, e: END, ngaySale: false, ctkm: dot })).filter(b => b.id && !co.has(b.id));
  return { dang: [...dang, ...noel.chan().map(b => ({ ...b, tag: 'Chăn ấm mùa đông' }))], sap };
}

const SU = { URL, END, ck: 'vtet27', han: 12 * 36e5 }; // vào trang chủ → đưa sang tab này, mỗi khách 1 lần trong 12 giờ

const router = express.Router();
router.get('/1-1', (req, res) => res.redirect(302, URL));
router.get(URL, async (req, res, next) => {
  try {
    const now = Date.now();
    if (ev.hetHan(req, res, now, END)) return;
    res.render('tet-duong', { title: 'Ưu đãi Tết Dương lịch 2027', desc: 'Ưu đãi Tết Dương lịch 1/1 tại Polome: tổng hợp quà tặng và giảm giá đang chạy – đồ ăn, đồ cho bé, mỹ phẩm, chăn ấm.',
      end: dangMo(now), ...(await khoi(now)), extraCss: ['/css/su-kien-1212.css?v=10', '/css/noel.css?v=2', '/css/tet-duong.css?v=3'] });
  } catch (e) { next(e); }
});

module.exports = { router, dangMo, khoi, URL, END, SU };
