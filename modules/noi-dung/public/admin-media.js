/* Tab THƯ VIỆN ẢNH – kéo thả / chọn nhiều ảnh, BẮT BUỘC ghi mô tả từng ảnh rồi mới tải lên; lưới ảnh, sửa mô tả, xoá (không xoá ảnh đang dùng). */
(() => {
  'use strict';
  const { $, $$, esc } = ND;
  let pending = []; let q = ''; let info = {};

  const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB');
  function pendHtml() {
    if (!pending.length) return '';
    return `<div class="card" id="mdPend"><h2>Ảnh chờ tải lên (${pending.length})</h2><p class="muted small">Ghi mô tả cho từng ảnh: tả nội dung ảnh bằng lời, ví dụ "Gói miến gà sấy 3 vắt trên bàn gỗ". Không ghi tên file.</p>
      ${pending.map((p, i) => `<div class="pend"><img src="${esc(p.preview)}" alt=""><label>Mô tả ảnh: ${esc(p.file.name)} (${kb(p.file.size)})<input data-alt="${i}" value="${esc(p.alt)}" maxlength="180" required></label></div>`).join('')}
      <div id="mdWarn"></div><div class="nd-act"><button class="btn btn--primary" id="mdUp">Tải ${pending.length} ảnh lên</button><button class="btn" id="mdClear">Bỏ hết</button></div></div>`;
  }
  async function load(el) {
    const r = await ND.api('GET', '/media' + (q ? '?q=' + encodeURIComponent(q) : '')); const list = r.ok ? r.list : []; info = r;
    const canUp = ND.can('media');
    el.innerHTML = `${canUp ? `<label class="drop" id="mdDrop" tabindex="0">📁 Bấm hoặc kéo ảnh vào đây (JPG, PNG, WebP, GIF; tối đa ${r.maxUploadMB || 8} MB/ảnh)<input type="file" id="mdFile" accept="image/jpeg,image/png,image/webp,image/gif" multiple hidden></label>
      <p class="hint">${r.engine === 'sharp' ? 'Máy chủ tự tạo bản WebP 400 / 800 / 1600px cho mỗi ảnh.' : 'Máy chủ chưa có thư viện ảnh (sharp): ảnh PNG được thu nhỏ bằng Node, ảnh JPG giữ nguyên. Nên cài sharp trên VPS để có WebP.'}</p>` : ''}
      ${pendHtml()}
      <div class="nd-act" style="margin-top:12px"><label style="flex:1;min-width:220px">Tìm ảnh<input id="mdQ" value="${esc(q)}" placeholder="Tên file hoặc mô tả…"></label></div>
      <div class="grid" id="mdGrid">${list.map((m) => `<div class="mi" data-id="${esc(m.id)}"><img src="${esc(m.thumb)}" alt="${esc(m.alt)}" loading="lazy">
        <div class="mi__b"><span class="muted">${m.width}×${m.height} · ${kb(m.bytes)} · ${m.variants.length} cỡ${m.generated ? ' · ảnh bìa' : ''}</span>
        ${canUp ? `<input data-edit-alt="${esc(m.id)}" value="${esc(m.alt)}" aria-label="Mô tả ảnh"><span class="nd-act"><button class="btn btn--sm" data-md-copy="${esc(m.url)}">Chép link</button><button class="btn btn--sm btn--red" data-md-del="${esc(m.id)}">Xoá</button></span>` : `<span>${esc(m.alt)}</span>`}</div></div>`).join('') || '<p>Chưa có ảnh nào.</p>'}</div>`;
  }
  async function addFiles(files) {
    for (const f of files) { if (!/^image\/(jpeg|png|webp|gif)$/.test(f.type)) { ND.toast(`${f.name}: chỉ nhận JPG, PNG, WebP, GIF`, 'err'); continue; } pending.push({ file: f, alt: '', preview: URL.createObjectURL(f) }); }
    ND.refresh();
  }

  document.addEventListener('change', (e) => { if (e.target.id === 'mdFile') { addFiles([...e.target.files]); e.target.value = ''; } });
  document.addEventListener('input', (e) => { const a = e.target.closest('[data-alt]'); if (a) pending[Number(a.dataset.alt)].alt = a.value; });
  document.addEventListener('keydown', (e) => { if (e.target.id === 'mdQ' && e.key === 'Enter') { q = e.target.value.trim(); ND.refresh(); } if (e.target.id === 'mdDrop' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $('#mdFile').click(); } });
  document.addEventListener('focusout', async (e) => {
    const a = e.target.closest && e.target.closest('[data-edit-alt]'); if (!a || a.value === a.defaultValue) return;
    const r = await ND.api('POST', `/media/${encodeURIComponent(a.dataset.editAlt)}`, { alt: a.value }); if (r.ok) a.defaultValue = a.value; ND.toast(r.ok ? 'Đã lưu mô tả ảnh' : r.msg, r.ok ? 'ok' : 'err');
  });
  ['dragover', 'dragleave', 'drop'].forEach((ev) => document.addEventListener(ev, (e) => {
    const d = e.target.closest && e.target.closest('#mdDrop'); if (!d) return; e.preventDefault();
    d.classList.toggle('is-over', ev === 'dragover'); if (ev === 'drop') addFiles([...(e.dataTransfer.files || [])]);
  }));
  document.addEventListener('click', async (e) => {
    if (!$('#mdGrid')) return;
    const t = e.target;
    if (t.id === 'mdClear') { pending = []; return ND.refresh(); }
    if (t.id === 'mdUp') {
      const missing = pending.filter((p) => p.alt.trim().length < 3);
      if (missing.length) { $('#mdWarn').innerHTML = ND.warnBox([`Còn ${missing.length} ảnh chưa có mô tả (ít nhất 3 ký tự).`]); $(`[data-alt="${pending.indexOf(missing[0])}"]`).focus(); return; }
      t.disabled = true; const errs = []; let ok = 0;
      for (const [i, p] of [...pending].entries()) {
        t.textContent = `Đang tải ${i + 1}/${pending.length}…`;
        try { const r = await ND.api('POST', '/media', { filename: p.file.name, alt: p.alt, data: await ND.fileToBase64(p.file) }); if (r.ok) { ok++; p.done = true; } else errs.push(`${p.file.name}: ${r.msg}`); }
        catch (err) { errs.push(`${p.file.name}: ${err.message}`); }
      }
      pending = pending.filter((p) => !p.done); ND.toast(`Đã tải ${ok} ảnh`, ok ? 'ok' : 'err'); await ND.refresh(); if (errs.length) $('#mdWarn').innerHTML = ND.warnBox(errs); return;
    }
    const cp = t.closest('[data-md-copy]'); if (cp) { try { await navigator.clipboard.writeText(cp.dataset.mdCopy); ND.toast('Đã chép link ảnh', 'ok'); } catch { ND.toast(cp.dataset.mdCopy); } return; }
    const del = t.closest('[data-md-del]');
    if (del) { if (!(await ND.ask('Xoá ảnh này khỏi thư viện? Không khôi phục được.', 'Xoá'))) return; const r = await ND.api('POST', `/media/${encodeURIComponent(del.dataset.mdDel)}/delete`); ND.toast(r.ok ? 'Đã xoá ảnh' : r.msg, r.ok ? 'ok' : 'err'); return ND.refresh(); }
  });

  ND.tab({ key: 'anh', order: 2, label: 'Thư viện ảnh', perm: 'view', render: load });
  void $$; void info;
})();
