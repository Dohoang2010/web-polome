// Viết thêm mô tả cho sản phẩm có mô tả mỏng (SEO). Chỉ dùng thông tin shop đã có
// (mô tả gốc, xuất xứ, thương hiệu, phân loại) + đoạn "phù hợp với ai" / gợi ý viết tay.
// Chạy trên VPS: node scripts/mo-ta-them.js data/shop.db [--ghi]
// Không có --ghi: chỉ in thử. Chỉ sửa sản phẩm có mô tả < 300 ký tự và chưa có HTML.
const { DatabaseSync } = require('node:sqlite');

const THEM = {
  5: { ai: 'Người mê đặc sản vùng cao, dân văn phòng cần món nhâm nhi, gia đình muốn có sẵn món đãi khách ngày Tết.',
    goiY: ['Xé sợi, chấm chẩm chéo hoặc tương ớt, ăn kèm dưa chua là đúng vị Tây Bắc.', 'Hấp nóng 3–5 phút rồi thái lát mỏng làm món mồi khi có khách.', 'Xào cùng ngồng tỏi, lá tỏi hoặc rang cơm cho bữa tối nhanh.', 'Đóng gói đẹp, hợp làm quà biếu dịp lễ Tết.'] },
  8: { ai: 'Gia đình bận rộn cần bữa sáng nhanh, người ăn uống lành mạnh, học sinh – sinh viên cần món ăn nhẹ giữa buổi.',
    goiY: ['Trộn 50g granola với sữa tươi hoặc sữa chua, thêm vài lát chuối, dâu.', 'Ăn khô như bánh snack giòn xốp lúc làm việc.', 'Rắc lên sinh tố, bát açai hoặc kem cho thêm độ giòn.'] },
  9: { ai: 'Gia đình thích nấu chè, hầm canh; người dùng trà thảo mộc hằng ngày; người tìm quà biếu sang trọng.',
    goiY: ['Pha trà: 3–5 quả bổ đôi, hãm cùng kỷ tử hoặc gừng lát với nước sôi.', 'Nấu chè, hầm gà, hầm canh xương, chưng yến cho vị ngọt thanh tự nhiên.', 'Ăn trực tiếp như món ăn vặt, quả to dày thịt, ngọt dẻo.'] },
  10: { ai: 'Bé từ 1 tuổi và cả gia đình muốn dùng sữa tươi nguyên kem nhập khẩu, vị béo thanh, không đường.',
    goiY: ['Uống lạnh hoặc hâm ấm vào bữa sáng.', 'Pha cùng granola, ngũ cốc hoặc làm sinh tố, bánh flan cho bé.'] },
  11: { ai: 'Bé từ 1 tuổi, đặc biệt bé cần sữa đạm dê dễ hấp thu; bố mẹ tìm sữa Hàn Quốc chính hãng.' },
  15: { ai: 'Bé từ sơ sinh và cả gia đình cần bổ sung vitamin D3, K2 dạng giọt dễ dùng. Thường dùng cùng váng sữa canxi Calciumore.' },
  17: { ai: 'Bé ăn dặm, bé lười ăn cơm, bố mẹ cần món rắc cơm nhanh cho bữa sáng và hộp cơm đi học.',
    goiY: ['Rắc lên cơm trắng, cháo, mì cho bé.', 'Trộn cơm nắm, cuộn kimbap mini cho bữa trưa đi học.', 'Gói lớn dùng lâu, nhớ đậy kín để rong biển luôn giòn.'] },
  18: { ai: 'Bé biếng ăn cơm, bé đi học bán trú cần hộp cơm nhanh; cả nhà thích vị rong biển Hàn Quốc.',
    goiY: ['Trộn 1 gói nhỏ với bát cơm nóng là có cơm rong biển.', 'Nắm cơm tam giác, cuộn kimbap cho bé mang đi học.', 'Mua nhiều gói tiết kiệm hơn, có sẵn cho cả tuần.'] },
  19: { ai: 'Bé biếng ăn, chậm tăng cân theo hướng dẫn của nhà sản xuất; bố mẹ tìm sản phẩm Hàn Quốc chính hãng.' },
  20: { ai: 'Bé hay ốm vặt, mới ốm dậy hoặc biếng ăn; bố mẹ muốn chọn vị bé thích (táo lê, việt quất – nho, mix vị).' },
  24: { ai: 'Bé đang lớn, mẹ bầu – mẹ sau sinh và người lớn cần bổ sung canxi; nhiều bé thích vì vị váng sữa thơm.' },
  25: { ai: 'Người lớn, mẹ sau sinh muốn dùng tinh chất nghệ dạng tép tiện mang theo.' },
  26: { ai: 'Bé từ 6 tháng trong giai đoạn ăn dặm đến tuổi đi học; bố mẹ chọn nước ép hữu cơ Hàn Quốc cho con.' },
  27: { ai: 'Bé từ sơ sinh đến trên 1 tuổi (chọn đúng số 1, 2, 3), đặc biệt bé nhạy cảm với đạm sữa bò.' },
  28: { ai: 'Phụ nữ muốn chăm sóc da từ bên trong, mẹ sau sinh (hỏi ý kiến bác sĩ khi đang cho con bú).' },
  30: { ai: 'Da khô, da sạm sau nắng, mẹ sau sinh muốn chăm da tại nhà nhẹ nhàng.' },
  31: { ai: 'Người muốn da trắng hồng tự nhiên khi ra ngoài mà không cần trang điểm cầu kỳ.' },
  32: { ai: 'Bé 2–15 tuổi đang đi học; bố mẹ tìm hồng sâm hữu cơ Hàn Quốc vị dễ uống.' },
  33: { ai: 'Người muốn nâng tone nhanh cho mặt và toàn thân trước khi ra ngoài, tiện mang theo.' },
  34: { ai: 'Người trưởng thành quan tâm đến chăm sóc sức khoẻ và sắc đẹp từ bên trong.' },
  35: { ai: 'Người hay mỏi lưng, vai gáy do ngồi nhiều; người lớn tuổi thích chườm ấm; dùng tốt vào mùa đông.' },
  36: { ai: 'Người thích đôi môi căng mọng, màu hồng tự nhiên, dùng hằng ngày đi làm, đi học.' },
  37: { ai: 'Da xỉn màu, không đều màu, người muốn thêm bước serum vitamin C vào chu trình tối.' },
  47: { ai: 'Người đã quen với peel da, cần chăm sóc lỗ chân lông và vết thâm (nên hỏi chuyên viên da liễu trước).' },
  48: { ai: 'Người muốn đắp mặt nạ cấp ẩm 2–3 lần mỗi tuần, da khô thiếu nước, da xỉn.' },
  49: { ai: 'Nam nữ từ 15 tuổi muốn bổ sung lợi khuẩn; đóng gói kín đáo khi giao hàng.' },
  50: { ai: 'Da cần dưỡng ẩm, làm sáng, người muốn một hũ kem dùng được cả sáng và tối.' },
  51: { ai: 'Da nhạy cảm, da dầu, người cần kem chống nắng nâng tone nhẹ thay kem lót khi đi làm.' },
  53: { ai: 'Da cần phục hồi chuyên sâu, da xỉn mệt mỏi, người muốn bộ đôi dưỡng da từ Pháp.' },
  54: { ai: 'Người muốn dưỡng da sáng, đều màu bằng bộ serum và kem dưỡng dùng tại nhà.' },
  55: { ai: 'Tóc khô xơ, hư tổn sau uốn, nhuộm, duỗi; người muốn tóc mềm mượt hằng ngày.' },
  57: { ai: 'Người muốn chọn combo Meso theo nhu cầu: serum, kem, chống nắng, rửa mặt hay kem mắt.' },
  58: { ai: 'Người muốn trọn bộ chu trình dưỡng sáng da: toner, serum và kem dưỡng cùng dòng Hyalu C+.' },
  59: { ai: 'Người uống nhiều cà phê, trà, muốn làm sạch vết ố và mảng bám tại nhà.' },
  60: { ai: 'Người muốn bắt đầu dùng retinol buổi tối, kết hợp chống nắng ban ngày.' },
  62: { ai: 'Bố mẹ muốn bổ sung canxi và vitamin D3K2 cho bé trong một lần mua, giá combo tốt hơn mua lẻ.' },
  64: { ai: 'Bé từ 6 tháng, bố mẹ muốn mua sẵn trọn bộ nước ép Lotte xanh và D3K2 trong 1 lần đặt.' },
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ten = (p) => esc(p.short_desc || p.name);

function moTa(p, them) {
  const v = (() => { try { return JSON.parse(p.variants || '[]').map((x) => x.label || x.name).filter(Boolean); } catch { return []; } })();
  const food = p.cat === 'food';
  let h = `<p>${esc(p.description)}</p>`;
  h += `<h3>${ten(p)} phù hợp với ai?</h3><p>${esc(them.ai)}</p>`;
  if (them.goiY) h += `<h3>${food ? 'Gợi ý thưởng thức' : 'Gợi ý sử dụng'}</h3><ul>${them.goiY.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  if (v.length > 1) h += `<h3>Các lựa chọn đang bán</h3><ul>${v.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p>Mua số lượng nhiều thường có giá tốt hơn – xem giá từng lựa chọn ở phần chọn phân loại phía trên.</p>`;
  h += `<h3>Câu hỏi thường gặp</h3>`;
  h += `<p><b>Hàng có chính hãng không?</b> Polome bán hàng chính hãng${p.brand ? ` thương hiệu ${esc(p.brand)}` : ''}${p.origin ? `, xuất xứ ${esc(p.origin)}` : ''}; giấy tờ kiểm nghiệm, tự công bố (nếu có) đăng ở mục Thông tin sản phẩm.</p>`;
  h += `<p><b>Giao hàng thế nào?</b> Giao nhanh toàn quốc, được kiểm tra hàng rồi mới thanh toán (COD). Miễn phí giao hàng cho đơn từ 500.000₫ (tính sau giảm giá).</p>`;
  h += `<p><b>Đổi trả ra sao?</b> Đổi trả miễn phí trong 7 ngày nếu sản phẩm lỗi, hư hỏng khi vận chuyển hoặc giao sai – xem <a href="/trang/chinh-sach-doi-tra">chính sách đổi trả</a>.</p>`;
  return h;
}

const [file, ghi] = [process.argv[2], process.argv.includes('--ghi')];
const db = new DatabaseSync(file);
const ps = db.prepare(`SELECT p.id, p.name, p.short_desc, p.brand, p.origin, p.description, p.variants, c.slug cat FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.active = 1`).all();
const up = db.prepare('UPDATE products SET description = ? WHERE id = ?');
let n = 0;
for (const p of ps) {
  const them = THEM[p.id];
  if (!them || String(p.description || '').length >= 300 || /<[a-z]/i.test(p.description || '')) continue;
  const h = moTa(p, them);
  n++;
  if (ghi) up.run(h, p.id); else if (n <= 2) console.log(p.id, h.length, '\n', h, '\n');
}
console.log(ghi ? 'Đã ghi' : 'Sẽ ghi', n, 'sản phẩm');
