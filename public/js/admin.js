// Polome – JS trang quản trị: xác nhận xoá, trình soạn thảo, ảnh sản phẩm, phân loại, thư viện ảnh
(function () {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // Hỏi lại trước khi xoá
  document.addEventListener('click', e => { const b = e.target.closest('[data-confirm]'); if (b && !confirm(b.dataset.confirm)) e.preventDefault(); });

  // Copy link ảnh
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-copy]'); if (!b) return;
    navigator.clipboard.writeText(location.origin + b.dataset.copy).then(() => { b.textContent = '✓ Đã copy'; setTimeout(() => (b.textContent = 'Copy link'), 1500); });
  });

  // ===== Trình soạn thảo đơn giản (contenteditable ↔ textarea) =====
  $$('.editor').forEach(ed => {
    const area = $('.ed-area', ed), ta = $('textarea', ed);
    area.innerHTML = ta.value;
    let htmlMode = false;
    const sync = () => { if (!htmlMode) ta.value = area.innerHTML; };
    area.addEventListener('input', sync);
    $$('[data-cmd]', ed).forEach(b => b.addEventListener('click', () => {
      area.focus();
      let val = b.dataset.val || null;
      if (b.dataset.cmd === 'createLink') { val = prompt('Nhập đường link:'); if (!val) return; }
      if (b.dataset.cmd === 'insertImage') { pickMedia(url => { area.focus(); document.execCommand('insertImage', false, url); sync(); }); return; }
      document.execCommand(b.dataset.cmd, false, b.dataset.cmd === 'formatBlock' ? '<' + val + '>' : val);
      sync();
    }));
    const hb = $('[data-html]', ed);
    hb && hb.addEventListener('click', () => {
      htmlMode = !htmlMode;
      if (htmlMode) { ta.value = area.innerHTML; ta.hidden = false; area.hidden = true; } else { area.innerHTML = ta.value; ta.hidden = true; area.hidden = false; }
      hb.style.background = htmlMode ? '#fff' : '';
    });
    ed.closest('form').addEventListener('submit', () => { if (!htmlMode) ta.value = area.innerHTML; });
  });

  // ===== Ảnh sản phẩm: xoá, kéo thả sắp xếp, xem trước ảnh mới =====
  const imgList = $('#imgList');
  if (imgList) {
    const addImg = url => { const d = document.createElement('div'); d.className = 'img-item'; d.draggable = true; d.innerHTML = `<img src="${url}" alt=""><input type="hidden" name="images" value="${url}"><button type="button" class="x" title="Bỏ ảnh">×</button>`; imgList.append(d); };
    imgList.addEventListener('click', e => { if (e.target.matches('.x')) e.target.parentElement.remove(); });
    let drag;
    imgList.addEventListener('dragstart', e => { drag = e.target.closest('.img-item'); drag && drag.classList.add('dragging'); });
    imgList.addEventListener('dragend', () => drag && drag.classList.remove('dragging'));
    imgList.addEventListener('dragover', e => {
      e.preventDefault(); const over = e.target.closest('.img-item'); if (!over || over === drag) return;
      const r = over.getBoundingClientRect(); imgList.insertBefore(drag, e.clientX < r.left + r.width / 2 ? over : over.nextSibling);
    });
    $('[data-pick]') && $('[data-pick]').addEventListener('click', () => pickMedia(addImg, true));
    const files = $('#imgFiles'), news = $('#imgNew');
    files && files.addEventListener('change', () => { news.innerHTML = ''; [...files.files].forEach(f => { const d = document.createElement('div'); d.className = 'img-item'; d.innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`; news.append(d); }); });
  }

  // Chọn 1 ảnh vào ô ẩn (banner)
  $$('[data-pick-one]').forEach(b => b.addEventListener('click', () => pickMedia(url => {
    $('#' + b.dataset.pickOne).value = url;
    let prev = $('#bnPrev'); if (!prev) { prev = document.createElement('img'); prev.id = 'bnPrev'; prev.className = 'thumb'; b.before(prev); } prev.src = url;
  })));

  // ===== Phân loại =====
  const vRows = $('#vRows'), vTpl = $('#vTpl');
  $('#vAdd') && $('#vAdd').addEventListener('click', () => vRows.append(vTpl.content.cloneNode(true)));
  document.addEventListener('click', e => { if (e.target.matches('[data-del-row]')) e.target.closest('tr').remove(); });
  // Ảnh phân loại (10/12/2026): bấm ô Ảnh → chọn một ảnh của sản phẩm (danh sách ảnh phía trên) hoặc từ thư viện.
  let vPop = null;
  const closeVPop = () => { if (vPop) { vPop.remove(); vPop = null; } };
  const setVImg = (btn, url) => {
    btn.previousElementSibling.value = url || '';
    btn.innerHTML = url ? '<img alt="">' : '+ Ảnh';
    if (url) btn.querySelector('img').src = url;
  };
  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-vimg]');
    if (!btn) { if (vPop && !vPop.contains(e.target)) closeVPop(); return; }
    e.preventDefault(); closeVPop();
    const urls = $$('#imgList input[name="images"]').map(i => i.value).filter(Boolean);
    vPop = document.createElement('div'); vPop.className = 'vimg-pop';
    vPop.innerHTML = '<p>' + (urls.length ? 'Chọn ảnh cho phân loại:' : 'Sản phẩm chưa có ảnh – thêm ảnh ở mục Ảnh phía trên, hoặc chọn từ thư viện.') + '</p><div class="vimg-grid"></div>' +
      '<div class="vimg-act"><button type="button" class="btn btn-sm btn-light" data-vlib>🖼 Từ thư viện</button> <button type="button" class="btn btn-sm btn-light" data-vnone>Bỏ ảnh</button></div>';
    urls.forEach(u => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = '<img alt="">'; b.querySelector('img').src = u; b.onclick = () => { setVImg(btn, u); closeVPop(); }; vPop.querySelector('.vimg-grid').append(b); });
    vPop.querySelector('[data-vnone]').onclick = () => { setVImg(btn, ''); closeVPop(); };
    vPop.querySelector('[data-vlib]').onclick = () => { closeVPop(); window.pickMedia && window.pickMedia(u => setVImg(btn, u), false); };
    document.body.append(vPop);
    const r = btn.getBoundingClientRect();
    vPop.style.top = (window.scrollY + r.bottom + 6) + 'px'; vPop.style.left = (window.scrollX + r.left) + 'px';
  });

  // Tự tạo slug từ tên khi slug đang trống
  const slugSrc = $('[data-slug-src]'), slug = $('[data-slug]');
  if (slugSrc && slug && !slug.value) slugSrc.addEventListener('input', () => { slug.placeholder = slugSrc.value.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); });

  // ===== Hộp chọn ảnh từ thư viện =====
  const modal = $('#mediaModal');
  let onPick = null, keepOpen = false;
  async function loadMedia() {
    const list = await fetch('/admin/media.json').then(r => r.json());
    $('#mmGrid').innerHTML = list.length ? list.map(m => `<button type="button" data-url="${m.url}" title="${m.name.replace(/"/g, '')}"><img src="${m.url}" alt="" loading="lazy"></button>`).join('') : '<p class="muted">Thư viện trống – bấm “Tải ảnh mới”.</p>';
  }
  function pickMedia(cb, multi) { onPick = cb; keepOpen = !!multi; modal.hidden = false; loadMedia(); }
  window.pickMedia = pickMedia;
  if (modal) {
    modal.addEventListener('click', e => {
      if (e.target === modal || e.target.matches('[data-close]')) modal.hidden = true;
      const b = e.target.closest('[data-url]'); if (!b) return;
      onPick && onPick(b.dataset.url);
      if (keepOpen) { b.style.borderColor = '#1F9254'; } else modal.hidden = true;
    });
    $('#mmUpload').addEventListener('change', async e => {
      const fd = new FormData(); [...e.target.files].forEach(f => fd.append('files', f));
      await fetch('/admin/media/upload?json=1', { method: 'POST', body: fd }); e.target.value = ''; loadMedia();
    });
  }

  // Kéo thả ảnh vào trang Thư viện
  const dz = $('#dropForm');
  if (dz) {
    ['dragenter', 'dragover'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.remove('over'); }));
    dz.addEventListener('drop', async e => {
      const fd = new FormData(); [...e.dataTransfer.files].filter(f => f.type.startsWith('image/')).forEach(f => fd.append('files', f));
      await fetch('/admin/media/upload?json=1', { method: 'POST', body: fd }); location.reload();
    });
  }
})();
