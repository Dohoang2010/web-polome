// Tạo ảnh nhẹ (webp rộng 600) cho thẻ sản phẩm → <ra>/uploads-a.jpg.webp. Web tự dùng khi có trong public/uploads/nho (src/util.js › imgNho).
// Chạy trên máy có thư viện sharp:  SHARP=<đường dẫn sharp> node tools/anh-nho.cjs <thư mục public> <thư mục ra>
const fs = require('fs'), path = require('path'), sharp = require(process.env.SHARP || 'sharp');
const [pub, ra] = process.argv.slice(2); fs.mkdirSync(ra, { recursive: true });
const di = d => fs.readdirSync(path.join(pub, d), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? di(d + '/' + e.name) : [d + '/' + e.name]));
(async () => {
  let n = 0, a = 0, b = 0; const ds = ['img', 'uploads'].filter(d => fs.existsSync(path.join(pub, d))).flatMap(di).filter(f => /\.(jpe?g|png|webp)$/i.test(f));
  await Promise.all([0, 1, 2, 3].map(async () => { for (let f; (f = ds.pop());) try {
    const g = path.join(pub, f), o = await sharp(g).rotate().resize({ width: 600, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(), s = fs.statSync(g).size;
    if (o.length < s * 0.9) { fs.writeFileSync(path.join(ra, f.replace(/\//g, '-') + '.webp'), o); n++; a += s; b += o.length; }
  } catch (e) { console.error('bỏ qua', f, e.message); } }));
  console.log(`${n} ảnh: ${Math.round(a / 1024)}KB → ${Math.round(b / 1024)}KB`);
})();
