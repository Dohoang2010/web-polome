/* =====================================================================
   ĐO CHỈ SỐ CHO BÉ – CẤU HÌNH (Polome)  ← FILE DUY NHẤT CẦN SỬA THƯỜNG XUYÊN
   - shop: tên, hotline, Zalo hiện ở cuối kết quả.
   - apiTuVan: địa chỉ nhận "Nhờ tư vấn cho bé" (server/tu-van.mjs). Để '' thì ẩn form, chỉ hiện nút gọi / Zalo.
   - sanPham: danh sách sản phẩm được gợi ý, khớp theo slug trang /san-pham/<slug> của Polome.
       tuoi:   nhóm tuổi dùng được: 0-6m, 6-12m, 1-3y, 3-6y, 6-12y, 12-18y
       nhuCau: tang-chieu-cao, de-khang, tang-can, phuc-hoi, canxi, d3k2, tieu-hoa, vitamin-tong-hop,
               an-dam, organic, sua-cong-thuc, sua-tuoi, tri-nao, an-vat
       nhom:   tpbvsk (thực phẩm bảo vệ sức khỏe → hiện câu "không phải là thuốc"),
               sua-cong-thuc, sua (sữa nước), thuc-pham
       anh:    đường dẫn ảnh trên site Polome (lấy từ trang danh mục ngày 01/12/2026)
       maCu:   mã sản phẩm ở shop cũ (chỉ để đối chiếu, không hiện ra)
       canXacNhan: true = sản phẩm chỉ Polome có, tuổi/nhu cầu do người làm module tự điền theo trang sản phẩm,
                   chủ shop xem lại rồi xoá dòng này.
     Thứ tự trong danh sách = thứ tự ưu tiên khi hai sản phẩm bằng điểm.
   Muốn ghi đè mà không sửa file: đặt window.POLOME_DCS_CAU_HINH = { ... } TRƯỚC khi nạp do-chi-so.js.
   ===================================================================== */
(function (w) {
  'use strict';
  const NS = (w.PolomeDCS = w.PolomeDCS || {});

  const MAC_DINH = {
    phienBan: '2026-12-01',
    khoaLuu: 'polome_do_chi_so', // khoá localStorage, chỉ trên máy của khách

    shop: {
      ten: 'Polome',
      hotline: '0900 000 000', // [CẦN NỘI DUNG] số thật
      hotlineTel: '0900000000',
      zalo: 'https://zalo.me/0900000000', // [CẦN NỘI DUNG] link Zalo thật
      chinhSachBaoMat: '/trang/chinh-sach-bao-mat',
    },

    duongDan: {
      sanPham: '/san-pham/', // + slug
      goc: '', // để trống = cùng tên miền với trang. Demo dùng chính máy chủ demo.
    },

    /* Nhờ tư vấn: gửi số đo + SĐT về máy chủ của shop (chỉ khi mẹ tích đồng ý) */
    apiTuVan: '/api/do-chi-so/tu-van',
    tuVan: {
      tieuDe: 'Mẹ để lại số điện thoại để Polome tư vấn cho mẹ',
      moTa: 'Nhân viên tư vấn của Polome xem chỉ số của bé rồi gọi lại tư vấn miễn phí: nên bổ sung gì cho bé, chọn sản phẩm nào cho hợp tuổi.', // [CẦN NỘI DUNG] ai gọi, giờ nào
      nut: 'Nhờ tư vấn cho bé',
      phienBanDongY: 'dcs-tuvan-2026-12-01', // đổi khi sửa câu đồng ý để biết khách đã đồng ý câu nào
    },

    goiY: {
      soChon: 4, // "Gợi ý cho bé" (chọn theo tình trạng)
      soThem: 8, // "Gợi ý thêm" (cùng độ tuổi)
      uuTien: ['vang-sua-canxi-huu-co-calciumore'], // luôn đứng đầu khi hợp tuổi (như shop cũ). [CẦN CHỦ SHOP XÁC NHẬN]
      /* Luật Quảng cáo 2012 (Điều 7) cấm quảng cáo sữa thay thế sữa mẹ cho trẻ dưới 24 tháng và sản phẩm dinh dưỡng
         bổ sung cho trẻ dưới 6 tháng. Module chặn rộng hơn cho chắc: dưới 6 tháng không gợi ý gì; dưới 24 tháng
         không gợi ý mọi loại sữa (nhóm sua-cong-thuc và sua). Muốn nới, hỏi luật sư trước. */
      khongGoiYDuoiThang: 6,
      khongGoiYSuaDuoiThang: 24,
      nhomSua: ['sua-cong-thuc', 'sua'],
    },

    /* Lối tắt cuối khối gợi ý */
    danhMuc: [
      { ten: 'Vitamin & bổ sung', href: '/danh-muc/vitamin' },
      { ten: 'Nước ép & đồ uống', href: '/danh-muc/do-uong' },
      { ten: 'Rong biển & ăn dặm', href: '/danh-muc/rong-bien' },
      { ten: 'Sữa', href: '/danh-muc/sua', tuThang: 24 },
    ],

    sanPham: [
      { slug: 'vang-sua-canxi-huu-co-calciumore', ten: 'Váng sữa canxi hữu cơ Calciumore', anh: '/uploads/mx4bv3i9650507.jpg', tuoi: ['1-3y', '3-6y', '6-12y', '12-18y'], nhuCau: ['tang-chieu-cao', 'canxi', 'organic'], nhom: 'tpbvsk', maCu: '26060839019' },
      { slug: 'vitamin-d3k2-pure-vitality-30ml', ten: 'Vitamin D3K2 Pure Vitality lọ 30ml', anh: '/img/sample/42878618667-h.jpg', tuoi: ['0-6m', '6-12m', '1-3y', '3-6y', '6-12y'], nhuCau: ['d3k2', 'tang-chieu-cao', 'canxi', 'de-khang'], nhom: 'tpbvsk', maCu: '42878618667' },
      { slug: 'nuoc-ep-lotte-hoa-qua-va-rau-cu-organic-ho-tro-be-phat-trien-chieu-cao-an-ngon-m', ten: 'Nước ép Lotte hoa quả và rau củ organic', anh: '/img/sample/22686115682.jpg', tuoi: ['1-3y', '3-6y', '6-12y', '12-18y'], nhuCau: ['tang-chieu-cao', 'tang-can', 'de-khang', 'organic'], nhom: 'thuc-pham', maCu: '22686115682' },
      { slug: 'nuoc-ep-huu-co-lotte-tao-cu-den-xanh', ten: 'Nước ép hữu cơ Lotte táo và củ dền (xanh)', anh: '/uploads/mx4bv3ii61ea14.jpg', tuoi: ['6-12m', '1-3y', '3-6y', '6-12y', '12-18y'], nhuCau: ['canxi', 'organic', 'an-dam'], nhom: 'thuc-pham', maCu: '41353214697' },
      { slug: 'nuoc-ep-huu-co-lotte-le-hoa-chuong-cam', ten: 'Nước ép hữu cơ Lotte lê và hoa chuông (cam)', anh: '/img/sample/23660586997.jpg', tuoi: ['1-3y', '3-6y', '6-12y', '12-18y'], nhuCau: ['de-khang', 'tang-can', 'tieu-hoa', 'organic'], nhom: 'thuc-pham', maCu: '23660586997' },
      { slug: 'nuoc-ep-huu-co-lotte-nho-man-hong', ten: 'Nước ép hữu cơ Lotte nho và mận (hồng)', anh: '/uploads/mx4bv3in76f42c.jpg', tuoi: ['1-3y', '3-6y', '6-12y', '12-18y'], nhuCau: ['tang-can', 'tieu-hoa', 'organic', 'de-khang'], nhom: 'thuc-pham', maCu: '25632276959' },
      { slug: 'combo-nuoc-ep-lotte-tao-cu-den-d3k2', ten: 'Combo nước ép Lotte xanh + Vitamin D3K2', anh: '/uploads/mx4bv3kka8c069.jpg', tuoi: ['1-3y', '3-6y', '6-12y', '12-18y'], nhuCau: ['tang-chieu-cao', 'canxi', 'd3k2', 'organic'], nhom: 'tpbvsk', maCu: 'combo-lottexanh-d3k2' },
      { slug: 'combo-vang-sua-canxi-calciumore-d3k2', ten: 'Combo váng sữa Calciumore + Vitamin D3K2', anh: '/uploads/mx4bv3kgcbebe3.jpg', tuoi: ['1-3y', '3-6y', '6-12y', '12-18y'], nhuCau: ['canxi', 'tang-chieu-cao', 'd3k2', 'organic'], nhom: 'tpbvsk', maCu: 'combo-vangsua-d3k2' },
      { slug: 'hong-sam-chuchu-ho-tro-an-ngon-phuc-hoi-sau-om', ten: 'Hồng sâm ChuChu Hàn Quốc', anh: '/img/sample/22644617070.jpg', tuoi: ['1-3y', '3-6y', '6-12y'], nhuCau: ['de-khang', 'tang-can', 'phuc-hoi'], nhom: 'tpbvsk', maCu: '22644617070' },
      { slug: 'hong-sam-sieu-tri-tue-rich-kid-kinigini-hop-10-goi', ten: 'Hồng sâm Rich Kid hộp 10 gói', anh: '/uploads/mx4bv3isa1061d.jpg', tuoi: ['1-3y', '3-6y', '6-12y', '12-18y'], nhuCau: ['tri-nao', 'de-khang'], nhom: 'tpbvsk', maCu: '27355720019' },
      { slug: 'gac-huou-non-tang-can-sumo', ten: 'Gạc hươu non Sumo', anh: '/img/sample/26156646705.jpg', tuoi: ['1-3y', '3-6y', '6-12y'], nhuCau: ['tang-can', 'canxi', 'de-khang'], nhom: 'tpbvsk', maCu: '26156646705' },
      { slug: 'kem-zinc-pure-vitality-30ml', ten: 'Kẽm ZinC Pure Vitality lọ 30ml', anh: '/img/sample/zinc-purevitality-h.jpg', tuoi: ['3-6y', '6-12y', '12-18y'], nhuCau: ['de-khang', 'tang-can', 'tri-nao'], nhom: 'tpbvsk', maCu: 'zinc-purevitality' },
      { slug: 'men-vi-sinh-sysy-pasteur-baby-0-kids-24m', ten: 'Men vi sinh Sysy Pasteur (Lotte)', anh: '/uploads/mx4bv3kma25fb2.jpg', tuoi: ['0-6m', '6-12m', '1-3y', '3-6y', '6-12y', '12-18y'], nhuCau: ['de-khang', 'tang-can', 'tieu-hoa'], nhom: 'tpbvsk', maCu: 'men-sysy' },
      { slug: 'rong-bien-tang-cao-busan-tron-com', ten: 'Rong biển Busan trộn cơm', anh: '/img/sample/45462512687.jpg', tuoi: ['1-3y', '3-6y', '6-12y'], nhuCau: ['an-dam', 'tang-chieu-cao', 'tieu-hoa'], nhom: 'thuc-pham', maCu: '45462512687' },
      { slug: 'rong-bien-vun-sung-gyung', ten: 'Rong biển vụn Sung Gyung', anh: '/img/sample/41002695070.jpg', tuoi: ['1-3y', '3-6y', '6-12y'], nhuCau: ['an-dam', 'tang-can'], nhom: 'thuc-pham', maCu: '41002695070' },
      { slug: 'sua-tuoi-tiet-trung-norco-nguyen-kem-noi-dia-uc-1l', ten: 'Sữa tươi tiệt trùng Norco (Úc) 1L', anh: '/img/sample/26523206270.jpg', tuoi: ['1-3y', '3-6y', '6-12y', '12-18y'], nhuCau: ['sua-tuoi', 'canxi', 'tang-chieu-cao'], nhom: 'sua', maCu: '26523206270' },
      { slug: 'sua-xanh-lotte-organic-125ml-thung-24-hop', ten: 'Sữa tươi hữu cơ Lotte (Sữa xanh) 125ml', anh: '/uploads/mx4bv3ke6b7bf4.jpg', tuoi: ['1-3y', '3-6y', '6-12y', '12-18y'], nhuCau: ['tang-chieu-cao', 'canxi', 'organic', 'sua-tuoi'], nhom: 'sua', maCu: 'suaxanh-lotte' },
      { slug: 'sua-de-lotte-kid-a-760g', ten: 'Sữa dê Lotte Kid A+ 760g', anh: '/img/sample/13899935993.jpg', tuoi: ['1-3y', '3-6y', '6-12y', '12-18y'], nhuCau: ['sua-cong-thuc', 'canxi', 'tang-chieu-cao', 'de-khang'], nhom: 'sua-cong-thuc', maCu: '13899935993' },
      { slug: 'sua-de-biostime-800g', ten: 'Sữa dê Biostime 800g', anh: '/uploads/mx4bv3ij3d8b48.jpg', tuoi: ['0-6m', '6-12m', '1-3y'], nhuCau: ['sua-cong-thuc', 'tang-can', 'tang-chieu-cao'], nhom: 'sua-cong-thuc', maCu: '19682441455' },
      { slug: 'granola-fuwa-saku-nhat-ban-200g', ten: 'Ngũ cốc Granola Fuwa-Saku Nhật Bản 200g', anh: '/img/sample/43532388498-h.jpg', tuoi: ['3-6y', '6-12y', '12-18y'], nhuCau: ['an-vat'], nhom: 'thuc-pham', maCu: '43532388498' },
      { slug: 'ngu-coc-bap-thien-ma-kitea-900g-50-goi', ten: 'Ngũ cốc bắp Thiên Ma Kitea 900g', anh: '/img/sample/ngu-coc-bap-thien-ma-kitea-h.jpg', tuoi: ['6-12y', '12-18y'], nhuCau: ['an-vat'], nhom: 'thuc-pham', maCu: 'ngu-coc-bap-thien-ma-kitea' },
      { slug: 'com-chay-nuong-vi-pho-mai-bbq-200g', ten: 'Cơm cháy nướng vị phô mai 200g', anh: '/img/sample/com-chay-phomai.jpg', tuoi: ['3-6y', '6-12y', '12-18y'], nhuCau: [], nhom: 'thuc-pham', maCu: 'com-chay-phomai' },
      { slug: 'com-chay-cha-bong-noi-oi-300g', ten: 'Cơm cháy chà bông Nội Ơi 300g', anh: '/img/sample/com-vang-noi-oi.jpg', tuoi: ['6-12y', '12-18y'], nhuCau: [], nhom: 'thuc-pham', maCu: 'com-vang-noi-oi' },
      /* Chỉ Polome có (shop cũ không bán) – tuổi lấy theo trang sản phẩm, nhu cầu do người làm module điền */
      { slug: 'gac-nhung-huou-canxi-sumo', ten: 'Gạc nhung hươu canxi Sumo', anh: '/uploads/mx4bv3i7159471.jpg', tuoi: ['1-3y', '3-6y', '6-12y'], nhuCau: ['tang-chieu-cao', 'canxi'], nhom: 'tpbvsk', canXacNhan: true },
      { slug: 'lotte-hau-an-nuoc-uong-loi-khuan-bareun-mokjang-thung-24-hop', ten: 'Lotte Háu Ăn – nước uống lợi khuẩn', anh: '/img/sample/lotte-hau-an.jpg', tuoi: ['1-3y', '3-6y', '6-12y', '12-18y'], nhuCau: ['tieu-hoa', 'tang-can'], nhom: 'tpbvsk', canXacNhan: true },
      { slug: 'combo-vang-sua-canxi-men-sysy', ten: 'Combo váng sữa Calciumore + men Sysy', anh: '/uploads/mx4bv3ki2edbbb.jpg', tuoi: ['1-3y', '3-6y', '6-12y', '12-18y'], nhuCau: ['canxi', 'tang-chieu-cao', 'tieu-hoa', 'de-khang'], nhom: 'tpbvsk', canXacNhan: true },
    ],

    /* Tuỳ chọn cho dev: hàm lấy giá / còn hàng thật từ Polome, để thẻ sản phẩm hiện giá đúng.
       async (slugs) => ({ [slug]: { gia: 390000, giaCu: 488000, conHang: true } })
       Để null thì thẻ không hiện giá (tránh hiện giá cũ sai). */
    layThongTinSanPham: null,
  };

  const ghiDe = w.POLOME_DCS_CAU_HINH || {};
  const gop = Object.assign({}, MAC_DINH, ghiDe);
  ['shop', 'duongDan', 'tuVan', 'goiY'].forEach((k) => { gop[k] = Object.assign({}, MAC_DINH[k], ghiDe[k] || {}); });
  NS.cauHinh = gop;
})(typeof window !== 'undefined' ? window : globalThis);
