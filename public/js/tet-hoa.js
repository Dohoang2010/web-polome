// Trang /tet-duong-lich: cánh đào, cánh mai rơi phía SAU thẻ và chữ (không che nút mua); thẻ hiện dần khi cuộn tới.
// Máy bật "giảm chuyển động" thì không chạy gì, thẻ hiện sẵn.
(function () {
  var goc = document.querySelector('[data-tet]'); if (!goc || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  if (window.IntersectionObserver) {
    var the = goc.querySelectorAll('.tt-the, .tt-chuc'), xem = new IntersectionObserver(function (ds) { ds.forEach(function (d) { if (d.isIntersecting) { d.target.classList.add('hien'); xem.unobserve(d.target); } }); }, { rootMargin: '0px 0px -40px' });
    Array.prototype.forEach.call(the, function (e) { if (e.getBoundingClientRect().top > innerHeight) { e.classList.add('cho'); xem.observe(e); } });
  }
  var c = goc.querySelector('[data-hoa-roi]'), g = c.getContext('2d'), W, H, D, ds = [], truoc = 0;
  var r = function (a, b) { return a + Math.random() * (b - a); };
  var MAU = [['#FF7FA8', '#FFD9E5'], ['#FF9DBD', '#FFE8EF'], ['#FFC21A', '#FFF0A0']];
  var hinh = MAU.map(function (m) { // vẽ sẵn 1 lần cho nhẹ máy
    var o = document.createElement('canvas'); o.width = o.height = 64; var k = o.getContext('2d'), q = k.createLinearGradient(0, 60, 0, 4); q.addColorStop(0, m[0]); q.addColorStop(1, m[1]);
    k.fillStyle = q; k.beginPath(); k.moveTo(32, 60); k.bezierCurveTo(2, 44, 6, 12, 24, 5); k.quadraticCurveTo(30, 5, 32, 13); k.quadraticCurveTo(34, 5, 40, 5); k.bezierCurveTo(58, 12, 62, 44, 32, 60); k.fill(); return o;
  });
  function moi(dau) { return { x: r(0, W), y: dau ? r(-20, H) : -24, s: r(12, 22), v: r(28, 58), lac: r(14, 40), p: r(0, 6), q: r(0.5, 1.2), xoay: r(-1, 1), h: hinh[Math.floor(r(0, 3))], a: r(0.65, 1) }; }
  function co() { D = Math.min(2, devicePixelRatio || 1); W = c.clientWidth; H = c.clientHeight; c.width = W * D; c.height = H * D; var n = W < 760 ? 12 : 30; while (ds.length < n) ds.push(moi(true)); ds.length = n; }
  function khung(t) {
    requestAnimationFrame(khung); var dt = Math.min(0.05, (t - truoc) / 1000 || 0); truoc = t; g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H);
    ds.forEach(function (d, i) { d.p += d.q * dt; d.y += d.v * dt; if (d.y > H + 24) { ds[i] = moi(false); return; }
      g.save(); g.globalAlpha = d.a; g.translate(d.x + Math.sin(d.p) * d.lac, d.y); g.rotate(d.p * d.xoay); g.scale(0.45 + 0.55 * Math.abs(Math.cos(d.p * 0.9)), 1); g.drawImage(d.h, -d.s / 2, -d.s / 2, d.s, d.s); g.restore(); });
  }
  co(); addEventListener('resize', function () { if (c.clientWidth !== W || Math.abs(c.clientHeight - H) > 90) co(); }); requestAnimationFrame(khung);
})();
