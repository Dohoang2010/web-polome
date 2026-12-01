// Trang /admin/mua-kem (gói 14). Gọi API /api/mua-kem/admin/*; quyền do máy chủ kiểm (mua-kem.view / mua-kem.update).
(function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const A = '/api/mua-kem/admin';
  const SRC = { admin: ['own', 'Shop đặt'], combo: ['combo', 'Combo'], auto: ['', 'Tự gợi ý'] };
  let D = null, cur = null;

  async function api(path, body) {
    const r = await fetch(A + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
    const j = await r.json().catch(() => ({ ok: false, msg: 'Lỗi mạng' }));
    if (!r.ok || j.ok === false) throw new Error(j.msg || 'Có lỗi, thử lại');
    return j;
  }
  function say(t, err) { const m = $('#msg'); m.textContent = t; m.className = 'msg' + (err ? ' err' : ''); m.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => { m.hidden = true; }, 4000); }
  const nameOf = (id) => { const r = D.rows.find((x) => x.id === id); return r ? r.name : `#${id}`; };

  async function load() {
    D = await api('/data');
    fillCfg(); renderRows(); loadLog();
    if (!D.canEdit) { $$('input, select, button[type=submit], #cfgReset, #eReset').forEach((e) => { if (e.id !== 'q' && e.id !== 'only') e.disabled = true; }); say('Bạn chỉ có quyền xem.', true); }
  }
  function fillCfg() {
    const f = $('#cfg');
    for (const [k, v] of Object.entries(D.config)) { const i = f.elements[k]; if (!i) continue; if (i.type === 'checkbox') i.checked = !!v; else i.value = v; }
  }
  function renderRows() {
    const q = $('#q').value.trim().toLowerCase(), only = $('#only').value;
    const list = D.rows.filter((r) => (!q || r.name.toLowerCase().includes(q) || String(r.id) === q)
      && (!only || (only === 'own' && r.override) || (only === 'none' && !r.bundle)));
    $('#rows').innerHTML = list.map((r) => {
      const b = r.bundle, s = b ? SRC[b.source] : null;
      return `<tr><td><b>${esc(r.name)}</b><br><span class="muted">#${r.id} · ${esc(r.category)}${r.ages.length ? ' · ' + esc(r.ages.join(', ')) : ''}</span>
        ${r.hidden ? '<span class="tag off">Đang ẩn</span>' : !r.available ? '<span class="tag off">Hết hàng</span>' : ''}${r.override && r.override.bundleOff ? '<span class="tag off">Tắt mua kèm</span>' : ''}</td>
        <td>${b ? `<span class="tag ${s[0]}">${s[1]}</span>${b.ids.map((id) => esc(nameOf(id))).join('<br>')}` : '<span class="muted">Không hiện</span>'}</td>
        <td class="muted">${r.similar.length} món${r.override && r.override.pins.length ? ` · ghim ${r.override.pins.length}` : ''}</td>
        <td><button class="btn sm ghost" type="button" data-edit="${r.id}">Sửa</button></td></tr>`;
    }).join('') || '<tr><td colspan="4" class="muted">Không có sản phẩm khớp.</td></tr>';
  }
  const options = (sel, exceptId) => '<option value="">— Không chọn —</option>' + D.rows.filter((r) => r.id !== exceptId && !r.hidden)
    .map((r) => `<option value="${r.id}"${r.id === sel ? ' selected' : ''}>${esc(r.name)}${r.available ? '' : ' (hết hàng)'}</option>`).join('');

  function openEdit(id) {
    cur = D.rows.find((r) => r.id === id); if (!cur) return;
    const ov = cur.override || { companions: [], pins: [], bundleOff: false, note: '' };
    $('#hEdit').textContent = 'Sửa: ' + cur.name;
    $('#comp').innerHTML = Array.from({ length: D.config.bundleSize }, (_, i) => {
      const c = ov.companions[i] || {};
      return `<div class="pick"><label>Món ${i + 1}<select data-c="${i}">${options(c.productId, cur.id)}</select></label><label>Phân loại số<input type="number" min="0" data-cv="${i}" value="${Number(c.variant) || 0}"></label></div>`;
    }).join('') + (cur.auto.length ? `<p class="muted">Web tự gợi ý: ${cur.auto.map((x) => esc(nameOf(x))).join(', ')}</p>` : '<p class="muted">Web không tự gợi ý được món nào (sản phẩm chưa có độ tuổi hoặc không có món hợp).</p>');
    $('#pins').innerHTML = Array.from({ length: Math.min(6, D.config.similarMax) }, (_, i) => `<label>Vị trí ${i + 1}<select data-p="${i}">${options(ov.pins[i], cur.id)}</select></label>`).join('');
    const f = $('#ef'); f.elements.bundleOff.checked = !!ov.bundleOff; f.elements.note.value = ov.note || '';
    $('#edit').hidden = false; $('#edit').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!D.canEdit) $$('#edit input, #edit select').forEach((e) => { e.disabled = true; });
  }
  async function loadLog() {
    try { const r = await api('/log'); $('#log').innerHTML = r.list.slice(0, 50).map((x) => `<li>${new Date(x.at).toLocaleString('vi-VN')} · ${esc(x.by)} · ${esc(x.action)} · ${esc(x.target)} ${esc(x.detail)}</li>`).join('') || '<li>Chưa có thay đổi.</li>'; } catch (e) { /* bỏ qua */ }
  }

  $('#q').addEventListener('input', renderRows);
  $('#only').addEventListener('change', renderRows);
  $('#rows').addEventListener('click', (e) => { const b = e.target.closest('[data-edit]'); if (b) openEdit(Number(b.dataset.edit)); });
  $('#eClose').addEventListener('click', () => { $('#edit').hidden = true; });
  $('#cfg').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target, body = {};
    for (const i of f.elements) if (i.name) body[i.name] = i.type === 'checkbox' ? i.checked : i.value;
    try { await api('/config', body); say('Đã lưu cấu hình.'); await load(); } catch (x) { say(x.message, true); }
  });
  $('#cfgReset').addEventListener('click', async () => {
    if (!confirm('Đưa cấu hình về mặc định?')) return;
    try { await api('/config/reset', {}); say('Đã về mặc định.'); await load(); } catch (x) { say(x.message, true); }
  });
  $('#ef').addEventListener('submit', async (e) => {
    e.preventDefault(); if (!cur) return;
    const companions = $$('[data-c]').map((s) => ({ productId: Number(s.value), variant: Number($(`[data-cv="${s.dataset.c}"]`).value) || 0 })).filter((c) => c.productId);
    const pins = $$('[data-p]').map((s) => Number(s.value)).filter(Boolean);
    const f = e.target;
    try { await api(`/san-pham/${cur.id}`, { companions, pins, bundleOff: f.elements.bundleOff.checked, note: f.elements.note.value }); say('Đã lưu.'); const id = cur.id; await load(); openEdit(id); }
    catch (x) { say(x.message, true); }
  });
  $('#eReset').addEventListener('click', async () => {
    if (!cur || !confirm('Bỏ thiết lập riêng, quay về web tự gợi ý?')) return;
    try { await api(`/san-pham/${cur.id}/reset`, {}); say('Đã bỏ thiết lập riêng.'); $('#edit').hidden = true; await load(); } catch (x) { say(x.message, true); }
  });
  load().catch((x) => say(x.message, true));
})();
