// Bảng "Mua nhanh": 3 ô (họ tên, SĐT, địa chỉ), không qua giỏ. Lần sau thông tin tự điền → 2 chạm (Mua nhanh → Đặt hàng).
// Chuyển từ HCK openQuickBuy / qbSubmit / orderSuccessHTML. Gửi đơn qua /api/mua-nhanh/orders (máy chủ gọi đúng logic POST /api/orders của Polome).
import { $, $$, esc, money, api, API, store, openSheet, closeSheet, sheet, payBoxHTML } from './ui.js';
import { validateCustomer, isComplete, guessProvince, buildOrderBody, newClientOrderId, shipToSave } from './lib/quick-buy.js';
import { snapshotOrder, LAST_ORDER_KEY } from './lib/reorder.js';

const S = { cfg: null, queue: null, p: null, v: 0, q: 1, cid: '', payment: 'cod', editing: false, quote: null, busy: false, locked: false };
const prodCache = new Map();

export function initQuickBuy(cfg, queue) {
  S.cfg = cfg; S.queue = queue;
  if (!cfg.features.quick) return;
  addButtons(); new MutationObserver(debounce(addButtons, 300)).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pl-buy]'); if (!b) return;
    e.preventDefault();
    let v = 0, q = 1;
    if (b.hasAttribute('data-pl-from-page')) { const on = $('.variants button.on'); v = on ? Number(on.dataset.i) || 0 : 0; q = Math.max(1, Math.min(99, Number(($('#pQty') || {}).value) || 1)); }
    openQuickBuy(Number(b.dataset.plBuy), { v, q });
  });
}

/** Thêm nút "Mua nhanh" vào thẻ sản phẩm (article.card) và trang sản phẩm (#pBuy). */
function addButtons() {
  $$('article.card .add-cart[data-id]').forEach((a) => {
    if (a.parentElement.querySelector('.pl-qb-btn')) return;
    a.insertAdjacentHTML('afterend', `<button type="button" class="pl-qb-btn" data-pl-buy="${esc(a.dataset.id)}" aria-label="Mua nhanh ${esc((a.closest('.card').querySelector('.card-name') || {}).textContent || '')}">⚡ Mua nhanh</button>`);
  });
  const pb = $('#pBuy');
  if (pb && pb.dataset.id && !$('.pl-qb-btn--page')) pb.insertAdjacentHTML('afterend', `<button type="button" class="pl-qb-btn pl-qb-btn--page" data-pl-buy="${esc(pb.dataset.id)}" data-pl-from-page>⚡ Mua nhanh – điền 3 ô là xong</button>`);
}

export async function openQuickBuy(id, { v = 0, q = 1 } = {}) {
  Object.assign(S, { v, q, cid: newClientOrderId(), quote: null, busy: false, locked: false });
  const saved = store.get('ship', {}) || {};
  S.editing = !isComplete(saved, S.cfg.provinces);
  S.payment = S.cfg.features.bank && store.get('pl_pay') === 'bank' ? 'bank' : 'cod';
  openSheet(`<div class="pl-qb__head"><h2>⚡ Mua nhanh</h2><button type="button" class="pl-x" data-pl-close aria-label="Đóng">×</button></div><div class="pl-qb__loading" role="status">Đang tải sản phẩm…</div>`, { label: 'Mua nhanh' });
  let p = prodCache.get(id);
  if (!p) { const r = await api(`${API}/product/${id}`); p = r.json && r.json.ok ? r.json.product : null; if (p) prodCache.set(id, p); else return failLoad(r.status == null ? 'Mất mạng – bạn kiểm tra kết nối rồi thử lại nhé.' : ((r.json && r.json.error) || 'Sản phẩm không còn bán.')); }
  S.p = p;
  if (p.variants.length && (!p.variants[S.v] || p.variants[S.v].stock === 0)) S.v = Math.max(0, p.variants.findIndex((x) => x.stock !== 0)); // như HCK: chọn phân loại còn hàng đầu tiên
  if (sheet().el.hidden) return; // khách đã đóng bảng trong lúc tải
  render(); refreshQuote();
}
function failLoad(msg) { const s = sheet(); s.body.innerHTML = `<div class="pl-qb__head"><h2>⚡ Mua nhanh</h2><button type="button" class="pl-x" data-pl-close aria-label="Đóng">×</button></div><p class="pl-err" role="alert">${esc(msg)}</p>`; }

const unitPrice = () => (S.p.variants[S.v] ? S.p.variants[S.v].price : S.p.price);

function render() {
  const p = S.p, c = store.get('ship', {}) || {}, cfg = S.cfg, s = sheet();
  const vars = p.variants.length > 1 ? `<div class="pl-qb__vars" role="group" aria-label="Phân loại">${p.variants.map((x, i) => `<button type="button" class="pl-chip ${i === S.v ? 'on' : ''}" data-pl-v="${i}" aria-pressed="${i === S.v}" ${x.stock === 0 ? 'disabled' : ''}>${esc(x.label)} · ${x.stock === 0 ? 'tạm hết' : money(x.price)}</button>`).join('')}</div>` : '';
  const known = !S.editing;
  const provOpts = `<option value="">– Chọn tỉnh / thành –</option>` + cfg.provinces.map((x) => `<option ${x === c.province ? 'selected' : ''}>${esc(x)}</option>`).join('');
  s.body.innerHTML = `
    <div class="pl-qb__head"><h2>⚡ Mua nhanh</h2><button type="button" class="pl-x" data-pl-close aria-label="Đóng">×</button></div>
    <div class="pl-qb__prod"><img src="${esc(p.image)}" alt="" width="64" height="64"><div><div class="pl-qb__name">${esc(p.name)}</div><div class="pl-price" id="plQbUnit">${money(unitPrice())}</div></div></div>
    ${vars}
    <div class="pl-qb__qty" role="group" aria-label="Số lượng"><button type="button" data-pl-q="-1" aria-label="Giảm số lượng">−</button><input id="plQbQty" type="number" inputmode="numeric" min="1" max="99" value="${S.q}" aria-label="Số lượng"><button type="button" data-pl-q="1" aria-label="Tăng số lượng">+</button></div>
    <form id="plQbForm" novalidate>
      ${known ? `<div class="pl-qb__saved"><div><span class="pl-muted">Giao tới</span><b>${esc(c.name)} · ${esc(c.phone)}</b><span>${esc(c.address)}, ${esc(c.province)}</span></div><button type="button" class="pl-link" data-pl-edit>Sửa</button></div>` : ''}
      <div class="pl-qb__fields" ${known ? 'hidden' : ''}>
        <label>Họ tên người nhận<input name="name" autocomplete="name" value="${esc(c.name || '')}" required></label>
        <label>Số điện thoại<input name="phone" type="tel" inputmode="tel" autocomplete="tel" value="${esc(c.phone || '')}" required></label>
        <label>Địa chỉ nhận hàng<input name="address" autocomplete="street-address" placeholder="Số nhà, đường, phường/xã, tỉnh/thành" value="${esc(c.address || '')}" required></label>
        <label class="pl-qb__prov" ${c.province || !c.address ? 'hidden' : ''}>Tỉnh / Thành phố<select name="province">${provOpts}</select></label>
        <p class="pl-muted pl-qb__provhint" aria-live="polite"></p>
      </div>
      <fieldset class="pl-qb__pay"><legend>Thanh toán</legend>
        <label class="pl-payopt"><input type="radio" name="payment" value="cod" ${S.payment === 'cod' ? 'checked' : ''}><span><b>💵 Thanh toán khi nhận hàng</b><small>Kiểm tra hàng rồi mới trả tiền</small></span></label>
        ${cfg.features.bank && cfg.bank ? `<label class="pl-payopt"><input type="radio" name="payment" value="bank" ${S.payment === 'bank' ? 'checked' : ''}><span><b>🏦 Chuyển khoản VietQR</b><small>${esc(cfg.bank.name)} · quét mã QR ngay sau khi đặt</small></span></label>` : ''}
      </fieldset>
      <div class="pl-qb__sum" id="plQbSum" aria-live="polite"></div>
      <p class="pl-err" id="plQbErr" role="alert" hidden></p>
      <button type="submit" class="pl-btn pl-btn--lg" id="plQbSubmit" ${known ? 'autofocus' : ''}><span>Đặt hàng</span> <span id="plQbTotal"></span></button>
      <p class="pl-muted pl-qb__trust">Không cần tài khoản · Đổi trả 7 ngày · Shop gọi xác nhận trước khi giao</p>
      <p class="pl-muted pl-qb__privacy">Bấm “Đặt hàng” là bạn đồng ý với <a href="/trang/dieu-khoan-su-dung" target="_blank" rel="noopener">Điều khoản sử dụng</a>, <a href="/trang/chinh-sach-doi-tra" target="_blank" rel="noopener">Chính sách đổi trả</a> và cho phép cửa hàng xử lý họ tên, số điện thoại, địa chỉ của bạn để giao hàng theo <a href="/trang/chinh-sach-bao-mat" target="_blank" rel="noopener">Chính sách bảo mật</a>.</p>
    </form>`;
  if (!known) setTimeout(() => { const f = $('#plQbForm'); (f.name.value ? f.phone.value ? f.address : f.phone : f.name).focus(); }, 60);
  bind();
}

function bind() {
  const s = sheet(), f = $('#plQbForm');
  s.body.onclick = (e) => {
    const vb = e.target.closest('[data-pl-v]'), qb = e.target.closest('[data-pl-q]');
    if (vb) { S.v = Number(vb.dataset.plV); $$('[data-pl-v]').forEach((x) => { x.classList.toggle('on', x === vb); x.setAttribute('aria-pressed', String(x === vb)); }); $('#plQbUnit').textContent = money(unitPrice()); refreshQuote(); }
    if (qb) { S.q = Math.max(1, Math.min(99, S.q + Number(qb.dataset.plQ))); $('#plQbQty').value = S.q; refreshQuote(); }
    if (e.target.closest('[data-pl-edit]')) { S.editing = true; $('.pl-qb__saved').remove(); $('.pl-qb__fields').hidden = false; f.name.focus(); }
  };
  $('#plQbQty').onchange = (e) => { S.q = Math.max(1, Math.min(99, Number(e.target.value) || 1)); e.target.value = S.q; refreshQuote(); };
  f.addEventListener('change', (e) => { if (e.target.name === 'payment') { S.payment = e.target.value; updateTotal(); } });
  f.address.addEventListener('input', debounce(() => {
    const g = guessProvince(f.address.value, S.cfg.provinces), box = $('.pl-qb__prov'), hint = $('.pl-qb__provhint');
    if (g) { f.province.value = g; box.hidden = true; hint.textContent = `Giao tới: ${g}`; }
    else if (f.address.value.trim().length >= 10) { box.hidden = false; hint.textContent = ''; }
  }, 350));
  f.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
}

let quoteSeq = 0;
async function refreshQuote() {
  const items = [{ id: S.p.id, v: S.v, q: S.q }]; const my = ++quoteSeq;
  const r = await api('/api/quote', { method: 'POST', body: { items, coupon: '' } });
  if (my !== quoteSeq) return; // đã có lần tính mới hơn (khách bấm +/− liên tục)
  S.quote = r.json && Array.isArray(r.json.lines) ? r.json : null;
  if (S.quote && S.quote.lines[0] && S.quote.lines[0].qty < S.q) { S.q = S.quote.lines[0].qty; const qi = $('#plQbQty'); if (qi) qi.value = S.q; }
  updateTotal();
}
function updateTotal() {
  const sum = $('#plQbSum'), tot = $('#plQbTotal'); if (!sum) return;
  const q = S.quote;
  if (q && q.lines.length) {
    sum.innerHTML = `<div><span>Tạm tính</span><span>${money(q.subtotal)}</span></div>${q.discount ? `<div><span>Giảm giá</span><span>−${money(q.discount)}</span></div>` : ''}<div><span>Phí giao hàng</span><span>${q.shipping ? money(q.shipping) : 'Miễn phí'}</span></div><div class="pl-total"><span>Tổng cộng</span><span>${money(q.total)}</span></div>`;
    tot.textContent = '· ' + money(q.total);
  } else if (q && !q.lines.length) { sum.innerHTML = `<p class="pl-err">${esc((q.errors || [])[0] || 'Sản phẩm tạm hết hàng.')}</p>`; tot.textContent = ''; }
  else { sum.innerHTML = `<div><span>Tạm tính</span><span>${money(unitPrice() * S.q)}</span></div><div><span>Phí giao hàng</span><span>tính khi shop xác nhận</span></div>`; tot.textContent = '· ' + money(unitPrice() * S.q); }
}

function showErrors(errors) {
  const f = $('#plQbForm'); const err = $('#plQbErr');
  $$('input,select', f).forEach((i) => i.removeAttribute('aria-invalid'));
  const keys = Object.keys(errors || {}); if (!keys.length) { err.hidden = true; return; }
  if ($('.pl-qb__saved')) { S.editing = true; $('.pl-qb__saved').remove(); $('.pl-qb__fields').hidden = false; }
  if (errors.province) $('.pl-qb__prov').hidden = false;
  keys.forEach((k) => f[k] && f[k].setAttribute('aria-invalid', 'true'));
  err.textContent = Object.values(errors)[0]; err.hidden = false;
  const first = f[keys[0]]; if (first && first.focus) first.focus();
}

async function submit() {
  if (S.busy) return;
  const f = $('#plQbForm'), err = $('#plQbErr'), btn = $('#plQbSubmit');
  const v = validateCustomer({ name: f.name.value, phone: f.phone.value, address: f.address.value, province: f.province.value, email: (store.get('ship', {}) || {}).email || '' }, S.cfg.provinces);
  if (!v.ok) return showErrors(v.errors);
  showErrors(null);
  store.set('ship', shipToSave(v.value)); store.set('pl_pay', S.payment);
  const body = buildOrderBody({ customer: v.value, items: [{ id: S.p.id, v: S.v, q: S.q }], payment: S.payment, clientOrderId: S.cid, source: 'quick' });
  const label = `${S.p.name}${S.p.variants[S.v] ? ' – ' + S.p.variants[S.v].label : ''}`;
  S.lastBody = body; S.lastMeta = { names: [label] };
  S.busy = true; btn.disabled = true; btn.firstElementChild.textContent = 'Đang gửi đơn…';
  const r = await sendOrder(S.queue, body, { names: [label] });
  S.busy = false; btn.disabled = false; btn.firstElementChild.textContent = 'Đặt hàng';
  if (r.kind === 'ok') return success({ ...r.json, name: v.value.name, phone: v.value.phone }, [{ ...body.items[0], name: label }]);
  if (r.kind === 'retry') return pending(r);
  // bị từ chối: báo lỗi, lần bấm sau dùng mã đơn tạm mới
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

async function success(o, items) {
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
