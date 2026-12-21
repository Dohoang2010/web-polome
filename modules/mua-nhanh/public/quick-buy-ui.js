// Bảng "Mua nhanh": 3 ô (họ tên, SĐT, địa chỉ), không qua giỏ. Lần sau thông tin tự điền → 2 chạm (Mua nhanh → Đặt hàng).
// Chuyển từ HCK openQuickBuy / qbSubmit / orderSuccessHTML. Gửi đơn qua /api/mua-nhanh/orders (máy chủ gọi đúng logic POST /api/orders của Polome).
import { $, $$, esc, money, api, API, store, openSheet, closeSheet, sheet, payBoxHTML } from './ui.js';
import { normPhone, buildOrderBody, newClientOrderId, shipToSave } from './lib/quick-buy.js';
import { snapshotOrder, LAST_ORDER_KEY } from './lib/reorder.js';

const S = { cfg: null, queue: null, p: null, v: 0, q: 1, cid: '', payment: 'cod', quote: null, busy: false, coupon: '', ward: '' };
const prodCache = new Map();
let DIA = null, DIA_P = null; // 34 tỉnh / 3.321 phường-xã (gói 04)
const loadDia = () => DIA_P || (DIA_P = fetch('/loc-ship/assets/dia-chi.json?v=1').then((r) => r.json()).catch(() => []).then((d) => { DIA = Array.isArray(d) ? d : []; }));

export function initQuickBuy(cfg, queue) {
  S.cfg = cfg; S.queue = queue;
  if (!cfg.features.quick) return;
  addButtons(); new MutationObserver(debounce(addButtons, 300)).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pl-buy]'); if (!b) return;
    e.preventDefault(); e.stopImmediatePropagation();
    let v = 0, q = 1;
    if (b.hasAttribute('data-pl-from-page')) { const on = $('.variants button.on'); v = on ? Number(on.dataset.i) || 0 : 0; q = Math.max(1, Math.min(99, Number(($('#pQty') || {}).value) || 1)); }
    openQuickBuy(Number(b.dataset.plBuy), { v, q });
  }, true);
}

/** Thẻ sản phẩm: thêm nút "Mua nhanh" cạnh "Thêm giỏ". Trang sản phẩm: nút "Mua ngay" mở luôn bảng Mua nhanh (không chuyển trang). */
function addButtons() {
  $$('article.card .add-cart[data-id]').forEach((a) => {
    if (a.parentElement.querySelector('.pl-qb-btn')) return;
    a.insertAdjacentHTML('afterend', `<button type="button" class="pl-qb-btn" data-pl-buy="${esc(a.dataset.id)}" aria-label="Mua nhanh ${esc((a.closest('.card').querySelector('.card-name') || {}).textContent || '')}"><span class="ico">⚡ </span>Mua nhanh</button>`);
  });
  const pb = $('#pBuy');
  if (pb && pb.dataset.id && !pb.hasAttribute('data-pl-buy')) { pb.setAttribute('data-pl-buy', pb.dataset.id); pb.setAttribute('data-pl-from-page', ''); }
}

export async function openQuickBuy(id, { v = 0, q = 1 } = {}) {
  const saved = store.get('ship', {}) || {};
  Object.assign(S, { v, q, cid: newClientOrderId(), quote: null, busy: false, coupon: '', ward: store.get('ship_xa', '') || saved.ward || '' });
  S.payment = S.cfg.features.bank && S.cfg.bank && store.get('pl_pay') === 'bank' ? 'bank' : 'cod';
  openSheet(`<div class="pl-qb__head"><h2>⚡ Mua nhanh · chỉ 30 giây</h2><button type="button" class="pl-x" data-pl-close aria-label="Đóng">×</button></div><div class="pl-qb__loading" role="status">Đang tải sản phẩm…</div>`, { label: 'Mua nhanh' });
  let p = prodCache.get(id);
  if (!p) { const r = await api(`${API}/product/${id}`); p = r.json && r.json.ok ? r.json.product : null; if (p) prodCache.set(id, p); else return failLoad(r.status == null ? 'Mất mạng – bạn kiểm tra kết nối rồi thử lại nhé.' : ((r.json && r.json.error) || 'Sản phẩm không còn bán.')); }
  S.p = p;
  if (p.variants.length && (!p.variants[S.v] || p.variants[S.v].stock === 0)) S.v = Math.max(0, p.variants.findIndex((x) => x.stock !== 0));
  await loadDia();
  if (sheet().el.hidden) return; // khách đã đóng bảng trong lúc tải
  render(); refreshQuote();
  try { // mã quảng cáo: khách mở bảng đặt hàng
    const d = { value: unitPrice() * S.q, currency: 'VND', content_type: 'product', content_ids: [String(id)], num_items: S.q };
    if (window.fbq) window.fbq('track', 'InitiateCheckout', d);
    if (window.adsKhac) window.adsKhac('InitiateCheckout', d);
  } catch { /* bỏ qua */ }
}
function failLoad(msg) { const s = sheet(); s.body.innerHTML = `<div class="pl-qb__head"><h2>⚡ Mua nhanh</h2><button type="button" class="pl-x" data-pl-close aria-label="Đóng">×</button></div><p class="pl-err" role="alert">${esc(msg)}</p>`; }

const unitImg = () => (S.p.variants[S.v] && S.p.variants[S.v].image) || S.p.image; // ảnh theo phân loại đang chọn
const unitPrice = () => (S.p.variants[S.v] ? S.p.variants[S.v].price : S.p.price);
const provList = () => (DIA && DIA.length ? DIA.map((x) => x.t) : S.cfg.provinces);
const wardsOf = (t) => ((DIA || []).find((x) => x.t === t) || { x: [] }).x;
const wardOpts = (t, sel) => `<option value="">– Phường / Xã –</option>` + wardsOf(t).map((w) => `<option ${w === sel ? 'selected' : ''}>${esc(w)}</option>`).join('');
// địa chỉ đã lưu dạng "Số nhà, đường, Phường X" → bỏ phần phường cho ô số nhà
const street = (a, w) => String(a || '').split(',').map((x) => x.trim()).filter((x) => x && x !== w && !/^(Phường|Xã|Đặc khu)\s/i.test(x) && !provList().includes(x)).join(', ');

function render() {
  const p = S.p, c = store.get('ship', {}) || {}, cfg = S.cfg, s = sheet(), bank = cfg.features.bank && cfg.bank;
  const prov = provList().includes(c.province) ? c.province : '';
  const vars = p.variants.length > 1 ? `<div class="pl-qb__vars" role="group" aria-label="Phân loại">${p.variants.map((x, i) => `<button type="button" class="pl-chip ${i === S.v ? 'on' : ''}" data-pl-v="${i}" aria-pressed="${i === S.v}" ${x.stock === 0 ? 'disabled' : ''}>${esc(x.label)} · ${x.stock === 0 ? 'tạm hết' : money(x.price)}</button>`).join('')}</div>` : '';
  s.body.innerHTML = `
    <div class="pl-qb__head"><h2>⚡ Mua nhanh · chỉ 30 giây</h2><button type="button" class="pl-x" data-pl-close aria-label="Đóng">×</button></div>
    <div class="pl-qb__prod"><img id="plQbImg" src="${esc(unitImg())}" alt="" width="64" height="64"><div><div class="pl-qb__name">${esc(p.name)}</div><div class="pl-price" id="plQbUnit">${money(unitPrice())}</div></div></div>
    ${p.preorder ? '<p class="pl-preorder">⏳ <b>Hàng đặt trước</b> – Polome sẽ gọi bạn để xác nhận thời gian giao hàng.</p>' : ''}
    ${vars}
    <div class="pl-qb__qty" role="group" aria-label="Số lượng"><button type="button" data-pl-q="-1" aria-label="Giảm số lượng">−</button><input id="plQbQty" type="number" inputmode="numeric" min="1" max="99" value="${S.q}" aria-label="Số lượng"><button type="button" data-pl-q="1" aria-label="Tăng số lượng">+</button></div>
    <div class="pl-offer" id="plOffer" hidden></div>
    <form id="plQbForm" novalidate>
      <div class="pl-look"><p>🔎 <b>Bạn đã từng mua tại shop?</b> Nhập số điện thoại để điền nhanh thông tin</p>
        <div class="pl-row"><input name="look" type="tel" inputmode="tel" placeholder="Số điện thoại" value="${esc(c.phone || '')}" aria-label="Số điện thoại tra cứu"><button type="button" class="pl-btn pl-btn--dark" data-pl-look>Tra cứu</button></div>
        <p class="pl-look__msg" id="plLookMsg" aria-live="polite">${c.name ? `👋 Chào <b>${esc(c.name)}</b> – đã điền thông tin giao hàng lần trước` : ''}</p></div>
      <div class="pl-grid">
        <input name="name" autocomplete="name" placeholder="Họ tên người nhận *" value="${esc(c.name || '')}" aria-label="Họ tên người nhận" required>
        <input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="Số điện thoại *" value="${esc(c.phone || '')}" aria-label="Số điện thoại" required>
        <select name="province" aria-label="Tỉnh / Thành phố" required><option value="">– Tỉnh / Thành phố –</option>${provList().map((x) => `<option ${x === prov ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>
        <select name="ward" aria-label="Phường / Xã" required>${wardOpts(prov, S.ward)}</select>
        <input class="pl-full" name="address" autocomplete="street-address" placeholder="Số nhà, tên đường *" value="${esc(street(c.address, S.ward))}" aria-label="Số nhà, tên đường" required>
        <input class="pl-full" name="email" type="email" autocomplete="email" placeholder="Email (không bắt buộc)" value="${esc(c.email || '')}" aria-label="Email">
      </div>
      <div class="pl-paycards" role="radiogroup" aria-label="Thanh toán">
        <label class="pl-paycard"><input type="radio" name="payment" value="cod" ${S.payment === 'cod' ? 'checked' : ''}><span>💵</span><b>Thanh toán khi nhận hàng</b><small>Kiểm tra hàng rồi mới trả tiền</small></label>
        ${bank ? `<label class="pl-paycard"><input type="radio" name="payment" value="bank" ${S.payment === 'bank' ? 'checked' : ''}><span>🏦</span><b>Chuyển khoản / VietQR</b><small>${esc(cfg.bank.name)} ${esc(cfg.bank.account)} · quét QR sau khi đặt</small></label>` : ''}
      </div>
      ${bank ? `<div class="pl-warn">⚠️ Shop <b>chỉ nhận chuyển khoản vào STK ${esc(cfg.bank.name)} ${esc(cfg.bank.account)} – ${esc(cfg.bank.holder)}</b>. Chọn COD thì <b>nhận hàng mới thanh toán, tuyệt đối không chuyển khoản khi chưa nhận được hàng</b> (kể cả khi có người gọi điện / nhắn tin tự xưng nhân viên shop). Shop không chịu trách nhiệm nếu khách hàng tự ý chuyển.</div>` : ''}
      <div class="pl-coupon"><label for="plCp">🏷️ Mã giảm giá</label><div class="pl-row"><input id="plCp" placeholder="NHẬP MÃ GIẢM GIÁ" value="${esc(S.coupon)}" autocapitalize="characters"><button type="button" class="pl-btn pl-btn--dark" data-pl-cp>Áp dụng</button></div><p class="pl-muted" id="plCpMsg" aria-live="polite"></p></div>
      <div class="pl-gift" id="plGift" hidden></div>
      <div class="pl-qb__sum" id="plQbSum" aria-live="polite"></div>
      <p class="pl-err" id="plQbErr" role="alert" hidden></p>
      <button type="submit" class="pl-btn pl-btn--lg pl-order" id="plQbSubmit"><span><span>Đặt hàng</span> <span id="plQbTotal"></span></span><small>Không cần tài khoản · Kiểm tra hàng trước khi thanh toán</small></button>
      <p class="pl-muted pl-qb__privacy">Bấm “Đặt hàng” là bạn đồng ý với <a href="/trang/dieu-khoan-su-dung" target="_blank" rel="noopener">Điều khoản sử dụng</a>, <a href="/trang/chinh-sach-doi-tra" target="_blank" rel="noopener">Chính sách đổi trả</a> và cho phép cửa hàng xử lý họ tên, số điện thoại, địa chỉ của bạn để giao hàng theo <a href="/trang/chinh-sach-bao-mat" target="_blank" rel="noopener">Chính sách bảo mật</a>.</p>
    </form>`;
  setTimeout(() => { const f = $('#plQbForm'); const first = ['name', 'phone', 'province', 'ward', 'address'].find((k) => !f[k].value); if (first) f[first].focus(); }, 60);
  bind();
}

function bind() {
  const s = sheet(), f = $('#plQbForm');
  s.body.onclick = (e) => {
    const vb = e.target.closest('[data-pl-v]'), qb = e.target.closest('[data-pl-q]');
    if (vb) { S.v = Number(vb.dataset.plV); $$('[data-pl-v]').forEach((x) => { x.classList.toggle('on', x === vb); x.setAttribute('aria-pressed', String(x === vb)); }); $('#plQbUnit').textContent = money(unitPrice()); const im = $('#plQbImg'); if (im) im.src = unitImg(); refreshQuote(); }
    if (qb) { S.q = Math.max(1, Math.min(99, S.q + Number(qb.dataset.plQ))); $('#plQbQty').value = S.q; refreshQuote(); }
    if (e.target.closest('[data-pl-cp]')) { S.coupon = $('#plCp').value.trim().toUpperCase(); refreshQuote(true); }
    if (e.target.closest('[data-pl-look]')) lookup();
  };
  $('#plQbQty').onchange = (e) => { S.q = Math.max(1, Math.min(99, Number(e.target.value) || 1)); e.target.value = S.q; refreshQuote(); };
  f.addEventListener('change', (e) => {
    if (e.target.name === 'payment') { S.payment = e.target.value; updateTotal(); }
    if (e.target.name === 'province') { S.ward = ''; f.ward.innerHTML = wardOpts(f.province.value, ''); refreshQuote(); }
    if (e.target.name === 'ward') S.ward = f.ward.value;
  });
  f.look.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); lookup(); } });
  f.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
}

async function lookup() {
  const f = $('#plQbForm'), msg = $('#plLookMsg'), phone = normPhone(f.look.value);
  if (!/^0\d{9}$/.test(phone)) { msg.textContent = 'Số điện thoại chưa đúng (10 số, bắt đầu bằng 0)'; return; }
  f.phone.value = phone;
  const c = store.get('ship', {}) || {};
  if (normPhone(c.phone) === phone && c.name) { msg.innerHTML = `👋 Chào <b>${esc(c.name)}</b> – đã điền thông tin giao hàng lần trước`; return; }
  msg.textContent = 'Đang tra cứu…';
  const r = await api('/api/khach-cu?phone=' + encodeURIComponent(phone));
  const j = r.json || {};
  if (!j.found) { msg.textContent = r.status === 429 ? j.error : 'Chưa thấy đơn nào với số này – bạn điền thông tin bên dưới nhé.'; f.name.focus(); return; }
  if (j.province && provList().includes(j.province)) { f.province.value = j.province; f.ward.innerHTML = wardOpts(j.province, j.ward); S.ward = f.ward.value; refreshQuote(); }
  msg.innerHTML = `👋 Chào <b>${esc(j.callName)}</b> – shop đã điền tỉnh, phường/xã lần trước. Bạn ghi thêm họ tên, số nhà nhé.`;
  (f.name.value ? f.address : f.name).focus();
}

let quoteSeq = 0;
async function refreshQuote(fromCoupon) {
  const f = $('#plQbForm'); const items = [{ id: S.p.id, v: S.v, q: S.q }]; const my = ++quoteSeq;
  const r = await api('/api/quote', { method: 'POST', body: { items, coupon: S.coupon, province: f ? f.province.value : '', ward: f ? f.ward.value : '' } });
  if (my !== quoteSeq) return;
  S.quote = r.json && Array.isArray(r.json.lines) ? r.json : null;
  if (S.quote && S.quote.lines[0] && S.quote.lines[0].qty < S.q) { S.q = S.quote.lines[0].qty; const qi = $('#plQbQty'); if (qi) qi.value = S.q; }
  const cm = $('#plCpMsg'); if (cm && (fromCoupon || S.coupon)) cm.textContent = (S.quote && S.quote.couponMsg) || '';
  if (S.quote && S.coupon && !S.quote.coupon && !S.quote.ctkm) S.coupon = '';
  updateTotal();
}
function updateTotal() {
  const sum = $('#plQbSum'), tot = $('#plQbTotal'); if (!sum) return;
  const q = S.quote, offer = $('#plOffer'), gift = $('#plGift');
  // Ưu đãi đang có (CTKM / combo / mã) và quà tặng – chỉ hiện khi đơn này thật sự được hưởng
  const offers = [], gifts = [];
  if (q && q.ctkm) { offers.push(`🎁 ${q.ctkm.name}: ${q.ctkm.text}`); gifts.push(...(q.ctkm.gifts || [])); }
  if (q && q.km && Array.isArray(q.km.breakdown)) q.km.breakdown.filter((b) => b.amount < 0).forEach((b) => offers.push(`🏷️ ${b.label}: −${money(-b.amount)}`));
  if (q && q.km && q.km.gift) gifts.push(q.km.gift.name || q.km.gift.label || q.km.gift.title || 'Quà tặng kèm');
  if (offer) { offer.hidden = !offers.length; offer.innerHTML = offers.length ? `<b>ƯU ĐÃI ĐANG CÓ:</b>${offers.map((x) => `<div>${esc(x)}</div>`).join('')}` : ''; }
  if (gift) { gift.hidden = !gifts.length; gift.innerHTML = gifts.length ? `<span>🎁</span><div><b>Quà tặng của shop</b><p>${gifts.map(esc).join(' · ')}</p></div>` : ''; }
  if (q && q.lines.length) {
    const n = q.lines.reduce((a, l) => a + l.qty, 0);
    sum.innerHTML = `<div><span>Tạm tính (${n} sản phẩm)</span><span>${money(q.subtotal)}</span></div>${q.discount ? `<div><span>Giảm giá</span><span>−${money(q.discount)}</span></div>` : ''}<div><span>Phí vận chuyển</span><span>${q.shippingText || (q.shipping ? money(q.shipping) : 'Miễn phí')}</span></div>`;
    tot.textContent = '· ' + money(q.total);
  } else if (q && !q.lines.length) { sum.innerHTML = `<p class="pl-err">${esc((q.errors || [])[0] || 'Sản phẩm tạm hết hàng.')}</p>`; tot.textContent = ''; }
  else { sum.innerHTML = `<div><span>Tạm tính</span><span>${money(unitPrice() * S.q)}</span></div>`; tot.textContent = '· ' + money(unitPrice() * S.q); }
}

function showErrors(errors) {
  const f = $('#plQbForm'); const err = $('#plQbErr');
  $$('input,select', f).forEach((i) => i.removeAttribute('aria-invalid'));
  const keys = Object.keys(errors || {}); if (!keys.length) { err.hidden = true; return; }
  keys.forEach((k) => f[k] && f[k].setAttribute('aria-invalid', 'true'));
  err.textContent = Object.values(errors)[0]; err.hidden = false;
  const first = f[keys[0]]; if (first && first.focus) first.focus();
}

async function submit() {
  if (S.busy) return;
  const f = $('#plQbForm'), err = $('#plQbErr'), btn = $('#plQbSubmit');
  const e = {};
  const name = f.name.value.replace(/\s+/g, ' ').trim(), phone = normPhone(f.phone.value), address = f.address.value.replace(/\s+/g, ' ').trim(), email = f.email.value.trim();
  if (!name) e.name = 'Bạn nhập họ tên người nhận nhé';
  if (!/^0\d{9}$/.test(phone)) e.phone = 'Số điện thoại chưa đúng (10 số, bắt đầu bằng 0)';
  if (!f.province.value) e.province = 'Bạn chọn tỉnh / thành phố';
  else if (!f.ward.value) e.ward = 'Bạn chọn phường / xã';
  if (address.length < 2) e.address = 'Bạn nhập số nhà, tên đường nhé';
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = 'Email chưa đúng';
  if (Object.keys(e).length) return showErrors(e);
  showErrors(null);
  const customer = { name, phone, email, province: f.province.value, address };
  store.set('ship', { ...shipToSave(customer), address: `${address}, ${f.ward.value}` }); store.set('ship_xa', f.ward.value); store.set('pl_pay', S.payment);
  const body = { ...buildOrderBody({ customer, items: [{ id: S.p.id, v: S.v, q: S.q }], payment: S.payment, clientOrderId: S.cid, source: 'quick', coupon: S.coupon }), ward: f.ward.value };
  const label = `${S.p.name}${S.p.variants[S.v] ? ' – ' + S.p.variants[S.v].label : ''}`;
  S.lastBody = body; S.lastMeta = { names: [label] };
  S.busy = true; btn.disabled = true; btn.querySelector('span span').textContent = 'Đang gửi đơn…';
  const r = await sendOrder(S.queue, body, { names: [label] });
  S.busy = false; btn.disabled = false; btn.querySelector('span span').textContent = 'Đặt hàng';
  if (r.kind === 'ok') return success({ ...r.json, name, phone }, [{ ...body.items[0], name: label }]);
  if (r.kind === 'retry') return pending(r);
  S.cid = newClientOrderId();
  if (r.json && r.json.errors) return showErrors(r.json.errors);
  err.textContent = (r.json && r.json.error) || 'Đặt hàng chưa thành công, bạn thử lại nhé'; err.hidden = false;
}

/** Gửi 1 đơn: có hàng đợi thì lưu vào hàng đợi trước rồi mới gửi. Trả { kind: ok|retry|reject, status, json }. */
export async function sendOrder(queue, body, meta) {
  if (queue) { queue.add({ clientOrderId: body.clientOrderId, body, meta }); return queue.sendOne(body.clientOrderId); }
  const r = await api(`${API}/orders`, { method: 'POST', body });
  const kind = r.status == null || r.status >= 500 || r.status === 409 || r.status === 429 ? 'retry' : r.json && r.json.ok && r.json.code ? 'ok' : 'reject';
  return { kind, ...r };
}

/** Meta Pixel: báo "Purchase" khi đơn đặt thành công (cùng khoá chống trùng px_<mã đơn> + eventID như trang /don-hang?moi=1). */
export function pixelPurchase(code, total, items) {
  try {
    if (!code || !(window.fbq || window.adsKhac)) return;
    const k = 'px_' + code; if (localStorage.getItem(k)) return; localStorage.setItem(k, 1);
    const list = items || [];
    const d = { value: Math.round(Number(total) || 0), currency: 'VND', content_type: 'product',
      content_ids: list.map((x) => String(x.id)), num_items: list.reduce((a, x) => a + (Number(x.q) || 1), 0) };
    if (window.fbq) window.fbq('track', 'Purchase', d, { eventID: String(code) });
    if (window.adsKhac) window.adsKhac('Purchase', d, String(code));
  } catch { /* bỏ qua */ }
}

async function success(o, items) {
  pixelPurchase(o.code, o.total, items);
  if (window.nhoDon) window.nhoDon(o.code, o.phone);
  store.set(LAST_ORDER_KEY, snapshotOrder({ code: o.code, at: Date.now(), total: o.total, items }));
  const s = sheet(); const bank = o.payment === 'bank';
  const box = bank ? await payBoxHTML(S.cfg, { code: o.code, total: o.total, name: o.name }) : '';
  s.body.innerHTML = `<div class="pl-qb__head"><h2>✓ Đặt hàng thành công</h2><button type="button" class="pl-x" data-pl-close aria-label="Đóng">×</button></div>
    <div class="pl-ok"><p class="pl-ok__code">Mã đơn: <b>${esc(o.code)}</b></p>
    <ul class="pl-ok__items">${items.map((x) => `<li>${esc(x.name)} <b>× ${x.q}</b></li>`).join('')}</ul>
    ${box}
    <ol class="pl-ok__steps"><li>Shop gọi số <b>${esc(o.phone)}</b> để xác nhận đơn.</li>
      <li>${bank ? `Bạn chuyển khoản <b>${money(o.total)}</b> theo mã QR ở trên. Shop giao ngay khi nhận được tiền.` : `Bạn thanh toán <b>${money(o.total)}</b> khi nhận hàng, được kiểm tra hàng trước.`}</li>
      <li>Xem lại đơn bất cứ lúc nào ở <a href="${esc(o.url)}">Tra cứu đơn</a>.</li></ol>
    <button type="button" class="pl-btn pl-btn--ghost" data-pl-close autofocus>Tiếp tục mua sắm</button></div>`;
  s.panel.setAttribute('aria-label', 'Đặt hàng thành công'); s.panel.focus();
}

function pending(r) {
  const s = sheet(); const offline = r.status == null;
  s.body.innerHTML = `<div class="pl-qb__head"><h2>${offline ? 'Mạng đang chập chờn' : 'Shop chưa nhận được đơn'}</h2><button type="button" class="pl-x" data-pl-close aria-label="Đóng">×</button></div>
    <div class="pl-wait"><p>${offline ? 'Shop chưa nhận được đơn vì mất kết nối.' : 'Máy chủ của shop đang bận.'} <b>Đơn đã được lưu trên máy này</b> và sẽ tự gửi khi có mạng hoặc lần sau bạn mở web. Bạn không cần đặt lại – gửi lại nhiều lần cũng chỉ ra 1 đơn.</p>
    <button type="button" class="pl-btn" id="plRetry" autofocus>Thử gửi lại ngay</button>
    <button type="button" class="pl-btn pl-btn--ghost" data-pl-close>Để sau</button></div>`;
  $('#plRetry').onclick = async (e) => {
    e.target.disabled = true; e.target.textContent = 'Đang gửi…';
    const rr = S.queue ? await S.queue.sendOne(S.cid) : await sendOrder(null, S.lastBody);
    if (rr.kind === 'ok') { const b = S.lastBody; return success({ ...rr.json, name: b.name, phone: b.phone }, b.items.map((x, i) => ({ ...x, name: S.lastMeta.names[i] || '' }))); }
    if (rr.kind === 'missing') { s.body.querySelector('.pl-wait p').textContent = 'Đơn vừa được tự gửi tới shop khi có mạng lại – bạn không cần làm gì thêm.'; e.target.remove(); return; }
    if (rr.kind === 'reject') { s.body.querySelector('.pl-wait p').textContent = (rr.json && rr.json.error) || 'Đơn không gửi được.'; e.target.remove(); return; }
    e.target.disabled = false; e.target.textContent = 'Thử gửi lại ngay';
  };
}

export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export { closeSheet };
