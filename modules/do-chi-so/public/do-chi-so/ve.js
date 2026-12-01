/* =====================================================================
   ĐO CHỈ SỐ CHO BÉ – VẼ GIAO DIỆN KẾT QUẢ (Polome)
   Chỉ dựng chuỗi HTML/SVG từ kết quả tính toán; không đọc/ghi gì. do-chi-so.js gọi các hàm ở đây.
   ===================================================================== */
(function (w) {
  'use strict';
  const NS = (w.PolomeDCS = w.PolomeDCS || {});
  const T = () => NS.tinh;

  /* ---------------- Biểu đồ tăng trưởng (SVG) ----------------
     Vẽ đúng bề rộng khung (tối đa 720px) để chữ trên trục luôn đọc được. */
  function bieuDo(ind, hs, k, rong) {
    const { lmsAt, giaTriTaiZ, soNgay, NGAY_MOI_THANG, so, hienNgay, TEN_CHI_SO } = T();
    const t = NS.WHO[ind][hs.sex], maxT = t.length - 1;
    const nhip = k.thang < 24 ? 24 : k.thang < 60 ? 60 : 48;
    let tu = k.thang < 60 ? 0 : Math.max(0, Math.floor(k.thang - 30));
    const den = Math.min(maxT, tu + nhip);
    tu = Math.max(0, Math.min(tu, den - nhip));
    const giaTri = (lan) => (ind === 'hfa' ? lan.h : ind === 'wfa' ? lan.w : lan.w / Math.pow(lan.h / 100, 2));
    const diem = hs.log.map((lan) => ({ x: soNgay(hs.dob, lan.d) / NGAY_MOI_THANG, y: giaTri(lan), d: lan.d })).filter((p) => p.x >= tu && p.x <= den);
    const buoc = (den - tu) / 60, mau = [];
    for (let x = tu; x <= den + 1e-9; x += buoc) mau.push(Math.min(x, den));
    const duong = (z) => mau.map((x) => [x, giaTriTaiZ(z, lmsAt(ind, hs.sex, x))]);
    const z3 = duong(-3), Z3 = duong(3), z2 = duong(-2), Z2 = duong(2), z0 = duong(0);
    let yMin = Math.min(...z3.map((p) => p[1]), ...diem.map((p) => p.y));
    let yMax = Math.max(...Z3.map((p) => p[1]), ...diem.map((p) => p.y));
    const pad = (yMax - yMin) * 0.06; yMin -= pad; yMax += pad;
    const W = Math.round(Math.min(720, Math.max(300, rong || 640))), H = Math.round(Math.max(220, W * 0.5)), L = 40, R = 22, TOP = 16, B = 30;
    const X = (x) => L + (x - tu) / (den - tu) * (W - L - R), Y = (y) => TOP + (yMax - y) / (yMax - yMin) * (H - TOP - B);
    const path = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join('');
    const vung = (a, b) => `${path(a)}L${[...b].reverse().map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join('L')}Z`;
    const theoNam = den - tu > 30, vachX = [];
    for (let m = Math.ceil(tu / (theoNam ? 12 : 3)) * (theoNam ? 12 : 3); m <= den; m += theoNam ? 12 : 3) vachX.push(m);
    const kh = yMax - yMin, buocY = kh > 60 ? 20 : kh > 24 ? 5 : kh > 10 ? 2 : 1, vachY = [];
    for (let y = Math.ceil(yMin / buocY) * buocY; y <= yMax; y += buocY) vachY.push(y);
    const donVi = ind === 'hfa' ? 'cm' : ind === 'wfa' ? 'kg' : 'kg/m²';
    return `<svg class="dcs-chart__svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Biểu đồ ${TEN_CHI_SO[ind].replace(/^C/, 'c')} theo chuẩn WHO, ${diem.length} lần đo của bé">
      ${vachY.map((y) => `<line class="dcs-grid" x1="${L}" x2="${W - R}" y1="${Y(y)}" y2="${Y(y)}"/><text class="dcs-ax" x="${L - 6}" y="${Y(y) + 4}" text-anchor="end">${so(y, 0)}</text>`).join('')}
      ${vachX.map((m) => `<text class="dcs-ax" x="${X(m)}" y="${H - 12}" text-anchor="middle">${theoNam ? m / 12 + 't' : m + 'th'}</text>`).join('')}
      <path class="dcs-band dcs-band--out" d="${vung(z3, Z3)}"/>
      <path class="dcs-band" d="${vung(z2, Z2)}"/>
      <path class="dcs-line dcs-line--sd" d="${path(z2)}"/><path class="dcs-line dcs-line--sd" d="${path(Z2)}"/>
      <path class="dcs-line" d="${path(z0)}"/>
      ${diem.length > 1 ? `<path class="dcs-trail" d="${path(diem.map((p) => [p.x, p.y]))}"/>` : ''}
      ${diem.map((p, i) => `<circle class="dcs-dot" cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${i === diem.length - 1 ? 6 : 4}"><title>${hienNgay(p.d)}: ${so(p.y)} ${donVi}</title></circle>`).join('')}
      <text class="dcs-ax dcs-ax--unit" x="${L}" y="${TOP - 2}">${donVi}</text>
    </svg>`;
  }

  /* ---------------- Ô chỉ số (thang z có màu) ---------------- */
  function oChiSo(c, hs, k) {
    const { dai, so, gioi, tuoiChu, TEN_CHI_SO } = T();
    const pct = (z) => Math.max(0, Math.min(100, (z + 4) / 8 * 100));
    const mau = { good: 'var(--dcs-good)', warn: 'var(--dcs-warn)', bad: 'var(--dcs-bad)', info: 'var(--dcs-info)' };
    const grad = dai(c.ind, k.thang).map(([a, b, t]) => `${mau[t]} ${pct(a)}% ${pct(b)}%`).join(', ');
    const donVi = c.ind === 'hfa' ? 'cm' : c.ind === 'wfa' ? 'kg' : '';
    const pv = c.pv < 1 ? 'dưới 1' : c.pv > 99 ? 'trên 99' : Math.round(c.pv);
    const lan = hs.log[hs.log.length - 1];
    return `<div class="dcs-metric dcs-tone--${c.tone}">
      <div class="dcs-metric__top"><span>${TEN_CHI_SO[c.ind]}</span><b class="dcs-pill dcs-tone--${c.tone}">${c.label}</b></div>
      <div class="dcs-metric__val"><b>${so(c.x)}</b>${donVi ? ` ${donVi}` : ''}<small>Mức ${pv}/100 so với ${gioi(hs.sex)} cùng tuổi</small></div>
      <div class="dcs-scale" style="background:linear-gradient(90deg, ${grad})" aria-hidden="true"><i style="left:${pct(c.z)}%"></i></div>
      <div class="dcs-scale__lbl" aria-hidden="true">${[-3, -2, 0, 2, 3].map((z) => `<span style="left:${pct(z)}%">${z > 0 ? '+' + z : z === 0 ? 'TB' : '−' + Math.abs(z)}</span>`).join('')}</div>
      <p class="dcs-metric__ref">Chuẩn WHO ${gioi(hs.sex)} ${tuoiChu(hs.dob, lan.d)}: <b>${so(c.thap)} đến ${so(c.cao)}${donVi ? ' ' + donVi : ''}</b>, trung bình ${so(c.tb)}${c.ind === 'bfa' ? '. Từ ' + so(c.cao) + ' trở lên là ' + (k.thang < 60 ? 'nguy cơ thừa cân' : 'thừa cân') : ''}</p>
    </div>`;
  }

  /* ---------------- Thẻ sản phẩm (giống thẻ .card của Polome) ---------------- */
  function theSanPham(p, cauHinh, lyDo, thongTin) {
    const { esc } = T();
    const goc = (cauHinh.duongDan && cauHinh.duongDan.goc) || '';
    const href = `${goc}${cauHinh.duongDan.sanPham}${encodeURIComponent(p.slug)}`;
    const tt = (thongTin && thongTin[p.slug]) || null;
    const gia = (n) => Number(n).toLocaleString('vi-VN') + '₫';
    return `<article class="dcs-sp">
      <a class="dcs-sp__img" href="${esc(href)}" tabindex="-1" aria-hidden="true"><img src="${esc(goc + p.anh)}" alt="" loading="lazy" width="300" height="300"></a>
      <div class="dcs-sp__body">
        ${lyDo && lyDo.length ? `<span class="dcs-sp__why">${lyDo.map(esc).join(' · ')}</span>` : ''}
        <a class="dcs-sp__name" href="${esc(href)}">${esc(p.ten)}</a>
        ${tt && tt.gia ? `<div class="dcs-sp__price"><b>${gia(tt.gia)}</b>${tt.giaCu ? `<s>${gia(tt.giaCu)}</s>` : ''}</div>` : ''}
        ${p.nhom === 'tpbvsk' ? '<small class="dcs-sp__note">Thực phẩm bảo vệ sức khỏe</small>' : ''}
        <a class="dcs-btn dcs-btn--sm dcs-btn--ghost" href="${esc(href)}">Xem sản phẩm</a>
      </div>
    </article>`;
  }

  /* ---------------- Các khối lời khuyên theo giai đoạn ---------------- */
  function khoiDinhDuong(hs, k) {
    const ND = NS.noiDung, gd = ND.GIAI_DOAN[k.giaiDoan], tuoi = ND.DO_TUOI[k.giaiDoan];
    return `<section class="dcs-block" aria-labelledby="dcsDd">
      <div class="dcs-block__head"><h3 id="dcsDd">Bé ${tuoi} cần gì mỗi ngày?</h3></div>
      <p class="dcs-focus">${gd.trongTam}</p>
      <div class="dcs-nutri">${gd.chat.map(([ten, luong, viSao, nguon]) => `<div class="dcs-nut"><div class="dcs-nut__top"><b>${ten}</b><span>${typeof luong === 'object' ? luong[hs.sex] : luong}</span></div><p>${viSao}</p><small>${nguon}</small></div>`).join('')}</div>
      <p class="dcs-src">Lượng khuyến nghị mỗi ngày theo Viện Y học Hoa Kỳ (IOM, NIH); DHA theo Cơ quan An toàn Thực phẩm châu Âu (EFSA).</p>
    </section>`;
  }
  const oIcon = (ds) => `<div class="dcs-list">${ds.map(([e, ten, mo]) => `<div class="dcs-list__o"><span class="dcs-list__ic" aria-hidden="true">${e}</span><div><b>${ten}</b><p>${mo}</p></div></div>`).join('')}</div>`;
  const chiTieu = (ds) => `<div class="dcs-chi">${ds.map(([ten, gt]) => `<div><small>${ten}</small><b>${gt}</b></div>`).join('')}</div>`;
  function khoiAn(hs, k) {
    const ND = NS.noiDung, an = ND.CHE_DO_AN[k.giaiDoan], tuoi = ND.DO_TUOI[k.giaiDoan];
    const them = k.thangTron >= 6 ? k.tinhTrang.map((t) => ND.AN_TINH_TRANG[t]).filter(Boolean) : [];
    return `<section class="dcs-block" aria-labelledby="dcsAn">
      <div class="dcs-block__head"><h3 id="dcsAn">Chế độ ăn cho bé ${tuoi}</h3><p>Lượng tham khảo trung bình, mẹ điều chỉnh theo sức ăn của bé</p></div>
      ${chiTieu(an.bua)}
      ${them.length ? `<div class="dcs-them">${them.map((t) => `<p>${t}</p>`).join('')}</div>` : ''}
      <h4 class="dcs-h4">${k.thangTron < 6 ? 'Mẹ cần biết' : 'Mỗi ngày nên có'}</h4>
      ${oIcon(an.nhom)}
      ${an.thucDon.length ? `<h4 class="dcs-h4">Thực đơn gợi ý 1 ngày</h4><ol class="dcs-menu">${an.thucDon.map(([gio, mon]) => `<li><span>${gio}</span><p>${mon}</p></li>`).join('')}</ol>` : ''}
      <h4 class="dcs-h4">Nên hạn chế</h4>
      <ul class="dcs-tranh">${an.tranh.map((t) => `<li>${t}</li>`).join('')}</ul>
      <p class="dcs-luu">${an.ghi}</p>
      <p class="dcs-src">Tham khảo khuyến nghị nuôi dưỡng trẻ nhỏ của WHO/UNICEF và tháp dinh dưỡng của Viện Dinh dưỡng Quốc gia. Bé dị ứng hoặc có bệnh lý, mẹ hỏi bác sĩ dinh dưỡng.</p>
    </section>`;
  }
  function khoiVanDong(hs, k) {
    const ND = NS.noiDung, vd = ND.VAN_DONG[k.giaiDoan], tuoi = ND.DO_TUOI[k.giaiDoan];
    const theoGioi = (ND.VD_GIOI[k.giaiDoan] || {})[hs.sex] || null;
    const them = k.thangTron >= 12 ? k.tinhTrang.map((t) => ND.VD_TINH_TRANG[t]).filter(Boolean) : [];
    return `<section class="dcs-block" aria-labelledby="dcsVd">
      <div class="dcs-block__head"><h3 id="dcsVd">Vận động cho bé ${tuoi}</h3></div>
      <p class="dcs-focus">${vd.trongTam}</p>
      ${chiTieu(vd.chiTieu)}
      ${them.length ? `<div class="dcs-them">${them.map((t) => `<p>${t}</p>`).join('')}</div>` : ''}
      <h4 class="dcs-h4">${theoGioi ? `Môn phù hợp cho ${T().gioi(hs.sex)}` : 'Gợi ý vận động'}</h4>
      ${oIcon(theoGioi ? theoGioi.goiY : vd.goiY)}
      ${theoGioi ? `<p class="dcs-luu">${theoGioi.ghi}</p>` : ''}
      <p class="dcs-luu">${vd.luuY}</p>
      <p class="dcs-src">Thời lượng vận động theo khuyến nghị của Tổ chức Y tế Thế giới (WHO); giấc ngủ theo Viện Hàn lâm Y học Giấc ngủ Hoa Kỳ (AASM). Bé có bệnh lý, mẹ hỏi bác sĩ trước khi cho bé tập môn mới.</p>
    </section>`;
  }

  /* ---------------- Khối gợi ý sản phẩm ---------------- */
  function khoiGoiY(hs, k, g, cauHinh, thongTin) {
    const ND = NS.noiDung, CB = ND.CAU_BAT_BUOC, tuoi = ND.DO_TUOI[k.giaiDoan], { tenBe, esc } = T();
    if (g.chan === 'duoi-6-thang') {
      return `<section class="dcs-block"><p class="dcs-milk">${CB.suaMe} Bé dưới 6 tháng chỉ cần bú mẹ hoàn toàn, vì vậy ${esc(cauHinh.shop.ten)} không gợi ý sản phẩm cho bé ở tuổi này.</p></section>`;
    }
    const milk = k.thangTron < 24 || g.coSua ? `<p class="dcs-milk">${CB.suaMe}${k.thangTron < 24 ? ' Các sản phẩm bên dưới không thay thế sữa mẹ.' : ''}</p>` : '';
    const camKet = `<p class="dcs-src">${CB.theoNsx}${g.coTpbvsk ? ` <b>${CB.tpbvsk}</b>` : ''}</p>`;
    const dm = (cauHinh.danhMuc || []).filter((d) => !(d.tuThang && k.thangTron < d.tuThang));
    return `${milk}
      ${g.chon.length ? `<section class="dcs-block" aria-labelledby="dcsGy">
        <div class="dcs-block__head"><h3 id="dcsGy">Gợi ý cho ${tenBe(hs)}</h3><p>Chọn theo tình trạng của bé và độ tuổi ${tuoi}</p></div>
        <div class="dcs-sps">${g.chon.map((p) => theSanPham(p, cauHinh, g.lyDo(p), thongTin)).join('')}</div>
        ${camKet}
      </section>` : ''}
      __TU_VAN__
      ${g.them.length ? `<section class="dcs-block" aria-labelledby="dcsGyt">
        <div class="dcs-block__head"><h3 id="dcsGyt">Gợi ý thêm cho mẹ</h3><p>Những sản phẩm khác cũng hợp với bé ${tuoi}</p></div>
        <div class="dcs-sps dcs-sps--scroll">${g.them.map((p) => theSanPham(p, cauHinh, null, thongTin)).join('')}</div>
        ${g.chon.length ? '' : camKet}
        ${dm.length ? `<p class="dcs-dm">Xem thêm: ${dm.map((d) => `<a href="${esc(((cauHinh.duongDan && cauHinh.duongDan.goc) || '') + d.href)}">${esc(d.ten)}</a>`).join(' · ')}</p>` : ''}
      </section>` : ''}`;
  }

  /* ---------------- Form "Nhờ tư vấn cho bé" (chỉ khi có apiTuVan) ---------------- */
  function khoiTuVan(hs, cauHinh) {
    const { esc, tenBe } = T(), tv = cauHinh.tuVan, shop = cauHinh.shop;
    if (!cauHinh.apiTuVan) return '';
    return `<form class="dcs-tv" data-dcs-tv novalidate>
      <div class="dcs-tv__txt"><h3>${esc(tv.tieuDe)}</h3><p>${esc(tv.moTa)}</p></div>
      <div class="dcs-tv__o">
        <div class="dcs-field"><label for="dcsTvTen">Tên của mẹ (không bắt buộc)</label><input class="dcs-input" id="dcsTvTen" name="ten" maxlength="60" autocomplete="name"></div>
        <div class="dcs-field"><label for="dcsTvSdt">Số điện thoại <span aria-hidden="true">*</span></label><input class="dcs-input" id="dcsTvSdt" name="sdt" type="tel" inputmode="tel" autocomplete="tel" maxlength="15" required aria-describedby="dcsTvLoi"></div>
        <input class="dcs-hp" name="web" tabindex="-1" autocomplete="off" aria-hidden="true">
      </div>
      <label class="dcs-check"><input type="checkbox" name="dongY" value="1" required><span>Tôi đồng ý gửi số điện thoại, ${hs.name ? 'tên bé, ' : ''}giới tính, tuổi, chiều cao, cân nặng và kết quả đánh giá ở trên của ${tenBe(hs)} cho ${esc(shop.ten)} để được gọi lại tư vấn. ${esc(shop.ten)} chỉ dùng thông tin này để tư vấn, không dùng cho việc khác. Xem <a href="${esc(shop.chinhSachBaoMat)}" target="_blank" rel="noopener">Chính sách bảo mật</a>.</span></label>
      <p class="dcs-err" id="dcsTvLoi" role="alert"></p>
      <button class="dcs-btn" type="submit">${esc(tv.nut)}</button>
    </form>`;
  }

  NS.ve = { bieuDo, oChiSo, theSanPham, khoiDinhDuong, khoiAn, khoiVanDong, khoiGoiY, khoiTuVan };
})(typeof window !== 'undefined' ? window : globalThis);
