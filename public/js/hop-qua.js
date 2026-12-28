// Trò Mở hộp quà 3D: hộp lắc lư → bấm → hộp ra giữa, nén xuống, nắp bật tung → hiện mã máy chủ cấp.
// Hình là dải khung dựng sẵn (public/img/hop-qua/<màu>.webp, 30 khung, 6 cột x 5 hàng): khung 0–9 lắc lư, 10–29 mở nắp.
(() => {
  const it = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nghi = ms => new Promise(ok => setTimeout(ok, it ? 0 : ms));
  const khung = (el, i) => { el.style.backgroundPosition = `${(i % 6) * 20}% ${Math.floor(i / 6) * 25}%`; };
  const tai = m => new Promise(ok => { const i = new Image(); i.onload = () => ok(true); i.onerror = () => ok(false); i.src = `/img/hop-qua/${m}.webp`; });
  // Lắc lư: đi tới rồi lùi lại, mỗi hộp lệch nhịp nhau
  const hinh = [...document.querySelectorAll('[data-hop] .hq-hinh')];
  hinh.forEach((el, n) => tai(n + 1).then(co => {
    if (!co) return; // chưa tải được dải hình → giữ hình đứng yên
    el.classList.add('du'); let k = -1; khung(el, 5);
    const buoc = t => {
      if (!el.isConnected || el.dataset.mo) return;
      const i = Math.round(4.5 - 4.5 * Math.cos(t / 620 + n * 1.3)); if (i !== k) khung(el, k = i);
      requestAnimationFrame(buoc);
    };
    if (!it) requestAnimationFrame(buoc);
  }));

  function phaoGiay(khoi) {
    if (it) return;
    const c = document.createElement('canvas'), W = c.width = khoi.clientWidth, H = c.height = Math.min(khoi.clientHeight, 620), g = c.getContext('2d');
    c.className = 'hq-phao'; khoi.append(c);
    const mau = ['#CC4318', '#F6B93B', '#2F7D4F', '#FF7A8A', '#fff'];
    const ds = Array.from({ length: 80 }, (_, i) => ({ x: W / 2, y: 190, vx: (Math.random() - .5) * 11, vy: -3 - Math.random() * 8, r: Math.random() * 6, q: .1 + Math.random() * .2, s: 5 + Math.random() * 6, m: mau[i % 5] }));
    const t0 = performance.now(); let truoc = t0;
    requestAnimationFrame(function ve(t) {
      const d = Math.min(3, (t - truoc) / 16.7); truoc = t; g.clearRect(0, 0, W, H); g.globalAlpha = Math.max(0, Math.min(1, (2600 - t + t0) / 600));
      for (const p of ds) { p.vy += .22 * d; p.vx *= .985; p.x += p.vx * d; p.y += Math.min(p.vy, 4.5) * d; p.r += p.q * d; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.scale(1, Math.cos(p.r * 2)); g.fillStyle = p.m; g.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * .66); g.restore(); }
      t - t0 < 2600 ? requestAnimationFrame(ve) : c.remove();
    });
  }
  const moNap = el => new Promise(ok => {
    if (!el.classList.contains('du')) return ok();
    if (it) { khung(el, 29); return ok(); }
    const t0 = performance.now();
    requestAnimationFrame(function ve(t) { const i = Math.min(29, 10 + Math.floor(Math.max(0, t - t0) / 48)); khung(el, i); i < 29 ? requestAnimationFrame(ve) : ok(); });
  });

  document.addEventListener('click', async e => {
    const chep = e.target.closest('[data-chep]');
    if (chep) {
      try { await navigator.clipboard.writeText(chep.dataset.chep); chep.textContent = 'Đã chép'; } catch { chep.textContent = 'Giữ vào mã để chép'; }
      return;
    }
    const hop = e.target.closest('[data-hop]'); if (!hop) return;
    const khoi = hop.closest('[data-hop-qua]'), hang = hop.parentElement, loi = khoi.querySelector('.hq-loi'), el = hop.querySelector('.hq-hinh');
    if (hang.classList.contains('dang')) return;
    const a = hang.getBoundingClientRect(), b = hop.getBoundingClientRect();
    hop.style.setProperty('--dx', a.left + a.width / 2 - b.left - b.width / 2 + 'px');
    loi.hidden = true; hang.classList.add('dang'); hop.classList.add('chon');
    try {
      const [r] = await Promise.all([fetch(`/don-hang/${encodeURIComponent(khoi.dataset.don)}/mo-qua`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sdt: khoi.dataset.sdt, hop: hop.dataset.hop }) }).then(x => x.json()), tai(hop.dataset.hop), nghi(900)]);
      if (!r.ok) throw new Error(r.error);
      el.dataset.mo = 1; setTimeout(() => phaoGiay(khoi), it ? 0 : 260);
      await moNap(el); await nghi(500);
      const tam = document.createElement('div'); tam.innerHTML = r.html; const moi = tam.querySelector('[data-hop-qua]');
      const phao = khoi.querySelector('.hq-phao'); khoi.replaceChildren(...moi.childNodes, ...(phao ? [phao] : [])); khoi.classList.add('vua-mo');
    } catch (ex) {
      hang.classList.remove('dang'); hop.classList.remove('chon');
      loi.textContent = ex instanceof TypeError || ex instanceof SyntaxError ? 'Mạng đang chập chờn, bạn bấm lại nhé' : ex.message; loi.hidden = false;
    }
  });
})();
