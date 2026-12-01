/* Tab Đơn hàng – danh sách, lọc, tìm, đổi trạng thái có lịch sử, in phiếu, xuất CSV (HCK m-orders.js). */
(() => {
  'use strict';
  const B = window.BC, { esc, money, num } = B;
  const f = { status: '', q: '', page: 1 };
  const picked = new Set();
  const label = (k) => ((B.me.statuses || []).find((s) => s.key === k) || {}).label || k;
  const danger = (k) => ['cancelled', 'return_requested', 'returned'].includes(k);
  const printUrl = (codes, kind) => `${location.pathname.replace(/\/$/, '')}/in?ma=${encodeURIComponent(codes.join(','))}&kieu=${kind}`;

  async function render(el, sub) { return sub ? detail(el, sub) : list(el); }

  // ---------- Danh sách ----------
  async function list(el) {
    const bar = B.rangeBar(() => { f.page = 1; load(el); }, [['all', 'Tất cả']]);
    el.innerHTML = `<div class="bc-card bc-card--flat">${bar.html}
      <form class="bc-filter" id="dhForm" role="search">
        <label class="bc-field bc-grow">Tìm đơn<input type="search" id="dhQ" value="${esc(f.q)}" maxlength="80" placeholder="Mã đơn, tên khách, SĐT, địa chỉ"></label>
        <label class="bc-field">Trạng thái<select id="dhSt"><option value="">Tất cả trạng thái</option>${B.me.statuses.map((s) => `<option value="${s.key}" ${f.status === s.key ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></label>
        <button class="bc-btn">Lọc</button>
        <a class="bc-btn bc-btn--light" id="dhCsv" href="#" download>Xuất CSV</a>
      </form></div><div id="dhBody">${B.loading('đơn hàng')}</div>`;
    bar.bind(el);
    B.$('#dhForm', el).addEventListener('submit', (e) => { e.preventDefault(); f.q = B.$('#dhQ', el).value.trim(); f.status = B.$('#dhSt', el).value; f.page = 1; load(el); });
    B.$('#dhSt', el).addEventListener('change', () => { f.status = B.$('#dhSt', el).value; f.page = 1; load(el); });
    bindList(el, B.$('#dhBody', el));
    await load(el);
  }
  async function load(el) {
    const box = B.$('#dhBody', el); box.innerHTML = B.loading('đơn hàng');
    const query = { ...B.rangeQuery(), status: f.status, q: f.q, page: f.page };
    B.$('#dhCsv', el).href = B.csvUrl('/don-hang.csv', query);
    const d = await B.api('/don-hang', query);
    if (!d.ok) { box.innerHTML = B.errBox(d.msg); return; }
    const s = d.summary.byStatus;
    box.innerHTML = `<div class="bc-kpis">
        ${B.kpi('Số đơn', num(d.summary.count), d.range ? `${B.dayVN(d.range.from)} – ${B.dayVN(d.range.to)}` : 'mọi thời gian')}
        ${B.kpi('Doanh thu', money(d.summary.revenue), 'trừ huỷ / hoàn', 'bc-kpi--main')}
        ${B.kpi('Chờ xác nhận', num(s.pending || 0), s.pending ? 'cần xử lý sớm' : '', s.pending ? 'bc-kpi--warn' : '')}
        ${B.kpi('Đang giao', num(s.shipping || 0))}
        ${B.kpi('Đã giao', num(s.delivered || 0))}
        ${B.kpi('Huỷ / hoàn', num((s.cancelled || 0) + (s.return_requested || 0) + (s.returned || 0)))}
      </div>
      <div class="bc-chips" role="group" aria-label="Lọc nhanh theo trạng thái">${[['', 'Tất cả', d.summary.count], ...B.me.statuses.map((x) => [x.key, x.label, s[x.key] || 0])]
        .map(([k, t, n]) => `<button type="button" class="bc-chip ${f.status === k ? 'is-on' : ''}" data-st="${k}">${esc(t)} <small>${num(n)}</small></button>`).join('')}</div>
      <section class="bc-card bc-card--tbl">
        <div class="bc-card__head"><span>${num(d.total)} đơn${f.q ? ` khớp "${esc(f.q)}"` : ''}</span>
          <span class="bc-row"><span class="bc-muted bc-small" id="dhPicked"></span>
          <button type="button" class="bc-btn bc-btn--light bc-btn--sm" data-print="phieu">In phiếu bán hàng</button>
          <button type="button" class="bc-btn bc-btn--light bc-btn--sm" data-print="dong-goi">In phiếu đóng gói</button></span></div>
        ${d.list.length ? `<div class="bc-tbl-wrap"><table class="bc-tbl bc-tbl--orders"><thead><tr><th><input type="checkbox" id="dhAll" aria-label="Chọn tất cả đơn trong trang"></th><th>Mã đơn</th><th>Thời gian</th><th>Khách</th><th>Sản phẩm</th><th class="bc-num">Tổng</th><th>Trạng thái</th></tr></thead><tbody>
          ${d.list.map((o) => `<tr><td><input type="checkbox" data-pick="${esc(o.code)}" ${picked.has(o.code) ? 'checked' : ''} aria-label="Chọn đơn ${esc(o.code)}"></td>
            <td><a href="#don-hang/${encodeURIComponent(o.code)}"><b>${esc(o.code)}</b></a></td><td>${B.dtVN(o.createdAt)}</td>
            <td>${esc(o.name)}<br><small class="bc-muted">${esc(o.phone)}</small></td><td class="bc-clip" title="${esc(o.items)}">${esc(o.items)}</td>
            <td class="bc-num">${money(o.total)}</td><td>${B.tag(o.status, o.statusLabel)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="bc-empty">Không có đơn nào khớp bộ lọc.</p>'}
        ${B.pager(d.page, d.pages, 'data-page')}</section>`;
    sync(box);
  }
  const sync = (box) => { const t = B.$('#dhPicked', box); if (t) t.textContent = picked.size ? `Đã chọn ${picked.size} đơn` : 'Chưa chọn đơn nào'; };
  /* Gắn sự kiện MỘT lần cho khung danh sách (nội dung bên trong vẽ lại mỗi lần lọc) */
  function bindList(el, box) {
    box.addEventListener('change', (e) => {
      const p = e.target.closest('[data-pick]'); if (p) { if (p.checked) picked.add(p.dataset.pick); else picked.delete(p.dataset.pick); sync(box); }
      if (e.target.id === 'dhAll') { B.$$('[data-pick]', box).forEach((c) => { c.checked = e.target.checked; if (c.checked) picked.add(c.dataset.pick); else picked.delete(c.dataset.pick); }); sync(box); }
    });
    box.addEventListener('click', (e) => {
      const st = e.target.closest('[data-st]'); if (st) { f.status = st.dataset.st; f.page = 1; B.$('#dhSt', el).value = f.status; load(el); return; }
      const pg = e.target.closest('[data-page]'); if (pg) { f.page = Number(pg.dataset.page); load(el); return; }
      const pr = e.target.closest('[data-print]');
      if (pr) { if (!picked.size) return B.toast('Tích chọn đơn cần in trước', true); if (picked.size > 50) return B.toast('In tối đa 50 đơn một lần', true); window.open(printUrl([...picked], pr.dataset.print), '_blank', 'noopener'); }
    });
  }

  // ---------- Chi tiết ----------
  async function detail(el, code) {
    const d = await B.api('/don-hang/' + encodeURIComponent(code));
    if (!d.ok) { el.innerHTML = `<p><a href="#don-hang">← Danh sách đơn</a></p>${B.errBox(d.msg)}`; return; }
    const o = d.order, flow = B.me.mainFlow, step = flow.indexOf(o.status), bad = danger(o.status);
    el.innerHTML = `<p><a href="#don-hang">← Danh sách đơn</a></p>
      <div class="bc-detail">
        <section class="bc-card"><div class="bc-card__head"><h2>Đơn ${esc(o.code)}</h2>${B.tag(o.status, o.statusLabel)}</div>
          <p class="bc-muted">Đặt lúc ${B.dtVN(o.createdAt)} · ${esc(o.payment || 'COD')}</p>
          ${bad ? `<div class="bc-note bc-note--red">Đơn đang ở trạng thái "${esc(o.statusLabel)}" – không tính vào doanh thu và tổng chi tiêu của khách.</div>`
            : `<ol class="bc-steps" aria-label="Tiến trình đơn">${flow.map((k, i) => `<li class="${i < step ? 'is-done' : i === step ? 'is-now' : ''}" ${i === step ? 'aria-current="step"' : ''}>${esc(label(k))}</li>`).join('')}</ol>`}
          ${d.canUpdate ? `<div class="bc-actions"><span class="bc-muted bc-small">Bước tiếp theo:</span>
            ${o.next.map((k) => `<button type="button" class="bc-btn ${danger(k) ? 'bc-btn--danger' : ''}" data-to="${k}">${esc(label(k))}</button>`).join('')}
            <label class="bc-field bc-inline">Chọn trạng thái khác<select id="dhOther"><option value="">—</option>${B.me.statuses.filter((s) => s.key !== o.status).map((s) => `<option value="${s.key}">${esc(s.label)}</option>`).join('')}</select></label></div>
            <p class="bc-muted bc-small">Chọn trạng thái khác chỉ dùng khi bấm nhầm. Mọi lần đổi đều ghi lại người đổi và giờ đổi.</p>` : '<p class="bc-muted bc-small">Tài khoản này chỉ được xem đơn, không đổi trạng thái.</p>'}
          <div class="bc-actions"><a class="bc-btn bc-btn--light" target="_blank" rel="noopener" href="${printUrl([o.code], 'phieu')}">In phiếu bán hàng</a>
            <a class="bc-btn bc-btn--light" target="_blank" rel="noopener" href="${printUrl([o.code], 'dong-goi')}">In phiếu đóng gói</a></div></section>
        <section class="bc-card"><h2>Khách hàng</h2>
          <p><b>${esc(o.customer.name)}</b><br>${o.customer.phone ? `<a href="tel:${esc(o.customer.phone)}">${esc(o.customer.phone)}</a>` : ''}${o.customer.email ? ' · ' + esc(o.customer.email) : ''}</p>
          <p>${esc(o.address)}</p>${o.note ? `<p class="bc-note">Ghi chú của khách: ${esc(o.note)}</p>` : ''}
          ${o.customer.phone && B.me.perms['customer.view'] ? `<p><a href="#khach-hang/${encodeURIComponent(o.customer.phone)}">Xem lịch sử mua của khách →</a></p>` : ''}
          ${d.source ? `<p class="bc-muted bc-small">Nguồn: ${esc(d.source.source)}${d.source.campaign ? ' · ' + esc(d.source.campaign) : ''}${d.source.landing ? ' · vào từ ' + esc(d.source.landing) : ''}</p>` : ''}</section>
        <section class="bc-card bc-span2"><h2>Sản phẩm</h2><div class="bc-tbl-wrap"><table class="bc-tbl"><thead><tr><th>Sản phẩm</th><th class="bc-num">SL</th><th class="bc-num">Đơn giá</th><th class="bc-num">Thành tiền</th></tr></thead><tbody>
          ${o.items.map((it) => `<tr><td>${esc(it.name)}</td><td class="bc-num">${num(it.qty)}</td><td class="bc-num">${money(it.price)}</td><td class="bc-num">${money(it.qty * it.price)}</td></tr>`).join('')}</tbody>
          <tfoot><tr><td colspan="3">Tiền hàng</td><td class="bc-num">${money(o.subtotal)}</td></tr>
          ${o.discount ? `<tr><td colspan="3">Giảm giá${o.coupon ? ' (mã ' + esc(o.coupon) + ')' : ''}</td><td class="bc-num">−${money(o.discount)}</td></tr>` : ''}
          <tr><td colspan="3">Phí ship</td><td class="bc-num">${money(o.shipping)}</td></tr>
          <tr class="bc-total"><td colspan="3">Khách trả</td><td class="bc-num">${money(o.total)}</td></tr></tfoot></table></div></section>
        <section class="bc-card bc-span2"><h2>Lịch sử trạng thái</h2><ol class="bc-timeline">${d.history.slice().reverse().map((h) => `<li><b>${esc(h.label)}</b>
          <span class="bc-muted">${B.dtVN(h.at)} · ${esc(h.by || '')}${h.fromLabel ? ` · từ "${esc(h.fromLabel)}"` : ''}</span>${h.note ? `<span>${esc(h.note)}</span>` : ''}</li>`).join('')}</ol></section>
      </div>`;
    const change = async (to) => {
      const r0 = await B.ask({ title: 'Đổi trạng thái đơn?', ok: 'Đổi', danger: danger(to),
        html: `Chuyển đơn <b>${esc(o.code)}</b> từ "${esc(o.statusLabel)}" sang <b>${esc(label(to))}</b>?${danger(to) ? '<br><span class="bc-muted">Đơn huỷ / hoàn sẽ bị trừ khỏi doanh thu và tổng chi tiêu của khách.</span>' : ''}`,
        input: { label: 'Ghi chú (không bắt buộc)', placeholder: danger(to) ? 'Lý do huỷ / hoàn' : '' } });
      if (!r0.ok) return;
      const r = await B.post('/don-hang/' + encodeURIComponent(o.code) + '/trang-thai', { status: to, note: r0.value });
      if (!r.ok) return B.toast(r.msg || 'Không đổi được', true);
      B.toast('Đã chuyển sang ' + r.label); detail(el, code);
    };
    B.$$('[data-to]', el).forEach((b) => b.addEventListener('click', () => change(b.dataset.to)));
    const other = B.$('#dhOther', el); if (other) other.addEventListener('change', () => { if (other.value) change(other.value); other.value = ''; });
  }

  B.tab('don-hang', { title: 'Đơn hàng', perm: 'order.view', render });
})();
