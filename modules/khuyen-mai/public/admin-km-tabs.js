/* Quản trị › Khuyến mãi – 5 tab danh sách + form: Flash sale, Combo, Mã giảm giá, Quà tặng, Trang sự kiện. */
(() => {
  'use strict';
  const KM = window.KM, { esc, money, vnText, tag } = KM;
  const eventOpts = () => [['', '— không gắn —']].concat((KM.data.event || []).map((e) => [e.id, e.title]));
  const OFF = { k: 'off', t: 'check', label: 'Tạm tắt' };

  // Cột Sản phẩm của Flash sale: 1 hàng ảnh nhỏ (mỗi sản phẩm 1 ảnh), quá 6 thì nút +N bấm để xem hết. Rê chuột vào ảnh thấy tên và mức giảm.
  const MAX_ANH = 6;
  const giam = (i) => (i.price ? 'còn ' + money(i.price) : Number(i.pct) > 0 ? '−' + i.pct + '%' : 'giữ giá');
  const anhSP = (items) => {
    const m = new Map();
    (items || []).forEach((i) => { const k = Number(i.productId); m.set(k, [...(m.get(k) || []), (i.variant ? i.variant + ': ' : '') + giam(i)]); });
    const ds = [...m], du = ds.length - MAX_ANH, pct = (items || []).filter((i) => !i.price).map((i) => Number(i.pct) || 0).filter(Boolean);
    const lo = Math.min(...pct), hi = Math.max(...pct);
    const tom = [pct.length ? 'giảm ' + (lo === hi ? lo : lo + '–' + hi) + '%' : '', (items || []).some((i) => i.price) ? 'có giá riêng' : ''].filter(Boolean).join(', ') || 'giữ giá';
    return `<div class="km-anh">${ds.map(([id, g], n) => {
      const p = KM.product(id), ten = KM.pname(id) + ' – ' + [...new Set(g)].join(', ');
      return `<img src="${esc((p && p.image) || '/img/no-image.svg')}" alt="${esc(ten)}" title="${esc(ten)}" width="40" height="40" loading="lazy"${n >= MAX_ANH ? ' class="km-anh-du"' : ''}>`;
    }).join('')}${du > 0 ? `<button type="button" class="km-anh-them" data-them="+${du}" aria-expanded="false" title="Xem hết ${ds.length} sản phẩm">+${du}</button>` : ''}</div><span class="km-muted km-small">${ds.length} sản phẩm · ${tom}</span>`;
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.km-anh-them'); if (!b) return;
    const mo = b.parentElement.classList.toggle('mo'); b.setAttribute('aria-expanded', mo); b.textContent = mo ? 'Thu gọn' : b.dataset.them;
  });

  const DEFS = [
    { key: 'flash', kind: 'flash', label: 'Flash sale', title: 'Flash sale',
      intro: 'Giảm giá trong khoảng giờ THẬT. Đồng hồ trang chủ đếm tới giờ kết thúc; hết giờ giá tự về như cũ. Giá gạch ngang = giá bán thường ngày.',
      fields: [
        { k: 'name', label: 'Tên đợt', wide: true },
        { k: 'start', t: 'datetime', label: 'Bắt đầu' },
        { k: 'end', t: 'datetime', label: 'Kết thúc (bắt buộc)', help: 'Đồng hồ đếm ngược tới đúng giờ này.' },
        { k: 'dailyFrom', t: 'time', label: 'Mỗi ngày từ (tuỳ chọn)', help: 'Như "Giờ vàng": chỉ giảm trong khung giờ này mỗi ngày.' },
        { k: 'dailyTo', t: 'time', label: 'Mỗi ngày đến' },
        { k: 'eventId', t: 'select', label: 'Gắn trang sự kiện', opts: eventOpts },
        { k: 'showOnHome', t: 'check', label: 'Hiện ở khối Flash sale trang chủ' }, OFF,
        { k: 'items', t: 'rows', label: 'Sản phẩm giảm giá', addLabel: 'Thêm sản phẩm', fields: [
          { k: 'productId', t: 'product', label: 'Sản phẩm' }, { k: 'variant', t: 'variant', label: 'Phân loại' },
          { k: 'pct', t: 'number', label: '% giảm (0 = giữ giá)', min: 0, step: 1 }, { k: 'price', t: 'number', label: 'hoặc giá flash (đ)', min: 0, step: 1000 }] },
      ],
      blank: () => ({ showOnHome: true, items: [{}] }),
      cols: ['Tên', 'Thời gian', 'Sản phẩm', 'Trạng thái'],
      row: (x) => [esc(x.name), `${vnText(x.start)} → ${vnText(x.end)}${x.dailyFrom ? `<br><span class="km-muted">${esc(x.dailyFrom)}–${esc(x.dailyTo)} mỗi ngày</span>` : ''}`,
        anhSP(x.items), KM.state(x)] },

    { key: 'combo', kind: 'combo', label: 'Combo', title: 'Combo',
      intro: 'Khách bỏ đủ bộ vào giỏ là tự được giá combo (chỉ khi rẻ hơn giá đang bán, kể cả giá flash). Món trong combo không tính quà tặng.',
      fields: [
        { k: 'name', label: 'Tên combo', wide: true }, { k: 'price', t: 'number', label: 'Giá cả bộ (đ)', min: 0, step: 1000 },
        { k: 'start', t: 'datetime', label: 'Bắt đầu (tuỳ chọn)' }, { k: 'end', t: 'datetime', label: 'Kết thúc (tuỳ chọn)' }, OFF,
        { k: 'note', t: 'textarea', label: 'Ghi chú cho khách' },
        { k: 'items', t: 'rows', label: 'Gồm', addLabel: 'Thêm món', fields: [
          { k: 'productId', t: 'product', label: 'Sản phẩm' }, { k: 'variant', t: 'variant', label: 'Phân loại' }, { k: 'qty', t: 'number', label: 'Số lượng', min: 1, step: 1 }] },
      ],
      blank: () => ({ items: [{ qty: 1 }, { qty: 1 }] }),
      cols: ['Combo', 'Gồm', 'Giá lẻ → combo', 'Trạng thái'],
      row: (x) => { const le = retail(x); return [esc(x.name), x.items.map((i) => `${i.qty} × ${esc(KM.pname(i.productId))}`).join('<br>'), `${money(le)} → <b>${money(x.price)}</b>${le > x.price ? '' : '<br>' + tag('Không rẻ hơn giá lẻ', 'km-tag--wait')}`, KM.state(x)]; } },

    { key: 'coupon', kind: 'coupon', label: 'Mã giảm giá', title: 'Mã giảm giá', idOf: (x) => x.code,
      intro: 'Mỗi đơn dùng 1 mã. Mã riêng tư không hiện công khai, chỉ ai có mã mới dùng được. Mã miễn phí ship công khai, không giới hạn lượt sẽ tự áp khi đơn đủ điều kiện.',
      fields: [
        { k: 'code', label: 'Mã khách gõ', help: 'Chữ và số, 3–20 ký tự. Đổi mã = tạo mã mới.' }, { k: 'name', label: 'Tên (chỉ quản trị thấy)' },
        { k: 'scope', t: 'select', label: 'Loại', opts: [['shop', 'Toàn shop'], ['product', 'Theo sản phẩm'], ['private', 'Riêng tư (không hiện công khai)']] },
        { k: 'type', t: 'select', label: 'Kiểu giảm', opts: [['percent', 'Giảm %'], ['fixed', 'Giảm số tiền'], ['ship', 'Miễn phí giao hàng']] },
        { k: 'value', t: 'number', label: 'Mức giảm (% hoặc đ)', min: 0 }, { k: 'max', t: 'number', label: 'Giảm tối đa (đ, mã %)', min: 0, step: 1000 },
        { k: 'min', t: 'number', label: 'Đơn tối thiểu (đ)', min: 0, step: 1000 },
        { k: 'start', t: 'datetime', label: 'Bắt đầu' }, { k: 'end', t: 'datetime', label: 'Hết hạn' },
        { k: 'totalLimit', t: 'number', label: 'Tổng lượt dùng (0 = không giới hạn)', min: 0, step: 1 },
        { k: 'oncePerCustomer', t: 'check', label: 'Mỗi số điện thoại dùng 1 lần' }, { k: 'firstOrderOnly', t: 'check', label: 'Chỉ cho đơn đầu tiên' }, OFF,
        { k: 'products', t: 'products', label: 'Sản phẩm áp dụng (chỉ cho mã theo sản phẩm)' },
        { k: 'description', t: 'textarea', label: 'Mô tả hiện cho khách' },
      ],
      blank: () => ({ scope: 'shop', type: 'percent' }),
      cols: ['Mã', 'Giảm', 'Loại', 'Đã dùng', 'Hạn', 'Trạng thái'],
      row: (x) => [`<b>${esc(x.code)}</b>${x.name ? `<br><span class="km-muted">${esc(x.name)}</span>` : ''}`, esc(cText(x)),
        { shop: 'Toàn shop', product: 'Theo sản phẩm', private: 'Riêng tư' }[x.scope], `${x.used || 0}${x.totalLimit ? ' / ' + x.totalLimit : ''}`, `${vnText(x.start)} → ${vnText(x.end)}`, KM.state(x)] },

    { key: 'gift', kind: 'gift', label: 'Quà tặng', title: 'Chương trình quà tặng',
      intro: 'Theo tiền (vd đơn từ 1.000.000đ tặng 1 hộp) hoặc theo số lượng (vd 1 thùng tặng 5 gói, 2 thùng tặng 10). Các chương trình không cộng dồn: web lấy chương trình có quà giá trị cao nhất, trừ chương trình đánh dấu "cộng dồn".',
      fields: [
        { k: 'name', label: 'Tên chương trình', wide: true },
        { k: 'start', t: 'datetime', label: 'Bắt đầu' }, { k: 'end', t: 'datetime', label: 'Kết thúc (bắt buộc)' },
        { k: 'kind', t: 'select', label: 'Tính theo', opts: [['amount', 'Số tiền'], ['count', 'Số lượng (thùng, hộp…)']] },
        { k: 'scope', t: 'select', label: 'Tính trên', opts: [['products', 'Chỉ sản phẩm chính'], ['order', 'Cả đơn (trừ hàng loại trừ)']] },
        { k: 'unit', label: 'Đơn vị (khi tính số lượng)', help: 'vd: thùng' },
        { k: 'keyword', label: 'Chỉ đếm phân loại có chữ', help: 'vd: thùng – gói lẻ không tính' },
        { k: 'giftName', label: 'Tên quà', help: 'vd: gói nước ép' }, { k: 'giftValue', t: 'number', label: 'Giá trị 1 phần quà (đ)', min: 0, step: 1000, help: 'Để so chương trình nào lợi hơn.' },
        { k: 'orDiscountPct', t: 'number', label: 'Cho chọn giảm % thay quà (0 = không)', min: 0, step: 1 },
        { k: 'eventId', t: 'select', label: 'Gắn trang sự kiện', opts: eventOpts },
        { k: 'stack', t: 'check', label: 'Cộng dồn với chương trình khác' }, { k: 'newCustomersOnly', t: 'check', label: 'Chỉ khách chưa có hạng', help: 'Khách có hạng giảm % thì nhận chiết khấu thay quà (như shop cũ).' }, OFF,
        { k: 'tiers', t: 'rows', label: 'Mốc tặng', addLabel: 'Thêm mốc', fields: [{ k: 'min', t: 'number', label: 'Từ (đ hoặc số lượng)', min: 0 }, { k: 'qty', t: 'number', label: 'Tặng (số quà)', min: 1, step: 1 }] },
        { k: 'mainProducts', t: 'products', label: 'Sản phẩm chính (khi "Chỉ sản phẩm chính")' },
        { k: 'exclude', t: 'products', label: 'Không tính (khi "Cả đơn")' },
        { k: 'giftOptions', t: 'rows', label: 'Khách chọn 1 trong các quà', addLabel: 'Thêm lựa chọn', fields: [{ k: 'label', label: 'Tên lựa chọn (vd Vị cam)' }, { k: 'productId', t: 'product', label: 'hoặc sản phẩm làm quà' }, { k: 'isDefault', t: 'check', label: 'Mặc định khi khách chưa chọn' }] },
        { k: 'description', t: 'textarea', label: 'Mô tả cho khách (để trống tự viết)' },
      ],
      blank: () => ({ kind: 'amount', scope: 'products', tiers: [{}], giftOptions: [{}] }),
      cols: ['Chương trình', 'Thời gian', 'Trạng thái'], // mốc tặng chỉ hiện khi rê chuột vào tên hoặc bấm Sửa
      row: (x) => [`<span title="${x.tiers.map((b) => `${x.kind === 'count' ? b.min + ' ' + esc(x.unit) : money(b.min)} → ${b.qty} ${esc(x.giftName)}`).join('&#10;')}">${esc(x.name)}</span>${x.stack ? ' ' + tag('cộng dồn') : ''}`, `${vnText(x.start)} → ${vnText(x.end)}`, KM.state(x)] },

    { key: 'event', kind: 'event', label: 'Trang sự kiện', title: 'Trang sự kiện / landing riêng', offKey: 'hidden',
      intro: 'Mỗi sự kiện có trang riêng /su-kien/&lt;đường-dẫn&gt;. Trang tự hiện từ ngày "Hiện trang từ", đếm ngược tới giờ bắt đầu rồi giờ kết thúc; hết giờ trang báo đã kết thúc.',
      fields: [
        { k: 'title', label: 'Tên sự kiện', wide: true }, { k: 'slug', label: 'Đường dẫn', help: 'Để trống thì tự tạo từ tên. vd: ngay-phu-nu-20-10' },
        { k: 'tagline', label: 'Khẩu hiệu' }, { k: 'banner', label: 'Ảnh banner (đường dẫn ảnh)', help: 'vd /img/su-kien/2010.jpg' }, { k: 'bannerAlt', label: 'Mô tả ảnh (cho người khiếm thị)' },
        { k: 'showFrom', t: 'datetime', label: 'Hiện trang từ' }, { k: 'start', t: 'datetime', label: 'Bắt đầu' }, { k: 'end', t: 'datetime', label: 'Kết thúc' },
        { k: 'noindex', t: 'check', label: 'Không cho Google lập chỉ mục (noindex)', help: 'Nên bật với trang ngắn ngày.' },
        { k: 'pauseRegular', t: 'check', label: 'Trong giờ sự kiện chỉ chạy flash sale / quà gắn sự kiện này', help: 'Tạm dừng chương trình thường ngày (như shop cũ ngày 10.10).' },
        { k: 'hidden', t: 'check', label: 'Ẩn trang (bản nháp)' },
        { k: 'description', t: 'textarea', label: 'Mô tả ngắn (Google, Facebook)' },
        { k: 'rules', t: 'lines', label: 'Thể lệ (mỗi dòng 1 ý)' },
        { k: 'products', t: 'products', label: 'Sản phẩm trong chương trình' },
        { k: 'blocks', t: 'rows', label: 'Khối nội dung thêm', addLabel: 'Thêm khối', fields: [{ k: 'title', label: 'Tiêu đề khối' }, { k: 'lines', t: 'textarea', label: 'Các dòng (mỗi dòng 1 ý)' }, { k: 'products', label: 'Mã sản phẩm (id, cách nhau dấu phẩy)' }] },
      ],
      blank: () => ({ noindex: true, blocks: [] }),
      cols: ['Sự kiện', 'Thời gian', 'Trạng thái', 'Trang'],
      row: (x) => [esc(x.title), `Hiện từ ${vnText(x.showFrom)}<br>${vnText(x.start)} → ${vnText(x.end)}`, KM.state(x, 'hidden') + (x.noindex ? ' ' + tag('noindex') : ''),
        `<a href="/su-kien/${esc(x.slug)}" target="_blank" rel="noopener">/su-kien/${esc(x.slug)}</a><br><a href="/su-kien/${esc(x.slug)}?xem-thu=1" target="_blank" rel="noopener">Xem thử</a>`] },
  ];

  function retail(c) { return c.items.reduce((s, i) => { const p = KM.product(i.productId); if (!p) return s; const v = p.variants && p.variants.length ? p.variants[i.variant ?? 0] : null; return s + (v ? v.price : p.price) * i.qty; }, 0); }
  function cText(c) { return c.type === 'ship' ? 'Miễn phí ship' : c.type === 'percent' ? `${c.value}%${c.max ? ` (tối đa ${money(c.max)})` : ''}` : money(c.value); }
  const listOf = (d) => KM.data[d.kind] || [];
  const idOf = (d, x) => (d.idOf ? d.idOf(x) : x.id);

  function list(d, body) {
    const items = listOf(d);
    body.innerHTML = `<div class="km-card"><div class="km-head"><h2>${esc(d.title)}</h2>${KM.canEdit ? `<a class="km-btn" href="#/${d.key}/moi">+ Tạo mới</a>` : ''}</div>
      <p class="km-note">${d.intro}</p>
      ${items.length ? `<div class="km-tbl"><table><thead><tr>${d.cols.map((c) => `<th>${c}</th>`).join('')}<th></th></tr></thead><tbody>${items.map((x) => `<tr>${d.row(x).map((c) => `<td>${c}</td>`).join('')}<td class="km-num">${KM.canEdit ? `
        <a class="km-btn km-btn--light km-btn--sm" href="#/${d.key}/sua/${encodeURIComponent(idOf(d, x))}">Sửa</a>
        <button class="km-btn km-btn--light km-btn--sm" data-off="${esc(idOf(d, x))}" data-v="${x[d.offKey || 'off'] ? 0 : 1}">${x[d.offKey || 'off'] ? (d.offKey ? 'Hiện' : 'Bật') : (d.offKey ? 'Ẩn' : 'Tắt')}</button>
        <button class="km-btn km-btn--light km-btn--sm" data-del="${esc(idOf(d, x))}">Xoá</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : KM.empty('Chưa có mục nào', KM.canEdit ? 'Bấm "Tạo mới" để thêm.' : '')}</div>`;
    body.onclick = async (e) => {
      const off = e.target.closest('[data-off]'), del = e.target.closest('[data-del]');
      if (off && await KM.run(`/${d.kind}/${encodeURIComponent(off.dataset.off)}/off`, { off: off.dataset.v === '1' }, 'Đã lưu')) KM.refresh();
      if (del && await KM.ask({ title: 'Xoá mục này?', html: `<p>${esc(del.dataset.del)} sẽ bị xoá hẳn. Muốn tạm dừng thì bấm "Tắt" thay vì xoá.</p>`, ok: 'Xoá', danger: true })
        && await KM.run(`/${d.kind}/${encodeURIComponent(del.dataset.del)}/delete`, {}, 'Đã xoá')) KM.refresh();
    };
  }

  function form(d, body, id) {
    const cur = id ? listOf(d).find((x) => String(idOf(d, x)) === id) : null;
    if (id && !cur) { body.innerHTML = `<div class="km-card">${KM.empty('Không thấy mục này')}</div>`; return; }
    const v = cur || d.blank();
    body.innerHTML = `<div class="km-card"><div class="km-head"><h2>${cur ? 'Sửa' : 'Tạo'} ${esc(d.title.toLowerCase())}</h2><a href="#/${d.key}">← Danh sách</a></div>
      <p class="km-note">${d.intro}</p><form id="kmForm" novalidate>${KM.formHtml(d.fields, v)}
      <div class="km-btns"><button class="km-btn" type="submit">Lưu</button><a class="km-btn km-btn--light" href="#/${d.key}">Huỷ</a></div></form></div>`;
    body.onclick = null;
    KM.$('#kmForm').onsubmit = async (e) => {
      e.preventDefault();
      const data = KM.collect(e.target, d.fields);
      if (cur && d.kind !== 'coupon') data.id = cur.id;
      const r = await KM.run('/' + d.kind, data, 'Đã lưu');
      if (r) KM.go('#/' + d.key);
    };
  }

  DEFS.forEach((d) => KM.tab(d.key, d.label, (body, sub) => {
    if (sub === 'moi') return form(d, body, null);
    if (sub.startsWith('sua/')) return form(d, body, decodeURIComponent(sub.slice(4)));
    return list(d, body);
  }));
})();
