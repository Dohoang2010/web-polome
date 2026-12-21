// Chính sách bảo mật: nêu đủ nền tảng quảng cáo (Meta, TikTok, Zalo, Google) – 21/12/2026. Sửa đúng từng câu, không đè phần admin tự sửa.
// Dùng: node tools/patch-privacy-ads.js
try { process.loadEnvFile(); } catch {}
const REPL = [
  [
    "<li><b>Dữ liệu đo lường quảng cáo (Meta Pixel)</b>: khi cửa hàng bật Meta Pixel, trình duyệt của bạn gửi tới Meta Platforms các thao tác",
    "<li><b>Dữ liệu đo lường quảng cáo</b>: khi cửa hàng bật mã đo lường của Meta Pixel (Facebook, Instagram), TikTok, Zalo Ads, Google Ads, Google Analytics hoặc nền tảng quảng cáo khác, trình duyệt của bạn gửi tới nền tảng đó các thao tác"
  ],
  [
    "thông tin trình duyệt và cookie của Meta. Chúng tôi",
    "thông tin trình duyệt và cookie của nền tảng. Chúng tôi"
  ],
  [
    "địa chỉ giao hàng của bạn cho Meta.</li>",
    "địa chỉ giao hàng của bạn cho các nền tảng này.</li>"
  ],
  [
    "Ngoài Meta Pixel nêu trên, website",
    "Ngoài các mã đo lường nêu trên, website"
  ],
  [
    "<li>Đo lường hiệu quả quảng cáo trên Facebook / Instagram và hiển thị quảng cáo phù hợp hơn (khi bật Meta Pixel).</li>",
    "<li>Đo lường hiệu quả quảng cáo trên Facebook / Instagram, TikTok, Zalo, Google và hiển thị quảng cáo phù hợp hơn (khi bật mã đo lường tương ứng).</li>"
  ],
  [
    "<li>Meta Platforms (Facebook, Instagram) – dữ liệu",
    "<li>Meta Platforms (Facebook, Instagram), TikTok, Zalo, Google – khi bật mã đo lường của nền tảng nào thì nền tảng đó nhận dữ liệu"
  ],
  [
    "ở ngoài Việt Nam theo chính sách của Meta. Bạn",
    "ở ngoài Việt Nam theo chính sách của nền tảng đó. Bạn"
  ],
  [
    "chỉnh mục \"Tuỳ chọn quảng cáo\" trong tài khoản Facebook.</li>",
    "chỉnh mục cài đặt quảng cáo trong tài khoản Facebook, TikTok, Zalo, Google.</li>"
  ]
];
const { get, run } = require('../src/db');
const p = get("SELECT id, content FROM pages WHERE slug = 'chinh-sach-bao-mat'"), miss = [];
let t = p.content;
for (const [a, b] of REPL) { if (t.includes(a)) t = t.replace(a, () => b); else if (!t.includes(b)) miss.push(a.slice(0, 60)); }
run("UPDATE pages SET content = ?, updated_at = datetime('now','localtime') WHERE id = ?", t, p.id);
console.log(miss.length ? 'Đã sửa, NHƯNG không thấy: ' + miss.join(' | ') : 'Đã cập nhật Chính sách bảo mật.');
