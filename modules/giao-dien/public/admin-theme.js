/* Tab "Màu, phông, bố cục" – port HCK js/admin/m-theme.js. Sửa là tự lưu bản nháp, khung bên phải hiện bản nháp. */
(function () {
  'use strict';
  var GD = window.GD, esc = GD.esc, KEY = 'giao-dien';
  var T = function () { return GD.keys[KEY].data; };
  var muc = 'mau';

  function render(el) {
    var t = T(), info = GD.info;
    var MUC = [['mau', 'Màu sắc'], ['chu', 'Phông chữ'], ['bo-cuc', 'Bố cục'], ['khoi', 'Khối trang chủ']];
    var h = '<div class="subtabs">' + MUC.map(function (m) { return '<button type="button" class="chip' + (m[0] === muc ? ' is-on' : '') + '" data-th="' + m[0] + '">' + m[1] + '</button>'; }).join('') + '</div>';
    if (muc === 'mau') {
      h += '<h2>Bộ màu có sẵn</h2><div class="presets">' + info.presets.map(function (p, i) {
        return '<button type="button" class="preset" data-preset="' + i + '"><span class="preset__c">' + ['primary', 'secondary', 'accent', 'ink'].map(function (k) { return '<i style="background:' + esc(p.m[k]) + '"></i>'; }).join('') + '</span>' + esc(p.t) + '</button>';
      }).join('') + '</div><h2>Từng màu</h2>' + info.colors.map(function (c) {
        var v = t.mau[c.k];
        return '<div class="mau-r"><input type="color" id="mc-' + c.k + '" data-mau="' + c.k + '" value="' + esc(v.toLowerCase()) + '" aria-label="' + esc(c.t) + '">' +
          '<label for="mh-' + c.k + '"><b>' + esc(c.t) + '</b><small>' + esc(c.mo) + '</small></label>' +
          '<input class="hex" id="mh-' + c.k + '" data-mau-hex="' + c.k + '" value="' + esc(v) + '" maxlength="7" inputmode="text" autocomplete="off"></div>';
      }).join('') + '<p class="note">Đổi <b>Màu chính</b> thì các sắc đậm nhạt tự tính theo. Nút và giá dùng bản đậm hơn (<code>--primary-strong</code>) để chữ trắng luôn đọc rõ.</p>';
    }
    if (muc === 'chu') {
      var opt = function (cur) { return info.fonts.map(function (f) { return '<option' + (f === cur ? ' selected' : '') + '>' + esc(f) + '</option>'; }).join(''); };
      h += '<label>Phông chữ nội dung<select data-chu="body">' + opt(t.chu.body) + '</select></label>' +
        '<label>Phông chữ tiêu đề<select data-chu="heading">' + opt(t.chu.heading) + '</select></label>' +
        '<label>Cỡ chữ nội dung: <b id="coHien">' + t.chu.co + 'px</b><input type="range" min="16" max="20" step="1" data-chu="co" value="' + t.chu.co + '"></label>' +
        '<label>Bo góc: <b id="boHien">' + t.bo.radius + 'px</b><input type="range" min="0" max="24" step="1" data-bo="radius" value="' + t.bo.radius + '"></label>' +
        '<p class="note">Phông tải từ Google Fonts (có tiếng Việt). Cỡ chữ tối thiểu 16px để dễ đọc trên điện thoại.</p>';
    }
    if (muc === 'bo-cuc') {
      var bc = t.boCuc, sel = function (name, vals, cur) { return '<select data-bc="' + name + '">' + vals.map(function (v) { return '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select>'; };
      h += '<label>Độ rộng tối đa của trang (px)' + sel('rongToiDa', [1080, 1200, 1320, 1440], bc.rongToiDa) + '</label>' +
        '<label>Số cột sản phẩm trên điện thoại' + sel('cot.mobile', [1, 2], bc.cotSanPham.mobile) + '</label>' +
        '<label>Số cột sản phẩm trên máy tính' + sel('cot.desktop', [3, 4, 5], bc.cotSanPham.desktop) + '</label>' +
        '<h2>Phần đầu trang (header)</h2>' + [['sticky', 'Header dính khi cuộn trang'], ['hienTimKiem', 'Hiện ô tìm kiếm'], ['hienGioHang', 'Hiện giỏ hàng'], ['hienTaiKhoan', 'Hiện tài khoản']].map(function (x) {
          return '<label class="sw"><input type="checkbox" data-hd="' + x[0] + '"' + (bc.header[x[0]] ? ' checked' : '') + '> ' + x[1] + '</label>';
        }).join('');
    }
    if (muc === 'khoi') {
      var ds = t.boCuc.khoi;
      h += '<p class="note">Đổi thứ tự bằng nút lên / xuống. Bỏ chọn để ẩn khối khỏi trang chủ.</p><ol class="kb">' + ds.map(function (k, i) {
        return '<li class="kb__i' + (k.bat ? '' : ' is-off') + '"><label class="sw"><input type="checkbox" data-kb-bat="' + i + '"' + (k.bat ? ' checked' : '') + '> ' + esc(k.ten) + '</label><span class="grow"></span>' +
          '<button type="button" class="icobtn" data-kb-len="' + i + '"' + (i === 0 ? ' disabled' : '') + ' aria-label="Đưa ' + esc(k.ten) + ' lên trên">↑</button>' +
          '<button type="button" class="icobtn" data-kb-xuong="' + i + '"' + (i === ds.length - 1 ? ' disabled' : '') + ' aria-label="Đưa ' + esc(k.ten) + ' xuống dưới">↓</button></li>';
      }).join('') + '</ol>';
    }
    h += '<p class="note"><button type="button" class="btn btn--ghost" id="thMacDinh">Đưa về giao diện mặc định</button> (vào bản nháp, chưa lên web)</p>';
    el.innerHTML = h;
  }
  var ve = function () { render(GD.$('#p-' + KEY)); };
  var luu = function (redraw) { GD.changed(KEY, redraw ? ve : null); };

  document.addEventListener('click', function (e) {
    if (GD.tab !== KEY) return;
    var b = e.target.closest('[data-th]'); if (b) { muc = b.dataset.th; ve(); return; }
    var p = e.target.closest('[data-preset]');
    if (p) { var t = T(); var m = GD.info.presets[+p.dataset.preset].m; Object.keys(m).forEach(function (k) { t.mau[k] = m[k]; }); ve(); luu(); GD.toast('Đã chọn bộ màu – đang lưu nháp'); return; }
    var len = e.target.closest('[data-kb-len]'), xuong = e.target.closest('[data-kb-xuong]');
    if (len || xuong) { var ds = T().boCuc.khoi, i = +(len ? len.dataset.kbLen : xuong.dataset.kbXuong), j = len ? i - 1 : i + 1; var tam = ds[i]; ds[i] = ds[j]; ds[j] = tam; ve(); luu(); return; }
    if (e.target.id === 'thMacDinh') {
      if (!confirm('Đưa toàn bộ màu, phông, bố cục về mặc định (vào bản nháp)?')) return;
      GD.api('/cai-dat/' + KEY + '/mac-dinh').then(function (r) { GD.keys[KEY].data = r.data; ve(); luu(); });
    }
  });
  document.addEventListener('input', function (e) {
    if (GD.tab !== KEY) return;
    var t = T(), d = e.target.dataset;
    if (d.mau || d.mauHex) {
      var k = d.mau || d.mauHex, v = e.target.value.trim();
      if (!/^#[0-9a-fA-F]{6}$/.test(v)) return;
      t.mau[k] = v.toUpperCase();
      var other = GD.$(d.mau ? '#mh-' + k : '#mc-' + k); if (other) other.value = d.mau ? v.toUpperCase() : v.toLowerCase();
      luu(); return;
    }
    if (d.chu === 'co') { t.chu.co = +e.target.value; GD.$('#coHien').textContent = t.chu.co + 'px'; luu(); return; }
    if (d.bo) { t.bo.radius = +e.target.value; GD.$('#boHien').textContent = t.bo.radius + 'px'; luu(); }
  });
  document.addEventListener('change', function (e) {
    if (GD.tab !== KEY) return;
    var t = T(), d = e.target.dataset;
    if (d.chu === 'body' || d.chu === 'heading') { t.chu[d.chu] = e.target.value; luu(); return; }
    if (d.bc === 'rongToiDa') { t.boCuc.rongToiDa = +e.target.value; luu(); return; }
    if (d.bc === 'cot.mobile' || d.bc === 'cot.desktop') { t.boCuc.cotSanPham[d.bc.split('.')[1]] = +e.target.value; luu(); return; }
    if (d.hd) { t.boCuc.header[d.hd] = e.target.checked; luu(); return; }
    if (d.kbBat !== undefined) { t.boCuc.khoi[+d.kbBat].bat = e.target.checked; ve(); luu(); }
  });

  GD.tabs[KEY] = { key: KEY, preview: true, render: render };
})();
