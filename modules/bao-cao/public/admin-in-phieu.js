/* In phiếu bán hàng / phiếu đóng gói cho 1 hoặc nhiều đơn: /admin/bao-cao/in?ma=PL1,PL2&kieu=phieu|dong-goi&kho=A5
   Mỗi đơn một trang (CSS @media print). Thông tin shop lấy từ biến môi trường POLOME_ADMIN_SHOP_* (máy chủ trả về). */
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => (Math.round(Number(n)) || 0).toLocaleString('vi-VN') + '₫';
  const p2 = (n) => String(n).padStart(2, '0');
  const dt = (ms) => { const d = new Date(Number(ms) + 7 * 3600e3); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
  const SIZES = { A4: 'A4 portrait; margin: 12mm', A5: 'A5 portrait; margin: 8mm', A6: '100mm 150mm; margin: 4mm' };

  const q = new URLSearchParams(location.search);
  const codes = String(q.get('ma') || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 50);
  let kind = q.get('kieu') === 'dong-goi' ? 'dong-goi' : 'phieu';
  let size = SIZES[q.get('kho')] ? q.get('kho') : 'A5';
  let data = [];

  function sheet({ order: o, shop }) {
    const slip = kind === 'dong-goi', cod = /cod/i.test(o.payment || 'COD');
    const items = o.items.map((it, i) => slip
      ? `<tr><td>${i + 1}</td><td>${esc(it.name)}</td><td class="bc-num"><b>${it.qty}</b></td><td class="bc-check" aria-hidden="true">☐</td></tr>`
      : `<tr><td>${i + 1}</td><td>${esc(it.name)}</td><td class="bc-num">${it.qty}</td><td class="bc-num">${money(it.price)}</td><td class="bc-num">${money(it.qty * it.price)}</td></tr>`).join('');
    return `<article class="bc-sheet">
      <header class="bc-sheet__head">
        <div><b class="bc-sheet__shop">${esc(shop.name)}</b>${shop.tagline ? `<small>${esc(shop.tagline)}</small>` : ''}
          <small>${[shop.hotline && 'Hotline: ' + esc(shop.hotline), shop.email && esc(shop.email), shop.website && esc(shop.website)].filter(Boolean).join(' · ')}</small>
          ${shop.address ? `<small>${esc(shop.address)}</small>` : ''}</div>
        <div class="bc-sheet__code"><span>${slip ? 'PHIẾU ĐÓNG GÓI' : 'PHIẾU BÁN HÀNG'}</span><b>${esc(o.code)}</b><small>${dt(o.createdAt)}</small></div>
      </header>
      <section class="bc-sheet__to"><span>Người nhận</span><b>${esc(o.customer.name)}</b> · ${esc(o.customer.phone)}<br>${esc(o.address)}
        ${o.note ? `<div class="bc-sheet__note">Ghi chú: ${esc(o.note)}</div>` : ''}</section>
      <table class="bc-sheet__tbl"><thead>${slip ? '<tr><th>#</th><th>Sản phẩm</th><th class="bc-num">SL</th><th>Đã soạn</th></tr>' : '<tr><th>#</th><th>Sản phẩm</th><th class="bc-num">SL</th><th class="bc-num">Đơn giá</th><th class="bc-num">Thành tiền</th></tr>'}</thead>
        <tbody>${items}</tbody></table>
      ${slip ? `<p class="bc-sheet__sum">Tổng số món: <b>${o.items.reduce((s, it) => s + it.qty, 0)}</b>${cod ? ` · Thu hộ (COD): <b>${money(o.total)}</b>` : ''}</p>`
        : `<table class="bc-sheet__totals"><tr><td>Tiền hàng</td><td>${money(o.subtotal)}</td></tr>${o.discount ? `<tr><td>Giảm giá${o.coupon ? ' (' + esc(o.coupon) + ')' : ''}</td><td>−${money(o.discount)}</td></tr>` : ''}
          <tr><td>Phí ship</td><td>${money(o.shipping)}</td></tr><tr class="bc-total"><td>${cod ? 'Khách trả khi nhận hàng (COD)' : 'Tổng thanh toán'}</td><td>${money(o.total)}</td></tr></table>`}
      <footer class="bc-sheet__foot">${slip ? 'Kiểm đủ hàng trước khi dán thùng.' : 'Cảm ơn bạn đã mua hàng! Kiểm tra hàng khi nhận, cần hỗ trợ đổi trả vui lòng gọi hotline của shop.'}
        <small>Phiếu dùng giao kèm hàng, không thay thế hoá đơn điện tử.</small></footer>
    </article>`;
  }
  function draw() {
    $('#pageSize').textContent = `@page { size: ${SIZES[size]}; }`;
    document.body.dataset.kho = size;
    $('#inBody').innerHTML = data.map(sheet).join('');
  }

  async function start() {
    $('#inKieu').value = kind; $('#inKho').value = size;
    $('#inKieu').addEventListener('change', (e) => { kind = e.target.value; draw(); });
    $('#inKho').addEventListener('change', (e) => { size = e.target.value; draw(); });
    $('#inNut').addEventListener('click', () => window.print());
    if (!codes.length) { $('#inTT').textContent = 'Chưa chọn đơn nào để in.'; return; }
    const errs = [];
    for (const c of codes) {
      try {
        const r = await fetch('/api/admin-bao-cao/don-hang/' + encodeURIComponent(c), { credentials: 'same-origin' });
        const j = await r.json(); if (j.ok) data.push(j); else errs.push(`${c}: ${j.msg || 'lỗi'}`);
      } catch { errs.push(`${c}: không kết nối được`); }
    }
    draw();
    $('#inTT').textContent = `${data.length} phiếu sẵn sàng${errs.length ? ' · Lỗi: ' + errs.join('; ') : ''}`;
    if (data.length && q.get('auto') !== '0') setTimeout(() => window.print(), 400);
  }
  document.addEventListener('DOMContentLoaded', start);
})();
