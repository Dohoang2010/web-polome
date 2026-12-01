// Phần giao diện dùng chung: tiện ích DOM, gọi API, thông báo nhỏ, bảng trượt (bottom-sheet), khối chuyển khoản VietQR.
import { vietqrPayload, transferInfo } from './lib/vietqr.js';
import { money } from './lib/quick-buy.js';

export const API = '/api/mua-nhanh';
export const ASSETS = new URL('.', import.meta.url).href;
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export { money };

/** localStorage an toàn (chế độ ẩn danh / đầy bộ nhớ không làm hỏng trang). */
export const store = {
  raw: (() => { try { const k = '__pl_t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; } catch { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; } })(),
  get(k, d = null) { try { const v = JSON.parse(this.raw.getItem(k)); return v ?? d; } catch { return d; } },
  set(k, v) { try { this.raw.setItem(k, JSON.stringify(v)); } catch { /* bỏ qua */ } },
};

/** Gọi API JSON. Lỗi mạng → { status: null, json: null } (không ném lỗi). */
export async function api(path, { method = 'GET', body, timeoutMs = 15000 } = {}) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null;
  const t = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : 0;
  try {
    const r = await fetch(path, { method, credentials: 'same-origin', headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, signal: ctl ? ctl.signal : undefined });
    let json = null; try { json = await r.json(); } catch { json = null; }
    return { status: r.status, json };
  } catch { return { status: null, json: null }; } finally { clearTimeout(t); }
}

/** Giỏ hàng của Polome (window.Cart của /js/app.js nếu có, không thì đọc thẳng localStorage "cart"). */
export const PCart = {
  get() { try { return window.Cart && window.Cart.get ? window.Cart.get() : JSON.parse(localStorage.getItem('cart') || '[]'); } catch { return []; } },
  set(items) { if (window.Cart && window.Cart.set) window.Cart.set(items); else store.set('cart', items); },
  coupon() { try { return localStorage.getItem('coupon') || ''; } catch { return ''; } },
  clear() { this.set([]); try { localStorage.setItem('coupon', ''); } catch { /* bỏ qua */ } },
};

/** Thông báo nhỏ (dùng .toast của Polome nếu có). */
let toastT;
export function toast(msg, ms = 4200) {
  let t = $('.pl-toast');
  if (!t) { t = document.createElement('div'); t.className = 'pl-toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); document.body.appendChild(t); }
  t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, ms);
}

// ---------- Bảng trượt (bottom-sheet trên điện thoại, hộp giữa màn hình trên máy tính) ----------
let sheetEl = null, lastFocus = null, onCloseCb = null;
export function sheet() {
  if (!sheetEl) {
    sheetEl = document.createElement('div');
    sheetEl.className = 'pl-sheet'; sheetEl.hidden = true;
    sheetEl.innerHTML = '<div class="pl-sheet__backdrop" data-pl-close></div><div class="pl-sheet__panel" role="dialog" aria-modal="true" tabindex="-1"><div class="pl-sheet__grip" aria-hidden="true"></div><div class="pl-sheet__body"></div></div>';
    document.body.appendChild(sheetEl);
    sheetEl.addEventListener('click', (e) => { if (e.target.closest('[data-pl-close]')) closeSheet(); });
    sheetEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); closeSheet(); return; }
      if (e.key !== 'Tab') return;
      const f = $$('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])', sheetEl).filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });
  }
  return { el: sheetEl, body: $('.pl-sheet__body', sheetEl), panel: $('.pl-sheet__panel', sheetEl) };
}
export function openSheet(html, { label = '', onClose = null } = {}) {
  const s = sheet();
  if (s.el.hidden) lastFocus = document.activeElement;
  s.panel.setAttribute('aria-label', label); s.body.innerHTML = html; onCloseCb = onClose;
  s.el.hidden = false; document.documentElement.classList.add('pl-noscroll');
  requestAnimationFrame(() => { s.el.classList.add('is-open'); (s.body.querySelector('[autofocus]') || s.panel).focus(); });
  return s;
}
export function closeSheet() {
  if (!sheetEl || sheetEl.hidden) return;
  sheetEl.classList.remove('is-open'); sheetEl.hidden = true; document.documentElement.classList.remove('pl-noscroll');
  const cb = onCloseCb; onCloseCb = null; if (cb) cb();
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}

// ---------- Khối chuyển khoản VietQR ----------
let qrLib = null;
/** Tải thư viện vẽ QR (MIT) khi cần – trang không có QR không phải tải. */
export function loadQr() {
  if (window.qrcode) return Promise.resolve(window.qrcode);
  if (!qrLib) qrLib = new Promise((res, rej) => { const s = document.createElement('script'); s.src = ASSETS + 'vendor/qrcode.min.js'; s.onload = () => res(window.qrcode); s.onerror = () => { qrLib = null; rej(new Error('qr')); }; document.head.appendChild(s); });
  return qrLib;
}

/**
 * HTML khối chuyển khoản: mã QR (số tiền + nội dung điền sẵn) và các dòng sao chép được.
 * @param {object} cfg cấu hình công khai (bank, transferFormat, noteMax, hotline, shopName)
 * @param {{code:string, total:number, name?:string, note?:string}} order note có sẵn (từ máy chủ) thì dùng, không thì tự tạo
 */
export async function payBoxHTML(cfg, order) {
  const b = cfg && cfg.bank; if (!b) return '';
  const note = order.note || transferInfo({ name: order.name, code: order.code }, { format: cfg.transferFormat, max: cfg.noteMax });
  let svg = '';
  try {
    const payload = vietqrPayload({ bin: b.bin, account: b.account, amount: order.total, info: note });
    const qrcode = await loadQr(); const q = qrcode(0, 'M'); q.addData(payload); q.make();
    svg = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }).replace('<svg ', `<svg role="img" aria-label="Mã QR chuyển khoản ${esc(money(order.total))} tới ${esc(b.name)} ${esc(b.account)}" `);
  } catch { svg = ''; }
  const row = (k, v, copy, cls = '') => `<div class="pl-paybox__row"><span>${k}</span><b class="${cls}">${esc(v)}</b>${copy != null ? `<button type="button" class="pl-copy" data-pl-copy="${esc(copy)}" aria-label="Sao chép ${k.toLowerCase()}">Sao chép</button>` : ''}</div>`;
  return `<div class="pl-paybox">
    <div class="pl-paybox__qr">${svg || '<p class="pl-paybox__noqr">Chưa vẽ được mã QR – bạn chuyển khoản theo thông tin bên cạnh nhé.</p>'}<small>Mở app ngân hàng bất kỳ → Quét QR. Số tiền và nội dung đã điền sẵn.</small></div>
    <div class="pl-paybox__info">
      ${row('Ngân hàng', b.name)}
      ${row('Số tài khoản', b.account, b.account)}
      ${b.holder ? row('Chủ tài khoản', b.holder) : ''}
      ${row('Số tiền', money(order.total), String(Math.round(order.total)), 'pl-price')}
      ${row('Nội dung', note, note)}
      <p class="pl-paybox__note">Sau khi chuyển, bạn chụp màn hình giao dịch gửi${cfg.hotline ? ` Zalo <b>${esc(cfg.hotline)}</b>` : ' shop'} để được giao sớm nhất. ${esc(cfg.shopName || 'Shop')} chỉ dùng duy nhất số tài khoản này – không chuyển cho số khác.</p>
    </div></div>`;
}

/** Nút "Sao chép" trong khối chuyển khoản. */
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-pl-copy]'); if (!b) return;
  const v = b.dataset.plCopy; let ok = false;
  try { await navigator.clipboard.writeText(v); ok = true; } catch {
    const ta = document.createElement('textarea'); ta.value = v; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    try { ok = document.execCommand('copy'); } catch { ok = false; } ta.remove();
  }
  const old = b.textContent; b.textContent = ok ? 'Đã chép ✓' : 'Chép tay giúp shop'; setTimeout(() => { b.textContent = old; }, 1600);
});
