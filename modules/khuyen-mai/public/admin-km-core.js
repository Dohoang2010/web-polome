/* Quản trị › Khuyến mãi – phần chung: gọi API, thông báo, hộp xác nhận, bộ dựng form (ô nhập, chọn sản phẩm, bảng nhiều dòng), thẻ tab. */
(() => {
  'use strict';
  const API = '/api/khuyen-mai/admin';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => (Math.round(Number(n)) || 0).toLocaleString('vi-VN') + '₫';
  const p2 = (n) => String(n).padStart(2, '0');
  /** ms → 'YYYY-MM-DDTHH:mm' theo giờ Việt Nam (ô datetime-local). Máy chủ hiểu chuỗi này là giờ Việt Nam. */
  const vnInput = (ms) => (ms == null || ms === '' ? '' : new Date(Number(ms) + 7 * 3600e3).toISOString().slice(0, 16));
  const vnText = (ms) => { if (ms == null || ms === '') return '—'; const d = new Date(Number(ms) + 7 * 3600e3); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())} ${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };

  async function api(path, body) {
    const opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin' };
    try { const r = await fetch(API + path, opt); const j = await r.json().catch(() => ({})); return j && 'ok' in j ? j : { ok: false, msg: 'Lỗi máy chủ (' + r.status + ')' }; }
    catch { return { ok: false, msg: 'Không kết nối được máy chủ' }; }
  }
  async function run(path, body, okMsg) { const r = await api(path, body); if (!r.ok) { toast(r.msg || 'Không thực hiện được', true); return null; } if (okMsg) toast(okMsg); return r; }
  let toastT;
  function toast(msg, err) { const t = $('#kmToast'); t.textContent = msg; t.className = 'km-toast' + (err ? ' km-toast--err' : ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3600); }
  function ask({ title, html = '', ok = 'Đồng ý', danger = false }) {
    const dlg = $('#kmDlg'), f = $('#kmDlgForm');
    f.innerHTML = `<h2>${esc(title)}</h2><div>${html}</div><div class="km-btns"><button class="km-btn km-btn--light" value="cancel" formnovalidate>Huỷ</button><button class="km-btn ${danger ? 'km-btn--danger' : ''}" value="ok" id="kmDlgOk">${esc(ok)}</button></div>`;
    return new Promise((resolve) => { const done = () => { dlg.removeEventListener('close', done); resolve(dlg.returnValue === 'ok'); }; dlg.addEventListener('close', done); dlg.returnValue = ''; dlg.showModal(); $('#kmDlgOk').focus(); });
  }
  const tag = (label, cls = '') => `<span class="km-tag ${cls}">${esc(label)}</span>`;
  const empty = (title, sub = '') => `<div class="km-empty"><b>${esc(title)}</b>${sub ? `<br><span class="km-small">${sub}</span>` : ''}</div>`;

  // ---------- Dữ liệu ----------
  const KM = { $, $$, esc, money, vnInput, vnText, api, run, toast, ask, tag, empty, data: null, canEdit: false };
  KM.load = async () => { const r = await api('/all'); if (!r.ok) throw new Error(r.msg || 'Không tải được dữ liệu'); KM.data = r; KM.canEdit = !!r.canEdit; KM.t0 = Date.now(); return r; };
  KM.now = () => (KM.data ? KM.data.now + (Date.now() - KM.t0) : Date.now());
  KM.product = (id) => (KM.data.products || []).find((p) => Number(p.id) === Number(id));
  KM.pname = (id) => { const p = KM.product(id); return p ? p.name : `#${id} (không thấy)`; };
  /** Trạng thái theo giờ: tắt / sắp / đang / đã kết thúc. */
  KM.state = (x, offKey = 'off') => {
    const n = KM.now();
    if (x[offKey]) return tag(offKey === 'hidden' ? 'Đang ẩn' : 'Đã tắt', 'km-tag--off');
    if (x.start != null && n < x.start) return tag('Sắp diễn ra', 'km-tag--wait');
    if (x.end != null && n >= x.end) return tag('Đã kết thúc', 'km-tag--off');
    return tag('Đang diễn ra', 'km-tag--on');
  };

  // ---------- Bộ dựng form ----------
  // Mỗi ô: { k, t, label, help, wide, opts, fields (cho 'rows'), min, step }
  // t: text | number | datetime | time | textarea | lines | select | check | products | product | variant | rows
  const REG = {}; let regN = 0;
  const optsOf = (f) => (typeof f.opts === 'function' ? f.opts() : f.opts || []);
  const productOpts = () => (KM.data.products || []).map((p) => [p.id, `${p.name}${p.hidden ? ' (đang ẩn)' : ''} · ${money(p.price)}`]);
  function variantOpts(pid) { const p = KM.product(pid); return [['', p && p.variants && p.variants.length ? 'Mọi phân loại' : '—']].concat(p && p.variants ? p.variants.map((v, i) => [i, `${v.label} · ${money(v.price)}`]) : []); }
  const sel = (o, v) => o.map(([val, lab]) => `<option value="${esc(val)}" ${String(v ?? '') === String(val) ? 'selected' : ''}>${esc(lab)}</option>`).join('');

  function input(f, v, row) {
    const a = `data-in aria-label="${esc(f.label || f.k)}"`;
    switch (f.t) {
      case 'number': return `<input type="number" inputmode="numeric" ${a} value="${v ?? ''}" ${f.min != null ? `min="${f.min}"` : ''} step="${f.step || 'any'}">`;
      case 'datetime': return `<input type="datetime-local" ${a} value="${esc(vnInput(v))}">`;
      case 'time': return `<input type="time" ${a} value="${esc(v || '')}">`;
      case 'textarea': return `<textarea ${a}>${esc(v || '')}</textarea>`;
      case 'lines': return `<textarea ${a}>${esc(Array.isArray(v) ? v.join('\n') : v || '')}</textarea>`;
      case 'select': return `<select ${a}>${sel(optsOf(f), v)}</select>`;
      case 'product': return `<select ${a} data-product><option value="">— chọn sản phẩm —</option>${sel(productOpts(), v)}</select>`;
      case 'variant': return `<select ${a} data-variant>${sel(variantOpts(row && (row.productId ?? row.id)), v)}</select>`;
      case 'check': return '';
      case 'products': {
        const on = new Set((v || []).map(Number));
        return `<div class="km-picker"><input type="search" placeholder="Tìm sản phẩm…" data-pick-q aria-label="Tìm sản phẩm"><div class="km-picker-list">${(KM.data.products || []).map((p) =>
          `<label class="km-check" data-name="${esc(p.name.toLowerCase())}"><input type="checkbox" value="${p.id}" ${on.has(Number(p.id)) ? 'checked' : ''}> ${esc(p.name)} <span class="km-muted">· ${money(p.price)}</span></label>`).join('')}</div></div>`;
      }
      case 'rows': {
        const id = 'r' + (++regN); REG[id] = f;
        return `<div class="km-rows" data-reg="${id}">${(v || []).map((r) => rowHtml(f, r)).join('')}</div><button type="button" class="km-btn km-btn--light km-btn--sm" data-add-row="${id}" style="margin-top:8px">+ ${esc(f.addLabel || 'Thêm dòng')}</button>`;
      }
      default: return `<input type="text" ${a} value="${esc(v ?? '')}">`;
    }
  }
  function fieldHtml(f, v, row) {
    const cls = `km-f${f.wide || ['products', 'rows', 'textarea', 'lines'].includes(f.t) ? ' km-wide' : ''}`;
    if (f.t === 'check') return `<div class="${cls}" data-k="${f.k}" data-t="check"><label class="km-check"><input type="checkbox" data-in ${v ? 'checked' : ''}> ${esc(f.label)}</label>${f.help ? `<span class="km-help">${f.help}</span>` : ''}</div>`;
    const help = f.help ? `<span class="km-help">${f.help}</span>` : '';
    if (f.t === 'products' || f.t === 'rows') return `<div class="${cls}" data-k="${f.k}" data-t="${f.t}"><span class="km-lab">${esc(f.label)}</span>${input(f, v, row)}${help}</div>`;
    return `<div class="${cls}" data-k="${f.k}" data-t="${f.t || 'text'}"><label>${esc(f.label)}${input(f, v, row)}</label>${help}</div>`;
  }
  function rowHtml(f, r = {}) { return `<div class="km-row">${f.fields.map((x) => fieldHtml(x, r[x.k], r)).join('')}<button type="button" class="km-btn km-btn--light km-x" data-del-row aria-label="Xoá dòng">✕</button></div>`; }
  KM.formHtml = (fields, v = {}) => `<div class="km-grid">${fields.map((f) => fieldHtml(f, v[f.k], v)).join('')}</div>`;

  function collect(container, fields) {
    const out = {};
    const els = $$(':scope > .km-f', container);
    for (const f of fields) {
      const el = els.find((e) => e.dataset.k === f.k); if (!el) continue;
      const i = $('[data-in]', el);
      if (f.t === 'check') out[f.k] = i.checked;
      else if (f.t === 'number') out[f.k] = i.value === '' ? '' : Number(i.value);
      else if (f.t === 'products') out[f.k] = $$('.km-picker-list input:checked', el).map((c) => Number(c.value));
      else if (f.t === 'rows') out[f.k] = $$(':scope > .km-row', $('.km-rows', el)).map((r) => collect(r, f.fields));
      else out[f.k] = i ? i.value : '';
    }
    return out;
  }
  KM.collect = (root, fields) => collect($('.km-grid', root), fields);

  document.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add-row]');
    if (add) { const w = $(`[data-reg="${add.dataset.addRow}"]`); w.insertAdjacentHTML('beforeend', rowHtml(REG[add.dataset.addRow], {})); return; }
    const del = e.target.closest('[data-del-row]'); if (del) del.closest('.km-row').remove();
  });
  document.addEventListener('input', (e) => {
    if (!e.target.matches('[data-pick-q]')) return;
    const q = e.target.value.trim().toLowerCase();
    $$('.km-check', e.target.parentElement).forEach((l) => { l.hidden = q && !l.dataset.name.includes(q); });
  });
  document.addEventListener('change', (e) => {
    if (!e.target.matches('[data-product]')) return;
    const row = e.target.closest('.km-row'); const v = row && $('[data-variant]', row);
    if (v) v.innerHTML = sel(variantOpts(e.target.value), '');
  });

  // ---------- Tab ----------
  const TABS = [];
  KM.tab = (key, label, render) => TABS.push({ key, label, render });
  KM.go = (hash) => { if (location.hash === hash) show(); else location.hash = hash; };
  KM.refresh = () => show();
  window.KM = KM;
  const route = () => { const [key, ...rest] = location.hash.replace(/^#\/?/, '').split('/'); return { key: key || 'flash', sub: rest.join('/') }; };
  async function show() {
    const { key, sub } = route(); const t = TABS.find((x) => x.key === key) || TABS[0];
    $('#kmTabs').innerHTML = TABS.map((x) => `<a href="#/${x.key}" ${x.key === t.key ? 'aria-current="page"' : ''}>${esc(x.label)}</a>`).join('');
    const body = $('#kmBody'); body.innerHTML = '<p class="km-muted">Đang tải…</p>';
    try { await KM.load(); $('#kmClock').textContent = `Giờ máy chủ: ${vnText(KM.now())} (giờ Việt Nam).${KM.canEdit ? '' : ' Bạn chỉ có quyền xem.'}`; await t.render(body, sub); }
    catch (e) { body.innerHTML = `<div class="km-card">${empty('Chưa mở được trang khuyến mãi', esc(e.message) + ' · <a href="/admin/login">Đăng nhập quản trị</a>')}</div>`; console.error(e); }
  }
  window.addEventListener('hashchange', show);
  document.addEventListener('DOMContentLoaded', () => setTimeout(show, 0));
})();
