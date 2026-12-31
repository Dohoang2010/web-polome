/* Gói CSKH Polome – KHUNG CHAT VỚI SHOP (nút góc phải dưới, mọi trang bán hàng).
   Gửi chữ, ảnh/video, sản phẩm, đơn đã đặt, giỏ hàng đang chọn. Đọc tin mới bằng hỏi định kỳ (polling):
   5 giây/lần khi mở khung, 60 giây/lần khi đóng (chỉ khi đã có cuộc chat), dừng khi tab ẩn – như shop cũ.
   Gắn: <script src="/cskh/assets/chat.js?v=1" defer data-user="1 nếu khách đang đăng nhập"></script>
   Nút bất kỳ có data-cskh-chat (và data-cskh-chat-text="câu gõ sẵn") sẽ mở khung chat. */
(() => {
  'use strict';
  if (window.top !== window || document.getElementById('cskhChat')) return;
  const me = document.currentScript;
  const API = '/api/cskh', KS = 'cskh_chat_s', MAX_FILES = 10;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => (Number(n) || 0).toLocaleString('vi-VN') + 'đ';
  const hhmm = (t) => { const d = new Date(Number(t) + 7 * 36e5); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); };
  const store = { get: (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* chế độ riêng tư */ } } };
  const ICON_CHAT = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/></svg>';
  const ICON_SEND = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M3 20.5 21.5 12 3 3.5l.01 6.6L15 12 3.01 13.9z"/></svg>';
  const ICON_IMG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-8 7"/></svg>';
  const ICON_BAG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 7h12l-1 13H7L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/></svg>';
  const ICON_BOX = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7"/></svg>';

  let cfg = null, s = store.get(KS), msgs = [], lastId = 0, open = false, timer = 0, sending = false, unread = 0, picker = '';
  if (!/^c[a-f0-9]{24}$/.test(s)) s = '';

  async function api(path, opt = {}) {
    const r = await fetch(API + path, { credentials: 'same-origin', ...opt });
    let j = {}; try { j = await r.json(); } catch { /* rỗng */ }
    if (!r.ok || j.ok === false) { const e = new Error(j.msg || 'Chưa gửi được, bạn thử lại nhé'); e.status = r.status; throw e; }
    return j;
  }
  const post = (path, body) => api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  const cartLines = (a) => a.lines.map((l) => `<span class="cskh-cart-line">${l.image ? `<img src="${esc(l.image)}" alt="">` : ''}<span>${esc(l.name)}${l.variant ? ` – ${esc(l.variant)}` : ''}</span><b>x${l.qty}</b></span>`).join('') + (a.discount ? `<small>Đã giảm ${money(a.discount)}</small>` : '');
  const readLs = (k) => { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  function attachHtml(a, mine) {
    if (!a) return '';
    if (a.type === 'image') return `<a href="${esc(a.url)}" target="_blank" rel="noopener"><img class="cskh-att-img" src="${esc(a.preview || a.url)}" alt="Ảnh đã gửi" loading="lazy"></a>`;
    if (a.type === 'video') return `<video class="cskh-att-img" src="${esc(a.preview || a.url)}" controls preload="metadata" playsinline></video>${mine || !a.url ? '' : `<a class="cskh-att-open" href="${esc(a.url)}" target="_blank" rel="noopener">Mở video</a>`}`;
    if (a.type === 'product') return `<div class="cskh-att-card">${a.image ? `<img src="${esc(a.image)}" alt="">` : ''}<div><a href="${esc(a.url)}">${esc(a.name)}</a><b>${money(a.price)}</b>${!mine && a.url ? `<a class="cskh-btn" href="${esc(a.url)}">${a.invite ? 'Đặt hàng ngay' : 'Xem sản phẩm'}</a>` : ''}</div></div>`;
    if (a.type === 'cart') return `<div class="cskh-att-card"><div><b>🛒 Giỏ hàng · ${a.count} món</b>${cartLines(a)}<b>Tạm tính ${money(a.total)}</b><small>Chưa gồm phí ship</small></div></div>`;
    if (a.type === 'order') return `<div class="cskh-att-card"><div><b>Đơn ${esc(a.code)}</b><small>${esc(a.date || '')}${a.status ? ' · ' + esc(a.status) : ''}</small><span>${esc(a.summary || '')}</span><b>${a.total ? money(a.total) : ''}</b></div></div>`;
    return '';
  }
  function renderMsgs() {
    const b = document.getElementById('cskhChatMsgs'); if (!b) return;
    const greet = (cfg ? cfg.chat.greeting : []).map((t) => ({ from: 'shop', text: t }));
    b.innerHTML = greet.concat(msgs).map((m) => { const mine = m.from === 'customer'; const cls = mine ? 'me' : m.from === 'system' ? 'sys' : 'shop';
      const who = m.from === 'auto' ? 'Trả lời tự động · ' : m.from === 'shop' && m.staff ? esc(m.staff) + ' · ' : '';
      return `<div class="cskh-msg cskh-msg--${cls}${m.pending ? ' is-pending' : ''}">${attachHtml(m.attach, mine)}${m.text ? `<div class="cskh-msg__b">${esc(m.text)}</div>` : ''}${m.at ? `<small>${m.pending ? 'Đang gửi…' : who + hhmm(m.at)}</small>` : ''}</div>`; }).join('')
      + (!msgs.length && cfg ? `<div class="cskh-chat__quick">${cfg.chat.quickTopics.map(([k, t]) => `<button type="button" class="cskh-chip" data-topic="${esc(k)}">${esc(t)}</button>`).join('')}</div>` : '');
    b.scrollTop = b.scrollHeight;
    b.querySelectorAll('img,video').forEach((m) => m.addEventListener(m.tagName === 'IMG' ? 'load' : 'loadedmetadata', () => { b.scrollTop = b.scrollHeight; }, { once: true }));
  }
  function renderBadge() { const d = document.getElementById('cskhChatBadge'); if (d) { d.textContent = unread > 9 ? '9+' : unread; d.hidden = !unread || open; } }
  function addMsgs(list) {
    const have = new Set(msgs.map((m) => m.id));
    list.forEach((m) => { if (!have.has(m.id)) msgs.push(m); lastId = Math.max(lastId, m.id || 0); });
    msgs.sort((a, b) => (a.id || 1e15) - (b.id || 1e15));
  }
  const setS = (v) => { s = v || ''; store.set(KS, s); };

  async function poll() {
    if (!s && !(me && me.dataset.user === '1')) return;
    try {
      const r = await api(`/chat/poll?s=${encodeURIComponent(s)}&after=${lastId}`);
      if (r.reset || (r.s && r.s !== s)) { msgs = []; lastId = 0; }
      setS(r.s);
      if (r.messages.length) { addMsgs(r.messages); renderMsgs(); }
      unread = open ? 0 : r.unread; renderBadge();
      if (open && r.messages.length && s) post('/chat/read', { s, upTo: lastId }).catch(() => {});
      setDot(r.inHours);
    } catch { /* mạng chập chờn – lần sau đọc lại */ }
  }
  function loop() {
    clearTimeout(timer); if (document.hidden || (!s && !open)) return;
    timer = setTimeout(async () => { await poll(); loop(); }, ((open ? cfg?.chat.pollOpenSec : cfg?.chat.pollClosedSec) || (open ? 5 : 60)) * 1000);
  }
  const setDot = (on) => { const d = document.querySelector('#cskhChat .cskh-chat__dot'); const t = document.getElementById('cskhChatSub');
    if (d) d.classList.toggle('is-off', !on); if (t && cfg) t.textContent = on ? 'Thường trả lời trong vài phút' : `Ngoài giờ làm việc (${cfg.hours}) – shop trả lời sáng mai`; };
  const sysNote = (text) => { msgs.push({ from: 'system', text, at: Date.now(), id: 1e15 + msgs.length }); renderMsgs(); };

  async function send(body, temp) {
    if (sending) return; sending = true;
    const tmp = temp ? { ...temp, from: 'customer', pending: true, at: Date.now() } : null;
    if (tmp) { msgs.push(tmp); renderMsgs(); }
    try {
      const r = await post('/chat/send', { s, page: location.pathname + location.search, ...body });
      setS(r.s); msgs = msgs.filter((m) => m !== tmp); addMsgs(r.messages); renderMsgs();
    } catch (e) {
      msgs = msgs.filter((m) => m !== tmp);
      sysNote(e.status ? e.message : 'Mạng đang chập chờn, tin chưa gửi được. Bạn thử lại hoặc gọi hotline nhé.');
    } finally { sending = false; loop(); }
  }
  const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  let fileChain = Promise.resolve(); // nhiều tệp: gửi lần lượt, đúng thứ tự đã chọn
  function sendFiles(list) {
    const fs = [...(list || [])];
    if (fs.length > MAX_FILES) sysNote(`Mỗi lần gửi tối đa ${MAX_FILES} ảnh/video, shop nhận ${MAX_FILES} tệp đầu nhé.`);
    fs.slice(0, MAX_FILES).forEach((f) => { fileChain = fileChain.then(() => sendFile(f)); });
  }
  async function sendFile(file) {
    if (!file) return;
    // Máy tính không biết kiểu của ảnh / video iPhone (HEIC, MOV) → xem thêm đuôi tệp
    const isVideo = /^video\//.test(file.type) || (!file.type && /\.(mov|mp4|m4v|webm)$/i.test(file.name));
    const isImage = /^image\//.test(file.type) || (!file.type && /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name));
    if (!isImage && !(isVideo && cfg?.chat.video)) return sysNote('Bạn chỉ gửi được ảnh' + (cfg?.chat.video ? ' hoặc video' : '') + ' nhé.');
    if (isVideo && file.size > 25 * 1048576) return sysNote('Video tối đa 25MB. Bạn gửi video ngắn hơn hoặc gửi ảnh nhé.');
    let blob = file;
    if (!isVideo) try {
      const bm = await createImageBitmap(file); const k = Math.min(1, 1600 / Math.max(bm.width, bm.height));
      const goc = /^image\/(jpeg|png|webp|gif)$/.test(file.type); // kiểu khác (HEIC…) → đổi sang JPG
      if (file.type !== 'image/gif' && (!goc || k < 1 || file.size > 1.5 * 1048576)) { const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, 0, 0, c.width, c.height); blob = await new Promise((ok) => c.toBlob((b) => ok(b || file), 'image/jpeg', 0.85)); }
    } catch { /* gửi nguyên tệp */ }
    const preview = URL.createObjectURL(blob); const tmp = { from: 'customer', pending: true, at: Date.now(), attach: { type: isVideo ? 'video' : 'image', preview } };
    msgs.push(tmp); renderMsgs();
    try {
      if (!s) setS((await post('/chat/start', { page: location.pathname })).s);
      const up = await api(`/upload?for=chat&s=${encodeURIComponent(s)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: blob });
      msgs = msgs.filter((m) => m !== tmp);
      for (let i = 0; sending && i < 100; i++) await sleep(100); // đang gửi tin chữ → chờ, không bỏ rơi tệp
      await send({ attach: { type: up.kind, uploadId: up.id } });
    } catch (e) { msgs = msgs.filter((m) => m !== tmp); sysNote(e.status ? e.message : 'Mạng đang chập chờn, tệp chưa gửi được. Bạn thử lại nhé.'); }
    setTimeout(() => URL.revokeObjectURL(preview), 60000);
  }

  async function showPicker(kind) {
    picker = picker === kind ? '' : kind;
    const p = document.getElementById('cskhChatPicker'); p.hidden = !picker; if (!picker) return;
    p.innerHTML = `<div class="cskh-chat__picker-head">${kind === 'product' ? '<label class="cskh-sr" for="cskhChatQ">Tìm sản phẩm</label><input class="cskh-input" id="cskhChatQ" type="search" placeholder="Tìm sản phẩm…" autocomplete="off">' : '<b style="flex:1">Chọn đơn hàng cần tư vấn</b>'}<button type="button" class="cskh-icon-btn" data-pick-close aria-label="Đóng bảng chọn">×</button></div><div class="cskh-chat__picker-list" id="cskhChatPick"><p>Đang tải…</p></div>`;
    if (kind === 'product') { const q = document.getElementById('cskhChatQ'); q.addEventListener('input', () => listProducts(q.value)); q.focus(); listProducts(''); }
    else listOrders();
  }
  async function listProducts(q) {
    const box = document.getElementById('cskhChatPick'); if (!box) return;
    try { const r = await api('/products?q=' + encodeURIComponent(q));
      box.innerHTML = r.list.map((x) => `<div class="cskh-pick">${x.image ? `<img src="${esc(x.image)}" alt="">` : ''}<div><b>${esc(x.name)}</b><br><span>${money(x.price)}</span></div><button type="button" class="cskh-btn" data-send-product="${esc(x.id)}">Gửi</button></div>`).join('') || '<p>Không tìm thấy sản phẩm</p>'; }
    catch (e) { box.innerHTML = `<p>${esc(e.message)}</p>`; }
  }
  /* Sản phẩm khách đang hỏi (bấm "Chat với người bán" trong giỏ): ghim trên ô nhập, tin đầu tiên gửi kèm sản phẩm */
  let pin = null;
  function setPin(p) {
    pin = p; const b = document.getElementById('cskhChatPin'); b.hidden = !p;
    b.innerHTML = p ? `${p.img ? `<img src="${esc(p.img)}" alt="">` : ''}<div><small>Bạn đang hỏi về sản phẩm</small><b>${esc(p.name)}</b><span>${money(p.price)}</span></div><button type="button" class="cskh-btn" data-pin-send>Gửi</button><button type="button" class="cskh-icon-btn" data-pin-close aria-label="Bỏ sản phẩm này">×</button>` : '';
  }
  const pinAttach = () => { const a = pin && { type: 'product', id: pin.id, v: pin.v }; if (pin) setPin(null); return a; };
  let found = null; // đơn khách vừa tra bằng mã + SĐT
  async function listOrders(extra) {
    const box = document.getElementById('cskhChatPick'); if (!box) return;
    try { const r = await post('/chat/orders', { items: readLs('cart'), coupon: store.get('coupon'), orders: extra ? [extra] : readLs('don_da_dat') });
      if (extra && !r.list.some((o) => o.code === extra.code)) { const er = document.getElementById('cskhDonLoi'); if (er) er.textContent = 'Chưa đúng mã đơn hoặc số điện thoại, bạn xem lại nhé.'; return; }
      found = extra || null;
      box.innerHTML = (r.cart ? `<div class="cskh-pick"><div><b>🛒 Giỏ hàng đang chọn</b> · ${r.cart.count} món${cartLines(r.cart)}<b>${money(r.cart.total)}</b></div><button type="button" class="cskh-btn" data-send-cart>Gửi</button></div>` : '')
        + r.list.map((o) => `<div class="cskh-pick"><div><b>${esc(o.code)}</b> · ${esc(o.date)}${o.status ? ' · ' + esc(o.status) : ''}<br><small class="cskh-2dong">${esc(o.summary)}</small> <b>${money(o.total)}</b></div><button type="button" class="cskh-btn" data-send-order="${esc(o.code)}">Gửi</button></div>`).join('')
        + (!r.cart && !r.list.length ? '<p>Giỏ hàng đang trống và chưa thấy đơn đã đặt trên máy này.</p>' : '')
        + `<form class="cskh-tra-don" id="cskhTraDon"><small>Tìm đơn khác đã đặt</small><input class="cskh-input" name="code" placeholder="Mã đơn (DH…)" aria-label="Mã đơn" required><input class="cskh-input" name="phone" type="tel" inputmode="tel" placeholder="SĐT đặt hàng" aria-label="Số điện thoại đặt hàng" required><button type="submit" class="cskh-btn">Tìm</button><small id="cskhDonLoi" role="alert"></small></form>`; }
    catch (e) { const er = extra && document.getElementById('cskhDonLoi'); if (er) er.textContent = e.message; else box.innerHTML = `<p>${esc(e.message)}</p>`; }
  }

  function setOpen(v) {
    open = v; const w = document.getElementById('cskhChat'); w.classList.toggle('is-open', v);
    document.getElementById('cskhChatFab').setAttribute('aria-expanded', String(v));
    if (v) { unread = 0; renderBadge(); renderMsgs(); poll(); if (s && lastId) post('/chat/read', { s, upTo: lastId }).catch(() => {}); setTimeout(() => document.getElementById('cskhChatText')?.focus(), 120); }
    else { picker = ''; document.getElementById('cskhChatPicker').hidden = true; document.getElementById('cskhChatFab').focus(); }
    loop();
  }

  function build() {
    const w = document.createElement('div'); w.id = 'cskhChat'; w.className = 'cskh-chat';
    const shop = cfg ? cfg.shopName : 'shop';
    w.innerHTML = `<button type="button" class="cskh-chat__fab" id="cskhChatFab" aria-expanded="false" aria-controls="cskhChatPanel">${ICON_CHAT}<span class="cskh-chat__fab-txt">Chat với shop</span><span class="cskh-sr">Chat với ${esc(shop)}</span><b class="cskh-chat__badge" id="cskhChatBadge" hidden>0</b></button>
      <section class="cskh-chat__panel" id="cskhChatPanel" role="dialog" aria-label="Chat với ${esc(shop)}">
        <header class="cskh-chat__head"><div><b>${esc(shop)}</b><small><i class="cskh-chat__dot"></i><span id="cskhChatSub">Thường trả lời trong vài phút</span></small></div><button type="button" class="cskh-icon-btn" data-chat-close aria-label="Thu nhỏ khung chat">×</button></header>
        <div class="cskh-chat__msgs" id="cskhChatMsgs" aria-live="polite"></div>
        <div class="cskh-chat__picker" id="cskhChatPicker" hidden></div>
        <div class="cskh-chat__pin" id="cskhChatPin" hidden></div>
        <div class="cskh-chat__tools">${cfg && cfg.chat.uploads ? `<button type="button" data-chat-file>${ICON_IMG}Ảnh${cfg.chat.video ? '/video' : ''}</button>` : ''}<button type="button" data-pick="product">${ICON_BAG}Sản phẩm</button>${cfg && cfg.chat.orders ? `<button type="button" data-pick="order">${ICON_BOX}Đơn hàng</button>` : ''}<input type="file" id="cskhChatFile" accept="image/*${cfg && cfg.chat.video ? ',video/*' : ''}" multiple hidden></div>
        <form class="cskh-chat__form" id="cskhChatForm" autocomplete="off"><label class="cskh-sr" for="cskhChatText">Nhập tin nhắn</label><textarea class="cskh-input" id="cskhChatText" rows="1" maxlength="${cfg ? cfg.chat.maxChars : 1000}" placeholder="Nhập tin nhắn…"></textarea><button type="submit" class="cskh-chat__send" aria-label="Gửi">${ICON_SEND}</button></form>
        <div class="cskh-chat__foot">Cần gấp? ${cfg && cfg.hotline ? `<a href="tel:${esc(cfg.hotline.replace(/\s/g, ''))}">Gọi ${esc(cfg.hotline)}</a> · ` : ''}${cfg && cfg.zaloLink ? `<a href="${esc(cfg.zaloLink)}" target="_blank" rel="noopener">Nhắn Zalo</a> · ` : ''}<button type="button" data-cskh-goi-lai>Gọi lại cho tôi</button></div>
      </section>`;
    document.body.appendChild(w);
    document.getElementById('cskhChatFab').addEventListener('click', () => setOpen(true));
    w.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('[data-chat-close]')) return setOpen(false);
      if (t.closest('[data-chat-file]')) return document.getElementById('cskhChatFile').click();
      const pk = t.closest('[data-pick]'); if (pk) return showPicker(pk.dataset.pick);
      if (t.closest('[data-pin-close]')) return setPin(null);
      if (t.closest('[data-pin-send]')) { if (!sending) send({ text: 'Shop tư vấn giúp mình sản phẩm này với ạ', attach: pinAttach() }); return; }
      if (t.closest('[data-pick-close]')) { picker = ''; document.getElementById('cskhChatPicker').hidden = true; return; }
      const sp = t.closest('[data-send-product]'); if (sp) { picker = ''; document.getElementById('cskhChatPicker').hidden = true; return send({ attach: { type: 'product', id: sp.dataset.sendProduct } }); }
      const so = t.closest('[data-send-order]'); if (so) { picker = ''; document.getElementById('cskhChatPicker').hidden = true; return send({ text: 'Shop hỗ trợ giúp mình đơn này với ạ', attach: { type: 'order', code: so.dataset.sendOrder, phone: ([found, ...readLs('don_da_dat')].find((x) => x && x.code === so.dataset.sendOrder) || {}).phone } }); }
      if (t.closest('[data-send-cart]')) { picker = ''; document.getElementById('cskhChatPicker').hidden = true; return send({ text: 'Shop tư vấn giúp mình giỏ hàng này với ạ', attach: { type: 'cart', items: readLs('cart'), coupon: store.get('coupon') } }); }
      const tp = t.closest('[data-topic]'); if (tp) { const q = cfg.chat.quickTopics.find((x) => x[0] === tp.dataset.topic); if (q && q[0] === 'don-hang') return showPicker('order'); return send({ topic: tp.dataset.topic }, { text: q ? q[1] : '' }); }
    });
    w.addEventListener('submit', (e) => { if (e.target.id !== 'cskhTraDon') return; e.preventDefault(); const f = e.target; listOrders({ code: f.code.value.trim().toUpperCase(), phone: f.phone.value.trim() }); });
    w.addEventListener('keydown', (e) => { if (e.key === 'Escape' && open) setOpen(false); });
    document.getElementById('cskhChatFile').addEventListener('change', (e) => { const f = [...e.target.files]; e.target.value = ''; sendFiles(f); });
    const o = document.getElementById('cskhChatText');
    const grow = () => { o.style.height = 'auto'; o.style.height = Math.min(120, o.scrollHeight) + 'px'; };
    o.addEventListener('input', grow);
    o.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); document.getElementById('cskhChatForm').requestSubmit(); } });
    o.addEventListener('paste', (e) => { const f = [...((e.clipboardData || {}).files || [])]; if (f.length && cfg?.chat.uploads) { e.preventDefault(); sendFiles(f); } });
    document.getElementById('cskhChatForm').addEventListener('submit', (e) => { e.preventDefault(); const v = o.value.trim(); if (!v) return; if (sending) return; o.value = ''; grow(); const a = pinAttach(); send(a ? { text: v, attach: a } : { text: v }, { text: v }); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { poll(); loop(); } else clearTimeout(timer); });
    document.addEventListener('click', (e) => {
      const n = e.target.closest('[data-cskh-chat]'); if (!n) return; e.preventDefault(); setOpen(true);
      const d = n.dataset;
      if (d.cskhDon) { // nút ở đơn hàng: gửi luôn đơn vào khung chat (vừa gửi đơn này rồi thì chỉ mở khung)
        const cuoi = msgs.filter((m) => m.from === 'customer').pop();
        if (!sending && !(cuoi && cuoi.attach && cuoi.attach.code === d.cskhDon)) send({ text: 'Shop hỗ trợ giúp mình đơn này với ạ', attach: { type: 'order', code: d.cskhDon, phone: d.cskhPhone } });
      }
      if (d.cskhSp) setPin({ id: d.cskhSp, v: Number(d.cskhV) || 0, name: d.cskhTen, price: d.cskhGia, img: d.cskhAnh });
      const pre = n.dataset.cskhChatText; if (pre) { o.value = pre; grow(); }
    });
    renderMsgs(); poll().then(loop);
  }

  const boot = async () => { try { cfg = await api('/config'); } catch { cfg = null; } build(); if (cfg) setDot(cfg.inHours); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  window.PolomeChat = { open: () => setOpen(true) };
})();
