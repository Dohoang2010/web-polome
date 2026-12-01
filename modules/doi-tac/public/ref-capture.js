/* Polome – ghi nhận link đối tác. Gắn vào MỌI trang bán hàng (trước </body>):
     <script src="/doi-tac/assets/ref-capture.js?v=1" defer></script>
   Việc nó làm (giống hệ thống cũ):
   1. Trang mở bằng ?aff=MÃ → xin máy chủ 1 mã lượt bấm. Máy chủ đặt cookie pl_aff (HttpOnly, hạn = số ngày ghi nhận),
      nên POST /api/orders của Polome tự mang cookie theo – không phải sửa /js/app.js.
      Tải lại trang trong 60 giây không đếm thêm lượt. Bấm link đối tác khác thì ghi đè (tính người sau cùng).
   2. Khách gõ SĐT ở bất kỳ ô nào (thanh toán, tra cứu đơn, đăng nhập, đăng ký) → nối SĐT với lượt bấm,
      để khách đặt ở máy khác trong hạn vẫn tính cho đối tác.
   Không lưu gì nhạy cảm trên máy khách; lỗi mạng thì bỏ qua, không ảnh hưởng mua hàng. */
(function () {
  'use strict';
  var API = '/api/doi-tac';
  var KEY = 'pl_aff', KEY_VID = 'pl_vid', KEY_LINKED = 'pl_aff_noi';
  var get = function (k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  var set = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* chế độ ẩn danh */ } };
  var post = function (path, body) {
    return fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin', keepalive: true })
      .then(function (r) { return r.json(); });
  };
  function vid() { var v = get(KEY_VID, ''); if (!v) { v = Math.random().toString(36).slice(2) + Date.now().toString(36); set(KEY_VID, v); } return v; }
  function current() { var v = get(KEY, null); return v && v.clickId && Date.now() - v.at < (v.days || 7) * 864e5 ? v : null; }

  // 1. Lượt bấm
  var code = '';
  try { code = String(new URLSearchParams(location.search).get('aff') || ''); } catch (e) { code = ''; }
  code = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
  if (code) {
    var old = get(KEY, null);
    if (!(old && old.code === code && Date.now() - old.at < 60e3)) {
      var page = (location.pathname + location.search.replace(/([?&])aff=[^&]*&?/, '$1').replace(/[?&]$/, '')).slice(0, 120);
      post('/click', { code: code, vid: vid(), page: page, device: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop' })
        .then(function (r) { if (r && r.ok) { set(KEY, { code: r.code, clickId: r.clickId, at: Date.now(), days: r.days || 7 }); set(KEY_LINKED, []); } })
        .catch(function () { /* bỏ qua */ });
    }
  }

  // 2. Nối SĐT với lượt bấm
  function normPhone(s) { var d = String(s || '').replace(/\D/g, ''); if (d.indexOf('84') === 0 && d.length === 11) d = '0' + d.slice(2); return d; }
  document.addEventListener('change', function (e) {
    var el = e.target; if (!el || !el.matches || !el.matches('input[name=phone], input[name=sdt], input[type=tel]')) return;
    var v = current(); var p = normPhone(el.value); if (!v || !/^0\d{9}$/.test(p)) return;
    var done = get(KEY_LINKED, []) || []; var k = v.clickId + ':' + p; if (done.indexOf(k) > -1) return;
    set(KEY_LINKED, done.concat([k]).slice(-10));
    post('/link-phone', { clickId: v.clickId, phone: p }).catch(function () { /* bỏ qua */ });
  }, true);

  // Cho dev Polome dùng nếu muốn gửi kèm mã lượt bấm trong body đơn (không bắt buộc – cookie đã đủ)
  window.PolomeAff = { current: current };
})();
