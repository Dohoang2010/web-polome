/* Bắt link giới thiệu ?ref=SĐT trên MỌI trang (như GT.batRef của shop cũ): nhớ 30 ngày trong localStorage "pl_ref",
   tự điền vào ô có name="ref" hoặc data-pl-ref (trang đăng ký, thanh toán).
   Khác hẳn link đối tác affiliate (?aff=MÃ, cookie pl_aff của gói 01) – hai thứ chạy song song, không đè nhau.
   Gắn vào layout chung:  <script src="/tich-diem/assets/bat-ma-gioi-thieu.js?v=1" data-days="30" defer></script> */
(() => {
  'use strict';
  const KEY = 'pl_ref';
  const me = document.currentScript; const days = Math.max(1, Number(me && me.dataset.days) || 30);
  const norm = (v) => { let s = String(v || '').replace(/[\s.()\-']/g, ''); if (s.startsWith('+84')) s = '0' + s.slice(3); else if (s.startsWith('84') && s.length === 11) s = '0' + s.slice(2); return s; };
  const ok = (s) => /^0(3|5|7|8|9)\d{8}$/.test(s);
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
  const api = {
    /** Mã giới thiệu đang nhớ (còn hạn) hoặc '' */
    get() { const v = read(); return v && ok(v.ma) && Date.now() - v.luc < days * 864e5 ? v.ma : ''; },
    clear() { try { localStorage.removeItem(KEY); } catch { /* chế độ riêng tư */ } },
  };
  try {
    const r = norm(new URLSearchParams(location.search).get('ref'));
    if (ok(r)) localStorage.setItem(KEY, JSON.stringify({ ma: r, luc: Date.now() }));
  } catch { /* localStorage bị chặn: bỏ qua, không ảnh hưởng web */ }
  window.PolomeRef = api;
  const fill = () => { const m = api.get(); if (!m) return; document.querySelectorAll('input[name="ref"], input[data-pl-ref]').forEach((i) => { if (!i.value) i.value = m; }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fill); else fill();
})();
