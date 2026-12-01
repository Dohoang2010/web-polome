/* Tab ẢNH BÌA – chép HCK "✨ Tự làm ảnh bìa": chọn ảnh sản phẩm → cách tách nền → xem trước → "Dùng ảnh này" mới lưu.
   Tách nền AI chỉ có khi máy chủ cài gói tuỳ chọn; không có thì dùng "Xoá nền trắng" / "Giữ nguyên nền". Không gọi dịch vụ trả phí. */
(() => {
  'use strict';
  const { $, esc } = ND;
  const st = { src: null, srcName: '', mediaId: '', title: '', productId: '', mode: '', color: '', job: null, result: null, poll: 0 };

  async function view(el) {
    const s = await ND.api('GET', '/cover'); if (!s.ok) { el.innerHTML = ND.warnBox([s.msg]); return; }
    const prods = await ND.loadProducts();
    if (!st.mode) st.mode = s.ai.ok ? 'ai' : 'white'; if (!st.color) st.color = s.brandColor;
    el.innerHTML = `<div class="card"><p>${s.ai.ok ? '✅ ' : 'ℹ️ '}${esc(s.ai.msg)}</p>${s.note ? `<p class="muted small">${esc(s.note)}</p>` : ''}
      <p class="muted small">Ảnh bìa: ảnh sản phẩm ở giữa nền màu Polome, tên sản phẩm phía dưới. <b>Không ghi giá</b> (giá đổi thì ảnh sai). Mỗi lần làm 1 ảnh; đang có ${s.queue.running ? 1 : 0} ảnh chạy, ${s.queue.waiting} ảnh chờ.</p></div>
      <div class="card"><h2>1. Ảnh sản phẩm</h2><div class="nd-act" style="align-items:center">
        <label class="btn">Chọn ảnh từ máy<input type="file" id="cvFile" accept="image/jpeg,image/png,image/webp" hidden></label><button class="btn" id="cvLib">Chọn trong thư viện</button>
        ${st.src ? `<img src="${esc(st.src)}" alt="" style="width:96px;height:96px;object-fit:contain;border:1px solid #eee;border-radius:8px"><span class="small muted">${esc(st.srcName)}</span>` : '<span class="muted small">Chưa chọn ảnh. Nên dùng ảnh chụp trên nền trắng.</span>'}</div>
      <h2>2. Tên in trên ảnh</h2><div class="row row-2"><label>Sản phẩm (tuỳ chọn – để gắn ảnh bìa vào sản phẩm)<select id="cvProd"><option value="">— không gắn —</option>${prods.map((p) => `<option value="${esc(p.id)}" ${String(p.id) === st.productId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
        <label>Tên trên ảnh <i>*</i><input id="cvTitle" maxlength="80" value="${esc(st.title)}"></label></div>
      <h2>3. Nền</h2><fieldset style="border:0;padding:0;margin:0">${Object.entries(s.modes).map(([k, v]) => `<label class="chk"><input type="radio" name="cvMode" value="${k}" ${st.mode === k ? 'checked' : ''} ${k === 'ai' && !s.ai.ok ? 'disabled' : ''}> ${esc(v)}${k === 'ai' && !s.ai.ok ? ' (chưa bật)' : ''}</label>`).join('')}</fieldset>
      <label style="max-width:200px">Màu nền<input type="color" id="cvColor" value="${esc(st.color)}"></label>
      <div id="cvWarn"></div><div class="nd-act" style="margin-top:12px"><button class="btn btn--primary" id="cvGo" ${st.job && ['queued', 'running'].includes(st.job.status) ? 'disabled' : ''}>Làm ảnh bìa</button></div></div>
      <div class="card" id="cvOut" aria-live="polite">${outHtml()}</div>`;
  }
  function outHtml() {
    if (!st.job) return '<h2>4. Xem trước</h2><p class="muted">Chưa có ảnh.</p>';
    const j = st.job;
    if (j.status === 'queued') return `<h2>4. Xem trước</h2><p>Đang chờ tới lượt (vị trí ${j.position})…</p>`;
    if (j.status === 'running') return '<h2>4. Xem trước</h2><p>Đang làm ảnh… (tách nền AI có thể mất 10–60 giây)</p>';
    if (j.status === 'failed') return `<h2>4. Xem trước</h2>${ND.warnBox([j.error])}`;
    return `<h2>4. Xem trước</h2><img class="cover-prev" src="${esc(j.preview)}" alt="Ảnh bìa xem trước">
      <p class="small muted">Cách làm: ${esc(j.usedMode || '')} · định dạng ${esc(j.format)}</p>${ND.warnBox(j.notes || [])}
      ${st.result ? `<div class="okbox">Đã lưu vào thư viện: <a href="${esc(st.result.url)}" target="_blank" rel="noopener">${esc(st.result.url)}</a>${st.result.attached ? ' – đã gắn vào sản phẩm.' : ''}</div>`
        : `<label>Mô tả ảnh<input id="cvAlt" maxlength="180" value="Ảnh bìa ${esc(j.meta.title)}"></label><div class="nd-act" style="margin-top:8px"><button class="btn btn--primary" id="cvUse">Dùng ảnh này</button><button class="btn" id="cvGo2">Làm lại</button></div>`}`;
  }
  async function poll() {
    if (!st.job || ['done', 'failed'].includes(st.job.status)) return;
    const r = await ND.api('GET', `/cover/${encodeURIComponent(st.job.id)}`);
    st.job = r.ok ? r : { status: 'failed', error: r.msg }; if ($('#cvOut')) $('#cvOut').innerHTML = outHtml();
    if (['queued', 'running'].includes(st.job.status)) st.poll = setTimeout(poll, 1500); else if ($('#cvGo')) $('#cvGo').disabled = false;
  }
  function readForm() { if (!$('#cvTitle')) return; st.title = $('#cvTitle').value.trim(); st.productId = $('#cvProd').value; st.color = $('#cvColor').value; const m = document.querySelector('[name="cvMode"]:checked'); if (m) st.mode = m.value; }

  document.addEventListener('change', async (e) => {
    if (e.target.id === 'cvFile') { const f = e.target.files[0]; if (!f) return; readForm(); st.src = await ND.fileToBase64(f); st.srcName = f.name; st.mediaId = ''; ND.refresh(); }
    if (e.target.id === 'cvProd') { readForm(); const p = (ND.products || []).find((x) => String(x.id) === e.target.value); if (p && !st.title) st.title = p.name; if (p) $('#cvTitle').value = st.title || p.name; }
  });
  document.addEventListener('click', async (e) => {
    if (!$('#cvGo')) return; const t = e.target;
    if (t.id === 'cvLib') { readForm(); const m = await ND.pickMedia(); if (m) { st.mediaId = m.id; st.src = m.thumb; st.srcName = m.alt; } return ND.refresh(); }
    if (t.id === 'cvGo' || t.id === 'cvGo2') {
      readForm(); if (!st.src) { $('#cvWarn').innerHTML = ND.warnBox(['Chưa chọn ảnh sản phẩm.']); return; } if (!st.title) { $('#cvWarn').innerHTML = ND.warnBox(['Cần tên in trên ảnh.']); return; }
      clearTimeout(st.poll); st.result = null;
      const r = await ND.api('POST', '/cover', { data: st.mediaId ? undefined : st.src, mediaId: st.mediaId || undefined, mode: st.mode, title: st.title, color: st.color, productId: st.productId });
      if (!r.ok) { $('#cvWarn').innerHTML = ND.warnBox([r.msg]); return; }
      st.job = { id: r.jobId, status: 'queued', position: r.position }; $('#cvGo').disabled = true; $('#cvOut').innerHTML = outHtml(); poll(); return;
    }
    if (t.id === 'cvUse') {
      const r = await ND.api('POST', `/cover/${encodeURIComponent(st.job.id)}/use`, { alt: $('#cvAlt').value });
      if (!r.ok) { ND.toast(r.msg, 'err'); return; } st.result = { url: r.media.url, attached: r.attached }; ND.toast('Đã lưu ảnh bìa vào thư viện', 'ok'); $('#cvOut').innerHTML = outHtml();
    }
  });

  ND.tab({ key: 'bia', order: 6, label: 'Ảnh bìa', title: 'Tự làm ảnh bìa sản phẩm', perm: 'cover', render: view });
})();
