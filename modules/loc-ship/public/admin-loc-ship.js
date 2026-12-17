/* Trang quản trị /admin/loc-ship: phí ship, nhãn lọc sản phẩm, nhật ký. Gọi /api/loc-ship/admin/* (máy chủ kiểm quyền). */
(function () {
  'use strict';
  var API = '/api/loc-ship/admin';
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function api(path, body) {
    var o = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    return fetch(API + path, o).then(function (r) { return r.json().catch(function () { return { ok: false, msg: 'Lỗi ' + r.status }; }); });
  }
  var msgT;
  function say(text, bad) { var m = $('#msg'); m.textContent = text; m.className = 'ad-msg' + (bad ? ' is-bad' : ''); m.hidden = false; clearTimeout(msgT); msgT = setTimeout(function () { m.hidden = true; }, 5000); }

  // ----- tab -----
  $$('[data-tab]').forEach(function (b) {
    b.addEventListener('click', function () {
      $$('[data-tab]').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); });
      $$('[data-panel]').forEach(function (p) { p.hidden = p.dataset.panel !== b.dataset.tab; });
      if (b.dataset.tab === 'meta' && !META) loadMeta();
      if (b.dataset.tab === 'log') loadLog();
    });
  });

  // ----- Phí ship -----
  var ZONES = ['noiTinh', 'noiVung', 'lienVung'];
  var f = $('#shipForm');
  function setv(name, v) { var i = f.elements[name]; if (!i) return; if (i.type === 'checkbox') i.checked = !!v; else i.value = v == null ? '' : v; }
  function fillShip(c) {
    ['freeshipFrom', 'homeFixedFee', 'minFee', 'carrier', 'standardLabel', 'standardNote', 'firstWeight', 'heavyFrom', 'packaging', 'defaultGrams'].forEach(function (k) { setv(k, c[k]); });
    setv('express.enabled', c.express.enabled); setv('express.fee', c.express.fee); setv('express.label', c.express.label); setv('express.note', c.express.note);
    setv('express.provinces', c.express.provinces.join(', ')); setv('homeProvinces', c.homeProvinces.join(', ')); setv('regionProvinces', c.regionProvinces.join(', '));
    setv('gramsByCategory', Object.keys(c.gramsByCategory).map(function (k) { return k + '=' + c.gramsByCategory[k]; }).join('\n'));
    $('#rateRows').innerHTML = ZONES.map(function (z) {
      var r = c.rates[z];
      return '<tr><th><input name="rates.' + z + '.label" value="' + esc(r.label) + '" aria-label="Tên vùng"></th>'
        + ['base', 'per500', 'per500Heavy'].map(function (k) { return '<td><input type="number" min="0" name="rates.' + z + '.' + k + '" value="' + esc(r[k]) + '" aria-label="' + esc(r.label + ' ' + k) + '"></td>'; }).join('') + '</tr>';
    }).join('');
  }
  function loadShip() { api('/config').then(function (r) { if (!r.ok) return say(r.msg || 'Không tải được cấu hình', true); fillShip(r.config); }); }
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = function (n) { return f.elements[n].value; };
    var body = {
      freeshipFrom: v('freeshipFrom'), homeFixedFee: v('homeFixedFee'), minFee: v('minFee'), carrier: v('carrier'), standardLabel: v('standardLabel'), standardNote: v('standardNote'),
      firstWeight: v('firstWeight'), heavyFrom: v('heavyFrom'), packaging: v('packaging'), defaultGrams: v('defaultGrams'),
      homeProvinces: v('homeProvinces'), regionProvinces: v('regionProvinces'),
      express: { enabled: f.elements['express.enabled'].checked, fee: v('express.fee'), provinces: v('express.provinces'), label: v('express.label'), note: v('express.note') },
      rates: {}, gramsByCategory: {},
    };
    ZONES.forEach(function (z) { body.rates[z] = { label: v('rates.' + z + '.label'), base: v('rates.' + z + '.base'), per500: v('rates.' + z + '.per500'), per500Heavy: v('rates.' + z + '.per500Heavy') }; });
    v('gramsByCategory').split('\n').forEach(function (l) { var p = l.split('='); if (p.length === 2 && p[0].trim()) body.gramsByCategory[p[0].trim()] = p[1].trim(); });
    api('/config', body).then(function (r) { if (!r.ok) return say(r.msg || 'Chưa lưu được', true); fillShip(r.config); say('Đã lưu. Khách thấy phí mới ngay.'); });
  });
  $('#resetCfg').addEventListener('click', function () {
    if (!confirm('Đưa mọi mức phí về mặc định? Các số đã sửa sẽ mất.')) return;
    api('/config/reset', {}).then(function (r) { if (!r.ok) return say(r.msg || 'Lỗi', true); fillShip(r.config); say('Đã đưa về mặc định.'); });
  });

  // ----- Nhãn sản phẩm -----
  var META = null;
  var STATUS = { 'theo-shop-cu': ['Theo shop cũ', ''], 'can-chu-shop-xac-nhan': ['Cần xem lại', 'todo'], 'chua-co-nhan': ['Chưa có nhãn', 'todo'], 'chu-shop-da-sua': ['Đã sửa', 'done'] };
  function loadMeta() { api('/meta').then(function (r) { if (!r.ok) return say(r.msg || 'Không tải được', true); META = r; drawMeta(); }); }
  function drawMeta() {
    var only = $('#onlyTodo').checked;
    var rows = META.rows.filter(function (x) { return !only || (STATUS[x.status] || [])[1] === 'todo'; });
    $('#metaCount').textContent = rows.length + ' / ' + META.rows.length + ' sản phẩm';
    $('#metaList').innerHTML = rows.map(function (x) {
      var st = STATUS[x.status] || [x.status, ''];
      var cb = function (name, list, chosen) { return list.map(function (o) { return '<label class="ad-chip"><input type="checkbox" name="' + name + '" value="' + esc(o.key) + '"' + (chosen.indexOf(o.key) > -1 ? ' checked' : '') + '>' + esc(o.label) + '</label>'; }).join(''); };
      return '<form class="ad-card ad-row ad-row--' + st[1] + '" data-slug="' + esc(x.slug) + '">'
        + '<div class="ad-row__hd"><b>' + esc(x.name) + '</b><span class="ad-badge ad-badge--' + st[1] + '">' + esc(st[0]) + '</span><small>' + esc(x.category) + ' · ' + esc(x.slug) + (x.hidden ? ' · đang ẩn' : '') + '</small></div>'
        + (x.note ? '<p class="ad-note">' + esc(x.note) + '</p>' : '')
        + '<fieldset><legend>Độ tuổi</legend>' + cb('ages', META.ages, x.ages) + '</fieldset>'
        + '<details><summary>Nhu cầu (' + x.needs.length + ')</summary><fieldset>' + cb('needs', META.needs, x.needs) + '</fieldset></details>'
        + '<div class="ad-grid"><label>Thương hiệu<select name="brand"><option value="">– Chưa chọn –</option>' + META.brands.map(function (b) { return '<option value="' + esc(b.key) + '"' + (b.key === x.brand ? ' selected' : '') + '>' + esc(b.label) + '</option>'; }).join('') + '</select></label>'
        + '<label>Cân 1 sản phẩm (gram)<input name="grams" type="number" min="1" value="' + esc(x.grams == null ? '' : x.grams) + '" placeholder="theo danh mục"></label>'
        + '<label>Dài (cm)<input name="dai" type="number" min="0.1" step="0.1" value="' + esc(x.dai == null ? '' : x.dai) + '"></label>'
        + '<label>Rộng (cm)<input name="rong" type="number" min="0.1" step="0.1" value="' + esc(x.rong == null ? '' : x.rong) + '"></label>'
        + '<label>Cao (cm)<input name="cao" type="number" min="0.1" step="0.1" value="' + esc(x.cao == null ? '' : x.cao) + '"></label></div>'
        + '<div class="ad-actions"><button class="ad-btn" type="submit">Lưu</button>' + (x.edited ? '<button class="ad-btn ad-btn--ghost" type="button" data-reset>Bỏ sửa</button>' : '') + '</div></form>';
    }).join('') || '<p class="ad-help">Không còn sản phẩm nào cần xem lại.</p>';
  }
  $('#onlyTodo').addEventListener('change', function () { if (META) drawMeta(); });
  $('#metaList').addEventListener('submit', function (e) {
    e.preventDefault(); var fm = e.target, slug = fm.dataset.slug;
    var pick = function (n) { return $$('input[name="' + n + '"]:checked', fm).map(function (i) { return i.value; }); };
    api('/meta/' + encodeURIComponent(slug), { ages: pick('ages'), needs: pick('needs'), brand: fm.elements.brand.value, grams: fm.elements.grams.value, dai: fm.elements.dai.value, rong: fm.elements.rong.value, cao: fm.elements.cao.value })
      .then(function (r) { if (!r.ok) return say(r.msg || 'Chưa lưu được', true); say('Đã lưu nhãn: ' + slug); loadMeta(); });
  });
  $('#metaList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-reset]'); if (!b) return;
    var slug = b.closest('form').dataset.slug;
    api('/meta/' + encodeURIComponent(slug) + '/reset', {}).then(function (r) { if (!r.ok) return say(r.msg || 'Lỗi', true); say('Đã trả về nhãn gốc'); loadMeta(); });
  });

  // ----- Nhật ký -----
  function loadLog() {
    api('/log').then(function (r) {
      if (!r.ok) return say(r.msg || 'Lỗi', true);
      $('#logList').innerHTML = r.list.map(function (l) { return '<li><time>' + esc(new Date(l.at).toLocaleString('vi-VN')) + '</time> <b>' + esc(l.actor) + '</b> · ' + esc(l.action) + '<br><small>' + esc(l.detail) + '</small></li>'; }).join('') || '<li>Chưa có thao tác nào.</li>';
    });
  }
  loadShip();
})();
