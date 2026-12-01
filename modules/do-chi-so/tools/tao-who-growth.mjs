/* Tạo public/do-chi-so/who-growth.js từ bảng LMS chính thức của WHO.
   Chạy lại (cần mạng):        node tools/tao-who-growth.mjs
   Chạy từ bản đã tải sẵn:     node tools/tao-who-growth.mjs --tu-thu-muc <thư mục chứa 6 tệp .txt>

   Nguồn (kho GitHub chính thức của WHO):
   - 0–5 tuổi: WHO Child Growth Standards (2006), gói R "anthro" – bảng theo NGÀY tuổi
   - 5–19 tuổi: WHO Growth Reference (2007), gói R "anthroplus" – bảng theo THÁNG tuổi
   Kết quả: mỗi chỉ số là mảng [L, M, S] theo từng tháng tuổi (chỉ số mảng = số tháng),
   giống hệt cách làm của bản gốc (tools/who-growth.mjs của site cũ).

   Khác bản gốc đúng một điểm: thêm khối "nam24" = hàng LMS ĐO NẰM (length) ở 730 ngày cho
   chiều cao/tuổi và BMI/tuổi. WHO đổi từ đo nằm sang đo đứng đúng lúc tròn 24 tháng (ngày 731).
   Bản gốc nội suy 23→24 tháng tới hàng ĐO ĐỨNG nên bé 23–24 tháng (đo nằm) bị lệch về phía thấp;
   tinh-toan.js dùng "nam24" làm đầu mút khi tuổi nằm giữa 23 và 24 tháng. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAW = 'https://raw.githubusercontent.com/WorldHealthOrganization';
const SRC = {
  wfa: [`${RAW}/anthro/master/data-raw/growthstandards/weianthro.txt`, `${RAW}/anthroplus/master/data-raw/growthstandards/wfawho2007.txt`],
  hfa: [`${RAW}/anthro/master/data-raw/growthstandards/lenanthro.txt`, `${RAW}/anthroplus/master/data-raw/growthstandards/hfawho2007.txt`],
  bfa: [`${RAW}/anthro/master/data-raw/growthstandards/bmianthro.txt`, `${RAW}/anthroplus/master/data-raw/growthstandards/bfawho2007.txt`],
};
const MAX_MONTH = 228; // 19 tuổi
const NGAY_MOI_THANG = 30.4375;

const i = process.argv.indexOf('--tu-thu-muc');
const thuMuc = i > 0 ? process.argv[i + 1] : null;

async function docBang(url) {
  let text;
  if (thuMuc) text = readFileSync(join(thuMuc, url.split('/').pop()), 'utf8');
  else {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Không tải được ${url}: ${res.status}`);
    text = await res.text();
  }
  const [head, ...rows] = text.trim().split(/\r?\n/);
  const cot = head.split('\t');
  const c = (k) => cot.indexOf(k);
  const out = { 1: new Map(), 2: new Map() };
  rows.forEach((r) => {
    const v = r.split('\t');
    out[v[c('sex')]].set(Number(v[c('age')]), [Number(v[c('l')]), Number(v[c('m')]), Number(v[c('s')])]);
  });
  return out;
}

const data = { nam24: {} };
for (const [key, [urlNgay, urlThang]] of Object.entries(SRC)) {
  const [ngay, thang] = await Promise.all([docBang(urlNgay), docBang(urlThang)]);
  data[key] = {};
  for (const sex of [1, 2]) {
    const arr = [];
    for (let m = 0; m <= MAX_MONTH; m++) {
      const v = m <= 60 ? ngay[sex].get(Math.round(m * NGAY_MOI_THANG)) : thang[sex].get(m);
      if (!v) break; // cân nặng/tuổi của WHO 2007 chỉ có tới 10 tuổi
      arr.push(v);
    }
    data[key][sex] = arr;
  }
  if (key !== 'wfa') data.nam24[key] = { 1: ngay[1].get(730), 2: ngay[2].get(730) };
}

const out = fileURLToPath(new URL('../public/do-chi-so/who-growth.js', import.meta.url));
writeFileSync(out, `/* Bảng LMS chuẩn tăng trưởng WHO theo tháng tuổi – TỰ SINH bởi tools/tao-who-growth.mjs, đừng sửa tay.
   wfa: cân nặng/tuổi (0–120 tháng), hfa: chiều dài-chiều cao/tuổi (0–228), bfa: BMI/tuổi (0–228).
   nam24: hàng "đo nằm" ở 24 tháng (730 ngày) của hfa và bfa, chỉ dùng để nội suy tuổi 23–24 tháng.
   Khoá 1 = bé trai, 2 = bé gái; phần tử [L, M, S].
   Nguồn: WHO Child Growth Standards 2006 (0–5 tuổi) + WHO Growth Reference 2007 (5–19 tuổi). */
(function (w) { (w.PolomeDCS = w.PolomeDCS || {}).WHO = ${JSON.stringify(data)}; })(typeof window !== 'undefined' ? window : globalThis);
`);
console.log('Đã ghi', out, ['wfa', 'hfa', 'bfa'].map((k) => `${k}: ${data[k][1].length}/${data[k][2].length} tháng`).join(', '));
