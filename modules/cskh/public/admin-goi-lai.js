/* Quản trị › Yêu cầu gọi lại: danh sách SĐT khách để lại, đổi trạng thái (Mới / Đã gọi / Không nghe máy / Xong / Rác), ghi chú. */
(() => {
  'use strict';
  const { esc, when } = window.CA;
  let el = null, tab = 'new', data = null;

  async function load() {
    try { data = await CA.api('/callbacks'); } catch (e) { el.innerHTML = `<div class="ca-card ca-empty">${esc(e.message)}</div>`; return; }
    render();
  }
  function render() {
    const L = data.labels; const list = data.list.filter((x) => tab === 'all' || x.status === tab);
    el.innerHTML = `<div class="ca-card"><h1 style="margin:0 0 4px;font-size:22px">Yêu cầu gọi lại</h1>
      <p class="ca-muted ca-small" style="margin:0">Khách bấm "Gọi lại cho tôi" và để lại số. Gọi trong giờ làm việc; ngoài giờ gọi vào sáng hôm sau. Cùng một số gửi lại khi yêu cầu cũ chưa xử lý sẽ không tạo dòng mới (cột "Gửi lại").</p></div>
      <div class="ca-filter" role="group" aria-label="Lọc theo trạng thái">${['new', 'no_answer', 'called', 'done', 'spam', 'all'].map((k) => `<button type="button" data-f="${k}" aria-pressed="${tab === k}">${k === 'all' ? 'Tất cả' : esc(L[k])} (${data.counts[k] || 0})</button>`).join('')}</div>
      ${list.length ? `<table class="ca-table"><thead><tr><th>Lúc gửi</th><th>Số điện thoại</th><th>Sản phẩm / trang</th><th>Trạng thái</th><th>Ghi chú</th></tr></thead><tbody>
      ${list.map((x) => `<tr data-id="${esc(x.id)}"><td>${when(x.createdAt)}${x.repeat ? `<br><span class="ca-tag ca-tag--wait">Gửi lại ${x.repeat} lần</span>` : ''}</td>
        <td><a href="tel:${esc(x.phone)}"><b>${esc(x.phone)}</b></a>${x.userId ? '<br><span class="ca-muted ca-small">có tài khoản</span>' : ''}</td>
        <td>${esc(x.productName || '–')}${x.page ? `<br><a class="ca-small" href="${esc(x.page)}" target="_blank" rel="noopener">${esc(x.page)}</a>` : ''}</td>
        <td><select class="ca-input" aria-label="Trạng thái" data-st>${Object.keys(L).map((k) => `<option value="${k}" ${k === x.status ? 'selected' : ''}>${esc(L[k])}</option>`).join('')}</select>${x.handledBy ? `<br><span class="ca-muted ca-small">${esc(x.handledBy)} · ${when(x.updatedAt)}</span>` : ''}</td>
        <td><textarea class="ca-input" rows="2" maxlength="500" aria-label="Ghi chú" data-note>${esc(x.note)}</textarea><button type="button" class="ca-btn ca-btn--ghost" data-save style="margin-top:6px">Lưu ghi chú</button></td></tr>`).join('')}</tbody></table>`
      : `<div class="ca-card ca-empty">${tab === 'new' ? 'Không có yêu cầu mới.' : 'Chưa có yêu cầu trong mục này.'}</div>`}`;
  }
  async function save(tr, body) {
    try { const r = await CA.post('/callbacks/' + encodeURIComponent(tr.dataset.id), body); const i = data.list.findIndex((x) => x.id === r.item.id);
      if (i > -1) { const old = data.list[i].status; data.list[i] = r.item; if (old !== r.item.status) { data.counts[old]--; data.counts[r.item.status] = (data.counts[r.item.status] || 0) + 1; } }
      CA.toast('Đã lưu'); render(); CA.refreshSummary().catch(() => {}); }
    catch (e) { CA.toast(e.message, true); }
  }
  CA.register('goi-lai', (body) => {
    el = body; el.innerHTML = '<p class="ca-muted">Đang tải…</p>';
    el.addEventListener('click', (e) => {
      const f = e.target.closest('[data-f]'); if (f) { tab = f.dataset.f; render(); return; }
      if (e.target.closest('[data-save]')) { const tr = e.target.closest('tr'); save(tr, { note: tr.querySelector('[data-note]').value }); }
    });
    el.addEventListener('change', (e) => { if (e.target.matches('[data-st]')) save(e.target.closest('tr'), { status: e.target.value }); });
    load();
    setInterval(() => { if (!document.hidden && !el.contains(document.activeElement)) load(); }, 30000);
  });
})();
