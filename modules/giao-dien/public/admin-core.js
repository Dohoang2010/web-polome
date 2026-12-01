/* Trang quản trị /admin/giao-dien – phần chung: gọi API, thanh bản nháp, khung xem trước (port HCK preview.js), chuyển tab.
   Mỗi tab (admin-theme.js, admin-le-hoi.js, admin-phien-ban.js) đăng ký vào GD.tabs. */
(function () {
  'use strict';
  var A = '/api/giao-dien/admin';
  var GD = window.GD = { tabs: {}, keys: {}, me: null, info: null, tab: '' };
  var $ = GD.$ = function (s, el) { return (el || document).querySelector(s); };
  GD.$$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  GD.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  GD.time = function (ms) { return ms ? new Date(ms).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour12: false }) : '—'; };

  GD.api = function (path, body) {
    var o = { credentials: 'same-origin', headers: {} };
    if (body !== undefined) { o.method = 'POST'; o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(A + path, o).then(function (r) {
      return r.json().catch(function () { return { ok: false, msg: 'Lỗi ' + r.status }; }).then(function (j) {
        if (r.status === 403) { GD.toast(j.msg || 'Không có quyền', 'err'); }
        if (!r.ok || j.ok === false) { var e = new Error(j.msg || 'Lỗi ' + r.status); e.data = j; throw e; }
        return j;
      });
    });
  };
  var tt = 0;
  GD.toast = function (msg, kind) { var t = $('#toast'); t.textContent = msg; t.className = 'toast is-on' + (kind ? ' toast--' + kind : ''); clearTimeout(tt); tt = setTimeout(function () { t.className = 'toast'; }, 3500); };

  /* ---------- Dữ liệu từng khoá cấu hình: tải, sửa, tự lưu nháp ---------- */
  GD.load = function (key) {
    return GD.api('/cai-dat/' + key).then(function (r) { GD.keys[key] = r; return r; });
  };
  GD.perm = function (key, p) { var k = (GD.me.keys || []).filter(function (x) { return x.key === key; })[0]; return !!(k && k[p]); };
  var henLuu = {};
  /** Gọi sau mỗi lần sửa GD.keys[key].data: 0,7 giây sau tự lưu bản nháp rồi tải lại khung xem trước. */
  GD.changed = function (key, after) {
    if (!GD.perm(key, 'edit')) { GD.toast('Bạn chỉ có quyền xem', 'err'); return; }
    setDraftSt('Đang lưu nháp…');
    clearTimeout(henLuu[key]);
    henLuu[key] = setTimeout(function () {
      GD.api('/cai-dat/' + key + '/nhap', { data: GD.keys[key].data }).then(function (r) {
        return GD.load(key).then(function () { drawDraftBar(); GD.reloadPreview(); if (after) after(r); });
      }).catch(function (e) { setDraftSt('Chưa lưu: ' + e.message); GD.toast(e.message, 'err'); });
    }, 700);
  };

  /* ---------- Thanh bản nháp ---------- */
  function setDraftSt(t) { $('#draftSt').textContent = t; }
  function curKey() { var t = GD.tabs[GD.tab]; return t && t.key; }
  function drawDraftBar() {
    var key = curKey(), bar = $('#draftbar'), k = GD.keys[key];
    bar.hidden = !key || !k; if (bar.hidden) { $('#warn').hidden = true; return; }
    var p = k.published.version ? 'Đang chạy: phiên bản #' + k.published.version + ' (' + GD.time(k.published.at) + ')' : 'Đang chạy: mặc định';
    setDraftSt(k.hasDraft ? 'Bản nháp: ' + k.changes + ' thay đổi chưa xuất bản' + (k.draft.restoredFrom ? ' (khôi phục từ #' + k.draft.restoredFrom + ')' : '') + ' · lưu ' + GD.time(k.draft.at) + '. ' + p : 'Không có bản nháp. ' + p);
    $('#btnBoNhap').disabled = !k.hasDraft || !GD.perm(key, 'edit');
    $('#btnXuatBan').disabled = !k.hasDraft || !GD.perm(key, 'publish');
    $('#btnXuatBan').title = GD.perm(key, 'publish') ? '' : 'Bạn không có quyền xuất bản';
    var w = $('#warn'); w.hidden = !(k.warnings && k.warnings.length);
    w.innerHTML = (k.warnings || []).map(function (x) { return '<p>' + GD.esc(x) + '</p>'; }).join('');
  }
  GD.drawDraftBar = drawDraftBar;
  $('#btnBoNhap').addEventListener('click', function () {
    var key = curKey(); if (!confirm('Bỏ bản nháp? Mọi thay đổi chưa xuất bản sẽ mất.')) return;
    GD.api('/cai-dat/' + key + '/bo-nhap', {}).then(function () { return GD.load(key); }).then(function () { GD.toast('Đã bỏ bản nháp'); drawDraftBar(); GD.show(GD.tab); GD.reloadPreview(); }).catch(function (e) { GD.toast(e.message, 'err'); });
  });
  $('#btnXuatBan').addEventListener('click', function () {
    var key = curKey(); var k = GD.keys[key];
    if (!confirm('Xuất bản ' + k.changes + ' thay đổi lên web? Khách sẽ thấy ngay.')) return;
    GD.api('/cai-dat/' + key + '/xuat-ban', { note: $('#ghiChu').value }).then(function (r) {
      $('#ghiChu').value = ''; GD.toast('Đã xuất bản phiên bản #' + r.version, 'ok'); return GD.load(key);
    }).then(function () { drawDraftBar(); GD.reloadPreview(); }).catch(function (e) { GD.toast(e.message, 'err'); });
  });

  /* ---------- Khung xem trước: chính website thật với ?nhap=1 (bản nháp), như HCK preview.js ---------- */
  var may = 390, xemThem = '';
  function doMay() {
    var box = $('#pvBox'), khung = $('#pvKhung'); if (!box) return;
    var ty = Math.min(1, (khung.clientWidth - 16) / may);
    box.style.width = may + 'px'; box.style.transform = 'scale(' + ty + ')';
    box.style.height = Math.round(khung.clientHeight / ty) + 'px';
  }
  var henTai = 0;
  GD.reloadPreview = function (them) {
    if (them !== undefined) xemThem = them;
    clearTimeout(henTai);
    henTai = setTimeout(function () {
      var url = $('#pvTrang').value + '?nhap=1' + (xemThem ? '&' + xemThem : '') + '&t=' + Date.now();
      $('#pvFrame').src = url; $('#pvTab').href = url;
    }, 250);
  };
  GD.$$('[data-may]').forEach(function (b) { b.addEventListener('click', function () { may = +b.dataset.may; GD.$$('[data-may]').forEach(function (x) { x.classList.toggle('is-on', x === b); }); doMay(); }); });
  $('#pvTai').addEventListener('click', function () { GD.reloadPreview(); });
  $('#pvTrang').addEventListener('change', function () { GD.reloadPreview(); });
  window.addEventListener('resize', doMay);

  /* ---------- Tab ---------- */
  GD.show = function (name) {
    if (!GD.tabs[name]) name = 'giao-dien';
    GD.tab = name;
    GD.$$('[data-tab]').forEach(function (b) { var on = b.dataset.tab === name; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
    GD.$$('.pane').forEach(function (p) { p.hidden = p.id !== 'p-' + name; });
    $('#pv').hidden = !GD.tabs[name].preview;
    document.body.classList.toggle('co-pv', !!GD.tabs[name].preview);
    var t = GD.tabs[name];
    var ready = t.key && !GD.keys[t.key] ? GD.load(t.key) : Promise.resolve();
    ready.then(function () { drawDraftBar(); t.render($('#p-' + name)); doMay(); if (t.preview) GD.reloadPreview(t.previewParams ? t.previewParams() : ''); })
      .catch(function (e) { $('#p-' + name).innerHTML = '<p class="err">' + GD.esc(e.message) + '</p>'; });
    if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
  };
  GD.$$('[data-tab]').forEach(function (b) { b.addEventListener('click', function () { GD.show(b.dataset.tab); }); });

  Promise.all([GD.api('/me'), GD.api('/thong-tin')]).then(function (r) {
    GD.me = r[0]; GD.info = r[1];
    $('#who').textContent = GD.me.actor;
    GD.show(location.hash.slice(1));
  }).catch(function (e) { document.querySelector('.layout').innerHTML = '<p class="err">Không tải được: ' + GD.esc(e.message) + '</p>'; });
})();
