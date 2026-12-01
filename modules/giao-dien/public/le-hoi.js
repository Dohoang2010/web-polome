/* GIAO DIỆN NGÀY LỄ – lớp trang trí trên trình duyệt (chuyển từ HCK js/le-hoi.js khoiDong).
   - Hỏi máy chủ /api/giao-dien/le-hoi chiến dịch nào đang chạy (máy chủ tính lịch âm/dương theo giờ VN).
   - Chỉ THÊM lớp trang trí: dải chào mừng đầu trang, màu --le-*, hiệu ứng rơi nhẹ. Không sửa giá, giỏ hàng, nút mua,
     không chặn bấm (hiệu ứng có pointer-events: none).
   - Tắt hiệu ứng khi người dùng chọn giảm chuyển động, máy yếu, tiết kiệm dữ liệu; ít hạt trên điện thoại.
   - Tới mốc bắt đầu / kết thúc thì tự đổi, không cần tải lại trang. */
(function () {
  'use strict';
  var w = window, doc = document, hen = 0, hieuUngEl = null, lanDau = true;
  var SEARCH = new URLSearchParams(w.location.search);

  function go() {
    var r = doc.documentElement;
    r.classList.remove('le-on');
    Array.prototype.slice.call(r.classList).forEach(function (c) { if (c.indexOf('le--') === 0) r.classList.remove(c); });
    Array.prototype.forEach.call(doc.querySelectorAll('.le-dai,.le-hoa'), function (x) { x.remove(); });
    hieuUngEl = null;
  }

  function apHieuUng(cd) {
    var giam = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var nav = w.navigator || {};
    var yeu = (nav.deviceMemory && nav.deviceMemory <= 2) || (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) || (nav.connection && nav.connection.saveData);
    if (!cd.hieuUng || !cd.hat || !cd.hat.length || giam || yeu) return;
    var nho = w.innerWidth < 768, trangChu = w.location.pathname === '/';
    var nhe = cd.hieuUng === 'sao-vang' || cd.hieuUng === 'am-ap';              // ngày lễ trang trọng: rất nhẹ
    var so = cd.hieuUng === 'tuyet' ? (nho ? 7 : 12) : nhe ? (nho ? 3 : 6) : (nho ? 4 : 8);
    var el = doc.createElement('div');
    el.className = 'le-hoa le-hoa--' + cd.hieuUng.replace(/[^a-z0-9-]/g, '');
    el.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < so; i++) {
      var c = doc.createElement('i');
      c.textContent = cd.hat[i % cd.hat.length];
      c.style.cssText = 'left:' + ((i + Math.random()) * 100 / so) + '%;font-size:' + ((cd.hieuUng === 'tuyet' ? 9 : 13) + Math.random() * 11) + 'px;animation-duration:' +
        ((nhe ? 26 : 18) + Math.random() * 12) + 's,' + (5 + Math.random() * 3) + 's;animation-delay:' + (-Math.random() * 26) + 's,0s;animation-iteration-count:' + (trangChu ? 'infinite' : '2') + ',infinite';
      el.appendChild(c);
    }
    hieuUngEl = el;
    setTimeout(function () { if (hieuUngEl === el) doc.body.appendChild(el); }, lanDau ? 2500 : 0);   // lần đầu: chờ trang hiện xong
    lanDau = false;
    if (!trangChu || !cd.dai) setTimeout(function () { if (hieuUngEl === el) { el.remove(); hieuUngEl = null; } }, 60000);
  }

  function apDai(cd) {
    var KD = 'pl_le_dai_' + cd.id + '_' + (cd.nam || '');
    var daDong = false; try { daDong = w.sessionStorage.getItem(KD) === '1'; } catch (e) { /* chế độ riêng tư */ }
    if (!cd.dai || daDong) return false;
    var d = doc.createElement('div'); d.className = 'le-dai'; d.setAttribute('role', 'note');
    var trong = doc.createElement(cd.link ? 'a' : 'div'); trong.className = 'le-dai__in';
    if (cd.link) trong.href = cd.link;
    var st = String(cd.sticker || '');
    if (st && String(cd.dai).indexOf(st) !== 0) { var s = doc.createElement('span'); s.className = 'le-dai__st'; s.setAttribute('aria-hidden', 'true'); s.textContent = st; trong.appendChild(s); }
    var chu = doc.createElement('span'); chu.textContent = cd.dai; trong.appendChild(chu);
    if (cd.link && cd.nut) { var b = doc.createElement('b'); b.textContent = cd.nut + ' →'; trong.appendChild(b); }
    var dong = doc.createElement('button'); dong.type = 'button'; dong.setAttribute('aria-label', 'Đóng lời chào và tắt hiệu ứng'); dong.textContent = '×';
    dong.addEventListener('click', function () {
      d.remove(); if (hieuUngEl) { hieuUngEl.remove(); hieuUngEl = null; }
      try { w.sessionStorage.setItem(KD, '1'); } catch (e) { /* */ }
    });
    d.appendChild(trong); d.appendChild(dong);
    var xemThu = doc.body.querySelector(':scope > [role="status"]');          // dải "BẢN XEM THỬ" của máy chủ (nếu có) giữ trên cùng
    if (xemThu) xemThu.after(d); else doc.body.prepend(d);
    return true;
  }

  function ap(r) {
    clearTimeout(hen); go();
    if (r && r.moc && r.moc - Date.now() < 2 * 864e5) hen = setTimeout(tai, Math.max(1000, r.moc - Date.now() + 500));   // tới mốc thì tự đổi
    var cd = r && r.cd; if (!cd) return;
    var root = doc.documentElement;
    root.classList.add('le-on', 'le--' + String(cd.chuDe || '').replace(/[^a-z0-9-]/g, ''));
    root.style.setProperty('--le-1', cd.m1); root.style.setProperty('--le-2', cd.m2);
    root.style.setProperty('--le-chu', cd.chu); root.style.setProperty('--le-nen', cd.nen || cd.m1);
    var coDai = apDai(cd);
    if (coDai || !cd.dai) apHieuUng(cd);
  }

  function tai() {
    var q = new URLSearchParams({ path: w.location.pathname });
    ['nhap', 'xem', 'le', 'le_ngay'].forEach(function (k) { if (SEARCH.get(k)) q.set(k, SEARCH.get(k)); });
    fetch('/api/giao-dien/le-hoi?' + q.toString(), { credentials: 'same-origin' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(ap)
      .catch(function () { /* lỗi mạng: giữ giao diện mặc định */ });
  }

  doc.addEventListener('visibilitychange', function () { if (hieuUngEl) hieuUngEl.classList.toggle('is-dung', doc.hidden); });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', tai); else tai();
  w.PolomeLeHoi = { taiLai: tai };
})();
