/* Tab CẨM NANG & TRANG – chép HCK m-content.js: danh sách (nháp / hẹn đăng / đã đăng), trình soạn, ảnh trong bài, thẻ sản phẩm,
   SEO từng bài + xem trước Google. Khác HCK: soạn bằng khung chữ định dạng (HTML), máy chủ LỌC HTML khi lưu. */
(() => {
  'use strict';
  const { $, esc } = ND;
  const S = { kind: 'article', q: '' }; let post = null; let srcMode = false; let lastWarn = [];

  async function listView(el) {
    const r = await ND.api('GET', `/posts?kind=${S.kind}${S.q ? '&q=' + encodeURIComponent(S.q) : ''}`);
    if (ND.can('content')) $('#ndAct').innerHTML = `<button class="btn btn--primary" id="psNew">+ ${S.kind === 'page' ? 'Trang mới' : 'Viết bài mới'}</button>`;
    el.innerHTML = `<div class="nd-act"><label>Loại<select id="psKind"><option value="article" ${S.kind === 'article' ? 'selected' : ''}>Bài Cẩm nang</option><option value="page" ${S.kind === 'page' ? 'selected' : ''}>Trang nội dung</option></select></label>
      <label style="flex:1;min-width:200px">Tìm<input id="psQ" value="${esc(S.q)}" placeholder="Tiêu đề…"></label></div>
      <div class="card tbl"><table><thead><tr><th>Tiêu đề</th><th>Chuyên mục</th><th>Ngày đăng</th><th>Trạng thái</th></tr></thead><tbody>
      ${(r.list || []).map((p) => `<tr><td><a href="#bai/${esc(p.id)}"><b>${esc(p.title)}</b></a><br><small class="muted">/${esc(p.slug)}</small></td><td>${esc(p.category || '—')}</td><td>${p.publishAt ? ND.fmtDate(p.publishAt) : '—'}</td>
        <td><span class="tag tag--${esc(p.status2.key)}">${esc(p.status2.label)}</span>${p.featured ? ' <span class="tag">Nổi bật</span>' : ''}</td></tr>`).join('') || '<tr><td colspan="4">Chưa có bài nào.</td></tr>'}</tbody></table></div>`;
  }

  const prodOpts = (prods) => prods.map((p) => `<label class="chk small"><input type="checkbox" data-prod="${esc(p.id)}" ${post.productIds.includes(String(p.id)) ? 'checked' : ''}>${esc(p.name)}${p.hidden ? ' (đang ẩn)' : ''}</label>`).join('');
  async function editView(el, id) {
    if (!post || (post.id || 'moi') !== id) {
      if (id === 'moi') post = post && !post.id ? post : { kind: S.kind, title: '', slug: '', category: '', excerpt: '', html: '<p></p>', coverId: '', coverAlt: '', status: 'draft', publishAt: null, featured: false, productIds: [], seo: {} };
      else { const r = await ND.api('GET', `/posts/${encodeURIComponent(id)}`); if (!r.ok) { el.innerHTML = ND.warnBox([r.msg]); return; } post = r.post; }
      srcMode = false; lastWarn = [];
    }
    const prods = await ND.loadProducts(); const p = post; const seo = p.seo || {};
    $('#ndAct').innerHTML = `<a class="btn" href="#bai">← Danh sách</a>${p.id && p.status2 && p.status2.key === 'live' ? `<a class="btn" target="_blank" rel="noopener" href="${p.kind === 'page' ? '/trang' : '/cam-nang'}/${esc(p.slug)}">Xem trên web ↗</a>` : ''}${p.id && ND.can('content') ? '<button class="btn btn--red" id="psDel">Xoá</button>' : ''}`;
    el.innerHTML = `<div class="card" id="psForm">
      <div class="row row-2"><label>Tiêu đề <i>*</i><input data-p="title" maxlength="150" value="${esc(p.title)}"></label>
        <label>Đường dẫn (slug)<input data-p="slug" value="${esc(p.slug)}" placeholder="để trống = tự tạo từ tiêu đề"><span class="hint">${p.kind === 'page' ? '/trang/' : '/cam-nang/'}… · Đổi slug sau khi đăng sẽ làm hỏng link cũ.</span></label></div>
      <div class="row row-3"><label>Chuyên mục<input data-p="category" maxlength="40" value="${esc(p.category)}" placeholder="VD: Món ngon"></label>
        <label>Trạng thái<select data-p="status"><option value="draft" ${p.status !== 'published' ? 'selected' : ''}>Bản nháp (khách chưa thấy)</option><option value="published" ${p.status === 'published' ? 'selected' : ''}>Đăng</option></select></label>
        <label>Ngày giờ đăng<input type="datetime-local" data-p="publishAt" value="${ND.toLocalInput(p.publishAt)}"><span class="hint">Ngày ở tương lai = hẹn giờ: bài tự hiện khi tới giờ.</span></label></div>
      <label class="chk"><input type="checkbox" data-p="featured" ${p.featured ? 'checked' : ''}> Bài nổi bật</label>
      <label>Tóm tắt<textarea data-p="excerpt" rows="2" maxlength="300" placeholder="để trống = lấy đầu bài">${esc(p.excerpt)}</textarea></label>
      <label style="margin-top:10px">Nội dung</label>
      <div class="ed-bar" role="toolbar" aria-label="Định dạng">
        <button type="button" data-cmd="bold" title="Đậm"><b>B</b></button><button type="button" data-cmd="italic" title="Nghiêng"><i>I</i></button>
        <button type="button" data-cmd="formatBlock" data-val="h2" title="Tiêu đề lớn">H2</button><button type="button" data-cmd="formatBlock" data-val="h3" title="Tiêu đề nhỏ">H3</button><button type="button" data-cmd="formatBlock" data-val="p" title="Đoạn thường">¶</button>
        <button type="button" data-cmd="insertUnorderedList" title="Gạch đầu dòng">• –</button><button type="button" data-cmd="insertOrderedList" title="Đánh số">1.</button><button type="button" data-cmd="formatBlock" data-val="blockquote" title="Trích dẫn">❝</button>
        <button type="button" data-cmd="link" title="Chèn link">🔗</button><button type="button" data-cmd="unlink" title="Bỏ link">⛓️‍💥</button>
        <button type="button" data-cmd="image" title="Chèn ảnh từ thư viện">🖼️ Ảnh</button><button type="button" data-cmd="product" title="Chèn thẻ sản phẩm">🛍️ Sản phẩm</button>
        <button type="button" data-cmd="removeFormat" title="Xoá định dạng">✕</button><button type="button" data-cmd="src" title="Xem / sửa HTML">${srcMode ? 'Soạn thường' : '&lt;/&gt; HTML'}</button>
        <button type="button" data-cmd="check" title="Kiểm tra nội dung">✓ Kiểm tra</button>
      </div>
      ${srcMode ? `<textarea class="ed-src" id="psSrc" aria-label="Mã HTML">${esc(p.html)}</textarea>` : `<div class="ed" id="psEd" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Nội dung bài"></div>`}
      <p class="hint">Dán chữ từ Word / web được, máy chủ sẽ lọc: bỏ mã chạy, khung nhúng, kiểu chữ lạ. Thẻ sản phẩm hiện dạng [[sp:slug]] trong khung soạn.</p>
      <div id="psWarn">${ND.warnBox(lastWarn)}</div>
      <h3>Sản phẩm gắn với bài</h3><div class="row row-3">${prodOpts(prods) || '<span class="muted">Chưa có danh sách sản phẩm (hook listProducts).</span>'}</div>
      <p class="hint">Bài gắn sản phẩm nhóm Sữa / Vitamin sẽ tự in câu bắt buộc ở cuối bài.</p>
      <h3>Ảnh đại diện</h3><div class="nd-act" style="align-items:center">${p.coverThumb ? `<img src="${esc(p.coverThumb)}" alt="" style="width:120px;height:80px;object-fit:cover;border-radius:8px">` : `<span class="muted small">${p.coverId ? 'Đã chọn ảnh' : 'Chưa có ảnh'}</span>`}
        <button type="button" class="btn btn--sm" id="psCover">Chọn ảnh</button>${p.coverId ? '<button type="button" class="btn btn--sm" id="psCoverX">Bỏ ảnh</button>' : ''}</div>
      <h3>SEO</h3><div class="row row-2"><div>
        <label>Tiêu đề SEO <span class="muted" id="psTL"></span><input data-s="title" maxlength="70" value="${esc(seo.title || '')}" placeholder="${esc(p.title)} – Polome"></label>
        <label>Mô tả SEO <span class="muted" id="psDL"></span><textarea data-s="description" rows="3" maxlength="170">${esc(seo.description || '')}</textarea></label>
        <label>Canonical (tuỳ chọn)<input data-s="canonical" value="${esc(seo.canonical || '')}" placeholder="để trống = link của bài"></label>
        <label>Ảnh khi chia sẻ Facebook/Zalo (tuỳ chọn)<input data-s="ogImage" value="${esc(seo.ogImage || '')}" placeholder="để trống = ảnh đại diện"></label>
        <label class="chk"><input type="checkbox" data-s="noindex" ${seo.noindex ? 'checked' : ''}> Ẩn khỏi Google (noindex)</label></div>
        <div><b>Xem trước trên Google</b><div class="goo"><div class="goo__u" id="psGU"></div><div class="goo__t" id="psGT"></div><div class="goo__d" id="psGD"></div></div><p class="hint">Nên: tiêu đề 50–60 ký tự, mô tả 120–155 ký tự.</p></div></div>
      ${ND.can('content') ? '<div class="nd-act" style="margin-top:12px"><button class="btn btn--primary" id="psSave">Lưu</button></div>' : ''}</div>`;
    if (!srcMode) { $('#psEd').innerHTML = p.html || '<p></p>'; try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* trình duyệt cũ */ } }   // HTML đã được máy chủ lọc khi lưu
    preview();
  }

  function read() {
    if (!post || !$('#psForm')) return;
    document.querySelectorAll('#psForm [data-p]').forEach((el) => { post[el.dataset.p] = el.type === 'checkbox' ? el.checked : el.value; });
    post.seo = post.seo || {}; document.querySelectorAll('#psForm [data-s]').forEach((el) => { post.seo[el.dataset.s] = el.type === 'checkbox' ? el.checked : el.value.trim(); });
    post.productIds = [...document.querySelectorAll('#psForm [data-prod]:checked')].map((c) => c.dataset.prod);
    post.html = srcMode ? $('#psSrc').value : $('#psEd').innerHTML;
  }
  function preview() {
    if (!$('#psGT')) return; read(); const s = post.seo || {};
    const t = s.title || `${post.title} – Polome`; const d = s.description || post.excerpt || '';
    $('#psGT').textContent = t; $('#psGD').textContent = d.slice(0, 160); $('#psGU').textContent = `${location.host} › ${post.kind === 'page' ? 'trang' : 'cam-nang'} › ${post.slug || '…'}`;
    $('#psTL').textContent = `(${(s.title || '').length}/60)`; $('#psDL').textContent = `(${(s.description || '').length}/155)`;
  }
  const exec = (cmd, val) => { $('#psEd').focus(); document.execCommand(cmd, false, val); };

  document.addEventListener('input', (e) => { if (e.target.closest('#psForm')) preview(); if (e.target.id === 'psQ') { clearTimeout(S.t); S.t = setTimeout(() => { S.q = e.target.value.trim(); ND.refresh(); }, 350); } });
  document.addEventListener('change', (e) => { if (e.target.id === 'psKind') { S.kind = e.target.value; ND.refresh(); } });
  document.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.id === 'psNew') { post = null; return ND.go('#bai/moi'); }
    if (!$('#psForm')) return;
    const b = t.closest('[data-cmd]');
    if (b) {
      const c = b.dataset.cmd;
      if (c === 'src') {
        read();
        if (srcMode) { const r = await ND.api('POST', '/sanitize', { html: post.html }); if (!r.ok) { ND.toast(r.msg, 'err'); return; } post.html = r.html; lastWarn = r.warnings || []; }   // lọc trước khi đưa HTML tự gõ vào khung soạn
        srcMode = !srcMode; return ND.refresh();
      }
      if (srcMode && c !== 'check') { ND.toast('Đang ở chế độ HTML: bấm "Soạn thường" để dùng nút định dạng'); return; }
      if (c === 'link') { const u = prompt('Dán link (bắt đầu bằng / cho trang trong web, hoặc https://):'); if (u) exec('createLink', u.trim()); return; }
      if (c === 'image') { const m = await ND.pickMedia(); if (m) { const cap = m.alt; exec('insertHTML', `<figure><img src="${esc(m.variants.find((v) => v.width === 800 && v.format === 'webp')?.url || m.url)}" alt="${esc(m.alt)}" width="${m.width}" height="${m.height}"><figcaption>${esc(cap)}</figcaption></figure><p></p>`); } return; }
      if (c === 'product') { const prods = await ND.loadProducts(); const name = prompt('Gõ một phần tên sản phẩm cần chèn:'); if (!name) return; const k = name.toLowerCase(); const p = prods.find((x) => x.name.toLowerCase().includes(k)); if (!p) { ND.toast('Không thấy sản phẩm', 'err'); return; } exec('insertHTML', `<p>[[sp:${esc(p.slug)}]]</p><p></p>`); ND.toast('Đã chèn thẻ: ' + p.name, 'ok'); return; }
      if (c === 'check') { read(); const r = await ND.api('POST', '/sanitize', { html: post.html }); lastWarn = r.warnings || []; $('#psWarn').innerHTML = lastWarn.length ? ND.warnBox(lastWarn) : '<div class="okbox">Nội dung ổn: không có gì bị lọc bỏ.</div>'; return; }
      return exec(c, b.dataset.val ? `<${b.dataset.val}>` : undefined);
    }
    if (t.id === 'psCover') { read(); const m = await ND.pickMedia(); if (m) { post.coverId = m.id; post.coverThumb = m.thumb; post.coverAlt = m.alt; } return ND.refresh(); }
    if (t.id === 'psCoverX') { read(); post.coverId = ''; post.coverThumb = ''; return ND.refresh(); }
    if (t.id === 'psSave') {
      read(); const body = { ...post }; if (body.publishAt && typeof body.publishAt === 'string') body.publishAt = Date.parse(body.publishAt + ':00+07:00'); if (!body.publishAt) body.publishAt = '';
      t.disabled = true; const r = await ND.api('POST', '/posts', body); t.disabled = false;
      if (!r.ok) { $('#psWarn').innerHTML = ND.warnBox(r.errors || [r.msg]); return; }
      lastWarn = r.warnings || []; post = { ...r.post, coverThumb: post.coverThumb };
      ND.toast(lastWarn.length ? 'Đã lưu – có vài điểm cần xem lại' : 'Đã lưu', lastWarn.length ? '' : 'ok');
      return ND.go('#bai/' + r.post.id);
    }
    if (t.id === 'psDel') { if (!(await ND.ask(`Xoá "${esc(post.title)}"? Khách sẽ không đọc được nữa.`, 'Xoá'))) return; const r = await ND.api('POST', `/posts/${encodeURIComponent(post.id)}/delete`); ND.toast(r.ok ? 'Đã xoá' : r.msg, r.ok ? 'ok' : 'err'); post = null; return ND.go('#bai'); }
  });

  ND.tab({ key: 'bai', order: 3, label: 'Cẩm nang & trang', title: 'Bài viết Cẩm nang & trang nội dung', perm: 'view', render: (el, sub) => (sub ? editView(el, sub) : listView(el)) });
})();
