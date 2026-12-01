/* Quản trị › Tích điểm – phần chung: gọi API, thẻ tab (lọc theo quyền), hộp xác nhận, thông báo, bộ lọc ngày, phân trang.
   Các tab đăng ký qua TA.tab(key, label, perms[], render). Mọi kiểm tra (quyền, số dư, chống trùng) do máy chủ làm. */
(() => {
  'use strict';
  const API = '/api/tich-diem/admin';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => (Math.round(Number(n)) || 0).toLocaleString('vi-VN') + 'đ';
  const n0 = (n) => (Math.round(Number(n)) || 0).toLocaleString('vi-VN');
  const p2 = (n) => String(n).padStart(2, '0');
  const vnDate = (t) => { if (!t) return ''; const d = new Date(Number(t) + 7 * 3600e3); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
  const today = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  const monthStart = () => today().slice(0, 8) + '01';

  async function api(path, body) {
    const opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin' };
    try { const r = await fetch(API + path, opt); const j = await r.json().catch(() => ({})); return j && 'ok' in j ? j : { ok: false, msg: 'Lỗi máy chủ (' + r.status + ')' }; }
    catch { return { ok: false, msg: 'Không kết nối được máy chủ' }; }
  }
  async function run(path, body, okMsg) { const r = await api(path, body); if (!r.ok) { toast(r.msg || 'Không thực hiện được', true); return null; } if (okMsg) toast(okMsg); return r; }
  let tt;
  function toast(msg, err) { const t = $('#taToast'); t.textContent = msg; t.className = 'ta-toast' + (err ? ' ta-toast--err' : ''); t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 3500); }

  /** Hộp xác nhận. inputs: [{id, label, placeholder, type}] → {ok, values:{id: value}} */
  function ask({ title, html = '', ok = 'Đồng ý', danger = false, inputs = [] }) {
    const dlg = $('#taDlg'); const f = $('#taDlgForm');
    f.innerHTML = `<h2>${esc(title)}</h2><div>${html}</div>${inputs.map((i) => `<label style="margin-top:12px">${esc(i.label)}<input id="taIn_${esc(i.id)}" type="${esc(i.type || 'text')}" autocomplete="off" placeholder="${esc(i.placeholder || '')}" value="${esc(i.value || '')}"></label>`).join('')}
      <div class="ta-btns"><button class="ta-btn ta-btn--light" value="cancel" formnovalidate>Huỷ</button><button class="ta-btn ${danger ? 'ta-btn--danger' : ''}" value="ok" id="taDlgOk">${esc(ok)}</button></div>`;
    return new Promise((resolve) => {
      const done = () => { dlg.removeEventListener('close', done); const values = {}; inputs.forEach((i) => { values[i.id] = ($('#taIn_' + i.id) || {}).value || ''; }); resolve({ ok: dlg.returnValue === 'ok', values }); };
      dlg.addEventListener('close', done); dlg.returnValue = ''; dlg.showModal();
      const first = inputs.length ? $('#taIn_' + inputs[0].id) : $('#taDlgOk'); if (first) first.focus();
    });
  }
  const tag = (label, cls = '') => `<span class="ta-tag ${cls}">${esc(label)}</span>`;
  const kpi = (label, val, sub = '', cls = '') => `<div class="ta-kpi ${cls}"><small>${esc(label)}</small><b>${val}</b>${sub ? `<i>${sub}</i>` : ''}</div>`;
  const empty = (title, sub = '') => `<div class="ta-empty"><b>${esc(title)}</b>${sub ? `<br><span class="ta-small">${sub}</span>` : ''}</div>`;
  const csvLink = (kind, params = {}, label = 'Xuất Excel (CSV)') => `<a class="ta-btn ta-btn--light" href="${API}/xuat/${kind}?${new URLSearchParams(params)}" download>${esc(label)}</a>`;
  const pager = (d, attr) => { const pages = Math.max(1, Math.ceil(d.total / d.perPage)); if (pages < 2) return ''; let h = ''; for (let i = 1; i <= pages && i <= 30; i++) h += `<button class="ta-btn ta-btn--sm ${i === d.page ? '' : 'ta-btn--light'}" type="button" ${attr}="${i}" ${i === d.page ? 'aria-current="page"' : ''}>${i}</button>`; return `<div class="ta-pager">${h}</div>`; };
  const can = (p) => !!TA.perms[p];

  const TABS = [];
  const TA = { $, $$, esc, money, n0, vnDate, today, monthStart, api, run, toast, ask, tag, kpi, empty, csvLink, pager, can, perms: {}, actor: '',
    tab(key, label, perms, render) { TABS.push({ key, label, perms, render }); },
    go(hash) { if (location.hash === hash) show(); else location.hash = hash; }, refresh: () => show() };
  window.TA = TA;

  function route() { const h = location.hash.replace(/^#\/?/, ''); const [key, ...rest] = h.split('/'); return { key, sub: rest.join('/') }; }
  async function show() {
    const vis = TABS.filter((t) => t.perms.some(can)); if (!vis.length) { $('#taBody').innerHTML = `<div class="ta-card">${empty('Tài khoản này chưa có quyền xem mục nào')}</div>`; return; }
    const { key, sub } = route(); const t = vis.find((x) => x.key === key) || vis[0]; TA.current = t.key;
    $('#taTabs').innerHTML = vis.map((x) => `<a href="#/${x.key}" ${x.key === t.key ? 'aria-current="page"' : ''}>${esc(x.label)}</a>`).join('');
    const body = $('#taBody'); body.innerHTML = '<p class="ta-muted">Đang tải…</p>';
    try { await t.render(body, sub); } catch (e) { body.innerHTML = `<div class="ta-card">${empty('Có lỗi khi hiển thị', esc(e.message))}</div>`; console.error(e); }
  }
  window.addEventListener('hashchange', show);
  document.addEventListener('DOMContentLoaded', async () => {
    const me = await api('/me');
    if (!me.ok) { $('#taBody').innerHTML = `<div class="ta-card">${empty('Chưa vào được trang này', esc(me.msg || '') + ' <a href="/admin/login">Đăng nhập quản trị</a>')}</div>`; return; }
    TA.perms = me.perms; TA.actor = me.actor; show();
  });
})();
