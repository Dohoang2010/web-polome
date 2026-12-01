/* Tab "Phiên bản & xem thử" – port HCK js/admin/m-versions.js: lịch sử, so sánh dễ đọc, khôi phục (về bản nháp),
   link xem thử có mã riêng, tự hết hạn. Dùng chung cho mọi mục cấu hình đã đăng ký (cả của gói khác). */
(function () {
  'use strict';
  var GD = window.GD, esc = GD.esc;
  var key = '';
  var KIEU = { them: 'Thêm', xoa: 'Xoá', sua: 'Sửa', 'thu-tu': 'Đổi thứ tự' };

  function bangSoSanh(r) {
    if (!r.changes.length) return '<p class="muted">Không có khác biệt nào.</p>';
    return '<div class="tbl-wrap"><table><thead><tr><th>Mục</th><th>Việc</th><th>' + esc(r.from) + '</th><th>' + esc(r.to) + '</th></tr></thead><tbody>' +
      r.changes.map(function (x) { return '<tr><td>' + esc(x.muc) + '</td><td>' + (KIEU[x.kieu] || x.kieu) + '</td><td class="so-cu">' + esc(x.truoc) + '</td><td class="so-moi">' + esc(x.sau) + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="muted">' + r.changes.length + ' điểm khác nhau.</p>';
  }

  function render(el) {
    var keys = GD.me.keys;
    if (!key) key = keys[0] && keys[0].key;
    el.innerHTML = '<div class="row"><label>Mục cấu hình <select id="pbKey">' + keys.map(function (k) { return '<option value="' + esc(k.key) + '"' + (k.key === key ? ' selected' : '') + '>' + esc(k.label) + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="card" id="pbNhap"><p class="muted">Đang tải…</p></div><div class="card" id="pbLs"></div><div id="pbSo"></div>' +
      '<div class="card"><h2>Link xem thử</h2><p class="muted">Gửi link cho người khác xem bản nháp mà web thật vẫn giữ nguyên. Link có mã riêng, tự hết hạn, Google không đánh chỉ mục. Link chụp lại bản nháp <b>lúc tạo</b>.</p>' +
      '<div class="row">' + keys.map(function (k) { return '<label class="sw"><input type="checkbox" name="pbK" value="' + esc(k.key) + '" checked> ' + esc(k.label) + '</label>'; }).join('') + '</div>' +
      '<div class="row"><label>Sống trong <select id="pbGio"><option value="24">1 ngày</option><option value="72">3 ngày</option><option value="168" selected>7 ngày</option></select></label><button class="btn" type="button" id="pbTao">Tạo link xem thử</button></div><div id="pbLinks"></div></div>' +
      '<div class="card"><h2>Nhật ký thao tác</h2><div id="pbLog"></div></div>';
    taiKey(); taiLinks(); taiLog();
  }

  function taiKey() {
    GD.load(key).then(function (k) {
      GD.$('#pbNhap').innerHTML = '<h2>Bản nháp so với bản đang chạy</h2>' + (k.hasDraft ? '<p>' + k.changes + ' thay đổi chưa xuất bản (lưu ' + GD.time(k.draft.at) + ' bởi ' + esc(k.draft.by) + ').</p><button class="btn btn--ghost" type="button" data-so="published|draft">Xem chi tiết</button>' +
        (GD.perm(key, 'publish') ? ' <button class="btn" type="button" id="pbXB">Xuất bản</button>' : '') : '<p class="muted">Không có bản nháp – web đang chạy đúng như bản mới nhất.</p>');
      return GD.api('/cai-dat/' + key + '/lich-su');
    }).then(function (h) {
      GD.$('#pbLs').innerHTML = '<h2>Lịch sử phiên bản</h2>' + (h.list.length ? '<div class="tbl-wrap"><table><thead><tr><th>Phiên bản</th><th>Thời gian</th><th>Người làm</th><th>Ghi chú</th><th></th></tr></thead><tbody>' +
        h.list.map(function (v) {
          return '<tr><td><b>#' + v.version + '</b>' + (v.current ? ' <span class="tag tag--ok">Đang chạy</span>' : '') + '</td><td>' + GD.time(v.at) + '</td><td>' + esc(v.by) + '</td><td>' + esc(v.note || '') + (v.changes != null ? ' <small class="muted">(' + v.changes + ' thay đổi)</small>' : '') + '</td>' +
            '<td class="nowrap">' + (v.current ? '' : '<button class="btn btn--ghost btn--sm" type="button" data-so="' + v.version + '|published">So sánh</button> ' +
              (GD.perm(key, 'edit') ? '<button class="btn btn--ghost btn--sm" type="button" data-khoi="' + v.version + '">Khôi phục</button>' : '')) + '</td></tr>';
        }).join('') + '</tbody></table></div>' : '<p class="muted">Chưa xuất bản lần nào – web đang dùng cấu hình mặc định.</p>');
    }).catch(function (e) { GD.toast(e.message, 'err'); });
  }
  function taiLinks() {
    GD.api('/xem-thu').then(function (r) {
      GD.$('#pbLinks').innerHTML = r.list.length ? '<ul class="links">' + r.list.map(function (l) {
        return '<li><input readonly value="' + esc(l.url) + '" aria-label="Link xem thử"> <button class="btn btn--ghost btn--sm" type="button" data-chep="' + esc(l.url) + '">Chép</button> <a class="btn btn--ghost btn--sm" href="' + esc(l.url) + '" target="_blank" rel="noopener">Mở</a> ' +
          '<button class="btn btn--danger btn--sm" type="button" data-thu-hoi="' + esc(l.id) + '">Thu hồi</button><br><small class="muted">' + esc(l.keys.join(', ')) + ' · tạo bởi ' + esc(l.by) + ' · hết hạn ' + GD.time(l.exp) + '</small></li>';
      }).join('') + '</ul>' : '<p class="muted">Chưa có link nào còn hạn.</p>';
    }).catch(function () { /* không có quyền xem */ });
  }
  function taiLog() {
    GD.api('/nhat-ky').then(function (r) {
      var TEN = { 'xuat-ban': 'Xuất bản', 'bo-nhap': 'Bỏ bản nháp', 'khoi-phuc': 'Khôi phục', 'tao-link-xem': 'Tạo link xem thử', 'thu-hoi-link-xem': 'Thu hồi link' };
      GD.$('#pbLog').innerHTML = r.list.length ? '<ul class="log">' + r.list.slice(0, 50).map(function (x) { return '<li>' + GD.time(x.at) + ' · <b>' + esc(x.by) + '</b> · ' + (TEN[x.action] || esc(x.action)) + ' · ' + esc(x.key) + (x.detail ? ' · ' + esc(x.detail) : '') + '</li>'; }).join('') + '</ul>' : '<p class="muted">Chưa có.</p>';
    }).catch(function () { /* */ });
  }

  document.addEventListener('change', function (e) { if (GD.tab === 'phien-ban' && e.target.id === 'pbKey') { key = e.target.value; GD.$('#pbSo').innerHTML = ''; taiKey(); } });
  document.addEventListener('click', function (e) {
    if (GD.tab !== 'phien-ban') return;
    var so = e.target.closest('[data-so]');
    if (so) {
      var p = so.dataset.so.split('|');
      GD.api('/cai-dat/' + key + '/so-sanh?tu=' + p[0] + '&den=' + p[1]).then(function (r) {
        var box = GD.$('#pbSo'); box.innerHTML = '<div class="card"><h2>So sánh</h2>' + bangSoSanh(r) + '<button class="btn btn--ghost" type="button" id="pbDongSo">Đóng</button></div>'; box.scrollIntoView({ behavior: 'smooth' });
      }).catch(function (er) { GD.toast(er.message, 'err'); });
      return;
    }
    var kp = e.target.closest('[data-khoi]');
    if (kp) {
      if (!confirm('Đưa nội dung phiên bản #' + kp.dataset.khoi + ' về BẢN NHÁP? Web chưa đổi cho tới khi bấm Xuất bản.')) return;
      GD.api('/cai-dat/' + key + '/khoi-phuc', { version: +kp.dataset.khoi }).then(function (r) { GD.toast(r.msg, 'ok'); taiKey(); taiLog(); }).catch(function (er) { GD.toast(er.message, 'err'); });
      return;
    }
    if (e.target.id === 'pbXB') {
      if (!confirm('Xuất bản bản nháp lên web?')) return;
      GD.api('/cai-dat/' + key + '/xuat-ban', {}).then(function (r) { GD.toast('Đã xuất bản phiên bản #' + r.version, 'ok'); taiKey(); taiLog(); }).catch(function (er) { GD.toast(er.message, 'err'); });
      return;
    }
    if (e.target.id === 'pbDongSo') { GD.$('#pbSo').innerHTML = ''; return; }
    if (e.target.id === 'pbTao') {
      var ks = GD.$$('input[name="pbK"]:checked').map(function (x) { return x.value; });
      GD.api('/xem-thu', { keys: ks, hours: +GD.$('#pbGio').value }).then(function () { GD.toast('Đã tạo link xem thử', 'ok'); taiLinks(); taiLog(); }).catch(function (er) { GD.toast(er.message, 'err'); });
      return;
    }
    var c = e.target.closest('[data-chep]');
    if (c) { (navigator.clipboard ? navigator.clipboard.writeText(c.dataset.chep) : Promise.reject()).then(function () { GD.toast('Đã chép link', 'ok'); }, function () { GD.toast('Chọn ô link rồi chép tay'); }); return; }
    var th = e.target.closest('[data-thu-hoi]');
    if (th) { if (!confirm('Thu hồi link này? Ai mở link sẽ thấy bản thật.')) return; GD.api('/xem-thu/' + encodeURIComponent(th.dataset.thuHoi) + '/thu-hoi', {}).then(function () { taiLinks(); taiLog(); }); }
  });

  GD.tabs['phien-ban'] = { key: '', preview: false, render: render };
})();
