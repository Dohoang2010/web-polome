// Polome – khối "Mua kèm tiết kiệm" trên trang sản phẩm (gói 14). Không thư viện, chạy sau /js/app.js của Polome.
// - Tick / bỏ tick món → tính lại tổng. "Tiết kiệm" chỉ hiện khi các món đang tick ĐÚNG bằng một combo của gói 09.
// - Bấm nút → thêm mọi món đang tick vào giỏ localStorage 'cart' = [{id, v, q}] (dùng window.Cart.add của Polome nếu có).
// - Đổi phân loại ở .variants của trang → món chính trong bộ đổi theo.
// - Template chưa chèn HTML sẵn? Đặt <div data-mk-load="bundle" data-key="<slug>"></div> (và "similar"), script tự tải.
(function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const money = (n) => (Math.round(Number(n) || 0)).toLocaleString('vi-VN').replace(/,/g, '.') + '₫';

  // Giỏ đúng định dạng của Polome /js/app.js: gộp dòng cùng id + cùng phân loại
  const Cart = window.Cart || {
    get() { try { return JSON.parse(localStorage.getItem('cart') || '[]'); } catch (e) { return []; } },
    set(items) { localStorage.setItem('cart', JSON.stringify(items)); const n = items.reduce((t, x) => t + x.q, 0); $$('.cart-count').forEach((e) => { e.textContent = n; e.style.display = n ? '' : 'none'; }); },
    add(id, v, q) { v = v || 0; q = q || 1; const items = this.get(), f = items.find((x) => x.id == id && x.v == v); f ? (f.q += q) : items.push({ id: Number(id), v: Number(v), q: q }); this.set(items); },
  };

  let toastT;
  function toast(msg) { const t = $('.toast'); if (!t) return; t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2200); }

  // Giống server/goi-y.js › matchCombo: đủ món, đủ số lượng, không thừa; phân loại null = phân loại nào cũng được
  function matchCombo(sel, combos) {
    for (const c of combos || []) {
      const items = c.items || []; if (items.length !== sel.length || !(c.price > 0)) continue;
      const left = sel.slice();
      const ok = items.every((it) => { const k = left.findIndex((s) => s.id === Number(it.id) && s.q === Number(it.q) && (it.v == null || s.v === Number(it.v))); if (k < 0) return false; left.splice(k, 1); return true; });
      if (ok && !left.length) return c;
    }
    return null;
  }

  function init(box) {
    if (box.dataset.mkReady) return; box.dataset.mkReady = '1';
    let combos = []; try { combos = JSON.parse(box.dataset.combos || '[]'); } catch (e) { combos = []; }
    const freeship = Number(box.dataset.freeship) || 0;
    const boxes = $$('[data-mk-item]', box);
    const read = (b) => ({ id: Number(b.dataset.id), v: Number(b.dataset.v) || 0, q: Number(b.dataset.q) || 1, price: Number(b.dataset.price) || 0 });

    function calc() {
      const sel = boxes.filter((b) => b.checked).map(read);
      const total = sel.reduce((s, x) => s + x.price * x.q, 0);
      const c = sel.length >= 2 ? matchCombo(sel, combos) : null;
      const saving = c ? total - c.price : 0;
      const pay = saving > 0 ? c.price : total;
      $('[data-mk-total]', box).textContent = money(pay);
      const old = $('[data-mk-old]', box); old.hidden = !(saving > 0); old.textContent = saving > 0 ? money(total) : '';
      const sv = $('[data-mk-save]', box); sv.hidden = !(saving > 0); sv.textContent = saving > 0 ? `Giá combo “${c.name}” · tiết kiệm ${money(saving)}` : '';
      const sh = $('[data-mk-ship]', box); if (sh) sh.textContent = freeship > 0 ? (pay >= freeship ? 'Đủ điều kiện freeship' : `Mua thêm ${money(freeship - pay)} để được freeship`) : '';
      $('[data-mk-count]', box).textContent = sel.reduce((s, x) => s + x.q, 0);
      boxes.forEach((b) => b.closest('.mk-item').classList.toggle('is-off', !b.checked));
    }
    boxes.forEach((b) => b.addEventListener('change', calc));

    // Đổi phân loại ở trang (Polome: .variants button[data-i][data-price]) → món chính đổi theo
    const main = boxes.find((b) => 'main' in b.dataset);
    document.addEventListener('click', (e) => {
      const vb = e.target.closest('.variants button'); if (!vb || !main) return;
      main.dataset.v = vb.dataset.i || '0'; main.dataset.price = vb.dataset.price || main.dataset.price;
      const li = main.closest('.mk-item');
      const pe = $('[data-mk-price]', li); if (pe) pe.textContent = money(main.dataset.price);
      const ve = $('[data-mk-var]', li); if (ve) ve.textContent = ' · ' + vb.textContent.trim();
      calc();
    });

    $('[data-mk-add]', box).addEventListener('click', () => {
      const sel = boxes.filter((b) => b.checked).map(read);
      sel.forEach((x) => Cart.add(x.id, x.v, x.q));
      const n = sel.reduce((s, x) => s + x.q, 0);
      const msg = $('[data-mk-msg]', box);
      msg.innerHTML = `✓ Đã thêm ${n} sản phẩm vào giỏ. <a href="/gio-hang">Xem giỏ hàng</a> · <a href="/thanh-toan">Thanh toán</a>`;
      toast(`✓ Đã thêm ${n} sản phẩm vào giỏ hàng`);
    });
    calc();
  }

  // Tải khối qua API khi template chưa chèn sẵn
  const loads = {};
  $$('[data-mk-load]').forEach((ph) => {
    const key = ph.dataset.key; if (!key) return;
    loads[key] = loads[key] || fetch('/api/mua-kem/san-pham/' + encodeURIComponent(key)).then((r) => r.json());
    loads[key].then((r) => {
      if (!r || !r.ok) { ph.remove(); return; }
      ph.outerHTML = (r.html && r.html[ph.dataset.mkLoad]) || '';
      $$('[data-mk-bundle]').forEach(init);
    }).catch(() => ph.remove());
  });
  $$('[data-mk-bundle]').forEach(init);
})();
