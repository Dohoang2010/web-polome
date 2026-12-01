/* =====================================================================
   ĐO CHỈ SỐ CHO BÉ – NỘI DUNG CHỮ (Polome)
   Toàn bộ câu chữ hiển thị: dinh dưỡng, chế độ ăn, vận động theo giai đoạn,
   lời khuyên theo tình trạng, nhận xét chi tiết theo z-score.
   Chuyển nguyên văn từ công cụ cũ (bản 20/10/2026), chỉ đổi các câu bắt buộc theo luật
   và bỏ tên shop cũ. Sửa câu chữ ở đây, không cần đụng code tính toán.
   Không viết công dụng chữa bệnh. Lợi ích sản phẩm luôn "theo nhà sản xuất".
   ===================================================================== */
(function (w) {
  'use strict';
  const NS = (w.PolomeDCS = w.PolomeDCS || {});

  /* Nhóm tuổi (khớp khoá "tuoi" của sản phẩm trong cau-hinh.js) */
  const DO_TUOI = {
    '0-6m': '0–6 tháng',
    '6-12m': '6–12 tháng',
    '1-3y': '1–3 tuổi',
    '3-6y': '3–6 tuổi',
    '6-12y': '6–12 tuổi',
    '12-18y': '12–18 tuổi',
  };

  /* Nhu cầu (khớp khoá "nhuCau" của sản phẩm). Nhãn viết dạng "hỗ trợ", không hứa hẹn kết quả. */
  const NHU_CAU = {
    'tang-chieu-cao': 'Hỗ trợ chiều cao',
    'de-khang': 'Hỗ trợ đề kháng',
    'tang-can': 'Hỗ trợ tăng cân, ăn ngon',
    'phuc-hoi': 'Bồi bổ sau ốm',
    canxi: 'Bổ sung canxi',
    d3k2: 'Vitamin D3 K2',
    'tieu-hoa': 'Hỗ trợ tiêu hoá',
    'vitamin-tong-hop': 'Bổ sung vitamin',
    'an-dam': 'Ăn dặm, trộn cơm',
    organic: 'Hữu cơ (Organic)',
    'sua-cong-thuc': 'Sữa công thức',
    'sua-tuoi': 'Sữa tươi',
    'tri-nao': 'Hỗ trợ trí não',
    'an-vat': 'Ăn vặt lành mạnh',
  };

  /* ---------------- Dinh dưỡng theo giai đoạn ----------------
     Lượng mỗi ngày theo khuyến nghị của Viện Y học Hoa Kỳ (IOM, NIH ODS); DHA theo EFSA. */
  const GIAI_DOAN = {
    '0-6m': {
      trongTam: 'Bú mẹ hoàn toàn trong 6 tháng đầu, bú theo nhu cầu. Bé chưa cần uống nước hay ăn thêm.',
      chat: [
        ['Sữa mẹ', 'Bú theo nhu cầu', 'Đủ năng lượng, đạm và kháng thể cho bé', 'Mẹ ăn đủ bữa, uống đủ nước'],
        ['Vitamin D', '400 IU', 'Sữa mẹ ít vitamin D, bé dễ thiếu nếu ít ra nắng', 'Dạng nhỏ giọt theo hướng dẫn bác sĩ'],
        ['Canxi', '200 mg', 'Xây khung xương ngay từ những tháng đầu', 'Sữa mẹ'],
        ['Sắt', '0,27 mg', 'Bé có sẵn dự trữ sắt từ lúc sinh', 'Sữa mẹ'],
        ['Kẽm', '2 mg', 'Giúp bé lớn và có sức đề kháng', 'Sữa mẹ'],
        ['DHA', 'Qua sữa mẹ', 'Phát triển não và thị lực', 'Mẹ ăn cá 2-3 bữa mỗi tuần'],
      ],
    },
    '6-12m': {
      trongTam: 'Bắt đầu ăn dặm và vẫn bú mẹ. Sắt là chất bé dễ thiếu nhất ở giai đoạn này.',
      chat: [
        ['Sắt', '11 mg', 'Dự trữ sắt từ lúc sinh đã cạn, thiếu sắt làm bé chậm lớn', 'Thịt bò, gan, lòng đỏ trứng, ngũ cốc bổ sung sắt'],
        ['Kẽm', '3 mg', 'Giúp bé ăn ngon và tăng trưởng', 'Thịt, tôm, cua, cá'],
        ['Đạm', '11 g', 'Tạo cơ và mô mới khi bé lớn nhanh', 'Thịt, cá, trứng, đậu phụ'],
        ['Canxi', '260 mg', 'Răng và xương phát triển', 'Sữa mẹ, sữa chua, phô mai'],
        ['Vitamin D', '400 IU', 'Giúp hấp thu canxi', 'Nắng sáng, cá béo, dạng nhỏ giọt'],
        ['DHA', '100 mg', 'Não bộ và thị lực', 'Cá hồi, cá thu xay nhuyễn'],
      ],
    },
    '1-3y': {
      trongTam: 'Bé lớn chậm hơn năm đầu và hay biếng ăn. Cần đủ sữa, đạm và sắt trong 3 bữa chính, 2 bữa phụ.',
      chat: [
        ['Canxi', '700 mg', 'Xương dài ra nhanh khi bé tập đi, tập chạy', 'Khoảng 2 cốc sữa cùng sữa chua, phô mai'],
        ['Vitamin D', '600 IU', 'Giúp hấp thu canxi vào xương', 'Nắng sáng 15 phút, cá béo, trứng'],
        ['Sắt', '7 mg', 'Phòng thiếu máu, giúp bé tỉnh táo, ăn ngon', 'Thịt đỏ, gan, rau lá xanh đậm'],
        ['Kẽm', '3 mg', 'Hỗ trợ vị giác, ăn ngon miệng', 'Thịt, hải sản, các loại đậu'],
        ['Đạm', '13 g', 'Tăng cơ và chiều cao', 'Thịt, cá, trứng, sữa'],
        ['Chất xơ', '19 g', 'Giúp tiêu hoá tốt, ít táo bón', 'Rau củ, trái cây, ngũ cốc nguyên hạt'],
      ],
    },
    '3-6y': {
      trongTam: 'Bé đi mẫu giáo, vận động nhiều và dễ ốm vặt. Ưu tiên đủ canxi, vitamin D và chất tăng đề kháng.',
      chat: [
        ['Canxi', '700-1.000 mg', 'Xương và răng vĩnh viễn hình thành', 'Sữa, sữa chua, phô mai, tôm cua'],
        ['Vitamin D', '600 IU', 'Hấp thu canxi, hỗ trợ miễn dịch', 'Chơi ngoài trời, cá béo, trứng'],
        ['Sắt', '7-10 mg', 'Giúp bé tập trung, ít mệt', 'Thịt đỏ, gan, đậu'],
        ['Kẽm', '3-5 mg', 'Tăng sức đề kháng', 'Thịt, hàu, hạt bí'],
        ['Đạm', '13-19 g', 'Phát triển cơ bắp và chiều cao', 'Thịt, cá, trứng, sữa, đậu phụ'],
        ['Vitamin C', '15-25 mg', 'Giúp hấp thu sắt, bảo vệ cơ thể', 'Cam, ổi, kiwi, rau xanh'],
      ],
    },
    '6-12y': {
      trongTam: 'Tuổi tiểu học: học nhiều, xương dài nhanh trước dậy thì. Đây là lúc tích luỹ canxi quan trọng.',
      chat: [
        ['Canxi', '1.000-1.300 mg', 'Tích luỹ khối xương cho giai đoạn dậy thì', '3 phần sữa và chế phẩm từ sữa mỗi ngày'],
        ['Vitamin D', '600 IU', 'Giúp canxi vào xương', 'Vận động ngoài trời, cá béo'],
        ['Sắt', '8-10 mg', 'Giúp tập trung học tập', 'Thịt đỏ, gan, rau lá xanh đậm'],
        ['Kẽm', '5-8 mg', 'Tăng trưởng và miễn dịch', 'Thịt, hải sản, các loại hạt'],
        ['Đạm', '19-34 g', 'Phát triển cơ và chiều cao', 'Thịt, cá, trứng, sữa'],
        ['DHA và EPA', '250 mg', 'Hỗ trợ trí nhớ và thị lực', 'Cá hồi, cá thu, cá trích 2 bữa mỗi tuần'],
      ],
    },
    '12-18y': {
      trongTam: 'Dậy thì: chiều cao tăng vọt, nhu cầu canxi và sắt cao nhất trong đời. Bé gái cần thêm sắt khi có kinh nguyệt.',
      chat: [
        ['Canxi', '1.300 mg', 'Gần một nửa khối xương trưởng thành hình thành ở tuổi này', 'Sữa, sữa chua, phô mai, đậu phụ'],
        ['Vitamin D', '600 IU', 'Giúp xương chắc khi bé lớn nhanh', 'Vận động ngoài trời, cá béo, trứng'],
        ['Sắt', { 1: '8-11 mg', 2: '8-15 mg' }, 'Tạo máu cho cơ thể đang lớn nhanh', 'Thịt bò, gan, rau lá xanh đậm'],
        ['Kẽm', { 1: '8-11 mg', 2: '8-9 mg' }, 'Cần cho dậy thì và tăng trưởng', 'Thịt, hàu, hạt bí, các loại đậu'],
        ['Đạm', { 1: '34-52 g', 2: '34-46 g' }, 'Tăng cơ và chiều cao', 'Thịt, cá, trứng, sữa, đậu'],
        ['DHA và EPA', '250 mg', 'Hỗ trợ học tập và tim mạch', 'Cá béo 2 bữa mỗi tuần'],
      ],
    },
  };

  /* ---------------- Chế độ ăn theo giai đoạn ----------------
     Tham khảo khuyến nghị nuôi dưỡng trẻ nhỏ của WHO/UNICEF và tháp dinh dưỡng của Viện Dinh dưỡng Quốc gia; lượng chỉ là mức trung bình. */
  const CHE_DO_AN = {
    '0-6m': {
      bua: [['Bữa', 'Bú mẹ theo nhu cầu, 8-12 cữ/ngày'], ['Nước', 'Không cần uống thêm'], ['Ăn dặm', 'Chưa ăn, đợi đủ 6 tháng']],
      nhom: [['🤱', 'Sữa mẹ', 'Là thức ăn duy nhất và đầy đủ nhất cho bé 6 tháng đầu, kể cả trời nóng.'],
        ['👀', 'Dấu hiệu bé bú đủ', 'Khoảng 6 tã ướt mỗi ngày, bé tăng cân đều, ngủ ngon sau bú.'],
        ['🥗', 'Mẹ ăn gì', 'Mẹ ăn đủ 3 bữa, thêm bữa phụ, uống đủ nước; ăn cá 2-3 bữa mỗi tuần.']],
      thucDon: [],
      tranh: ['Nước lọc, nước cháo, nước hoa quả', 'Mật ong', 'Ăn dặm trước 6 tháng'],
      ghi: 'Không bú mẹ được, mẹ hỏi nhân viên y tế để được hướng dẫn cách nuôi phù hợp.',
    },
    '6-12m': {
      bua: [['6-8 tháng', '2-3 bữa ăn dặm + bú mẹ'], ['9-12 tháng', '3-4 bữa ăn dặm + 1-2 bữa phụ + bú mẹ'], ['Độ thô', 'Bột/cháo nghiền → cháo hạt, thức ăn băm nhỏ']],
      nhom: [['🍚', 'Tinh bột', 'Bột/cháo gạo, khoai; bắt đầu 2-3 thìa, tăng dần tới khoảng 2/3 bát mỗi bữa.'],
        ['🥩', 'Đạm', 'Thịt, cá, trứng, tôm, đậu phụ băm nhuyễn – mỗi bữa 1-2 thìa canh, gan 1 lần/tuần.'],
        ['🥬', 'Rau củ', 'Bí đỏ, cà rốt, rau ngót, cải… nấu chín, nghiền vào cháo.'],
        ['🫒', 'Dầu, mỡ', 'Mỗi bữa thêm 1 thìa cà phê dầu ăn hoặc mỡ để đủ năng lượng.'],
        ['🍌', 'Trái cây', 'Chuối, đu đủ, xoài nạo hoặc nghiền làm bữa phụ.']],
      thucDon: [['Sáng', 'Bú mẹ'], ['9h', 'Cháo thịt bò bí đỏ + dầu ăn'], ['11h', 'Bú mẹ'], ['14h', 'Chuối nghiền / sữa chua'], ['17h', 'Cháo cá rau ngót + dầu ăn'], ['Tối', 'Bú mẹ']],
      tranh: ['Muối, nước mắm, đường cho vào đồ ăn của bé', 'Mật ong (trước 12 tháng)', 'Sữa tươi thay cho sữa mẹ', 'Hạt, đồ cứng dễ hóc'],
      ghi: 'Mỗi lần cho bé thử 1 món mới và theo dõi 2-3 ngày để biết bé có dị ứng không.',
    },
    '1-3y': {
      bua: [['Bữa', '3 bữa chính + 2 bữa phụ'], ['Sữa', 'Khoảng 500 ml/ngày (sữa mẹ hoặc sữa, sữa chua)'], ['Nước', 'Khoảng 1 lít/ngày gồm cả sữa, canh']],
      nhom: [['🍚', 'Tinh bột', 'Cơm nát, cháo, mì, khoai – khoảng 1-2 bát con mỗi ngày.'],
        ['🥩', 'Đạm', 'Thịt, cá, trứng, tôm, đậu – mỗi bữa chính 1 phần, xoay vòng các loại.'],
        ['🥛', 'Sữa và chế phẩm', 'Khoảng 2 cốc sữa cùng sữa chua, phô mai.'],
        ['🥬', 'Rau xanh', 'Mỗi bữa chính có rau, thái nhỏ, nấu mềm.'],
        ['🍊', 'Trái cây', '1-2 phần mỗi ngày làm bữa phụ.']],
      thucDon: [['7h', 'Cháo / phở thịt bò + 1 hộp sữa chua'], ['9h30', 'Sữa + 1 quả chuối'], ['11h', 'Cơm nát, cá kho, canh rau ngót'], ['15h', 'Sữa + bánh flan / hoa quả'], ['18h', 'Cơm nát, trứng hấp thịt, rau luộc'], ['21h', 'Sữa trước khi ngủ']],
      tranh: ['Nước ngọt, bánh kẹo, đồ chiên rán', 'Ép ăn, cho xem màn hình khi ăn', 'Nho, hạt, thạch nguyên miếng (dễ hóc)'],
      ghi: 'Bé biếng ăn: mỗi bữa không quá 30 phút, không cho ăn vặt sát bữa, cho bé tự xúc.',
    },
    '3-6y': {
      bua: [['Bữa', '3 bữa chính + 1-2 bữa phụ'], ['Sữa', '2-3 cốc/ngày (khoảng 500 ml)'], ['Nước', '1-1,5 lít/ngày']],
      nhom: [['🍚', 'Tinh bột', 'Cơm, bún, phở, khoai – khoảng 2-3 bát con mỗi ngày.'],
        ['🥩', 'Đạm', 'Thịt, cá, trứng, tôm, đậu phụ – mỗi bữa chính 1 phần; cá 2-3 bữa mỗi tuần.'],
        ['🥛', 'Sữa và chế phẩm', 'Sữa, sữa chua, phô mai giúp đủ canxi cho xương, răng.'],
        ['🥬', 'Rau xanh', 'Khoảng 1-2 bát con rau mỗi ngày, nhiều màu.'],
        ['🍊', 'Trái cây', '2 phần mỗi ngày (VD: 1 quả cam, 1 quả chuối).']],
      thucDon: [['6h30', 'Bánh mì trứng + 1 cốc sữa'], ['Trưa', 'Cơm, thịt rim, canh bí, rau cải luộc'], ['15h', 'Sữa chua + hoa quả'], ['18h', 'Cơm, cá sốt cà chua, canh rau ngót'], ['20h30', '1 cốc sữa']],
      tranh: ['Nước ngọt, trà sữa, bánh kẹo', 'Đồ ăn nhanh, xúc xích, đồ chiên rán nhiều', 'Bỏ bữa sáng'],
      ghi: 'Cho bé ăn cùng cả nhà và tự chọn món trong các món lành mạnh, bé sẽ ăn hợp tác hơn.',
    },
    '6-12y': {
      bua: [['Bữa', '3 bữa chính + 1 bữa phụ'], ['Sữa', '3 phần/ngày (sữa, sữa chua, phô mai)'], ['Nước', '1,5-2 lít/ngày']],
      nhom: [['🍚', 'Tinh bột', 'Cơm, bún, mì, ngô, khoai – ưu tiên ngũ cốc nguyên hạt, khoảng 3-4 bát con mỗi ngày.'],
        ['🥩', 'Đạm', 'Thịt nạc, cá, trứng, tôm, đậu – mỗi bữa chính có đạm; cá béo 2 bữa mỗi tuần.'],
        ['🥛', 'Sữa và chế phẩm', '3 phần mỗi ngày để tích luỹ canxi trước dậy thì.'],
        ['🥬', 'Rau xanh', 'Khoảng 2 bát con mỗi ngày.'],
        ['🍊', 'Trái cây', '2-3 phần mỗi ngày.']],
      thucDon: [['6h30', 'Xôi / phở / bánh mì kẹp trứng + 1 cốc sữa'], ['Trưa', 'Cơm, thịt gà, canh rau, đậu phụ sốt cà'], ['16h', 'Sữa chua + hoa quả hoặc 1 nắm hạt'], ['Tối', 'Cơm, cá kho, rau xào, canh'], ['21h', '1 cốc sữa']],
      tranh: ['Trà sữa, nước ngọt có ga', 'Đồ ăn nhanh, mì gói thay bữa', 'Bỏ bữa sáng trước khi đi học'],
      ghi: 'Bữa sáng đủ tinh bột, đạm và sữa giúp bé tập trung học buổi sáng.',
    },
    '12-18y': {
      bua: [['Bữa', '3 bữa chính + 1-2 bữa phụ'], ['Sữa', '3-4 phần/ngày'], ['Nước', '2-2,5 lít/ngày, thêm khi chơi thể thao']],
      nhom: [['🍚', 'Tinh bột', 'Nhu cầu năng lượng cao nhất trong đời: cơm, bún, khoai, ngũ cốc nguyên hạt đủ mỗi bữa.'],
        ['🥩', 'Đạm', 'Thịt nạc, cá, trứng, đậu – mỗi bữa chính; thịt bò, gan giúp đủ sắt (bé gái có kinh nguyệt cần nhiều hơn).'],
        ['🥛', 'Sữa và chế phẩm', '3-4 phần mỗi ngày – gần một nửa khối xương trưởng thành hình thành ở tuổi này.'],
        ['🥬', 'Rau xanh', 'Khoảng 2-3 bát con mỗi ngày.'],
        ['🍊', 'Trái cây', '2-3 phần mỗi ngày, ưu tiên quả giàu vitamin C (cam, ổi, kiwi).']],
      thucDon: [['6h30', 'Bánh mì trứng / phở bò + 1 cốc sữa'], ['Trưa', 'Cơm, thịt bò xào rau, canh, đậu phụ'], ['16h', 'Sữa chua, hoa quả, 1 nắm hạt'], ['Tối', 'Cơm, cá hồi / cá thu, rau luộc, canh'], ['Tối muộn', '1 cốc sữa nếu học khuya']],
      tranh: ['Ăn kiêng, nhịn ăn để giảm cân', 'Nước tăng lực, trà sữa, đồ ăn nhanh thường xuyên', 'Bỏ bữa sáng'],
      ghi: 'Tuổi dậy thì dễ ăn kiêng sai cách: muốn giảm cân, con nên tăng vận động và giảm đồ ngọt thay vì bỏ bữa.',
    },
  };

  /* Điều chỉnh bữa ăn theo tình trạng (từ 6 tháng) */
  const AN_TINH_TRANG = {
    thapCoi: 'Chiều cao thấp hơn chuẩn: mỗi bữa chính đều có đạm (thịt, cá, trứng), đủ sữa mỗi ngày, thêm thực phẩm giàu kẽm, canxi (tôm, cua, hàu, sữa chua, phô mai).',
    hoiThap: 'Để hỗ trợ chiều cao: đủ đạm mỗi bữa, đủ 2-3 phần sữa mỗi ngày và thêm thực phẩm giàu canxi, kẽm.',
    gay: 'Bé nhẹ cân: chia nhỏ thành 5-6 bữa, thêm dầu ăn, bơ, phô mai, sữa vào món ăn để tăng năng lượng mà không cần ăn nhiều hơn.',
    thuaCan: 'Bé thừa cân: không bỏ bữa, giữ đủ đạm và rau; giảm nước ngọt, bánh kẹo, đồ chiên; thay sữa có đường bằng sữa không đường; ăn chậm, nhai kỹ.',
    nguyCo: 'Bé có nguy cơ thừa cân: hạn chế đồ ngọt, nước ngọt và đồ ăn vặt, tăng rau xanh trong bữa chính.',
  };

  /* ---------------- Vận động theo giai đoạn ----------------
     Thời lượng theo khuyến nghị của WHO (trẻ dưới 5 tuổi: 2019; 5-17 tuổi: 2020); giấc ngủ theo Viện Hàn lâm Y học Giấc ngủ Hoa Kỳ (AASM). */
  const VAN_DONG = {
    '0-6m': {
      trongTam: 'Bé chưa cần "tập thể dục". Mẹ cho bé nằm sấp chơi và cử động tự do nhiều lần trong ngày để cổ, lưng và tay chân khoẻ dần.',
      chiTieu: [['Vận động', 'Nhiều lần/ngày, nằm sấp tổng 30 phút'], ['Màn hình', 'Không xem'], ['Giấc ngủ', '14-17 giờ (gồm giấc ngày)']],
      goiY: [['🤸', 'Nằm sấp chơi (tummy time)', 'Bắt đầu 3-5 phút mỗi lần khi bé tỉnh, tăng dần. Đặt đồ chơi trước mặt để bé ngẩng đầu.'],
        ['🦶', 'Đạp chân, với tay', 'Treo đồ chơi để bé với, đạp; cho bé nằm trên thảm thay vì nằm nôi, ghế rung quá lâu.'],
        ['🛁', 'Chơi khi tắm, massage', 'Massage tay chân nhẹ nhàng sau tắm giúp bé thư giãn, ngủ ngon.']],
      luuY: 'Không để bé ngồi ghế ăn, xe đẩy, địu quá 1 giờ liền.',
    },
    '6-12m': {
      trongTam: 'Bé tập lẫy, bò, ngồi, đứng vịn. Mẹ tạo không gian an toàn trên sàn để bé tự di chuyển nhiều nhất có thể.',
      chiTieu: [['Vận động', 'Nhiều lần/ngày, chơi trên sàn'], ['Màn hình', 'Không xem'], ['Giấc ngủ', '12-16 giờ (gồm giấc ngày)']],
      goiY: [['🐾', 'Tập bò, trườn', 'Đặt đồ chơi xa một chút để bé bò tới lấy; bò giúp phối hợp tay chân và chắc vai.'],
        ['🧸', 'Đứng vịn, men theo ghế', 'Kê sofa, bàn thấp chắc chắn để bé vịn đứng và tập bước.'],
        ['🎶', 'Chơi cùng bố mẹ', 'Lăn bóng, vỗ tay theo nhạc, ú oà – vận động kèm tương tác giúp bé phát triển ngôn ngữ.']],
      luuY: 'Không dùng xe tập đi (dễ ngã, không giúp bé đi sớm hơn). Không để bé ngồi ghế, xe đẩy quá 1 giờ liền.',
    },
    '1-3y': {
      trongTam: 'Bé tập đi vững, chạy, leo trèo. Cần ít nhất 3 giờ vận động mỗi ngày, rải đều, càng nhiều kiểu càng tốt.',
      chiTieu: [['Vận động', 'Ít nhất 180 phút/ngày'], ['Màn hình', 'Dưới 2 tuổi: không; 2 tuổi: tối đa 1 giờ'], ['Giấc ngủ', '11-14 giờ (gồm giấc ngày)']],
      goiY: [['🏃', 'Chạy nhảy, leo trèo', 'Chơi ở công viên, sân chơi; leo cầu trượt thấp, bò qua đường hầm.'],
        ['⚽', 'Đá bóng, ném bóng', 'Bóng to, mềm giúp bé phối hợp tay - mắt - chân.'],
        ['💃', 'Nhảy theo nhạc', 'Nhún nhảy, giậm chân, xoay vòng theo bài hát thiếu nhi.'],
        ['🚲', 'Xe chòi chân', 'Giúp bé giữ thăng bằng, khoẻ chân, làm quen trước khi đạp xe.']],
      luuY: 'Không để bé ngồi yên quá 1 giờ liền. Khi bé ngồi, đọc truyện, chơi xếp hình tốt hơn xem màn hình.',
    },
    '3-6y': {
      trongTam: 'Tuổi mẫu giáo: ít nhất 3 giờ vận động mỗi ngày, trong đó có 1 giờ vận động mạnh làm bé thở nhanh, ra mồ hôi.',
      chiTieu: [['Vận động', '180 phút/ngày, trong đó 60 phút mạnh'], ['Màn hình', 'Tối đa 1 giờ/ngày'], ['Giấc ngủ', '10-13 giờ (gồm giấc trưa)']],
      goiY: [['🏊', 'Bơi', 'Vận động toàn thân, tốt cho tim phổi; cho bé học bơi để an toàn dưới nước.'],
        ['🪢', 'Nhảy dây, bật nhảy', 'Lò cò, nhảy ô, bật xa – các bài có bật nhảy giúp xương chắc khoẻ.'],
        ['🚴', 'Đạp xe', 'Xe có bánh phụ hoặc xe thăng bằng, đội mũ bảo hiểm.'],
        ['🤾', 'Trò chơi vận động', 'Đuổi bắt, kéo co, ném bóng, múa, võ thiếu nhi – bé vui là bé chịu vận động.']],
      luuY: 'Vận động ngoài trời buổi sáng vừa có nắng cho vitamin D vừa giúp bé ngủ ngon hơn.',
    },
    '6-12y': {
      trongTam: 'Tuổi tiểu học: trung bình ít nhất 60 phút vận động vừa đến mạnh mỗi ngày, chủ yếu là vận động sức bền.',
      chiTieu: [['Vận động', '60 phút/ngày vừa đến mạnh'], ['Tập mạnh, chắc xương', 'Ít nhất 3 buổi/tuần'], ['Màn hình giải trí', 'Càng ít càng tốt, nên dưới 2 giờ'], ['Giấc ngủ', '9-12 giờ']],
      goiY: [['🏊', 'Bơi lội', 'Môn toàn thân, ít chấn thương, phù hợp hầu hết các bé.'],
        ['🏀', 'Bóng rổ, cầu lông, bóng chuyền', 'Nhiều động tác bật nhảy, vươn người giúp xương chắc khoẻ.'],
        ['⚽', 'Bóng đá, chạy bộ, đạp xe', 'Tăng sức bền tim phổi, giúp bé tập trung học tốt hơn.'],
        ['🥋', 'Võ, nhảy dây, leo trèo', 'Tăng sức mạnh cơ và xương – thay cho tạ, bé chưa cần tập tạ nặng.']],
      luuY: 'Mỗi 1 giờ ngồi học, cho bé đứng dậy đi lại, vươn vai vài phút.',
    },
    '12-18y': {
      trongTam: 'Tuổi dậy thì: trung bình ít nhất 60 phút vận động vừa đến mạnh mỗi ngày. Đây là giai đoạn xương tích luỹ nhanh nhất.',
      chiTieu: [['Vận động', '60 phút/ngày vừa đến mạnh'], ['Tập mạnh, chắc xương', 'Ít nhất 3 buổi/tuần'], ['Màn hình giải trí', 'Càng ít càng tốt'], ['Giấc ngủ', '8-10 giờ']],
      goiY: [['🏀', 'Bóng rổ, bóng chuyền, cầu lông', 'Môn có bật nhảy giúp xương chắc khoẻ trong giai đoạn lớn nhanh.'],
        ['🏊', 'Bơi, chạy bộ, đạp xe', 'Rèn sức bền, giảm căng thẳng học tập.'],
        ['💪', 'Tập sức mạnh', 'Hít đất, plank, squat, kéo xà – tập đúng kỹ thuật, tăng dần, có người hướng dẫn nếu dùng tạ.'],
        ['🧘', 'Giãn cơ, yoga', 'Giúp dáng thẳng, giảm đau mỏi khi ngồi học lâu.']],
      luuY: 'Ngủ đủ giấc, ngủ trước 23 giờ: hormone tăng trưởng tiết nhiều khi ngủ sâu.',
    },
  };

  /* Gợi ý môn theo giới tính (từ 3 tuổi): 1 bé trai, 2 bé gái – thay cho danh sách chung */
  const VD_GIOI = {
    '3-6y': {
      1: { goiY: [['🏊', 'Bơi', 'Vận động toàn thân, tốt cho tim phổi; học bơi sớm để an toàn dưới nước.'],
        ['⚽', 'Đá bóng mini, chạy đuổi', 'Bé trai tuổi này thích chạy nhảy, tranh bóng – giúp khoẻ chân, nhanh nhẹn.'],
        ['🥋', 'Võ thiếu nhi', 'Vovinam, taekwondo: khoẻ cơ, rèn tính kỷ luật và tự tin.'],
        ['🚴', 'Xe thăng bằng, đạp xe', 'Rèn thăng bằng, sức bền chân; nhớ đội mũ bảo hiểm.']],
        ghi: 'Bé trai thường hiếu động: cho bé xả năng lượng ngoài trời mỗi ngày, bé sẽ ngủ ngon và ít quấy hơn.' },
      2: { goiY: [['🏊', 'Bơi', 'Vận động toàn thân, tốt cho tim phổi; học bơi sớm để an toàn dưới nước.'],
        ['💃', 'Múa, ballet thiếu nhi', 'Giúp bé dẻo dai, giữ dáng thẳng, cảm thụ âm nhạc.'],
        ['🪢', 'Nhảy dây, lò cò, nhảy ô', 'Các trò bật nhảy giúp xương chắc khoẻ, chân khoẻ.'],
        ['🤸', 'Thể dục nhịp điệu, leo trèo sân chơi', 'Tăng sự khéo léo, thăng bằng và sức mạnh tay.']],
        ghi: 'Bé gái cũng cần vận động mạnh 60 phút mỗi ngày như bé trai: khuyến khích bé chạy nhảy, đừng chỉ chơi tĩnh.' },
    },
    '6-12y': {
      1: { goiY: [['⚽', 'Bóng đá', 'Tăng sức bền, phối hợp đồng đội; chơi 2-3 buổi mỗi tuần.'],
        ['🏀', 'Bóng rổ', 'Nhiều động tác bật nhảy, vươn người giúp xương chắc khoẻ.'],
        ['🏊', 'Bơi lội', 'Môn toàn thân, ít chấn thương.'],
        ['🥋', 'Võ: karate, taekwondo, vovinam', 'Tăng sức mạnh cơ, phản xạ và tính kỷ luật.']],
        ghi: 'Bé trai thường dậy thì khoảng 9-14 tuổi, muộn hơn bé gái: duy trì môn có bật nhảy và ngủ đủ để chuẩn bị cho giai đoạn cao vọt.' },
      2: { goiY: [['🏸', 'Cầu lông', 'Vươn người, bật nhảy liên tục; dễ tập cùng bố mẹ, bạn bè.'],
        ['💃', 'Múa, aerobic, nhảy hiện đại', 'Rèn sức bền, sự dẻo dai và dáng đẹp, bé gái thường rất thích.'],
        ['🏊', 'Bơi lội', 'Môn toàn thân, ít chấn thương.'],
        ['🏐', 'Nhảy dây, bóng chuyền mini', 'Bật nhảy nhiều giúp xương chắc khoẻ trước tuổi dậy thì.']],
        ghi: 'Bé gái thường dậy thì sớm hơn, khoảng 8-13 tuổi – đây là lúc chiều cao tăng nhanh, mẹ giữ cho bé vận động đều và ngủ đủ.' },
    },
    '12-18y': {
      1: { goiY: [['🏀', 'Bóng rổ, bóng chuyền', 'Bật nhảy nhiều, hỗ trợ xương chắc khoẻ trong giai đoạn cao vọt.'],
        ['💪', 'Tập sức mạnh', 'Hít đất, kéo xà, squat, plank; tập tạ nhẹ khi có người hướng dẫn đúng kỹ thuật.'],
        ['⚽', 'Bóng đá, chạy bộ', 'Rèn sức bền tim phổi, giải toả căng thẳng học tập.'],
        ['🏊', 'Bơi', 'Toàn thân, giúp vai lưng phát triển cân đối.']],
        ghi: 'Tập sức mạnh đúng cách không làm con thấp đi; chỉ tránh tạ nặng khi chưa có người hướng dẫn.' },
      2: { goiY: [['🏸', 'Cầu lông, bóng chuyền', 'Vận động vừa sức, nhiều bật nhảy, dễ chơi cùng bạn.'],
        ['💃', 'Nhảy, aerobic, zumba', 'Tăng sức bền, vui và dễ duy trì lâu dài.'],
        ['🧘', 'Yoga, pilates', 'Dẻo dai, giữ dáng thẳng, giảm đau mỏi khi ngồi học lâu.'],
        ['🏊', 'Bơi, đạp xe', 'Rèn sức bền, tốt cho tim phổi.']],
        ghi: 'Tuổi dậy thì nhiều bé gái giảm vận động: mẹ khuyến khích con chọn môn mình thích, tập cùng bạn. Những ngày có kinh vẫn vận động nhẹ được.' },
    },
  };

  /* Gợi ý thêm theo tình trạng (chỉ áp dụng từ 1 tuổi) */
  const VD_TINH_TRANG = {
    thapCoi: 'Chiều cao của bé đang thấp hơn chuẩn: ưu tiên các môn vận động toàn thân, bật nhảy như bơi, bóng rổ, nhảy dây, cầu lông; cho bé ngủ trước 22 giờ và chơi ngoài trời buổi sáng.',
    hoiThap: 'Để hỗ trợ chiều cao: thêm các môn có bật nhảy, vươn người (nhảy dây, bóng rổ, bơi, cầu lông) và giữ giấc ngủ đủ, ngủ sớm.',
    thuaCan: 'Bé đang thừa cân: tăng dần thời gian vận động vừa đến mạnh (đạp xe, bơi, đi bộ nhanh, chơi bóng), giảm thời gian ngồi xem màn hình, cả nhà cùng vận động để bé có động lực. Không bắt bé nhịn ăn.',
    nguyCo: 'Bé có nguy cơ thừa cân: mỗi ngày thêm vận động ngoài trời, hạn chế màn hình và đồ ăn vặt khi ngồi xem.',
    gay: 'Bé đang nhẹ cân: vận động vừa sức, vui chơi là chính, không ép tập nặng; cho bé ăn bữa phụ sau khi vận động để bù năng lượng.',
  };

  /* Lời khuyên và nhu cầu sản phẩm theo tình trạng.
     needs: thứ tự ưu tiên khi chọn sản phẩm; tranh: nhu cầu KHÔNG gợi ý (VD bé thừa cân thì bỏ món "tăng cân"). */
  const TINH_TRANG = {
    thapCoi: { needs: ['tang-chieu-cao', 'canxi', 'd3k2'], loi: 'Chiều cao của bé đang thấp hơn chuẩn WHO. Mẹ ưu tiên đủ đạm (thịt, cá, trứng, sữa), canxi, vitamin D và kẽm, cho bé ngủ trước 22 giờ và vận động ngoài trời mỗi ngày. Mẹ nên đưa bé đi khám dinh dưỡng để tìm nguyên nhân.' },
    hoiThap: { needs: ['tang-chieu-cao', 'canxi', 'd3k2'], loi: 'Chiều cao của bé vẫn trong chuẩn nhưng dưới mức trung bình. Mẹ chú ý đủ sữa, đạm, canxi, vitamin D và giấc ngủ để bé bắt kịp đà tăng trưởng.' },
    gay: { needs: ['tang-can', 'tieu-hoa', 'an-dam', 'phuc-hoi'], loi: 'Bé đang nhẹ cân so với chuẩn. Mẹ chia nhỏ bữa, thêm dầu ăn, bơ, sữa vào món ăn để tăng năng lượng, và chú ý tiêu hoá của bé. Nếu bé sụt cân hoặc ốm kéo dài, mẹ đưa bé đi khám.' },
    thuaCan: { needs: ['tieu-hoa', 'de-khang', 'sua-tuoi', 'organic'], tranh: 'tang-can', loi: 'Cân nặng của bé đang vượt chuẩn so với chiều cao. Mẹ giảm nước ngọt, bánh kẹo, đồ chiên; tăng rau xanh và chất xơ; cho bé vận động ít nhất 60 phút mỗi ngày. Không để bé nhịn ăn hay ăn kiêng khắt khe vì bé vẫn đang lớn.' },
    nguyCo: { needs: ['tieu-hoa', 'de-khang', 'sua-tuoi', 'organic'], tranh: 'tang-can', loi: 'Bé có nguy cơ thừa cân. Mẹ hạn chế đồ ngọt, nước ngọt và cho bé vận động nhiều hơn, theo dõi lại sau 1-2 tháng.' },
    tot: { needs: ['de-khang', 'tang-chieu-cao', 'canxi', 'tri-nao', 'vitamin-tong-hop'], loi: 'Bé đang phát triển cân đối theo chuẩn WHO. Mẹ duy trì bữa ăn đa dạng, đủ sữa, ngủ đủ giấc và đo lại mỗi 1-3 tháng để theo dõi đà tăng trưởng.' },
  };

  /* Nhận xét chi tiết theo z-score: [ngưỡng trên, tone, câu]. Chia mịn hơn ngưỡng WHO để mẹ biết bé đang ở đâu trong vùng chuẩn. */
  const NX = {
    hfa: [[-3, 'bad', 'Bé thấp còi nặng so với chuẩn WHO. Mẹ nên đưa bé đi khám dinh dưỡng sớm.'],
      [-2, 'warn', 'Bé đang thấp còi (dưới mức −2SD). Mẹ cần cải thiện dinh dưỡng, giấc ngủ và nên hỏi ý kiến bác sĩ.'],
      [-1, 'warn', 'Vẫn trong chuẩn nhưng thuộc nhóm thấp. Mẹ nên ưu tiên cải thiện chiều cao để bé bắt kịp các bạn.'],
      [-0.5, 'good', 'Trong chuẩn, thấp hơn mức trung bình một chút.'],
      [0.5, 'good', 'Ngang mức trung bình của trẻ cùng tuổi.'],
      [1, 'good', 'Trong chuẩn, cao hơn mức trung bình.'],
      [2, 'good', 'Bé thuộc nhóm cao, chiều cao phát triển rất tốt.'],
      [3, 'good', 'Bé rất cao so với các bạn cùng tuổi, vẫn trong ngưỡng WHO.'],
      [99, 'info', 'Bé cao vượt trội (trên +3SD). Thường do di truyền; nếu bố mẹ không cao, mẹ nên hỏi ý kiến bác sĩ.']],
    wfa: [[-3, 'bad', 'Bé nhẹ cân nặng so với chuẩn WHO. Mẹ nên đưa bé đi khám dinh dưỡng sớm.'],
      [-2, 'warn', 'Bé đang nhẹ cân so với tuổi. Mẹ cần tăng năng lượng và đạm trong bữa ăn.'],
      [-1, 'warn', 'Vẫn trong chuẩn nhưng thuộc nhóm nhẹ cân. Mẹ chú ý cho bé ăn đủ bữa, đủ năng lượng.'],
      [-0.5, 'good', 'Trong chuẩn, nhẹ hơn mức trung bình một chút.'],
      [0.5, 'good', 'Ngang mức trung bình của trẻ cùng tuổi.'],
      [1, 'good', 'Trong chuẩn, nặng hơn mức trung bình.'],
      [2, 'good', 'Trong chuẩn, thuộc nhóm nặng cân. Mẹ xem BMI để biết cân nặng có cân đối với chiều cao không.'],
      [99, 'info', 'Bé nặng hơn hầu hết các bạn cùng tuổi. Mẹ xem BMI để biết bé có thừa cân không.']],
  };
  const NX_BMI = (nho) => [[-3, 'bad', 'Bé gầy còm nặng: cân nặng quá thấp so với chiều cao. Mẹ nên đưa bé đi khám sớm.'],
    [-2, 'warn', 'Bé đang gầy so với chiều cao. Mẹ cần tăng năng lượng và đạm để bé lên cân.'],
    [-1, 'good', 'Trong chuẩn nhưng hơi gầy so với chiều cao, mẹ có thể cho bé ăn thêm bữa phụ.'],
    [1, 'good', 'Cân nặng cân đối với chiều cao.'],
    ...(nho
      ? [[2, 'info', 'Bé có nguy cơ thừa cân. Mẹ hạn chế đồ ngọt và cho bé vận động nhiều hơn.'], [3, 'warn', 'Bé đang thừa cân so với chiều cao.'], [99, 'bad', 'Bé béo phì so với chiều cao. Mẹ nên hỏi ý kiến bác sĩ dinh dưỡng.']]
      : [[2, 'warn', 'Bé đang thừa cân so với chiều cao.'], [99, 'bad', 'Bé béo phì so với chiều cao. Mẹ nên hỏi ý kiến bác sĩ dinh dưỡng.']])];

  /* Các câu bắt buộc / cảnh báo (giữ nguyên chữ) */
  const CAU_BAT_BUOC = {
    thamKhao: 'Kết quả chỉ để tham khảo, không thay thế tư vấn của bác sĩ.',
    tpbvsk: 'Thực phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.',
    suaMe: 'Sữa mẹ là thức ăn tốt nhất cho sức khỏe và sự phát triển toàn diện của trẻ nhỏ.',
    theoNsx: 'Công dụng sản phẩm theo thông tin của nhà sản xuất.',
    riengTu: 'Số đo của bé chỉ lưu trên máy này khi mẹ tích chọn, không gửi đi đâu.',
  };

  NS.noiDung = { DO_TUOI, NHU_CAU, GIAI_DOAN, CHE_DO_AN, AN_TINH_TRANG, VAN_DONG, VD_GIOI, VD_TINH_TRANG, TINH_TRANG, NX, NX_BMI, CAU_BAT_BUOC };
})(typeof window !== 'undefined' ? window : globalThis);
