/* Tab MENU (chép HCK m-menu.js: tên hiển thị / tên vừa / tên ngắn, link, ↑ ↓, cột menu con nhập "Tên | link") và tab SEO (HCK m-seo.js + sitemap). */
(() => {
  'use strict';
  const { $, esc } = ND;
  let menu = null; let open = -1;

  const item = (n, i) => `<div class="mn" data-mn="${i}"><div class="bn__h"><b>${esc(n.label || '(chưa đặt tên)')}</b>${n.hidden ? '<span class="tag">Đang ẩn</span>' : ''}${n.highlight ? '<span class="tag tag--scheduled">Nổi bật</span>' : ''}
      <button class="icobtn" data-mup="${i}" aria-label="Lên trên" ${i === 0 ? 'disabled' : ''}>↑</button><button class="icobtn" data-mdown="${i}" aria-label="Xuống dưới" ${i === menu.length - 1 ? 'disabled' : ''}>↓</button>
      <button class="btn btn--sm" data-mcol="${i}">${open === i ? 'Đóng menu con' : `Menu con (${(n.columns || []).length})`}</button><button class="btn btn--sm btn--red" data-mdel="${i}">Xoá</button></div>
    <div class="row row-4"><label>Tên hiển thị<input data-m="label" maxlength="40" value="${esc(n.label)}"></label><label>Tên vừa<input data-m="short" maxlength="24" value="${esc(n.short || '')}" placeholder="màn trung bình"></label>
      <label>Tên ngắn nhất<input data-m="tiny" maxlength="14" value="${esc(n.tiny || '')}" placeholder="màn hẹp"></label><label>Link<input data-m="link" value="${esc(n.link)}" placeholder="/danh-muc/sua"></label></div>
    <div class="nd-act"><label class="chk"><input type="checkbox" data-m="highlight" ${n.highlight ? 'checked' : ''}> Nổi bật (chữ màu cam)</label><label class="chk"><input type="checkbox" data-m="hidden" ${n.hidden ? 'checked' : ''}> Ẩn tạm</label></div>
    ${open === i ? `<div class="card"><h3>Menu thả xuống</h3>${(n.columns || []).map((c, j) => `<div class="mn" data-col="${j}"><label>Tiêu đề cột<input data-c="title" value="${esc(c.title)}"></label>
      <label>Các dòng – mỗi dòng ghi <code>Tên | link</code><textarea data-c="links" rows="${Math.max(3, (c.links || []).length + 1)}">${esc((c.links || []).map((l) => `${l.label} | ${l.link}`).join('\n'))}</textarea></label>
      <button class="btn btn--sm btn--red" data-cdel="${j}">Xoá cột</button></div>`).join('')}<button class="btn btn--sm" data-cadd="${i}">+ Thêm cột</button></div>` : ''}</div>`;

  function read() {
    if (!menu) return;
    document.querySelectorAll('[data-mn]').forEach((el) => {
      const n = menu[Number(el.dataset.mn)]; if (!n) return;
      el.querySelectorAll(':scope > .row [data-m], :scope > .nd-act [data-m]').forEach((i) => { n[i.dataset.m] = i.type === 'checkbox' ? i.checked : i.value.trim(); });
      const cols = el.querySelectorAll('[data-col]');
      if (cols.length || open === Number(el.dataset.mn)) n.columns = [...cols].map((c) => ({ title: c.querySelector('[data-c="title"]').value.trim(), links: c.querySelector('[data-c="links"]').value.split('\n').map((d) => d.trim()).filter(Boolean).map((d) => { const [a, ...r] = d.split('|'); return { label: a.trim(), link: r.join('|').trim() }; }) }));
    });
  }
  async function menuView(el) {
    if (!menu) { const r = await ND.api('GET', '/menu'); menu = r.ok ? r.menu : []; if (r.ok && !r.saved) ND.menuNotSaved = true; }
    if (ND.can('menu')) $('#ndAct').innerHTML = '<button class="btn" id="mnAdd">+ Thêm mục</button><button class="btn btn--primary" id="mnSave">Lưu menu</button>';
    el.innerHTML = `${ND.menuNotSaved ? '<div class="warn">Chưa lưu menu lần nào: web đang dùng menu cũ của Polome. Lưu ở đây thì menu này thay menu cũ.</div>' : ''}
      <p class="muted">Thanh menu chính. Dùng ↑ ↓ để đổi thứ tự. Trên điện thoại menu cuộn ngang: đặt mục quan trọng lên đầu.</p><div id="mnList">${menu.map(item).join('') || '<div class="card">Chưa có mục nào.</div>'}</div><div id="mnWarn"></div>`;
  }

  document.addEventListener('click', async (e) => {
    if (!$('#mnList')) return; const t = e.target;
    if (t.id === 'mnAdd') { read(); menu.push({ label: 'Mục mới', link: '/san-pham', columns: [] }); return ND.refresh(); }
    if (t.id === 'mnSave') { read(); const r = await ND.api('POST', '/menu', { menu }); if (!r.ok) { $('#mnWarn').innerHTML = ND.warnBox(r.errors || [r.msg]); return; } menu = r.menu; ND.menuNotSaved = false; ND.toast('Đã lưu menu', 'ok'); return ND.refresh(); }
    const g = (k) => t.closest(`[data-${k}]`);
    if (g('mup') || g('mdown')) { read(); const b = g('mup') || g('mdown'); const i = Number(b.dataset.mup ?? b.dataset.mdown); const j = g('mup') ? i - 1 : i + 1; [menu[i], menu[j]] = [menu[j], menu[i]]; open = -1; return ND.refresh(); }
    if (g('mdel')) { const i = Number(g('mdel').dataset.mdel); if (!(await ND.ask(`Xoá mục "${esc(menu[i].label)}"?`, 'Xoá'))) return; read(); menu.splice(i, 1); open = -1; return ND.refresh(); }
    if (g('mcol')) { read(); const i = Number(g('mcol').dataset.mcol); open = open === i ? -1 : i; return ND.refresh(); }
    if (g('cadd')) { read(); const n = menu[Number(g('cadd').dataset.cadd)]; n.columns = n.columns || []; n.columns.push({ title: 'Cột mới', links: [] }); return ND.refresh(); }
    if (g('cdel')) { read(); menu[open].columns.splice(Number(g('cdel').dataset.cdel), 1); return ND.refresh(); }
  });

  // ------------------------------ SEO ------------------------------
  const PAGES = [['/', 'Trang chủ'], ['/san-pham', 'Tất cả sản phẩm'], ['/cam-nang', 'Cẩm nang'], ['/tra-cuu-don', 'Tra cứu đơn'], ['/do-chi-so', 'Đo chỉ số cho bé'], ['/doi-tac', 'Đối tác']];
  let cur = { path: '/' };
  async function seoView(el) {
    const [r, sm] = await Promise.all([ND.api('GET', '/seo'), ND.api('GET', '/sitemap')]); const list = r.ok ? r.list : [];
    const known = new Map(list.map((x) => [x.path, x]));
    cur = { ...(known.get(cur.path) || { path: cur.path }) };
    el.innerHTML = `<div class="card"><p class="muted">Tiêu đề và mô tả hiện trên Google, Facebook, Zalo cho từng trang. Để trống thì trang dùng thẻ Polome đang tự tạo. Bài Cẩm nang sửa SEO ngay trong bài.</p>
      <div class="row row-2"><div><label>Trang<select id="seoPick">${[...new Set([...PAGES.map((p) => p[0]), ...known.keys(), cur.path])].map((p) => `<option value="${esc(p)}" ${p === cur.path ? 'selected' : ''}>${esc((PAGES.find((x) => x[0] === p) || [, p])[1])} (${esc(p)})${known.has(p) ? ' ●' : ''}</option>`).join('')}</select></label>
        <label>Hoặc gõ đường dẫn khác<input id="seoPath" value="${esc(cur.path)}" placeholder="/danh-muc/sua"></label>
        <label>Tiêu đề SEO <span class="muted" id="seoTL"></span><input data-e="title" maxlength="70" value="${esc(cur.title || '')}"></label>
        <label>Mô tả SEO <span class="muted" id="seoDL"></span><textarea data-e="description" rows="3" maxlength="170">${esc(cur.description || '')}</textarea></label>
        <label>Canonical (tuỳ chọn)<input data-e="canonical" value="${esc(cur.canonical || '')}"></label><label>Ảnh chia sẻ (tuỳ chọn)<input data-e="ogImage" value="${esc(cur.ogImage || '')}"></label>
        <label class="chk"><input type="checkbox" data-e="noindex" ${cur.noindex ? 'checked' : ''}> Ẩn khỏi Google (noindex)</label></div>
        <div><b>Xem trước trên Google</b><div class="goo"><div class="goo__u">${esc(location.host + cur.path)}</div><div class="goo__t" id="seoGT"></div><div class="goo__d" id="seoGD"></div></div><p class="hint">Nên: tiêu đề 50–60 ký tự, mô tả 120–155 ký tự, có tên Polome và từ khoá chính.</p><div id="seoWarn"></div></div></div>
      ${ND.can('seo') ? `<div class="nd-act"><button class="btn btn--primary" id="seoSave">Lưu SEO trang này</button>${known.has(cur.path) ? '<button class="btn btn--red" id="seoDel">Bỏ thẻ riêng</button>' : ''}</div>` : ''}</div>
      <div class="card"><h2>Sitemap (phần của Cẩm nang)</h2><p class="muted small">Các link này được chèn thêm vào /sitemap.xml của Polome (không thay sitemap cũ).</p><ul>${(sm.entries || []).map((x) => `<li>${esc(x.loc)} <span class="muted small">(${esc(x.lastmod)})</span></li>`).join('') || '<li>Chưa có bài đăng.</li>'}</ul></div>`;
    seoPrev();
  }
  function seoPrev() {
    const g = (k) => ($(`[data-e="${k}"]`) || {}).value || ''; if (!$('#seoGT')) return;
    $('#seoGT').textContent = g('title') || '(Polome tự tạo)'; $('#seoGD').textContent = g('description'); $('#seoTL').textContent = `(${g('title').length}/60)`; $('#seoDL').textContent = `(${g('description').length}/155)`;
  }
  document.addEventListener('input', (e) => { if (e.target.closest('[data-e]')) seoPrev(); });
  document.addEventListener('change', (e) => { if (e.target.id === 'seoPick') { cur = { path: e.target.value }; ND.refresh(); } });
  document.addEventListener('click', async (e) => {
    if (e.target.id === 'seoSave') {
      const body = { path: $('#seoPath').value.trim() }; document.querySelectorAll('[data-e]').forEach((i) => { body[i.dataset.e] = i.type === 'checkbox' ? i.checked : i.value.trim(); });
      const r = await ND.api('POST', '/seo', body); if (!r.ok) { $('#seoWarn').innerHTML = ND.warnBox(r.errors || [r.msg]); return; }
      cur = { path: r.entry.path }; ND.toast('Đã lưu SEO', 'ok'); await ND.refresh(); if (r.warnings && r.warnings.length) $('#seoWarn').innerHTML = ND.warnBox(r.warnings);
    }
    if (e.target.id === 'seoDel') { const r = await ND.api('POST', '/seo/delete', { path: cur.path }); ND.toast(r.ok ? 'Đã bỏ, trang dùng thẻ mặc định' : r.msg, r.ok ? 'ok' : 'err'); ND.refresh(); }
  });

  ND.tab({ key: 'menu', order: 4, label: 'Menu', title: 'Menu chính', perm: 'view', render: menuView });
  ND.tab({ key: 'seo', order: 5, label: 'SEO', title: 'SEO từng trang', perm: 'view', render: seoView });
})();
