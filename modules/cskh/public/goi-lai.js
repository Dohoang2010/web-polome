/* Gói CSKH Polome – "GỌI LẠI CHO TÔI": hộp thoại chỉ cần số điện thoại (như shop cũ).
   Mở bằng nút bất kỳ có data-cskh-goi-lai (giá trị = mã sản phẩm đang xem, có thể để trống).
   Gắn: <script src="/cskh/assets/goi-lai.js?v=1" defer></script>  ·  JS: window.PolomeCallback.open('mã-sp') */
(() => {
  'use strict';
  const API = '/api/cskh';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (v) => { let d = String(v || '').replace(/\D/g, ''); if (d.startsWith('84') && d.length === 11) d = '0' + d.slice(2); return d; };
  let cfg = null, dlg = null, opener = null;

  async function loadCfg() { if (cfg) return cfg; try { const r = await fetch(API + '/config', { credentials: 'same-origin' }); cfg = await r.json(); } catch { cfg = {}; } return cfg; }

  async function open(productId, name) {
    opener = document.activeElement;
    const c = await loadCfg();
    if (!dlg) { dlg = document.createElement('dialog'); dlg.className = 'cskh-cb'; dlg.setAttribute('aria-labelledby', 'cskhCbTitle'); document.body.appendChild(dlg);
      dlg.addEventListener('close', () => { if (opener && opener.focus) opener.focus(); });
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); }
    dlg.innerHTML = `<form class="cskh-cb__in" method="dialog" novalidate>
      <div class="cskh-cb__head"><h2 id="cskhCbTitle">Gọi lại cho tôi</h2><button type="button" class="cskh-icon-btn" data-cb-close aria-label="Đóng">×</button></div>
      <p>Bạn để lại số điện thoại, shop gọi lại tư vấn miễn phí${name ? ` về <b>${esc(name)}</b>` : ''} trong giờ làm việc (${esc(c.hours || '8:00 – 22:00')}); ngoài giờ shop gọi vào sáng hôm sau.</p>
      <label><span>Số điện thoại của bạn</span><input class="cskh-input" name="phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="15" placeholder="VD: 0901 234 567" required aria-describedby="cskhCbErr"></label>
      <p class="cskh-err" id="cskhCbErr" role="alert" hidden></p>
      <button class="cskh-btn" type="submit">Gọi lại cho tôi</button>
      <p class="cskh-cb__consent">${esc((c.callback && c.callback.consentText) || 'Số điện thoại chỉ dùng để shop gọi lại cho yêu cầu này.')}</p>
      ${c.hotline ? `<p class="cskh-cb__alt">Hoặc gọi ngay <a href="tel:${esc(c.hotline.replace(/\s/g, ''))}">${esc(c.hotline)}</a></p>` : ''}
    </form>`;
    const f = dlg.querySelector('form');
    dlg.querySelector('[data-cb-close]').addEventListener('click', () => dlg.close());
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = f.querySelector('.cskh-err'); const say = (m) => { err.textContent = m; err.hidden = !m; };
      const phone = norm(f.phone.value);
      if (!/^0\d{9}$/.test(phone)) { say('Số điện thoại chưa đúng (10 số, bắt đầu bằng 0)'); f.phone.focus(); return; }
      say(''); const btn = f.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Đang gửi…';
      try {
        const r = await fetch(API + '/callback', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone, productId: productId || '', page: location.pathname }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.msg || 'Chưa gửi được, bạn thử lại nhé');
        dlg.innerHTML = `<div class="cskh-cb__in" role="status"><div class="cskh-cb__head"><h2 id="cskhCbTitle" tabindex="-1">Đã nhận yêu cầu!</h2><button type="button" class="cskh-icon-btn" data-cb-close aria-label="Đóng">×</button></div><p>${esc(j.msg)}</p><button type="button" class="cskh-btn" data-cb-close>Đóng</button></div>`;
        dlg.querySelectorAll('[data-cb-close]').forEach((b) => b.addEventListener('click', () => dlg.close()));
        dlg.querySelector('h2').focus();
      } catch (e2) { say(e2.message); btn.disabled = false; btn.textContent = 'Gọi lại cho tôi'; }
    });
    if (!dlg.open) dlg.showModal();
    setTimeout(() => f.phone.focus(), 50);
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cskh-goi-lai]'); if (!b) return;
    e.preventDefault(); open(b.dataset.cskhGoiLai || '', b.dataset.cskhName || '');
  });
  window.PolomeCallback = { open };
})();
