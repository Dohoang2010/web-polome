/* Trang /vi-diem: số dư, đang giữ, khả dụng, lịch sử giao dịch điểm (như tab "Ví điểm" trong account.html của shop cũ). */
(() => {
  'use strict';
  const { $, esc, money, num, api, loginBox, errorBox, vnDateTime } = window.TD;
  async function load() {
    const d = await api('/diem');
    if (d.status === 401) { $('#tdView').innerHTML = loginBox('Đăng nhập để xem ví điểm', 'Điểm thưởng được lưu theo số điện thoại tài khoản của bạn.'); return; }
    if (!d.ok) { $('#tdView').innerHTML = errorBox(d.msg); return; }
    const hist = d.history.length ? `<ul class="td-list">${d.history.map((x) => `<li><span>${esc(x.note || x.typeLabel)}<br><small class="td-muted">${vnDateTime(x.at)} · ${esc(x.typeLabel)}${x.orderCode ? ' · đơn ' + esc(x.orderCode) : ''}</small></span>
      <span class="${x.points >= 0 ? 'td-plus' : 'td-minus'}">${x.points >= 0 ? '+' : '−'}${num(Math.abs(x.points))}</span></li>`).join('')}</ul>`
      : '<div class="td-empty"><b>Chưa có giao dịch điểm</b><p>Điểm danh mỗi ngày hoặc giới thiệu bạn bè để nhận điểm.</p></div>';
    const holds = d.holds.length ? `<p class="td-note">Đang giữ ${num(d.held)} điểm cho đơn ${d.holds.map((h) => esc(h.orderCode)).join(', ')}. Điểm được trừ khi đơn được lưu, trả lại nếu đơn huỷ.</p>` : '';
    $('#tdView').innerHTML = `<div class="td-grid td-grid--2">
      <section class="td-card" aria-labelledby="vdH"><h2 id="vdH">Lịch sử điểm</h2>${holds}${hist}</section>
      <aside class="td-card" aria-label="Số dư">
        <small class="td-muted">Điểm dùng được</small><div style="font:700 36px/1.1 var(--td-display);color:var(--td-p-d)">${num(d.available)}</div>
        <p class="td-small td-muted" style="margin:4px 0 12px">1 điểm = ${money(d.pointValue)} · mỗi đơn dùng tối đa ${num(d.maxPercent)}% tiền hàng</p>
        <ul class="td-list"><li><span>Số dư</span><b>${num(d.balance)}</b></li><li><span>Đang giữ cho đơn</span><b>${num(d.held)}</b></li>
          <li><span>Tổng đã nhận</span><b>${num(d.earned)}</b></li><li><span>Đã dùng (tiết kiệm)</span><b>${money(d.saved)}</b></li></ul>
        <div class="td-btns" style="margin-top:12px"><a class="td-btn" href="/san-pham">Mua sắm dùng điểm</a><a class="td-btn td-btn--ghost" href="/gioi-thieu-ban-be">Giới thiệu bạn bè</a></div>
      </aside></div>`;
  }
  document.addEventListener('DOMContentLoaded', load);
})();
