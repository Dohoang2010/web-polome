/* Trang /doi-tac – phần chung: gọi API, giới thiệu, đăng ký, trạng thái chờ duyệt.
   Bảng điều khiển của đối tác đã duyệt nằm ở doi-tac-dash.js (window.AFF_DASH). */
(() => {
  'use strict';
  const S = document.currentScript || {};
  const CFG = { login: S.dataset?.login || '/dang-nhap', signup: S.dataset?.signup || '/dang-ky', hotline: S.dataset?.hotline || '', email: S.dataset?.email || '' };
  const API = '/api/doi-tac';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => (Number(n) || 0).toLocaleString('vi-VN') + '₫';
  const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  async function api(path, body) {
    const opt = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' } : { credentials: 'same-origin' };
    try { const r = await fetch(API + path, opt); const j = await r.json().catch(() => ({})); return j && typeof j === 'object' && 'ok' in j ? j : { ok: false, msg: 'Lỗi máy chủ (' + r.status + ')' }; }
    catch { return { ok: false, msg: 'Không kết nối được, kiểm tra mạng rồi thử lại.' }; }
  }
  let toastT;
  function toast(msg) { const t = $('#affToast'); if (!t) return; t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2600); }
  /** Copy được cả trên http (trình duyệt chặn navigator.clipboard khi chưa có HTTPS). */
  async function copy(text) {
    try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch { /* dùng cách dự phòng */ }
    const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } ta.remove(); return ok;
  }
  const contact = () => `${CFG.hotline ? 'gọi <a href="tel:' + esc(CFG.hotline.replace(/\s/g, '')) + '">' + esc(CFG.hotline) + '</a>' : ''}${CFG.hotline && CFG.email ? ' hoặc ' : ''}${CFG.email ? 'email <a href="mailto:' + esc(CFG.email) + '">' + esc(CFG.email) + '</a>' : ''}`;
  window.AFF_UI = { $, esc, money, rich, api, toast, copy, contact, CFG };

  const TAX = {
    individual: ['Cá nhân – shop khấu trừ thuế TNCN', ''],
    commit08: ['Cá nhân đã có cam kết 08/CK-TNCN', 'Chọn nếu tổng thu nhập cả năm của bạn chưa tới mức phải nộp thuế và bạn sẽ gửi shop mẫu 08/CK-TNCN.'],
    business: ['Doanh nghiệp / hộ kinh doanh (xuất hoá đơn)', ''],
  };

  /* ---------- Phần giới thiệu theo cấu hình shop ---------- */
  function renderInfo(info) {
    if (!info || !info.ok) return;
    if (info.intro) $('#affIntro').textContent = info.intro;
    $('#affFactPay').textContent = `Thanh toán ngày ${info.payDay} hằng tháng`;
    const lines = String(info.mechanism || '').split('\n').map((x) => x.trim()).filter(Boolean);
    if (lines.length) $('#affRules').innerHTML = lines.map((x) => `<li>${rich(x)}</li>`).join('');
    const box = $('#affRates');
    if (info.showRates && info.rates) {
      box.innerHTML = [['link', 'Khách bấm link rồi mua'], ['other_device', 'Bấm link, mua ở máy khác'], ['zalo', 'Đặt qua Zalo có mã của bạn'], ['manual', 'Shop ghi nhận giúp']]
        .map(([k, t]) => `<dt>${t}</dt><dd>${esc(String(info.rates[k]).replace('.', ','))}%</dd>`).join('');
      box.hidden = false;
    }
    if (!info.enabled) $('#affSide').insertAdjacentHTML('afterbegin', '<div class="aff-card aff-error" role="status">Chương trình đối tác đang tạm dừng. Đơn đã ghi nhận vẫn được xử lý và trả bình thường.</div>');
  }

  /* ---------- Cột bên: chưa đăng nhập / form đăng ký / trạng thái ---------- */
  const side = (html) => { $('#affSide').innerHTML = html; };

  function sideLogin() {
    side(`<section class="aff-card" aria-labelledby="affJoinH"><h2 id="affJoinH">Đăng ký đối tác</h2>
      <p>Bạn đăng nhập tài khoản Polome để đăng ký. Chưa có tài khoản thì tạo mới, chỉ cần số điện thoại.</p>
      <div class="aff-btns"><a class="aff-btn aff-btn--lg aff-btn--block" href="${esc(CFG.login)}">Đăng nhập để đăng ký</a>
      <a class="aff-btn aff-btn--ghost aff-btn--block" href="${esc(CFG.signup)}">Tạo tài khoản Polome</a></div></section>`);
  }

  function sideForm(u) {
    side(`<section class="aff-card" aria-labelledby="affFormH"><h2 id="affFormH">Đăng ký đối tác</h2>
    <form id="affForm" class="aff-form" novalidate>
      <label class="aff-field">Họ tên *<input class="aff-input" name="name" autocomplete="name" required value="${esc(u.name)}"></label>
      <div class="aff-row2">
        <label class="aff-field">Số điện thoại<input class="aff-input" name="phone" value="${esc(u.phone)}" readonly><small>Theo tài khoản đang đăng nhập.</small></label>
        <label class="aff-field">Email *<input class="aff-input" name="email" type="email" autocomplete="email" required value="${esc(u.email)}"><small>Shop báo kết quả duyệt qua email.</small></label>
      </div>
      <label class="aff-field">Mã đối tác mong muốn<input class="aff-input" name="code" maxlength="12" autocapitalize="characters" placeholder="VD: MEBAP"><small>3–12 chữ hoặc số, không dấu. Để trống thì shop tự tạo.</small></label>
      <label class="aff-field">Kênh bán của bạn<input class="aff-input" name="channel" placeholder="Link Facebook, TikTok, nhóm Zalo…"></label>
      <div class="aff-row2">
        <label class="aff-field">Ngân hàng *<input class="aff-input" name="bankName" required placeholder="VD: Vietcombank"></label>
        <label class="aff-field">Số tài khoản *<input class="aff-input" name="bankAccount" inputmode="numeric" required></label>
      </div>
      <label class="aff-field">Chủ tài khoản<input class="aff-input" name="accountHolder" autocapitalize="characters" placeholder="Viết hoa không dấu (để trống = họ tên)"></label>
      <label class="aff-field">Số CCCD hoặc mã số thuế *<input class="aff-input" name="idNumber" inputmode="numeric" required><small>Dùng để khấu trừ và cấp chứng từ khấu trừ thuế TNCN theo quy định. Chỉ người phụ trách thanh toán của shop xem được.</small></label>
      <fieldset class="aff-field"><legend>Hình thức nhận thu nhập</legend>
        ${Object.entries(TAX).map(([k, [t, h]], i) => `<label class="aff-check"><input type="radio" name="taxType" value="${k}" ${i ? '' : 'checked'}><span>${t}${h ? `<br><small class="aff-hint">${h}</small>` : ''}</span></label>`).join('')}
      </fieldset>
      <label class="aff-check"><input type="checkbox" name="agree"><span>Tôi đã đọc và đồng ý cơ chế hoa hồng bên cạnh.</span></label>
      <label class="aff-check"><input type="checkbox" name="consent"><span>Tôi đồng ý cho Polome dùng số CCCD / mã số thuế và tài khoản ngân hàng ở trên <b>chỉ</b> để trả hoa hồng và khai thuế TNCN.</span></label>
      <div class="aff-error" id="affErr" role="alert" hidden></div>
      <button class="aff-btn aff-btn--lg aff-btn--block" type="submit">Gửi đăng ký</button>
    </form></section>`);
  }

  function sideStatus(p) {
    const m = {
      pending: ['…', 'Đăng ký đang chờ duyệt', `Mã đối tác dự kiến: <b>${esc(p.code)}</b>. Shop sẽ duyệt và báo qua email. Cần gấp thì ${contact()}.`],
      rejected: ['!', 'Đăng ký chưa được duyệt', `${p.note ? 'Lý do: ' + esc(p.note) + '<br>' : ''}Cần hỗ trợ thì ${contact()}.`],
      locked: ['!', 'Tài khoản đối tác đang tạm khoá', `Link của bạn tạm ngừng ghi nhận đơn mới. Hoa hồng đã phát sinh vẫn được trả. Liên hệ shop: ${contact()}.`],
    }[p.status] || ['!', p.statusLabel || 'Không rõ trạng thái', contact()];
    side(`<section class="aff-card aff-state"><div class="aff-icon" aria-hidden="true">${m[0]}</div><h2>${m[1]}</h2><p>${m[2]}</p></section>`);
  }

  document.addEventListener('submit', async (e) => {
    if (e.target.id !== 'affForm') return;
    e.preventDefault();
    const f = e.target; const v = Object.fromEntries(new FormData(f).entries()); const btn = $('button[type=submit]', f); const err = $('#affErr');
    const show = (m) => { err.textContent = m; err.hidden = !m; if (m) err.scrollIntoView({ block: 'nearest' }); };
    if (!v.name || v.name.trim().length < 2) return show('Bạn nhập họ tên nhé.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email || '')) return show('Email chưa đúng.');
    if (v.code && !/^[A-Za-z0-9]{3,12}$/.test(v.code.trim())) return show('Mã đối tác 3–12 chữ hoặc số, không dấu.');
    if (!v.bankName || !v.bankAccount) return show('Bạn nhập ngân hàng và số tài khoản nhận hoa hồng.');
    if (!v.idNumber) return show('Bạn nhập số CCCD hoặc mã số thuế.');
    if (!v.agree) return show('Bạn đánh dấu đồng ý cơ chế hoa hồng nhé.');
    if (!v.consent) return show('Bạn đánh dấu đồng ý cho shop dùng CCCD và tài khoản ngân hàng để trả tiền, khai thuế.');
    show(''); btn.disabled = true; btn.textContent = 'Đang gửi…';
    const r = await api('/register', { ...v, agree: true, consent: true });
    btn.disabled = false; btn.textContent = 'Gửi đăng ký';
    if (!r.ok) return show(r.msg || 'Chưa gửi được, thử lại sau.');
    sideStatus({ status: 'pending', code: r.code });
    toast(r.msg || 'Đã gửi đăng ký');
  });

  async function load() {
    const [info, me] = await Promise.all([api('/public'), api('/me')]);
    renderInfo(info);
    if (!me.ok) { side(`<div class="aff-card aff-error" role="alert">${esc(me.msg || 'Chưa tải được trang đối tác.')} <button class="aff-btn aff-btn--sm" type="button" id="affRetry">Thử lại</button></div>`); return; }
    if (me.dashboard && window.AFF_DASH) return window.AFF_DASH.render(me.dashboard);
    if (!me.user) return sideLogin();
    if (!me.partner) return sideForm(me.user);
    return sideStatus(me.partner);
  }
  document.addEventListener('click', (e) => { if (e.target.id === 'affRetry') load(); });
  load();
})();
