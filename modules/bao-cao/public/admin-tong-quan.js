/* Tab Tổng quan – doanh thu, đơn, giá trị TB/đơn, khách, biểu đồ theo ngày, giờ đặt hàng, sản phẩm bán chạy, đơn gần đây (HCK m-dashboard.js). */
(() => {
  'use strict';
  const B = window.BC, { esc, money, num, short } = B;
  let last = null;

  async function render(el) {
    const bar = B.rangeBar(() => load(el));
    el.innerHTML = `<div class="bc-card bc-card--flat">${bar.html}</div><div id="tqBody">${B.loading()}</div>`;
    bar.bind(el); await load(el);
  }
  async function load(el) {
    const box = B.$('#tqBody', el); box.innerHTML = B.loading();
    const d = await B.api('/tong-quan', B.rangeQuery());
    if (!d.ok) { box.innerHTML = B.errBox(d.msg); return; }
    last = d; draw(box, d);
  }

  function draw(box, d) {
    const c = d.compare || {}, perDay = d.days ? Math.round(d.revenue / d.days) : 0;
    const unit = { day: 'ngày', week: 'tuần', month: 'tháng' }[d.series.unit];
    box.innerHTML = `
      <p class="bc-muted bc-small">Từ ${B.dayVN(d.range.from)} đến ${B.dayVN(d.range.to)} (giờ Việt Nam) · so với ${B.dayVN(c.from)} – ${B.dayVN(c.to)}</p>
      <div class="bc-kpis">
        ${B.kpi('Doanh thu', money(d.revenue), `TB ${short(perDay)}/ngày · không tính đơn huỷ, hoàn${B.delta(c.revenue)}`, 'bc-kpi--main')}
        ${B.kpi('Đơn hàng', num(d.orders), `${B.delta(c.orders)}`)}
        ${B.kpi('Giá trị TB/đơn', money(d.aov), B.delta(c.aov))}
        ${B.kpi('Khách mua', num(d.buyers), `${num(d.newBuyers)} khách lần đầu mua${B.delta(c.buyers)}`)}
        ${d.newAccounts != null ? B.kpi('Tài khoản mới', num(d.newAccounts), 'đăng ký trong kỳ') : ''}
        ${B.kpi('Đơn huỷ / hoàn', num(d.cancelled), d.cancelled ? money(d.cancelledAmount) + ' không tính doanh thu' : 'không có đơn huỷ', d.cancelled ? 'bc-kpi--warn' : '')}
        ${d.lowStock ? B.kpi('Sắp hết hàng', num(d.lowStock.length), d.lowStock.length ? 'còn từ 5 trở xuống' : 'kho ổn', d.lowStock.length ? 'bc-kpi--warn' : '') : ''}
      </div>
      <section class="bc-card" aria-labelledby="tqDt"><div class="bc-card__head"><h2 id="tqDt">Doanh thu theo ${unit}</h2>
        <span class="bc-muted bc-small">Rê chuột / chạm vào điểm để xem số</span></div>
        <div id="tqChart" class="bc-chart"></div></section>
      <div class="bc-grid2">
        <section class="bc-card" aria-labelledby="tqGio"><h2 id="tqGio">Giờ khách đặt hàng</h2>${hours(d.byHour)}
          <p class="bc-muted bc-small">${d.peakHours.length ? 'Đông nhất: ' + d.peakHours.map((x) => `${x.h}h–${x.h + 1}h (${x.v} đơn)`).join(', ') + '. Nên trực tin nhắn / gọi xác nhận vào các giờ này.' : 'Chưa có đơn trong kỳ.'}</p></section>
        <section class="bc-card" aria-labelledby="tqSp"><h2 id="tqSp">Sản phẩm bán chạy</h2>
          ${d.topProducts.length ? `<ol class="bc-rank">${d.topProducts.map((p) => `<li><span>${esc(p.name)}</span><b>${num(p.qty)}</b><small>${short(p.revenue)}</small></li>`).join('')}</ol>` : '<p class="bc-muted">Chưa có đơn trong kỳ.</p>'}
          ${d.lowStock && d.lowStock.length ? `<h3>Sắp hết hàng</h3><ul class="bc-list">${d.lowStock.map((p) => `<li><span>${esc(p.name)}</span><b class="${p.stock <= 0 ? 'bc-red' : ''}">${p.stock <= 0 ? 'Hết' : 'Còn ' + num(p.stock)}</b></li>`).join('')}</ul>` : ''}</section>
      </div>
      ${d.recent ? `<section class="bc-card" aria-labelledby="tqMoi"><div class="bc-card__head"><h2 id="tqMoi">Đơn gần đây</h2><a href="#don-hang">Xem tất cả đơn →</a></div>
        ${d.recent.length ? `<div class="bc-tbl-wrap"><table class="bc-tbl"><thead><tr><th>Mã đơn</th><th>Thời gian</th><th>Khách</th><th class="bc-num">Tổng</th><th>Trạng thái</th></tr></thead><tbody>
        ${d.recent.map((o) => `<tr><td><a href="#don-hang/${encodeURIComponent(o.code)}">${esc(o.code)}</a></td><td>${B.dtVN(o.createdAt)}</td><td>${esc(o.name)}</td><td class="bc-num">${money(o.total)}</td><td>${B.tag(o.status, o.statusLabel)}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="bc-muted">Chưa có đơn trong kỳ.</p>'}</section>` : ''}
      ${d.callbacks ? `<p class="bc-muted bc-small">Ngoài ra có ${num(d.callbacks)} yêu cầu gọi lại (không tính là đơn).</p>` : ''}`;
    chart();
  }

  /* Cột theo giờ 0–23 (HCK "Giờ khách đặt hàng") */
  function hours(byHour) {
    const max = Math.max(1, ...byHour);
    return `<div class="bc-hours" role="img" aria-label="Số đơn theo giờ trong ngày">${byHour.map((v, h) => `<i style="height:${Math.max(2, v / max * 100)}%" title="${h}h: ${v} đơn"></i>`).join('')}</div>
      <div class="bc-hours-x" aria-hidden="true">${byHour.map((_, h) => `<span>${h % 3 === 0 ? h : ''}</span>`).join('')}</div>`;
  }

  const label = (p, unit, long) => unit === 'month' ? (long ? 'Tháng ' : '') + `${p.key.slice(5, 7)}/${p.key.slice(0, 4)}`
    : unit === 'week' ? (long ? `Tuần ${B.dayVN(p.from).slice(0, 5)} – ${B.dayVN(p.to).slice(0, 5)}` : B.dayVN(p.from).slice(0, 5)) : (long ? B.dayVN(p.key) : B.dayVN(p.key).slice(0, 5));

  /* Biểu đồ đường doanh thu, vẽ đúng bề rộng khung (HCK `cot`): dễ thấy xu hướng lên xuống */
  function chart() {
    const w = B.$('#tqChart'); if (!w || !last) return;
    const pts = last.series.points, unit = last.series.unit;
    if (!pts.some((p) => p.revenue > 0)) { w.innerHTML = '<p class="bc-muted">Chưa có đơn nào trong kỳ này.</p>'; return; }
    const W = Math.max(300, Math.round(w.clientWidth || 600)), H = 210, pad = { t: 16, r: 16, b: 28, l: 50 };
    const max = Math.max(...pts.map((p) => p.revenue), 1), n = pts.length;
    const X = (i) => pad.l + (n === 1 ? (W - pad.l - pad.r) / 2 : i * (W - pad.l - pad.r) / (n - 1));
    const Y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
    const grid = [0, 0.5, 1].map((f) => `<line class="bc-grid" x1="${pad.l}" x2="${W - pad.r}" y1="${Y(max * f)}" y2="${Y(max * f)}"/><text x="${pad.l - 6}" y="${Y(max * f) + 4}" text-anchor="end">${short(max * f)}</text>`).join('');
    const line = pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p.revenue).toFixed(1)).join(' ');
    const area = `${line} L ${X(n - 1).toFixed(1)} ${H - pad.b} L ${X(0).toFixed(1)} ${H - pad.b} Z`;
    const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - 70) / 56))));
    const xl = pts.map((p, i) => ((i % step === 0 && n - 1 - i >= step * 0.6) || i === n - 1) ? `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${label(p, unit)}</text>` : '').join('');
    const dots = pts.map((p, i) => `<g class="bc-pt"><circle cx="${X(i)}" cy="${Y(p.revenue)}" r="${n > 45 ? 2 : 3.5}"/><circle class="bc-pt__hit" cx="${X(i)}" cy="${Y(p.revenue)}" r="12" tabindex="0" aria-label="${esc(label(p, unit, true))}: ${money(p.revenue)}, ${p.orders} đơn"><title>${esc(label(p, unit, true))}: ${money(p.revenue)} · ${p.orders} đơn</title></circle></g>`).join('');
    const top = pts.reduce((a, b) => (b.revenue > a.revenue ? b : a), pts[0]);
    w.innerHTML = `<svg class="bc-line" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Doanh thu theo ${esc(unit)}; cao nhất ${esc(label(top, unit, true))}: ${money(top.revenue)}">
      ${grid}<path class="bc-area" d="${area}"/><path class="bc-path" d="${line}"/>${dots}${xl}</svg>
      <p class="bc-muted bc-small">Cao nhất: ${esc(label(top, unit, true))} – ${money(top.revenue)} (${top.orders} đơn).</p>`;
  }
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(chart, 200); });

  B.tab('tong-quan', { title: 'Tổng quan', perm: 'dashboard.view', render });
})();
