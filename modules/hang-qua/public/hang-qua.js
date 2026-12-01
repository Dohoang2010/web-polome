// Gói 16 "Hạng khách & quà tặng" – phần chạy trên trình duyệt (không thư viện, không build).
// Nạp trên /tai-khoan, /gio-hang, /thanh-toan:
//   <link rel="stylesheet" href="/hang-qua/assets/hang-qua.css">
//   <script src="/hang-qua/assets/hang-qua.js" defer></script>
// Chỗ in khối:  <div data-hq-hang></div>  (trang tài khoản)   <div data-hq-gio></div>  (giỏ hàng / thanh toán)
// Vị quà khách chọn lưu ở localStorage 'hq_qua'. Polome gửi kèm khi gọi /api/quote và /api/orders:
//   body = { ...bodyCu, ...(window.PolomeHQ ? PolomeHQ.orderFields() : {}) }   → { giftOptions, giftChoice }
(() => {
  const KEY = 'hq_qua';   // { options: { programmeId: nhãn vị }, choice: 'qua' | 'giam' }
  const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  function state() {
    try {
      const s = JSON.parse(read(KEY) || '{}') || {};
      return { options: s.options && typeof s.options === 'object' && !Array.isArray(s.options) ? s.options : {}, choice: s.choice === 'giam' ? 'giam' : 'qua' };
    } catch { return { options: {}, choice: 'qua' }; }
  }
  function save(s) {
    const options = Object.fromEntries(Object.entries(s.options).slice(-10));
    try { localStorage.setItem(KEY, JSON.stringify({ options, choice: s.choice })); } catch { /* trình duyệt chặn bộ nhớ: vẫn chạy, chỉ không nhớ vị */ }
  }
  const cart = () => { try { const c = JSON.parse(read('cart') || '[]'); return Array.isArray(c) ? c.slice(0, 100) : []; } catch { return []; } };
  const coupon = () => { const c = read('coupon') || ''; try { const j = JSON.parse(c); return typeof j === 'string' ? j : (j && j.code) || ''; } catch { return c; } };
  const phone = () => { const i = document.querySelector('form input[name="phone"]'); return i ? i.value : ''; };
  const fields = () => { const s = state(); return { giftOptions: s.options, giftChoice: s.choice }; };
  const getJSON = (url, opt) => fetch(url, { credentials: 'same-origin', ...opt }).then((r) => r.json());

  // ---- Trang tài khoản: khối "Hạng của bạn" ----
  const hang = document.querySelector('[data-hq-hang]');
  if (hang) getJSON('/api/hang-qua/hang-cua-toi').then((j) => { if (j && j.ok) hang.innerHTML = j.html; }).catch(() => {});

  // ---- Giỏ hàng / thanh toán: dòng hạng – mã + quà có chọn vị ----
  const gio = document.querySelector('[data-hq-gio]');
  let last = '', busy = false;
  async function refreshGio(force) {
    if (!gio || busy) return;
    const body = JSON.stringify({ items: cart(), coupon: coupon(), phone: phone(), ...fields() });
    if (!force && body === last) return;   // chỉ gọi máy chủ khi giỏ / mã / SĐT / vị đổi
    last = body;
    if (!cart().length) { gio.innerHTML = ''; return; }
    busy = true;
    try {
      const j = await getJSON('/api/hang-qua/gio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
      if (j && j.ok) gio.innerHTML = j.html;
    } catch { /* mạng lỗi: giữ khối cũ */ } finally { busy = false; }
  }
  window.PolomeHQ = { orderFields: fields, refresh: () => refreshGio(true) };
  if (!gio) return;
  gio.addEventListener('change', (e) => {
    const t = e.target, s = state();
    if (t.name === 'hq-vi' && t.dataset.ct) s.options[t.dataset.ct] = t.value;
    else if (t.name === 'hq-qua-giam') s.choice = t.value === 'giam' ? 'giam' : 'qua';
    else return;
    save(s);
    // "giảm % thay quà" đổi tổng tiền: Polome nghe sự kiện này để gọi lại /api/quote (đổi vị thì tổng không đổi)
    document.dispatchEvent(new CustomEvent('hq:qua-doi', { detail: fields() }));
    refreshGio(true);
  });
  document.addEventListener('hq:refresh', () => refreshGio(true));
  refreshGio(true);
  setInterval(refreshGio, 1500);
})();
