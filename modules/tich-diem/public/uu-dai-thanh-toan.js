/* KHỐI ƯU ĐÃI Ở TRANG THANH TOÁN (/thanh-toan) – tuỳ chọn, gắn sẵn cho dev Polome:
     <link rel="stylesheet" href="/tich-diem/assets/tich-diem.css?v=1">
     <div id="plUuDai"></div>
     <script src="/tich-diem/assets/bat-ma-gioi-thieu.js?v=1" defer></script>
     <script src="/tich-diem/assets/uu-dai-thanh-toan.js?v=1" defer></script>
   Polome cho khối biết giỏ hàng:  window.PolomeUuDai.source = () => ({ phone, goodsTotal, lines:[{productId, category, total}] })
   rồi gọi PolomeUuDai.refresh() mỗi khi giỏ / SĐT đổi. Khi bấm Đặt hàng, gửi kèm PolomeUuDai.value() trong body POST /api/orders;
   máy chủ Polome gọi loyal.reserve(user, {...giỏ, ...value}) – con số cuối cùng LUÔN do máy chủ tính, khối này chỉ xem trước.
   Mỗi lần đổi, khối phát sự kiện "pl-uudai" (detail = value() + totalDiscount) để Polome cập nhật tổng tiền hiển thị. */
(() => {
  'use strict';
  const API = '/api/tich-diem';
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => (Math.round(Number(n)) || 0).toLocaleString('vi-VN') + 'đ';
  const post = (p, b) => fetch(API + p, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json()).catch(() => ({ ok: false, msg: 'Không kết nối được máy chủ' }));
  const get = (p) => fetch(API + p, { credentials: 'same-origin' }).then(async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) })).catch(() => ({ ok: false }));
  const S = { ref: '', useRef: false, refMsg: '', voucher: '', usePoints: false, vouchers: [], points: null, logged: false, quote: null };
  S.thuc = null; // số giảm máy chủ thật sự trừ vào đơn (null = chưa biết)
  S.chon = () => S.usePoints || !!S.voucher || S.useRef;
  const ketQua = (n) => { if (S.thuc !== n) { S.thuc = n; render(); } };
  const box = () => document.getElementById('plUuDai');
  const src = () => { try { return (window.PolomeUuDai.source && window.PolomeUuDai.source()) || {}; } catch { return {}; } };

  function render() {
    const el = box(); if (!el) return; const q = S.quote;
    const vcs = S.vouchers.filter((v) => v.status === 'AVAILABLE');
    el.innerHTML = `<section class="td-card" aria-labelledby="pluH"><h2 id="pluH">Ưu đãi của bạn</h2>
      <label class="td-small" for="pluRef">Mã giới thiệu (số điện thoại người giới thiệu) – giảm cho đơn đầu tiên</label>
      <div class="td-field"><input id="pluRef" inputmode="numeric" autocomplete="off" value="${esc(S.ref)}" placeholder="vd 09xxxxxxxx"><button class="td-copy" type="button" id="pluRefBtn">${S.useRef ? 'Bỏ mã' : 'Áp dụng'}</button></div>
      ${S.refMsg ? `<p class="td-small" role="status" style="margin:6px 0 0">${esc(S.refMsg)}</p>` : ''}
      ${S.logged ? `<h3>Voucher</h3>${vcs.length ? `<div role="radiogroup" aria-label="Chọn voucher">${[{ code: '', name: 'Không dùng voucher' }, ...vcs].map((v) => `<label class="td-small" style="display:flex;gap:8px;align-items:center;min-height:40px"><input type="radio" name="pluVc" value="${esc(v.code)}" ${S.voucher === v.code ? 'checked' : ''}> ${esc(v.name)}${v.code ? ` <small class="td-muted">· đơn từ ${money(v.minOrder)}</small>` : ''}</label>`).join('')}</div>` : '<p class="td-small td-muted">Chưa có voucher. <a href="/diem-danh">Điểm danh để nhận</a></p>'}
        ${S.points && S.points.available > 0 ? `<label class="td-small" style="display:flex;gap:8px;align-items:center;min-height:44px;margin-top:6px"><input type="checkbox" id="pluPts" ${S.usePoints ? 'checked' : ''}> Dùng điểm (bạn có ${S.points.available.toLocaleString('vi-VN')} điểm, tối đa ${S.points.maxPercent}% tiền hàng)</label>` : ''}`
        : `<p class="td-small td-muted">Bạn <a href="/dang-nhap?back=${encodeURIComponent(location.pathname)}">đăng nhập</a> đúng số điện thoại đặt hàng để dùng voucher và điểm.</p>`}
      ${q && q.ok && S.chon() && S.thuc === 0 ? '<p class="td-small td-muted" role="status">Đơn này chưa dùng được điểm / voucher: miến, chăn không áp dụng, hoặc đơn đang có khuyến mãi lợi hơn.</p>' : ''}
      ${q && q.ok && q.totalDiscount && S.thuc !== 0 ? `<ul class="td-list" style="margin-top:8px">${q.referralDiscount ? `<li><span>Giảm giới thiệu ${q.referralPercent}%</span><b>−${money(q.referralDiscount)}</b></li>` : ''}${q.voucherDiscount ? `<li><span>Voucher</span><b>−${money(q.voucherDiscount)}</b></li>` : ''}${q.pointsDiscount ? `<li><span>Dùng ${q.points.toLocaleString('vi-VN')} điểm</span><b>−${money(q.pointsDiscount)}</b></li>` : ''}<li><span>Tổng ưu đãi</span><b class="td-plus">−${money(q.totalDiscount)}</b></li></ul>` : ''}
      ${q && !q.ok ? `<p class="td-note" role="alert">${esc(q.msg)}</p>` : ''}</section>`;
  }
  const value = () => ({ referralCode: S.useRef ? S.ref : '', useReferral: S.useRef, voucherCode: S.voucher, points: S.usePoints ? 999999999 : 0 });
  async function refresh() {
    const c = src(); if (!c.goodsTotal) { S.quote = null; render(); return; }
    S.quote = await post('/uu-dai/xem-truoc', { phone: c.phone, goodsTotal: c.goodsTotal, lines: c.lines || [], otherDiscount: c.otherDiscount || 0, ...value() });
    if (S.quote && !S.quote.ok && S.quote.code && S.quote.code.startsWith('VOUCHER')) { S.voucher = ''; }
    render();
    document.dispatchEvent(new CustomEvent('pl-uudai', { detail: { ...value(), totalDiscount: S.quote && S.quote.ok ? S.quote.totalDiscount : 0, quote: S.quote } }));
  }
  async function init() {
    if (!box()) return;
    S.ref = (window.PolomeRef && window.PolomeRef.get()) || '';
    const [v, p] = await Promise.all([get('/voucher'), get('/diem')]);
    S.logged = v.status === 200 && v.ok; S.vouchers = S.logged ? v.list : []; S.points = p.ok ? p : null;
    if (S.ref) { const r = await post('/gioi-thieu/kiem-tra', { ref: S.ref, phone: src().phone || '' }); S.useRef = !!r.ok; S.refMsg = r.ok ? `Mã hợp lệ: giảm ${r.discountPercent}% đơn đầu (người giới thiệu ${r.referrerMasked}).` : r.msg; }
    render(); refresh();
  }
  document.addEventListener('click', async (e) => {
    if (e.target.id !== 'pluRefBtn') return;
    if (S.useRef) { S.useRef = false; S.refMsg = ''; if (window.PolomeRef) window.PolomeRef.clear(); return refresh(); }
    S.ref = document.getElementById('pluRef').value.trim();
    const r = await post('/gioi-thieu/kiem-tra', { ref: S.ref, phone: src().phone || '' });
    S.useRef = !!r.ok; S.refMsg = r.ok ? `Mã hợp lệ: giảm ${r.discountPercent}% đơn đầu (người giới thiệu ${r.referrerMasked}).` : r.msg; refresh();
  });
  document.addEventListener('change', (e) => {
    if (e.target.name === 'pluVc') { S.voucher = e.target.value; refresh(); }
    if (e.target.id === 'pluPts') { S.usePoints = e.target.checked; refresh(); }
  });
  window.PolomeUuDai = Object.assign(window.PolomeUuDai || {}, { refresh, value, init, ketQua });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
