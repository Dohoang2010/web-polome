/* Quản trị › Đối tác – tab "Hoa hồng sản phẩm" (theo sản phẩm + nhóm hàng) và tab "Chiến dịch riêng". */
(() => {
  'use strict';
  const { $, $$, esc, money, n0, pct, api, run, ask, tag, kpi, empty } = window.AA;
  const AA = window.AA;
  const day = (ms) => (ms ? new Date(ms).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—');
  const thumb = (p, s = 40) => (p.image ? `<img src="${esc(p.image)}" alt="" width="${s}" height="${s}" style="border-radius:8px;object-fit:cover;background:#f3f3f3">` : `<span style="display:inline-grid;place-items:center;width:${s}px;height:${s}px;border-radius:8px;background:#FDEDE7;color:#BE4623;font-weight:700">${esc((p.name || '?').slice(0, 1))}</span>`);
  const filterRows = (inputId, attr) => { const k = norm($('#' + inputId).value).trim(); $$(`[${attr}]`).forEach((r) => { r.hidden = !!k && !r.getAttribute(attr).includes(k); }); };
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

  /* ================= HOA HỒNG SẢN PHẨM ================= */
  const R = { filter: 'dang', sel: new Set(), q: '', page: 1 }; const PER = 10;
  AA.tab('hoa-hong', 'Hoa hồng sản phẩm', async (b) => {
    const d = await api('/rates'); if (!d.ok) { b.innerHTML = `<div class="aa-card">${empty('Chưa tải được', esc(d.msg))}</div>`; return; }
    const ed = AA.perms.settings;
    const catRate = Object.fromEntries(d.categories.map((c) => [c.category, c.rate]));
    // Nguồn % thực tế: riêng SP → nhóm hàng → mặc định. SP hưởng % nhóm / mặc định cũng là "Đang áp dụng".
    const src = (p) => { if (p.rate) return p.rate.excluded ? 'loai' : 'rieng'; const cr = catRate[p.category];
      if (cr) return cr.excluded ? 'loai-nhom' : 'nhom'; return d.onlyListedProducts === false ? 'macdinh' : 'chua'; };
    const state = (p) => ({ rieng: 'dang', nhom: 'dang', macdinh: 'dang', loai: 'loai', 'loai-nhom': 'loai', chua: 'chua' })[src(p)];
    const rateCell = (p) => { const k = src(p), cr = catRate[p.category];
      return k === 'rieng' ? (p.rate.rate != null ? pct(p.rate.rate) : pct(d.defaults.link) + ' <small>(mặc định)</small>')
        : k === 'nhom' ? pct(cr.rate ?? d.defaults.link) + ' <small>(nhóm)</small>' : k === 'macdinh' ? pct(d.defaults.link) + ' <small>(mặc định)</small>'
        : k === 'loai-nhom' ? '0% <small>(nhóm)</small>' : '0%'; };
    const on = d.products.filter((p) => p.rate && !p.rate.excluded); const sum = (k) => d.products.reduce((a, p) => a + (p.perf[k] || 0), 0);
    b.innerHTML = `<div class="aa-kpis">${kpi('Sản phẩm có % riêng', n0(on.length), `/ ${n0(d.products.length)} sản phẩm của shop`, 'aa-kpi--g')}
        ${kpi('Dòng sản phẩm đã bán qua đối tác', n0(sum('orders')))}${kpi('Doanh thu', money(sum('goods')))}${kpi('Hoa hồng phát sinh', money(sum('commission')), '', 'aa-kpi--p')}</div>
      <p class="aa-note">Thứ tự tính: <b>chiến dịch riêng</b> (cao nhất) → <b>% sản phẩm</b> → <b>% nhóm hàng</b> → ${d.onlyListedProducts ? 'sản phẩm chưa tham gia: <b>0%</b>' : '% mặc định theo nguồn'} (đổi ở tab Cấu hình). Đơn đã ghi nhận giữ % lúc đặt.</p>
      <div class="aa-card"><h2>Theo nhóm hàng</h2><p class="aa-muted aa-small" style="margin-top:0">Áp cho mọi sản phẩm trong nhóm chưa có % riêng. Phần này Polome có thêm so với hệ thống cũ.</p>
        ${d.categories.length ? `<div class="aa-tbl"><table class="aa-cards"><thead><tr><th>Nhóm hàng</th><th class="aa-num">Số SP</th><th>Mức hiện tại</th>${ed ? '<th>Đổi</th>' : ''}</tr></thead><tbody>
          ${d.categories.map((c) => `<tr><td><b>${esc(c.category)}</b></td><td class="aa-num" data-l="Số SP">${c.count}</td>
            <td data-l="Mức">${!c.rate ? '<span class="aa-muted">Không đặt</span>' : c.rate.excluded ? tag('Loại bỏ – 0%', 'aa-tag--no') : tag(c.rate.rate != null ? pct(c.rate.rate) : pct(d.defaults.link) + ' (mặc định)', 'aa-tag--ok')}</td>
            ${ed ? `<td data-l="Đổi"><div class="aa-btns"><input type="number" min="0" max="50" step="0.5" style="width:80px;margin:0" data-cat-in="${esc(c.category)}" aria-label="% cho nhóm ${esc(c.category)}" placeholder="%">
              <button class="aa-btn aa-btn--sm" data-cat="set" data-c="${esc(c.category)}">Đặt</button><button class="aa-btn aa-btn--sm aa-btn--light" data-cat="exclude" data-c="${esc(c.category)}">Loại bỏ</button>
              ${c.rate ? `<button class="aa-btn aa-btn--sm aa-btn--light" data-cat="clear" data-c="${esc(c.category)}">Bỏ mức nhóm</button>` : ''}</div></td>` : ''}</tr>`).join('')}</tbody></table></div>` : empty('Sản phẩm chưa có nhóm hàng')}</div>
      <div class="aa-card"><h2>Theo sản phẩm</h2>
        <div class="aa-filters"><label>Tìm<input id="rQ" type="search" placeholder="Tên hoặc mã sản phẩm…" autocomplete="off" value="${esc(R.q)}"></label>
          <label>Hiển thị<select id="rF">${[['dang', 'Đang áp dụng'], ['loai', 'Đã loại bỏ'], ['chua', 'Chưa tham gia'], ['tat', 'Tất cả']].map(([v, t]) => `<option value="${v}" ${R.filter === v ? 'selected' : ''}>${t} (${v === 'tat' ? d.products.length : d.products.filter((p) => state(p) === v).length})</option>`).join('')}</select></label></div>
        ${ed ? `<div class="aa-bulk" id="rBulk" ${R.sel.size ? '' : 'hidden'}><b id="rSelN">Đã chọn ${R.sel.size}</b><input id="rPt" type="number" min="0" max="50" step="0.5" placeholder="%" aria-label="Tỉ lệ %">
          <button class="aa-btn aa-btn--sm" data-bulk="set">Đặt %</button><button class="aa-btn aa-btn--sm aa-btn--light" data-bulk="default">Về mức mặc định</button>
          <button class="aa-btn aa-btn--sm aa-btn--light" data-bulk="exclude">Loại bỏ</button><button class="aa-btn aa-btn--sm aa-btn--light" data-bulk="restore">Khôi phục</button>
          <button class="aa-btn aa-btn--sm aa-btn--light" data-bulk="clear">Bỏ chọn</button></div>` : ''}
        <div id="rList"></div></div>`;
    drawList();
    function drawList() {
      const k = norm(R.q).trim();
      const list = d.products.filter((p) => (R.filter === 'tat' || state(p) === R.filter) && (!k || norm(p.name + ' ' + p.id).includes(k)));
      const pages = Math.max(1, Math.ceil(list.length / PER)); R.page = Math.min(Math.max(1, R.page), pages);
      const shown = list.slice((R.page - 1) * PER, R.page * PER);
      const pager = pages > 1 ? `<div class="aa-pager">${Array.from({ length: pages }, (_, i) => `<button class="aa-btn aa-btn--sm ${i + 1 === R.page ? '' : 'aa-btn--light'}" data-rpage="${i + 1}">${i + 1}</button>`).join('')}</div>` : '';
      $('#rList').innerHTML = `
${list.length ? `<div class="aa-tbl"><table class="aa-cards"><thead><tr>${ed ? '<th><input type="checkbox" id="rAll" aria-label="Chọn tất cả"></th>' : ''}<th>Sản phẩm</th><th>Trạng thái</th><th class="aa-num">Tỉ lệ</th><th>Áp dụng từ</th><th class="aa-num">Hiệu quả</th></tr></thead><tbody>
          ${shown.map((p) => { const s = state(p);
            return `<tr>${ed ? `<td><input type="checkbox" data-sel="${esc(p.id)}" ${R.sel.has(p.id) ? 'checked' : ''} aria-label="Chọn ${esc(p.name)}"></td>` : ''}
            <td><div style="display:flex;gap:10px;align-items:center">${thumb(p)}<div><b>${esc(p.name)}</b><br><small>Mã ${esc(p.id)} · ${money(p.price)}${p.category ? ' · ' + esc(p.category) : ''}</small></div></div></td>
            <td data-l="Trạng thái">${s === 'dang' ? tag('Đang áp dụng', 'aa-tag--ok') : s === 'loai' ? tag('Đã loại bỏ', 'aa-tag--no') : tag('Chưa tham gia')}</td>
            <td class="aa-num" data-l="Tỉ lệ">${rateCell(p)}</td>
            <td data-l="Áp dụng từ"><small>${p.rate ? day(p.rate.since) : '—'}</small></td>
            <td class="aa-num" data-l="Hiệu quả"><small>${n0(p.perf.orders)} đơn · ${money(p.perf.goods)}<br>HH <b>${money(p.perf.commission)}</b></small></td></tr>`; }).join('')}
        </tbody></table></div>${pager}` : empty(R.q ? 'Không tìm thấy sản phẩm' : 'Không có sản phẩm ở mục này', ed && R.filter === 'dang' ? 'Chọn "Chưa tham gia", tick sản phẩm rồi bấm "Đặt %" để thêm vào chương trình.' : '')}`;
    }
    const syncBulk = () => { const bar = $('#rBulk'); if (bar) { bar.hidden = !R.sel.size; $('#rSelN').textContent = `Đã chọn ${R.sel.size}`; } };
    b.oninput = (e) => { if (e.target.id === 'rQ') { R.q = e.target.value; R.page = 1; drawList(); } };
    b.onchange = (e) => {
      if (e.target.id === 'rF') { R.filter = e.target.value; R.page = 1; R.sel.clear(); return AA.refresh(); }
      if (e.target.id === 'rAll') { $$('[data-sel]').forEach((c) => { if (c.closest('tr').hidden) return; c.checked = e.target.checked; e.target.checked ? R.sel.add(c.dataset.sel) : R.sel.delete(c.dataset.sel); }); return syncBulk(); }
      const c = e.target.closest('[data-sel]'); if (c) { c.checked ? R.sel.add(c.dataset.sel) : R.sel.delete(c.dataset.sel); syncBulk(); }
    };
    b.onclick = async (e) => {
      const pg = e.target.closest('[data-rpage]'); if (pg) { R.page = Number(pg.dataset.rpage); drawList(); syncBulk(); return $('#rList').scrollIntoView({ block: 'start' }); }
      const bk = e.target.closest('[data-bulk]');
      if (bk) {
        const act = bk.dataset.bulk; if (act === 'clear') { R.sel.clear(); $$('[data-sel]').forEach((x) => { x.checked = false; }); return syncBulk(); }
        const rate = ($('#rPt') || {}).value; if (act === 'set' && rate === '') return AA.toast('Nhập tỉ lệ %', true);
        const label = { set: `Đặt ${rate}%`, default: 'Về mức mặc định', exclude: 'Loại bỏ (0%)', restore: 'Khôi phục' }[act];
        if (!(await ask({ title: `${label} cho ${R.sel.size} sản phẩm?`, html: 'Áp dụng cho đơn mới. Đơn đã ghi nhận giữ nguyên %.', ok: label, danger: act === 'exclude' })).ok) return;
        if (await run('/rates/products', { ids: [...R.sel], action: act, rate }, 'Đã cập nhật')) { R.sel.clear(); AA.refresh(); }
        return;
      }
      const ct = e.target.closest('[data-cat]');
      if (ct) { const c = ct.dataset.c; const rate = ($(`[data-cat-in="${CSS.escape(c)}"]`) || {}).value;
        if (await run('/rates/categories', { category: c, action: ct.dataset.cat, rate }, 'Đã cập nhật nhóm ' + c)) AA.refresh(); }
    };
  });

  /* ================= CHIẾN DỊCH RIÊNG ================= */
  AA.tab('chien-dich', 'Chiến dịch riêng', async (b, sub) => {
    const [d, rates] = await Promise.all([api('/campaigns'), sub ? api('/rates') : Promise.resolve(null)]);
    if (!d.ok) { b.innerHTML = `<div class="aa-card">${empty('Chưa tải được', esc(d.msg))}</div>`; return; }
    const ed = AA.perms.settings;
    if (sub && ed) return editor(b, d, rates, sub);
    const ST = { 'Đang diễn ra': 'aa-tag--ok', 'Sắp diễn ra': 'aa-tag--hot', 'Đã kết thúc': '', 'Đã dừng': 'aa-tag--no' };
    b.innerHTML = `<div class="aa-card"><div class="aa-head"><h2>Chiến dịch riêng cho đối tác</h2>${ed ? '<a class="aa-btn" href="#/chien-dich/moi">+ Tạo chiến dịch</a>' : ''}</div>
      <p class="aa-muted aa-small" style="margin-top:0">Mức % riêng cho một hoặc vài đối tác, ưu tiên hơn % sản phẩm. Nhiều chiến dịch cùng áp dụng thì đối tác nhận mức cao nhất.</p>
      ${d.list.length ? `<div class="aa-tbl"><table class="aa-cards"><thead><tr><th>Chiến dịch</th><th>Thời gian</th><th>Đối tác</th><th>Sản phẩm</th><th class="aa-num">Tỉ lệ</th><th class="aa-num">Hiệu quả</th><th>Trạng thái</th><th></th></tr></thead><tbody>
        ${d.list.map((c) => { const v = c.allProducts ? [c.allRate] : Object.values(c.rates).map(Number); const lo = Math.min(...v), hi = Math.max(...v);
          return `<tr><td><b>${esc(c.name)}</b><br><small>Mã ${esc(c.id)}</small></td><td data-l="Thời gian"><small>${esc(c.startText)}<br>– ${esc(c.endText)}</small></td>
            <td data-l="Đối tác">${c.partners.map((m) => tag(m)).join(' ')}</td><td data-l="Sản phẩm">${c.allProducts ? tag('Toàn bộ SP', 'aa-tag--ok') : n0(Object.keys(c.rates).length) + ' SP'}</td>
            <td class="aa-num" data-l="Tỉ lệ"><b>${lo === hi ? pct(lo) : pct(lo) + ' – ' + pct(hi)}</b></td>
            <td class="aa-num" data-l="Hiệu quả"><small>${n0(c.perf.orders)} đơn · ${money(c.perf.goods)}<br>HH <b>${money(c.perf.commission)}</b></small></td>
            <td data-l="Trạng thái">${tag(c.state, ST[c.state])}</td>
            <td data-l="Thao tác">${ed ? `<div class="aa-btns"><a class="aa-btn aa-btn--sm aa-btn--light" href="#/chien-dich/${esc(c.id)}">Sửa</a>
              <button class="aa-btn aa-btn--sm aa-btn--light" data-cd="${c.status === 'stopped' ? 'run' : 'stop'}" data-id="${esc(c.id)}">${c.status === 'stopped' ? 'Chạy lại' : 'Dừng'}</button>
              <button class="aa-btn aa-btn--sm aa-btn--danger" data-cd="delete" data-id="${esc(c.id)}" data-name="${esc(c.name)}">Xoá</button></div>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div>` : empty('Chưa có chiến dịch riêng', 'Ví dụ: đối tác bán tốt được 15% cho vài sản phẩm trong tháng.')}</div>`;
    b.oninput = null; b.onchange = null;
    b.onclick = async (e) => {
      const bt = e.target.closest('[data-cd]'); if (!bt) return; const act = bt.dataset.cd, id = bt.dataset.id;
      if (act === 'delete') { if (!(await ask({ title: 'Xoá chiến dịch?', html: `Xoá hẳn <b>${esc(bt.dataset.name)}</b>. Đơn mới về mức % sản phẩm; đơn đã ghi nhận giữ nguyên hoa hồng. Không hoàn tác được.`, ok: 'Xoá', danger: true })).ok) return;
        if (await run(`/campaigns/${encodeURIComponent(id)}/delete`, {}, 'Đã xoá chiến dịch')) AA.refresh(); return; }
      if (!(await ask({ title: act === 'stop' ? 'Dừng chiến dịch?' : 'Chạy lại chiến dịch?', html: act === 'stop' ? 'Đơn mới của đối tác về mức % sản phẩm.' : 'Áp dụng lại mức % riêng cho đơn mới.', ok: act === 'stop' ? 'Dừng' : 'Chạy lại', danger: act === 'stop' })).ok) return;
      if (await run(`/campaigns/${encodeURIComponent(id)}/status`, { action: act }, 'Đã cập nhật')) AA.refresh();
    };
  });

  function editor(b, d, rates, sub) {
    const isNew = sub.startsWith('moi'); const pre = isNew ? sub.slice(4).toUpperCase() : '';
    const c = isNew ? { name: pre ? 'Hoa hồng riêng – ' + pre : '', partners: pre ? [pre] : [], allProducts: false, allRate: '', rates: {}, startInput: '', endInput: '' } : d.list.find((x) => x.id === sub);
    if (!c) { b.innerHTML = `<div class="aa-card">${empty('Không thấy chiến dịch')}</div>`; return; }
    const prods = (rates && rates.ok ? rates.products : []); const def = rates && rates.ok ? rates.defaults.link : 10; const formId = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    b.innerHTML = `<div class="aa-card" style="max-width:1000px"><div class="aa-head"><h2>${isNew ? 'Tạo chiến dịch riêng' : 'Sửa chiến dịch ' + esc(c.id)}</h2><a class="aa-btn aa-btn--light" href="#/chien-dich">← Danh sách</a></div>
      <div class="aa-grid"><label>Tên chiến dịch *<input id="cTen" maxlength="100" value="${esc(c.name)}" placeholder="VD: Polome x Mẹ Bắp – tháng 12"></label>
        <label>Bắt đầu (trống = ngay)<input id="cBd" type="datetime-local" value="${esc(c.startInput)}"></label><label>Kết thúc (trống = không giới hạn)<input id="cKt" type="datetime-local" value="${esc(c.endInput)}"></label></div>
      <h3>Đối tác áp dụng *</h3><input id="cDtQ" type="search" placeholder="Tìm mã, tên…" aria-label="Tìm đối tác" autocomplete="off">
      <div class="aa-pick">${d.partners.length ? d.partners.map((p) => `<label class="aa-check" data-dt="${esc(norm(p.code + ' ' + p.name))}"><input type="checkbox" data-cdt="${esc(p.code)}" ${c.partners.includes(p.code) ? 'checked' : ''}><span><b>${esc(p.code)}</b> · ${esc(p.name)}${p.status === 'locked' ? ' <small>(đang khoá)</small>' : ''}</span></label>`).join('') : '<p class="aa-muted">Chưa có đối tác đã duyệt.</p>'}</div>
      <h3>Sản phẩm áp dụng</h3>
      <label class="aa-check"><input type="radio" name="cPham" value="chon" ${c.allProducts ? '' : 'checked'}><span>Chọn từng sản phẩm, mỗi sản phẩm một mức %</span></label>
      <label class="aa-check"><input type="radio" name="cPham" value="tat" ${c.allProducts ? 'checked' : ''}><span>Toàn bộ sản phẩm của shop, một mức</span></label>
      <div id="cTat" ${c.allProducts ? '' : 'hidden'}><label style="max-width:240px">% hoa hồng chung *<input id="cPtChung" type="number" min="0" max="50" step="0.5" value="${esc(c.allRate ?? '')}"></label></div>
      <div id="cChon" ${c.allProducts ? 'hidden' : ''}><div class="aa-filters"><label>Tìm sản phẩm<input id="cSpQ" type="search" autocomplete="off"></label>
          <label>Áp một mức cho SP đã tick<span class="aa-btns"><input id="cLoat" type="number" min="0" max="50" step="0.5" style="width:90px" aria-label="%"><button class="aa-btn aa-btn--sm aa-btn--light" type="button" id="cLoatBtn">Áp</button></span></label></div>
        <div class="aa-tbl" style="max-height:440px;overflow:auto"><table><thead><tr><th></th><th>Sản phẩm</th><th class="aa-num">% sản phẩm hiện tại</th><th class="aa-num">% riêng chiến dịch</th></tr></thead><tbody>
          ${prods.map((p) => { const has = c.rates[p.id] != null; return `<tr data-sp="${esc(norm(p.name + ' ' + p.id))}"><td><input type="checkbox" data-csp="${esc(p.id)}" ${has ? 'checked' : ''} aria-label="Chọn ${esc(p.name)}"></td>
            <td><b>${esc(p.name)}</b><br><small>${money(p.price)}</small></td><td class="aa-num"><small>${p.rate && !p.rate.excluded ? (p.rate.rate != null ? pct(p.rate.rate) : pct(def) + ' (mặc định)') : 'không tham gia'}</small></td>
            <td class="aa-num"><input type="number" min="0" max="50" step="0.5" style="width:90px;margin:0" data-cpt="${esc(p.id)}" value="${has ? esc(c.rates[p.id]) : ''}" ${has ? '' : 'disabled'} aria-label="% riêng ${esc(p.name)}"> %</td></tr>`; }).join('')}
        </tbody></table></div></div>
      <div class="aa-btns" style="margin-top:14px"><button class="aa-btn" id="cLuu">${isNew ? 'Tạo chiến dịch' : 'Lưu thay đổi'}</button><a class="aa-btn aa-btn--light" href="#/chien-dich">Huỷ</a></div>
      <p class="aa-muted aa-small">Đơn đã ghi nhận giữ mức % lúc đặt. Đối tác thấy mức riêng của mình ngay trên trang đối tác.</p></div>`;
    b.oninput = (e) => { if (e.target.id === 'cDtQ') filterRows('cDtQ', 'data-dt'); if (e.target.id === 'cSpQ') filterRows('cSpQ', 'data-sp'); };
    b.onchange = (e) => {
      if (e.target.name === 'cPham') { const all = e.target.value === 'tat'; $('#cTat').hidden = !all; $('#cChon').hidden = all; }
      const sp = e.target.closest('[data-csp]'); if (sp) { const i = $(`[data-cpt="${CSS.escape(sp.dataset.csp)}"]`); i.disabled = !sp.checked; if (sp.checked && i.value === '') { const p = prods.find((x) => x.id === sp.dataset.csp); i.value = p && p.rate && p.rate.rate != null ? p.rate.rate : def; } }
    };
    b.onclick = async (e) => {
      if (e.target.id === 'cLoatBtn') { const v = $('#cLoat').value; if (v === '') return AA.toast('Nhập %', true); $$('[data-cpt]').forEach((i) => { if (!i.disabled) i.value = v; }); return; }
      if (e.target.id !== 'cLuu') return;
      const allProducts = $('input[name=cPham]:checked').value === 'tat'; const r = {};
      $$('[data-cpt]').forEach((i) => { if (!i.disabled && i.value !== '') r[i.dataset.cpt] = i.value; });
      const body = { id: isNew ? '' : c.id, name: $('#cTen').value.trim(), partners: $$('[data-cdt]:checked').map((x) => x.dataset.cdt), allProducts, allRate: $('#cPtChung').value, rates: r, start: $('#cBd').value, end: $('#cKt').value, formId };
      if (!body.name) return AA.toast('Nhập tên chiến dịch', true);
      if (!body.partners.length) return AA.toast('Chọn ít nhất 1 đối tác', true);
      if (!allProducts && !Object.keys(r).length) return AA.toast('Tick sản phẩm và nhập %', true);
      e.target.disabled = true; const res = await run('/campaigns', body, isNew ? 'Đã tạo chiến dịch' : 'Đã lưu chiến dịch'); e.target.disabled = false;
      if (res) AA.go('#/chien-dich');
    };
  }
})();
