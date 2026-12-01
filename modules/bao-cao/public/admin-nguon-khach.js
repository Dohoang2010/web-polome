/* Tab Nguồn khách – khách đến từ đâu, phễu mua hàng, bài đăng / chiến dịch và chương trình nào ra đơn, sản phẩm xem → mua (HCK m-thong-ke-ban.js). */
(() => {
  'use strict';
  const B = window.BC, { esc, money, num } = B;
  const CHANNELS = [['facebook', 'Facebook'], ['zalo', 'Zalo'], ['tiktok', 'TikTok'], ['instagram', 'Instagram'], ['youtube', 'YouTube'], ['email', 'Email'], ['sms', 'SMS'], ['qr', 'QR / in ấn']];
  const COLORS = ['#8A93A6', '#6E8FD8', '#E3A23B', '#E8552B', '#1F9254'];
  const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);

  async function render(el) {
    const bar = B.rangeBar(() => load(el));
    el.innerHTML = `<div class="bc-card bc-card--flat">${bar.html}</div><div id="nkBody">${B.loading()}</div>${linkBuilder()}`;
    bar.bind(el); bindLink(el); await load(el);
  }
  async function load(el) {
    const box = B.$('#nkBody', el); box.innerHTML = B.loading();
    const d = await B.api('/nguon-khach', B.rangeQuery());
    if (!d.ok) { box.innerHTML = B.errBox(d.msg); return; }
    const t = d.total;
    box.innerHTML = `
      ${d.tracking ? '' : '<div class="bc-card bc-note">Đang tắt đo truy cập (POLOME_ADMIN_TRACKING=off): phễu và lượt vào sẽ bằng 0, chỉ còn số đơn theo nguồn.</div>'}
      <p class="bc-muted bc-small">Từ ${B.dayVN(d.from)} đến ${B.dayVN(d.to)}</p>
      <div class="bc-kpis">
        ${B.kpi('Lượt vào web', num(t.sessions), `${num(t.visitors)} khách (máy) khác nhau`)}
        ${B.kpi('Đơn hàng', num(t.orders), `${num(t.ordersWithSource)} đơn biết nguồn`, 'bc-kpi--main')}
        ${B.kpi('Doanh thu', money(t.revenue), 'không tính đơn huỷ, hoàn')}
        ${B.kpi('Tỉ lệ chốt đơn', B.pct(t.rate), 'đơn / lượt vào')}
      </div>
      <section class="bc-card" aria-labelledby="nkPheu"><h2 id="nkPheu">Phễu mua hàng (theo lượt vào)</h2>
        <div class="bc-funnel">${d.funnel.map((s, i) => `<div class="bc-funnel__row"><span>${esc(s.label)}</span>
          <div class="bc-funnel__bar"><i style="width:${Math.max(t.sessions ? s.n / t.sessions * 100 : 0, s.n ? 1.5 : 0)}%;background:${COLORS[i]}"></i></div>
          <b>${num(s.n)}</b><small>${s.pct == null ? '' : B.pct(s.pct)}</small></div>`).join('')}</div>
        <p class="bc-muted bc-small">${hint(d.funnel)}</p></section>
      <section class="bc-card" aria-labelledby="nkNguon"><h2 id="nkNguon">Khách đến từ đâu</h2>${table(d.sources, 'Nguồn')}
        <p class="bc-muted bc-small">"Chưa rõ" = đơn đặt trước khi bật đo hoặc đơn nhập tay. "Trực tiếp" = khách gõ thẳng địa chỉ web, hoặc mở từ Zalo / Messenger mà link không gắn đuôi theo dõi.</p></section>
      <section class="bc-card" aria-labelledby="nkBai"><h2 id="nkBai">Bài đăng / chiến dịch (link theo dõi)</h2>
        ${d.campaigns.length ? table(d.campaigns, 'Kênh · bài') : '<p class="bc-muted">Chưa có bài nào dùng link theo dõi. Tạo link ở khung cuối trang rồi dán vào bài đăng.</p>'}</section>
      <section class="bc-card" aria-labelledby="nkCt"><h2 id="nkCt">Chương trình nào ra đơn</h2>
        ${d.programs.length ? `<div class="bc-tbl-wrap"><table class="bc-tbl"><thead><tr><th>Chương trình / ưu đãi</th><th class="bc-num">Số đơn</th><th class="bc-num">Doanh thu</th><th class="bc-num">% số đơn</th></tr></thead><tbody>
          ${d.programs.map((x) => `<tr><td>${esc(x.name)}</td><td class="bc-num">${num(x.orders)}</td><td class="bc-num">${money(x.revenue)}</td><td class="bc-num">${B.pct(x.share)}</td></tr>`).join('')}</tbody></table></div>
          <p class="bc-muted bc-small">Một đơn dùng nhiều ưu đãi (vd mã giảm giá + quà) được tính cho mỗi ưu đãi.</p>` : '<p class="bc-muted">Chưa có đơn trong kỳ.</p>'}</section>
      <section class="bc-card" aria-labelledby="nkSp"><h2 id="nkSp">Sản phẩm: được xem → được mua</h2>
        ${d.products.length ? `<div class="bc-tbl-wrap"><table class="bc-tbl"><thead><tr><th>Sản phẩm</th><th class="bc-num">Lượt xem</th><th class="bc-num">Thêm giỏ</th><th class="bc-num">Đơn</th><th class="bc-num">Số lượng</th><th class="bc-num">Doanh thu</th><th class="bc-num">Tỉ lệ mua</th></tr></thead><tbody>
          ${d.products.map((x) => `<tr${x.views >= 20 && x.rate != null && x.rate < 1 ? ' class="bc-warn-row"' : ''}><td>${esc(x.name)}</td><td class="bc-num">${num(x.views)}</td><td class="bc-num">${num(x.carts)}</td><td class="bc-num">${num(x.orders)}</td><td class="bc-num">${num(x.qty)}</td><td class="bc-num">${money(x.revenue)}</td><td class="bc-num">${B.pct(x.rate)}</td></tr>`).join('')}</tbody></table></div>
          <p class="bc-muted bc-small">Dòng tô vàng: nhiều người xem (từ 20) nhưng rất ít người mua (dưới 1%) – nên xem lại giá, ảnh, mô tả của sản phẩm đó.</p>` : '<p class="bc-muted">Chưa có dữ liệu.</p>'}</section>`;
  }

  /* Gợi ý bước rơi nhiều nhất (HCK: "Bước nào tụt mạnh nhất là chỗ nên cải thiện") */
  function hint(f) {
    if (!f[0].n) return 'Chưa có lượt vào nào được ghi. Kiểm tra script theo-doi.js đã gắn vào trang khách chưa.';
    let worst = null;
    for (let i = 1; i < f.length; i++) { const keep = f[i - 1].n ? f[i].n / f[i - 1].n : 1; if (!worst || keep < worst.keep) worst = { keep, from: f[i - 1].label, to: f[i].label }; }
    return `Rơi nhiều nhất ở bước "${worst.from}" → "${worst.to}" (chỉ ${Math.round(worst.keep * 100)}% đi tiếp). Ví dụ: nhiều người thêm giỏ nhưng ít người thanh toán → xem lại phí ship, mã giảm giá, trang thanh toán.`;
  }

  const table = (rows, col) => (rows.length ? `<div class="bc-tbl-wrap"><table class="bc-tbl"><thead><tr><th>${col}</th><th class="bc-num">Lượt vào</th><th class="bc-num">Xem SP</th><th class="bc-num">Thêm giỏ</th><th class="bc-num">Đơn</th><th class="bc-num">Doanh thu</th><th class="bc-num">Tỉ lệ chốt</th></tr></thead><tbody>
    ${rows.map((x) => `<tr><td><b>${esc(x.name)}</b></td><td class="bc-num">${num(x.sessions)}</td><td class="bc-num">${num(x.productViews)}</td><td class="bc-num">${num(x.carts)}</td><td class="bc-num">${num(x.orders)}</td><td class="bc-num">${money(x.revenue)}</td><td class="bc-num">${B.pct(x.rate)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="bc-muted">Chưa có dữ liệu trong kỳ này.</p>');

  function linkBuilder() {
    return `<section class="bc-card" aria-labelledby="nkLink"><h2 id="nkLink">Tạo link theo dõi cho bài đăng</h2>
      <p class="bc-muted">Mỗi bài đăng (Facebook, Zalo, TikTok…) dùng một link riêng. Bảng "Bài đăng / chiến dịch" ở trên sẽ cho biết bài nào mang về khách và đơn.</p>
      <div class="bc-form3">
        <label class="bc-field">Kênh<select id="nkKenh">${CHANNELS.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
        <label class="bc-field">Tên bài (ngắn, không dấu cũng được)<input id="nkTen" maxlength="60" placeholder="vd: bai mien dong thang 12"></label>
        <label class="bc-field">Trang đến<input id="nkTrang" value="/" maxlength="160" placeholder="/san-pham/ten-san-pham"></label>
      </div>
      <div class="bc-linkout"><label class="bc-field bc-grow">Link để dán vào bài<input id="nkRa" readonly></label><button type="button" class="bc-btn" id="nkChep">Chép link</button></div>
      <p class="bc-muted bc-small">Link vẫn mở đúng trang như bình thường, chỉ thêm đuôi để web biết khách đến từ bài nào. Khách đặt đơn trong 30 ngày sau khi bấm vẫn được tính cho bài đó.</p></section>`;
  }
  function bindLink(el) {
    const upd = () => {
      let p = B.$('#nkTrang', el).value.trim() || '/'; try { const u = new URL(p, location.origin); p = u.origin === location.origin ? u.pathname + u.search : '/'; } catch { p = '/'; }
      const cd = slug(B.$('#nkTen', el).value);
      B.$('#nkRa', el).value = location.origin + p + (p.includes('?') ? '&' : '?') + 'nguon=' + B.$('#nkKenh', el).value + (cd ? '&cd=' + cd : '');
    };
    ['#nkKenh', '#nkTen', '#nkTrang'].forEach((s) => B.$(s, el).addEventListener('input', upd)); upd();
    B.$('#nkChep', el).addEventListener('click', async () => {
      const v = B.$('#nkRa', el).value;
      try { await navigator.clipboard.writeText(v); B.toast('Đã chép link'); } catch { B.$('#nkRa', el).select(); B.toast('Bấm giữ ô link để chép'); }
    });
  }

  B.tab('nguon-khach', { title: 'Nguồn khách', perm: 'dashboard.view', render });
})();
