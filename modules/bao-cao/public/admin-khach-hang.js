/* Tab Thành viên – danh sách khách (gộp tài khoản + khách đặt không đăng nhập theo SĐT), tổng chi tiêu, hạng (chỉ hiển thị), lịch sử mua (HCK m-customers.js). */
(() => {
  'use strict';
  const B = window.BC, { esc, money, num } = B;
  const f = { group: '', q: '', sort: 'spent', page: 1 };
  const SORTS = [['spent', 'Chi tiêu nhiều nhất'], ['orders', 'Nhiều đơn nhất'], ['last', 'Mua gần đây'], ['registered', 'Đăng ký gần đây'], ['name', 'Tên A–Z']];
  const tierTag = (key, lbl) => `<span class="bc-tier bc-tier--${esc(key)}">${esc(lbl)}</span>`;

  async function render(el, sub) { return sub ? detail(el, sub) : list(el); }

  async function list(el) {
    el.innerHTML = `<div class="bc-card bc-card--flat"><form class="bc-filter" id="khForm" role="search">
        <label class="bc-field bc-grow">Tìm khách<input type="search" id="khQ" value="${esc(f.q)}" maxlength="80" placeholder="Tên, SĐT, email, địa chỉ"></label>
        <label class="bc-field">Nhóm<select id="khG">${B.me.groups.map((g) => `<option value="${g.key}" ${f.group === g.key ? 'selected' : ''}>${esc(g.label)}</option>`).join('')}</select></label>
        <label class="bc-field">Sắp xếp<select id="khS">${SORTS.map(([k, t]) => `<option value="${k}" ${f.sort === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <button class="bc-btn">Lọc</button><a class="bc-btn bc-btn--light" id="khCsv" href="#" download>Xuất CSV</a></form></div>
      <div id="khBody">${B.loading('khách hàng')}</div>`;
    const read = () => { f.q = B.$('#khQ', el).value.trim(); f.group = B.$('#khG', el).value; f.sort = B.$('#khS', el).value; f.page = 1; load(el); };
    B.$('#khForm', el).addEventListener('submit', (e) => { e.preventDefault(); read(); });
    ['#khG', '#khS'].forEach((s) => B.$(s, el).addEventListener('change', read));
    B.$('#khBody', el).addEventListener('click', (e) => { const pg = e.target.closest('[data-page]'); if (pg) { f.page = Number(pg.dataset.page); load(el); } });
    await load(el);
  }
  async function load(el) {
    const box = B.$('#khBody', el); box.innerHTML = B.loading('khách hàng');
    const query = { group: f.group, q: f.q, sort: f.sort, page: f.page };
    B.$('#khCsv', el).href = B.csvUrl('/khach-hang.csv', query);
    const d = await B.api('/khach-hang', query);
    if (!d.ok) { box.innerHTML = B.errBox(d.msg); return; }
    const t = d.totals, tiers = B.me.tiers;
    box.innerHTML = `<div class="bc-kpis">
        ${B.kpi('Tổng khách', num(t.customers), `${num(t.withAccount)} có tài khoản · ${num(t.buyers)} đã mua`)}
        ${B.kpi('Tổng chi tiêu', money(t.spent), 'không tính đơn huỷ, hoàn', 'bc-kpi--main')}
        ${B.kpi('Chi tiêu TB/khách', money(t.avgSpent))}
        ${B.kpi('Theo hạng', tiers.slice(1).map((x) => `${esc(x.label)} ${num(t.byTier[x.key] || 0)}`).join(' · ') || '–', `${esc(tiers[0].label)}: ${num(t.byTier[tiers[0].key] || 0)}`)}
      </div>
      <section class="bc-card bc-card--tbl"><div class="bc-card__head"><span>${num(d.total)} khách</span><span class="bc-muted bc-small">Hạng tính tự động theo tổng chi tiêu, chỉ để xem.</span></div>
        ${d.list.length ? `<div class="bc-tbl-wrap"><table class="bc-tbl"><thead><tr><th>Khách hàng</th><th class="bc-num">Số đơn</th><th class="bc-num">Đã chi tiêu</th><th>Hạng</th><th>Đơn gần nhất</th><th>Tài khoản</th></tr></thead><tbody>
          ${d.list.map((c) => `<tr><td><a href="#khach-hang/${encodeURIComponent(c.phone)}"><b>${esc(c.name || '(chưa có tên)')}</b></a><br><small class="bc-muted">${esc(c.phone)}</small></td>
            <td class="bc-num">${num(c.orders)}${c.cancelled ? `<br><small class="bc-muted">${num(c.cancelled)} huỷ/hoàn</small>` : ''}</td><td class="bc-num">${money(c.spent)}</td>
            <td>${tierTag(c.tier, c.tierLabel)}</td><td>${c.lastOrderAt ? B.dateVN(c.lastOrderAt) : '<span class="bc-muted">chưa mua</span>'}</td>
            <td>${c.hasAccount ? 'Có' + (c.registeredAt ? `<br><small class="bc-muted">từ ${B.dateVN(c.registeredAt)}</small>` : '') : '<span class="bc-muted">Đặt không đăng nhập</span>'}${c.locked ? '<br><small class="bc-red">Đang khoá</small>' : ''}</td></tr>`).join('')}</tbody></table></div>`
          : '<p class="bc-empty">Không có khách nào khớp bộ lọc.</p>'}
        ${B.pager(d.page, d.pages, 'data-page')}</section>`;
  }

  async function detail(el, phone) {
    const d = await B.api('/khach-hang/' + encodeURIComponent(phone));
    if (!d.ok) { el.innerHTML = `<p><a href="#khach-hang">← Danh sách khách</a></p>${B.errBox(d.msg)}`; return; }
    const c = d.customer, n = d.next, canOrder = B.me.perms['order.view'];
    el.innerHTML = `<p><a href="#khach-hang">← Danh sách khách</a></p>
      <section class="bc-card"><div class="bc-card__head"><h2>${esc(c.name || '(chưa có tên)')}</h2>${tierTag(c.tier, c.tierLabel)}</div>
        <p><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a>${c.email ? ' · ' + esc(c.email) : ''}${c.address ? '<br>' + esc(c.address) : ''}</p>
        <p class="bc-muted bc-small">${c.hasAccount ? `Có tài khoản${c.registeredAt ? ' từ ' + B.dateVN(c.registeredAt) : ''}` : 'Chưa có tài khoản (đặt hàng không đăng nhập)'}${c.locked ? ' · đang khoá' : ''}</p>
        <div class="bc-kpis">
          ${B.kpi('Đã chi tiêu', money(c.spent), 'không tính đơn huỷ, hoàn', 'bc-kpi--main')}
          ${B.kpi('Số đơn đã mua', num(c.orders), c.cancelled ? `${num(c.cancelled)} đơn huỷ / hoàn` : '')}
          ${B.kpi('Giá trị TB/đơn', money(d.avgOrder))}
          ${B.kpi('Mua lần đầu', c.firstOrderAt ? B.dateVN(c.firstOrderAt) : '–', c.lastOrderAt ? 'gần nhất ' + B.dateVN(c.lastOrderAt) : '')}
        </div>
        <p>${n ? `Còn <b>${money(n.missing)}</b> nữa là lên hạng <b>${esc(n.label)}</b> (từ ${money(n.min)}).` : 'Khách đang ở hạng cao nhất.'}</p>
        ${d.favourites.length ? `<p class="bc-muted bc-small">Hay mua: ${d.favourites.map((x) => `${esc(x.name)} (${num(x.qty)})`).join(', ')}</p>` : ''}</section>
      <section class="bc-card bc-card--tbl"><div class="bc-card__head"><h2>Lịch sử mua</h2><span class="bc-muted bc-small">${d.history.length >= 30 ? '30 đơn gần nhất' : d.history.length + ' đơn'}</span></div>
        ${d.history.length ? `<div class="bc-tbl-wrap"><table class="bc-tbl"><thead><tr><th>Mã đơn</th><th>Thời gian</th><th>Sản phẩm</th><th class="bc-num">Tổng</th><th>Trạng thái</th></tr></thead><tbody>
          ${d.history.map((o) => `<tr class="${o.counted ? '' : 'bc-dim'}"><td>${canOrder ? `<a href="#don-hang/${encodeURIComponent(o.code)}">${esc(o.code)}</a>` : esc(o.code)}</td><td>${B.dtVN(o.createdAt)}</td>
            <td class="bc-clip" title="${esc(o.items)}">${esc(o.items)}</td><td class="bc-num">${money(o.total)}</td><td>${B.tag(o.status, o.statusLabel)}</td></tr>`).join('')}</tbody></table></div>
          <p class="bc-muted bc-small">Dòng mờ: đơn huỷ / hoàn, không tính vào chi tiêu và hạng.</p>` : '<p class="bc-empty">Khách chưa có đơn nào.</p>'}</section>`;
  }

  B.tab('khach-hang', { title: 'Thành viên', perm: 'customer.view', render });
})();
