/* Tab "Ngày lễ" – port HCK js/admin/m-le-hoi.js. Lịch cả năm (dương, âm lịch VN, quy tắc), bật/tắt, sửa chữ/màu/ngày,
   nhập tay ngày riêng một năm, xem trước đúng chiến dịch ở đúng ngày. Chỉ là lớp trang trí – không đụng giá, giỏ hàng. */
(function () {
  'use strict';
  var GD = window.GD, esc = GD.esc, KEY = 'le-hoi';
  var C = function () { return GD.keys[KEY].data; };
  var nam = 0, sua = '', lich = null, xem = null;
  var ngayVN = function (s) { return s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '—'; };
  var loaiLich = function (l) { return !l ? '' : l.loai === 'am' ? 'Âm lịch ' + l.ngay + '/' + l.thang : l.loai === 'quytac' ? (GD.info.quyTac[l.ma] || l.ma) : 'Dương lịch ' + String(l.ngay || '').split('-').reverse().join('/'); };
  var tim = function (id) { return C().ds.filter(function (x) { return x.id === id; })[0]; };

  function taiLich() { return GD.api('/le-hoi/lich?nam=' + nam).then(function (r) { lich = r; }); }

  function render(el) {
    if (!nam) nam = GD.info.namNay;
    el.innerHTML = '<p class="muted">Đang tính lịch…</p>';
    taiLich().then(function () { ve(el); }).catch(function (e) { el.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; });
  }
  function ve(el) {
    el = el || GD.$('#p-' + KEY);
    var c = C(), dang = lich.dangChay;
    var h = '<div class="card">' + (!c.bat ? '<b class="tag tag--no">Đã tắt toàn bộ</b> Web dùng giao diện thường.' : dang ? '<b class="tag tag--ok">Đang chạy (bản nháp)</b> ' + esc(dang.ten) + ' · ' + ngayVN(dang.bd) + ' → hết ' + ngayVN(dang.kt) : 'Hôm nay không có ngày lễ nào đang chạy.') + '</div>' +
      '<label class="sw"><input type="checkbox" data-g="bat"' + (c.bat ? ' checked' : '') + '> Bật giao diện ngày lễ</label>' +
      '<label class="sw"><input type="checkbox" data-g="hieuUng"' + (c.hieuUng ? ' checked' : '') + '> Bật hiệu ứng rơi nhẹ (tự tắt khi khách chọn giảm chuyển động)</label>' +
      '<label class="sw"><input type="checkbox" data-g="chiDungNgayDoiChieu"' + (c.chiDungNgayDoiChieu ? ' checked' : '') + '> Chỉ bật ngày âm lịch đã đối chiếu với lịch công bố</label>' +
      '<div class="row"><label>Năm <select id="lhNam">' + [0, 1, 2, 3].map(function (i) { var y = GD.info.namNay - 1 + i; return '<option' + (y === nam ? ' selected' : '') + '>' + y + '</option>'; }).join('') + '</select></label>' +
      '<span class="grow"></span><button type="button" class="btn btn--ghost" id="lhThem">+ Thêm ngày lễ</button><button type="button" class="btn btn--ghost" id="lhMacDinh">Khôi phục mặc định</button></div>';
    var hang = lich.lich.slice().sort(function (a, b) { return (a.bd || '9') < (b.bd || '9') ? -1 : 1; });
    h += '<div class="tbl-wrap"><table><caption class="sr">Lịch ngày lễ năm ' + nam + '</caption><thead><tr><th>Ngày lễ</th><th>Diễn ra</th><th>Hiện từ – đến</th><th>Ưu tiên</th><th>Bật</th><th></th></tr></thead><tbody>' +
      hang.map(function (x) {
        var cd = tim(x.id) || {};
        return '<tr class="' + (x.bat ? '' : 'is-off') + '"><td><b>' + esc(x.ten) + '</b><br><small>' + esc(loaiLich(cd.lich)) + (x.tay ? ' · <b>nhập tay ' + nam + '</b>' : '') + '</small>' +
          (x.loi ? '<br><small class="err">' + esc(x.loi) + '</small>' : '') + (x.canhBao ? '<br><small class="err">' + esc(x.canhBao) + '</small>' : '') + '</td>' +
          '<td>' + ngayVN(x.suKien) + '</td><td>' + ngayVN(x.bd) + ' – ' + ngayVN(x.kt) + '</td><td>' + x.uuTien + '</td>' +
          '<td><input type="checkbox" data-bat="' + esc(x.id) + '"' + (x.bat ? ' checked' : '') + ' aria-label="Bật ' + esc(x.ten) + '"></td>' +
          '<td class="nowrap"><button type="button" class="btn btn--ghost btn--sm" data-sua="' + esc(x.id) + '">Sửa</button> <button type="button" class="btn btn--ghost btn--sm" data-xem="' + esc(x.id) + '" data-ngay="' + esc(x.suKien) + '">Xem thử</button></td></tr>';
      }).join('') + '</tbody></table></div><div id="lhSua"></div>';
    el.innerHTML = h;
    if (sua) veSua();
  }

  function veSua() {
    var cd = tim(sua), box = GD.$('#lhSua'); if (!cd || !box) return;
    var info = GD.info, l = cd.lich, g = (cd.ghiDe || {})[nam] || {};
    var o = function (obj, cur) { return Object.keys(obj).map(function (k) { return '<option value="' + esc(k) + '"' + (k === cur ? ' selected' : '') + '>' + esc(typeof obj[k] === 'string' ? obj[k] : obj[k].ten) + '</option>'; }).join(''); };
    box.innerHTML = '<div class="card"><h2>Sửa: ' + esc(cd.ten) + '</h2><form id="lhForm" class="grid2">' +
      '<label>Tên<input name="ten" value="' + esc(cd.ten) + '" maxlength="80"></label>' +
      '<label>Kiểu ngày<select name="loai"><option value="duong"' + (l.loai === 'duong' ? ' selected' : '') + '>Dương lịch</option><option value="am"' + (l.loai === 'am' ? ' selected' : '') + '>Âm lịch</option><option value="quytac"' + (l.loai === 'quytac' ? ' selected' : '') + '>Theo quy tắc</option></select></label>' +
      (l.loai === 'duong' ? '<label>Ngày (tháng-ngày, vd 10-20)<input name="ngay" value="' + esc(l.ngay) + '" pattern="\\d{2}-\\d{2}"></label>' : '') +
      (l.loai === 'am' ? '<label>Ngày âm<input name="amNgay" type="number" min="1" max="30" value="' + l.ngay + '"></label><label>Tháng âm<input name="amThang" type="number" min="1" max="12" value="' + l.thang + '"></label>' : '') +
      (l.loai === 'quytac' ? '<label>Quy tắc<select name="ma">' + o(info.quyTac, l.ma) + '</select></label>' : '') +
      '<label>Hiện trước (ngày)<input name="truoc" type="number" min="0" max="30" value="' + cd.truoc + '"></label>' +
      '<label>Số ngày diễn ra<input name="soNgay" type="number" min="1" max="60" value="' + cd.soNgay + '"></label>' +
      '<label>Ưu tiên (trùng ngày thì số lớn thắng)<input name="uuTien" type="number" min="0" max="1000" value="' + cd.uuTien + '"></label>' +
      '<label>Chủ đề màu<select name="chuDe">' + o(info.chuDe, cd.chuDe) + '</select></label>' +
      '<label>Hiệu ứng<select name="hieuUng"><option value="mac-dinh">Theo chủ đề</option>' + o(info.hieuUng, cd.hieuUng == null ? 'mac-dinh' : cd.hieuUng) + '</select></label>' +
      '<label class="full">Lời chào trên dải đầu trang ({shop} = tên shop)<input name="dai" value="' + esc(cd.dai) + '" maxlength="200"></label>' +
      '<label>Chữ trên nút (tuỳ chọn)<input name="nut" value="' + esc(cd.nut) + '" maxlength="30"></label>' +
      '<label>Link của dải (vd /san-pham)<input name="link" value="' + esc(cd.link) + '" maxlength="300"></label>' +
      '<fieldset class="full"><legend>Nhập tay riêng năm ' + nam + ' (để trống = tự tính)</legend><label>Từ ngày<input type="date" name="tayBd" value="' + esc(g.bd || '') + '"></label><label>Đến hết ngày<input type="date" name="tayKt" value="' + esc(g.kt || '') + '"></label></fieldset>' +
      '<div class="full row"><button class="btn" type="submit">Lưu vào bản nháp</button><button class="btn btn--ghost" type="button" id="lhDong">Đóng</button><span class="grow"></span><button class="btn btn--danger" type="button" id="lhXoa">Xoá ngày lễ này</button></div></form></div>';
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function thuForm(f) {
    var cd = tim(sua), v = function (n) { return f.elements[n] ? f.elements[n].value.trim() : ''; };
    cd.ten = v('ten'); cd.truoc = +v('truoc'); cd.soNgay = +v('soNgay'); cd.uuTien = +v('uuTien'); cd.chuDe = v('chuDe');
    cd.hieuUng = v('hieuUng') === 'mac-dinh' ? null : v('hieuUng'); cd.dai = v('dai'); cd.nut = v('nut'); cd.link = v('link');
    var loai = v('loai');
    if (loai !== cd.lich.loai) cd.lich = loai === 'am' ? { loai: 'am', thang: 1, ngay: 1 } : loai === 'quytac' ? { loai: 'quytac', ma: 'ngay-cua-me' } : { loai: 'duong', ngay: '01-01' };
    else if (loai === 'duong') cd.lich = { loai: 'duong', ngay: v('ngay') };
    else if (loai === 'am') cd.lich = { loai: 'am', thang: +v('amThang'), ngay: +v('amNgay') };
    else cd.lich = { loai: 'quytac', ma: v('ma') };
    cd.ghiDe = cd.ghiDe || {};
    if (v('tayBd') && v('tayKt')) cd.ghiDe[nam] = { bd: v('tayBd'), kt: v('tayKt') }; else delete cd.ghiDe[nam];
  }
  function luu(msg) { GD.changed(KEY, function () { taiLich().then(function () { ve(); if (msg) GD.toast(msg, 'ok'); }); }); }

  document.addEventListener('submit', function (e) { if (e.target.id !== 'lhForm') return; e.preventDefault(); thuForm(e.target); luu('Đã lưu vào bản nháp'); });
  document.addEventListener('change', function (e) {
    if (GD.tab !== KEY) return;
    var d = e.target.dataset;
    if (d.g) { C()[d.g] = e.target.checked; luu(); return; }
    if (d.bat) { tim(d.bat).bat = e.target.checked; luu(); return; }
    if (e.target.id === 'lhNam') { nam = +e.target.value; taiLich().then(function () { ve(); }); return; }
    if (e.target.name === 'loai' && e.target.form && e.target.form.id === 'lhForm') { thuForm(e.target.form); veSua(); }
  });
  document.addEventListener('click', function (e) {
    if (GD.tab !== KEY) return;
    var b = e.target.closest('[data-sua]'); if (b) { sua = b.dataset.sua; veSua(); return; }
    var x = e.target.closest('[data-xem]');
    if (x) { xem = { id: x.dataset.xem, ngay: x.dataset.ngay }; GD.reloadPreview('le=' + encodeURIComponent(xem.id) + '&le_ngay=' + encodeURIComponent(xem.ngay)); GD.toast('Khung bên phải: ' + (tim(xem.id) || {}).ten + ' ngày ' + ngayVN(xem.ngay)); return; }
    if (e.target.id === 'lhDong') { sua = ''; GD.$('#lhSua').innerHTML = ''; return; }
    if (e.target.id === 'lhXoa') { if (!confirm('Xoá ngày lễ này khỏi bản nháp?')) return; C().ds = C().ds.filter(function (c) { return c.id !== sua; }); sua = ''; luu('Đã xoá khỏi bản nháp'); return; }
    if (e.target.id === 'lhThem') {
      var id = 'ngay-le-' + Date.now().toString(36);
      C().ds.push({ id: id, ten: 'Ngày lễ mới', lich: { loai: 'duong', ngay: '01-01' }, bat: false, uuTien: 10, truoc: 3, soNgay: 1, chuDe: 'hoa-hong', hieuUng: null, dai: '', nut: '', link: '', trang: ['*'], truTrang: ['/thanh-toan'], hieuUngTrang: GD.info.trangHieuUng, ghiDe: {} });
      sua = id; luu('Đã thêm (đang tắt) – sửa rồi bật lên'); return;
    }
    if (e.target.id === 'lhMacDinh') {
      if (!confirm('Đưa toàn bộ lịch ngày lễ về mặc định (vào bản nháp)?')) return;
      GD.api('/cai-dat/' + KEY + '/mac-dinh').then(function (r) { GD.keys[KEY].data = r.data; sua = ''; luu('Đã đưa về mặc định trong bản nháp'); });
    }
  });

  GD.tabs[KEY] = { key: KEY, preview: true, render: render, previewParams: function () { return xem ? 'le=' + encodeURIComponent(xem.id) + '&le_ngay=' + encodeURIComponent(xem.ngay) : ''; } };
})();
