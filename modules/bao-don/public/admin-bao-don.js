// Trang quản trị "Báo đơn mới". Chỉ gọi /api/bao-don/admin/* (máy chủ kiểm quyền). Không bao giờ nhận token từ máy chủ.
(() => {
  const API = '/api/bao-don/admin';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CH_LABEL = { zalo: 'Zalo', telegram: 'Telegram', email: 'Email', host: 'Polome' };
  const ENV = { zalo: ['POLOME_BD_ZALO_BOT_CHAT_ID', 'POLOME_CSKH_ZALO_BOT_CHAT_ID'], telegram: ['POLOME_BD_TELEGRAM_CHAT_ID', 'POLOME_CSKH_TELEGRAM_CHAT_ID'] };
  let S = null;   // trạng thái từ máy chủ
  let dirty = false;   // đang sửa cài đặt chưa lưu → không vẽ lại form khi tự tải lại

  const time = (t) => (t ? new Date(t).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '');
  function say(text, bad) { const m = $('#msg'); m.textContent = text; m.className = 'msg' + (bad ? ' err' : ''); m.hidden = !text; if (text) m.scrollIntoView({ block: 'nearest' }); }

  async function call(method, path, body) {
    try {
      const r = await fetch(API + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
      if (r.status === 403) { say('Phiên quản trị đã hết hạn hoặc bạn không có quyền. Đăng nhập lại.', true); return { ok: false }; }
      return await r.json();
    } catch { say('Mất kết nối tới máy chủ. Thử lại.', true); return { ok: false }; }
  }
  async function busy(btn, fn) { btn.disabled = true; try { return await fn(); } finally { btn.disabled = false; } }

  function statusPill(c) {
    if (!c.configured) return '<span class="pill warn">Chưa cài</span>';
    if (!c.enabled) return '<span class="pill">Đang tắt</span>';
    if (c.pausedUntil > S.now) return `<span class="pill warn">Bot bắt chờ tới ${esc(time(c.pausedUntil))}</span>`;
    if (c.last && !c.last.ok) return '<span class="pill bad">Lần gần nhất lỗi</span>';
    return '<span class="pill ok">Đang chạy</span>';
  }
  function channelCard(c) {
    const lines = [];
    if (c.source) lines.push(`Khoá: ${esc(c.source)}`);
    if (c.chatIdHint) lines.push(`Gửi vào cuộc trò chuyện ${esc(c.chatIdHint)}`);
    if ((c.key === 'zalo' || c.key === 'telegram') && !c.configured) lines.push(c.hasToken ? 'Đã có token, còn thiếu chat id: nhắn cho bot 1 tin rồi bấm "Lấy mã chat".' : 'Chưa có token bot trong biến môi trường (xem hướng dẫn trong CLAUDE.md mục 5).');
    if (c.key === 'email' && !c.configured) lines.push('Cần email nhận (POLOME_BD_NOTIFY_EMAIL) và Polome đã gửi được email.');
    if (c.key === 'host' && !c.configured) lines.push('Tuỳ chọn: Polome chưa nối hook notifyShop (chuông báo trong trang quản trị).');
    if (c.last) lines.push(`Lần gần nhất ${esc(time(c.last.at))}: ${c.last.ok ? 'gửi được' : esc(c.last.error || 'lỗi')}`);
    const chatBtn = c.key === 'zalo' || c.key === 'telegram' ? `<button type="button" class="btn ghost" data-chatid="${c.key}" ${c.hasToken ? '' : 'disabled'}>Lấy mã chat</button>` : '';
    const phone = c.key === 'host' ? '' : `<label class="switch">SĐT khách <select data-phone="${c.key}" aria-label="Cách hiện số điện thoại trên ${esc(c.label)}">
        <option value="full" ${c.phoneMode === 'full' ? 'selected' : ''}>hiện đủ</option><option value="masked" ${c.phoneMode === 'masked' ? 'selected' : ''}>che bớt (09****78)</option></select></label>`;
    return `<div class="card"><h3>${esc(c.label)} ${statusPill(c)}</h3>${lines.map((l) => `<p>${l}</p>`).join('')}
      <div class="row-actions"><label class="switch"><input type="checkbox" data-enable="${c.key}" ${c.enabled ? 'checked' : ''}> Bật</label>${phone}</div>
      <div class="row-actions"><button type="button" class="btn" data-test="${c.key}" ${c.configured ? '' : 'disabled'}>Gửi thử</button>${chatBtn}</div></div>`;
  }
  function jobItem(j, actions) {
    const what = j.kind === 'order' ? 'Đơn' : j.kind === 'status' ? 'Trạng thái' : j.kind === 'daily' ? 'Tổng kết' : j.kind;
    const btns = actions ? `<div class="row-actions"><button type="button" class="btn" data-retry="${j.id}">Thử lại</button><button type="button" class="btn ghost" data-del="${j.id}">Xoá</button></div>` : '';
    return `<li><strong>${esc(j.title)}</strong>
      <div class="meta">${esc(CH_LABEL[j.channel] || j.channel)} · ${esc(what)} · tạo ${esc(time(j.createdAt))}${j.attempts ? ' · đã thử ' + j.attempts + ' lần' : ''}${j.status === 'pending' && j.attempts ? ' · lần tới ' + esc(time(j.nextAt)) : ''}${j.sentAt ? ' · gửi ' + esc(time(j.sentAt)) : ''}</div>
      ${j.lastError ? `<div class="err">${esc(j.lastError)}</div>` : ''}
      <details><summary>Xem nội dung</summary><pre>${esc(j.text)}</pre></details>${btns}</li>`;
  }
  const list = (sel, arr, actions, empty) => { $(sel).innerHTML = arr.length ? arr.map((j) => jobItem(j, actions)).join('') : `<li class="empty">${empty}</li>`; };

  function renderSettings() {
    const st = S.settings;
    $('#types').innerHTML = Object.entries(S.typeLabels).map(([k, v]) => `<label class="check"><input type="checkbox" name="type" value="${esc(k)}" ${st.notifyTypes[k] ? 'checked' : ''}> ${esc(v)}</label>`).join('');
    const codes = [...new Set([...Object.keys(S.statusLabels), ...st.statusNotify])];
    $('#statuses').innerHTML = codes.map((k) => `<label class="check"><input type="checkbox" name="status" value="${esc(k)}" ${st.statusNotify.includes(k) ? 'checked' : ''}> ${esc(S.statusLabels[k] || k)}</label>`).join('');
    $('#dailyHour').innerHTML = Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${h === st.daily.hour ? 'selected' : ''}>${h}:00</option>`).join('');
    $('#dailyOn').checked = st.daily.enabled; $('#dailySkip').checked = st.daily.skipIfEmpty;
    $('#dailyInfo').textContent = S.daily.lastSent ? `Lần gửi tổng kết gần nhất: ngày ${S.daily.lastSent.split('-').reverse().join('/')}.` : 'Chưa gửi tổng kết lần nào.';
  }

  async function load() {
    const r = await call('GET', '/state'); if (!r.ok) return;
    S = r;
    $('#channels').innerHTML = S.channels.map(channelCard).join('');
    const c = S.counts;
    $('#counts').innerHTML = `<span class="pill">${c.pending || 0} đang chờ</span><span class="pill ${c.dead ? 'bad' : ''}">${c.dead || 0} tin lỗi</span><span class="pill ok">${c.sent || 0} đã gửi (7 ngày)</span>`;
    $('#retryAll').hidden = !S.dead.length;
    list('#dead', S.dead, true, 'Không có tin lỗi.');
    list('#pending', S.pending, false, 'Không có tin nào đang chờ.');
    list('#sent', S.sent, false, 'Chưa gửi tin nào.');
    if (!dirty) renderSettings();
  }

  function collect() {
    const st = structuredClone(S.settings);
    for (const el of document.querySelectorAll('[data-enable]')) st.enabled[el.dataset.enable] = el.checked;
    for (const el of document.querySelectorAll('[data-phone]')) st.phoneMode[el.dataset.phone] = el.value;
    for (const el of document.querySelectorAll('input[name=type]')) st.notifyTypes[el.value] = el.checked;
    st.statusNotify = [...document.querySelectorAll('input[name=status]:checked')].map((el) => el.value);
    st.daily = { enabled: $('#dailyOn').checked, hour: Number($('#dailyHour').value), skipIfEmpty: $('#dailySkip').checked };
    return st;
  }
  async function save(note) { const r = await call('POST', '/settings', collect()); if (r.ok) { dirty = false; say(note || 'Đã lưu cài đặt.'); await load(); } else if (r.msg) say(r.msg, true); }

  function showChatIds(ch, r) {
    const p = $('#chatid'); p.hidden = false;
    const env = ENV[ch];
    p.innerHTML = r.ok && r.list && r.list.length
      ? `<h3>Mã cuộc trò chuyện ${esc(CH_LABEL[ch])}</h3><ul>${r.list.map((x) => `<li><code>${esc(x.id)}</code> ${x.name ? '(' + esc(x.name) + ')' : ''} <button type="button" class="btn ghost" data-copy="${esc(x.id)}">Chép</button></li>`).join('')}</ul>
         <p class="small">Gửi mã này cho người cài web (kênh riêng, không dán vào nhóm chung). Họ đặt vào <code>${env[0]}</code> – hoặc <code>${env[1]}</code> nếu dùng chung bot với gói Đánh giá – Chat – Gọi lại – rồi khởi động lại web.</p>`
      : `<p>${esc(r.msg || 'Không lấy được mã.')}</p>`;
    p.scrollIntoView({ block: 'nearest' });
  }

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.test) return busy(b, async () => { const r = await call('POST', '/test/' + b.dataset.test); say(r.msg || (r.ok ? 'Đã gửi.' : 'Gửi không được.'), !r.ok); await load(); });
    if (b.dataset.chatid) return busy(b, async () => { say('Đang hỏi bot… (tối đa vài giây)'); const r = await call('POST', '/chat-id/' + b.dataset.chatid); say(''); showChatIds(b.dataset.chatid, r); });
    if (b.dataset.copy) { try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Đã chép'; } catch { b.textContent = 'Chọn và chép tay'; } return; }
    if (b.dataset.retry) return busy(b, async () => { const r = await call('POST', `/jobs/${b.dataset.retry}/retry`); say(r.ok ? 'Đã đưa lại vào hàng đợi.' : r.msg, !r.ok); setTimeout(load, 1500); });
    if (b.dataset.del) { if (!confirm('Xoá tin lỗi này? Shop sẽ không nhận được tin này nữa.')) return; return busy(b, async () => { const r = await call('POST', `/jobs/${b.dataset.del}/delete`); say(r.ok ? 'Đã xoá.' : r.msg, !r.ok); await load(); }); }
    if (b.id === 'retryAll') return busy(b, async () => { const r = await call('POST', '/dead/retry-all'); say(r.ok ? `Đã đưa ${r.count} tin vào hàng đợi.` : r.msg, !r.ok); setTimeout(load, 1500); });
    if (b.id === 'dailyNow') return busy(b, async () => { const r = await call('POST', '/daily-now'); say(r.ok ? 'Đã xếp tin tổng kết vào hàng đợi.' : r.msg, !r.ok); setTimeout(load, 1500); });
    if (b.id === 'addStatus') {
      const v = $('#customStatus').value.trim().toLowerCase().replace(/\s+/g, '_');
      if (!v) return;
      S.settings = collect(); if (!S.settings.statusNotify.includes(v)) S.settings.statusNotify.push(v);
      $('#customStatus').value = ''; dirty = true; renderSettings();
    }
  });
  document.addEventListener('change', (e) => { if (e.target.matches('[data-enable],[data-phone]')) save('Đã lưu.'); });
  $('#settings').addEventListener('input', () => { dirty = true; });
  $('#settings').addEventListener('submit', (e) => { e.preventDefault(); save(); });
  load();
  setInterval(() => { if (!document.hidden) load(); }, 30000);
})();
