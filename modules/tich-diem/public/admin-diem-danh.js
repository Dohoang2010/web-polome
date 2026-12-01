/* Quản trị › Điểm danh & voucher: Tổng quan · Cấu hình phần thưởng · Lịch sử điểm danh · Voucher đã cấp (như m-diem-danh.js của shop cũ). */
(() => {
  'use strict';
  const { $, esc, money, n0, vnDate, api, run, ask, tag, kpi, empty, csvLink, pager, can, today, monthStart } = window.TA;
  const SUB = [['', 'Tổng quan'], ['cau-hinh', 'Cấu hình phần thưởng'], ['lich-su', 'Lịch sử điểm danh'], ['voucher', 'Voucher đã cấp']];
  const NGUON = { DOUBLE_DATE: 'Ngày đôi', STREAK_10: 'Chuỗi 10 ngày', STREAK_20: 'Chuỗi 20 ngày', STREAK_30: 'Chuỗi 30 ngày' };
  const TT = { AVAILABLE: ['Chưa dùng', 'ta-tag--ok'], RESERVED: ['Đang giữ', 'ta-tag--hot'], USED: ['Đã dùng', ''], EXPIRED: ['Hết hạn', ''], REVOKED: ['Đã thu hồi', 'ta-tag--no'] };
  const loc = { tu: monthStart(), den: today(), sdt: '', nguon: '', trangThai: '', trang: 1 };
  const sub = (cur) => `<nav class="ta-sub" aria-label="Điểm danh">${SUB.map(([k, t]) => `<a href="#/diem-danh${k ? '/' + k : ''}" ${k === cur ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav>`;
  const qs = (extra = {}) => new URLSearchParams(Object.entries({ tu: loc.tu, den: loc.den, ...extra }).filter(([, v]) => v !== '' && v != null)).toString();
  const filters = (more) => `<div class="ta-card"><div class="ta-filters">
    <label>Từ ngày<input type="date" id="fTu" value="${esc(loc.tu)}"></label><label>Đến ngày<input type="date" id="fDen" value="${esc(loc.den)}"></label>
    ${more ? `<label>SĐT khách<input id="fSdt" inputmode="numeric" placeholder="Tìm theo số" value="${esc(loc.sdt)}"></label>` : ''}
    ${more === 'vc' ? `<label>Nguồn<select id="fNguon"><option value="">Tất cả</option>${Object.keys(NGUON).map((k) => `<option value="${k}" ${loc.nguon === k ? 'selected' : ''}>${NGUON[k]}</option>`).join('')}</select></label>
      <label>Trạng thái<select id="fTT"><option value="">Tất cả</option>${Object.keys(TT).map((k) => `<option value="${k}" ${loc.trangThai === k ? 'selected' : ''}>${TT[k][0]}</option>`).join('')}</select></label>` : ''}
    </div><div class="ta-btns"><button class="ta-btn" type="button" id="fGo">Lọc</button><button class="ta-btn ta-btn--light" type="button" id="fAll">Tất cả thời gian</button></div></div>`;
  function readFilters() { loc.tu = ($('#fTu') || {}).value || ''; loc.den = ($('#fDen') || {}).value || ''; loc.sdt = ($('#fSdt') || {}).value || ''; loc.nguon = ($('#fNguon') || {}).value || ''; loc.trangThai = ($('#fTT') || {}).value || ''; loc.trang = 1; }

  async function overview(el) {
    const d = await api('/diem-danh/tong-quan?' + qs());
    if (!d.ok) { el.innerHTML = sub('') + `<div class="ta-card">${empty(d.msg || 'Không tải được')}</div>`; return; }
    el.innerHTML = sub('') + filters() + `<div class="ta-kpis">
      ${kpi('Điểm danh hôm nay', n0(d.todayCount), 'lượt', 'ta-kpi--p')}${kpi('Tháng này', n0(d.monthCount), 'lượt')}${kpi('Khách tham gia', n0(d.participants), 'trong khoảng lọc')}
      ${kpi('Điểm đã phát', n0(d.pointsGiven), '≈ ' + money(d.pointsValue))}${kpi('Voucher đã cấp', n0(d.vouchersIssued), 'trị giá ' + money(d.issuedValue))}
      ${kpi('Tỉ lệ dùng voucher', String(d.useRate).replace('.', ',') + '%', n0(d.used) + ' đã dùng · ' + n0(d.available) + ' còn hiệu lực', 'ta-kpi--g')}
      ${kpi('Chi phí thực tế', money(d.actualCost), 'voucher đã dùng + giá trị điểm đã phát')}</div>
      <div class="ta-2col"><div class="ta-card"><h2>Voucher theo nguồn</h2>${d.bySource.length ? `<div class="ta-tbl"><table><thead><tr><th>Nguồn</th><th class="ta-num">Đã cấp</th><th class="ta-num">Đã dùng</th><th class="ta-num">Giá trị cấp</th></tr></thead><tbody>
        ${d.bySource.map((s) => `<tr><td>${esc(s.label)}</td><td class="ta-num">${n0(s.issued)}</td><td class="ta-num">${n0(s.used)}</td><td class="ta-num">${money(s.value)}</td></tr>`).join('')}</tbody></table></div>` : empty('Chưa có voucher trong khoảng này')}</div>
      <div class="ta-card"><h2>Voucher theo trạng thái</h2><div class="ta-tbl"><table><tbody>${Object.keys(TT).map((k) => `<tr><td>${tag(TT[k][0], TT[k][1])}</td><td class="ta-num">${n0(d.byStatus[k])}</td></tr>`).join('')}</tbody></table></div></div></div>`;
  }

  // ----- Cấu hình -----
  let cfg = null;
  const chk = (id, on, label, hint = '') => `<label class="ta-check"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span>${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span></label>`;
  const inp = (id, label, val, type = 'number', extra = '') => `<label>${esc(label)}<input id="${id}" type="${type}" value="${esc(val ?? '')}" ${extra}></label>`;
  function readCfg() {
    const v = (id) => ($('#' + id) || {}).value; const c = (id) => !!($('#' + id) || {}).checked;
    const special = String(v('cSpecial') || '').split('\n').map((l) => l.split('|').map((x) => x.trim())).filter((x) => x[0]).map(([ngay, ten, diem]) => ({ ngay, ten, diem: Number(diem) || 0 }));
    return { bat: c('cBat'), tuDong: c('cTuDong'), ten: v('cTen'), moTa: v('cMoTa'), mau: v('cMau'), diemNgay: v('cDiem'), hanNgay: v('cHan'), donToiThieu: v('cMin'),
      ngayDoi: { bat: c('cDoiBat'), giaTri: v('cDoi') }, moc: { m10: { bat: c('c10Bat'), giaTri: v('c10') }, m20: { bat: c('c20Bat'), giaTri: v('c20') }, m30: { bat: c('c30Bat'), giaTri: v('c30') } },
      phamVi: { loai: v('cPv'), ds: String(v('cPvDs') || '').split(/[\n,]+/).map((x) => x.trim()).filter(Boolean) }, batDau: v('cTu'), ketThuc: v('cDen'), ketHopHang: c('cKetHop'),
      ngayDacBiet: special, thongBao: v('cThongBao'), theLe: v('cTheLe') };
  }
  function preview() {
    const c = readCfg(); const val = { diem: n0(c.diemNgay), ngayDoi: money(c.ngayDoi.bat ? c.ngayDoi.giaTri : 0), m10: money(c.moc.m10.bat ? c.moc.m10.giaTri : 0), m20: money(c.moc.m20.bat ? c.moc.m20.giaTri : 0), m30: money(c.moc.m30.bat ? c.moc.m30.giaTri : 0), donToiThieu: money(c.donToiThieu), hanNgay: n0(c.hanNgay) };
    $('#cPrev').innerHTML = `<b>${esc(c.ten)}</b><br><span class="ta-muted">${esc(c.moTa)}</span><ul>${String(c.theLe || '').split('\n').filter((x) => x.trim()).map((x) => `<li>${esc(x.replace(/\{(\w+)\}/g, (m, k) => (val[k] != null ? val[k] : m)))}</li>`).join('')}</ul>
      <p class="ta-small" style="margin:6px 0 0">Thông báo: ${esc(String(c.thongBao || '').replace('{diem}', val.diem).replace('{voucher}', ' · Nhận Giảm 10.000đ – Chuỗi 10 ngày'))}</p>`;
  }
  async function config(el) {
    const d = await api('/diem-danh/cau-hinh'); if (!d.ok) { el.innerHTML = sub('cau-hinh') + `<div class="ta-card">${empty(d.msg)}</div>`; return; }
    cfg = d.config; const c = cfg; const ro = can('loyalty.update') ? '' : 'disabled';
    el.innerHTML = sub('cau-hinh') + `<div class="ta-2col"><form class="ta-card" id="cForm"><fieldset ${ro} style="border:0;padding:0;margin:0">
      <h2>Chương trình</h2>${chk('cBat', c.bat, 'Bật chương trình điểm danh')}${chk('cTuDong', c.tuDong, 'Tự điểm danh khi khách đăng nhập', 'Tắt thì khách phải bấm nút ở trang /diem-danh')}
      <div class="ta-grid">${inp('cTen', 'Tên chương trình', c.ten, 'text')}${inp('cMau', 'Màu nhấn', c.mau, 'color')}</div>${inp('cMoTa', 'Mô tả ngắn', c.moTa, 'text')}
      <div class="ta-grid">${inp('cTu', 'Bắt đầu (trống = luôn chạy)', c.batDau, 'date')}${inp('cDen', 'Kết thúc', c.ketThuc, 'date')}</div>
      <h2 style="margin-top:16px">Phần thưởng</h2><div class="ta-grid">${inp('cDiem', 'Điểm mỗi ngày', c.diemNgay, 'number', 'min="0"')}</div>
      <div class="ta-grid">${chk('cDoiBat', c.ngayDoi.bat, 'Voucher ngày đôi')}${inp('cDoi', 'Giá trị (đ)', c.ngayDoi.giaTri, 'number', 'min="0" step="1000"')}</div>
      ${[10, 20, 30].map((m) => `<div class="ta-grid">${chk('c' + m + 'Bat', c.moc['m' + m].bat, 'Voucher chuỗi ' + m + ' ngày')}${inp('c' + m, 'Giá trị (đ)', c.moc['m' + m].giaTri, 'number', 'min="0" step="1000"')}</div>`).join('')}
      <h2 style="margin-top:16px">Điều kiện dùng voucher</h2><div class="ta-grid">${inp('cHan', 'Hạn dùng (ngày)', c.hanNgay, 'number', 'min="1" max="365"')}${inp('cMin', 'Đơn tối thiểu (đ)', c.donToiThieu, 'number', 'min="0" step="1000"')}</div>
      <div class="ta-grid"><label>Phạm vi<select id="cPv">${[['tatca', 'Mọi sản phẩm'], ['danhmuc', 'Theo danh mục'], ['sanpham', 'Theo sản phẩm']].map(([k, t]) => `<option value="${k}" ${c.phamVi.loai === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>Danh sách (slug danh mục / id sản phẩm, cách nhau dấu phẩy)<input id="cPvDs" value="${esc((c.phamVi.ds || []).join(', '))}"></label></div>
      ${chk('cKetHop', c.ketHopHang, 'Cho cộng dồn với ưu đãi hạng thành viên', 'Shop cũ: không cộng dồn, dùng mức có lợi hơn')}
      <h2 style="margin-top:16px">Ngày đặc biệt</h2><label>Mỗi dòng: ngày | tên | số điểm (vd 2026-12-24 | Giáng sinh | 5000)<textarea id="cSpecial" rows="3">${esc((c.ngayDacBiet || []).map((x) => `${x.ngay} | ${x.ten} | ${x.diem}`).join('\n'))}</textarea></label>
      <h2 style="margin-top:16px">Câu chữ</h2>${inp('cThongBao', 'Thông báo sau khi điểm danh ({diem}, {voucher})', c.thongBao, 'text')}
      <label>Thể lệ (mỗi dòng 1 ý; {diem} {ngayDoi} {m10} {m20} {m30} {donToiThieu} {hanNgay})<textarea id="cTheLe" rows="6">${esc(c.theLe)}</textarea></label>
      <div class="ta-btns" style="margin-top:12px">${ro ? '<span class="ta-muted ta-small">Bạn chỉ có quyền xem.</span>' : '<button class="ta-btn" type="submit">Lưu cấu hình</button><button class="ta-btn ta-btn--light" type="button" id="cDefault">Về mặc định</button>'}</div>
      </fieldset></form><div class="ta-card"><h2>Khách sẽ thấy</h2><div class="ta-preview" id="cPrev"></div><p class="ta-small ta-muted">Sửa ở bên trái chỉ đổi khung xem trước; bấm Lưu mới áp dụng cho khách.</p></div></div>`;
    preview();
    $('#cForm').addEventListener('input', preview);
    $('#cForm').addEventListener('submit', async (e) => { e.preventDefault(); const r = await run('/diem-danh/cau-hinh', readCfg(), 'Đã lưu cấu hình điểm danh'); if (r) config(el); });
    const def = $('#cDefault'); if (def) def.addEventListener('click', async () => { const a = await ask({ title: 'Về cấu hình mặc định?', html: 'Các giá trị như shop cũ (1.000 điểm/ngày, ngày đôi 30.000đ, mốc 10k/20k/30k, đơn từ 200.000đ, hạn 30 ngày). Chưa lưu cho tới khi bấm Lưu.' }); if (a.ok) { cfg = d.defaults; const r = await run('/diem-danh/cau-hinh', d.defaults, 'Đã về mặc định'); if (r) config(el); } });
  }

  async function history(el) {
    const d = await api('/diem-danh/lich-su?' + qs({ sdt: loc.sdt, trang: loc.trang }));
    el.innerHTML = sub('lich-su') + filters(true) + `<div class="ta-card"><div class="ta-head"><h2>${d.ok ? n0(d.total) : 0} lượt điểm danh</h2>${csvLink('diem-danh', { tu: loc.tu, den: loc.den, sdt: loc.sdt })}</div>
      ${!d.ok ? empty(d.msg) : !d.list.length ? empty('Chưa có lượt điểm danh') : `<div class="ta-tbl"><table class="ta-cards"><thead><tr><th>Khách</th><th>Ngày</th><th>Lúc</th><th>Nguồn</th><th class="ta-num">Chuỗi</th><th class="ta-num">Điểm</th><th>Phần thưởng</th></tr></thead><tbody>
      ${d.list.map((x) => `<tr><td><b>${esc(x.name || '(chưa có tên)')}</b><br><small>${esc(x.phone)}</small></td><td data-l="Ngày">${esc(x.day.split('-').reverse().join('/'))}</td><td data-l="Lúc">${esc(x.at)}</td><td data-l="Nguồn">${esc(x.source)}</td><td class="ta-num" data-l="Chuỗi">${x.streak}</td><td class="ta-num" data-l="Điểm">${n0(x.points)}</td><td data-l="Phần thưởng"><small>${esc(x.rewards || '—')}</small></td></tr>`).join('')}</tbody></table></div>${pager(d, 'data-pg')}`}</div>`;
  }

  async function vouchers(el) {
    const d = await api('/voucher?' + qs({ sdt: loc.sdt, nguon: loc.nguon, trangThai: loc.trangThai, trang: loc.trang }));
    const upd = can('loyalty.update');
    el.innerHTML = sub('voucher') + filters('vc') + `<div class="ta-card"><div class="ta-head"><h2>${d.ok ? n0(d.total) : 0} voucher</h2>${csvLink('voucher', { tu: loc.tu, den: loc.den, sdt: loc.sdt, nguon: loc.nguon, trangThai: loc.trangThai })}</div>
      ${!d.ok ? empty(d.msg) : !d.list.length ? empty('Không có voucher') : `<div class="ta-tbl"><table class="ta-cards"><thead><tr><th>Mã · khách</th><th>Nguồn</th><th class="ta-num">Giá trị</th><th>Trạng thái</th><th>Cấp / hạn</th><th></th></tr></thead><tbody>
      ${d.list.map((v) => `<tr><td><b>${esc(v.code)}</b><br><small>${esc(v.name || '')} ${esc(v.phone)}</small></td><td data-l="Nguồn">${esc(v.sourceLabel)}<br><small>${esc(v.period)}</small></td><td class="ta-num" data-l="Giá trị">${money(v.value)}<br><small>đơn từ ${money(v.minOrder)}</small></td>
        <td data-l="Trạng thái">${tag((TT[v.status] || [v.status])[0], (TT[v.status] || [])[1])}${v.orderCode ? `<br><small>đơn ${esc(v.orderCode)}</small>` : ''}${v.note ? `<br><small>${esc(v.note)}</small>` : ''}</td>
        <td data-l="Cấp / hạn"><small>${vnDate(v.issuedAt)} → ${vnDate(v.expiresAt)}</small></td>
        <td>${upd && v.status !== 'USED' && v.status !== 'REVOKED' ? `<button class="ta-btn ta-btn--danger ta-btn--sm" type="button" data-revoke="${esc(v.code)}">Thu hồi</button>` : ''}</td></tr>`).join('')}</tbody></table></div>${pager(d, 'data-pg')}`}</div>`;
  }

  const VIEWS = { '': overview, 'cau-hinh': config, 'lich-su': history, voucher: vouchers };
  let cur = ''; let host = null;
  window.TA.tab('diem-danh', 'Điểm danh & voucher', ['loyalty.view'], async (el, s) => { host = el; cur = VIEWS[s] ? s : ''; await VIEWS[cur](el); });
  document.addEventListener('click', async (e) => {
    if (!host || window.TA.current !== 'diem-danh') return;
    if (e.target.id === 'fGo') { readFilters(); VIEWS[cur](host); }
    if (e.target.id === 'fAll') { loc.tu = ''; loc.den = ''; loc.trang = 1; VIEWS[cur](host); }
    const pg = e.target.closest('[data-pg]'); if (pg) { loc.trang = Number(pg.dataset.pg); VIEWS[cur](host); }
    const rv = e.target.closest('[data-revoke]');
    if (rv) {
      const a = await ask({ title: 'Thu hồi voucher ' + rv.dataset.revoke + '?', html: 'Voucher bị thu hồi không bao giờ tự quay lại. Voucher đã dùng không thu hồi được.', ok: 'Thu hồi', danger: true, inputs: [{ id: 'lyDo', label: 'Lý do (bắt buộc)', placeholder: 'vd: tạo tài khoản ảo để nhận voucher' }] });
      if (a.ok && await run(`/voucher/${encodeURIComponent(rv.dataset.revoke)}/thu-hoi`, { reason: a.values.lyDo }, 'Đã thu hồi')) VIEWS[cur](host);
    }
  });
})();
