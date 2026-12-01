/* Phần chung của 4 trang khách (điểm danh, ví voucher, giới thiệu, ví điểm): gọi API, định dạng, thông báo, khung chưa đăng nhập.
   Máy chủ quyết định mọi con số; trang chỉ hiển thị. */
(() => {
  'use strict';
  const API = '/api/tich-diem';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => (Math.round(Number(n)) || 0).toLocaleString('vi-VN') + 'đ';
  const num = (n) => (Math.round(Number(n)) || 0).toLocaleString('vi-VN');
  const p2 = (n) => String(n).padStart(2, '0');
  /** ngày giờ theo giờ Việt Nam từ mốc ms */
  const vnDate = (t) => { if (!t) return ''; const d = new Date(Number(t) + 7 * 3600e3); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`; };
  const vnDateTime = (t) => { if (!t) return ''; const d = new Date(Number(t) + 7 * 3600e3); return `${vnDate(t)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };

  async function api(path, body) {
    const opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin' };
    try { const r = await fetch(API + path, opt); const j = await r.json().catch(() => ({})); return { status: r.status, ...(j && typeof j === 'object' ? j : {}), ok: !!(j && j.ok) }; }
    catch { return { ok: false, status: 0, msg: 'Không kết nối được máy chủ, bạn kiểm tra mạng rồi thử lại nhé.' }; }
  }
  let tt;
  function toast(msg, err) {
    let t = $('#tdToast'); if (!t) { t = document.createElement('div'); t.id = 'tdToast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.className = 'td-toast' + (err ? ' td-toast--err' : ''); t.textContent = msg; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 3500);
  }
  /** Khung "cần đăng nhập": về /dang-nhap?back=<trang hiện tại> (Polome dùng tham số back=). */
  const loginBox = (title, sub) => `<div class="td-card td-empty"><b>${esc(title)}</b><p>${esc(sub)}</p>
    <div class="td-btns" style="justify-content:center"><a class="td-btn" href="/dang-nhap?back=${encodeURIComponent(location.pathname + location.search)}">Đăng nhập</a>
    <a class="td-btn td-btn--ghost" href="/dang-ky?back=${encodeURIComponent(location.pathname)}">Tạo tài khoản</a></div></div>`;
  const errorBox = (msg) => `<div class="td-card td-empty"><b>Chưa tải được dữ liệu</b><p>${esc(msg || 'Bạn thử tải lại trang nhé.')}</p><button class="td-btn td-btn--ghost" type="button" onclick="location.reload()">Tải lại</button></div>`;
  async function copy(text, btn) {
    try { await navigator.clipboard.writeText(text); } catch { const i = document.createElement('textarea'); i.value = text; document.body.appendChild(i); i.select(); try { document.execCommand('copy'); } catch { /* bỏ qua */ } i.remove(); }
    if (btn) { const o = btn.textContent; btn.textContent = 'Đã chép'; setTimeout(() => { btn.textContent = o; }, 1500); }
  }
  /** Thể lệ: thay {diem}, {ngayDoi}, {m10}, {m20}, {m30}, {donToiThieu}, {hanNgay} bằng giá trị cấu hình. */
  function rules(cfg) {
    const v = { diem: num(cfg.diemNgay), ngayDoi: money(cfg.ngayDoi), m10: money(cfg.m10), m20: money(cfg.m20), m30: money(cfg.m30), donToiThieu: money(cfg.donToiThieu), hanNgay: num(cfg.hanNgay) };
    return String(cfg.theLe || '').split('\n').filter((x) => x.trim()).map((x) => `<li>${esc(x.replace(/\{(\w+)\}/g, (m, k) => (v[k] != null ? v[k] : m)))}</li>`).join('');
  }
  window.TD = { $, esc, money, num, vnDate, vnDateTime, api, toast, loginBox, errorBox, copy, rules };
})();
