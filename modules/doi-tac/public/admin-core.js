/* Quản trị › Đối tác – phần chung: gọi API, thẻ tab, hộp xác nhận, thông báo. Các tab đăng ký qua AA.tab(...). */
(() => {
  'use strict';
  const API = '/api/doi-tac/admin';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => (Number(n) || 0).toLocaleString('vi-VN') + '₫';
  const n0 = (n) => (Number(n) || 0).toLocaleString('vi-VN');
  const pct = (x) => (x == null || x === '' ? '—' : String(Math.round(Number(x) * 100) / 100).replace('.', ',') + '%');

  async function api(path, body) {
    const opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin' };
    try { const r = await fetch(API + path, opt); const j = await r.json().catch(() => ({})); return j && 'ok' in j ? j : { ok: false, msg: 'Lỗi máy chủ (' + r.status + ')' }; }
    catch { return { ok: false, msg: 'Không kết nối được máy chủ' }; }
  }
  /** Gọi lệnh ghi; báo lỗi / thành công bằng thông báo. */
  async function run(path, body, okMsg) { const r = await api(path, body); if (!r.ok) { toast(r.msg || 'Không thực hiện được', true); return null; } if (okMsg) toast(okMsg); return r; }

  let toastT;
  function toast(msg, err) { const t = $('#aaToast'); t.textContent = msg; t.className = 'aa-toast' + (err ? ' aa-toast--err' : ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200); }

  /** Hộp xác nhận. input: {label, placeholder, required} → trả {ok, value}. */
  function ask({ title, html = '', ok = 'Đồng ý', danger = false, input = null }) {
    const dlg = $('#aaDlg'), f = $('#aaDlgForm');
    f.innerHTML = `<h2>${esc(title)}</h2><div>${html}</div>${input ? `<label style="margin-top:12px">${esc(input.label || '')}<input id="aaDlgIn" autocomplete="off" placeholder="${esc(input.placeholder || '')}"></label>` : ''}
      <div class="aa-btns"><button class="aa-btn aa-btn--light" value="cancel" formnovalidate>Huỷ</button><button class="aa-btn ${danger ? 'aa-btn--danger' : ''}" value="ok" id="aaDlgOk">${esc(ok)}</button></div>`;
    return new Promise((resolve) => {
      const done = () => { dlg.removeEventListener('close', done); resolve({ ok: dlg.returnValue === 'ok', value: ($('#aaDlgIn') || {}).value || '' }); };
      dlg.addEventListener('close', done); dlg.returnValue = ''; dlg.showModal();
      const i = $('#aaDlgIn'); if (i) i.focus(); else $('#aaDlgOk').focus();
    });
  }

  const tag = (label, cls = '') => `<span class="aa-tag ${cls}">${esc(label)}</span>`;
  const kpi = (label, val, sub = '', cls = '') => `<div class="aa-kpi ${cls}"><small>${esc(label)}</small><b>${val}</b>${sub ? `<i>${sub}</i>` : ''}</div>`;
  const empty = (title, sub = '') => `<div class="aa-empty"><b>${esc(title)}</b>${sub ? `<br><span class="aa-small">${sub}</span>` : ''}</div>`;
  const csvLink = (kind, params = {}, label = 'Xuất Excel (CSV)') => `<a class="aa-btn aa-btn--light" href="${API}/export/${kind}?${new URLSearchParams(params)}" download>${esc(label)}</a>`;
  const thisMonth = () => { const d = new Date(Date.now() + 7 * 3600e3); return d.toISOString().slice(0, 7); };

  const TABS = [];
  const AA = { $, $$, esc, money, n0, pct, api, run, toast, ask, tag, kpi, empty, csvLink, thisMonth, perms: {}, actor: '', cache: {},
    tab(key, label, render) { TABS.push({ key, label, render }); },
    go(hash) { if (location.hash === hash) show(); else location.hash = hash; },
    refresh: () => show() };
  window.AA = AA;

  function route() { const h = location.hash.replace(/^#\/?/, ''); const [key, ...rest] = h.split('/'); return { key: key || 'doi-tac', sub: rest.join('/') }; }
  async function show() {
    const { key, sub } = route(); const t = TABS.find((x) => x.key === key) || TABS[0];
    $('#aaTabs').innerHTML = TABS.map((x) => `<a href="#/${x.key}" ${x.key === t.key ? 'aria-current="page"' : ''}>${esc(x.label)}</a>`).join('');
    const body = $('#aaBody'); body.innerHTML = '<p class="aa-muted">Đang tải…</p>';
    try { await t.render(body, sub); } catch (e) { body.innerHTML = `<div class="aa-card">${empty('Có lỗi khi hiển thị', esc(e.message))}</div>`; console.error(e); }
  }
  window.addEventListener('hashchange', show);
  document.addEventListener('DOMContentLoaded', async () => {
    const me = await api('/me');
    if (!me.ok) { $('#aaBody').innerHTML = `<div class="aa-card">${empty('Chưa vào được trang đối tác', esc(me.msg || '') + ' <a href="/admin/login">Đăng nhập quản trị</a>')}</div>`; return; }
    AA.perms = me.perms; AA.actor = me.actor; show();
  });
})();
