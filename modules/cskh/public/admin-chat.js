/* Quản trị › Chat với khách: danh sách cuộc chat (tự cập nhật 8 giây/lần), nội dung + trả lời, câu mẫu, gửi / mời đặt sản phẩm. */
(() => {
  'use strict';
  const { esc, when, money } = window.CA;
  let el = null, list = [], cur = '', msgs = [], lastId = 0, timer = 0, picking = false, conv = null;

  function attach(a) {
    if (!a) return '';
    if (a.type === 'image') return `<a class="ca-att" href="${esc(a.url)}" target="_blank" rel="noopener"><img src="${esc(a.url)}" alt="Ảnh trong chat"></a>`;
    if (a.type === 'video') return `<span class="ca-att"><video src="${esc(a.url)}" controls preload="metadata" playsinline></video><a href="${esc(a.url)}" target="_blank" rel="noopener">Mở video ↗</a></span>`;
    if (a.type === 'product') return `<div class="ca-att-card"><b>${esc(a.name)}</b> · ${money(a.price)}${a.invite ? ' · <i>đã mời đặt hàng</i>' : ''} <a href="${esc(a.url)}" target="_blank" rel="noopener">Xem ↗</a></div>`;
    if (a.type === 'cart') return `<div class="ca-att-card"><b>🛒 Giỏ hàng của khách · ${a.count} món</b>${a.lines.map((l) => `<br>${esc(l.name)}${l.variant ? ` – ${esc(l.variant)}` : ''} <b>x${l.qty}</b> · ${money(l.price * l.qty)}`).join('')}<br>${a.discount ? `Giảm ${money(a.discount)} · ` : ''}<b>Tạm tính ${money(a.total)}</b> (chưa gồm ship)</div>`;
    if (a.type === 'order') return `<div class="ca-att-card"><b>Đơn ${esc(a.code)}</b> · ${esc(a.date)} · ${esc(a.status)}<br>${esc(a.summary)} · <b>${money(a.total)}</b></div>`;
    return '';
  }
  function frame() {
    const tpl = (CA.info() && CA.info().templates) || [];
    el.innerHTML = `<div class="ca-chat" id="caChat"><div class="ca-chat__list" id="caConvs" aria-label="Danh sách cuộc chat"><p class="ca-muted" style="padding:12px">Đang tải…</p></div>
      <section class="ca-chat__pane" aria-label="Nội dung cuộc chat"><div class="ca-chat__head" id="caHead"><span class="ca-muted">Chọn một cuộc chat bên trái</span></div>
        <div class="ca-chat__msgs" id="caMsgs" aria-live="polite"></div>
        <div class="ca-chat__pick" id="caPick" hidden></div>
        <div class="ca-chat__tpl">${tpl.map((t, i) => `<button type="button" data-tpl="${i}" title="${esc(t)}">${esc(t)}</button>`).join('')}</div>
        <form class="ca-chat__form" id="caForm"><button type="button" class="ca-btn ca-btn--ghost" id="caPickBtn">Sản phẩm</button><button type="button" class="ca-btn ca-btn--ghost" id="caFileBtn" title="Gửi ảnh / video (dán Ctrl+V cũng được)" disabled>Ảnh/video</button><input type="file" id="caFile" accept="image/*,video/*" multiple hidden><textarea class="ca-input" id="caText" aria-label="Câu trả lời" rows="2" maxlength="2000" placeholder="Nhập câu trả lời… (Enter để gửi, Shift+Enter xuống dòng)" disabled></textarea><button class="ca-btn" type="submit" id="caSend" disabled>Gửi</button></form>
        <p class="ca-muted ca-small" style="margin:0 12px 10px">Khách nhận tin trong khung chat trên web sau vài giây.</p></section></div>`;
  }
  function renderList() {
    const b = document.getElementById('caConvs'); if (!b) return;
    b.innerHTML = list.length ? list.map((c) => `<button type="button" class="ca-conv" data-conv="${esc(c.id)}" aria-current="${c.id === cur}">
      <span class="ca-ava" aria-hidden="true">${esc((c.name || 'K').trim().slice(0, 1).toUpperCase())}</span>
      <span class="ca-conv__mid"><b>${esc(c.name || 'Khách chưa đăng nhập')}${c.phone ? ` · ${esc(c.phone)}` : ''}</b><small>${c.lastFrom === 'shop' ? 'Bạn: ' : ''}${esc(c.lastText)}</small></span>
      <span class="ca-conv__end"><span>${when(c.lastAt)}</span>${c.unread ? `<b class="ca-badge">${c.unread}</b>` : ''}</span></button>`).join('')
      : '<p class="ca-empty">Chưa có cuộc chat nào. Khi khách nhắn ở góc phải website, tin sẽ hiện ở đây.</p>';
  }
  function renderMsgs() {
    const b = document.getElementById('caMsgs'); if (!b) return;
    b.innerHTML = msgs.map((m) => `<div class="ca-m ca-m--${m.from === 'customer' ? 'kh' : esc(m.from)}">${attach(m.attach)}${m.text ? `<div class="ca-m__b">${esc(m.text)}</div>` : ''}<small>${m.from === 'shop' ? esc(m.staff || 'Nhân viên') + ' · ' : m.from === 'auto' || m.from === 'system' ? 'Tự động · ' : ''}${when(m.at)}</small></div>`).join('');
    b.scrollTop = b.scrollHeight;
  }
  function renderHead() {
    const h = document.getElementById('caHead'); if (!h || !conv) return;
    h.innerHTML = `<button type="button" class="ca-btn ca-btn--ghost ca-back" data-back>← Danh sách</button><b>${esc(conv.name || 'Khách chưa đăng nhập')}</b>${conv.phone ? ` · <a href="tel:${esc(conv.phone)}">${esc(conv.phone)}</a>` : ''}${conv.page ? ` <span class="ca-muted ca-small">· đang xem <a href="${esc(conv.page)}" target="_blank" rel="noopener">${esc(conv.page)}</a></span>` : ''}`;
  }
  async function loadList() {
    try { const r = await CA.api('/chats'); list = r.list; renderList(); } catch (e) { CA.toast(e.message, true); }
  }
  async function loadMsgs(reset) {
    if (!cur) return;
    try {
      const r = await CA.api(`/chats/${encodeURIComponent(cur)}?after=${reset ? 0 : lastId}`);
      if (reset) { msgs = []; conv = r.conversation; renderHead(); }
      if (r.messages.length || reset) { const have = new Set(msgs.map((m) => m.id)); r.messages.forEach((m) => { if (!have.has(m.id)) msgs.push(m); lastId = Math.max(lastId, m.id); }); renderMsgs(); }
      const c = list.find((x) => x.id === cur); if (c && c.unread) { c.unread = 0; renderList(); }
    } catch (e) { CA.toast(e.message, true); }
  }
  function loop() { clearTimeout(timer); timer = setTimeout(async () => { if (!document.hidden) { await loadList(); await loadMsgs(false); CA.refreshSummary().catch(() => {}); } loop(); }, ((CA.info() && CA.info().adminPollSec) || 8) * 1000); }
  function choose(id) {
    cur = id; lastId = 0; msgs = []; history.replaceState(null, '', '/admin/chat#' + id);
    document.getElementById('caChat').classList.add('has-open');
    document.getElementById('caText').disabled = false; document.getElementById('caSend').disabled = false; document.getElementById('caFileBtn').disabled = false;
    renderList(); loadMsgs(true).then(() => CA.refreshSummary().catch(() => {}));
  }
  async function reply(text, att) {
    if (!cur || (!text.trim() && !att)) return;
    const btn = document.getElementById('caSend'); btn.disabled = true;
    try { const r = await CA.post(`/chats/${encodeURIComponent(cur)}/reply`, { text, attach: att || null }); msgs.push(r.message); lastId = Math.max(lastId, r.message.id); renderMsgs(); loadList(); }
    catch (e) { CA.toast(e.message, true); } finally { btn.disabled = false; }
  }
  /* Ảnh chụp điện thoại thu về 1600px JPG trước khi gửi; video gửi nguyên (tối đa 25MB) */
  async function nen(f) {
    if (/^video\//.test(f.type) || f.type === 'image/gif' || (f.size < 1.5 * 1048576 && /^image\/(jpeg|png|webp)$/.test(f.type))) return f;
    try { const bm = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(bm.width, bm.height)), c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bm, 0, 0, c.width, c.height); return await new Promise((ok) => c.toBlob((b) => ok(b || f), 'image/jpeg', 0.85)); } catch { return f; }
  }
  async function sendFiles(list) {
    const id = cur, fs = [...list].slice(0, 10), btn = document.getElementById('caFileBtn'); if (!id || !fs.length || btn.disabled) return;
    if (list.length > 10) CA.toast('Mỗi lần gửi tối đa 10 tệp, đã lấy 10 tệp đầu', true);
    btn.disabled = true;
    try {
      for (let i = 0; i < fs.length; i++) {
        btn.textContent = `Đang gửi ${i + 1}/${fs.length}`;
        if (/^video\//.test(fs[i].type) && fs[i].size > 25 * 1048576) throw new Error(`Video "${fs[i].name}" quá 25MB`);
        const up = await CA.api(`/chats/${encodeURIComponent(id)}/upload`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: await nen(fs[i]) });
        const r = await CA.post(`/chats/${encodeURIComponent(id)}/reply`, { attach: { type: up.kind, uploadId: up.id } });
        if (cur === id && !msgs.some((m) => m.id === r.message.id)) { msgs.push(r.message); lastId = Math.max(lastId, r.message.id); renderMsgs(); }
      }
    } catch (e) { CA.toast(e.message, true); } finally { btn.disabled = false; btn.textContent = 'Ảnh/video'; loadList(); }
  }
  async function pick(q) {
    const p = document.getElementById('caPick'); p.hidden = !picking; if (!picking) return;
    if (!p.querySelector('input')) p.innerHTML = '<input class="ca-input" type="search" id="caPickQ" placeholder="Tìm sản phẩm" aria-label="Tìm sản phẩm"><div id="caPickList"></div>';
    try { const r = await CA.api('/products?q=' + encodeURIComponent(q || ''));
      document.getElementById('caPickList').innerHTML = r.list.map((x) => `<div class="ca-pick">${x.image ? `<img src="${esc(x.image)}" alt="">` : ''}<div><b>${esc(x.name)}</b> · ${money(x.price)}</div><button type="button" class="ca-btn ca-btn--ghost" data-sp="${esc(x.id)}" data-invite="1">Mời đặt hàng</button><button type="button" class="ca-btn" data-sp="${esc(x.id)}">Gửi</button></div>`).join('') || '<p class="ca-muted">Không tìm thấy</p>'; }
    catch (e) { CA.toast(e.message, true); }
  }

  CA.register('chat', (body) => {
    el = body; frame(); loadList().then(() => { const h = decodeURIComponent(location.hash.slice(1)); if (h) choose(h); }); loop();
    el.addEventListener('click', (e) => {
      const t = e.target;
      const c = t.closest('[data-conv]'); if (c) return choose(c.dataset.conv);
      if (t.closest('[data-back]')) { document.getElementById('caChat').classList.remove('has-open'); return; }
      const tp = t.closest('[data-tpl]'); if (tp) { const x = document.getElementById('caText'); x.value = CA.info().templates[Number(tp.dataset.tpl)]; x.focus(); return; }
      if (t.id === 'caFileBtn') { document.getElementById('caFile').click(); return; }
      if (t.id === 'caPickBtn') { picking = !picking; pick(''); return; }
      const sp = t.closest('[data-sp]'); if (sp) { picking = false; document.getElementById('caPick').hidden = true;
        return reply(sp.dataset.invite ? 'Dạ bạn tham khảo sản phẩm này nhé, bấm "Đặt hàng ngay" để đặt nhanh ạ.' : '', { type: 'product', id: sp.dataset.sp, invite: !!sp.dataset.invite }); }
    });
    el.addEventListener('change', (e) => { if (e.target.id !== 'caFile') return; const f = [...e.target.files]; e.target.value = ''; sendFiles(f); });
    el.addEventListener('paste', (e) => { const f = [...((e.clipboardData || {}).files || [])]; if (e.target.id === 'caText' && f.length) { e.preventDefault(); sendFiles(f); } });
    el.addEventListener('input', (e) => { if (e.target.id === 'caPickQ') pick(e.target.value); });
    el.addEventListener('submit', (e) => { if (e.target.id !== 'caForm') return; e.preventDefault(); const x = document.getElementById('caText'); const v = x.value; x.value = ''; reply(v); });
    el.addEventListener('keydown', (e) => { if (e.target.id === 'caText' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); document.getElementById('caForm').requestSubmit(); } });
  });
})();
