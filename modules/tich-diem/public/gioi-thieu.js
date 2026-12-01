/* Trang /gioi-thieu-ban-be: mã giới thiệu (= SĐT), link ?ref=, câu chia sẻ, danh sách người đã giới thiệu (SĐT che). */
(() => {
  'use strict';
  const { $, esc, num, api, loginBox, errorBox, copy, vnDate } = window.TD;
  const howTo = (c) => `<ol class="td-rules"><li>Gửi mã hoặc link giới thiệu cho bạn bè chưa từng mua ở Polome.</li>
    <li>Bạn bè nhập mã khi tạo tài khoản hoặc khi đặt hàng: được giảm <b>${num(c.giam)}%</b> tiền hàng cho đơn đầu tiên${c.donToiThieu ? ` (đơn từ ${num(c.donToiThieu)}đ)` : ''}.</li>
    <li>Đơn giao thành công: bạn nhận <b>${num(c.thuong)}%</b> giá trị đơn thành điểm (1 điểm = ${num(c.giaTriDiem)}đ).</li>
    <li>Đơn bị huỷ hoặc hoàn hàng thì điểm thưởng được thu hồi. Không tự giới thiệu chính mình.</li></ol>`;

  async function load() {
    const d = await api('/gioi-thieu');
    if (d.status === 401) {
      const c = await api('/gioi-thieu/cau-hinh');
      $('#tdView').innerHTML = (c.ok && c.bat ? `<section class="td-card" style="margin-bottom:16px"><h2>Cách nhận thưởng</h2>${howTo(c)}</section>` : '') + loginBox('Đăng nhập để lấy mã giới thiệu', 'Mã giới thiệu của bạn chính là số điện thoại tài khoản.');
      return;
    }
    if (!d.ok) { $('#tdView').innerHTML = errorBox(d.msg); return; }
    const c = d.config;
    if (!c.bat) { $('#tdView').innerHTML = '<div class="td-card td-empty"><b>Chương trình giới thiệu đang tạm dừng</b><p>Bạn quay lại sau nhé.</p></div>'; return; }
    const share = navigator.share ? '<button class="td-btn" type="button" id="gtShare">Chia sẻ</button>' : '';
    const list = d.list.length ? `<ul class="td-list">${d.list.map((x) => `<li><span>${esc(x.customer)}<br><small class="td-muted">${vnDate(x.createdAt)}</small></span>
      <span>${x.status === 'rewarded' ? `<span class="td-plus">+${num(x.points)}</span>` : `<span class="td-tag ${x.status === 'revoked' ? 'td-tag--no' : ''}">${esc(x.statusLabel)}</span>`}</span></li>`).join('')}</ul>`
      : '<div class="td-empty"><b>Chưa có ai dùng mã của bạn</b><p>Gửi link cho bạn bè để cùng nhận ưu đãi.</p></div>';
    $('#tdView').innerHTML = `<div class="td-grid td-grid--2">
      <div style="display:grid;gap:16px">
        <section class="td-card" aria-labelledby="gtCodeH"><h2 id="gtCodeH">Mã giới thiệu của bạn</h2>
          <div class="td-share">
            <label class="td-small td-muted" for="gtCode">Mã (số điện thoại của bạn)</label>
            <div class="td-field"><input id="gtCode" value="${esc(d.code)}" readonly><button class="td-copy" type="button" data-copy="${esc(d.code)}">Chép mã</button></div>
            <label class="td-small td-muted" for="gtLink">Link giới thiệu</label>
            <div class="td-field"><input id="gtLink" value="${esc(d.link)}" readonly><button class="td-copy" type="button" data-copy="${esc(d.link)}">Chép link</button></div>
            <div class="td-btns" style="margin-top:6px">${share}<button class="td-btn td-btn--ghost" type="button" data-copy="${esc(d.shareText)}">Chép lời mời (dán vào Zalo, Messenger)</button></div>
            <p class="td-small td-muted" style="margin:0">Mã giới thiệu là số điện thoại của bạn: người nhận mã sẽ thấy số này.</p>
          </div></section>
        <section class="td-card" aria-labelledby="gtListH"><h2 id="gtListH">Người bạn đã giới thiệu</h2>${list}</section>
      </div>
      <aside style="display:grid;gap:16px">
        <section class="td-card"><div class="td-stats" style="margin:0"><div class="td-stat"><b>${num(d.count)}</b><small>đã giới thiệu</small></div><div class="td-stat"><b>${num(d.bought)}</b><small>đã mua</small></div><div class="td-stat"><b>${num(d.totalPoints)}</b><small>điểm nhận</small></div></div>
          ${d.myReferrer ? `<p class="td-small td-muted" style="margin:12px 0 0">Bạn được giới thiệu bởi ${esc(d.myReferrer.referrer)} (${esc(d.myReferrer.statusLabel)}).</p>` : ''}</section>
        <section class="td-card"><h2>Cách nhận thưởng</h2>${howTo(c)}<p class="td-small" style="margin:8px 0 0"><a href="/vi-diem">Xem ví điểm →</a></p></section>
      </aside></div>`;
    const s = $('#gtShare'); if (s) s.addEventListener('click', () => navigator.share({ title: 'Polome', text: d.shareText, url: d.link }).catch(() => {}));
  }
  document.addEventListener('click', (e) => { const c = e.target.closest('[data-copy]'); if (c) copy(c.dataset.copy, c); });
  document.addEventListener('DOMContentLoaded', load);
})();
