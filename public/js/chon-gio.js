/* Bảng chọn ngày giờ dùng chung cho MỌI trang quản trị: lịch bên trái, cột giờ : phút bên phải, nút Xác nhận.
 * Tự thay các ô <input type="datetime-local | time | date">, kể cả ô được vẽ ra sau. Ô gốc vẫn còn (ẩn đi) và giữ nguyên
 * dạng giá trị 'YYYY-MM-DDTHH:mm' / 'HH:mm' / 'YYYY-MM-DD', nên code đọc và lưu của từng trang không phải đổi.
 * Muốn giữ ô mặc định của trình duyệt: thêm thuộc tính data-o-goc. */
(() => {
  'use strict';
  if (window.ChonGio) return;
  const LOAI = 'input[type="datetime-local"]:not([data-o-goc]), input[type="time"]:not([data-o-goc]), input[type="date"]:not([data-o-goc])';
  const CAO = 32; // chiều cao 1 số trong cột giờ
  const p2 = (n) => String(n).padStart(2, '0');
  const goc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

  const css = document.createElement('style');
  css.textContent = `
  input.cg-an{display:none!important}
  button.cg-nut{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;gap:8px;min-height:40px;padding:7px 12px;border:1px solid #D5D9E3;border-radius:8px;background:#fff;color:#1F2430;font:inherit;font-weight:500;white-space:nowrap;cursor:pointer;vertical-align:middle}
  button.cg-nut.cg-rong{display:flex;width:100%}
  button.cg-nut:hover,button.cg-nut[aria-expanded="true"]{border-color:#BE4623}
  button.cg-nut:focus-visible,.cg button:focus-visible,.cg-cot:focus-visible{outline:3px solid #1F2430;outline-offset:1px}
  button.cg-nut:disabled{opacity:.55;cursor:default}
  button.cg-nut svg{flex:none;width:16px;height:16px;color:#646B7A}
  button.cg-nut .cg-trong{color:#646B7A;font-weight:400}
  .cg{position:fixed;inset:auto;margin:0;padding:0;border:0;border-radius:8px;background:#fff;color:#1F2430;box-shadow:0 8px 30px rgba(20,22,30,.24);font:400 14px/1.3 'Montserrat',system-ui,sans-serif;overflow:hidden;user-select:none}
  .cg *{box-sizing:border-box}
  .cg button{all:unset;box-sizing:border-box;cursor:pointer;text-align:center}
  .cg-than{display:flex}
  .cg-lich{padding:0 12px 10px}
  .cg-dau{display:flex;align-items:center;height:48px;margin:0 -12px 6px;padding:0 8px;border-bottom:1px solid #E3E6EE}
  .cg-dau b{flex:1;text-align:center;font-weight:600;font-size:15px}
  .cg-dau button{width:32px;height:36px;font-size:20px;line-height:34px;color:#646B7A;border-radius:6px}
  .cg-dau button:hover,.cg-ngay button:hover{background:#FDEDE7}
  .cg-thu,.cg-ngay{display:grid;grid-template-columns:repeat(7,36px)}
  .cg-thu span{height:32px;line-height:32px;text-align:center;font-size:12.5px;color:#4B5263}
  .cg-ngay button{width:36px;height:36px;line-height:36px;border-radius:6px;font-variant-numeric:tabular-nums}
  .cg-ngay .cg-khac{color:#9AA0AE}
  .cg-ngay .cg-nay{box-shadow:inset 0 0 0 1px #BE4623;color:#BE4623;font-weight:600}
  .cg-ngay .cg-chon,.cg-ngay .cg-chon:hover{background:#BE4623;color:#fff;font-weight:700}
  .cg-gio{position:relative;display:flex;padding:0 10px;border-left:1px solid #E3E6EE}
  .cg-gio:first-child{border-left:0;margin:0 auto}
  .cg-gio::before{content:':';position:absolute;left:0;right:0;top:50%;height:${CAO}px;margin-top:-${CAO / 2}px;line-height:${CAO}px;border:solid #E3E6EE;border-width:1px 0;text-align:center;color:#BE4623;font-weight:700;pointer-events:none}
  .cg-o{display:flex;flex-direction:column;width:44px;justify-content:center}
  .cg-o>button{height:28px;line-height:28px;font-size:10px;color:#646B7A}
  .cg-cot{height:${CAO * 7}px;overflow-y:auto;scroll-snap-type:y mandatory;scrollbar-width:none;overscroll-behavior:contain;border-radius:6px;-webkit-mask-image:linear-gradient(transparent,#000 30%,#000 70%,transparent);mask-image:linear-gradient(transparent,#000 30%,#000 70%,transparent)}
  .cg-cot::-webkit-scrollbar{display:none}
  .cg-cot div{padding:${CAO * 3}px 0}
  .cg-cot span{display:block;height:${CAO}px;line-height:${CAO}px;text-align:center;scroll-snap-align:center;cursor:pointer;color:#4B5263;font-variant-numeric:tabular-nums}
  .cg-cot span.cg-chon{color:#BE4623;font-weight:700}
  .cg-cuoi{display:flex;align-items:center;gap:8px;padding:10px 12px;border-top:1px solid #E3E6EE}
  .cg-cuoi i{flex:1}
  .cg-cuoi button{height:36px;line-height:36px;padding:0 12px;border-radius:6px;font-weight:600;font-size:13.5px;color:#4B5263}
  .cg-cuoi button:hover{background:#F5F6FA}
  .cg-cuoi .cg-ok,.cg-cuoi .cg-ok:hover{background:#BE4623;color:#fff;padding:0 16px}
  @media(max-width:400px){.cg-lich{padding:0 6px 8px}.cg-dau{margin:0 -6px 4px;padding:0 2px}.cg-thu,.cg-ngay{grid-template-columns:repeat(7,32px)}.cg-ngay button{width:32px}.cg-dau button{width:28px}.cg-gio{padding:0 4px}.cg-o{width:36px}}`;
  document.head.append(css);

  const LICH = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><rect x="1.7" y="2.7" width="12.6" height="11.6" rx="1.5"/><path d="M1.7 6.2h12.6M5 1v3M11 1v3"/></svg>';
  const DONGHO = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><circle cx="8" cy="8" r="6.3"/><path d="M8 4.3V8l2.6 1.6"/></svg>';
  /** Bây giờ theo giờ Việt Nam. */
  const bayGio = () => { const d = new Date(Date.now() + 7 * 3600e3); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), h: d.getUTCHours(), i: d.getUTCMinutes() }; };
  const doc = (v) => {
    const n = /(\d{4})-(\d\d)-(\d\d)/.exec(v), g = /(\d\d):(\d\d)/.exec(v);
    return n || g ? { ...bayGio(), ...(n && { y: +n[1], m: +n[2] - 1, d: +n[3] }), ...(g && { h: +g[1], i: +g[2] }) } : null;
  };
  const chuNgay = (t) => `${p2(t.d)}-${p2(t.m + 1)}-${t.y}`, chuGio = (t) => `${p2(t.h)}:${p2(t.i)}`;

  function hien(o) {
    const nut = o.nextElementSibling; if (!nut || !nut.classList.contains('cg-nut')) return;
    const t = doc(goc.get.call(o)), loai = o.type;
    const chu = !t ? { time: 'Chọn giờ', date: 'Chọn ngày' }[loai] || 'Chọn ngày giờ' : loai === 'time' ? chuGio(t) : loai === 'date' ? chuNgay(t) : `${chuGio(t)} ${chuNgay(t)}`;
    nut.innerHTML = `${loai === 'time' ? DONGHO : LICH}<span class="${t ? '' : 'cg-trong'}">${chu}</span>`;
    nut.disabled = o.disabled;
    const ten = (o.getAttribute('aria-label') || (o.labels && o.labels[0] && [...o.labels[0].childNodes].find((x) => x.nodeType === 3 && x.data.trim()) || {}).data || '').trim();
    nut.setAttribute('aria-label', (ten ? ten + ': ' : '') + chu);
  }

  function thay(o) {
    if (o.classList.contains('cg-an')) return;
    const st = getComputedStyle(o), rong = o.offsetWidth, cha = o.parentElement, stCha = getComputedStyle(cha);
    const trong = cha.clientWidth - parseFloat(stCha.paddingLeft) - parseFloat(stCha.paddingRight);
    const nut = document.createElement('button');
    nut.type = 'button'; nut.className = 'cg-nut'; nut.setAttribute('aria-haspopup', 'dialog'); nut.setAttribute('aria-expanded', 'false');
    if (rong ? rong >= trong - 4 : o.type === 'datetime-local') nut.classList.add('cg-rong');
    nut.style.marginTop = st.marginTop;
    o.classList.add('cg-an'); o.after(nut);
    // trang tự gán o.value = '…' thì chữ trên nút cũng đổi theo
    Object.defineProperty(o, 'value', { configurable: true, get() { return goc.get.call(o); }, set(v) { goc.set.call(o, v); hien(o); } });
    o.addEventListener('change', () => hien(o));
    if (o.form) o.form.addEventListener('reset', () => setTimeout(() => hien(o)));
    nut.addEventListener('click', (e) => { e.preventDefault(); if (mo && mo.o === o) dong(); else moBang(o, nut); });
    hien(o);
  }

  let mo = null;
  function dong(veNut) {
    if (!mo) return; const { bang, nut } = mo; mo = null;
    bang.remove(); nut.setAttribute('aria-expanded', 'false'); if (veNut) nut.focus();
  }

  /** Đặt bảng dưới ô; không đủ chỗ thì lên trên; vẫn không đủ thì kéo vào phần màn hình đang thấy (kể cả khi trang nằm trong khung quản trị). */
  function datCho() {
    if (!mo) return; const { bang, nut } = mo, r = nut.getBoundingClientRect(), w = bang.offsetWidth, h = bang.offsetHeight;
    if (!nut.isConnected) return dong();
    let tren = 8, duoi = innerHeight - 8;
    try { const f = window.frameElement; if (f) { const k = f.getBoundingClientRect(); tren = Math.max(8, 66 - k.top); duoi = Math.min(k.height, parent.innerHeight - k.top) - 8; } } catch { /* khung khác nguồn */ }
    let y = r.bottom + 6; if (y + h > duoi) y = r.top - 6 - h >= tren ? r.top - 6 - h : Math.max(tren, duoi - h);
    bang.style.top = y + 'px'; bang.style.left = Math.max(8, Math.min(r.left, document.documentElement.clientWidth - w - 8)) + 'px';
  }

  function moBang(o, nut) {
    dong();
    const coNgay = o.type !== 'time', coGio = o.type !== 'date';
    const t = doc(o.value) || bayGio(), nay = bayGio(); let xem = { y: t.y, m: t.m };
    const bang = document.createElement('div');
    bang.className = 'cg'; bang.setAttribute('role', 'dialog'); bang.setAttribute('aria-label', 'Chọn ' + (coNgay ? 'ngày' : '') + (coNgay && coGio ? ' ' : '') + (coGio ? 'giờ' : ''));
    const cot = (k, n, ten) => `<div class="cg-o"><button type="button" data-buoc="${k}:-1" aria-label="${ten} trước" tabindex="-1">▲</button><div class="cg-cot" data-cot="${k}" tabindex="0" role="spinbutton" aria-label="${ten}" aria-valuemin="0" aria-valuemax="${n - 1}"><div>${Array.from({ length: n }, (_, i) => `<span>${p2(i)}</span>`).join('')}</div></div><button type="button" data-buoc="${k}:1" aria-label="${ten} sau" tabindex="-1">▼</button></div>`;
    bang.innerHTML = `<div class="cg-than">${coNgay ? `<div class="cg-lich"><div class="cg-dau"><button type="button" data-thang="-12" aria-label="Năm trước">«</button><button type="button" data-thang="-1" aria-label="Tháng trước">‹</button><b aria-live="polite"></b><button type="button" data-thang="1" aria-label="Tháng sau">›</button><button type="button" data-thang="12" aria-label="Năm sau">»</button></div>
      <div class="cg-thu">${['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'].map((x) => `<span>${x}</span>`).join('')}</div><div class="cg-ngay"></div></div>` : ''}${coGio ? `<div class="cg-gio">${cot('h', 24, 'Giờ')}${cot('i', 60, 'Phút')}</div>` : ''}</div>
      <div class="cg-cuoi">${o.required ? '' : '<button type="button" data-xoa>Để trống</button>'}<i></i><button type="button" class="cg-ok">Xác nhận</button></div>`;

    const veLich = () => {
      if (!coNgay) return;
      bang.querySelector('.cg-dau b').textContent = `Tháng ${xem.m + 1} ${xem.y}`;
      const dau = 1 - new Date(Date.UTC(xem.y, xem.m, 1)).getUTCDay();
      bang.querySelector('.cg-ngay').innerHTML = Array.from({ length: 42 }, (_, i) => {
        const d = new Date(Date.UTC(xem.y, xem.m, dau + i)), y = d.getUTCFullYear(), m = d.getUTCMonth(), n = d.getUTCDate();
        const chon = y === t.y && m === t.m && n === t.d;
        return `<button type="button" data-ngay="${y}-${m}-${n}" aria-label="${n}/${m + 1}/${y}"${chon ? ' aria-pressed="true"' : ''} class="${m !== xem.m ? 'cg-khac ' : ''}${y === nay.y && m === nay.m && n === nay.d ? 'cg-nay ' : ''}${chon ? 'cg-chon' : ''}">${n}</button>`;
      }).join('');
    };
    const cotDOM = (k) => bang.querySelector(`[data-cot="${k}"]`);
    const danh = (k) => { const c = cotDOM(k), cu = c.querySelector('.cg-chon'); if (cu) cu.classList.remove('cg-chon'); c.querySelectorAll('span')[t[k]].classList.add('cg-chon'); c.setAttribute('aria-valuenow', t[k]); c.setAttribute('aria-valuetext', p2(t[k])); };
    const datSo = (k, v) => { const n = k === 'h' ? 24 : 60; t[k] = (v + n) % n; danh(k); cotDOM(k).scrollTop = t[k] * CAO; };
    const xong = (v) => { goc.set.call(o, v); hien(o); dong(true); o.dispatchEvent(new Event('input', { bubbles: true })); o.dispatchEvent(new Event('change', { bubbles: true })); };
    const docCot = (k) => { const v = Math.max(0, Math.min(k === 'h' ? 23 : 59, Math.round(cotDOM(k).scrollTop / CAO))); if (v !== t[k]) { t[k] = v; danh(k); } };
    const xacNhan = () => { if (coGio) ['h', 'i'].forEach(docCot); // vuốt xong bấm ngay: lấy đúng số đang nằm giữa
      const ng = `${t.y}-${p2(t.m + 1)}-${p2(t.d)}`; xong(o.type === 'time' ? chuGio(t) : o.type === 'date' ? ng : `${ng}T${chuGio(t)}`); };

    bang.addEventListener('click', (e) => {
      e.stopPropagation(); // đừng để bộ bắt sự kiện của trang bên dưới hiểu nhầm
      const b = e.target.closest('button'), so = e.target.closest('.cg-cot span');
      if (so) { const c = so.closest('.cg-cot'); return datSo(c.dataset.cot, Number(so.textContent)); }
      if (!b) return;
      if (b.dataset.thang) { const d = new Date(Date.UTC(xem.y, xem.m + Number(b.dataset.thang), 1)); xem = { y: d.getUTCFullYear(), m: d.getUTCMonth() }; veLich(); }
      else if (b.dataset.ngay) { [t.y, t.m, t.d] = b.dataset.ngay.split('-').map(Number); xem = { y: t.y, m: t.m }; veLich(); const c = bang.querySelector('.cg-ngay .cg-chon'); if (c) c.focus(); }
      else if (b.dataset.buoc) { const [k, d] = b.dataset.buoc.split(':'); datSo(k, t[k] + Number(d)); }
      else if ('xoa' in b.dataset) xong('');
      else if (b.classList.contains('cg-ok')) xacNhan();
    });
    bang.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); return dong(true); }
      const c = e.target.closest('.cg-cot'); if (!c) return; const k = c.dataset.cot;
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); datSo(k, t[k] + (e.key === 'ArrowUp' ? -1 : 1)); }
      else if (e.key === 'Enter') { e.preventDefault(); xacNhan(); }
      else if (/^\d$/.test(e.key)) { // gõ thẳng số: 1 rồi 4 = 14
        const v = Number((e.timeStamp - (c.luc || -9e9) < 1500 ? c.go : '') + e.key); c.go = v < (k === 'h' ? 24 : 60) ? String(v) : e.key; c.luc = e.timeStamp; datSo(k, Number(c.go)); }
    });

    // popover: nổi trên mọi thứ, không bị khung hay hộp thoại cắt
    (nut.closest('dialog') || document.body).append(bang);
    if (bang.showPopover) { bang.popover = 'manual'; bang.showPopover(); } else bang.style.zIndex = 9999;
    mo = { o, nut, bang }; nut.setAttribute('aria-expanded', 'true');
    veLich(); datCho();
    if (coGio) ['h', 'i'].forEach((k) => {
      datSo(k, t[k]); const c = cotDOM(k);
      c.addEventListener('wheel', (e) => { e.preventDefault(); if (e.timeStamp - (c.lan || 0) > 45) { c.lan = e.timeStamp; datSo(k, t[k] + Math.sign(e.deltaY)); } }, { passive: false });
      c.addEventListener('scroll', () => docCot(k)); // vuốt trên điện thoại
    });
    (bang.querySelector('.cg-ngay .cg-chon') || cotDOM('h')).focus({ preventScroll: true });
  }

  const ngoai = (e) => { if (mo && !mo.bang.contains(e.target) && !mo.nut.contains(e.target)) dong(); };
  document.addEventListener('pointerdown', ngoai, true);
  try { if (window.frameElement) { parent.document.addEventListener('pointerdown', () => dong(), true); parent.addEventListener('scroll', datCho, { passive: true }); } } catch { /* khung khác nguồn */ }
  window.addEventListener('scroll', datCho, { passive: true, capture: true }); window.addEventListener('resize', datCho);

  const quet = (el) => { if (el.nodeType !== 1) return; if (el.matches(LOAI)) thay(el); else el.querySelectorAll(LOAI).forEach(thay); };
  const chay = () => { quet(document.body); new MutationObserver((ds) => { ds.forEach((x) => x.addedNodes.forEach((n) => n.isConnected && quet(n))); if (mo && !mo.nut.isConnected) dong(); }).observe(document.body, { childList: true, subtree: true }); };
  window.ChonGio = { quet };
  if (document.body) chay(); else document.addEventListener('DOMContentLoaded', chay);
})();
