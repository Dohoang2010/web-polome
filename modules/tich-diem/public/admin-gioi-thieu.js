/* Quản trị › Giới thiệu bạn bè: tổng quan, quan hệ giới thiệu, top người giới thiệu, chạy xử lý ngay, cấu hình (như m-gioi-thieu.js của shop cũ). */
(() => {
  'use strict';
  const { $, esc, money, n0, api, run, ask, tag, kpi, empty, csvLink, can } = window.TA;
  const TT = { linked: '', pending: 'ta-tag--hot', rewarded: 'ta-tag--ok', revoked: 'ta-tag--no' };
  const S = { q: '', tt: '', page: 1 }; const PER = 30;
  const sub = (cur) => `<nav class="ta-sub" aria-label="Giới thiệu"><a href="#/gioi-thieu" ${cur === '' ? 'aria-current="page"' : ''}>Tổng quan</a><a href="#/gioi-thieu/cau-hinh" ${cur === 'cau-hinh' ? 'aria-current="page"' : ''}>Cấu hình</a></nav>`;
  let data = null; let host = null;

  function table() {
    const rows = data.list.filter((x) => (!S.tt || x.status === S.tt) && (!S.q || [x.referee, x.referrer, x.refereeName, x.referrerName, x.orderCode].join(' ').toLowerCase().includes(S.q.toLowerCase())));
    const pages = Math.max(1, Math.ceil(rows.length / PER)); S.page = Math.min(S.page, pages);
    const list = rows.slice((S.page - 1) * PER, S.page * PER);
    $('#gtTbl').innerHTML = !list.length ? empty('Không có dòng nào') : `<div class="ta-tbl"><table class="ta-cards"><thead><tr><th>Người giới thiệu</th><th>Khách được giới thiệu</th><th>Trạng thái</th><th>Đơn</th><th class="ta-num">Giảm</th><th class="ta-num">Điểm thưởng</th><th>Ngày</th></tr></thead><tbody>
      ${list.map((x) => `<tr><td><a href="#/vi-diem/${esc(x.referrer)}"><b>${esc(x.referrerName || x.referrer)}</b></a>${x.referrerName ? `<br><small>${esc(x.referrer)}</small>` : ''}</td>
        <td data-l="Khách">${esc(x.refereeName || '')}<br><small>${esc(x.referee)} · ${esc(x.source)}</small></td><td data-l="Trạng thái">${tag(x.statusLabel, TT[x.status])}${x.note ? `<br><small>${esc(x.note)}</small>` : ''}</td>
        <td data-l="Đơn">${esc(x.orderCode || '—')}${x.base ? `<br><small>${money(x.base)}</small>` : ''}</td><td class="ta-num" data-l="Giảm">${x.discount ? '−' + money(x.discount) + `<br><small>${x.pct}%</small>` : '—'}</td>
        <td class="ta-num" data-l="Điểm thưởng">${x.rewardPoints ? n0(x.rewardPoints) : '—'}${x.rewardPct ? `<br><small>${x.rewardPct}%</small>` : ''}</td><td data-l="Ngày"><small>${esc(x.createdAt)}${x.updatedAt ? '<br>cập nhật ' + esc(x.updatedAt) : ''}</small></td></tr>`).join('')}</tbody></table></div>
      ${pages > 1 ? `<div class="ta-pager">${Array.from({ length: Math.min(pages, 30) }, (_, i) => `<button class="ta-btn ta-btn--sm ${i + 1 === S.page ? '' : 'ta-btn--light'}" type="button" data-gp="${i + 1}">${i + 1}</button>`).join('')}</div>` : ''}`;
  }

  async function overview(el) {
    const d = await api('/gioi-thieu'); if (!d.ok) { el.innerHTML = sub('') + `<div class="ta-card">${empty(d.msg)}</div>`; return; }
    data = d; const c = d.config; const cnt = (s) => d.list.filter((x) => x.status === s).length;
    el.innerHTML = sub('') + `${d.schedulerOk ? '' : `<div class="ta-card" style="border-color:#EFC2C2"><b>Chạy nền chưa thấy hoạt động.</b> <span class="ta-small">Lần chạy gần nhất: ${esc(d.lastRun || 'chưa có')}. Dev cần gọi <code>runScheduled()</code> mỗi 30 phút để trả giữ chỗ quá hạn và cho voucher hết hạn.</span></div>`}
      <div class="ta-kpis">${kpi('Chương trình', c.bat ? 'Đang bật' : 'Đang tắt', `giảm ${c.giam}% đơn đầu · thưởng ${c.thuong}%`, c.bat ? 'ta-kpi--g' : '')}
        ${kpi('Lượt giới thiệu', n0(d.list.length), `${cnt('rewarded')} đã thưởng · ${cnt('pending')} chờ giao`, 'ta-kpi--p')}
        ${kpi('Điểm thưởng giới thiệu', n0(d.totalRewarded), '≈ ' + money(d.totalRewarded * (c.giaTriDiem || 1)))}${kpi('Điểm khách đã dùng', n0(d.totalSpent), '≈ ' + money(d.totalSpent * (c.giaTriDiem || 1)))}</div>
      <div class="ta-2col"><div class="ta-card"><h2>Top người giới thiệu</h2>${d.top.length ? `<div class="ta-tbl"><table><thead><tr><th>#</th><th>Khách</th><th class="ta-num">Đã GT</th><th class="ta-num">Đã mua</th><th class="ta-num">Điểm</th></tr></thead><tbody>
        ${d.top.map((t, i) => `<tr><td>${i + 1}</td><td><a href="#/vi-diem/${esc(t.phone)}"><b>${esc(t.name || '(chưa có tên)')}</b></a><br><small>${esc(t.phone)}</small></td><td class="ta-num">${t.people}</td><td class="ta-num">${t.bought}</td><td class="ta-num"><b>${n0(t.points)}</b></td></tr>`).join('')}</tbody></table></div>` : empty('Chưa có ai giới thiệu')}</div>
      <div class="ta-card"><h2>Xử lý điểm</h2><p class="ta-small">Đơn đã giao → cộng điểm cho người giới thiệu; huỷ / hoàn hàng → hoàn điểm khách đã dùng, thu hồi điểm thưởng. Việc này chạy tự động khi Polome đổi trạng thái đơn; chạy nền mỗi 30 phút dọn giữ chỗ quá ${n0(c.giuChoGio)} giờ và voucher hết hạn.</p>
        <p class="ta-small ta-muted">Lần chạy nền gần nhất: ${esc(d.lastRun || 'chưa có')}</p>${can('referral.update') ? '<button class="ta-btn" type="button" id="gtRun">Chạy xử lý ngay</button>' : ''}</div></div>
      <div class="ta-card"><div class="ta-head"><h2>Quan hệ giới thiệu</h2>${can('referral.export') ? csvLink('gioi-thieu') : ''}</div>
        <div class="ta-filters"><label>Tìm (SĐT, tên, mã đơn)<input id="gtQ" value="${esc(S.q)}"></label><label>Trạng thái<select id="gtTT"><option value="">Tất cả</option>${Object.keys(TT).map((k) => `<option value="${k}" ${S.tt === k ? 'selected' : ''}>${esc((d.list.find((x) => x.status === k) || {}).statusLabel || { linked: 'Đã liên kết', pending: 'Chờ giao', rewarded: 'Đã thưởng', revoked: 'Đã thu hồi' }[k])}</option>`).join('')}</select></label></div>
        <div id="gtTbl"></div></div>`;
    table();
  }

  async function config(el) {
    const d = await api('/gioi-thieu/cau-hinh'); if (!d.ok) { el.innerHTML = sub('cau-hinh') + `<div class="ta-card">${empty(d.msg)}</div>`; return; }
    const c = d.config; const ro = can('referral_settings.update') ? '' : 'disabled';
    const f = (id, label, v, extra = '') => `<label>${esc(label)}<input id="${id}" type="number" value="${esc(v)}" ${extra}></label>`;
    el.innerHTML = sub('cau-hinh') + `<form class="ta-card" id="gcForm"><fieldset ${ro} style="border:0;padding:0;margin:0">
      <label class="ta-check"><input type="checkbox" id="gcBat" ${c.bat ? 'checked' : ''}><span>Bật chương trình giới thiệu</span></label>
      <label class="ta-check"><input type="checkbox" id="gcXT" ${c.canXacThuc ? 'checked' : ''}><span>Người mới phải đăng nhập đúng SĐT đặt hàng mới được giảm<small>Shop cũ: tắt (chỉ bắt buộc với dùng điểm / voucher)</small></span></label>
      <div class="ta-grid">${f('gcGiam', '% giảm đơn đầu cho người được giới thiệu (0–50)', c.giam, 'min="0" max="50" step="0.5"')}${f('gcThuong', '% giá trị đơn thưởng người giới thiệu (0–50)', c.thuong, 'min="0" max="50" step="0.5"')}
        ${f('gcGtd', '1 điểm = bao nhiêu đồng', c.giaTriDiem, 'min="0.01" step="0.01"')}${f('gcMax', 'Mỗi đơn dùng điểm tối đa (% tiền hàng)', c.diemToiDaPhanTram, 'min="0" max="100"')}
        ${f('gcMin', 'Tiền hàng tối thiểu để được giảm giới thiệu (đ)', c.donToiThieu, 'min="0" step="1000"')}${f('gcGiu', 'Giữ ưu đãi tối đa (giờ) nếu chưa thấy đơn', c.giuChoGio, 'min="1" max="720"')}
        ${f('gcTheo', 'Theo dõi hoàn hàng (ngày) sau khi thưởng / dùng điểm', c.theoDoiNgay, 'min="1" max="365"')}${f('gcNho', 'Nhớ link ?ref= trên máy khách (ngày)', c.nhoLinkNgay, 'min="1" max="365"')}</div>
      <label>Lời mời chia sẻ ({giam} {ma} {link} {shop})<textarea id="gcText" rows="3" maxlength="300">${esc(c.noiDungChiaSe)}</textarea></label>
      <p class="ta-note">Mã giới thiệu = số điện thoại của người giới thiệu (như shop cũ). Người được giới thiệu: khách mới chưa từng mua, chỉ 1 lần cho đơn đầu. Không tự giới thiệu chính mình. Khách bị khoá không giới thiệu / nhận ưu đãi.</p>
      <div class="ta-btns" style="margin-top:12px">${ro ? '<span class="ta-muted ta-small">Bạn chỉ có quyền xem.</span>' : '<button class="ta-btn" type="submit">Lưu cấu hình</button>'}</div></fieldset></form>`;
    $('#gcForm').addEventListener('submit', async (e) => {
      e.preventDefault(); const v = (id) => $('#' + id).value;
      const body = { bat: $('#gcBat').checked, canXacThuc: $('#gcXT').checked, giam: v('gcGiam'), thuong: v('gcThuong'), giaTriDiem: v('gcGtd'), diemToiDaPhanTram: v('gcMax'), donToiThieu: v('gcMin'), giuChoGio: v('gcGiu'), theoDoiNgay: v('gcTheo'), nhoLinkNgay: v('gcNho'), noiDungChiaSe: v('gcText') };
      if (await run('/gioi-thieu/cau-hinh', body, 'Đã lưu cấu hình giới thiệu')) config(el);
    });
  }

  window.TA.tab('gioi-thieu', 'Giới thiệu bạn bè', ['referral.view', 'referral_settings.view'], async (el, s) => { host = el; if (s === 'cau-hinh' || !can('referral.view')) await config(el); else await overview(el); });
  document.addEventListener('input', (e) => { if (e.target.id === 'gtQ') { S.q = e.target.value; S.page = 1; table(); } });
  document.addEventListener('change', (e) => { if (e.target.id === 'gtTT') { S.tt = e.target.value; S.page = 1; table(); } });
  document.addEventListener('click', async (e) => {
    const gp = e.target.closest('[data-gp]'); if (gp) { S.page = Number(gp.dataset.gp); table(); }
    if (e.target.id === 'gtRun') { const a = await ask({ title: 'Chạy xử lý ngay?', html: 'Trả giữ chỗ quá hạn, cho voucher hết hạn, đưa giới thiệu "Chờ giao" không còn đơn về "Đã liên kết".' }); if (a.ok) { const r = await run('/gioi-thieu/xu-ly', {}); if (r) { window.TA.toast(`Xong: ${r.expired} voucher hết hạn, ${r.released} giữ chỗ trả lại, ${r.relinked} giới thiệu mở lại`); overview(host); } } }
  });
})();
