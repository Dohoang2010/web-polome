/* Trang /vi-voucher: voucher của khách theo trạng thái (như vi-voucher.html của shop cũ). */
(() => {
  'use strict';
  const { $, esc, money, api, loginBox, errorBox, copy, vnDate } = window.TD;
  const TABS = [['AVAILABLE', 'Còn dùng được'], ['RESERVED', 'Đang giữ cho đơn'], ['USED', 'Đã dùng'], ['EXPIRED', 'Hết hạn'], ['REVOKED', 'Đã thu hồi']];
  let data = null; let tab = 'AVAILABLE';

  const scopeText = (s) => (!s || !s.loai || s.loai === 'tatca' ? 'Áp dụng mọi sản phẩm' : s.loai === 'danhmuc' ? 'Áp dụng một số nhóm hàng' : 'Áp dụng một số sản phẩm');
  const card = (v) => `<article class="td-vc ${v.status === 'AVAILABLE' ? '' : 'td-vc--off'}">
    <div class="td-vc-l"><b>${money(v.value)}</b><small>${esc(v.sourceLabel)}</small></div>
    <div class="td-vc-r"><h3>${esc(v.name)}</h3>
      <div>Đơn từ ${money(v.minOrder)} · ${esc(scopeText(v.scope))}</div>
      <div class="td-muted">${v.status === 'AVAILABLE' ? `Hạn dùng đến ${vnDate(v.expiresAt)}` : v.orderCode ? `Đơn ${esc(v.orderCode)}` : `Hạn ${vnDate(v.expiresAt)}`}</div>
      <div style="margin-top:6px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="td-code">${esc(v.code)}</span>
        ${v.status === 'AVAILABLE' ? `<button class="td-copy" type="button" data-copy="${esc(v.code)}">Chép mã</button>` : ''}
        ${v.expiringSoon ? '<span class="td-tag td-tag--warn">Sắp hết hạn</span>' : `<span class="td-tag ${v.status === 'AVAILABLE' ? 'td-tag--ok' : ''}">${esc(v.statusLabel)}</span>`}</div></div></article>`;

  function render() {
    const list = data.list.filter((v) => v.status === tab);
    $('#tdView').innerHTML = `${data.expiringSoon ? `<p class="td-note">Bạn có ${data.expiringSoon} voucher sắp hết hạn trong 3 ngày tới.</p>` : ''}
      <nav class="td-tabs" aria-label="Lọc voucher" style="margin-top:12px">${TABS.map(([k, t]) => `<a href="#${k}" data-tab="${k}" ${k === tab ? 'aria-current="page"' : ''}>${t} (${data.counts[k] || 0})</a>`).join('')}</nav>
      ${list.length ? `<div class="td-vlist">${list.map(card).join('')}</div>` : `<div class="td-card td-empty"><b>${tab === 'AVAILABLE' ? 'Chưa có voucher còn hiệu lực' : 'Không có voucher nào ở mục này'}</b>
        <p>Điểm danh mỗi ngày: ngày đôi và chuỗi 10 / 20 / 30 ngày liên tiếp được tặng voucher.</p><a class="td-btn" href="/diem-danh">Đi điểm danh</a></div>`}
      <p class="td-small td-muted" style="margin-top:14px">Voucher dùng cho đơn từ ${money(data.config.donToiThieu)}, mỗi đơn 1 voucher. Nhập mã ở trang thanh toán (cần đăng nhập đúng số điện thoại đặt hàng).</p>`;
  }
  async function load() {
    const d = await api('/voucher');
    if (d.status === 401) { $('#tdView').innerHTML = loginBox('Đăng nhập để xem ví voucher', 'Voucher điểm danh được lưu theo tài khoản của bạn.'); return; }
    if (!d.ok) { $('#tdView').innerHTML = errorBox(d.msg); return; }
    data = d; const h = location.hash.slice(1); if (TABS.some((x) => x[0] === h)) tab = h; render();
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tab]'); if (t) { e.preventDefault(); tab = t.dataset.tab; history.replaceState(null, '', '#' + tab); render(); return; }
    const c = e.target.closest('[data-copy]'); if (c) copy(c.dataset.copy, c);
  });
  document.addEventListener('DOMContentLoaded', load);
})();
