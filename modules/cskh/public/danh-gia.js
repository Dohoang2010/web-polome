/* Gói CSKH Polome – KHỐI ĐÁNH GIÁ trên trang sản phẩm.
   Máy chủ Polome render sẵn <section id="cskhReviews" data-product-id="..."> (cskh.renderReviewBlock). File này:
   cập nhật điểm + danh sách, hiện trạng thái bài của chính khách, và form viết / sửa đánh giá (sao, nội dung, ảnh, tên hiển thị).
   Gắn: <script src="/cskh/assets/danh-gia.js?v=1" defer></script> (sau khối đánh giá). Chưa đăng nhập → /dang-nhap?back=... */
(() => {
  'use strict';
  const box = document.getElementById('cskhReviews') || document.querySelector('[data-cskh-reviews]');
  if (!box) return;
  const API = '/api/cskh';
  const pid = box.dataset.productId;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const day = (t) => { const d = new Date(Number(t) + 7 * 36e5); return `${d.getUTCDate()}/${d.getUTCMonth() + 1}/${d.getUTCFullYear()}`; };
  const LABEL = ['', 'Rất tệ', 'Chưa hài lòng', 'Bình thường', 'Hài lòng', 'Rất hài lòng'];
  let data = null, cfg = null, open = false, photos = [], busy = false, shopName = 'Shop';

  async function api(path, opt = {}) {
    const r = await fetch(API + path, { credentials: 'same-origin', ...opt });
    let j = {}; try { j = await r.json(); } catch { /* trả rỗng */ }
    if (r.status === 401) { const e = new Error(j.msg || 'Bạn đăng nhập trước nhé'); e.login = true; throw e; }
    if (!r.ok || j.ok === false) throw new Error(j.msg || 'Có lỗi, bạn thử lại nhé');
    return j;
  }
  const stars = (v) => { const n = Math.round(Number(v) || 0); return `<span class="cskh-stars" role="img" aria-label="${String(v).replace('.', ',')} trên 5 sao">${'★'.repeat(n)}<span class="cskh-stars__off">${'★'.repeat(5 - n)}</span></span>`; };
  const item = (r) => `<li class="cskh-rv__item"><div class="cskh-rv__meta">${stars(r.stars)}<b>${esc(r.name)}</b>${r.verified ? '<span class="cskh-rv__buyer">Đã mua hàng</span>' : ''}<time>${day(r.createdAt)}</time></div>
    <p>${esc(r.text).replace(/\n/g, '<br>')}</p>${r.photos && r.photos.length ? `<div class="cskh-rv__photos">${r.photos.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Ảnh khách gửi" width="88" height="88" loading="lazy"></a>`).join('')}</div>` : ''}
    ${r.reply ? `<div class="cskh-rv__reply"><b>${esc(shopName)} trả lời:</b> ${esc(r.reply).replace(/\n/g, '<br>')}</div>` : ''}</li>`;
  const loginUrl = () => '/dang-nhap?back=' + encodeURIComponent(location.pathname + location.search + '#cskhReviews');

  function render() {
    if (!data) return;
    const s = data, mine = s.mine;
    const score = box.querySelector('.cskh-rv__score');
    if (score) score.innerHTML = s.count ? `<b>${s.avg.toFixed(1).replace('.', ',')}</b>${stars(s.avg)}<small>${s.count} đánh giá</small>` : '<b>–</b><small>Chưa có đánh giá</small>';
    const bars = box.querySelector('.cskh-rv__bars');
    if (bars) bars.innerHTML = [5, 4, 3, 2, 1].map((n) => { const c = s.hist[n - 1] || 0; return `<div class="cskh-rv__bar"><span>${n} ★</span><i><b style="width:${s.count ? Math.round(c * 100 / s.count) : 0}%"></b></i><small>${c}</small></div>`; }).join('');
    const cta = box.querySelector('[data-cskh-rv-cta]');
    if (cta) cta.innerHTML = `<p>${mine ? (mine.status === 'pending' ? 'Đánh giá của bạn đang chờ shop duyệt.' : mine.status === 'hidden' ? 'Đánh giá của bạn đang ẩn. Bạn có thể sửa và gửi lại.' : 'Bạn đã đánh giá sản phẩm này.') : 'Bạn đã dùng sản phẩm này? Chia sẻ cảm nhận để người khác tham khảo nhé.'}</p>
      ${s.loggedIn ? `<button type="button" class="cskh-btn" data-rv-open aria-expanded="${open}">${mine ? 'Sửa đánh giá của tôi' : 'Viết đánh giá'}</button>` : `<a class="cskh-btn" href="${esc(loginUrl())}">Đăng nhập để viết đánh giá</a>`}`;
    const list = box.querySelector('.cskh-rv__list');
    if (list) list.innerHTML = s.list.map(item).join('');
    renderForm();
  }

  function renderForm() {
    const host = box.querySelector('[data-cskh-rv-form]'); if (!host) return;
    if (!open) { host.innerHTML = ''; return; }
    const mine = data.mine; const cur = host.querySelector('form');
    const keep = cur ? { stars: Number((cur.querySelector('input[name=stars]:checked') || {}).value) || 5, text: cur.text.value, name: cur.nick.value } : { stars: mine ? mine.stars : 5, text: mine ? mine.text : '', name: '' };
    const maxP = cfg ? cfg.review.maxPhotos : 4, canPhoto = cfg && cfg.review.photos;
    host.innerHTML = `<form class="cskh-rv__form" novalidate>
      <fieldset><legend>Bạn chấm mấy sao?</legend><div class="cskh-rate">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="stars" id="cskhRv${n}" value="${n}" ${n === keep.stars ? 'checked' : ''}><label for="cskhRv${n}" title="${LABEL[n]}"><span class="cskh-sr">${n} sao – ${LABEL[n]}</span><span aria-hidden="true">★</span></label>`).join('')}<span class="cskh-rate__txt" aria-live="polite">${LABEL[keep.stars]}</span></div></fieldset>
      <label><span>Cảm nhận của bạn</span><textarea class="cskh-input" name="text" rows="4" maxlength="${cfg ? cfg.review.maxChars : 1500}" placeholder="Vị thế nào, đóng gói, giao hàng ra sao… (ít nhất ${cfg ? cfg.review.minChars : 10} ký tự)" required>${esc(keep.text)}</textarea><div class="cskh-count" aria-hidden="true"></div></label>
      ${canPhoto ? `<div><span class="cskh-label">Ảnh thực tế (không bắt buộc, tối đa ${maxP})</span><div class="cskh-photos">${photos.map((p, i) => `<span class="cskh-photos__item${p.loading ? ' is-loading' : ''}"><img src="${esc(p.preview || p.url)}" alt="Ảnh ${i + 1}"><button type="button" data-rv-del="${i}" aria-label="Bỏ ảnh ${i + 1}">×</button></span>`).join('')}
        ${photos.length < maxP ? '<button type="button" class="cskh-btn cskh-btn--ghost" data-rv-add>+ Thêm ảnh</button>' : ''}<input type="file" accept="image/*" multiple hidden data-rv-file></div></div>` : ''}
      <label><span>Tên hiển thị (không bắt buộc)</span><input class="cskh-input" name="nick" maxlength="40" autocomplete="nickname" value="${esc(keep.name)}" placeholder="Để trống: hiện tên gọi của bạn"></label>
      <p class="cskh-err" role="alert" hidden></p>
      <div class="cskh-rv__actions"><button class="cskh-btn" type="submit">Gửi đánh giá</button><button class="cskh-btn cskh-btn--ghost" type="button" data-rv-close>Huỷ</button></div>
    </form>`;
    const f = host.querySelector('form');
    const count = () => { f.querySelector('.cskh-count').textContent = `${f.text.value.trim().length}/${f.text.maxLength}`; };
    f.text.addEventListener('input', count); count();
    f.addEventListener('change', (e) => { if (e.target.name === 'stars') f.querySelector('.cskh-rate__txt').textContent = LABEL[Number(e.target.value)]; });
  }

  /* Ảnh: thu nhỏ còn tối đa 1600px, JPEG 85% trước khi gửi (như shop cũ) */
  async function shrink(file) {
    try {
      const bm = await createImageBitmap(file); const k = Math.min(1, 1600 / Math.max(bm.width, bm.height));
      const c = document.createElement('canvas'); c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
      c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height);
      return await new Promise((ok) => c.toBlob((b) => ok(b || file), 'image/jpeg', 0.85));
    } catch { return file; }
  }
  async function addPhotos(files) {
    const maxP = cfg ? cfg.review.maxPhotos : 4;
    for (const file of [...files].slice(0, maxP - photos.length)) {
      if (!/^image\//.test(file.type)) continue;
      const blob = await shrink(file); const p = { preview: URL.createObjectURL(blob), loading: true }; photos.push(p); renderForm();
      try {
        const r = await api('/upload?for=review', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: blob });
        p.id = r.id; p.url = r.url; p.loading = false;
      } catch (e) { photos = photos.filter((x) => x !== p); showErr(e.message); }
      renderForm();
    }
  }
  const showErr = (m) => { const e = box.querySelector('.cskh-rv__form .cskh-err'); if (e) { e.textContent = m; e.hidden = !m; } };

  async function submit(f) {
    if (busy) return;
    const text = f.text.value.trim(); const st = Number((f.querySelector('input[name=stars]:checked') || {}).value) || 0;
    const min = cfg ? cfg.review.minChars : 10;
    if (!st) return showErr('Bạn chọn số sao nhé');
    if (text.length < min) { showErr(`Bạn viết thêm vài dòng cảm nhận (ít nhất ${min} ký tự) nhé`); f.text.focus(); return; }
    if (photos.some((p) => p.loading)) return showErr('Ảnh đang tải lên, bạn chờ một chút nhé');
    busy = true; const btn = f.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Đang gửi…';
    try {
      const r = await api('/reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: pid, stars: st, text, name: f.nick.value.trim(), photos: photos.map((p) => p.id).filter(Boolean) }) });
      open = false; photos = []; await load();
      const cta = box.querySelector('[data-cskh-rv-cta]'); if (cta) cta.insertAdjacentHTML('beforeend', `<p class="cskh-ok" role="status">${esc(r.msg)}</p>`);
    } catch (e) {
      if (e.login) { location.href = loginUrl(); return; }
      showErr(e.message); btn.disabled = false; btn.textContent = 'Gửi đánh giá';
    } finally { busy = false; }
  }

  async function load() {
    try {
      const [d, c] = await Promise.all([api('/reviews?productId=' + encodeURIComponent(pid)), cfg ? Promise.resolve(cfg) : api('/config')]);
      data = d; cfg = c; shopName = c.shopName || shopName;
      if (!open) photos = data.mine && data.mine.photoItems ? data.mine.photoItems.slice() : [];   // sửa bài: giữ ảnh cũ, khách bỏ / thêm được
      render();
    } catch { /* giữ nguyên HTML render sẵn */ }
  }

  box.addEventListener('click', (e) => {
    const t = e.target;
    if (t.closest('[data-rv-open]')) { open = !open; render(); if (open) { const x = box.querySelector('textarea'); x && x.focus(); } return; }
    if (t.closest('[data-rv-close]')) { open = false; render(); box.querySelector('[data-rv-open]')?.focus(); return; }
    if (t.closest('[data-rv-add]')) { box.querySelector('[data-rv-file]').click(); return; }
    const d = t.closest('[data-rv-del]'); if (d) { photos.splice(Number(d.dataset.rvDel), 1); renderForm(); }
  });
  box.addEventListener('change', (e) => { if (e.target.matches('[data-rv-file]')) { const fs = [...e.target.files]; e.target.value = ''; addPhotos(fs); } });
  box.addEventListener('submit', (e) => { if (e.target.matches('.cskh-rv__form')) { e.preventDefault(); submit(e.target); } });
  if (!box.querySelector('.cskh-rv__list')) {   // trang chưa render sẵn → tự dựng khung
    box.classList.add('cskh-rv'); box.id = box.id || 'cskhReviews';
    box.innerHTML = '<h2>Đánh giá của khách</h2><div class="cskh-rv__head"><div class="cskh-rv__score"></div><div class="cskh-rv__bars"></div><div class="cskh-rv__cta" data-cskh-rv-cta></div></div><div data-cskh-rv-form></div><ol class="cskh-rv__list"></ol>';
  }
  load();
})();
