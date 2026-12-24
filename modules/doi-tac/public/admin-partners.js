/* Quản trị › Đối tác – tab "Đối tác" (duyệt / từ chối / khoá) và tab "Đơn & nguồn" (bằng chứng lượt bấm, gán tay). */
(() => {
  'use strict';
  const { esc, money, n0, pct, api, run, ask, tag, kpi, empty, csvLink } = window.AA;
  const AA = window.AA;
  const ST = { pending: 'aa-tag--hot', approved: 'aa-tag--ok', rejected: 'aa-tag--no', locked: 'aa-tag--no' };
  const OST = { pending: 'aa-tag--hot', delivered: 'aa-tag--ok', cancelled: 'aa-tag--no', returned: 'aa-tag--no', not_counted: '' };
  const TAX = { individual: 'Cá nhân – khấu trừ TNCN', commit08: 'Cam kết 08/CK-TNCN', business: 'DN / HKD xuất hoá đơn' };
  const SRC = { link: 'Qua link', other_device: 'Qua link – khác máy', zalo: 'Zalo có mã đối tác', manual: 'Gán tay', self: 'Tự mua' };
  const PST = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối', locked: 'Đã khoá' };
  const OSTL = { pending: 'Chờ giao', delivered: 'Đã giao', cancelled: 'Đã huỷ', returned: 'Hoàn hàng', not_counted: 'Không tính' };
  const linkify = (s) => esc(s || '—').replace(/(https?:\/\/[^\s,<]+)/g, '<a href="$1" target="_blank" rel="noopener nofollow">$1</a>');

  /* ================= ĐỐI TÁC ================= */
  const P = { q: '', st: '' };
  AA.tab('doi-tac', 'Đối tác', async (b) => {
    const d = await api('/partners'); if (!d.ok) { b.innerHTML = `<div class="aa-card">${empty('Chưa tải được', esc(d.msg))}</div>`; return; }
    const draw = () => {
      const all = d.list; const s = (k) => all.reduce((a, x) => a + (x.stats[k] || 0), 0); const wait = all.filter((x) => x.status === 'pending').length;
      const k = P.q.trim().toLowerCase();
      const list = all.filter((x) => (!P.st || x.status === P.st) && (!k || [x.code, x.name, x.phone, x.email].join(' ').toLowerCase().includes(k)));
      const up = AA.perms.update;
      b.innerHTML = `<div class="aa-kpis">${kpi('Đối tác', n0(all.length), wait ? `${wait} đang chờ duyệt` : 'không có đăng ký chờ duyệt', wait ? 'aa-kpi--p' : '')}
          ${kpi('Lượt bấm link', n0(s('clicks')))}${kpi('Đơn qua đối tác', n0(s('orders')), s('clicks') ? `chuyển đổi ${(s('orders') / s('clicks') * 100).toFixed(1).replace('.', ',')}%` : '', 'aa-kpi--g')}
          ${kpi('Doanh thu qua đối tác', money(s('revenue')), 'tiền hàng khách trả')}${kpi('Hoa hồng phát sinh', money(s('commission')), 'chờ giao + đã giao', 'aa-kpi--p')}</div>
        <div class="aa-card"><div class="aa-head"><h2>Danh sách đối tác</h2><div class="aa-btns">${csvLink('partners')}</div></div>
          <div class="aa-filters"><label>Tìm<input id="pQ" type="search" placeholder="Mã, tên, SĐT, email…" value="${esc(P.q)}" autocomplete="off"></label>
            <label>Trạng thái<select id="pSt"><option value="">Mọi trạng thái</option>${Object.entries(PST).map(([v, t]) => `<option value="${v}" ${P.st === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
          ${all[0] && all[0].masked ? '<p class="aa-note">CCCD và số tài khoản đang được che. Chỉ người có quyền thanh toán đối tác xem đủ (mỗi lần xem được ghi nhật ký).</p>' : ''}
          ${list.length ? `<div class="aa-tbl"><table class="aa-cards"><thead><tr><th>Đối tác</th><th>Kênh bán</th><th>Nhận tiền / thuế</th><th class="aa-num">Bấm</th><th class="aa-num">Đơn</th><th class="aa-num">Doanh thu</th><th class="aa-num">Hoa hồng</th><th>Trạng thái</th><th></th></tr></thead><tbody>
            ${list.map((x) => `<tr><td><b>${esc(x.code)}</b> · ${esc(x.name)}<br><small>${esc(x.phone)} · ${esc(x.email)}<br>Đăng ký ${esc(x.registered)}${x.approved ? ' · duyệt ' + esc(x.approved) : ''}</small></td>
              <td data-l="Kênh bán"><small>${linkify(x.channel)}</small>${up ? `<br><small>Link /r/${esc(x.code)} mở:</small><br><select data-land="${esc(x.code)}" style="max-width:220px" aria-label="Trang mở khi bấm link của ${esc(x.code)}"><option value="">Trang chủ</option>${(d.products || []).map((p) => `<option value="${esc(p.id)}" ${x.landing === p.id ? 'selected' : ''}>${esc(p.name.slice(0, 60))}</option>`).join('')}</select>` : ''}</td>
              <td data-l="Nhận tiền"><small>${esc(x.bankName)} ${esc(x.bankAccount)}<br>${esc(x.accountHolder)}<br>CCCD/MST ${esc(x.idNumber)}</small><br>
                ${up ? `<select data-tax="${esc(x.code)}" aria-label="Hình thức thuế của ${esc(x.code)}">${Object.entries(TAX).map(([v, t]) => `<option value="${v}" ${x.taxType === v ? 'selected' : ''}>${t}</option>`).join('')}</select>` : esc(TAX[x.taxType] || '')}</td>
              <td class="aa-num" data-l="Bấm">${n0(x.stats.clicks)}</td><td class="aa-num" data-l="Đơn">${n0(x.stats.orders)}</td>
              <td class="aa-num" data-l="Doanh thu">${money(x.stats.revenue)}</td><td class="aa-num" data-l="Hoa hồng"><b>${money(x.stats.commission)}</b></td>
              <td data-l="Trạng thái">${tag(x.statusLabel, ST[x.status])}${x.note ? `<br><small>${esc(x.note)}</small>` : ''}</td>
              <td data-l="Thao tác"><div class="aa-btns">${!up ? '' : x.status === 'pending' ? `<button class="aa-btn aa-btn--sm" data-act="approve" data-code="${esc(x.code)}">Duyệt</button><button class="aa-btn aa-btn--sm aa-btn--light" data-act="reject" data-code="${esc(x.code)}">Từ chối</button>`
                : x.status === 'approved' ? `<a class="aa-btn aa-btn--sm aa-btn--light" href="#/chien-dich/moi-${esc(x.code)}">Hoa hồng riêng</a><button class="aa-btn aa-btn--sm aa-btn--danger" data-act="lock" data-code="${esc(x.code)}">Khoá</button>`
                : x.status === 'locked' ? `<button class="aa-btn aa-btn--sm aa-btn--light" data-act="unlock" data-code="${esc(x.code)}">Mở khoá</button>`
                : `<button class="aa-btn aa-btn--sm aa-btn--light" data-act="approve" data-code="${esc(x.code)}">Duyệt lại</button>`}</div></td></tr>`).join('')}
          </tbody></table></div>` : empty(all.length ? 'Không thấy đối tác phù hợp' : 'Chưa có đối tác', all.length ? '' : 'Chia sẻ trang /doi-tac để mời đối tác đăng ký.')}</div>`;
    };
    draw();
    b.oninput = (e) => { if (e.target.id === 'pQ') { P.q = e.target.value; const pos = e.target.selectionStart; draw(); const i = document.getElementById('pQ'); i.focus(); i.setSelectionRange(pos, pos); } };
    b.onchange = async (e) => {
      if (e.target.id === 'pSt') { P.st = e.target.value; draw(); }
      const t = e.target.closest('[data-tax]'); if (t && await run('/partners/' + encodeURIComponent(t.dataset.tax), { action: 'update', taxType: t.value }, 'Đã đổi hình thức thuế')) AA.refresh();
      const l = e.target.closest('[data-land]'); if (l && await run('/partners/' + encodeURIComponent(l.dataset.land), { action: 'update', landing: l.value }, 'Đã đổi trang mở khi bấm link')) AA.refresh();
    };
    b.onclick = async (e) => {
      const btn = e.target.closest('[data-act]'); if (!btn) return; const code = btn.dataset.code, act = btn.dataset.act;
      const text = { approve: ['Duyệt đối tác?', 'Đối tác nhận email kèm mã và lấy link được ngay.', 'Duyệt', false], reject: ['Từ chối đăng ký?', 'Đối tác nhận email báo kết quả.', 'Từ chối', true],
        lock: ['Khoá đối tác?', 'Link của đối tác ngừng ghi nhận đơn mới. Hoa hồng đã phát sinh vẫn được xử lý và trả.', 'Khoá', true], unlock: ['Mở khoá đối tác?', 'Link ghi nhận đơn trở lại.', 'Mở khoá', false] }[act];
      const r = await ask({ title: text[0], html: `<b>${esc(code)}</b> – ${text[1]}`, ok: text[2], danger: text[3], input: act === 'reject' ? { label: 'Lý do (gửi kèm email, không bắt buộc)' } : null });
      if (!r.ok) return;
      if (await run('/partners/' + encodeURIComponent(code), { action: act, note: act === 'reject' ? r.value : undefined }, 'Đã cập nhật')) AA.refresh();
    };
  });

  /* ================= ĐƠN & NGUỒN ================= */
  const O = { month: '', partner: '', source: '', status: '', page: 1 };
  const gap = (m) => (m == null ? '' : m < 120 ? m + ' phút' : m < 2880 ? Math.round(m / 60) + ' giờ' : Math.round(m / 1440) + ' ngày');
  AA.tab('don', 'Đơn & nguồn', async (b) => {
    const d = await api('/orders?' + new URLSearchParams({ month: O.month, partner: O.partner, source: O.source, status: O.status }));
    if (!d.ok) { b.innerHTML = `<div class="aa-card">${empty('Chưa tải được', esc(d.msg))}</div>`; return; }
    const per = 30; const pages = Math.max(1, Math.ceil(d.list.length / per)); O.page = Math.min(O.page, pages);
    const rows = d.list.slice((O.page - 1) * per, O.page * per);
    b.innerHTML = `${AA.perms.update ? `<details class="aa-card"><summary>Gán tay đơn Zalo / gọi điện cho đối tác</summary>
        <div class="aa-grid" style="margin-top:12px"><label>Mã đơn *<input id="gMa" placeholder="Mã đơn Polome"></label><label>SĐT khách *<input id="gSdt" inputmode="numeric"></label>
          <label>Đối tác *<select id="gDt"><option value="">Chọn…</option>${d.partners.map((x) => `<option value="${esc(x.code)}">${esc(x.code)} · ${esc(x.name)}</option>`).join('')}</select></label>
          <label>Tiền hàng (sau giảm, không ship) *<input id="gTien" type="number" min="0" step="1000"></label>
          <label>Nguồn<select id="gNguon"><option value="zalo">Zalo có mã đối tác</option><option value="manual">Gán tay khác</option></select></label>
          <label>% riêng (để trống = theo cấu hình)<input id="gPt" type="number" min="0" max="50" step="0.5"></label>
          <label>Sản phẩm (ghi chú)<input id="gSp" placeholder="VD: Miến gà ×2"></label><label>Lý do *<input id="gLyDo" placeholder="VD: khách nhắn Zalo kèm mã MAITHU"></label></div>
        <div class="aa-btns" style="margin-top:10px"><button class="aa-btn" id="gLuu">Gán đơn</button><span class="aa-muted aa-small">Đơn gán tay xử lý giao / huỷ / hoàn như đơn web. Ghi nhật ký người gán.</span></div></details>` : ''}
      <div class="aa-card"><h2>Theo nguồn${O.month ? ' – tháng ' + esc(O.month.split('-').reverse().join('/')) : ''}</h2>
        ${Object.keys(d.bySource).length ? `<div class="aa-tbl"><table><thead><tr><th>Nguồn</th><th class="aa-num">Số đơn</th><th class="aa-num">Tiền hàng (trừ huỷ)</th><th class="aa-num">Hoa hồng (trừ huỷ)</th></tr></thead><tbody>
          ${Object.entries(d.bySource).map(([, v]) => `<tr><td>${esc(v.label)}</td><td class="aa-num">${n0(v.orders)}</td><td class="aa-num">${money(v.goods)}</td><td class="aa-num"><b>${money(v.commission)}</b></td></tr>`).join('')}</tbody></table></div>` : empty('Chưa có đơn')}</div>
      <div class="aa-card"><div class="aa-head"><h2>Đơn gắn đối tác (${n0(d.total)})</h2>${csvLink('orders', { month: O.month })}</div>
        <div class="aa-filters"><label>Tháng đặt<input id="oMonth" type="month" value="${esc(O.month)}"></label>
          <label>Đối tác<select id="oDt"><option value="">Mọi đối tác</option>${d.partners.map((x) => `<option ${O.partner === x.code ? 'selected' : ''}>${esc(x.code)}</option>`).join('')}</select></label>
          <label>Nguồn<select id="oSrc"><option value="">Mọi nguồn</option>${Object.entries(SRC).map(([v, t]) => `<option value="${v}" ${O.source === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label>Trạng thái<select id="oSt"><option value="">Mọi trạng thái</option>${Object.entries(OSTL).map(([v, t]) => `<option value="${v}" ${O.status === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
        ${rows.length ? `<div class="aa-tbl"><table class="aa-cards"><thead><tr><th>Đơn</th><th>Đối tác</th><th>Nguồn & bằng chứng</th><th class="aa-num">Tiền tính HH</th><th class="aa-num">Hoa hồng</th><th>Trạng thái</th><th>Kỳ</th></tr></thead><tbody>
          ${rows.map((x) => `<tr><td><b>${esc(x.code)}</b><br><small>${esc(x.date)} · ${esc(x.phone)}</small>${x.items ? `<br><small>${esc(x.items)}</small>` : ''}</td>
            <td data-l="Đối tác"><b>${esc(x.partnerCode)}</b></td>
            <td data-l="Nguồn">${tag(x.sourceLabel, /link|other/.test(x.source) ? 'aa-tag--ok' : '')}<br><small>${x.clickAt ? `Bấm ${esc(x.clickAt)} → đặt sau ${gap(x.gapMinutes)}` : 'Gán bởi ' + esc(x.assignedBy)}${x.note ? ' · ' + esc(x.note) : ''}</small></td>
            <td class="aa-num" data-l="Tiền tính HH">${money(x.goodsTotal)}<br><small>× ${pct(x.rate)}</small></td><td class="aa-num" data-l="Hoa hồng"><b>${money(x.commission)}</b></td>
            <td data-l="Trạng thái">${tag(x.statusLabel, OST[x.status])}${x.delivered ? `<br><small>giao ${esc(x.delivered)}</small>` : ''}</td>
            <td data-l="Kỳ"><small>${esc(x.periodId || '—')}${x.deductedIn ? '<br>trừ ở ' + esc(x.deductedIn) : ''}</small></td></tr>`).join('')}
        </tbody></table></div>${pages > 1 ? `<div class="aa-pager">${Array.from({ length: pages }, (_, i) => `<button class="aa-btn aa-btn--sm ${i + 1 === O.page ? '' : 'aa-btn--light'}" data-page="${i + 1}">${i + 1}</button>`).join('')}</div>` : ''}`
          : empty('Chưa có đơn nào gắn đối tác')}</div>`;
    b.oninput = null;
    b.onchange = (e) => { const m = { oMonth: 'month', oDt: 'partner', oSrc: 'source', oSt: 'status' }[e.target.id]; if (m) { O[m] = e.target.value; O.page = 1; AA.refresh(); } };
    b.onclick = async (e) => {
      const pg = e.target.closest('[data-page]'); if (pg) { O.page = Number(pg.dataset.page); return AA.refresh(); }
      if (e.target.id !== 'gLuu') return;
      const v = (id) => document.getElementById(id).value.trim();
      const p = { orderCode: v('gMa'), phone: v('gSdt'), partnerCode: v('gDt'), goodsTotal: v('gTien'), source: v('gNguon'), rate: v('gPt'), items: v('gSp'), reason: v('gLyDo') };
      if (!p.orderCode || !p.phone || !p.partnerCode || !p.goodsTotal || p.reason.length < 3) return AA.toast('Nhập đủ mã đơn, SĐT, đối tác, tiền hàng và lý do', true);
      const r = await run('/orders/manual', p); if (r) { AA.toast(r.self ? 'Đã gán – SĐT trùng đối tác nên tính "Tự mua" (0đ)' : `Đã gán đơn cho ${p.partnerCode}: hoa hồng ${money(r.commission)}`); AA.refresh(); }
    };
  });
})();
