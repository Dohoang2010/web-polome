// Bổ sung Chính sách bảo mật: Meta Pixel, gọi lại tư vấn, đánh giá sản phẩm (01/12/2026).
// Sửa đúng từng câu trong trang đang chạy (không ghi đè phần admin đã tự sửa). Câu nào không thấy → báo để sửa tay.
// Dùng: node tools/patch-privacy-pixel.js [file.html] – không có file thì sửa trang trong database.
try { process.loadEnvFile(); } catch {}
const fs = require('fs');

const REPL = [
  ['<li><b>Khi gửi liên hệ</b>: họ tên, số điện thoại, email, nội dung tin nhắn.</li>',
   `<li><b>Khi gửi liên hệ</b>: họ tên, số điện thoại, email, nội dung tin nhắn.</li>
<li><b>Khi nhờ shop gọi lại tư vấn</b>: số điện thoại và sản phẩm bạn đang xem.</li>
<li><b>Khi viết đánh giá sản phẩm</b>: tên hiển thị, số sao, nội dung, ảnh bạn tải lên.</li>`],
  ['địa chỉ IP trong nhật ký máy chủ phục vụ bảo mật.</li>',
   `địa chỉ IP trong nhật ký máy chủ phục vụ bảo mật.</li>
<li><b>Dữ liệu đo lường quảng cáo (Meta Pixel)</b>: khi cửa hàng bật Meta Pixel, trình duyệt của bạn gửi tới Meta Platforms các thao tác trên website (xem trang, xem sản phẩm, thêm vào giỏ, bắt đầu thanh toán, đặt hàng thành công kèm mã sản phẩm và số tiền), cùng địa chỉ IP, thông tin trình duyệt và cookie của Meta. Chúng tôi <b>không</b> gửi họ tên, số điện thoại hay địa chỉ giao hàng của bạn cho Meta.</li>`],
  ['địa chỉ giao hàng của bạn cho Meta.</li>',
   `địa chỉ giao hàng của bạn cho Meta.</li>
<li><b>Đo nguồn khách</b>: website tự ghi bạn đến từ đâu (Facebook, Zalo, Google…) và các bước xem sản phẩm, thêm giỏ, thanh toán bằng một mã ngẫu nhiên lưu trong cookie <code>pl_src</code> (30 ngày); mã này không chứa họ tên, số điện thoại hay địa chỉ IP. Trình duyệt bật "Do Not Track" thì không ghi.</li>`],
  [', và không dùng cookie quảng cáo hay theo dõi của bên thứ ba.',
   '. Ngoài Meta Pixel nêu trên, website không dùng cookie quảng cáo hay theo dõi của bên thứ ba khác.'],
  ['<li>Gửi thông tin khuyến mại <b>chỉ khi bạn đồng ý</b>; bạn có thể từ chối bất cứ lúc nào.</li>',
   `<li>Gửi thông tin khuyến mại <b>chỉ khi bạn đồng ý</b>; bạn có thể từ chối bất cứ lúc nào.</li>
<li>Đo lường hiệu quả quảng cáo trên Facebook / Instagram và hiển thị quảng cáo phù hợp hơn (khi bật Meta Pixel).</li>`],
  ['<li>Nhà cung cấp máy chủ đặt tại Việt Nam – để lưu trữ website.</li>',
   `<li>Nhà cung cấp máy chủ đặt tại Việt Nam – để lưu trữ website.</li>
<li>Meta Platforms (Facebook, Instagram) – dữ liệu đo lường quảng cáo nêu ở mục 1, có thể được chuyển và xử lý ở ngoài Việt Nam theo chính sách của Meta. Bạn có thể hạn chế bằng cách chặn cookie của bên thứ ba trong trình duyệt hoặc chỉnh mục "Tuỳ chọn quảng cáo" trong tài khoản Facebook.</li>`],
];

function patch(html) {
  let out = String(html), miss = [];
  for (const [a, b] of REPL) {
    if (out.includes(b.trim().split('\n').pop())) continue; // đã sửa rồi
    if (!out.includes(a)) { miss.push(a.slice(0, 60)); continue; }
    out = out.replace(a, b);
  }
  return { out, miss };
}
module.exports = patch;

if (require.main === module) {
  const file = process.argv[2];
  if (file) { const r = patch(fs.readFileSync(file, 'utf8')); fs.writeFileSync(file, r.out); console.log('Không thấy:', r.miss); return; }
  const { get, run } = require('../src/db');
  const p = get("SELECT id, content FROM pages WHERE slug = 'chinh-sach-bao-mat'");
  if (!p) return console.log('Không có trang chinh-sach-bao-mat');
  const r = patch(p.content);
  run("UPDATE pages SET content = ?, updated_at = datetime('now','localtime') WHERE id = ?", r.out, p.id);
  console.log(r.miss.length ? 'Đã sửa, NHƯNG không thấy các câu sau (sửa tay trong Admin):\n- ' + r.miss.join('\n- ') : 'Đã cập nhật Chính sách bảo mật.');
}
