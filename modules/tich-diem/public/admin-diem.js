/* Quản trị › Ví điểm (danh sách ví, sổ giao dịch, giữ chỗ, cộng / trừ điểm tay có lý do) và Nhật ký thao tác. */
(() => {
  'use strict';
  const { $, esc, money, n0, api, run, ask, tag, kpi, empty, csvLink, can } = window.TA;
  const S = { q: '' }; let wallets = null; let host = null;
  const LOAI = { EARN: 'ta-tag--ok', SPEND: '', REFUND: 'ta-tag--ok', REVERSE: 'ta-tag--no', ADJUSTMENT: 'ta-tag--hot' };

  function walletTable() {
    const rows = wallets.filter((x) => !S.q || (x.phone + ' ' + (x.name || '')).toLowerCase().includes(S.q.toLowerCase())).slice(0, 300);
    $('#vdTbl').innerHTML = !rows.length ? empty('Chưa có ví nào') : `<div class="ta-tbl"><table class="ta-cards"><thead><tr><th>Khách</th><th class="ta-num">Số dư</th><th class="ta-num">Đang giữ</th><th class="ta-num">Khả dụng</th><th class="ta-num">Tổng nhận</th><th class="ta-num">Tổng dùng</th><th>Gần nhất</th><th></th></tr></thead><tbody>
      ${rows.map((x) => `<tr><td><a href="#/vi-diem/${esc(x.phone)}"><b>${esc(x.name || '(chưa có tên)')}</b></a><br><small>${esc(x.phone)}</small></td><td class="ta-num" data-l="Số dư"><b>${n0(x.balance)}</b></td><td class="ta-num" data-l="Đang giữ">${n0(x.held)}</td>
        <td class="ta-num" data-l="Khả dụng">${n0(x.available)}</td><td class="ta-num" data-l="Tổng nhận">${n0(x.earned)}</td><td class="ta-num" data-l="Tổng dùng">${n0(x.spent)}</td><td data-l="Gần nhất"><small>${esc(x.lastAt)}</small></td>
        <td><a class="ta-btn ta-btn--light ta-btn--sm" href="#/vi-diem/${esc(x.phone)}">Lịch sử</a></td></tr>`).join('')}</tbody></table></div>`;
  }
  const adjustForm = (phone) => can('points.adjust') ? `<form class="ta-card" id="adjForm"><h2>Cộng / trừ điểm tay</h2><div class="ta-grid">
      <label>SĐT khách<input id="adjPhone" inputmode="numeric" required value="${esc(phone || '')}"></label><label>Số điểm (âm = trừ)<input id="adjPts" type="number" required step="1" placeholder="vd 5000 hoặc -2000"></label></div>
      <label>Lý do (bắt buộc, ghi vào sổ và nhật ký)<input id="adjWhy" required minlength="3" maxlength="200" placeholder="vd: bù điểm đơn lỗi giao hàng"></label>
      <div class="ta-btns" style="margin-top:10px"><button class="ta-btn" type="submit">Ghi điều chỉnh</button><span class="ta-small ta-muted">Không trừ quá số dư. Bấm 2 lần cũng chỉ ghi 1 lần.</span></div></form>` : '';

  async function list(el) {
    const d = await api('/diem'); if (!d.ok) { el.innerHTML = `<div class="ta-card">${empty(d.msg)}</div>`; return; }
    wallets = d.list; const sum = (k) => wallets.reduce((t, x) => t + (Number(x[k]) || 0), 0);
    el.innerHTML = `<div class="ta-kpis">${kpi('Số ví', n0(wallets.length), '', 'ta-kpi--p')}${kpi('Tổng số dư', n0(sum('balance')), 'điểm khách đang có')}${kpi('Đang giữ cho đơn', n0(sum('held')))}${kpi('Tổng đã dùng', n0(sum('spent')))}</div>
      ${adjustForm('')}<div class="ta-card"><div class="ta-head"><h2>Ví điểm khách</h2><div class="ta-btns"><a class="ta-btn ta-btn--light" href="#/vi-diem/tat-ca">Mọi giao dịch</a>${can('points.export') ? csvLink('vi-diem') : ''}</div></div>
      <div class="ta-filters"><label>Tìm SĐT / tên<input id="vdQ" value="${esc(S.q)}"></label></div><div id="vdTbl"></div></div>`;
    walletTable();
  }
  async function detail(el, phone) {
    const all = phone === 'tat-ca'; const d = await api('/diem/lich-su' + (all ? '' : '?sdt=' + encodeURIComponent(phone)));
    if (!d.ok) { el.innerHTML = `<div class="ta-card">${empty(d.msg)}</div>`; return; }
    const w = d.wallet;
    el.innerHTML = `<p><a href="#/vi-diem">← Tất cả ví</a></p>${all ? '<h2>Mọi giao dịch điểm (1.000 dòng mới nhất)</h2>' : `<h2>${esc(d.name || '(chưa có tên)')} · ${esc(d.phone)}</h2>
      <div class="ta-kpis">${kpi('Số dư', n0(w.balance), '', 'ta-kpi--p')}${kpi('Đang giữ', n0(w.held))}${kpi('Khả dụng', n0(w.available), '', 'ta-kpi--g')}${kpi('Tổng nhận', n0(w.earned))}${kpi('Tổng dùng', n0(w.spent))}</div>${adjustForm(d.phone)}`}
      <div class="ta-card"><div class="ta-head"><h2>Sổ giao dịch</h2>${can('points.export') ? csvLink('giao-dich', all ? {} : { sdt: d.phone }) : ''}</div>${!d.ledger.length ? empty('Chưa có giao dịch') : `<div class="ta-tbl"><table class="ta-cards"><thead><tr><th>Thời gian</th>${all ? '<th>SĐT</th>' : ''}<th>Loại</th><th class="ta-num">Điểm</th><th class="ta-num">Trước → sau</th><th>Nội dung</th><th>Người tạo</th></tr></thead><tbody>
      ${d.ledger.map((x) => `<tr><td><small>${esc(x.at)}</small><br><small>${esc(x.id)}</small></td>${all ? `<td data-l="SĐT"><a href="#/vi-diem/${esc(x.phone)}">${esc(x.phone)}</a></td>` : ''}<td data-l="Loại">${tag(x.typeLabel, LOAI[x.type])}</td>
        <td class="ta-num ${x.points >= 0 ? 'ta-plus' : 'ta-minus'}" data-l="Điểm">${x.points >= 0 ? '+' : ''}${n0(x.points)}</td><td class="ta-num" data-l="Trước → sau"><small>${n0(x.before)} → ${n0(x.after)}</small></td><td data-l="Nội dung">${esc(x.note)}${x.refId && x.refType === 'ORDER' ? `<br><small>đơn ${esc(x.refId)}</small>` : ''}</td><td data-l="Người tạo"><small>${esc(x.by)}</small></td></tr>`).join('')}</tbody></table></div>`}</div>
      <div class="ta-card"><h2>Giữ chỗ theo đơn</h2>${!d.holds.length ? empty('Chưa có') : `<div class="ta-tbl"><table class="ta-cards"><thead><tr><th>Mã giữ chỗ</th><th>Đơn</th><th class="ta-num">Điểm</th><th class="ta-num">Giảm GT</th><th>Voucher</th><th>Trạng thái</th><th>Lúc</th></tr></thead><tbody>
      ${d.holds.map((h) => `<tr><td><small>${esc(h.id)}</small>${all ? `<br><small>${esc(h.phone)}</small>` : ''}</td><td data-l="Đơn">${esc(h.orderCode)}<br><small>${money(h.orderTotal)}</small></td><td class="ta-num" data-l="Điểm">${n0(h.points)}</td><td class="ta-num" data-l="Giảm GT">${h.refDiscount ? '−' + money(h.refDiscount) : '—'}</td>
        <td data-l="Voucher">${h.voucherCode ? `${esc(h.voucherCode)}<br><small>−${money(h.voucherDiscount)}</small>` : '—'}</td><td data-l="Trạng thái">${tag(h.statusLabel, h.status === 'used' ? 'ta-tag--ok' : h.status === 'held' ? 'ta-tag--hot' : '')}${h.note ? `<br><small>${esc(h.note)}</small>` : ''}</td><td data-l="Lúc"><small>${esc(h.at)}${h.processedAt ? '<br>xử lý ' + esc(h.processedAt) : ''}</small></td></tr>`).join('')}</tbody></table></div>`}</div>`;
  }

  window.TA.tab('vi-diem', 'Ví điểm', ['points.view'], async (el, s) => { host = el; if (s) await detail(el, decodeURIComponent(s)); else await list(el); });
  window.TA.tab('nhat-ky', 'Nhật ký', ['loyalty.view', 'referral.view', 'points.view'], async (el) => {
    const d = await api('/nhat-ky'); if (!d.ok) { el.innerHTML = `<div class="ta-card">${empty(d.msg)}</div>`; return; }
    el.innerHTML = `<div class="ta-card"><h2>Nhật ký thao tác (300 dòng mới nhất)</h2>${!d.list.length ? empty('Chưa có') : `<div class="ta-tbl"><table class="ta-cards"><thead><tr><th>Lúc</th><th>Việc</th><th>Ai / khách</th><th>Chi tiết</th></tr></thead><tbody>
      ${d.list.map((x) => `<tr><td><small>${esc(x.at)}</small></td><td data-l="Việc">${esc(x.kind)}</td><td data-l="Ai / khách">${esc(x.who)}</td><td data-l="Chi tiết"><small>${esc(x.text)}</small></td></tr>`).join('')}</tbody></table></div>`}</div>`;
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'vdQ' && wallets) { S.q = e.target.value; walletTable(); } });
  document.addEventListener('submit', async (e) => {
    if (e.target.id !== 'adjForm') return; e.preventDefault();
    const phone = $('#adjPhone').value.trim(); const points = Number($('#adjPts').value); const reason = $('#adjWhy').value.trim();
    const a = await ask({ title: `${points > 0 ? 'Cộng' : 'Trừ'} ${n0(Math.abs(points))} điểm cho ${phone}?`, html: `Lý do: <b>${esc(reason)}</b>. Giao dịch ghi vào sổ, không xoá được (muốn sửa thì ghi một điều chỉnh ngược lại).`, ok: 'Ghi', danger: points < 0 });
    if (!a.ok) return;
    const requestId = e.target.dataset.rid || (e.target.dataset.rid = 'qt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));   // cùng 1 form = cùng mã → bấm 2 lần chỉ ghi 1 lần
    const r = await run('/diem/dieu-chinh', { phone, points, reason, requestId }, 'Đã ghi điều chỉnh');
    if (r) { const h = location.hash; if (h.startsWith('#/vi-diem/')) detail(host, decodeURIComponent(h.slice(10))); else list(host); }
  });
})();
