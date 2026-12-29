// Pháo hoa bắn liên tục ở trang /tet-duong-lich: vẽ lên <canvas data-phao-hoa>, nằm sau ảnh số 2027.
// Tự dừng khi cuộn khỏi màn hình; máy bật "giảm chuyển động" thì chỉ hiện pháo hoa đứng yên.
Array.prototype.forEach.call(document.querySelectorAll('[data-phao-hoa]'), function (c) {
  if (!c.getContext) return;
  var g = c.getContext('2d'), W = 0, H = 0, S = 1, dan = [], hat = [], cho = 0, viTri = 0, truoc = 0, raf = 0;
  var MAU = [['#FFD84A', '#FFF3B0'], ['#7FE9FF', '#E2FCFF'], ['#FF8FBC', '#FFDCEA'], ['#9DF08A', '#E9FFD9'], ['#FFAE57', '#FFE6C2'], ['#D3A6FF', '#F3E6FF']];
  var COT = [0.18, 0.8, 0.5, 0.3, 0.68]; // vị trí bắn lần lượt trái – phải – giữa
  var r = function (a, b) { return a + Math.random() * (b - a); };
  function co() { var d = Math.min(2, window.devicePixelRatio || 1); W = c.clientWidth; H = c.clientHeight; c.width = W * d; c.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); g.lineCap = 'round'; S = Math.max(0.55, Math.min(1.1, W / 480)); }
  function ban() { var x = W * COT[viTri++ % COT.length] + r(-0.05, 0.05) * W; dan.push({ x: x, y: H * 0.95, den: H * r(0.2, 0.42), m: MAU[Math.floor(r(0, MAU.length))] }); }
  function no(x, y, m) {
    var n = Math.round(r(34, 46)), v = r(185, 235) * S;
    for (var i = 0; i < n; i++) { var a = i / n * 6.283 + r(-0.05, 0.05), k = i % 3 ? r(0.88, 1.05) : r(0.45, 0.65); hat.push({ x: x, y: y, vx: Math.cos(a) * v * k, vy: Math.sin(a) * v * k, t: 0, s: r(1.3, 1.9), m: m[i % 4 ? 0 : 1] }); }
    hat.push({ x: x, y: y, vx: 0, vy: 0, t: 0, s: 0.28, loe: 1, m: m[0] });
  }
  function buoc(dt) {
    cho -= dt; if (cho <= 0) { ban(); cho = r(0.22, 0.5); }
    dan = dan.filter(function (d) { d.v = Math.max(90, (d.y - d.den) * 2.6); d.y -= d.v * dt; if (d.y <= d.den + 6) { no(d.x, d.y, d.m); return false; } return true; });
    var ham = Math.pow(0.16, dt);
    hat = hat.filter(function (h) { h.t += dt; h.vx *= ham; h.vy = h.vy * ham + 46 * S * dt; h.x += h.vx * dt; h.y += h.vy * dt; return h.t < h.s; });
  }
  function ve() {
    g.clearRect(0, 0, W, H);
    dan.forEach(function (d) { g.globalAlpha = 0.9; g.strokeStyle = d.m[1]; g.lineWidth = 2.4 * S; g.beginPath(); g.moveTo(d.x, d.y); g.lineTo(d.x, d.y + Math.min(34, d.v * 0.09)); g.stroke(); });
    hat.forEach(function (h) {
      var k = 1 - h.t / h.s;
      if (h.loe) { var R = 46 * S, q = g.createRadialGradient(h.x, h.y, 0, h.x, h.y, R); q.addColorStop(0, '#fff'); q.addColorStop(1, 'rgba(255,240,190,0)'); g.globalAlpha = k * 0.8; g.fillStyle = q; g.beginPath(); g.arc(h.x, h.y, R, 0, 7); g.fill(); return; }
      g.globalAlpha = Math.min(1, k * 1.8) * (k < 0.4 ? r(0.55, 1) : 1); // gần tắt thì lấp lánh
      g.strokeStyle = h.m; g.lineWidth = 2.8 * S; var d = Math.min(0.34, h.t * 0.8); g.beginPath(); g.moveTo(h.x - h.vx * d, h.y - (h.vy - 30 * S) * d); g.lineTo(h.x, h.y); g.stroke();
      g.fillStyle = '#FFFBE6'; g.beginPath(); g.arc(h.x, h.y, 2 * S, 0, 7); g.fill();
    });
    g.globalAlpha = 1;
  }
  function khung(t) { raf = requestAnimationFrame(khung); var dt = Math.min(0.05, (t - truoc) / 1000 || 0); truoc = t; buoc(dt); ve(); }
  function chay(bat) { if (bat && !raf) { truoc = 0; raf = requestAnimationFrame(khung); } else if (!bat && raf) { cancelAnimationFrame(raf); raf = 0; } }
  co();
  no(W * 0.2, H * 0.32, MAU[0]); no(W * 0.8, H * 0.3, MAU[1]); // vào trang là thấy ngay
  for (var i = 0; i < 7; i++) { cho = 9; buoc(0.05); }
  ve(); cho = 0;
  var tinh = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.addEventListener('resize', function () { if (c.clientWidth !== W || c.clientHeight !== H) { co(); ve(); } });
  if (tinh) return;
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { chay(e[e.length - 1].isIntersecting); }).observe(c); else chay(true);
});
