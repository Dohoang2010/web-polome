/* Quản trị › Đối tác – tab "Hoa hồng & thuế" (kỳ thanh toán theo tháng, đánh dấu đã trả, bảng kê thuế TNCN) và tab "Cấu hình". */
(() => {
  'use strict';
  const { $, esc, money, n0, api, run, ask, tag, kpi, empty, csvLink } = window.AA;
  const AA = window.AA;
  const TAXL = { individual: 'Cá nhân – khấu trừ TNCN', commit08: 'Cam kết 08/CK-TNCN', business: 'DN / HKD xuất hoá đơn' };
  const monthText = (m) => (m ? m.split('-').reverse().join('/') : 'tất cả các tháng');

  /* ================= HOA HỒNG & THUẾ ================= */
  const T = { month: null };
  AA.tab('thanh-toan', 'Hoa hồng & thuế', async (b) => {
    if (T.month == null) T.month = AA.thisMonth();
    const d = await api('/periods?' + new URLSearchParams({ month: T.month }));
    if (!d.ok) { b.innerHTML = `<div class="aa-card">${empty('Chưa tải được', esc(d.msg))}</div>`; return; }
    const pay = AA.perms.pay; const t = d.totals;
    b.innerHTML = `<div class="aa-card"><div class="aa-head"><h2>Kỳ thanh toán – ${esc(monthText(T.month))}</h2>
        <div class="aa-btns">${pay ? '<button class="aa-btn" id="tChot">Chốt kỳ ngay</button>' : ''}${csvLink('tax', { month: T.month }, 'Bảng kê thuế TNCN (CSV)')}</div></div>
        <div class="aa-filters"><label>Tháng chốt kỳ<select id="tMonth"><option value="">Tất cả</option>${d.months.map((m) => `<option value="${m}" ${m === T.month ? 'selected' : ''}>${monthText(m)}</option>`).join('')}</select></label></div>
        <div class="aa-kpis">${kpi('Chờ chuyển khoản', money(t.unpaid), `${n0(d.list.filter((x) => x.status === 'unpaid').length)} kỳ`, 'aa-kpi--p')}
          ${kpi('Đã trả', money(t.paid))}${kpi('Thuế TNCN đã khấu trừ', money(t.tax), 'nộp cho cơ quan thuế', 'aa-kpi--g')}${kpi('Thu nhập tính thuế', money(t.taxable), `hoa hồng ${money(t.gross)}${t.adjustment ? ', trừ ' + money(-t.adjustment) : ''}`)}</div>
        <p class="aa-muted aa-small">Hệ thống tự chốt kỳ từ ngày trả hằng tháng (mặc định ngày 10): gom đơn đã giao quá số ngày đổi trả, trừ khoản hoàn hàng của kỳ trước, tính thuế TNCN. Chuyển khoản xong, nhập mã giao dịch rồi bấm "Đã trả" – đối tác nhận email.</p>
        ${d.masked ? '<p class="aa-note">CCCD và số tài khoản đang được che. Cần quyền thanh toán đối tác để xem đủ.</p>' : ''}
        ${d.list.length ? `<div class="aa-tbl"><table class="aa-cards"><thead><tr><th>Kỳ</th><th>Đối tác / nhận tiền</th><th class="aa-num">Hoa hồng</th><th class="aa-num">Điều chỉnh</th><th class="aa-num">Thuế TNCN</th><th class="aa-num">Thực nhận</th><th>Trạng thái</th></tr></thead><tbody>
          ${d.list.map((x) => `<tr><td><b>${esc(x.date)}</b><br><small>${esc(x.id)} · ${x.orderCount} đơn</small></td>
            <td data-l="Đối tác"><b>${esc(x.partnerCode)}</b> · ${esc(x.name)}<br><small>${esc(x.bankName)} ${esc(x.bankAccount)} · ${esc(x.accountHolder)}<br>${esc(TAXL[x.taxType] || '')} · CCCD/MST ${esc(x.idNumber)}</small></td>
            <td class="aa-num" data-l="Hoa hồng">${money(x.gross)}</td><td class="aa-num" data-l="Điều chỉnh">${x.adjustment ? money(x.adjustment) : '—'}</td>
            <td class="aa-num" data-l="Thuế TNCN">${money(x.tax)}${x.note ? `<br><small>${esc(x.note)}</small>` : ''}</td><td class="aa-num" data-l="Thực nhận"><b>${money(x.net)}</b></td>
            <td data-l="Trạng thái">${x.status === 'paid' ? `${tag('Đã trả', 'aa-tag--ok')}<br><small>${esc(x.paidAt)} · GD ${esc(x.txnRef)}<br>${esc(x.paidBy)}</small>`
              : pay ? `<div class="aa-btns"><input data-gd="${esc(x.id)}" placeholder="Mã giao dịch CK" aria-label="Mã giao dịch kỳ ${esc(x.id)}" style="width:150px;margin:0"><button class="aa-btn aa-btn--sm" data-pay="${esc(x.id)}">Đã trả</button></div>` : tag('Chờ trả', 'aa-tag--hot')}</td></tr>`).join('')}
        </tbody></table></div>` : empty('Chưa có kỳ thanh toán trong tháng này', 'Kỳ được chốt vào ngày trả khi có đơn đủ điều kiện.')}</div>
      <div class="aa-card"><h2>Thuế TNCN – việc shop cần làm</h2><ul class="aa-guide">
        <li>Khấu trừ <b>10%</b> trên khoản chi từ <b>2.000.000đ/lần</b> cho cá nhân không ký hợp đồng lao động. Hệ thống cũ dựa trên <b>Thông tư 111/2013/TT-BTC, Điều 25</b>. Tỉ lệ và ngưỡng chỉnh ở tab Cấu hình.</li>
        <li>Không khấu trừ khi đối tác nộp <b>bản cam kết 08/CK-TNCN</b> (đủ điều kiện về thu nhập) hoặc là <b>doanh nghiệp / hộ kinh doanh xuất hoá đơn</b>. Đổi hình thức ở tab Đối tác.</li>
        <li>Cấp <b>chứng từ khấu trừ thuế TNCN</b> cho đối tác khi được yêu cầu (chứng từ điện tử theo Nghị định 123/2020/NĐ-CP, qua phần mềm hoá đơn / chứng từ điện tử của shop).</li>
        <li>Kê khai tờ khai <b>05/KK-TNCN</b> theo kỳ khai thuế và quyết toán <b>05/QTT-TNCN</b> cuối năm. File "Bảng kê thuế TNCN" có đủ cột họ tên, CCCD/MST, thu nhập, thuế đã khấu trừ.</li>
        <li><i>Đây không phải tư vấn pháp lý. Quy định thuế có thể đã thay đổi – kế toán của shop cần xác nhận mức khấu trừ, ngưỡng và mẫu biểu đang áp dụng.</i></li></ul></div>`;
    b.oninput = null;
    b.onchange = (e) => { if (e.target.id === 'tMonth') { T.month = e.target.value; AA.refresh(); } };
    b.onclick = async (e) => {
      if (e.target.id === 'tChot') {
        if (!(await ask({ title: 'Chốt kỳ thanh toán ngay?', html: 'Gom đơn đã giao quá số ngày đổi trả của mọi đối tác thành kỳ mới. Bình thường hệ thống tự chốt vào ngày trả hằng tháng.', ok: 'Chốt kỳ' })).ok) return;
        const r = await run('/periods/close', {}); if (r) { AA.toast(r.count ? `Đã chốt ${r.count} kỳ` : 'Chưa có đơn nào đủ điều kiện'); T.month = AA.thisMonth(); AA.refresh(); }
        return;
      }
      const p = e.target.closest('[data-pay]'); if (!p) return;
      const id = p.dataset.pay; const gd = ($(`[data-gd="${CSS.escape(id)}"]`) || {}).value || '';
      if (gd.trim().length < 3) return AA.toast('Nhập mã giao dịch chuyển khoản', true);
      const x = d.list.find((y) => y.id === id);
      if (!(await ask({ title: 'Xác nhận đã chuyển khoản?', html: `Kỳ <b>${esc(x.id)}</b> – <b>${money(x.net)}</b> tới ${esc(x.bankName)} ${esc(x.bankAccount)} (${esc(x.accountHolder)}).<br>Mã GD: ${esc(gd)}<br><small>Đối tác nhận email xác nhận.</small>`, ok: 'Đã trả' })).ok) return;
      if (await run(`/periods/${encodeURIComponent(id)}/pay`, { txnRef: gd.trim() }, 'Đã ghi nhận thanh toán')) AA.refresh();
    };
  });

  /* ================= CẤU HÌNH ================= */
  AA.tab('cau-hinh', 'Cấu hình', async (b) => {
    const [d, lg] = await Promise.all([api('/config'), api('/log')]);
    if (!d.ok) { b.innerHTML = `<div class="aa-card">${empty('Chưa tải được', esc(d.msg))}</div>`; return; }
    const c = d.config; const dis = AA.perms.settings ? '' : 'disabled';
    const num = (id, label, v, min, max, step = 1) => `<label>${label}<input id="${id}" type="number" min="${min}" max="${max}" step="${step}" value="${esc(v)}" ${dis}></label>`;
    const when = (ms) => new Date(ms).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });
    b.innerHTML = `<div class="aa-card" style="max-width:820px"><h2>Chương trình đối tác</h2>
      <label class="aa-check"><input type="checkbox" id="kBat" ${c.enabled ? 'checked' : ''} ${dis}><span>Bật chương trình<small>Tắt: không ghi nhận lượt bấm / đơn mới. Đơn đã ghi nhận vẫn xử lý và trả bình thường.</small></span></label>
      <h3>% hoa hồng mặc định theo nguồn (% tiền hàng khách trả)</h3>
      <div class="aa-grid">${num('kLink', 'Qua link (cùng máy)', c.rates.link, 0, 50, 0.5)}${num('kKhac', 'Qua link – khác máy (nối SĐT)', c.rates.other_device, 0, 50, 0.5)}
        ${num('kZalo', 'Zalo có mã đối tác (gán tay)', c.rates.zalo, 0, 50, 0.5)}${num('kTay', 'Gán tay khác', c.rates.manual, 0, 50, 0.5)}</div>
      <p class="aa-muted aa-small">Dùng khi sản phẩm / nhóm hàng không có % riêng, và cho đơn gán tay không ghi sản phẩm.</p>
      <h3>Thời gian</h3>
      <div class="aa-grid">${num('kNgay', 'Hạn ghi nhận sau lượt bấm gần nhất (ngày)', c.windowDays, 1, 90)}${num('kDoiTra', 'Chờ hết đổi trả sau khi giao (ngày)', c.returnDays, 0, 60)}${num('kNgayTra', 'Ngày chốt / trả hằng tháng', c.payDay, 1, 28)}</div>
      <h3>Thuế TNCN</h3>
      <div class="aa-grid">${num('kThue', 'Tỉ lệ khấu trừ (%)', c.taxRate, 0, 50, 0.5)}${num('kNguong', 'Khấu trừ khi khoản trả từ (đồng)', c.taxThreshold, 0, 1e9, 100000)}</div>
      <h3>Nội dung trang đối tác</h3>
      <label>Lời giới thiệu<textarea id="kGioiThieu" rows="2" maxlength="500" ${dis}>${esc(c.intro)}</textarea></label>
      <label style="margin-top:10px">Cơ chế hoa hồng hiển thị cho đối tác<textarea id="kCoChe" rows="6" maxlength="3000" ${dis}>${esc(c.mechanism)}</textarea></label>
      <p class="aa-muted aa-small">Mỗi dòng là một ý. Viết <code>**chữ**</code> để in đậm. Đổi số ngày / ngày trả ở trên thì sửa cả câu chữ ở đây cho khớp.</p>
      <label class="aa-check"><input type="checkbox" id="kChiSp" ${c.onlyListedProducts ? 'checked' : ''} ${dis}><span>Chỉ sản phẩm / nhóm hàng đã thêm ở tab "Hoa hồng sản phẩm" mới có hoa hồng<small>Tắt: mọi sản phẩm đều có hoa hồng theo % mặc định của nguồn.</small></span></label>
      <label class="aa-check"><input type="checkbox" id="kHien" ${c.showRates ? 'checked' : ''} ${dis}><span>Hiện bảng % theo nguồn trên trang đối tác<small>Tắt: đối tác chỉ thấy nội dung cơ chế ở trên.</small></span></label>
      ${dis ? '<p class="aa-muted">Bạn chỉ có quyền xem.</p>' : '<div class="aa-btns" style="margin-top:12px"><button class="aa-btn" id="kLuu">Lưu cấu hình</button></div>'}
      <p class="aa-muted aa-small">Đơn đã ghi nhận giữ % lúc đặt; thay đổi chỉ áp dụng cho đơn mới. Mọi thay đổi ghi vào nhật ký.</p></div>
      <details class="aa-card"><summary>Nhật ký thao tác (200 dòng gần nhất)</summary>
        ${lg.ok && lg.list.length ? `<div class="aa-tbl" style="margin-top:10px"><table><thead><tr><th>Lúc</th><th>Mục</th><th>Nội dung</th><th>Người làm</th></tr></thead><tbody>
          ${lg.list.map((x) => `<tr><td class="aa-small" style="white-space:nowrap">${esc(when(x.at))}</td><td>${esc(x.area)}</td><td>${esc(x.text)}</td><td>${esc(x.by)}</td></tr>`).join('')}</tbody></table></div>` : empty('Chưa có nhật ký')}</details>`;
    b.oninput = null; b.onchange = null;
    b.onclick = async (e) => {
      if (e.target.id !== 'kLuu') return;
      const v = (id) => $('#' + id).value;
      const p = { enabled: $('#kBat').checked, rates: { link: v('kLink'), other_device: v('kKhac'), zalo: v('kZalo'), manual: v('kTay') }, windowDays: v('kNgay'), returnDays: v('kDoiTra'), payDay: v('kNgayTra'),
        taxRate: v('kThue'), taxThreshold: v('kNguong'), intro: v('kGioiThieu'), mechanism: v('kCoChe'), onlyListedProducts: $('#kChiSp').checked, showRates: $('#kHien').checked };
      if (!(await ask({ title: 'Lưu cấu hình đối tác?', html: `Hoa hồng: link ${esc(p.rates.link)}% · khác máy ${esc(p.rates.other_device)}% · Zalo ${esc(p.rates.zalo)}% · gán tay ${esc(p.rates.manual)}%<br>Hạn ${esc(p.windowDays)} ngày · đổi trả ${esc(p.returnDays)} ngày · trả ngày ${esc(p.payDay)} · thuế ${esc(p.taxRate)}% từ ${money(p.taxThreshold)}${p.enabled ? '' : '<br><b>Chương trình sẽ TẠM DỪNG.</b>'}`, ok: 'Lưu' })).ok) return;
      if (await run('/config', p, 'Đã lưu cấu hình')) AA.refresh();
    };
  });
})();
