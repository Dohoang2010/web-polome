/* Trang /doi-tac – bảng điều khiển của đối tác đã duyệt: link, sản phẩm có hoa hồng, lượt bấm, đơn, kỳ thanh toán.
   Dùng hàm chung window.AFF_UI (doi-tac.js). */
(() => {
  'use strict';
  let D = null; let sort = 'hh'; let q = '';
  const BADGE = { pending: 'aff-badge--hot', delivered: 'aff-badge--ok', cancelled: 'aff-badge--no', returned: 'aff-badge--no', not_counted: '', unpaid: 'aff-badge--hot', paid: 'aff-badge--ok' };
  const pctTxt = (x) => String(x).replace('.', ',') + '%';

  function render(d) {
    D = d; const { $, esc, money, rich } = window.AFF_UI; const t = d.totals, c = d.config;
    $('#affHero').innerHTML = `<div class="aff-dash-head"><h1 class="aff-h1">Chào ${esc(d.partner.name)}</h1><span class="aff-badge aff-badge--code">Mã ${esc(d.partner.code)}</span></div>`;
    const kpi = (label, val, cls = '') => `<div class="aff-kpi ${cls}"><small>${label}</small><b>${val}</b></div>`;
    const max = Math.max(1, ...d.chart.map((x) => x.clicks)); const sumClicks = d.chart.reduce((a, x) => a + x.clicks, 0);
    const view = $('#affView'); view.className = 'aff-grid aff-grid--dash';
    view.innerHTML = `<div class="aff-stack">
      <div class="aff-kpis">
        ${kpi('Lượt bấm link', t.clicks.toLocaleString('vi-VN'))}${kpi('Đơn ghi nhận', t.orderCount.toLocaleString('vi-VN'))}
        ${kpi('Chờ giao hàng', money(t.pending))}${kpi(`Chờ hết ${c.returnDays} ngày đổi trả`, money(t.inReturnWindow))}
        ${kpi(`Sẽ vào kỳ ngày ${c.payDay}`, money(t.payable), 'aff-kpi--hl')}${kpi('Chờ chuyển khoản', money(t.awaitingTransfer), 'aff-kpi--hl')}
        ${kpi('Đã nhận', money(t.paid), 'aff-kpi--ok')}${kpi('Thuế TNCN đã khấu trừ', money(t.tax))}
      </div>
      <section class="aff-card" aria-labelledby="affLinkH"><h2 id="affLinkH">Link của bạn</h2>
        <div class="aff-linkbox">
          <div class="aff-linkrow"><code>${esc(d.links.short)}</code><button class="aff-copy" type="button" data-copy="${esc(d.links.short)}">Copy</button></div>
          <p class="aff-muted aff-small" style="margin:0">Link trang chủ. Khách bấm link rồi đặt trong ${c.windowDays} ngày (tính từ lần bấm gần nhất) là đơn được ghi nhận cho bạn.</p>
        </div></section>
      <section class="aff-card" aria-labelledby="affProdH"><h2 id="affProdH">Sản phẩm có hoa hồng – chọn và copy link</h2>
        <div class="aff-tools"><label class="aff-field" style="margin:0"><span class="aff-small">Tìm sản phẩm</span><input class="aff-input" id="affQ" type="search" autocomplete="off" placeholder="Tên sản phẩm…" value="${esc(q)}"></label>
          <label class="aff-field" style="margin:0"><span class="aff-small">Sắp xếp</span><select class="aff-input" id="affSort">
            <option value="hh">Hoa hồng cao nhất</option><option value="ban">Bạn bán nhiều nhất</option><option value="gia">Giá thấp → cao</option></select></label></div>
        <div class="aff-prods" id="affProds"></div></section>
      <section class="aff-card" aria-labelledby="affChartH"><h2 id="affChartH">Lượt bấm 14 ngày qua <span class="aff-muted aff-small">(tổng ${sumClicks})</span></h2>
        <div class="aff-chart" role="img" aria-label="Biểu đồ cột lượt bấm link 14 ngày qua, tổng ${sumClicks} lượt">
          ${d.chart.map((x) => `<div class="aff-bar" tabindex="0" aria-label="${esc(x.day)}: ${x.clicks} lượt"><span class="aff-tip">${esc(x.day)}: ${x.clicks} lượt</span><i style="height:${x.clicks ? Math.max(3, Math.round(x.clicks / max * 100)) : 0}%"></i></div>`).join('')}
        </div>
        <div class="aff-axis" aria-hidden="true">${d.chart.map((x) => `<span>${esc(x.day.slice(0, 2))}</span>`).join('')}</div>
        <details class="aff-table-view"><summary>Xem dạng bảng</summary><dl class="aff-kv">${d.chart.map((x) => `<dt>${esc(x.day)}</dt><dd>${x.clicks}</dd>`).join('')}</dl></details>
      </section>
      <section class="aff-card" aria-labelledby="affOrdH"><h2 id="affOrdH">Đơn hàng (${d.orders.length})</h2>
        ${d.orders.length ? `<div class="aff-list">${d.orders.map((o) => `<div class="aff-item"><div><b>${esc(o.code)}</b> · khách ${esc(o.customer)}
            <small>${esc(o.date)} · ${esc(o.sourceLabel)}${o.items ? ' · ' + esc(o.items) : ''}</small></div>
          <div class="aff-item-r"><span class="aff-badge ${BADGE[o.status] || ''}">${esc(o.statusLabel)}</span>
            <small class="aff-num">${money(o.goodsTotal)} × ${pctTxt(o.rate)} = <b>${money(o.commission)}</b></small>${o.periodId ? `<small>${esc(o.periodId)}</small>` : ''}</div></div>`).join('')}</div>`
          : '<p class="aff-empty">Chưa có đơn nào. Đăng link sản phẩm để bắt đầu nhé!</p>'}
      </section></div>
    <aside class="aff-stack">
      <section class="aff-card" aria-labelledby="affKyH"><h2 id="affKyH">Kỳ thanh toán</h2>
        ${d.periods.length ? `<div class="aff-list">${d.periods.map((k) => `<div class="aff-item"><div><b>${esc(k.date)}</b><small>${esc(k.id)} · ${k.orderCount} đơn</small>
            <small>Hoa hồng ${money(k.gross)}${k.adjustment ? ' · trừ hoàn hàng ' + money(-k.adjustment) : ''} · thuế ${money(k.tax)}</small></div>
          <div class="aff-item-r"><b class="aff-num">${money(k.net)}</b><span class="aff-badge ${BADGE[k.status] || ''}">${esc(k.statusLabel)}${k.paidAt ? ' ' + esc(k.paidAt) : ''}</span></div></div>`).join('')}</div>`
          : `<p class="aff-empty">Chưa có kỳ nào. Kỳ đầu tiên được chốt vào ngày ${c.payDay} khi có đơn đã giao quá ${c.returnDays} ngày.</p>`}
      </section>
      <section class="aff-card" aria-labelledby="affPayH"><h2 id="affPayH">Thông tin nhận tiền</h2>
        <dl class="aff-kv"><dt>Ngân hàng</dt><dd>${esc(d.partner.bankName)} ${esc(d.partner.bankAccount)}</dd><dt>Chủ tài khoản</dt><dd>${esc(d.partner.accountHolder)}</dd>
          <dt>Hình thức</dt><dd>${esc(d.partner.taxTypeLabel)}</dd><dt>Liên hệ</dt><dd>${esc(d.partner.phone)} · ${esc(d.partner.email)}</dd></dl>
        <p class="aff-muted aff-small">Cần đổi tài khoản ngân hàng hoặc hình thức thuế? Liên hệ shop: ${window.AFF_UI.contact()}.</p>
      </section>
      <details class="aff-card"><summary><b>Cơ chế hoa hồng</b></summary>
        <ul class="aff-rules" style="margin-top:10px">${String(c.mechanism || '').split('\n').filter((x) => x.trim()).map((x) => `<li>${rich(x)}</li>`).join('')}</ul></details>
    </aside>`;
    $('#affSort').value = sort;
    renderProducts();
  }

  function renderProducts() {
    const { $, esc, money } = window.AFF_UI; const box = $('#affProds'); if (!box || !D) return;
    const k = q.trim().toLowerCase();
    const list = D.products.filter((p) => !k || p.name.toLowerCase().includes(k));
    list.sort((a, b) => (sort === 'ban' ? b.soldByYou - a.soldByYou : sort === 'gia' ? a.price - b.price : b.approx - a.approx));
    box.innerHTML = list.map((p) => `<div class="aff-prod">
        ${p.image ? `<img class="aff-prod-img" src="${esc(p.image)}" alt="" loading="lazy" width="56" height="56">` : `<span class="aff-prod-img" aria-hidden="true">${esc(p.name.slice(0, 1))}</span>`}
        <div><div class="aff-prod-name">${esc(p.name)}</div>
          <div class="aff-prod-meta">${money(p.price)} · <span class="aff-prod-rate">Hoa hồng ${pctTxt(p.rate)} ≈ ${money(p.approx)}/sp</span>${p.campaign ? `<span class="aff-prod-camp">Riêng cho bạn${p.campaign.end ? ' đến ' + esc(p.campaign.end) : ''}</span>` : ''}</div>
          ${p.soldByYou ? `<div class="aff-prod-meta">Bạn đã bán ${p.soldByYou} đơn</div>` : ''}</div>
        <div class="aff-prod-act"><button class="aff-btn aff-btn--sm" type="button" data-copy="${esc(p.shortLink)}" aria-label="Copy link ${esc(p.name)}">Copy link</button>
          <a class="aff-btn aff-btn--ghost aff-btn--sm" href="${esc(p.link)}" target="_blank" rel="noopener">Xem</a></div></div>`).join('')
      || `<p class="aff-empty">${k ? 'Không thấy sản phẩm phù hợp.' : 'Shop chưa mở sản phẩm nào cho chương trình đối tác. Bạn quay lại sau nhé!'}</p>`;
  }

  document.addEventListener('input', (e) => { if (e.target.id === 'affQ') { q = e.target.value; renderProducts(); } });
  document.addEventListener('change', (e) => { if (e.target.id === 'affSort') { sort = e.target.value; renderProducts(); } });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy]'); if (!b) return;
    const ok = await window.AFF_UI.copy(b.dataset.copy);
    window.AFF_UI.toast(ok ? 'Đã copy link – dán vào bài đăng là xong' : 'Chưa copy được, bạn giữ ngón tay lên link để copy: ' + b.dataset.copy);
  });

  window.AFF_DASH = { render };
})();
