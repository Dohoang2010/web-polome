/* Gói "Địa chỉ 2 cấp + phí ship" cho Polome – script cho trang có ô select[name=province] (thanh toán, tài khoản).
   Gắn: <link rel="stylesheet" href="/loc-ship/assets/loc-ship.css?v=1">
        <script src="/loc-ship/assets/dia-chi-checkout.js?v=1" defer></script>   ← đặt TRƯỚC thẻ /js/app.js
   Việc script làm (không cần sửa HTML có sẵn):
   1. Thêm ô "Phường / Xã" ngay sau ô tỉnh, nạp 3.321 xã theo tỉnh đã chọn; ô "Địa chỉ cụ thể" chỉ còn số nhà, đường.
   2. Thêm ô ẩn addressStored = "Tỉnh|Xã|Số nhà, đường" (FormData của Polome tự gửi kèm lên /api/orders).
   3. Trang có form#checkout: thêm mục "Vận chuyển" (tiêu chuẩn / hoả tốc Hà Nội), tắt hoả tốc ở tỉnh khác.
   4. Đổi tỉnh/xã/cách giao → phát sự kiện 'polome-ship:change' để /js/app.js tính lại tiền (xem CLAUDE.md bước 4).
   5. Chặn gửi form khi đã chọn tỉnh mà chưa chọn xã. Nhớ xã đã chọn (localStorage 'ship_xa').
   Bỏ qua ô tỉnh có data-loc-ship="off". */
(function () {
  'use strict';
  var me = document.currentScript;
  var ASSETS = (me && me.src ? me.src.replace(/[^/]*$/, '') : '/loc-ship/assets/');
  var API = (me && me.dataset.api) || '/api/loc-ship';
  var money = function (n) { return (Number(n) || 0).toLocaleString('vi-VN') + '₫'; };
  var key = function (s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase().replace(/^(TP\.?|THANH PHO|TINH) /, '').trim(); };
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* chế độ riêng tư */ } },
  };
  var DIA = null, CFG = null, LAST = null;
  var forms = [];

  function el(tag, attrs, html) { var e = document.createElement(tag); for (var k in attrs || {}) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; }
  function opt(v, label, sel) { var o = document.createElement('option'); o.value = v; o.textContent = label; if (sel) o.selected = true; return o; }
  function findProv(name) { var k = key(name); return (DIA || []).find(function (p) { return key(p.t) === k; }) || null; }

  function fields(f) {
    var m = f.querySelector('input[name="shipMethod"]:checked');
    return { province: f.elements.province.value, ward: f.elements.ward ? f.elements.ward.value : '', shipMethod: m ? m.value : 'standard' };
  }
  function changed(f) {
    var a = fields(f);
    if (f._lcStored) f._lcStored.value = a.province && a.ward ? [a.province, a.ward, String((f.elements.address || {}).value || '').replace(/\|/g, ' ').trim()].join('|') : '';
    syncExpress(f);
    document.dispatchEvent(new CustomEvent('polome-ship:change', { detail: a }));
  }

  function fillWards(f, keep) {
    var w = f.elements.ward, p = findProv(f.elements.province.value);
    w.textContent = '';
    w.appendChild(opt('', p ? '– Chọn phường / xã –' : '– Chọn tỉnh trước –'));
    if (p) p.x.forEach(function (x) { w.appendChild(opt(x, x, x === keep)); });
    w.disabled = !p;
  }

  function attach(sel) {
    var f = sel.form; if (!f || f._lc || sel.dataset.locShip === 'off') return; f._lc = true;
    var lab = sel.closest('label') || sel;
    var wl = el('label', {}, 'Phường / Xã *');
    var w = el('select', { name: 'ward', required: '', autocomplete: 'address-level3' });
    wl.appendChild(w); lab.parentNode.insertBefore(wl, lab.nextSibling);
    var ad = f.elements.address; if (ad) { ad.placeholder = 'Số nhà, tên đường (không cần ghi phường, tỉnh)'; ad.addEventListener('input', function () { changed(f); }); }
    f._lcStored = el('input', { type: 'hidden', name: 'addressStored' }); f.appendChild(f._lcStored);
    var saved = store.get('ship_xa') || {};
    if (!sel.value && saved.tinh) sel.value = saved.tinh;   // Polome tự điền tỉnh từ localStorage 'ship'; đây là dự phòng
    fillWards(f, saved.tinh === sel.value ? saved.xa : '');
    sel.addEventListener('change', function () { fillWards(f, ''); clearErr(w); changed(f); });
    w.addEventListener('change', function () { clearErr(w); changed(f); });
    if (f.id === 'checkout') addShip(f);
    forms.push(f); changed(f);
  }

  function addShip(f) {
    var anchor = Array.prototype.find.call(f.querySelectorAll('h2'), function (h) { return /thanh to[aá]n/i.test(h.textContent); });
    var box = el('div', { class: 'lc-ship', role: 'radiogroup', 'aria-labelledby': 'lcShipH' });
    box.innerHTML = '<h2 id="lcShipH">Vận chuyển</h2>'
      + '<label class="lc-ship-opt"><input type="radio" name="shipMethod" value="standard" checked><span><b data-lc="stdLabel">Giao tiêu chuẩn</b><small data-lc="stdNote"></small></span><span class="lc-fee" data-lc="stdFee"></span></label>'
      + '<label class="lc-ship-opt" data-lc="exOpt"><input type="radio" name="shipMethod" value="express"><span><b data-lc="exLabel">Giao hoả tốc</b><small data-lc="exNote"></small></span><span class="lc-fee" data-lc="exFee"></span></label>'
      + '<p class="lc-ship-msg" data-lc="msg" aria-live="polite"></p>';
    if (anchor) anchor.parentNode.insertBefore(box, anchor); else (f.querySelector('.box') || f).appendChild(box);
    box.addEventListener('change', function () { changed(f); });
    f._lcShip = box; paintShip(f);
  }
  function q(f, k) { return f._lcShip && f._lcShip.querySelector('[data-lc="' + k + '"]'); }
  function paintShip(f) {
    if (!f._lcShip || !CFG) return;
    q(f, 'stdLabel').textContent = CFG.standardLabel; q(f, 'stdNote').textContent = CFG.standardNote;
    q(f, 'exLabel').textContent = CFG.express.label; q(f, 'exFee').textContent = money(CFG.express.fee);
    q(f, 'exOpt').hidden = !CFG.express.enabled;
    var s = LAST;
    q(f, 'stdFee').textContent = s && s.method === 'standard' && s.fee !== null ? (s.fee ? money(s.fee) : 'Miễn phí') : 'từ ' + money(CFG.shipFrom);
    q(f, 'msg').textContent = s && s.msg ? s.msg : (s && s.method === 'standard' && s.note && s.fee ? s.note : '');
    syncExpress(f);
  }
  function syncExpress(f) {
    if (!f._lcShip || !CFG) return;
    var prov = f.elements.province.value, ok = CFG.express.enabled && CFG.express.provinces.some(function (t) { return key(t) === key(prov); });
    var lab = q(f, 'exOpt'), inp = lab.querySelector('input');
    lab.classList.toggle('is-off', !ok); inp.disabled = !ok;
    q(f, 'exNote').textContent = ok || !prov ? CFG.express.note : 'Chưa hỗ trợ tại ' + prov;
    if (!ok && inp.checked) { inp.checked = false; f.querySelector('input[name="shipMethod"][value="standard"]').checked = true; }
  }

  function showErr(input, msg) {
    clearErr(input); input.classList.add('lc-invalid'); input.setAttribute('aria-invalid', 'true');
    var s = el('span', { class: 'lc-field-err', role: 'alert' }); s.textContent = msg; input.parentNode.appendChild(s); input.focus();
  }
  function clearErr(input) { input.classList.remove('lc-invalid'); input.removeAttribute('aria-invalid'); var s = input.parentNode.querySelector('.lc-field-err'); if (s) s.remove(); }

  // Chạy TRƯỚC handler submit của Polome (pha capture ở document)
  document.addEventListener('submit', function (e) {
    var f = e.target; if (forms.indexOf(f) < 0) return;
    var a = fields(f);
    if (a.province && !a.ward) { e.preventDefault(); e.stopImmediatePropagation(); showErr(f.elements.ward, 'Vui lòng chọn phường / xã'); return; }
    if (a.province && a.ward) store.set('ship_xa', { tinh: a.province, xa: a.ward });
  }, true);

  // API cho /js/app.js của Polome (xem CLAUDE.md bước 4)
  window.PolomeShip = {
    /** Trường gửi kèm POST /api/quote. Trang giỏ hàng (không có form) dùng tỉnh đã lưu ở localStorage 'ship'. */
    quoteFields: function () {
      if (forms[0]) return fields(forms[0]);
      var s = store.get('ship') || {}, x = store.get('ship_xa') || {};
      return { province: s.province || '', ward: x.tinh === s.province ? x.xa || '' : '', shipMethod: 'standard' };
    },
    /** Gọi sau mỗi lần /api/quote trả về (q.ship): cập nhật phí ở mục Vận chuyển. */
    setQuote: function (s) { LAST = s || null; forms.forEach(paintShip); },
  };

  var sels = document.querySelectorAll('form select[name="province"]');
  if (!sels.length) return;
  Promise.all([
    fetch(ASSETS + 'dia-chi.json?v=1').then(function (r) { return r.json(); }),
    fetch(API + '/config').then(function (r) { return r.json(); }).catch(function () { return null; }),
  ]).then(function (res) {
    DIA = res[0]; CFG = res[1] && res[1].ok ? res[1] : null;
    Array.prototype.forEach.call(sels, attach);
  }).catch(function () { /* không tải được danh mục: form vẫn dùng được như cũ, máy chủ sẽ báo thiếu xã */ });
})();
