// Polome – JS cửa hàng: giỏ hàng (lưu trên máy khách), slider, tìm kiếm gợi ý, trang sản phẩm, giỏ, thanh toán
(function () {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const money = n => (Number(n) || 0).toLocaleString('vi-VN') + '₫';
  const soTien = el => (el ? Number((el.textContent.match(/[\d.]+/) || ['0'])[0].replace(/\./g, '')) || 0 : 0); // "435.000₫/thùng" → 435000
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const post = (url, data) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }).then(r => r.json());

  // ===== Giỏ hàng: [{id, v (phân loại), q}] =====
  const Cart = {
    get: () => { try { return JSON.parse(localStorage.getItem('cart') || '[]'); } catch { return []; } },
    set(items) { localStorage.setItem('cart', JSON.stringify(items)); Cart.badge(); },
    add(id, v = 0, q = 1, gia = 0) {
      const items = Cart.get(), f = items.find(x => x.id == id && x.v == v);
      f ? (f.q += q) : items.push({ id: Number(id), v: Number(v), q });
      Cart.set(items);
      const d = { content_ids: [String(id)], content_type: 'product', currency: 'VND', num_items: q }; if (gia) d.value = gia * q; window.fbq && fbq('track', 'AddToCart', d); window.adsKhac && adsKhac('AddToCart', d); // Meta + TikTok, Google, Zalo
    },
    badge() { const n = Cart.get().reduce((t, x) => t + x.q, 0); $$('.cart-count').forEach(e => { e.textContent = n; e.style.display = n ? '' : 'none'; }); },
    coupon: { get: () => localStorage.getItem('coupon') || '', set: c => localStorage.setItem('coupon', c || '') },
  };
  window.Cart = Cart;
  // Nhớ 5 đơn gần nhất đặt trên máy này → khách chọn gửi vào khung chat
  window.nhoDon = (code, phone) => { try { const ds = JSON.parse(localStorage.getItem('don_da_dat') || '[]').filter(x => x.code !== code); localStorage.setItem('don_da_dat', JSON.stringify([{ code, phone }, ...ds].slice(0, 5))); } catch { /* bỏ qua */ } };
  Cart.badge();

  let toastT;
  function toast(msg) { const t = $('.toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2200); }

  // Nút "Thêm vào giỏ" trên thẻ sản phẩm
  document.addEventListener('click', e => {
    const b = e.target.closest('.add-cart'); if (!b) return;
    e.preventDefault(); const g = $('.price b', b.closest('.card, .spot-txt') || b); // giá đang hiện trên thẻ → gửi kèm cho mã quảng cáo
    Cart.add(b.dataset.id, Number(b.dataset.v) || 0, 1, Number(b.dataset.gia) || soTien(g)); // data-gia: giá đúng loại sẽ vào giỏ (thẻ ở trang sự kiện chỉ hiện giá "từ")
    if (b.dataset.go) location.href = '/gio-hang'; else toast('✓ Đã thêm vào giỏ hàng');
  });

  // ===== Trang chủ điện thoại: mở / thu gọn "Về chúng tôi" =====
  $$('.vp-toggle').forEach(b => b.addEventListener('click', () => {
    const mo = b.closest('.vp').classList.toggle('mo');
    b.setAttribute('aria-expanded', mo); b.textContent = mo ? 'Thu gọn ▴' : 'Xem thêm về Polome ▾';
  }));

  // ===== Điện thoại: chân trang bấm mới mở, nút Bộ lọc, đoạn viết dài thu gọn =====
  $$('.ftr-mo').forEach(b => b.addEventListener('click', () => b.setAttribute('aria-expanded', b.closest('div').classList.toggle('mo'))));
  // Bảng điểm danh ở trang chủ: máy chủ cộng điểm, xong thì tải lại để lịch cập nhật
  $$('[data-diem-danh]').forEach(b => b.addEventListener('click', async () => {
    b.disabled = true;
    const r = await fetch('/api/tich-diem/diem-danh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(x => x.json()).catch(() => ({ msg: 'Mạng đang chập chờn, bạn bấm lại nhé' }));
    toast(r.message || r.msg || 'Chưa điểm danh được'); if (r.ok) setTimeout(() => location.reload(), 1200); else b.disabled = false;
  }));
  $$('.loc-nut').forEach(b => b.addEventListener('click', () => { const mo = $('#boLoc').classList.toggle('mo'); b.setAttribute('aria-expanded', mo); }));
  if (matchMedia('(max-width: 760px)').matches) $$('.cat-intro, .pd-tabs section > .rich').forEach(d => {
    if (d.scrollHeight < 420) return;
    d.classList.add('thu-gon');
    const b = document.createElement('button'); b.type = 'button'; b.className = 'xem-them'; b.textContent = 'Xem thêm ▾'; b.setAttribute('aria-expanded', 'false');
    b.addEventListener('click', () => { const dong = d.classList.toggle('thu-gon'); b.textContent = dong ? 'Xem thêm ▾' : 'Thu gọn ▴'; b.setAttribute('aria-expanded', !dong); if (dong) d.scrollIntoView({ block: 'start' }); });
    d.after(b);
  });

  // ===== Slider banner =====
  $$('[data-slider]').forEach(sl => {
    const slides = $$('.slide', sl), dots = $$('.dots button', sl); if (slides.length < 2) return;
    let i = 0, t;
    const go = n => { slides[i].classList.remove('on'); dots[i] && dots[i].classList.remove('on'); i = (n + slides.length) % slides.length; slides[i].classList.add('on'); dots[i] && dots[i].classList.add('on'); };
    const auto = () => { clearInterval(t); t = setInterval(() => go(i + 1), 5000); };
    dots.forEach((d, n) => d.addEventListener('click', () => { go(n); auto(); }));
    let x0 = null;
    sl.addEventListener('touchstart', e => (x0 = e.touches[0].clientX), { passive: true });
    sl.addEventListener('touchend', e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) { go(i + (dx < 0 ? 1 : -1)); auto(); } x0 = null; });
    auto();
  });

  // ===== Đếm ngược giá sốc: chỉ khi admin đặt ngày kết thúc thật (data-end), hết giờ thì ẩn =====
  $$('[data-countdown]').forEach(el => {
    const b = $$('b', el), end = new Date(el.dataset.end || '');
    if (isNaN(end) || b.length < 3) { el.hidden = true; return; }
    let timer;
    const tick = () => { let s = Math.floor((end - Date.now()) / 1000); if (s <= 0) { clearInterval(timer); el.hidden = true; return; } [3600, 60, 1].forEach((u, k) => { b[k].textContent = String(Math.floor(s / u)).padStart(2, '0'); s %= u; }); };
    tick(); timer = setInterval(tick, 1000);
  });

  // ===== Gợi ý tìm kiếm =====
  const sf = $('.search');
  if (sf) {
    const inp = $('input', sf), box = $('.suggest', sf); let t;
    inp.addEventListener('input', () => {
      clearTimeout(t); const q = inp.value.trim();
      if (q.length < 2) return (box.hidden = true);
      t = setTimeout(() => fetch('/api/search?q=' + encodeURIComponent(q)).then(r => r.json()).then(list => {
        box.innerHTML = list.length ? list.map(p => `<a href="/san-pham/${esc(p.slug)}"><img src="${esc(p.image)}" alt=""><span>${esc(p.name)}</span><b>${money(p.price)}</b></a>`).join('') : '<a>Không tìm thấy sản phẩm</a>';
        box.hidden = false;
      }), 250);
    });
    document.addEventListener('click', e => { if (!sf.contains(e.target)) box.hidden = true; });
  }

  // ===== Trang chi tiết sản phẩm =====
  const gMain = $('#gMain');
  $$('.g-thumbs button').forEach(b => b.addEventListener('click', () => { gMain.src = b.dataset.src; $$('.g-thumbs button').forEach(x => x.classList.toggle('on', x === b)); }));
  let vi = Number(($('.variants button.on') || { dataset: {} }).dataset.i) || 0; // loại đầu tiên còn hàng
  // Ảnh phân loại: phân loại chưa có ảnh riêng → về ảnh chính (không giữ ảnh của phân loại bấm trước)
  const gMain0 = gMain && gMain.getAttribute('src'), coAnhPL = !!$('.variants button[data-img]');
  $$('.variants button').forEach(b => b.addEventListener('click', () => {
    vi = Number(b.dataset.i); $$('.variants button').forEach(x => x.classList.toggle('on', x === b));
    const p = Number(b.dataset.price), o = Number(b.dataset.old);
    $('#pPrice').textContent = money(p); $('#pOld').textContent = o > p ? money(o) : ''; const s = $('#sPrice'); if (s) s.textContent = money(p);
    const im = b.dataset.img || (coAnhPL ? gMain0 : '');
    if (im && gMain) { gMain.src = im; $$('.g-thumbs button').forEach(x => x.classList.toggle('on', x.dataset.src === im)); }
  }));
  const qtyIn = $('#pQty');
  $$('.qty button[data-d]').forEach(b => b.addEventListener('click', () => { qtyIn.value = Math.max(1, Math.min(Number(qtyIn.max) || 99, (Number(qtyIn.value) || 1) + Number(b.dataset.d))); }));
  const pAdd = $('#pAdd'), pBuy = $('#pBuy');
  pAdd && pAdd.addEventListener('click', () => { Cart.add(pAdd.dataset.id, vi, Math.max(1, Number(qtyIn.value) || 1), soTien($('#pPrice'))); toast('✓ Đã thêm vào giỏ hàng'); });
  pBuy && pBuy.addEventListener('click', () => { Cart.add(pBuy.dataset.id, vi, Math.max(1, Number(qtyIn.value) || 1), soTien($('#pPrice'))); location.href = '/thanh-toan'; });

  // ===== Tính tiền giỏ (máy chủ tính, trình duyệt chỉ hiển thị) =====
  function sumRows(q) {
    const left = q.freeshipMin - (q.subtotal - q.discount);
    return (q.shipping && left > 0 ? `<div class="ship-hint">🚚 Mua thêm <b>${money(left)}</b> để được miễn phí giao hàng</div>` : '') +
      `<div><span>Tạm tính</span><span>${money(q.subtotal)}</span></div>` +
      (q.ctkm ? `<div class="ctkm-row">🎁 ${esc(q.ctkm.name)}: ${esc(q.ctkm.text)}</div>` : '') +
      (q.discount ? `<div><span>Giảm giá (${esc(q.ctkm ? 'CTKM' : [q.coupon, q.loyaltyDiscount && 'điểm, voucher'].filter(Boolean).join(' + '))})</span><span>−${money(q.discount)}</span></div>` : '') +
      `<div><span>Phí giao hàng</span><span>${q.shippingText || (q.shipping ? money(q.shipping) : 'Miễn phí')}</span></div>` +
      `<div class="total"><span>Tổng cộng</span><span>${money(q.total)}</span></div>`;
  }
  async function refresh(render) {
    const q = await post('/api/quote', { items: Cart.get(), coupon: Cart.coupon.get(), ...(window.PolomeShip ? PolomeShip.quoteFields() : {}), ...(window.PolomeHQ ? PolomeHQ.orderFields() : {}), phone: ($('#checkout') || {}).phone ? $('#checkout').phone.value : '', loyalty: window.PolomeUuDai && PolomeUuDai.value ? PolomeUuDai.value() : undefined });
    if (window.PolomeUuDai) { PolomeUuDai.source = () => ({ phone: ($('#checkout') || {}).phone ? $('#checkout').phone.value : '', goodsTotal: q.subtotal - q.discount + (q.loyaltyDiscount || 0), lines: q.lines.map(l => ({ noPromo: l.noPromo, productId: l.id, total: l.price * l.qty })) }); }
    if (window.PolomeUuDai && PolomeUuDai.ketQua) PolomeUuDai.ketQua(q.loyaltyDiscount || 0);
    window.PolomeShip && PolomeShip.setQuote(q.ship); // gói 04: cập nhật phí ở mục Vận chuyển
    // đồng bộ lại giỏ theo kết quả máy chủ (bỏ hàng hết, giảm số lượng vượt tồn)
    Cart.set(q.lines.map(l => ({ id: l.id, v: l.v, q: l.qty })));
    if (Cart.coupon.get() && !q.coupon) Cart.coupon.set('');
    q.errors.forEach(e => toast(e));
    $$('.cp-msg').forEach(m => (m.textContent = q.couponMsg || ''));
    const ci = $('#cpInput'); if (ci && q.coupon) ci.value = q.coupon;
    render(q);
    return q;
  }
  function bindCoupon(render) {
    const btn = $('#cpBtn'); if (!btn) return;
    btn.addEventListener('click', async () => {
      const code = $('#cpInput').value.trim().toUpperCase(); Cart.coupon.set(code);
      const q = await refresh(render);
      if (code && !q.coupon) { $$('.cp-msg').forEach(m => (m.textContent = q.couponMsg)); }
    });
  }

  // Trang giỏ hàng
  const cartApp = $('#cartApp');
  if (cartApp) {
    const render = q => {
      const lines = $('.cart-lines', cartApp), sum = $('.summary', cartApp);
      const trong = !q.lines.length; $('#gioTrong').hidden = !trong; cartApp.hidden = trong;
      if (trong) return;
      sum.hidden = false;
      lines.innerHTML = q.lines.map((l, i) => `<div class="cline"><a href="/san-pham/${esc(l.slug)}"><img src="${esc(l.image)}" alt=""></a>
        <div><a class="cline-name" href="/san-pham/${esc(l.slug)}">${esc(l.name)}</a>${l.variant ? `<div class="cline-var">${esc(l.variant)}</div>` : ''}<div class="cline-price">${money(l.price)}</div></div>
        <div class="cline-r"><button type="button" class="cline-chat" data-cskh-chat data-cskh-sp="${esc(l.id)}" data-cskh-v="${esc(l.v || 0)}" data-cskh-ten="${esc(l.name + (l.variant ? ' – ' + l.variant : ''))}" data-cskh-gia="${esc(l.price)}" data-cskh-anh="${esc(l.image)}">💬 Chat với người bán</button><div class="qty"><button data-i="${i}" data-d="-1">−</button><input value="${l.qty}" data-i="${i}" type="number" min="1" max="${l.stock}" aria-label="Số lượng"><button data-i="${i}" data-d="1">+</button></div>
        <b>${money(l.price * l.qty)}</b><button class="cline-del" data-del="${i}">Xoá</button></div></div>`).join('');
      $('.sum-rows', cartApp).innerHTML = sumRows(q);
    };
    const change = (i, q) => { const items = Cart.get(); if (!items[i]) return; if (q <= 0) items.splice(i, 1); else items[i].q = q; Cart.set(items); refresh(render); };
    cartApp.addEventListener('click', e => {
      const d = e.target.closest('[data-d]'), del = e.target.closest('[data-del]');
      if (d) change(Number(d.dataset.i), Cart.get()[d.dataset.i].q + Number(d.dataset.d));
      if (del) change(Number(del.dataset.del), 0);
    });
    cartApp.addEventListener('change', e => { if (e.target.matches('.qty input')) change(Number(e.target.dataset.i), Number(e.target.value) || 1); });
    document.addEventListener('click', e => { if (e.target.closest('.add-cart')) refresh(render); }); // thêm món gợi ý → hiện giỏ ngay
    bindCoupon(render); refresh(render);
  }

  // Nút nổi Zalo / Chat: đang đè lên nút bấm hay ô nhập thì tự ẩn, cuộn qua là hiện lại
  let hen = 0;
  const neNut = () => { hen = 0; [['.float-zalo'], ['.cskh-chat__fab']].forEach(([s]) => {
    const f = $(s); if (!f || f.getAttribute('aria-expanded') === 'true') return;
    const b = f.getBoundingClientRect(); if (!b.width) return;
    const de = [[0, 0], [.5, 0], [1, 0], [0, .5], [.5, .5], [1, .5], [0, 1], [.5, 1], [1, 1]].some(([x, y]) => document.elementsFromPoint(b.left + 1 + (b.width - 2) * x, b.top + 1 + (b.height - 2) * y)
      .some(e => { const n = e.closest('main .btn, main button, main label, main input, main select, main textarea'); return n && !n.closest('.cskh-chat'); }));
    f.classList.toggle('ne-nut', de);
  }); };
  const hoanNe = () => { hen = hen || requestAnimationFrame(neNut); };
  addEventListener('scroll', hoanNe, { passive: true }); addEventListener('resize', hoanNe); addEventListener('load', hoanNe); setTimeout(hoanNe, 1500);

  // Trang thanh toán
  const co = $('#checkout');
  if (co) {
    const render = q => {
      if (!q.lines.length) { location.href = '/gio-hang'; return; }
      $('.mini-lines', co).innerHTML = q.lines.map(l => `<div class="mini-line"><img src="${esc(l.image)}" alt=""><div><div class="ml-ten">${esc(l.name)}</div><span class="muted">${l.variant ? esc(l.variant) + ' ' : ''}× ${l.qty}</span></div><b>${money(l.price * l.qty)}</b></div>`).join('');
      $('.sum-rows', co).innerHTML = sumRows(q);
    };
    // Nhớ thông tin giao hàng cho lần sau
    const saved = JSON.parse(localStorage.getItem('ship') || '{}');
    ['name', 'phone', 'email', 'province', 'address'].forEach(k => { if (saved[k] && !co[k].value) co[k].value = saved[k]; });
    bindCoupon(render); refresh(render);
    document.addEventListener('polome-ship:change', () => refresh(render)); // gói 04: đổi tỉnh / xã / cách giao → tính lại
    document.addEventListener('hq:qua-doi', () => refresh(render)); // gói 16: chọn quà / giảm thay quà → tính lại
    document.addEventListener('pl-uudai', () => refresh(render)); // gói 07: voucher / điểm / mã giới thiệu → tính lại
    co.addEventListener('submit', async e => {
      e.preventDefault();
      const err = $('.form-err', co), btn = $('#placeBtn'), f = Object.fromEntries(new FormData(co));
      const bad = !f.name.trim() ? 'Vui lòng nhập họ tên' : !/^0\d{9}$/.test(f.phone.replace(/\D/g, '')) ? 'Số điện thoại chưa đúng (10 số, bắt đầu bằng 0)' : !f.province ? 'Vui lòng chọn tỉnh / thành phố' : !f.address.trim() ? 'Vui lòng nhập địa chỉ' : '';
      if (bad) { err.textContent = bad; err.hidden = false; return; }
      err.hidden = true; btn.disabled = true; btn.textContent = 'Đang đặt hàng…';
      try {
        const r = await post('/api/orders', { ...f, items: Cart.get(), coupon: Cart.coupon.get(), ...(window.PolomeHQ ? PolomeHQ.orderFields() : {}), loyalty: window.PolomeUuDai && PolomeUuDai.value ? PolomeUuDai.value() : undefined }); // gói 16 + 07
        if (!r.ok) throw new Error(r.error || 'Đặt hàng chưa thành công');
        localStorage.setItem('ship', JSON.stringify({ name: f.name, phone: f.phone, email: f.email, province: f.province, address: f.address }));
        nhoDon(r.code, f.phone); Cart.set([]); Cart.coupon.set('');
        location.href = r.url + '&moi=1';
      } catch (ex) { err.textContent = ex.message; err.hidden = false; btn.disabled = false; btn.textContent = 'Đặt hàng'; }
    });
  }
})();
