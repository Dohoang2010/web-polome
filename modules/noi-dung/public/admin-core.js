/* Lõi trang quản trị "Nội dung & ảnh": gọi API, các tab, thông báo, hộp chọn ảnh. Không thư viện ngoài. */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const API = '/api/noi-dung/admin';
  const TABS = [];
  const ND = window.ND = { $, $$, esc, API, me: null, products: null };

  ND.api = async (method, path, body) => {
    const r = await fetch(API + path, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    let j = {}; try { j = await r.json(); } catch { j = { ok: false, msg: 'Máy chủ trả lời lạ (' + r.status + ')' }; }
    if (r.status === 403) j.msg = j.msg || 'Không có quyền';
    return j;
  };
  let tt; ND.toast = (msg, kind = '') => { const t = $('#ndToast'); t.textContent = msg; t.className = 'nd-toast show ' + kind; clearTimeout(tt); tt = setTimeout(() => { t.className = 'nd-toast'; }, kind === 'err' ? 6000 : 3000); };
  ND.ask = (text, okLabel = 'Đồng ý') => new Promise((res) => {
    const d = $('#ndDlg'); $('#ndDlgBody').innerHTML = `<p>${text}</p><div class="nd-act"><button class="btn btn--primary" value="ok">${esc(okLabel)}</button><button class="btn" value="">Thôi</button></div>`;
    d.onclose = () => res(d.returnValue === 'ok'); d.returnValue = ''; d.showModal();
  });
  ND.warnBox = (list) => (list && list.length ? `<div class="warn" role="alert"><b>Cần xem lại:</b><ul>${list.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>` : '');
  ND.fileToBase64 = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('Không đọc được file')); r.readAsDataURL(file); });
  ND.fmtDate = (ts) => { if (!ts) return ''; const d = new Date(ts); return d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
  /** ms → giá trị ô datetime-local theo giờ Việt Nam */
  ND.toLocalInput = (ts) => { if (!ts) return ''; const d = new Date(ts + 7 * 3600e3); return d.toISOString().slice(0, 16); };
  ND.can = (k) => !!(ND.me && ND.me.perms && ND.me.perms[k]);
  ND.loadProducts = async () => { if (!ND.products) { const r = await ND.api('GET', '/products'); ND.products = r.ok ? r.list : []; } return ND.products; };

  /** Hộp chọn ảnh từ thư viện (dùng cho banner, ảnh đại diện bài, ảnh trong bài, ảnh bìa). Trả bản ghi ảnh hoặc null. */
  ND.pickMedia = () => new Promise(async (res) => {
    const d = $('#ndDlg'); const r = await ND.api('GET', '/media');
    const list = r.ok ? r.list : [];
    $('#ndDlgBody').innerHTML = `<h2>Chọn ảnh trong thư viện</h2><p class="muted small">Chưa có ảnh cần dùng? Mở tab "Thư viện ảnh" để tải lên (bắt buộc ghi mô tả ảnh).</p>
      <div class="grid">${list.map((m) => `<button type="button" class="mi mi--pick" data-pick="${esc(m.id)}"><img src="${esc(m.thumb)}" alt=""><span class="mi__b">${esc(m.alt)}</span></button>`).join('') || '<p>Thư viện chưa có ảnh.</p>'}</div>
      <div class="nd-act" style="margin-top:12px"><button class="btn" value="">Đóng</button></div>`;
    let chosen = null;
    $('#ndDlgBody').onclick = (e) => { const b = e.target.closest('[data-pick]'); if (b) { chosen = list.find((m) => m.id === b.dataset.pick) || null; d.close(); } };
    d.onclose = () => res(chosen); d.showModal();
  });

  /** Đăng ký một tab. render(el, sub) vẽ nội dung; sub = phần sau dấu / trong #tab/sub. */
  ND.tab = (t) => TABS.push(t);
  ND.go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };
  async function route() {
    const [key, ...rest] = (location.hash.slice(1) || '').split('/');
    const vis = TABS.filter((t) => !t.perm || ND.can(t.perm)).sort((a, b) => (a.order || 50) - (b.order || 50));
    const tab = vis.find((t) => t.key === key) || vis[0];
    if (!tab) { $('#ndView').innerHTML = '<p>Tài khoản này chưa có quyền dùng mục nào.</p>'; return; }
    $('#ndTabs').innerHTML = vis.map((t) => `<a href="#${t.key}"${t === tab ? ' aria-current="page"' : ''}>${esc(t.label)}</a>`).join('');
    $('#ndTitle').textContent = tab.title || tab.label; $('#ndAct').innerHTML = '';
    document.title = (tab.title || tab.label) + ' – Quản trị Polome';
    try { await tab.render($('#ndView'), rest.join('/')); } catch (e) { $('#ndView').innerHTML = `<div class="warn">Lỗi: ${esc(e.message)}</div>`; }
  }
  ND.refresh = route;
  document.addEventListener('DOMContentLoaded', () => ND.start());   // không dùng script nội tuyến (hợp với CSP script-src 'self')
  ND.start = async () => {
    const r = await ND.api('GET', '/me');
    if (!r.ok) { $('#ndView').innerHTML = `<div class="warn">${esc(r.msg || 'Phiên quản trị đã hết hạn')}. <a href="/admin/login">Đăng nhập lại</a></div>`; return; }
    ND.me = r; $('#ndWho').textContent = r.actor;
    window.addEventListener('hashchange', route); route();
  };

  /* Tab nhật ký thao tác */
  ND.tab({ key: 'nhat-ky', order: 99, label: 'Nhật ký', title: 'Nhật ký thao tác', perm: 'view', async render(el) {
    const r = await ND.api('GET', '/log');
    el.innerHTML = `<div class="card tbl"><table><thead><tr><th>Lúc</th><th>Người làm</th><th>Việc</th><th>Chi tiết</th></tr></thead><tbody>${(r.list || []).map((l) => `<tr><td>${ND.fmtDate(l.at)}</td><td>${esc(l.actor)}</td><td>${esc(l.action)}</td><td>${esc(l.detail)}</td></tr>`).join('') || '<tr><td colspan="4">Chưa có thao tác nào.</td></tr>'}</tbody></table></div>`;
  } });
})();
