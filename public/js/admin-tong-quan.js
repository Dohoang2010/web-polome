/* Quản trị › Tổng quan (trang /admin) – bố cục như admin Hương Chất Kids:
   thanh chọn kỳ · 8 thẻ số · Bán hàng theo nguồn · Doanh thu theo ngày · Giờ khách đặt hàng · Khách truy cập website (tự cập nhật 15 giây) · Sản phẩm.
   Số liệu lấy từ API gói Báo cáo (/api/admin-bao-cao/…): tong-quan, nguon-khach, truy-cap. */
(() => {
  'use strict';
  const API = '/api/admin-bao-cao';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => Math.round(Number(n) || 0).toLocaleString('vi-VN');
  const money = (n) => num(Math.round(Number(n) || 0)) + 'đ';
  const short = (n) => { n = Number(n) || 0; const a = Math.abs(n); return a >= 1e9 ? (n / 1e9).toFixed(1).replace('.0', '').replace('.', ',') + ' tỷ' : a >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '').replace('.', ',') + ' tr' : a >= 1e3 ? Math.round(n / 1e3) + 'k' : String(Math.round(n)); };
  const dmy = (k) => (k ? `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}` : '');
  const PRESETS = [['today', 'Hôm nay'], ['7', '7 ngày'], ['30', '30 ngày'], ['90', '3 tháng'], ['180', '6 tháng'], ['365', '1 năm']];
  const KEY = 'tq_range';
  let R; try { R = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { R = {}; }
  if (!R.preset) R.preset = '30';
  let V = 'today', prodTab = 'top', timer = null, D = {};

  const api = async (path, q = {}) => {
    try { const r = await fetch(API + path + '?' + new URLSearchParams(q), { credentials: 'same-origin', headers: { Accept: 'application/json' } }); return await r.json(); }
    catch { return { ok: false, msg: 'Mất kết nối, thử tải lại trang.' }; }
  };
  const rq = () => (R.preset === 'custom' ? { preset: 'custom', from: R.from, to: R.to } : { preset: R.preset });
  const delta = (c) => (!c ? '' : c.pct == null ? (c.prev ? '' : '<em class="tq-d">kỳ trước chưa có</em>') : `<em class="tq-d ${c.pct > 0 ? 'up' : c.pct < 0 ? 'down' : ''}">${c.pct > 0 ? '▲' : c.pct < 0 ? '▼' : '='} ${Math.abs(c.pct)}% so với kỳ trước</em>`);
  const kpi = (label, val, sub, cls = '') => `<div class="tq-kpi ${cls}"><span>${label}</span><b>${val}</b><small>${sub || '&nbsp;'}</small></div>`;

  function shell() {
    const root = $('#tq');
    root.innerHTML = `
      <div class="tq-range" role="group" aria-label="Khoảng thời gian">
        ${PRESETS.map(([k, t]) => `<button type="button" class="tq-chip ${R.preset === k ? 'on' : ''}" data-p="${k}">${t}</button>`).join('')}
        <label>Từ <input type="date" id="tqFrom" value="${esc(R.from || '')}"></label><label>đến <input type="date" id="tqTo" value="${esc(R.to || '')}"></label>
        <button type="button" class="tq-go" id="tqGo">Xem</button></div>
      <p class="tq-cmp" id="tqCmp"></p>
      <div class="tq-kpis" id="tqKpis"><div class="tq-load">Đang tải số liệu…</div></div>
      <div class="tq-row">
        <section class="tq-card"><div class="tq-head"><h3>📈 Bán hàng theo nguồn</h3><a class="tq-btn" href="/admin/bao-cao#nguon-khach">Xem chi tiết →</a></div><div id="tqSrc"></div></section>
        <section class="tq-card"><div class="tq-head"><h3>Doanh thu theo ngày</h3><span class="tq-muted" id="tqRevRange"></span></div><div id="tqRev"></div></section>
      </div>
      <div class="tq-row">
        <section class="tq-card"><h3>Giờ khách đặt hàng</h3><div id="tqHours"></div></section>
        <section class="tq-card"><div class="tq-head"><h3>Khách truy cập website</h3><span class="tq-live">● cập nhật 15 giây/lần</span></div><div id="tqVisit"></div></section>
      </div>
      <section class="tq-card"><div class="tq-head"><h3>Sản phẩm</h3><div class="tq-tabs"><button type="button" data-pt="top">Bán chạy</button><button type="button" data-pt="low">Sắp hết</button></div></div><div id="tqProd"></div></section>`;
    root.addEventListener('click', (e) => {
      const p = e.target.closest('[data-p]');
      if (p) { R.preset = p.dataset.p; save(); root.querySelectorAll('[data-p]').forEach((b) => b.classList.toggle('on', b === p)); return load(); }
      if (e.target.id === 'tqGo') {
        const f = $('#tqFrom').value, t = $('#tqTo').value; if (!f || !t) return alert('Chọn đủ ngày bắt đầu và ngày kết thúc');
        R = { preset: 'custom', from: f, to: t }; save(); root.querySelectorAll('[data-p]').forEach((b) => b.classList.remove('on')); return load();
      }
      const v = e.target.closest('[data-v]'); if (v) { V = v.dataset.v; return visits(); }
      const pt = e.target.closest('[data-pt]'); if (pt) { prodTab = pt.dataset.pt; return products(); }
      if (e.target.closest('#tqOnBtn')) { const l = $('#tqOnList'); if (l) l.hidden = !l.hidden; }
    });
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(R)); } catch { /* bỏ qua */ } };

  async function load() {
    $('#tqKpis').innerHTML = '<div class="tq-load">Đang tải số liệu…</div>';
    const [o, s] = await Promise.all([api('/tong-quan', rq()), api('/nguon-khach', rq())]);
    if (!o.ok) { $('#tqKpis').innerHTML = `<div class="tq-load tq-err">${esc(o.msg || 'Chưa tải được số liệu')}</div>`; return; }
    D.o = o; D.s = s.ok ? s : null;
    if (R.preset !== 'custom') { $('#tqFrom').value = o.range.from; $('#tqTo').value = o.range.to; }
    kpis(); sources(); revenue(); hours(); products();
  }

  function kpis() {
    const d = D.o, c = d.compare || {}, perDay = d.range.days ? d.revenue / d.range.days : 0;
    $('#tqCmp').textContent = `${dmy(d.range.from)} – ${dmy(d.range.to)} · so với kỳ trước: ${dmy(c.from)} – ${dmy(c.to)}`;
    const cb = d.callbackRequests ?? d.callbacks ?? 0;
    $('#tqKpis').innerHTML = [
      kpi('Tổng doanh thu', money(d.revenue), `TB ${short(perDay)}/ngày ${delta(c.revenue)}`, 'k-main'),
      kpi('Tổng đơn hàng', num(d.orders), `${num(d.cancelled)} huỷ · ${short(d.cancelledAmount)} ${delta(c.orders)}`),
      kpi('Giá trị TB/đơn', money(d.aov), `trên ${num(d.orders)} đơn ${delta(c.aov)}`, 'k-green'),
      kpi('Khách mua hàng', num(d.buyers), `${num(d.newBuyers)} khách mới ${delta(c.buyers)}`),
      kpi('Đơn có quà', num(d.giftOrders), d.orders ? `${Math.round((d.giftOrders || 0) / d.orders * 100)}% số đơn` : 'chưa có đơn', 'k-orange'),
      `<a class="tq-kpi" href="/admin/goi-lai"><span>Gọi lại</span><b>${num(cb)}</b><small>khách để lại số</small></a>`,
      `<a class="tq-kpi" href="/admin/products"><span>Sản phẩm</span><b>${num(d.productsActive)}</b><small>${num(d.productsHidden)} đang ẩn</small></a>`,
      `<a class="tq-kpi ${d.lowStock && d.lowStock.length ? 'k-warn' : ''}" href="/admin/products?st=low"><span>Sắp hết hàng</span><b>${num(d.lowStock ? d.lowStock.length : 0)}</b><small>${d.lowStock && d.lowStock.length ? 'cần nhập thêm' : 'kho ổn'}</small></a>`,
    ].join('');
  }

  function sources() {
    const s = D.s, box = $('#tqSrc');
    if (!s) { box.innerHTML = '<p class="tq-muted">Chưa tải được số liệu nguồn khách.</p>'; return; }
    const t = s.total || {}, f = Object.fromEntries((s.funnel || []).map((x) => [x.key, x.n]));
    const srcs = (s.sources || []).filter((x) => x.orders > 0).sort((a, b) => b.orders - a.orders);
    const progs = (s.programs || []).filter((p) => p.orders > 0 && p.name !== 'Không dùng ưu đãi nào');
    const list = (rows) => rows.map((r) => `<li><span title="${esc(r.name)}">${esc(r.name)}</span><b>${num(r.orders)} đơn</b><small>${short(r.revenue)}</small></li>`).join('');
    box.innerHTML = `<div class="tq-stats">
        <div><b>${num(f.sessions)}</b><span>lượt vào web</span></div><div><b>${String(t.rate ?? 0).replace('.', ',')}%</b><span>tỉ lệ chốt đơn</span></div>
        <div><b>${num(f.carts)}</b><span>lượt thêm giỏ</span></div><div><b>${num(f.checkouts)}</b><span>lượt mở thanh toán</span></div></div>
      <div class="tq-two">
        <div><h4>Nguồn ra đơn</h4>${srcs.length ? `<ul class="tq-list">${list(srcs)}</ul>` : '<p class="tq-muted">Chưa có đơn trong kỳ.</p>'}</div>
        <div><h4>Chương trình ra đơn</h4>${progs.length ? `<ul class="tq-list">${list(progs)}</ul>` : '<p class="tq-muted">Chưa có đơn dùng ưu đãi.</p>'}</div></div>`;
  }

  /* Biểu đồ đường có vùng tô (dùng cho doanh thu và lượt truy cập) */
  function area(box, labels, values, { color, fmt = num, title = '', peak = true, h = 230 } = {}) {
    const W = Math.max(320, Math.round(box.clientWidth || 600)), H = h, pad = { t: 20, r: 14, b: 26, l: 46 }, n = values.length;
    const max = Math.max(1, ...values);
    const X = (i) => pad.l + (n === 1 ? (W - pad.l - pad.r) / 2 : i * (W - pad.l - pad.r) / (n - 1));
    const Y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / max);
    const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${Y(max * f)}" y2="${Y(max * f)}" class="g"/><text x="${pad.l - 6}" y="${Y(max * f) + 4}" text-anchor="end">${fmt(max * f)}</text>`).join('');
    const line = values.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(' ');
    const step = Math.max(1, Math.ceil(n / Math.max(2, Math.floor((W - 60) / 50))));
    const xl = labels.map((l, i) => (i % step === 0 || i === n - 1) && !(i !== n - 1 && n - 1 - i < step * 0.6) ? `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${esc(l)}</text>` : '').join('');
    const top = values.indexOf(max);
    const dots = values.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="${n > 45 ? 2 : 3.2}" fill="#fff" stroke="${color}" stroke-width="2"><title>${esc(labels[i])}: ${esc(title ? title(i) : fmt(v))}</title></circle>`).join('');
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" class="tq-svg" role="img">
      <defs><linearGradient id="g${color.slice(1)}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".28"/><stop offset="1" stop-color="${color}" stop-opacity=".02"/></linearGradient></defs>
      ${grid}<path d="${line} L ${X(n - 1)} ${H - pad.b} L ${X(0)} ${H - pad.b} Z" fill="url(#g${color.slice(1)})"/><path d="${line}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linejoin="round"/>${dots}
      ${peak && values[top] > 0 ? `<text x="${X(top)}" y="${Y(values[top]) - 8}" text-anchor="middle" class="pk" fill="${color}">${fmt(values[top])}</text>` : ''}${xl}</svg>`;
  }

  function revenue() {
    const d = D.o, pts = d.series.points, box = $('#tqRev');
    $('#tqRevRange').textContent = `${d.range.from} → ${d.range.to}`;
    if (!pts.some((p) => p.revenue > 0)) { box.innerHTML = '<p class="tq-muted">Chưa có đơn nào trong kỳ này.</p>'; return; }
    const lab = (p) => (d.series.unit === 'month' ? `${p.key.slice(5, 7)}/${p.key.slice(2, 4)}` : dmy(p.from || p.key).slice(0, 5));
    const wrap = document.createElement('div'); box.innerHTML = ''; box.appendChild(wrap);
    area(wrap, pts.map(lab), pts.map((p) => p.revenue), { color: '#E8456B', fmt: short, title: (i) => `${money(pts[i].revenue)} · ${pts[i].orders} đơn` });
    const top = pts.reduce((a, b) => (b.revenue > a.revenue ? b : a), pts[0]);
    box.insertAdjacentHTML('beforeend', `<p class="tq-muted tq-small">${d.series.unit === 'day' ? 'Ngày' : d.series.unit === 'week' ? 'Tuần từ' : 'Tháng'} cao nhất: <b>${dmy(top.from || top.key)}</b> · ${money(top.revenue)} · ${top.orders} đơn</p>`);
  }

  function hours() {
    const b = D.o.byHour || [], max = Math.max(1, ...b), peak = D.o.peakHours || [];
    $('#tqHours').innerHTML = `<div class="tq-bars">${b.map((v, h) => `<i style="height:${Math.max(2, v / max * 100)}%" title="${h}:00–${h + 1}:00 · ${v} đơn"></i>`).join('')}</div>
      <div class="tq-bars-x">${b.map((_, h) => `<span>${h % 3 === 0 ? h : ''}</span>`).join('')}</div>
      <p class="tq-muted tq-small">${peak.length ? 'Giờ khách đặt nhiều nhất: ' + peak.map((x) => `<b>${x.h}:00–${x.h + 1}:00</b> (${x.v} đơn)`).join(', ') : 'Chưa có đơn trong kỳ.'}</p>`;
  }

  async function visits() {
    const box = $('#tqVisit'); if (!box) return;
    const v = await api('/truy-cap', { preset: V === 'today' ? 'today' : V });
    if (!v.ok) { box.innerHTML = `<p class="tq-muted">${esc(v.msg || 'Chưa tải được')}</p>`; return; }
    const open = $('#tqOnList') && !$('#tqOnList').hidden;
    const today = V === 'today' ? v : D.today || v; if (V === 'today') D.today = v;
    const mm = (s) => (s >= 60 ? `${Math.round(s / 60)} phút` : `${s} giây`);
    const dev = { mobile: '📱', tablet: '📱', desktop: '💻' };
    box.innerHTML = `<div class="tq-visit">
      <div class="tq-vleft">
        <div class="tq-vbox"><span><i class="dot"></i>Đang online</span><b class="g">${num(v.online)}</b><small>${num(v.idle)} không hoạt động</small></div>
        <div class="tq-vbox"><span>👁 Lượt xem hôm nay</span><b>${num(today.views)}</b><small>${num(today.sessions)} phiên · ${num(today.visitors)} khách</small></div>
        <div class="tq-vbox"><span>⏱ TB / phiên</span><b>${mm(today.avgSec)}</b><small>hôm nay</small></div>
        <div class="tq-vbox"><span>📄 Trang / phiên</span><b>${String(today.pagesPerSession).replace('.', ',')}</b><small>hôm nay</small></div>
        <button type="button" class="tq-online" id="tqOnBtn">👥 Xem khách đang online (${num(v.online)})</button>
        <div id="tqOnList" class="tq-onlist" ${open ? '' : 'hidden'}>${v.onlineList.length ? v.onlineList.map((o) => `<div><span>${dev[o.device] || '•'} ${esc(o.page)}</span><small>${esc(o.source || 'trực tiếp')} · ${o.ago < 60 ? o.ago + ' giây' : Math.round(o.ago / 60) + ' phút'} trước</small></div>`).join('') : '<p class="tq-muted">Hiện không có khách nào đang xem web.</p>'}</div>
      </div>
      <div class="tq-vright">
        <div class="tq-head"><h4>Lượt truy cập</h4><div class="tq-tabs">${[['today', 'Hôm nay'], ['7', '7 ngày'], ['30', '30 ngày']].map(([k, t]) => `<button type="button" data-v="${k}" class="${V === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
        <div id="tqVChart"></div>
        <div class="tq-mini">
          <div><b>${num(v.views)}</b><span>lượt xem</span></div><div><b>${num(v.sessions)}</b><span>phiên</span></div><div><b>${num(v.visitors)}</b><span>khách</span></div><div><b>${v.bounce}%</b><span>thoát</span></div>
          <div><b>🔍 ${num(v.searches)}</b><span>tìm kiếm</span></div><div><b>🛒 ${num(v.carts)}</b><span>thêm giỏ</span></div><div><b>💳 ${num(v.checkouts)}</b><span>checkout</span></div><div><b>✅ ${num(v.purchases)}</b><span>mua hàng</span></div>
        </div></div></div>`;
    area($('#tqVChart'), v.series.labels, v.series.values, { color: '#2BB39B', h: 170, peak: false, title: (i) => `${num(v.series.values[i])} lượt xem` });
  }

  function products() {
    const d = D.o; if (!d) return;
    document.querySelectorAll('[data-pt]').forEach((b) => b.classList.toggle('on', b.dataset.pt === prodTab));
    const low = d.lowStock || [];
    const b = document.querySelector('[data-pt=low]'); if (b) b.textContent = `Sắp hết (${low.length})`;
    $('#tqProd').innerHTML = prodTab === 'top'
      ? (d.topProducts.length ? `<table class="tbl"><thead><tr><th>#</th><th>Sản phẩm</th><th class="r">Đã bán</th><th class="r">Số đơn</th><th class="r">Doanh thu</th></tr></thead><tbody>${d.topProducts.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td class="r"><b>${num(p.qty)}</b></td><td class="r">${num(p.orders)}</td><td class="r">${money(p.revenue)}</td></tr>`).join('')}</tbody></table>` : '<p class="tq-muted">Chưa có đơn trong kỳ.</p>')
      : (low.length ? `<table class="tbl"><tbody>${low.map((p) => `<tr><td><a href="/admin/products/${esc(p.id)}">${esc(p.name)}</a></td><td class="r"><b class="${p.stock <= 0 ? 'red' : ''}">${p.stock <= 0 ? 'Hết hàng' : 'Còn ' + num(p.stock)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="tq-muted">Kho ổn, không có sản phẩm sắp hết.</p>');
  }

  function tick() { clearTimeout(timer); timer = setTimeout(async () => { if (!document.hidden) await visits(); tick(); }, 15000); }
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (D.o) revenue(); visits(); }, 250); });

  document.addEventListener('DOMContentLoaded', () => { if (!$('#tq')) return; shell(); load(); visits(); tick(); });
})();
