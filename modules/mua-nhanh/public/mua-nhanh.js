// Cửa vào phía trình duyệt (ES module). Gắn 1 dòng vào layout chung của Polome, trước </body>:
//   <link rel="stylesheet" href="/mua-nhanh/assets/mua-nhanh.css?v=1">
//   <script type="module" src="/mua-nhanh/assets/mua-nhanh.js?v=1"></script>
// Tự nhận trang: thẻ sản phẩm / trang sản phẩm (nút Mua nhanh), /thanh-toan (thêm Chuyển khoản, gửi đơn có hàng đợi),
// /tra-cuu-don (mã QR chuyển khoản), / và /tai-khoan (dải Mua lại). Mọi trang: tự gửi lại đơn mất mạng.
import { $, $$, esc, money, api, API, store, toast, PCart, openSheet, payBoxHTML } from './ui.js';
import { createOrderQueue, tryLock, unlock } from './lib/order-queue.js';
import { newClientOrderId, buildOrderBody, shipToSave, normPhone, PROVINCES } from './lib/quick-buy.js';
import { mergeIntoCart, pickLatest, summary, shortDate, snapshotOrder, LAST_ORDER_KEY } from './lib/reorder.js';
import { initQuickBuy, openQuickBuy, sendOrder, pixelPurchase } from './quick-buy-ui.js?v=10';

const FALLBACK = { features: { quick: true, bank: false, reorder: true, queue: true }, bank: null, provinces: PROVINCES, queueMaxHours: 72, transferFormat: '{name}_thanhtoan_{code}', noteMax: 50, hotline: '', shopName: 'Polome', user: null };
const TAB = Math.random().toString(36).slice(2);

async function boot() {
  const r = await api(`${API}/config`);
  const cfg = r.json && r.json.ok ? r.json : FALLBACK;
  const queue = cfg.features.queue ? createOrderQueue({ storage: store.raw, maxAgeMs: cfg.queueMaxHours * 3600e3,
    send: (e) => api(`${API}/orders`, { method: 'POST', body: e.body }) }) : null;
  initQuickBuy(cfg, queue);
  initCheckout(cfg, queue);
  initLookup(cfg);
  initReorder(cfg);
  if (queue) { flushQueue(cfg, queue); window.addEventListener('online', () => flushQueue(cfg, queue)); }
  window.PolomePay = { openQuickBuy, flush: () => queue && flushQueue(cfg, queue), queue, config: cfg, version: 1 };
}

// ---------- Hàng đợi: gửi lại đơn mất mạng ----------
async function flushQueue(cfg, queue) {
  renderPendingBar(queue);
  if (!queue.size() || navigator.onLine === false) return;
  if (!tryLock(store.raw, TAB)) return;
  try {
    const out = await queue.flush();
    for (const { entry, result } of out.sent) {
      const b = entry.body;
      pixelPurchase(result.code, result.total, b.items);
      store.set(LAST_ORDER_KEY, snapshotOrder({ code: result.code, at: Date.now(), total: result.total, items: b.items.map((x, i) => ({ ...x, name: (entry.meta && entry.meta.names && entry.meta.names[i]) || '' })) }));
      if (result.payment === 'bank' && cfg.bank) { // kể cả đơn trùng: có thể khách chưa từng thấy mã QR (mất mạng lúc máy chủ trả lời)
        const box = await payBoxHTML(cfg, { code: result.code, total: result.total, name: b.name });
        openSheet(`<div class="pl-qb__head"><h2>✓ Đơn ${esc(result.code)} đã gửi</h2><button type="button" class="pl-x" data-pl-close aria-label="Đóng">×</button></div><p>Đơn bạn đặt lúc mất mạng đã tới shop. Bạn chuyển khoản <b>${money(result.total)}</b> theo mã dưới đây nhé.</p>${box}<button type="button" class="pl-btn pl-btn--ghost" data-pl-close>Đóng</button>`, { label: 'Thanh toán đơn ' + result.code });
      } else toast(`✓ Đơn ${result.code} đặt lúc mất mạng đã gửi tới shop.`);
    }
    for (const { entry, error } of out.rejected) giveBack(entry, `Đơn đặt lúc mất mạng chưa gửi được: ${error}. Hàng đã được bỏ lại vào giỏ.`);
    for (const entry of out.expired) giveBack(entry, 'Đơn đặt lúc mất mạng chờ quá lâu nên shop chưa nhận. Hàng đã được bỏ lại vào giỏ, bạn đặt lại giúp shop nhé.');
  } finally { unlock(store.raw, TAB); renderPendingBar(queue); }
}
function giveBack(entry, msg) { PCart.set(mergeIntoCart(PCart.get(), { items: entry.body.items })); toast(msg, 8000); }

function renderPendingBar(queue) {
  let bar = $('.pl-pending'); const n = queue.size();
  if (!n) { if (bar) bar.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.className = 'pl-pending'; bar.setAttribute('role', 'status'); document.body.appendChild(bar); }
  bar.innerHTML = `<span>📶 Có ${n} đơn đang chờ gửi tới shop – máy tự gửi khi có mạng, bạn không cần đặt lại.</span><button type="button" class="pl-link" data-pl-flush>Gửi ngay</button>`;
  bar.querySelector('[data-pl-flush]').onclick = () => window.PolomePay && window.PolomePay.flush();
}

// ---------- Trang thanh toán: thêm "Chuyển khoản VietQR", gửi đơn có mã chống trùng + hàng đợi ----------
function initCheckout(cfg, queue) {
  const co = $('#checkout'); if (!co) return;
  const cod = $('.pay-opt', co);
  if (cfg.features.bank && cfg.bank && cod && !$('input[name=payment][value=bank]', co)) {
    cod.insertAdjacentHTML('afterend', `<label class="pay-opt pl-pay-bank"><input type="radio" name="payment" value="bank"> 🏦 <b>Chuyển khoản ngân hàng (VietQR)</b><small>${esc(cfg.bank.name)} · đặt xong hiện mã QR, số tiền và nội dung điền sẵn</small></label>`);
    co.classList.add('pl-has-bank');
    const sync = () => $$('.pay-opt', co).forEach((l) => l.classList.toggle('on', !!$('input', l).checked));
    co.addEventListener('change', (e) => { if (e.target.name === 'payment') { sync(); store.set('pl_pay', e.target.value); } });
    if (store.get('pl_pay') === 'bank') { $('input[value=bank]', co).checked = true; } sync();
  }
  if (!queue) return; // tắt hàng đợi: để nguyên cách gửi đơn của Polome
  // Bắt sự kiện gửi form ở pha "capture" của window – chạy trước code của /js/app.js, nên Polome không gửi đơn lần hai.
  window.addEventListener('submit', (e) => { if (e.target === co) { e.preventDefault(); e.stopImmediatePropagation(); submitCheckout(co, queue); } }, true);
}

let coBusy = false;
async function submitCheckout(co, queue) {
  if (coBusy) return;
  const err = $('.form-err', co), btn = $('#placeBtn'), f = Object.fromEntries(new FormData(co));
  const bad = !String(f.name || '').trim() ? 'Vui lòng nhập họ tên' : !/^0\d{9}$/.test(normPhone(f.phone)) ? 'Số điện thoại chưa đúng (10 số, bắt đầu bằng 0)' : !f.province ? 'Vui lòng chọn tỉnh / thành phố' : !String(f.address || '').trim() ? 'Vui lòng nhập địa chỉ' : '';
  const show = (msg, info) => { if (!err) return toast(msg); err.textContent = msg; err.hidden = false; err.classList.toggle('pl-info', !!info); };
  if (bad) return show(bad);
  const items = PCart.get(); if (!items.length) { location.href = '/gio-hang'; return; }
  // Mã đơn tạm giữ suốt phiên cho cùng 1 giỏ: tải lại trang rồi bấm Đặt hàng lần nữa cũng không ra 2 đơn
  const fp = JSON.stringify([items, normPhone(f.phone), f.payment]);
  let saved = null; try { saved = JSON.parse(sessionStorage.getItem('pl_checkout_cid') || 'null'); } catch { saved = null; }
  const cid = saved && saved.fp === fp ? saved.cid : newClientOrderId();
  try { sessionStorage.setItem('pl_checkout_cid', JSON.stringify({ cid, fp })); } catch { /* bỏ qua */ }
  const names = $$('.mini-lines .mini-line > div', co).map((d) => (d.firstChild && d.firstChild.textContent || '').trim());
  const body = { ...buildOrderBody({ customer: { name: f.name.trim(), phone: f.phone, email: f.email, province: f.province, address: f.address.trim() }, items, payment: f.payment, note: f.note, coupon: PCart.coupon(), clientOrderId: cid, source: 'checkout' }),
    // Polome: phường/xã + cách giao (gói 04), vị quà (gói 16), ưu đãi điểm/voucher (gói 07)
    ...(f.ward !== undefined ? { ward: f.ward } : {}), ...(f.shipMethod ? { shipMethod: f.shipMethod } : {}),
    ...(window.PolomeHQ ? window.PolomeHQ.orderFields() : {}), ...(window.PolomeUuDai && window.PolomeUuDai.value ? { loyalty: window.PolomeUuDai.value() } : {}) };
  coBusy = true; if (err) err.hidden = true; if (btn) { btn.disabled = true; btn.textContent = 'Đang đặt hàng…'; }
  const r = await sendOrder(queue, body, { names });
  coBusy = false; if (btn) { btn.disabled = false; btn.textContent = 'Đặt hàng'; }
  if (r.kind === 'ok') {
    store.set('ship', shipToSave({ ...body, email: f.email })); PCart.clear();
    try { sessionStorage.removeItem('pl_checkout_cid'); } catch { /* bỏ qua */ }
    store.set(LAST_ORDER_KEY, snapshotOrder({ code: r.json.code, at: Date.now(), total: r.json.total, items: items.map((x, i) => ({ ...x, name: names[i] || '' })) }));
    const url = r.json.url || `/tra-cuu-don?ma=${encodeURIComponent(r.json.code)}&sdt=${encodeURIComponent(body.phone)}`;
    location.href = url + (url.includes('?') ? '&' : '?') + 'moi=1';
    return;
  }
  if (r.kind === 'retry') {
    store.set('ship', shipToSave({ ...body, email: f.email })); PCart.clear();
    show(r.status == null ? 'Mạng đang chập chờn nên shop chưa nhận được đơn. Đơn đã được lưu trên máy này và sẽ tự gửi khi có mạng hoặc lần sau bạn mở web – bạn không cần đặt lại.' : 'Máy chủ của shop đang bận. Đơn đã được lưu trên máy này và sẽ tự gửi lại – bạn không cần đặt lại.', true);
    if (btn) { btn.disabled = true; btn.textContent = 'Đơn đang chờ gửi'; }
    renderPendingBar(queue);
    return;
  }
  try { sessionStorage.removeItem('pl_checkout_cid'); } catch { /* bỏ qua */ }
  show((r.json && r.json.error) || 'Đặt hàng chưa thành công');
}

// ---------- Tra cứu đơn / sau khi đặt: mã QR chuyển khoản ----------
async function initLookup(cfg) {
  if (!cfg.bank) return;
  const qs = new URLSearchParams(location.search); const ma = qs.get('ma'), sdt = qs.get('sdt');
  const slot = $('#plPayBox') || (location.pathname.replace(/\/$/, '') === '/tra-cuu-don' ? $('main .wrap') || $('main') : null);
  if (!slot || !ma || !sdt) return;
  const r = await api(`${API}/pay-info?ma=${encodeURIComponent(ma)}&sdt=${encodeURIComponent(sdt)}`);
  const o = r.json; if (!o || !o.ok || o.payment !== 'bank') return;
  const sec = document.createElement('section'); sec.className = 'box pl-paywrap'; sec.setAttribute('aria-labelledby', 'plPayH');
  if (o.paid) sec.innerHTML = `<h2 id="plPayH">✓ Shop đã nhận tiền chuyển khoản đơn ${esc(o.code)}</h2>`;
  else if (o.showQr) sec.innerHTML = `<h2 id="plPayH">${qs.get('moi') ? 'Đặt hàng thành công! ' : ''}Chuyển khoản cho đơn ${esc(o.code)}</h2><p class="pl-muted">Quét mã bằng app ngân hàng – số tiền ${money(o.total)} và nội dung đã điền sẵn. Shop giao ngay khi nhận được tiền.</p>${await payBoxHTML(cfg, { code: o.code, total: o.total, note: o.note })}`;
  else return;
  const h1 = $('h1', slot); if (slot.id === 'plPayBox') slot.appendChild(sec); else if (h1) h1.after(sec); else slot.prepend(sec);
}

// ---------- Mua lại đơn cũ bằng 1 chạm (trang chủ, trang tài khoản) ----------
async function initReorder(cfg) {
  if (!cfg.features.reorder) return;
  const path = location.pathname.replace(/\/$/, '') || '/';
  const slot = $('#plReorder') || (path === '/' ? $('main') : path === '/tai-khoan' ? $('main .wrap') || $('main') : null);
  if (!slot) return;
  let server = null;
  if (cfg.user) { const r = await api(`${API}/last-order`); server = r.json && r.json.ok ? r.json.order : null; }
  const o = pickLatest(store.get(LAST_ORDER_KEY), server);
  if (!o || store.get('pl_reorder_hide') === o.code) return;
  const sec = document.createElement('section'); sec.className = 'pl-reorder'; sec.setAttribute('aria-label', 'Mua lại đơn cũ');
  sec.innerHTML = `<span class="pl-reorder__ic" aria-hidden="true">🔁</span><div class="pl-reorder__txt"><b>Mua lại đơn ngày ${shortDate(o.at)}</b><span>${esc(summary(o))}</span></div>
    <button type="button" class="pl-btn pl-btn--sm" data-pl-reorder>Mua lại</button><button type="button" class="pl-reorder__x" aria-label="Ẩn gợi ý mua lại">×</button>`;
  sec.querySelector('[data-pl-reorder]').onclick = () => { PCart.set(mergeIntoCart(PCart.get(), o)); location.href = '/thanh-toan'; };
  sec.querySelector('.pl-reorder__x').onclick = () => { store.set('pl_reorder_hide', o.code); sec.remove(); };
  if (slot.id === 'plReorder') slot.appendChild(sec);
  else if (path === '/') { const w = document.createElement('div'); w.className = 'wrap'; w.appendChild(sec); const hero = $('.hero', slot); if (hero) hero.after(w); else slot.prepend(w); }
  else { const h1 = $('h1', slot); if (h1) h1.after(sec); else slot.prepend(sec); }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
