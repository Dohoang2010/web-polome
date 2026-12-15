/* Polome – script đo nguồn khách & phễu mua hàng (gói 10-admin-don-hang-thong-ke). Chép cách làm của HCK js/app.js (tcNguon, tcChoDon).
   Gắn vào layout chung của trang khách, trước </body>:
     <script src="/bao-cao/assets/theo-doi.js?v=1" defer></script>
   - Ẩn danh: mã khách (vid) ngẫu nhiên trong trình duyệt, mã phiên (sid) đổi sau 30 phút không hoạt động. Không gửi tên, SĐT, email.
   - Nguồn: ?nguon=facebook&cd=ten-bai (link tạo ở Quản trị › Báo cáo › Nguồn khách), utm_source / utm_campaign, ?aff=, fbclid, gclid, ttclid, zarsrc, hoặc trang dẫn tới.
   - Nguồn gần nhất (không tính vào thẳng) được nhớ 30 ngày trong cookie pl_src; máy chủ đọc cookie này khi lưu đơn (hook orderCreated).
   - Gửi 2 loại sự kiện: 'view' (mỗi lần mở trang) và 'cart' (thêm vào giỏ: tự nhận khi localStorage 'cart' tăng số lượng, hoặc gọi window.plTrack('cart', {pid})).
   - Không chạy trong iframe, trong /admin, khi trình duyệt bật "Do Not Track" / Global Privacy Control, hoặc khi là trình duyệt tự động. */
(() => {
  'use strict';
  try {
    const me = document.currentScript;
    const API = (me && me.dataset.endpoint) || '/api/admin-bao-cao/su-kien';
    const KEY = 'pl_tc', SESSION_MS = 30 * 60e3, KEEP_MS = 30 * 864e5;
    if (window.top !== window || location.pathname.startsWith('/admin') || navigator.webdriver
      || navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.globalPrivacyControl === true) { window.plTrack = () => {}; return; }

    const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* chế độ riêng tư */ } } };
    const rid = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const now = Date.now();
    const q = new URLSearchParams(location.search);
    let ref = '';
    try { ref = document.referrer && new URL(document.referrer).host !== location.host ? new URL(document.referrer).hostname.replace(/^www\./, '') : ''; } catch { ref = ''; }
    const srcRaw = q.get('nguon') || q.get('utm_source') || (q.get('aff') ? 'doi-tac' : '') || (q.get('fbclid') ? 'facebook' : '') || (q.get('gclid') ? 'google' : '')
      || (q.get('ttclid') ? 'tiktok' : '') || (q.get('zarsrc') ? 'zalo' : '') || ref;
    const src = String(srcRaw || '').toLowerCase().replace(/[^\w.-]/g, '').slice(0, 40);
    const cd = String(q.get('cd') || q.get('utm_campaign') || '').replace(/[^\w.-]/g, '').slice(0, 60);
    const path = location.pathname === '/san-pham' && q.get('q') ? '/tim-kiem' : location.pathname.slice(0, 160);   // trang tìm kiếm

    const st = ls.get(KEY) || {};
    if (!st.vid) st.vid = rid('v');
    if (!st.sid || now - (st.last || 0) > SESSION_MS || (src && (src !== st.sn || cd !== (st.sc || '')))) {   // phiên mới: quá 30 phút, hoặc vào lại từ link nguồn khác
      st.sid = rid('s'); st.sn = src || 'truc-tiep'; st.sc = cd; st.sl = path;
    }
    st.last = now;
    if (src) st.src = { n: src, c: cd, l: path, t: now };     // nguồn gần nhất (không tính vào thẳng)
    ls.set(KEY, st);

    /* Cookie cho máy chủ đọc lúc lưu đơn: nguồn gần nhất còn hạn 30 ngày, không có thì nguồn của phiên này */
    const att = st.src && now - st.src.t < KEEP_MS ? st.src : { n: st.sn === 'truc-tiep' ? '' : st.sn, c: st.sc || '', l: st.sl || '', t: now };
    document.cookie = 'pl_src=' + encodeURIComponent(JSON.stringify({ v: st.vid, s: st.sid, n: att.n, c: att.c, l: att.l, t: att.t }))
      + '; Max-Age=' + Math.round(KEEP_MS / 1000) + '; Path=/; SameSite=Lax' + (location.protocol === 'https:' ? '; Secure' : '');

    const dev = innerWidth < 768 ? 'mobile' : innerWidth < 1100 ? 'tablet' : 'desktop';
    function send(t, extra) {
      const body = JSON.stringify({ t, vid: st.vid, sid: st.sid, page: path, src: st.sn === 'truc-tiep' ? '' : st.sn, cd: st.sc || '', dev, ...(extra || {}) });
      try { fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true, credentials: 'same-origin' }).catch(() => {}); } catch { /* không bao giờ làm hỏng trang */ }
    }
    window.plTrack = (t, d) => { if (t === 'cart' && d && d.pid != null) send('cart', { pid: String(d.pid).slice(0, 80) }); };

    /* Thêm vào giỏ: so số lượng từng sản phẩm trong localStorage 'cart' trước / sau mỗi lần app.js ghi giỏ */
    const qtyMap = (raw) => {
      const m = {}; let c; try { c = JSON.parse(raw || '[]'); } catch { return m; }
      const add = (id, n) => { if (id == null || id === '') return; const k = String(id); m[k] = (m[k] || 0) + (Number(n) || 1); };
      if (Array.isArray(c)) c.forEach((x) => { if (x && typeof x === 'object') add(x.id ?? x.productId ?? x.pid, x.qty ?? x.quantity ?? x.q ?? 1); });
      else if (c && typeof c === 'object') Object.entries(c).forEach(([k, v]) => add(k, typeof v === 'object' && v ? (v.qty ?? v.quantity ?? 1) : v));
      return m;
    };
    try {
      const orig = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, v) {
        let before = null;
        if (this === window.localStorage && k === 'cart') { try { before = qtyMap(this.getItem('cart')); } catch { before = null; } }
        const r = orig.apply(this, arguments);
        if (before) { try { const after = qtyMap(v); Object.keys(after).forEach((id) => { if (after[id] > (before[id] || 0)) send('cart', { pid: id.replace(/[^\w-]/g, '').slice(0, 80) }); }); } catch { /* bỏ qua */ } }
        return r;
      };
    } catch { /* trình duyệt cũ: dùng window.plTrack */ }

    (window.requestIdleCallback || ((f) => setTimeout(f, 800)))(() => send('view'));
  } catch { window.plTrack = window.plTrack || (() => {}); }
})();
