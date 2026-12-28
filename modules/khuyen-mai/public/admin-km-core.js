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

  const khongDau = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();

  // ---------- Dữ liệu ----------
  const KM = { $, $$, esc, money, vnInput, vnText, api, run, toast, ask, tag, empty, data: null, canEdit: false };
  KM.load = async () => { const r = await api('/all'); if (!r.ok) throw new Error(r.msg || 'Không tải được dữ liệu'); KM.data = r; KM.canEdit = !!r.canEdit; KM.t0 = Date.now(); return r; };
  KM.now = () => (KM.data ? KM.data.now + (Date.now() - KM.t0) : Date.now());
  KM.product = (id) => (KM.data.products || []).find((p) => Number(p.id) === Number(id));
  KM.timSP = khongDau;
  KM.pname = (id) => { const p = KM.product(id); return p ? p.name : `#${id} (không thấy)`; };
  /** Trạng thái theo giờ: tắt / sắp / đang / đã kết thúc. */
  KM.stateKey = (x, offKey = 'off') => { const n = KM.now(); return x[offKey] ? 'off' : x.start != null && n < x.start ? 'wait' : x.end != null && n >= x.end ? 'end' : 'on'; };
  KM.state = (x, offKey = 'off') => {
    const k = KM.stateKey(x, offKey);
    return tag({ off: offKey === 'hidden' ? 'Đang ẩn' : 'Đã tắt', wait: 'Sắp diễn ra', end: 'Đã kết thúc', on: 'Đang diễn ra' }[k], 'km-tag--' + (k === 'end' ? 'off' : k));
  };

  // ---------- Bộ dựng form ----------
  // Mỗi ô: { k, t, label, help, wide, opts, fields (cho 'rows'), min, step }
  // t: text | number | datetime | time | textarea | lines | select | check | products | product | variant | rows
  const REG = {}; let regN = 0;
  const optsOf = (f) => (typeof f.opts === 'function' ? f.opts() : f.opts || []);
  const anh = (p) => `<img src="${esc(p.image || '/img/no-image.svg')}" alt="" width="40" height="40" loading="lazy">`;
  /** Dòng sản phẩm trong danh sách chọn: ảnh + tên ngắn + giá. */
  const spHtml = (p, nhan = '') => `${anh(p)}<span class="km-sp-ten"><b>${esc(p.short || p.name)}</b><small>${money(p.price)}${p.hidden ? ' · đang ẩn' : ''}${nhan}</small></span>`;
  const tenTim = (p) => esc(khongDau([p.name, p.short, ...plCua(p).map((v) => v.label)].join(' ')));
  /** Phân loại để tích riêng: chỉ khi sản phẩm có từ 2 phân loại. */
  const plCua = (p) => (p.variants && p.variants.length > 1 ? p.variants : []);
  const plKey = (s) => String(s ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const demPL = (n, tong) => (!n ? `${tong} phân loại:` : n === tong ? `Áp dụng cả ${tong} phân loại:` : `Chỉ áp dụng ${n}/${tong} phân loại:`);
  /** Nút chọn sản phẩm của 1 dòng: ảnh + tên, bấm mở bảng chọn. */
  const nutSP = (id) => { const p = KM.product(id); return p ? spHtml(p) : `<span class="km-sp-ten"><b>${id ? '#' + esc(id) + ' (không thấy)' : '— chọn sản phẩm —'}</b></span>`; };
  function variantOpts(pid, nhan) { const p = KM.product(pid); return [['', p && p.variants && p.variants.length ? 'Mọi phân loại' : '—']].concat(p && p.variants ? p.variants.map((v, i) => [nhan ? v.label.trim() : i, `${v.label} · ${money(v.price)}`]) : []); }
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
      case 'product': return `<input type="hidden" data-in data-product value="${esc(v ?? '')}"><button type="button" class="km-sp-nut" data-chon-sp aria-haspopup="dialog">${nutSP(v)}</button>`;
      case 'variant': return `<select ${a} data-variant${f.nhan ? '="nhan"' : ''}>${sel(variantOpts(row && (row.productId ?? row.id), f.nhan), v)}</select>`;
      case 'check': return '';
      case 'products': {
        const on = new Set((v || []).map(Number)), rieng = (f.pl && row && row[f.pl]) || {};
        return `<div class="km-picker"><input type="search" placeholder="Tìm sản phẩm…" data-pick-q aria-label="Tìm sản phẩm"><div class="km-picker-list">${(KM.data.products || []).map((p) => {
          const co = on.has(Number(p.id)), ds = f.pl ? plCua(p) : [], ten = co && rieng[p.id] ? rieng[p.id].map(plKey) : null;
          const tich = ds.map((x) => co && (!ten || ten.includes(plKey(x.label)))), n = tich.filter(Boolean).length;
          return `<div class="km-sp-muc" data-name="${tenTim(p)}"><label class="km-check km-sp-dong"><input type="checkbox" data-sp value="${p.id}" ${(ds.length ? n : co) ? 'checked' : ''}>${spHtml(p)}</label>${ds.length ? `<div class="km-pl"><small>${demPL(n, ds.length)}</small>${ds.map((x, i) =>
            `<label><input type="checkbox" data-pl value="${esc(x.label)}" ${tich[i] ? 'checked' : ''}><span>${esc(x.label)} <i>${money(x.price)}</i></span></label>`).join('')}</div>` : ''}</div>`;
        }).join('')}</div></div>`;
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
  const laSP = (f) => f.fields[0].t === 'product'; // bảng mà mỗi dòng là 1 sản phẩm → nút Thêm mở bảng chọn nhiều món
  function rowHtml(f, r = {}) { return `<div class="km-row${laSP(f) ? ' km-row--sp' : ''}">${f.fields.map((x) => fieldHtml(x, r[x.k], r)).join('')}<button type="button" class="km-btn km-btn--light km-x" data-del-row aria-label="Xoá dòng">✕</button></div>`; }
  KM.formHtml = (fields, v = {}) => `<div class="km-grid">${fields.map((f) => fieldHtml(f, v[f.k], v)).join('')}</div>`;

  function collect(container, fields) {
    const out = {};
    const els = $$(':scope > .km-f', container);
    for (const f of fields) {
      const el = els.find((e) => e.dataset.k === f.k); if (!el) continue;
      const i = $('[data-in]', el);
      if (f.t === 'check') out[f.k] = i.checked;
      else if (f.t === 'number') out[f.k] = i.value === '' ? '' : Number(i.value);
      else if (f.t === 'products') {
        out[f.k] = $$('[data-sp]:checked', el).map((c) => Number(c.value));
        if (f.pl) { // chỉ ghi sản phẩm nào chọn riêng vài phân loại; tích hết = mọi phân loại (kể cả thêm sau này)
          out[f.pl] = {};
          $$('.km-sp-muc', el).forEach((m) => { const tat = $$('[data-pl]', m), co = tat.filter((c) => c.checked); if (co.length && co.length < tat.length) out[f.pl][$('[data-sp]', m).value] = co.map((c) => c.value); });
        }
      }
      else if (f.t === 'rows') out[f.k] = $$(':scope > .km-row', $('.km-rows', el)).map((r) => collect(r, f.fields));
      else out[f.k] = i ? i.value : '';
    }
    return out;
  }
  KM.collect = (root, fields) => collect($('.km-grid', root), fields);

  /** Bảng chọn sản phẩm có ảnh. nhieu = tích nhiều món rồi bấm Thêm; không thì bấm 1 món là chọn luôn. coPL = hiện cả phân loại để bấm chọn (phần tử thứ 2 trả về là số thứ tự phân loại). Trả về mảng id, đóng lại thì null. */
  function chonSP({ nhieu = false, daCo = [], dangChon = '', coPL = false } = {}) {
    const co = new Set(daCo.map(Number)), dlg = document.createElement('dialog');
    dlg.className = 'km-dlg km-chon'; dlg.setAttribute('aria-label', 'Chọn sản phẩm');
    dlg.innerHTML = `<div class="km-head"><h2>Chọn sản phẩm</h2><button type="button" class="km-btn km-btn--light km-btn--sm" data-dong>Đóng</button></div>
      <input type="search" placeholder="Tìm sản phẩm (gõ không dấu cũng được)…" aria-label="Tìm sản phẩm" autofocus>
      <div class="km-chon-ds">${(KM.data.products || []).map((p) => { const nhan = co.has(Number(p.id)) ? ' · <em>đã có</em>' : ''; return nhieu
        ? `<div class="km-sp-muc" data-name="${tenTim(p)}"><label class="km-check km-sp-dong"><input type="checkbox" value="${p.id}">${spHtml(p, nhan)}</label></div>`
        : `<div class="km-sp-muc" data-name="${tenTim(p)}"><button type="button" class="km-sp-dong" data-id="${p.id}"${String(p.id) === String(dangChon) ? ' aria-current="true"' : ''}>${spHtml(p, nhan)}</button>${coPL && plCua(p).length ? `<div class="km-pl"><small>Chọn riêng 1 phân loại:</small>${p.variants.map((v, i) => `<button type="button" data-id="${p.id}" data-i="${i}">${esc(v.label)} <i>${money(v.price)}</i></button>`).join('')}</div>` : ''}</div>`; }).join('')}<p class="km-muted" data-trong hidden>Không thấy sản phẩm nào.</p></div>
      ${nhieu ? '<div class="km-btns"><button type="button" class="km-btn" data-them-chon disabled>Tích sản phẩm cần thêm</button></div>' : ''}`;
    document.body.append(dlg);
    // Trang này nằm trong khung cao bằng cả nội dung → đặt bảng vào đúng phần màn hình đang nhìn thấy
    try {
      const fr = window.frameElement;
      if (fr) {
        const r = fr.getBoundingClientRect(), tren = Math.max(0, 72 - r.top), duoi = Math.min(r.height, window.parent.innerHeight - r.top);
        Object.assign(dlg.style, { position: 'absolute', margin: '0 auto', top: window.scrollY + tren + 'px', bottom: 'auto', maxHeight: Math.max(320, duoi - tren - 16) + 'px' });
      }
    } catch { /* mở thẳng, không trong khung → để giữa màn hình */ }
    const them = $('[data-them-chon]', dlg), chon = () => $$('input:checked', dlg).map((c) => Number(c.value));
    return new Promise((resolve) => {
      const xong = (kq) => { if (!dlg.isConnected) return; dlg.close(); dlg.remove(); resolve(kq); };
      dlg.addEventListener('close', () => xong(null));
      dlg.addEventListener('click', (e) => {
        if (e.target.closest('[data-dong]')) return xong(null);
        const b = e.target.closest('button[data-id]'); if (b) return xong([Number(b.dataset.id), b.dataset.i]);
        if (e.target.closest('[data-them-chon]')) xong(chon());
      });
      dlg.addEventListener('change', () => { if (!them) return; const n = chon().length; them.disabled = !n; them.textContent = n ? `Thêm ${n} sản phẩm` : 'Tích sản phẩm cần thêm'; });
      const tim = $('input[type=search]', dlg);
      tim.addEventListener('input', () => { const q = khongDau(tim.value.trim()); let n = 0; $$('.km-sp-muc', dlg).forEach((l) => { l.hidden = !l.dataset.name.includes(q); if (!l.hidden) n++; }); $('[data-trong]', dlg).hidden = n > 0; });
      tim.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
      dlg.showModal();
    });
  }
  /** Dòng mới cho sản phẩm vừa tích: số lượng mặc định 1; % giảm mặc định 0 (để trống thì máy chủ bỏ qua dòng đó). */
  const dongMoi = (f, id) => Object.fromEntries(f.fields.map((x, i) => [x.k, i === 0 ? id : x.t !== 'number' ? '' : x.min === 1 ? 1 : x.k === 'pct' ? 0 : '']));
  async function themSP(w, f) {
    const o = () => $$(':scope > .km-row', w).map((r) => [r, $('[data-product]', r).value]);
    const ids = await chonSP({ nhieu: true, daCo: o().map((x) => x[1]).filter(Boolean) }); if (!ids || !ids.length) return;
    o().forEach(([r, v]) => { if (!v) r.remove(); }); // dòng trống chưa chọn gì
    w.insertAdjacentHTML('beforeend', ids.map((id) => rowHtml(f, dongMoi(f, id))).join(''));
  }

  document.addEventListener('click', (e) => {
    const nut = e.target.closest('[data-chon-sp]');
    if (nut) {
      const i = nut.parentElement.querySelector('[data-product]');
      const dong = nut.closest('.km-row'), pl = () => dong && $('[data-variant]', dong);
      chonSP({ dangChon: i.value, coPL: !!pl() }).then((ids) => { if (!ids) return; i.value = ids[0]; nut.innerHTML = nutSP(ids[0]); i.dispatchEvent(new Event('change', { bubbles: true })); if (pl()) pl().selectedIndex = ids[1] == null ? 0 : Number(ids[1]) + 1; nut.focus(); });
      return;
    }
    const add = e.target.closest('[data-add-row]');
    if (add && laSP(REG[add.dataset.addRow])) { themSP($(`[data-reg="${add.dataset.addRow}"]`), REG[add.dataset.addRow]); return; }
    if (add) { const w = $(`[data-reg="${add.dataset.addRow}"]`); w.insertAdjacentHTML('beforeend', rowHtml(REG[add.dataset.addRow], {})); return; }
    const del = e.target.closest('[data-del-row]'); if (del) del.closest('.km-row').remove();
  });
  document.addEventListener('input', (e) => {
    if (!e.target.matches('[data-pick-q]')) return;
    const q = khongDau(e.target.value.trim());
    $$('.km-sp-muc', e.target.parentElement).forEach((l) => { l.hidden = q && !l.dataset.name.includes(q); });
  });
  document.addEventListener('change', (e) => {
    const muc = e.target.matches('[data-sp], [data-pl]') && e.target.closest('.km-sp-muc');
    if (muc) { // tích sản phẩm = tích hết phân loại; tích lẻ phân loại nào thì chỉ phân loại đó
      const pl = $$('[data-pl]', muc), sp = $('[data-sp]', muc);
      if (e.target === sp) pl.forEach((c) => { c.checked = sp.checked; });
      const n = pl.filter((c) => c.checked).length;
      if (pl.length) { sp.checked = n > 0; $('.km-pl small', muc).textContent = demPL(n, pl.length); }
      return;
    }
    if (!e.target.matches('[data-product]')) return;
    const row = e.target.closest('.km-row'); const v = row && $('[data-variant]', row);
    if (v) v.innerHTML = sel(variantOpts(e.target.value, v.dataset.variant === 'nhan'), '');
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
