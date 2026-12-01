/* Tab BANNER – chép HCK m-website.js: danh sách banner, ↑ ↓ đổi thứ tự, thêm / sửa / xoá. Thêm: lịch hiện, bật/tắt, ảnh từ thư viện. */
(() => {
  'use strict';
  const { $, esc } = ND;
  let list = []; let editing = null;   // banner đang sửa (bản sao)

  const card = (b, i) => `<div class="card bn" data-id="${esc(b.id)}">
    ${b.imageUrl ? `<img src="${esc(b.imageUrl)}" alt="">` : `<span class="ph" style="--b:${esc(b.bg)}"></span>`}
    <div><div class="bn__h"><b>${esc(b.title || b.alt || 'Banner ảnh')}</b><span class="tag tag--${esc(b.status.key)}">${esc(b.status.label)}</span></div>
      <p class="muted small" style="margin:4px 0">${esc(b.link)}${b.startAt || b.endAt ? ` · ${b.startAt ? 'từ ' + ND.fmtDate(b.startAt) : ''}${b.endAt ? ' đến ' + ND.fmtDate(b.endAt) : ''}` : ''}</p>
      ${ND.can('banner') ? `<div class="nd-act"><button class="icobtn" data-bn-up="${i}" aria-label="Lên trên" ${i === 0 ? 'disabled' : ''}>↑</button><button class="icobtn" data-bn-down="${i}" aria-label="Xuống dưới" ${i === list.length - 1 ? 'disabled' : ''}>↓</button>
      <button class="btn btn--sm" data-bn-edit="${esc(b.id)}">Sửa</button><button class="btn btn--sm btn--red" data-bn-del="${esc(b.id)}">Xoá</button></div>` : ''}</div></div>`;

  function form(b) {
    const img = (k, label) => `<div><label>${label}</label><div class="nd-act" style="align-items:center">${b[k.replace('Id', 'Url')] ? `<img src="${esc(b[k.replace('Id', 'Url')])}" alt="" style="width:120px;height:72px;object-fit:cover;border-radius:8px">` : '<span class="muted small">Chưa chọn ảnh</span>'}
      <button type="button" class="btn btn--sm" data-pick-img="${k}">Chọn ảnh</button>${b[k] ? `<button type="button" class="btn btn--sm" data-clear-img="${k}">Bỏ ảnh</button>` : ''}</div></div>`;
    return `<div class="card" id="bnForm"><h2>${b.id ? 'Sửa banner' : 'Thêm banner'}</h2>
      <p class="muted small">Banner chữ: điền tiêu đề + ảnh bên cạnh (giống slider Polome đang có). Banner chỉ có ảnh: bỏ trống tiêu đề, chọn ảnh máy tính (và ảnh điện thoại nếu có).</p>
      <div class="row row-2"><label>Tiêu đề<input data-f="title" maxlength="80" value="${esc(b.title)}"></label><label>Dòng nhỏ phía trên<input data-f="eyebrow" maxlength="40" value="${esc(b.eyebrow)}" placeholder="VD: Ưu đãi"></label></div>
      <div class="row row-2"><label>Mô tả ngắn<input data-f="sub" maxlength="160" value="${esc(b.sub)}"></label><label>Chữ trên nút<input data-f="cta" maxlength="24" value="${esc(b.cta)}" placeholder="VD: Mua ngay"></label></div>
      <div class="row row-2"><label>Link khi bấm <i>*</i><input data-f="link" value="${esc(b.link)}" placeholder="/danh-muc/dac-san hoặc https://..."><span class="hint">Đường dẫn trong web bắt đầu bằng /. Không nhận javascript: hay data:.</span></label>
        <label>Màu nền<input type="color" data-f="bg" value="${esc(b.bg || '#FFE3C2')}"></label></div>
      <div class="row row-2">${img('imageId', 'Ảnh (máy tính)')}${img('imageMobileId', 'Ảnh điện thoại (tuỳ chọn)')}</div>
      <label>Mô tả ảnh (cho người khiếm thị và Google)<input data-f="alt" maxlength="180" value="${esc(b.alt)}"><span class="hint">Bắt buộc khi có ảnh. Để trống thì dùng mô tả trong thư viện ảnh.</span></label>
      <div class="row row-3"><label>Hiện từ<input type="datetime-local" data-f="startAt" value="${ND.toLocalInput(b.startAt)}"></label><label>Hiện đến (không gồm)<input type="datetime-local" data-f="endAt" value="${ND.toLocalInput(b.endAt)}"></label>
        <label class="chk"><input type="checkbox" data-f="active" ${b.active !== false ? 'checked' : ''}> Đang bật</label></div>
      <p class="hint">Giờ Việt Nam. Để trống = hiện ngay / hiện mãi. Hợp với banner sự kiện (Tết, 12.12…).</p>
      <div id="bnWarn"></div>
      <div class="nd-act"><button class="btn btn--primary" id="bnSave">Lưu banner</button><button class="btn" id="bnCancel">Huỷ</button></div></div>`;
  }
  function read() {
    const f = $('#bnForm'); if (!f || !editing) return;
    f.querySelectorAll('[data-f]').forEach((el) => { const k = el.dataset.f; editing[k] = el.type === 'checkbox' ? el.checked : el.value.trim(); });
  }
  async function load(el) {
    const r = await ND.api('GET', '/banners'); list = r.ok ? r.list : [];
    if (ND.can('banner')) $('#ndAct').innerHTML = `<button class="btn btn--primary" id="bnAdd">+ Thêm banner</button>`;
    el.innerHTML = `${editing ? form(editing) : ''}<p class="muted">Khung lớn ở đầu trang chủ. Banner trên cùng hiện đầu tiên và là ảnh tải trước (không để ảnh quá nặng). Tối đa ${r.max || 12} banner, chạy cùng lúc tối đa 8.</p>
      <div id="bnList">${list.map(card).join('') || '<div class="card">Chưa có banner nào. Bấm “Thêm banner”.</div>'}</div>`;
  }

  document.addEventListener('click', async (e) => {
    if (!$('#bnList') && !$('#bnForm')) return;
    const t = e.target;
    if (t.id === 'bnAdd') { editing = { title: '', eyebrow: '', sub: '', cta: 'Mua ngay', link: '', bg: '#FFE3C2', active: true }; return ND.refresh(); }
    if (t.id === 'bnCancel') { editing = null; return ND.refresh(); }
    const ed = t.closest('[data-bn-edit]'); if (ed) { editing = { ...list.find((b) => b.id === ed.dataset.bnEdit) }; ND.refresh(); return window.scrollTo(0, 0); }
    const pk = t.closest('[data-pick-img]'); if (pk) { read(); const m = await ND.pickMedia(); if (m) { editing[pk.dataset.pickImg] = m.id; editing[pk.dataset.pickImg.replace('Id', 'Url')] = m.thumb; if (!editing.alt) editing.alt = m.alt; } return ND.refresh(); }
    const cl = t.closest('[data-clear-img]'); if (cl) { read(); editing[cl.dataset.clearImg] = ''; editing[cl.dataset.clearImg.replace('Id', 'Url')] = ''; return ND.refresh(); }
    if (t.id === 'bnSave') {
      read(); const b = { ...editing };
      const toMs = (v) => (v ? Date.parse(v + ':00+07:00') : '');
      b.startAt = typeof b.startAt === 'number' ? b.startAt : toMs(b.startAt); b.endAt = typeof b.endAt === 'number' ? b.endAt : toMs(b.endAt);
      t.disabled = true; const r = await ND.api('POST', '/banners', b); t.disabled = false;
      if (!r.ok) { $('#bnWarn').innerHTML = ND.warnBox(r.errors || [r.msg]); return; }
      editing = null; ND.toast('Đã lưu banner', 'ok'); return ND.refresh();
    }
    const del = t.closest('[data-bn-del]');
    if (del) { if (!(await ND.ask('Xoá banner này? Banner sẽ không hiện trên trang chủ nữa.', 'Xoá'))) return; const r = await ND.api('POST', `/banners/${encodeURIComponent(del.dataset.bnDel)}/delete`); ND.toast(r.ok ? 'Đã xoá' : r.msg, r.ok ? 'ok' : 'err'); return ND.refresh(); }
    const up = t.closest('[data-bn-up]'), dn = t.closest('[data-bn-down]');
    if (up || dn) {
      const i = Number((up || dn).dataset.bnUp ?? (up || dn).dataset.bnDown); const j = up ? i - 1 : i + 1; const ids = list.map((b) => b.id); [ids[i], ids[j]] = [ids[j], ids[i]];
      const r = await ND.api('POST', '/banners/reorder', { ids }); if (!r.ok) ND.toast(r.msg, 'err'); return ND.refresh();
    }
  });

  ND.tab({ key: 'banner', order: 1, label: 'Banner', title: 'Banner trang chủ', perm: 'view', render: load });
})();
