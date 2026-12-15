/* Quản trị › Báo cáo – phần chung: gọi API, chọn khoảng ngày, thẻ tab theo quyền, hộp xác nhận, thông báo.
   Các tab đăng ký bằng BC.tab(key, { title, perm, render(el, sub) }). Tiền tố CSS "bc-". */
(() => {
  'use strict';
  const API = '/api/admin-bao-cao';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => (Math.round(Number(n)) || 0).toLocaleString('vi-VN');
  const money = (n) => num(n) + '₫';
  /** Gọn: 1,2tr · 350k */
  const short = (n) => { n = Number(n) || 0; const a = Math.abs(n); return a >= 1e9 ? (n / 1e9).toFixed(1).replace('.0', '').replace('.', ',') + ' tỷ' : a >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '').replace('.', ',') + 'tr' : a >= 1e3 ? Math.round(n / 1e3) + 'k' : String(Math.round(n)); };
  const pct = (x) => (x == null ? '–' : String(x).replace('.', ',') + '%');
  const vn = (ms) => new Date(Number(ms) + 7 * 3600e3);
  const p2 = (n) => String(n).padStart(2, '0');
  const dateVN = (ms) => { if (!ms) return ''; const d = vn(ms); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
  const dtVN = (ms) => { if (!ms) return ''; const d = vn(ms); return `${dateVN(ms)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
  const dayVN = (key) => String(key || '').split('-').reverse().join('/');
  const qs = (o) => { const u = new URLSearchParams(); Object.entries(o || {}).forEach(([k, v]) => { if (v != null && v !== '') u.set(k, v); }); const s = u.toString(); return s ? '?' + s : ''; };

  async function api(path, query) {
    try {
      const r = await fetch(API + path + qs(query), { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      const j = await r.json().catch(() => ({}));
      if (r.status === 403) return { ok: false, msg: j.msg || 'Không có quyền hoặc phiên quản trị đã hết hạn.', denied: true };
      return j && 'ok' in j ? j : { ok: false, msg: 'Lỗi máy chủ (' + r.status + ')' };
    } catch { return { ok: false, msg: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.' }; }
  }
  async function post(path, body) {
    try {
      const r = await fetch(API + path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
      const j = await r.json().catch(() => ({})); return j && 'ok' in j ? j : { ok: false, msg: 'Lỗi máy chủ (' + r.status + ')' };
    } catch { return { ok: false, msg: 'Không kết nối được máy chủ.' }; }
  }
  const csvUrl = (path, query) => API + path + qs(query);

  let toastT;
  function toast(msg, err) { const t = $('#bcToast'); t.textContent = msg; t.className = 'bc-toast' + (err ? ' bc-toast--err' : ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3500); }

  /** Hộp xác nhận; input: {label, placeholder} → trả {ok, value}. */
  function ask({ title, html = '', ok = 'Đồng ý', danger = false, input = null }) {
    const dlg = $('#bcDlg'), f = $('#bcDlgForm');
    f.innerHTML = `<h2>${esc(title)}</h2><div>${html}</div>${input ? `<label class="bc-field">${esc(input.label || '')}<input id="bcDlgIn" maxlength="300" autocomplete="off" placeholder="${esc(input.placeholder || '')}"></label>` : ''}
      <div class="bc-btns"><button class="bc-btn bc-btn--light" value="cancel" formnovalidate>Huỷ</button><button class="bc-btn ${danger ? 'bc-btn--danger' : ''}" value="ok">${esc(ok)}</button></div>`;
    return new Promise((resolve) => {
      const done = () => { dlg.removeEventListener('close', done); resolve({ ok: dlg.returnValue === 'ok', value: ($('#bcDlgIn') || {}).value || '' }); };
      dlg.addEventListener('close', done); dlg.returnValue = ''; dlg.showModal(); ($('#bcDlgIn') || f.querySelector('[value=ok]')).focus();
    });
  }

  // ----- Khoảng ngày dùng chung cho các tab (nhớ trong phiên trình duyệt) -----
  const PRESETS = [['today', 'Hôm nay'], ['7', '7 ngày'], ['30', '30 ngày'], ['90', '3 tháng'], ['180', '6 tháng'], ['365', '1 năm'], ['month', 'Tháng này'], ['custom', 'Tự chọn']];
  let range = { preset: '30', from: '', to: '' };
  try { range = { ...range, ...JSON.parse(sessionStorage.getItem('bc_range') || '{}') }; } catch { /* bỏ qua */ }
  const saveRange = () => { try { sessionStorage.setItem('bc_range', JSON.stringify(range)); } catch { /* bỏ qua */ } };
  /** Thanh chọn khoảng ngày. extra: [[preset, nhãn]] thêm vào đầu (vd ['all','Tất cả']). onChange gọi khi đổi. */
  function rangeBar(onChange, extra = []) {
    const list = [...extra, ...PRESETS];
    if (!list.some(([k]) => k === range.preset)) range.preset = '30';
    const html = `<div class="bc-range" role="group" aria-label="Khoảng thời gian">
      ${list.map(([k, t]) => `<button type="button" class="bc-chip ${range.preset === k ? 'is-on' : ''}" data-preset="${k}" aria-pressed="${range.preset === k}">${t}</button>`).join('')}
      <span class="bc-range__custom" ${range.preset === 'custom' ? '' : 'hidden'}>
        <label>Từ <input type="date" data-r="from" value="${esc(range.from)}"></label>
        <label>đến <input type="date" data-r="to" value="${esc(range.to)}"></label>
        <button type="button" class="bc-btn bc-btn--sm" data-r="go">Xem</button></span></div>`;
    const bind = (root) => {
      root.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
        range.preset = b.dataset.preset; saveRange();
        root.querySelectorAll('[data-preset]').forEach((x) => { x.classList.toggle('is-on', x === b); x.setAttribute('aria-pressed', x === b); });
        root.querySelector('.bc-range__custom').hidden = range.preset !== 'custom';
        if (range.preset !== 'custom' || (range.from && range.to)) onChange();
      }));
      root.querySelector('[data-r=go]').addEventListener('click', () => {
        range.from = root.querySelector('[data-r=from]').value; range.to = root.querySelector('[data-r=to]').value;
        if (!range.from || !range.to) return toast('Chọn đủ ngày bắt đầu và ngày kết thúc', true);
        saveRange(); onChange();
      });
    };
    return { html, bind };
  }
  const rangeQuery = () => (range.preset !== 'custom' ? { preset: range.preset }
    : range.from && range.to ? { preset: 'custom', from: range.from, to: range.to } : { preset: '30' });   // "Tự chọn" chưa chọn ngày: 30 ngày gần nhất (như HCK)

  // ----- Tab -----
  const tabs = {}; let me = null;
  function tab(key, def) { tabs[key] = def; }
  const allowed = (k) => me && (!tabs[k].perm || me.perms[tabs[k].perm]);
  async function route() {
    const [key, ...rest] = (location.hash.slice(1) || '').split('/');
    const first = Object.keys(tabs).find(allowed);
    if (!first) { $('#bcMain').innerHTML = '<div class="bc-card bc-empty">Tài khoản này chưa được cấp quyền xem báo cáo. Nhờ chủ shop cấp quyền.</div>'; return; }
    const k = tabs[key] && allowed(key) ? key : first;
    $$('#bcTabs a').forEach((a) => { const on = a.dataset.tab === k; a.classList.toggle('is-on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.title = tabs[k].title + ' · Báo cáo · Quản trị Polome';
    const el = $('#bcMain'); el.innerHTML = loading();
    try { await tabs[k].render(el, rest.map(decodeURIComponent).join('/')); } catch (e) { el.innerHTML = errBox(e.message); }
    el.focus({ preventScroll: true });
  }
  const loading = (what = 'số liệu') => `<div class="bc-card bc-empty" aria-busy="true">Đang tải ${esc(what)}…</div>`;
  const errBox = (msg) => `<div class="bc-card bc-err" role="alert"><b>Chưa tải được.</b> ${esc(msg || '')} <button type="button" class="bc-btn bc-btn--sm bc-btn--light" data-reload>Tải lại</button></div>`;
  const kpi = (label, value, sub = '', tone = '') => `<div class="bc-kpi ${tone}"><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const tag = (status, label) => `<span class="bc-tag bc-tag--${esc(status)}">${esc(label)}</span>`;
  const delta = (c) => { if (!c) return ''; if (c.pct == null) return c.prev ? '' : '<em class="bc-d">kỳ trước chưa có</em>';
    return `<em class="bc-d ${c.pct > 0 ? 'bc-d--up' : c.pct < 0 ? 'bc-d--down' : ''}">${c.pct > 0 ? '▲' : c.pct < 0 ? '▼' : '='} ${Math.abs(c.pct)}% so với kỳ trước</em>`; };
  const pager = (page, pages, attr) => (pages > 1 ? `<nav class="bc-pager" aria-label="Trang">${page > 1 ? `<button class="bc-btn bc-btn--light bc-btn--sm" ${attr}="${page - 1}">‹ Trước</button>` : ''}
    <span>Trang ${page}/${pages}</span>${page < pages ? `<button class="bc-btn bc-btn--light bc-btn--sm" ${attr}="${page + 1}">Sau ›</button>` : ''}</nav>` : '');

  async function start() {
    const r = await api('/me');
    if (!r.ok) { $('#bcMain').innerHTML = errBox(r.msg); return; }
    me = r; window.BC.me = r;
    $('#bcWho').textContent = r.actor || '';
    $('#bcTabs').innerHTML = Object.entries(tabs).filter(([k]) => allowed(k)).map(([k, t]) => `<a href="#${k}" data-tab="${k}">${esc(t.title)}</a>`).join('');
    addEventListener('hashchange', route); route();
  }

  window.BC = { $, $$, esc, num, money, short, pct, dateVN, dtVN, dayVN, api, post, csvUrl, toast, ask, rangeBar, rangeQuery, tab, kpi, tag, delta, pager, loading, errBox, go: (h) => { location.hash = h; }, me: null };
  document.addEventListener('click', (e) => { if (e.target.closest('[data-reload]')) location.reload(); });
  document.addEventListener('DOMContentLoaded', start);
})();
