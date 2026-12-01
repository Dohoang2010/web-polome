/* =====================================================================
   ĐO CHỈ SỐ CHO BÉ – CHỌN SẢN PHẨM GỢI Ý (Polome)
   Cách chọn giữ như công cụ cũ:
   1. Tình trạng của bé (thấp còi, nhẹ cân, thừa cân…) → danh sách nhu cầu theo thứ tự ưu tiên.
   2. Lọc sản phẩm hợp nhóm tuổi; bé thừa cân / nguy cơ thì bỏ món "tăng cân".
   3. Sản phẩm ưu tiên (cau-hinh.js › goiY.uuTien) đứng đầu nếu hợp tuổi.
   4. Còn lại chấm điểm theo nhu cầu (nhu cầu đứng trước nặng điểm hơn), lấy goiY.soChon món.
   5. "Gợi ý thêm": các món hợp tuổi còn lại theo thứ tự trong cau-hinh.js.
   SỬA (thêm, theo luật): dưới 6 tháng không gợi ý gì; dưới 24 tháng không gợi ý sữa.
   Shop cũ có thêm khối "bán chạy theo số đã bán trên Shopee"; Polome chưa có số liệu đó nên gộp vào "Gợi ý thêm".
   ===================================================================== */
(function (w) {
  'use strict';
  const NS = (w.PolomeDCS = w.PolomeDCS || {});

  /* k: kết quả danhGia() (cần k.thangTron = tháng tròn theo lịch, k.giaiDoan, k.tinhTrang)
     thongTin: { slug: { conHang, gia, giaCu } } nếu dev nối hàm lấy giá; không có thì bỏ qua */
  function chonSanPham(k, cauHinh, noiDung, thongTin) {
    const g = cauHinh.goiY || {};
    const rong = { chon: [], them: [], lyDo: () => [], chan: '', coTpbvsk: false, coSua: false };
    if (k.thangTron < (g.khongGoiYDuoiThang || 0)) return Object.assign(rong, { chan: 'duoi-6-thang' });

    const needs = [];
    let tranh = null;
    k.tinhTrang.forEach((t) => {
      const tt = noiDung.TINH_TRANG[t];
      if (!tt) return;
      tt.needs.forEach((n) => { if (!needs.includes(n)) needs.push(n); });
      if (tt.tranh) tranh = tt.tranh;
    });
    const chanSua = k.thangTron < (g.khongGoiYSuaDuoiThang || 0);
    const nhomSua = g.nhomSua || ['sua-cong-thuc', 'sua'];
    const ds = cauHinh.sanPham || [];
    const thuTu = new Map(ds.map((p, i) => [p.slug, i]));
    const hopTuoi = ds.filter((p) => (p.tuoi || []).includes(k.giaiDoan)
      && !(tranh && (p.nhuCau || []).includes(tranh))
      && !(chanSua && nhomSua.includes(p.nhom))
      && !(thongTin && thongTin[p.slug] && thongTin[p.slug].conHang === false));

    const diem = (p) => needs.reduce((s, n, i) => s + ((p.nhuCau || []).includes(n) ? needs.length - i : 0), 0);
    const uuTien = (g.uuTien || []).map((s) => hopTuoi.find((p) => p.slug === s)).filter(Boolean);
    const chon = [...uuTien, ...hopTuoi.filter((p) => diem(p) > 0 && !uuTien.includes(p))
      .sort((a, b) => diem(b) - diem(a) || thuTu.get(a.slug) - thuTu.get(b.slug))].slice(0, g.soChon || 4);
    const daCo = new Set(chon.map((p) => p.slug));
    const them = hopTuoi.filter((p) => !daCo.has(p.slug)).slice(0, g.soThem || 8);

    /* Lý do gợi ý: nhu cầu trùng với tình trạng của bé (tối đa 2); món ưu tiên không trùng thì lấy nhu cầu của chính nó */
    const lyDo = (p) => {
      const trung = needs.filter((n) => (p.nhuCau || []).includes(n)).slice(0, 2);
      const ds2 = trung.length ? trung : (p.nhuCau || []).filter((n) => n !== 'organic').slice(0, 2);
      return ds2.map((n) => noiDung.NHU_CAU[n] || n);
    };
    const tatCa = [...chon, ...them];
    return {
      chon, them, lyDo, chan: chanSua ? 'sua-duoi-24-thang' : '',
      coTpbvsk: tatCa.some((p) => p.nhom === 'tpbvsk'),
      coSua: tatCa.some((p) => nhomSua.includes(p.nhom)),
    };
  }

  NS.goiY = { chonSanPham };
})(typeof window !== 'undefined' ? window : globalThis);
