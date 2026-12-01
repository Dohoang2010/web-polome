/* =====================================================================
   ĐO CHỈ SỐ CHO BÉ – TÍNH TOÁN THEO CHUẨN WHO (Polome)
   Không phụ thuộc giao diện, chạy được cả trong trình duyệt lẫn Node (test/).
   - Tuổi: số ngày từ ngày sinh tới ngày đo; tháng tuổi = ngày / 30,4375 (như WHO Anthro).
   - L, M, S tại tuổi: nội suy tuyến tính giữa 2 tháng liền kề của bảng WHO (who-growth.js).
   - z-score theo phương pháp LMS; cân nặng và BMI ngoài ±3SD hiệu chỉnh theo khoảng SD23 như WHO Anthro.
   - Bách phân vị = phân phối chuẩn tích luỹ của z.
   Chuyển từ công cụ cũ (bản 20/10/2026). Chỗ nào khác bản cũ đều ghi "SỬA:".
   ===================================================================== */
(function (w) {
  'use strict';
  const NS = (w.PolomeDCS = w.PolomeDCS || {});

  const NGAY_MOI_THANG = 30.4375;
  const THANG_TOI_DA = 228; // 19 tuổi: hết bảng WHO 2007
  const TEN_CHI_SO = { wfa: 'Cân nặng theo tuổi', hfa: 'Chiều cao theo tuổi', bfa: 'BMI theo tuổi' };

  /* ---------------- Ngày tháng ---------------- */
  const ngay = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  const isoNgay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const laNgayHopLe = (s) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false;
    return isoNgay(ngay(s)) === s; // loại 2026-02-30, 2025-13-01…
  };
  const hienNgay = (s) => { const [y, m, d] = String(s).split('-'); return `${d}/${m}/${y}`; };
  /* Số ngày giữa 2 ngày (làm tròn để giờ mùa hè ở máy nước ngoài không làm lệch 1 ngày) */
  const soNgay = (tu, den) => Math.round((ngay(den) - ngay(tu)) / 864e5);
  const thangTuoi = (dob, luc) => soNgay(dob, luc) / NGAY_MOI_THANG;
  /* Số tháng tròn theo lịch (bé sinh 31/1 thì 28/2 chưa tròn 1 tháng, 1/3 mới tròn) */
  function thangTron(dob, luc) {
    const a = ngay(dob), b = ngay(luc);
    let m = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
    if (b.getDate() < a.getDate()) m--;
    return m;
  }
  /* Tuổi bằng chữ: dưới 1 tháng tính ngày, dưới 2 tuổi tính tháng (các mẹ quen tính vậy) */
  function tuoiChu(dob, luc) {
    const m = thangTron(dob, luc);
    if (m < 1) return `${soNgay(dob, luc)} ngày tuổi`;
    const y = Math.floor(m / 12), r = m % 12;
    return m >= 24 ? `${y} tuổi${r ? ` ${r} tháng` : ''}` : `${m} tháng`;
  }
  const giaiDoan = (thang) => (thang < 6 ? '0-6m' : thang < 12 ? '6-12m' : thang < 36 ? '1-3y' : thang < 72 ? '3-6y' : thang < 144 ? '6-12y' : '12-18y');

  /* ---------------- Số và đơn vị ---------------- */
  const so = (x, d = 1) => Number(x).toLocaleString('vi-VN', { minimumFractionDigits: d, maximumFractionDigits: d });
  /* Đọc số mẹ gõ: "82,5", "82.5", " 11,2 kg" → số; không đọc được → NaN */
  const docSo = (v) => {
    const t = String(v == null ? '' : v).trim().replace(/\s+/g, '').replace(',', '.');
    if (!/^\d*\.?\d+/.test(t)) return NaN;
    const n = parseFloat(t);
    return Number.isFinite(n) ? n : NaN;
  };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* Kiểm tra dữ liệu nhập. Trả về { loi: {truong: câu}, sex, dob, h, w }.
     SỬA (thêm): gợi ý khi mẹ gõ nhầm đơn vị (mét thay cho cm, gam thay cho kg) thay vì chỉ báo "ngoài khoảng". */
  function kiemTraNhap(d, homNay) {
    const loi = {};
    const sex = Number(d.sex), h = docSo(d.h), w = docSo(d.w), dob = String(d.dob || '');
    if (sex !== 1 && sex !== 2) loi.sex = 'Mẹ chọn giới tính của bé';
    if (!laNgayHopLe(dob)) loi.dob = 'Mẹ nhập ngày sinh của bé';
    else if (dob > homNay) loi.dob = 'Ngày sinh không được sau hôm nay';
    else if (thangTuoi(dob, homNay) > THANG_TOI_DA) loi.dob = 'Công cụ hỗ trợ bé từ 0 đến 19 tuổi';
    if (!(h >= 40 && h <= 200)) {
      loi.h = h >= 0.4 && h <= 2 ? `Chiều cao nhập theo cm: ${so(h, 2)} m là ${so(h * 100, 0)} cm` : 'Chiều cao từ 40 đến 200 cm';
    }
    if (!(w >= 1.5 && w <= 150)) {
      loi.w = w >= 1500 && w <= 150000 ? `Cân nặng nhập theo kg: ${so(w, 0)} g là ${so(w / 1000, 1)} kg` : 'Cân nặng từ 1,5 đến 150 kg';
    }
    return { loi, sex, dob, h, w };
  }

  /* ---------------- LMS và z-score ---------------- */
  /* L, M, S tại tuổi (tháng, số thực): nội suy tuyến tính giữa 2 tháng liền kề.
     SỬA: giữa 23 và 24 tháng nội suy tới hàng "đo nằm" ở 24 tháng (WHO.nam24). Bản cũ nội suy tới hàng
     "đo đứng" nên chiều cao/BMI của bé 23–24 tháng bị tính lệch (trung vị chỉ tăng 0,2 cm thay vì 0,9 cm). */
  function lmsAt(ind, sex, thang) {
    const W = NS.WHO, t = W && W[ind] && W[ind][sex];
    if (!t || !(thang >= 0) || thang > t.length - 1) return null;
    const i = Math.floor(thang), f = thang - i;
    if (!f || i + 1 >= t.length) return t[i].slice();
    const sau = (i === 23 && W.nam24 && W.nam24[ind] && W.nam24[ind][sex]) || t[i + 1];
    return t[i].map((v, k) => v + (sau[k] - v) * f);
  }
  /* Giá trị đo tương ứng z-score z */
  const giaTriTaiZ = (z, [L, M, S]) => (L ? M * Math.pow(1 + L * S * z, 1 / L) : M * Math.exp(S * z));
  /* z-score theo LMS; cân nặng và BMI ngoài ±3 hiệu chỉnh theo khoảng SD23 giống WHO Anthro */
  function zScore(x, lms, hieuChinh) {
    const [L, M, S] = lms;
    let z = L ? (Math.pow(x / M, L) - 1) / (L * S) : Math.log(x / M) / S;
    if (hieuChinh && z > 3) { const sd3 = giaTriTaiZ(3, lms); z = 3 + (x - sd3) / (sd3 - giaTriTaiZ(2, lms)); }
    if (hieuChinh && z < -3) { const sd3 = giaTriTaiZ(-3, lms); z = -3 + (x - sd3) / (giaTriTaiZ(-2, lms) - sd3); }
    return z;
  }
  /* Phân phối chuẩn tích luỹ (xấp xỉ erf Abramowitz–Stegun 7.1.26, sai số < 1,5e-7) → bách phân vị */
  function phi(z) {
    const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2);
    const e = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z / 2);
    return z >= 0 ? (1 + e) / 2 : (1 - e) / 2;
  }

  /* Phân loại theo ngưỡng WHO. tone: good | warn | bad | info */
  function phanLoai(ind, z, thang) {
    if (ind === 'hfa') {
      if (z < -3) return { tone: 'bad', label: 'Thấp còi nặng' };
      if (z < -2) return { tone: 'warn', label: 'Thấp còi' };
      if (z > 3) return { tone: 'info', label: 'Rất cao' };
      return { tone: 'good', label: z < -1 ? 'Bình thường, hơi thấp' : 'Bình thường' };
    }
    if (ind === 'wfa') {
      if (z < -3) return { tone: 'bad', label: 'Nhẹ cân nặng' };
      if (z < -2) return { tone: 'warn', label: 'Nhẹ cân' };
      if (z > 2) return { tone: 'info', label: 'Cân nặng cao, xem BMI' };
      return { tone: 'good', label: 'Bình thường' };
    }
    const nho = thang < 60;
    if (z < -3) return { tone: 'bad', label: nho ? 'Gầy còm nặng' : 'Gầy nặng' };
    if (z < -2) return { tone: 'warn', label: nho ? 'Gầy còm' : 'Gầy' };
    if (nho) {
      if (z > 3) return { tone: 'bad', label: 'Béo phì' };
      if (z > 2) return { tone: 'warn', label: 'Thừa cân' };
      if (z > 1) return { tone: 'info', label: 'Nguy cơ thừa cân' };
    } else {
      if (z > 2) return { tone: 'bad', label: 'Béo phì' };
      if (z > 1) return { tone: 'warn', label: 'Thừa cân' };
    }
    return { tone: 'good', label: 'Bình thường' };
  }
  /* Dải màu của thang z (từ −4 đến +4) cho từng chỉ số */
  function dai(ind, thang) {
    if (ind === 'hfa') return [[-4, -3, 'bad'], [-3, -2, 'warn'], [-2, 3, 'good'], [3, 4, 'info']];
    if (ind === 'wfa') return [[-4, -3, 'bad'], [-3, -2, 'warn'], [-2, 2, 'good'], [2, 4, 'info']];
    return thang < 60
      ? [[-4, -3, 'bad'], [-3, -2, 'warn'], [-2, 1, 'good'], [1, 2, 'info'], [2, 3, 'warn'], [3, 4, 'bad']]
      : [[-4, -3, 'bad'], [-3, -2, 'warn'], [-2, 1, 'good'], [1, 2, 'warn'], [2, 4, 'bad']];
  }

  /* Phân tích một lần đo. sex: 1 trai, 2 gái; h cm; w kg; ngayTuoi: số ngày tuổi */
  function phanTich({ sex, h, w, ngayTuoi }) {
    const thang = ngayTuoi / NGAY_MOI_THANG;
    const bmi = w / Math.pow(h / 100, 2);
    const ket = { thang, bmi, chiSo: {} };
    [['wfa', w, true], ['hfa', h, false], ['bfa', bmi, true]].forEach(([ind, x, hc]) => {
      const lms = lmsAt(ind, sex, thang);
      if (!lms) return; // VD cân nặng/tuổi chỉ có tới 10 tuổi
      const z = zScore(x, lms, hc);
      ket.chiSo[ind] = {
        ind, x, z, pv: phi(z) * 100, ...phanLoai(ind, z, thang),
        // khoảng chuẩn hiển thị: −2SD / TB / +2SD (BMI: tới +1SD vì trên đó đã là thừa cân / nguy cơ)
        thap: giaTriTaiZ(-2, lms), tb: lms[1], cao: giaTriTaiZ(ind === 'bfa' ? 1 : 2, lms),
      };
    });
    return ket;
  }

  /* Phân tích lần đo của hồ sơ (hs = { name, sex, dob, log: [{ d, h, w }] }), kèm tình trạng tổng hợp */
  function danhGia(hs, lan) {
    const k = phanTich({ sex: hs.sex, h: lan.h, w: lan.w, ngayTuoi: soNgay(hs.dob, lan.d) });
    const c = k.chiSo, zH = c.hfa ? c.hfa.z : 0, zB = c.bfa ? c.bfa.z : 0, zW = c.wfa ? c.wfa.z : 0;
    const ds = [];
    if (zB > 2 || (k.thang >= 60 && zB > 1)) ds.push('thuaCan');
    else if (zB > 1) ds.push('nguyCo');
    if (zH < -2) ds.push('thapCoi'); else if (zH < -1) ds.push('hoiThap');
    if (zB < -2 || zW < -2) ds.push('gay');
    if (!ds.length) ds.push('tot');
    k.tinhTrang = ds;
    /* SỬA: nhóm tuổi và các mốc "từ 6 tháng / dưới 24 tháng" tính theo tháng tròn trên lịch. Bản cũ dùng
       ngày/30,4375 nên đúng ngày sinh nhật 1 tuổi (365/30,4375 = 11,99) bé vẫn bị xếp nhóm "6–12 tháng".
       Phép tính WHO (z-score) vẫn dùng k.thang = ngày/30,4375 như WHO Anthro. */
    k.thangTron = thangTron(hs.dob, lan.d);
    k.giaiDoan = giaiDoan(k.thangTron);
    return k;
  }

  /* Số đo rất khác chuẩn (|z| > 5) → hỏi lại mẹ một lần trước khi hiện kết quả (thường do gõ nhầm) */
  function soDoBatThuong(k) {
    const loi = {};
    if (k.chiSo.hfa && Math.abs(k.chiSo.hfa.z) > 5) loi.h = 'Chiều cao này rất khác chuẩn, mẹ kiểm tra lại số đo. Đúng rồi thì bấm Xem kết quả lần nữa.';
    if (k.chiSo.bfa && Math.abs(k.chiSo.bfa.z) > 5) loi.w = 'Cân nặng này rất khác chuẩn, mẹ kiểm tra lại số đo. Đúng rồi thì bấm Xem kết quả lần nữa.';
    return loi;
  }

  /* ---------------- Đánh giá chi tiết bằng lời ---------------- */
  const gioi = (sex) => (sex === 1 ? 'bé trai' : 'bé gái');
  const tenBe = (hs) => (hs.name ? `bé ${esc(hs.name)}` : 'bé');
  const hoaDau = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  /* SỬA: ngưỡng âm dùng "<" (đúng định nghĩa WHO "dưới −2SD"), ngưỡng dương dùng "≤". Bản cũ dùng "≤" cho tất cả nên
     đúng z = −2 thì nhãn ghi "Bình thường, hơi thấp" mà câu nhận xét lại ghi "đang thấp còi". */
  const nhanXetZ = (bang, z) => bang.find(([toi]) => (toi < 0 ? z < toi : z <= toi)) || bang[bang.length - 1];

  function danhGiaChiTiet(hs, k) {
    const ND = NS.noiDung;
    const c = k.chiSo, cung = `${gioi(hs.sex)} cùng tuổi`, lan = hs.log[hs.log.length - 1];
    const hang = (x) => (x.pv < 1 ? 'thấp hơn gần như tất cả' : x.pv > 99 ? 'cao hơn gần như tất cả' : `cao hơn khoảng ${Math.round(x.pv)}/100`);
    const lech = (x, dv) => {
      const d = x.x - x.tb, [hon, kem] = dv === 'kg' ? ['Nặng', 'Nhẹ'] : ['Cao', 'Thấp'];
      return Math.abs(d) < (dv === 'kg' ? 0.05 : 0.1) ? 'Đúng bằng mức trung bình' : `${d > 0 ? hon : kem} hơn mức trung bình ${so(Math.abs(d))} ${dv}`;
    };
    const dong = [];
    if (c.hfa) { const [, tone, txt] = nhanXetZ(ND.NX.hfa, c.hfa.z); dong.push({ ten: 'Chiều cao', tone, so: `${so(c.hfa.x)} cm`, chi: `${lech(c.hfa, 'cm')} (trung bình ${so(c.hfa.tb)} cm), ${hang(c.hfa)} ${cung}.`, txt }); }
    if (c.wfa) { const [, tone, txt] = nhanXetZ(ND.NX.wfa, c.wfa.z); dong.push({ ten: 'Cân nặng', tone, so: `${so(c.wfa.x)} kg`, chi: `${lech(c.wfa, 'kg')} (trung bình ${so(c.wfa.tb)} kg), ${hang(c.wfa).replace('cao hơn', 'nặng hơn').replace('thấp hơn', 'nhẹ hơn')} ${cung}.`, txt }); }
    if (c.bfa) { const [, tone, txt] = nhanXetZ(ND.NX_BMI(k.thang < 60), c.bfa.z); dong.push({ ten: 'BMI', tone, so: so(c.bfa.x), chi: `Vùng cân đối với chiều cao: ${so(c.bfa.thap)} đến ${so(c.bfa.cao)}.`, txt }); }

    /* Tổng kết: ghép chiều cao với độ cân đối (BMI) */
    const zH = c.hfa ? c.hfa.z : 0, zB = c.bfa ? c.bfa.z : 0, ten = hoaDau(tenBe(hs));
    const canDoi = zB >= -1 && zB <= 1;
    let tong;
    if (zH < -2 || zB < -2 || zB > (k.thang < 60 ? 2 : 1) || (c.wfa && c.wfa.z < -2)) tong = `${ten} có chỉ số ngoài chuẩn WHO, mẹ xem lời khuyên bên dưới và nên cho bé đi khám dinh dưỡng.`;
    else if (zH >= 1 && canDoi) tong = `${ten} phát triển rất tốt: chiều cao nổi trội và cân nặng cân đối với chiều cao.`;
    else if (zH >= 1) tong = `${ten} cao tốt so với tuổi${zB < -1 ? ' nhưng hơi gầy so với chiều cao, mẹ chú ý thêm năng lượng cho bé' : ', mẹ để ý cân nặng đừng tăng nhanh hơn chiều cao'}.`;
    else if (zH < -1) tong = `${ten} ${canDoi ? 'cân đối' : 'trong chuẩn'} nhưng chiều cao hơi thấp, đây là chỉ số mẹ nên ưu tiên cải thiện.`;
    else if (canDoi) tong = `${ten} phát triển cân đối: chiều cao và cân nặng đều quanh mức trung bình của trẻ cùng tuổi.`;
    else tong = `${ten} có chiều cao bình thường, ${zB < -1 ? 'hơi gầy so với chiều cao' : 'hơi nặng so với chiều cao'}.`;

    /* Đà tăng trưởng so với lần đo trước (từ 3 tuần trở lên mới so được tốc độ) */
    let da = '';
    const truoc = hs.log.length > 1 ? hs.log[hs.log.length - 2] : null;
    if (truoc) {
      const ngayCach = soNgay(truoc.d, lan.d);
      const k0 = phanTich({ sex: hs.sex, h: truoc.h, w: truoc.w, ngayTuoi: soNgay(hs.dob, truoc.d) });
      const khoang = ngayCach < 60 ? `${ngayCach} ngày` : `${so(ngayCach / NGAY_MOI_THANG, 0)} tháng`;
      const dH = lan.h - truoc.h, dW = lan.w - truoc.w;
      da = `Sau ${khoang} bé ${dH >= 0 ? 'cao thêm' : 'giảm'} ${so(Math.abs(dH))} cm, ${dW >= 0 ? 'tăng' : 'giảm'} ${so(Math.abs(dW))} kg.`;
      const toc = (ind, nhanh, cham, deu) => { if (!c[ind] || !k0.chiSo[ind]) return ''; const dz = c[ind].z - k0.chiSo[ind].z; return dz > 0.25 ? nhanh : dz < -0.25 ? cham : deu; };
      if (ngayCach >= 21) da += ' ' + [toc('hfa', 'Chiều cao tăng nhanh hơn chuẩn, bé đang vượt lên so với các bạn.', 'Chiều cao tăng chậm hơn chuẩn, mẹ nên chú ý dinh dưỡng và giấc ngủ của bé.', 'Chiều cao tăng đều theo chuẩn.'),
        toc('bfa', 'Cân nặng tăng nhanh hơn chiều cao.', 'Cân nặng tăng chậm hơn chiều cao.', 'Cân nặng tăng cân đối với chiều cao.')].filter(Boolean).join(' ');
    }
    const tone = dong.some((d) => d.tone === 'bad') ? 'bad' : dong.some((d) => d.tone === 'warn') ? 'warn' : 'good';
    return { dong, tong, da, tone };
  }

  NS.tinh = {
    NGAY_MOI_THANG, THANG_TOI_DA, TEN_CHI_SO,
    ngay, isoNgay, laNgayHopLe, hienNgay, soNgay, thangTuoi, thangTron, tuoiChu, giaiDoan,
    so, docSo, esc, kiemTraNhap,
    lmsAt, giaTriTaiZ, zScore, phi, phanLoai, dai, phanTich, danhGia, soDoBatThuong,
    gioi, tenBe, hoaDau, nhanXetZ, danhGiaChiTiet,
  };
})(typeof window !== 'undefined' ? window : globalThis);
