/* Lõi trang quản trị CSKH: gọi API, thông báo, chọn tab theo đường dẫn (/admin/danh-gia | /admin/chat | /admin/goi-lai), số đỏ trên tab. */
(() => {
  'use strict';
  const API = '/api/cskh/admin';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const p2 = (n) => String(n).padStart(2, '0');
  const when = (t) => { if (!t) return ''; const d = new Date(Number(t) + 7 * 36e5); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())} ${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}`; };
  const money = (n) => (Number(n) || 0).toLocaleString('vi-VN') + 'đ';
  let toastT = 0;
  function toast(msg, err) { const t = document.getElementById('caToast'); t.textContent = msg; t.className = 'ca-toast' + (err ? ' is-err' : ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200); }
  async function api(path, opt = {}) {
    const r = await fetch(API + path, { credentials: 'same-origin', ...opt });
    let j = {}; try { j = await r.json(); } catch { /* rỗng */ }
    if (r.status === 401 || r.status === 403) throw new Error(j.msg || 'Không có quyền hoặc phiên quản trị đã hết hạn.');
    if (!r.ok || j.ok === false) throw new Error(j.msg || 'Có lỗi, thử lại sau');
    return j;
  }
  const post = (path, body) => api(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const tabs = {};
  const current = () => (location.pathname.match(/\/admin\/(danh-gia|chat|goi-lai)/) || [])[1] || 'danh-gia';
  let info = null;

  async function refreshSummary() {
    try {
      info = await api('/summary');
      document.querySelectorAll('[data-count]').forEach((b) => { const n = info[b.dataset.count] || 0; b.textContent = n; b.hidden = !n; });
      const ch = info.channels || {}; const on = [ch.zalo && 'Zalo bot', ch.telegram && 'Telegram', ch.email && 'email', ch.host && 'hệ thống Polome'].filter(Boolean);
      document.getElementById('caChannels').textContent = on.length ? `Tin mới đang được báo qua: ${on.join(', ')}.` : 'Chưa cài kênh báo tin mới (Zalo bot / Telegram / email). Xem hướng dẫn trong CLAUDE.md của gói.';
      const total = (info.pendingReviews || 0) + (info.unreadMessages || 0) + (info.newCallbacks || 0);
      document.title = (total ? `(${total}) ` : '') + 'Chăm sóc khách · Quản trị Polome';
    } catch (e) { document.getElementById('caBody').innerHTML = `<div class="ca-card ca-empty">${esc(e.message)} <a href="/admin">Đăng nhập lại</a></div>`; throw e; }
  }

  window.CA = { api, post, esc, when, money, toast, register: (name, fn) => { tabs[name] = fn; }, info: () => info, refreshSummary,
    body: () => document.getElementById('caBody') };

  document.addEventListener('DOMContentLoaded', async () => {
    const tab = current();
    document.querySelectorAll('[data-tab]').forEach((a) => { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); });
    try { await refreshSummary(); } catch { return; }
    const p = info.perms || {}; const allowed = { 'danh-gia': p.review, chat: p.chat, 'goi-lai': p.callback };
    if (!allowed[tab]) { CA.body().innerHTML = '<div class="ca-card ca-empty">Bạn chưa có quyền xem mục này.</div>'; return; }
    if (tabs[tab]) tabs[tab](CA.body());
    setInterval(() => { if (!document.hidden) refreshSummary().catch(() => {}); }, 30000);
  });
})();
