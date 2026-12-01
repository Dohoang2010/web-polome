/* Quản trị › Đánh giá sản phẩm: duyệt (cho hiện), ẩn, trả lời. Khách đã mua thì bài hiện ngay; chưa mua thì chờ duyệt. */
(() => {
  'use strict';
  const { esc, when } = window.CA;
  const TT = { pending: ['Chờ duyệt', 'ca-tag--wait'], approved: ['Đang hiện', 'ca-tag--ok'], hidden: ['Đã ẩn', 'ca-tag--off'] };
  let el = null, tab = 'pending', data = null;

  async function load() {
    try { data = await CA.api('/reviews'); } catch (e) { el.innerHTML = `<div class="ca-card ca-empty">${esc(e.message)}</div>`; return; }
    render();
  }
  function render() {
    const c = data.counts; const list = data.list.filter((r) => tab === 'all' || r.status === tab);
    el.innerHTML = `<div class="ca-card"><h1 style="margin:0 0 4px;font-size:22px">Đánh giá sản phẩm</h1>
      <p class="ca-muted ca-small" style="margin:0">Khách đã mua sản phẩm thì đánh giá hiện ngay (nhãn "Đã mua hàng"); khách chưa mua cần duyệt. Điểm trên trang sản phẩm và trên Google chỉ tính bài đang hiện.</p></div>
      <div class="ca-filter" role="group" aria-label="Lọc theo trạng thái">${[['pending', 'Chờ duyệt'], ['approved', 'Đang hiện'], ['hidden', 'Đã ẩn'], ['all', 'Tất cả']].map(([k, t]) => `<button type="button" data-f="${k}" aria-pressed="${tab === k}">${t} (${k === 'all' ? c.all : c[k] || 0})</button>`).join('')}</div>
      ${list.length ? list.map((r) => { const [tt, cls] = TT[r.status] || [r.status, '']; return `<article class="ca-card ca-rv" data-id="${esc(r.id)}">
        <div class="ca-rv__head"><b>${esc(r.productName || r.productId)}</b><span class="ca-stars" aria-label="${r.stars} sao">${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)}</span>
          <span class="ca-muted ca-small">${esc(r.name)} · ${esc(r.phone)} · ${when(r.updatedAt)}</span><span class="grow"></span>
          <span class="ca-tag ${r.verified ? 'ca-tag--ok' : 'ca-tag--wait'}">${r.verified ? 'Đã mua hàng' : 'Chưa thấy đơn mua'}</span> <span class="ca-tag ${cls}">${tt}</span></div>
        <p>${esc(r.text)}</p>
        ${r.photos.length ? `<div class="ca-rv__photos">${r.photos.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Ảnh khách gửi"></a>`).join('')}</div>` : ''}
        <div class="ca-rv__reply"><label class="ca-small" for="rp-${esc(r.id)}">Trả lời của shop (hiện dưới đánh giá)</label><textarea class="ca-input" id="rp-${esc(r.id)}" rows="2" maxlength="1000">${esc(r.reply)}</textarea>
          <div class="ca-rv__actions">${r.status !== 'approved' ? '<button type="button" class="ca-btn" data-act="approve">Cho hiện</button>' : ''}${r.status !== 'hidden' ? '<button type="button" class="ca-btn ca-btn--ghost" data-act="hide">Ẩn</button>' : ''}<button type="button" class="ca-btn ca-btn--ghost" data-act="reply">Lưu trả lời</button></div></div>
      </article>`; }).join('') : `<div class="ca-card ca-empty">${tab === 'pending' ? 'Không có đánh giá nào chờ duyệt.' : 'Chưa có đánh giá trong mục này.'}</div>`}`;
  }
  async function act(card, action) {
    const id = card.dataset.id; const body = action === 'reply' ? { reply: card.querySelector('textarea').value } : { action };
    card.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try { const r = await CA.post('/reviews/' + encodeURIComponent(id), body); const i = data.list.findIndex((x) => x.id === id);
      if (i > -1) { const old = data.list[i].status; data.list[i] = r.review; if (old !== r.review.status) { data.counts[old]--; data.counts[r.review.status] = (data.counts[r.review.status] || 0) + 1; } }
      CA.toast(action === 'reply' ? 'Đã lưu trả lời' : action === 'approve' ? 'Đánh giá đã hiện trên web' : 'Đã ẩn đánh giá'); render(); CA.refreshSummary().catch(() => {}); }
    catch (e) { CA.toast(e.message, true); card.querySelectorAll('button').forEach((b) => { b.disabled = false; }); }
  }
  CA.register('danh-gia', (body) => {
    el = body; el.innerHTML = '<p class="ca-muted">Đang tải đánh giá…</p>';
    el.addEventListener('click', (e) => {
      const f = e.target.closest('[data-f]'); if (f) { tab = f.dataset.f; render(); return; }
      const a = e.target.closest('[data-act]'); if (a) act(a.closest('[data-id]'), a.dataset.act);
    });
    load();
  });
})();
