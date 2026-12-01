/* =====================================================================
   ĐO CHỈ SỐ CHO BÉ (chuẩn WHO) – WIDGET CHO POLOME
   Gắn: <link rel="stylesheet" href="/do-chi-so/do-chi-so.css">
        <div data-do-chi-so></div>
        <script src="/do-chi-so/do-chi-so.js" defer></script>
   Script tự nạp các tệp cùng thư mục: cau-hinh.js, noi-dung.js, tinh-toan.js, goi-y.js, ve.js, who-growth.js.
   Số đo của bé chỉ lưu trong localStorage của máy khách (khi mẹ tích "Lưu thông tin bé"), không tự gửi đi đâu.
   Chỉ khi mẹ bấm "Nhờ tư vấn cho bé" VÀ tích đồng ý thì số đo + SĐT mới gửi tới apiTuVan.
   ===================================================================== */
(function () {
  'use strict';
  const NS = (window.PolomeDCS = window.PolomeDCS || {});
  if (NS.mount) return; // đã nạp
  const VER = '20261202';
  const me = document.currentScript;
  const GOC = me && me.src ? me.src.replace(/[^/]*$/, '') : '/do-chi-so/';
  const TEP = [['cauHinh', 'cau-hinh.js'], ['noiDung', 'noi-dung.js'], ['tinh', 'tinh-toan.js'], ['goiY', 'goi-y.js'], ['ve', 've.js'], ['WHO', 'who-growth.js']];

  const napScript = (src) => new Promise((ok, loi) => {
    const s = document.createElement('script');
    s.src = src; s.async = false;
    s.onload = ok; s.onerror = () => loi(new Error('Không tải được ' + src));
    document.head.appendChild(s);
  });
  let napP = null;
  const napTatCa = () => napP || (napP = Promise.all(TEP.filter(([k]) => !NS[k]).map(([, f]) => napScript(`${GOC}${f}?v=${VER}`)))
    .catch((e) => { napP = null; throw e; }));

  /* ---------------- Lưu trên máy (localStorage) ---------------- */
  const khoa = () => NS.cauHinh.khoaLuu;
  function docHoSo() {
    try {
      const d = JSON.parse(localStorage.getItem(khoa()) || 'null');
      return d && d.dob && (d.sex === 1 || d.sex === 2) && Array.isArray(d.log) && d.log.length ? d : null;
    } catch { return null; }
  }
  function ghiHoSo(d) { try { localStorage.setItem(khoa(), JSON.stringify(d)); return true; } catch { return false; } }
  function xoaHoSo() { try { localStorage.removeItem(khoa()); } catch { /* chế độ ẩn danh */ } }
  const cungBe = (a, b) => !!a && !!b && a.sex === b.sex && a.dob === b.dob;

  /* Sự kiện cho dev gắn thống kê: KHÔNG kèm tên, ngày sinh hay số đo của bé */
  const bao = (loai, them) => { try { document.dispatchEvent(new CustomEvent('polome:do-chi-so', { detail: Object.assign({ loai }, them || {}) })); } catch { /* bỏ qua */ } };

  /* ---------------- Một widget ---------------- */
  function taoWidget(root) {
    const t = NS.tinh, ND = NS.noiDung, CH = NS.cauHinh, CB = ND.CAU_BAT_BUOC, esc = t.esc;
    const st = { tam: null, formMo: false, bieuDo: 'hfa', hienTai: null, rongBD: 0, thongTin: null, canhBao: false };
    root.classList.add('dcs');
    root.innerHTML = '<div class="dcs-head" data-dcs-head></div><div data-dcs-form-wrap></div><div class="dcs-kq" data-dcs-kq aria-live="polite"></div>';
    const $ = (s) => root.querySelector(s);
    const homNay = () => t.isoNgay(new Date());
    const hoSo = () => st.tam || docHoSo();

    /* ---- Phần đầu: giới thiệu (chưa đo) hoặc lời chào + nút (đã có số đo) ---- */
    function veDau() {
      const hs = hoSo(), o = $('[data-dcs-head]');
      if (!hs) {
        o.innerHTML = `<div class="dcs-intro">
          <p class="dcs-eyebrow">Miễn phí · chuẩn WHO</p>
          <h2 class="dcs-title">Đo chỉ số cho bé</h2>
          <p class="dcs-sub">Mẹ nhập giới tính, ngày sinh, chiều cao, cân nặng của bé để so với chuẩn tăng trưởng của Tổ chức Y tế Thế giới (WHO), xem bé cần gì mỗi ngày và chọn món hợp tuổi.</p>
          <ul class="dcs-trust"><li>Chuẩn WHO cho bé 0–19 tuổi</li><li>Số đo chỉ lưu trên máy của mẹ</li><li>${CB.thamKhao}</li></ul>
        </div>`;
        st.formMo = true;
        return;
      }
      const lan = hs.log[hs.log.length - 1], ten = t.tenBe(hs), k = t.danhGia(hs, lan);
      const daLuu = docHoSo();
      o.innerHTML = `<div class="dcs-hi">
        <h2 class="dcs-title">${st.tam ? `Kết quả tra cứu của ${ten}` : `Chào mẹ của ${ten}`}</h2>
        <p class="dcs-sub">${st.tam ? 'Số đo' : 'Lần đo gần nhất'} ngày ${t.hienNgay(lan.d)}: <b>${t.so(lan.h)} cm</b>, <b>${t.so(lan.w)} kg</b> (${t.tuoiChu(hs.dob, lan.d)}).${st.tam ? ' <span class="dcs-tag">Chưa lưu</span>' : ''}</p>
        ${k ? `<div class="dcs-pills">${['wfa', 'hfa', 'bfa'].filter((i) => k.chiSo[i]).map((i) => `<span class="dcs-pill dcs-tone--${k.chiSo[i].tone}">${t.TEN_CHI_SO[i].replace(' theo tuổi', '')}: ${k.chiSo[i].label}</span>`).join('')}</div>` : ''}
        <div class="dcs-acts">
          <button class="dcs-btn" type="button" data-dcs-mo aria-expanded="${st.formMo}">${st.tam ? 'Tra cứu bé khác' : 'Đo lần mới'}</button>
          ${st.tam ? '<button class="dcs-btn dcs-btn--alt" type="button" data-dcs-luu>Lưu thông tin bé</button>' : ''}
          ${st.tam && daLuu ? '<button class="dcs-btn dcs-btn--ghost" type="button" data-dcs-ve>Về bé đã lưu</button>' : ''}
          ${!st.tam && daLuu ? '<button class="dcs-btn dcs-btn--ghost" type="button" data-dcs-xoa>Xoá thông tin bé trên máy này</button>' : ''}
        </div>
      </div>`;
    }

    /* ---- Form nhập (hiện ngay khi chưa có số đo; bấm "Đo lần mới" để mở) ---- */
    function veForm() {
      const wrap = $('[data-dcs-form-wrap]');
      if (!st.formMo) { wrap.innerHTML = ''; return; }
      const daLuu = docHoSo(), hs = st.tam || daLuu || {};
      const nay = homNay(), [y, m, d] = nay.split('-');
      const min = `${Number(y) - 19}-${m}-${d}`;
      wrap.innerHTML = `<form class="dcs-form" data-dcs-form novalidate>
        <h3 class="dcs-form__t">Thông tin của bé</h3>
        <div class="dcs-field"><label for="dcsTen">Tên bé (không bắt buộc)</label><input class="dcs-input" id="dcsTen" name="name" maxlength="30" autocomplete="off" value="${esc(hs.name || '')}"></div>
        <fieldset class="dcs-field dcs-sex" aria-describedby="dcsLoiSex"><legend>Giới tính <span aria-hidden="true">*</span></legend>
          <label class="dcs-chip"><input type="radio" name="sex" value="1" ${hs.sex === 1 ? 'checked' : ''}><span>Bé trai</span></label>
          <label class="dcs-chip"><input type="radio" name="sex" value="2" ${hs.sex === 2 ? 'checked' : ''}><span>Bé gái</span></label>
          <p class="dcs-err" id="dcsLoiSex" data-err="sex"></p>
        </fieldset>
        <div class="dcs-field"><label for="dcsDob">Ngày sinh <span aria-hidden="true">*</span></label><input class="dcs-input" id="dcsDob" name="dob" type="date" min="${min}" max="${nay}" value="${esc(hs.dob || '')}" required aria-describedby="dcsLoiDob"><p class="dcs-err" id="dcsLoiDob" data-err="dob"></p></div>
        <div class="dcs-row">
          <div class="dcs-field"><label for="dcsH">Chiều cao (cm) <span aria-hidden="true">*</span></label><input class="dcs-input" id="dcsH" name="h" inputmode="decimal" autocomplete="off" placeholder="VD: 82,5" required aria-describedby="dcsHelpH dcsLoiH"><small class="dcs-help" id="dcsHelpH">Dưới 2 tuổi đo nằm, từ 2 tuổi đo đứng</small><p class="dcs-err" id="dcsLoiH" data-err="h"></p></div>
          <div class="dcs-field"><label for="dcsW">Cân nặng (kg) <span aria-hidden="true">*</span></label><input class="dcs-input" id="dcsW" name="w" inputmode="decimal" autocomplete="off" placeholder="VD: 11,2" required aria-describedby="dcsLoiW"><p class="dcs-err" id="dcsLoiW" data-err="w"></p></div>
        </div>
        <label class="dcs-check"><input type="checkbox" name="luu" value="1" ${daLuu ? 'checked' : ''}><span><b>Lưu thông tin bé trên máy này để theo dõi lần sau</b><small>Không tích: chỉ xem kết quả (tra hộ người thân, bạn bè), không lưu lại.</small></span></label>
        <p class="dcs-privacy">${CB.riengTu}</p>
        <button class="dcs-btn dcs-btn--lg dcs-btn--block" type="submit">Xem kết quả</button>
      </form>`;
    }

    function ve() { veDau(); veForm(); veKetQua(); }

    /* ---- Kết quả ---- */
    function veKetQua() {
      const o = $('[data-dcs-kq]'), hs = hoSo();
      if (!hs) { o.innerHTML = ''; st.hienTai = null; return; }
      const lan = hs.log[hs.log.length - 1], truoc = hs.log.length > 1 ? hs.log[hs.log.length - 2] : null;
      const k = t.danhGia(hs, lan), c = k.chiSo, dg = t.danhGiaChiTiet(hs, k);
      const Ten = t.hoaDau(t.tenBe(hs));
      const canhBao = Object.values(c).filter((x) => x.tone === 'warn' || x.tone === 'bad');
      const nhanXet = canhBao.length
        ? `${Ten} cần chú ý: ${canhBao.map((x) => `${t.TEN_CHI_SO[x.ind].replace(/^C/, 'c')} ở mức <b>${x.label.toLowerCase()}</b>`).join(', ')}.`
        : `${Ten} đang phát triển trong chuẩn WHO.`;
      const chenh = (a, b) => { const x = a - b; return `${x >= 0 ? '+' : '−'}${t.so(Math.abs(x))}`; };
      const bd = ['hfa', 'wfa', 'bfa'].filter((i) => c[i]);
      if (!bd.includes(st.bieuDo)) st.bieuDo = bd[0];
      const g = NS.goiY.chonSanPham(k, CH, ND, st.thongTin);
      const loi = k.tinhTrang.map((x) => `<p>${ND.TINH_TRANG[x].loi}</p>`).join('');
      const goiY = NS.ve.khoiGoiY(hs, k, g, CH, st.thongTin).replace('__TU_VAN__', NS.ve.khoiTuVan(hs, CH));
      o.innerHTML = `
        <div class="dcs-res__head">
          <h3 tabindex="-1" data-dcs-kq-tieu-de>Kết quả của ${t.tenBe(hs)}</h3>
          <p>${t.hoaDau(t.gioi(hs.sex))}, ${t.tuoiChu(hs.dob, lan.d)}, đo ngày ${t.hienNgay(lan.d)}. BMI ${t.so(k.bmi)}.</p>
          <p class="dcs-note-ref">${CB.thamKhao}</p>
        </div>
        <p class="dcs-verdict dcs-tone--${canhBao.length ? 'warn' : 'good'}">${nhanXet}${truoc ? ` So với lần đo ${t.hienNgay(truoc.d)}: ${chenh(lan.h, truoc.h)} cm, ${chenh(lan.w, truoc.w)} kg.` : ''}</p>
        <div class="dcs-metrics dcs-metrics--${bd.length}">${bd.map((i) => NS.ve.oChiSo(c[i], hs, k)).join('')}</div>
        ${!c.wfa ? '<p class="dcs-note">WHO chỉ dùng cân nặng theo tuổi cho trẻ dưới 10 tuổi, trên 10 tuổi mẹ xem chỉ số BMI.</p>' : ''}
        <section class="dcs-block dcs-eval" aria-labelledby="dcsDg">
          <div class="dcs-block__head"><h3 id="dcsDg">Đánh giá chi tiết</h3></div>
          <p class="dcs-eval__tong dcs-tone--${dg.tone}">${dg.tong}</p>
          <ul class="dcs-eval__ds">${dg.dong.map((d) => `<li class="dcs-tone--${d.tone}"><div class="dcs-eval__dau"><span>${d.ten}</span><b>${d.so}</b></div><p><span class="dcs-eval__so">${d.chi}</span> ${d.txt}</p></li>`).join('')}</ul>
          ${dg.da ? `<p class="dcs-eval__da"><b>Đà tăng trưởng:</b> ${dg.da}</p>` : ''}
          <div class="dcs-advice"><b>Lời khuyên cho mẹ</b>${loi}</div>
        </section>
        <section class="dcs-block dcs-chart" aria-labelledby="dcsBd">
          <div class="dcs-block__head"><h3 id="dcsBd">Biểu đồ tăng trưởng</h3>
            <div class="dcs-tabs" role="tablist" aria-label="Chọn biểu đồ">${bd.map((i) => `<button class="dcs-tab" type="button" role="tab" id="dcsTab-${i}" aria-controls="dcsChart" aria-selected="${i === st.bieuDo}" tabindex="${i === st.bieuDo ? 0 : -1}" data-dcs-bd="${i}">${t.TEN_CHI_SO[i].replace(' theo tuổi', '')}</button>`).join('')}</div>
          </div>
          <div class="dcs-chart__body">
            <div id="dcsChart" role="tabpanel" aria-labelledby="dcsTab-${st.bieuDo}" data-dcs-chart></div>
            <div class="dcs-chart__side">
              <p class="dcs-legend"><span><i class="dcs-sw dcs-sw--band"></i>Vùng chuẩn WHO (−2SD đến +2SD)</span><span><i class="dcs-sw dcs-sw--line"></i>Mức trung bình</span><span><i class="dcs-sw dcs-sw--dot"></i>Số đo của bé</span></p>
              <p class="dcs-chart__tip">Chấm cam nằm trong vùng xanh là bé đạt chuẩn. Mẹ đo lại mỗi 1-3 tháng: các chấm nối thành đường đi song song với đường trung bình nghĩa là bé lớn đều.</p>
            </div>
          </div>
        </section>
        ${NS.ve.khoiDinhDuong(hs, k)}
        ${NS.ve.khoiAn(hs, k)}
        ${NS.ve.khoiVanDong(hs, k)}
        ${goiY}
        <div class="dcs-foot">
          <p>Kết quả dựa trên chuẩn tăng trưởng của WHO. <b>${CB.thamKhao}</b> Sản phẩm dinh dưỡng không phải là thuốc.</p>
          <div class="dcs-acts">
            ${CH.shop.zalo ? `<a class="dcs-btn dcs-btn--zalo" href="${esc(CH.shop.zalo)}" target="_blank" rel="noopener">Hỏi ${esc(CH.shop.ten)} qua Zalo</a>` : ''}
            ${CH.shop.hotlineTel ? `<a class="dcs-btn dcs-btn--ghost" href="tel:${esc(CH.shop.hotlineTel)}">Gọi ${esc(CH.shop.hotline)}</a>` : ''}
          </div>
        </div>`;
      st.hienTai = { hs, k, dg };
      veBieuDo();
      bao('ket-qua', { giaiDoan: k.giaiDoan, tinhTrang: k.tinhTrang.slice(), daLuu: !st.tam });
      layGia(g);
    }
    function veBieuDo() {
      const el = $('[data-dcs-chart]');
      if (!el || !st.hienTai) return;
      st.rongBD = el.clientWidth;
      el.innerHTML = NS.ve.bieuDo(st.bieuDo, st.hienTai.hs, st.hienTai.k, st.rongBD);
      el.setAttribute('aria-labelledby', `dcsTab-${st.bieuDo}`);
    }
    if (window.ResizeObserver) new ResizeObserver(() => { const el = $('[data-dcs-chart]'); if (el && Math.abs(el.clientWidth - st.rongBD) > 24) veBieuDo(); }).observe(root);

    /* Giá / còn hàng thật (nếu dev nối cauHinh.layThongTinSanPham): lấy 1 lần rồi vẽ lại */
    function layGia(g) {
      if (typeof CH.layThongTinSanPham !== 'function' || st.thongTin) return;
      const slugs = [...g.chon, ...g.them].map((p) => p.slug);
      if (!slugs.length) return;
      st.thongTin = {};
      Promise.resolve(CH.layThongTinSanPham(CH.sanPham.map((p) => p.slug)))
        .then((tt) => { st.thongTin = tt || {}; veKetQua(); })
        .catch(() => { /* không lấy được giá: giữ thẻ không giá */ });
    }

    /* ---- Gửi form số đo ---- */
    function guiForm(f) {
      const d = Object.fromEntries(new FormData(f).entries());
      const nay = homNay(), kt = t.kiemTraNhap(d, nay), loi = kt.loi;
      const hs0 = docHoSo();
      const moi = { name: String(d.name || '').trim().slice(0, 30), sex: kt.sex, dob: kt.dob, log: [] };
      if (!Object.keys(loi).length && !st.canhBao) {
        const k = t.phanTich({ sex: kt.sex, h: kt.h, w: kt.w, ngayTuoi: t.soNgay(kt.dob, nay) });
        Object.assign(loi, t.soDoBatThuong(k));
        if (Object.keys(loi).length) st.canhBao = true;
      }
      f.querySelectorAll('[data-err]').forEach((el) => { el.textContent = loi[el.dataset.err] || ''; });
      f.querySelectorAll('.dcs-input, input[name="sex"]').forEach((el) => { el.setAttribute('aria-invalid', loi[el.name] ? 'true' : 'false'); });
      if (Object.keys(loi).length) {
        const o = f.querySelector('[aria-invalid="true"]');
        if (o) o.focus();
        return;
      }
      /* Cùng bé đã lưu: nối thêm lần đo (bỏ lần đo trùng hôm nay). Bé khác: bắt đầu sổ mới. */
      const goc = cungBe(hs0, moi) ? hs0 : cungBe(st.tam, moi) ? st.tam : null;
      moi.log = goc ? goc.log.filter((x) => x.d !== nay) : [];
      moi.log.push({ d: nay, h: Math.round(kt.h * 10) / 10, w: Math.round(kt.w * 100) / 100 });
      if (d.luu) {
        /* SỬA: bản cũ ghi đè bé đã lưu mà không hỏi khi mẹ nhập một bé khác (mất lịch sử đo). Nay hỏi trước. */
        if (hs0 && !cungBe(hs0, moi) && !window.confirm(`Máy này đang lưu thông tin ${hs0.name ? 'bé ' + hs0.name : 'một bé khác'}. Thay bằng bé này? (Số đo cũ sẽ bị xoá)`)) return;
        st.tam = ghiHoSo(moi) ? null : moi; // chế độ ẩn danh không lưu được thì vẫn hiện kết quả như tra cứu
      } else st.tam = moi;
      st.canhBao = false; st.formMo = false;
      ve();
      const h = $('[data-dcs-kq-tieu-de]');
      if (h) { h.focus({ preventScroll: true }); root.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
    }

    /* ---- Gửi "Nhờ tư vấn cho bé" (chỉ khi mẹ tích đồng ý) ---- */
    async function guiTuVan(f) {
      const loiEl = f.querySelector('#dcsTvLoi'), ten = f.ten.value.trim(), sdt = f.sdt.value.replace(/[\s.-]/g, '').replace(/^\+84/, '0');
      if (!/^0\d{9}$/.test(sdt)) { loiEl.textContent = 'Số điện thoại chưa đúng (10 số, bắt đầu bằng 0)'; f.sdt.setAttribute('aria-invalid', 'true'); f.sdt.focus(); return; }
      if (!f.dongY.checked) { loiEl.textContent = 'Mẹ tích ô đồng ý để shop được nhận số đo và gọi lại nhé'; f.dongY.focus(); return; }
      loiEl.textContent = ''; f.sdt.setAttribute('aria-invalid', 'false');
      const { hs, k, dg } = st.hienTai, lan = hs.log[hs.log.length - 1], c = k.chiSo;
      const pv = (x) => (x.pv < 1 ? 'dưới 1' : x.pv > 99 ? 'trên 99' : Math.round(x.pv)) + '/100';
      const chiTiet = [c.hfa && `Chiều cao ${t.so(c.hfa.x)} cm: ${c.hfa.label} (mức ${pv(c.hfa)})`, c.wfa && `Cân nặng ${t.so(c.wfa.x)} kg: ${c.wfa.label} (mức ${pv(c.wfa)})`, c.bfa && `BMI ${t.so(c.bfa.x)}: ${c.bfa.label}`].filter(Boolean).join('; ');
      const tinhTrang = Object.values(c).filter((x) => x.tone === 'warn' || x.tone === 'bad').map((x) => t.TEN_CHI_SO[x.ind] + ': ' + x.label).join(', ');
      const strip = (s) => String(s).replace(/<[^>]+>/g, '');
      /* Chỉ gửi những gì cần để tư vấn: KHÔNG gửi ngày sinh (gửi tuổi), không gửi lịch sử các lần đo */
      const goi = {
        ten, sdt, tenBe: hs.name || '', gioiTinh: hs.sex, tuoi: t.tuoiChu(hs.dob, lan.d), tuoiThang: Math.round(k.thang * 10) / 10,
        ngayDo: lan.d, cao: lan.h, nang: lan.w, danhGia: strip([dg.tong, chiTiet && chiTiet + '.', dg.da].filter(Boolean).join(' ')),
        tinhTrang, dongY: true, phienBanDongY: CH.tuVan.phienBanDongY, web: f.web.value,
      };
      const nut = f.querySelector('[type=submit]');
      nut.disabled = true; nut.textContent = 'Đang gửi…';
      try {
        const r = await fetch(CH.apiTuVan, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(goi), credentials: 'same-origin' });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.msg || 'Chưa gửi được, mẹ thử lại hoặc gọi hotline nhé');
        f.innerHTML = `<div class="dcs-tv__xong" role="status"><b>Đã gửi chỉ số của ${t.tenBe(hs)}</b><p>${esc(CH.shop.ten)} sẽ gọi số <b>${esc(sdt)}</b> sớm để tư vấn cho mẹ.</p></div>`;
        bao('tu-van-da-gui', { giaiDoan: k.giaiDoan });
      } catch (err) {
        nut.disabled = false; nut.textContent = CH.tuVan.nut; loiEl.textContent = err.message;
      }
    }

    /* ---- Sự kiện ---- */
    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-dcs-mo]')) {
        st.formMo = !st.formMo; veDau(); veForm();
        if (st.formMo) { const o = root.querySelector(docHoSo() || st.tam ? '#dcsH' : 'input[name="sex"]'); if (o) o.focus(); }
        return;
      }
      if (e.target.closest('[data-dcs-ve]')) { st.tam = null; ve(); return; }
      if (e.target.closest('[data-dcs-xoa]')) {
        if (!window.confirm('Xoá tên, ngày sinh và các lần đo của bé khỏi máy này?')) return;
        xoaHoSo(); st.tam = null; st.formMo = true; ve(); bao('da-xoa');
        return;
      }
      if (e.target.closest('[data-dcs-luu]') && st.tam) {
        const cu = docHoSo();
        if (cu && !cungBe(cu, st.tam) && !window.confirm(`Máy này đang lưu thông tin ${cu.name ? 'bé ' + cu.name : 'một bé khác'}. Thay bằng bé này?`)) return;
        if (ghiHoSo(st.tam) && docHoSo()) { st.tam = null; ve(); }
        else window.alert('Trình duyệt đang chặn lưu (chế độ ẩn danh). Mẹ mở trình duyệt thường để lưu nhé.');
        return;
      }
      const b = e.target.closest('[data-dcs-bd]');
      if (b) chonTab(b);
    });
    function chonTab(b) {
      st.bieuDo = b.dataset.dcsBd;
      root.querySelectorAll('[data-dcs-bd]').forEach((x) => { const on = x === b; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1; });
      veBieuDo();
    }
    root.addEventListener('keydown', (e) => {
      const b = e.target.closest('[data-dcs-bd]');
      if (!b || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const ds = [...root.querySelectorAll('[data-dcs-bd]')], i = ds.indexOf(b);
      const toi = ds[(i + (e.key === 'ArrowRight' ? 1 : ds.length - 1)) % ds.length];
      toi.focus(); chonTab(toi);
    });
    root.addEventListener('submit', (e) => {
      if (e.target.matches('[data-dcs-form]')) { e.preventDefault(); guiForm(e.target); }
      else if (e.target.matches('[data-dcs-tv]')) { e.preventDefault(); guiTuVan(e.target); }
    });
    root.addEventListener('input', (e) => { if (e.target.closest('[data-dcs-form]')) st.canhBao = false; });
    /* Ảnh sản phẩm lỗi: bỏ ảnh, giữ khung màu nền (không dùng onerror nội dòng để chạy được với CSP chặt) */
    root.addEventListener('error', (e) => { if (e.target && e.target.tagName === 'IMG') e.target.remove(); }, true);

    ve();
  }

  /* ---------------- Gắn vào trang ---------------- */
  function mount(el) {
    if (!el || el.__dcs) return;
    el.__dcs = true;
    el.innerHTML = '<p class="dcs-loading">Đang tải công cụ đo chỉ số…</p>';
    napTatCa().then(() => taoWidget(el)).catch(() => {
      el.innerHTML = '<p class="dcs-loading">Chưa tải được công cụ đo chỉ số. Mẹ kiểm tra mạng rồi tải lại trang nhé.</p>';
      el.__dcs = false;
    });
  }
  NS.mount = mount;
  NS.docHoSo = () => (NS.cauHinh ? docHoSo() : null);
  NS.xoaHoSo = () => { if (NS.cauHinh) xoaHoSo(); };
  const tuGan = () => document.querySelectorAll('[data-do-chi-so]').forEach(mount);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tuGan, { once: true }); else tuGan();
})();
