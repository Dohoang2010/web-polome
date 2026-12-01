/* Trang /diem-danh: nút điểm danh, chuỗi ngày, lịch tháng, mốc sắp đạt, voucher nhận trong tháng. */
(() => {
  'use strict';
  const { $, esc, money, num, api, toast, loginBox, errorBox, rules, vnDate } = window.TD;
  const WD = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  let month = '';

  function head(cfg) {
    if (cfg.ten) $('#ddTitle').textContent = cfg.ten;
    if (cfg.moTa) $('#ddDesc').textContent = cfg.moTa;
    const r = rules(cfg); if (r) $('#ddRules').innerHTML = r;
  }
  function calendar(d) {
    const [y, m] = d.month.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1)); const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const lead = (first.getUTCDay() + 6) % 7;   // thứ Hai đầu tuần
    const on = new Map(d.calendar.map((x) => [x.day, x]));
    let h = WD.map((w) => `<div class="td-wd" aria-hidden="true">${w}</div>`).join('') + '<div class="td-day td-day--empty"></div>'.repeat(lead);
    for (let i = 1; i <= days; i++) {
      const key = `${d.month}-${String(i).padStart(2, '0')}`; const x = on.get(key);
      const cls = ['td-day', x ? 'td-day--on' : '', key === d.today ? 'td-day--today' : '', i === m ? 'td-day--double' : ''].join(' ');
      const label = `Ngày ${i}${x ? `: đã điểm danh lúc ${x.time}, +${num(x.points)} điểm${x.rewards ? ', có voucher' : ''}` : ''}${i === m ? ' (ngày đôi)' : ''}`;
      h += `<div class="${cls}" role="img" aria-label="${esc(label)}" title="${esc(label)}">${i}</div>`;
    }
    return h;
  }
  const prevMonth = (s) => { const [y, m] = s.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
  const nextMonth = (s) => { const [y, m] = s.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; };

  function render(d) {
    const cfg = d.config; head(cfg);
    const isThis = d.month === d.today.slice(0, 7);
    const btn = !d.inProgram ? '<button class="td-btn td-btn--lg" disabled>Chương trình đang tạm dừng</button>'
      : d.checkedInToday || !isThis ? `<button class="td-btn td-btn--lg" disabled>${d.checkedInToday ? 'Hôm nay đã điểm danh' : 'Điểm danh'}</button>`
      : '<button class="td-btn td-btn--lg" id="ddBtn" type="button">Điểm danh hôm nay</button>';
    const miles = d.upcoming.length ? d.upcoming.map((x) => `<div class="td-mile"><span>Chuỗi ${x.milestone} ngày · voucher <b>${money(x.value)}</b></span><small class="td-muted">${x.remaining ? `còn ${x.remaining} ngày` : 'đã đủ'}</small>
      <div class="td-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${x.milestone}" aria-valuenow="${Math.min(d.streak, x.milestone)}" aria-label="Tiến độ chuỗi ${x.milestone} ngày"><span style="width:${Math.min(100, Math.round(d.streak * 100 / x.milestone))}%"></span></div></div>`).join('')
      : '<p class="td-muted td-small">Bạn đã nhận đủ voucher chuỗi của tháng này.</p>';
    const got = d.received.length ? `<ul class="td-list">${d.received.map((v) => `<li><span>${esc(v.name)}<br><small class="td-muted">Hạn ${vnDate(v.expiresAt)}</small></span><span class="td-tag ${v.status === 'AVAILABLE' ? 'td-tag--ok' : ''}">${esc(v.statusLabel)}</span></li>`).join('')}</ul><p class="td-small"><a href="/vi-voucher">Xem ví voucher →</a></p>`
      : '<p class="td-muted td-small">Tháng này chưa có voucher. Điểm danh vào ngày đôi hoặc đủ chuỗi 10 ngày để nhận nhé.</p>';
    $('#ddView').innerHTML = `<div class="td-grid td-grid--2">
      <div class="td-hero" style="--td-p:${esc(cfg.mau || '#E8552B')}">
        <div><small class="td-muted">Chuỗi hiện tại</small><br><b class="td-big">${d.streak}</b> <span>ngày liên tiếp</span>
          <div class="td-stats"><div class="td-stat"><b>${d.count}</b><small>ngày trong tháng</small></div><div class="td-stat"><b>${d.longest}</b><small>chuỗi dài nhất</small></div><div class="td-stat"><b>${num(d.points.balance)}</b><small>điểm trong ví</small></div></div></div>
        <div>${btn}<p class="td-small td-muted" style="margin:8px 0 0">Mỗi ngày +${num(cfg.diemNgay)} điểm</p></div>
      </div>
      <section class="td-card" aria-labelledby="ddMilesH"><h2 id="ddMilesH">Mốc sắp đạt</h2><div class="td-miles">${miles}</div></section>
      <section class="td-card" aria-labelledby="ddCalH"><div class="td-cal-h"><h2 id="ddCalH" style="margin:0">Tháng ${d.month.slice(5)}/${d.month.slice(0, 4)}</h2>
        <div class="td-btns"><button class="td-btn td-btn--ghost" type="button" data-m="${prevMonth(d.month)}" aria-label="Tháng trước">‹</button>${isThis ? '' : `<button class="td-btn td-btn--ghost" type="button" data-m="${nextMonth(d.month)}" aria-label="Tháng sau">›</button>`}</div></div>
        <div class="td-cal">${calendar(d)}</div>
        <div class="td-legend"><span><i style="background:var(--td-p-d)"></i>Đã điểm danh</span><span><i style="background:#fff;box-shadow:inset 0 0 0 2px var(--td-p)"></i>Hôm nay</span><span><i style="background:#D99A00;border-radius:50%"></i>Ngày đôi</span></div></section>
      <section class="td-card" aria-labelledby="ddGotH"><h2 id="ddGotH">Voucher nhận trong tháng</h2>${got}</section>
    </div>`;
  }

  async function load() {
    const d = await api('/diem-danh' + (month ? '?thang=' + month : ''));
    if (d.status === 401) {
      const c = await api('/diem-danh/cau-hinh'); if (c.ok) head(c.config);
      $('#ddView').innerHTML = loginBox('Đăng nhập để điểm danh', 'Mỗi ngày đăng nhập là được cộng điểm. Ngày đôi và chuỗi ngày liên tiếp có voucher.'); return;
    }
    if (!d.ok) { $('#ddView').innerHTML = errorBox(d.msg); return; }
    render(d);
  }
  document.addEventListener('click', async (e) => {
    const m = e.target.closest('[data-m]'); if (m) { month = m.dataset.m; load(); return; }
    if (e.target.id === 'ddBtn') {
      e.target.disabled = true; e.target.textContent = 'Đang điểm danh…';
      const r = await api('/diem-danh', {});
      if (!r.ok) { toast(r.msg || 'Chưa điểm danh được', true); e.target.disabled = false; e.target.textContent = 'Điểm danh hôm nay'; return; }
      toast(r.message || 'Điểm danh thành công'); month = ''; load();
    }
  });
  document.addEventListener('DOMContentLoaded', load);
})();
