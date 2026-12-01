// NHÃN LỌC: độ tuổi, nhu cầu, thương hiệu. Lấy theo Hương Chất Kids (js/data.js: AGES, NEEDS, BRANDS, bản 20/10/2026).
// Thêm 5 thương hiệu Polome có mà HCK không có (moi: true; tên và xuất xứ chép từ mục "Thương hiệu" trên trang sản phẩm Polome 01/12/2026).
// File thuần dữ liệu, không I/O. Dùng chung cho máy chủ và trang (qua GET /api/loc-ship/taxonomy).

export const AGES = Object.freeze([
  { key: '0-6m', label: '0–6 tháng', emoji: '🍼', desc: 'Sơ sinh', color: '#FFE9EF' },
  { key: '6-12m', label: '6–12 tháng', emoji: '🥣', desc: 'Ăn dặm', color: '#FFF3D6' },
  { key: '1-3y', label: '1–3 tuổi', emoji: '🧸', desc: 'Tập đi', color: '#E0F5F2' },
  { key: '3-6y', label: '3–6 tuổi', emoji: '🎨', desc: 'Mầm non', color: '#EAF0FF' },
  { key: '6-12y', label: '6–12 tuổi', emoji: '🎒', desc: 'Tiểu học', color: '#EEF8E6' },
  { key: '12-18y', label: '12–18 tuổi', emoji: '⚽', desc: 'Tuổi teen', color: '#F3E9FF' },
]);

export const NEEDS = Object.freeze([
  { key: 'tang-chieu-cao', label: 'Tăng chiều cao' },
  { key: 'de-khang', label: 'Tăng đề kháng' },
  { key: 'tang-can', label: 'Tăng cân, ăn ngon' },
  { key: 'phuc-hoi', label: 'Phục hồi sau ốm' },
  { key: 'canxi', label: 'Bổ sung canxi' },
  { key: 'd3k2', label: 'Vitamin D3 K2' },
  { key: 'tieu-hoa', label: 'Hỗ trợ tiêu hoá' },
  { key: 'vitamin-tong-hop', label: 'Bổ sung vitamin' },
  { key: 'an-dam', label: 'Ăn dặm, trộn cơm' },
  { key: 'organic', label: 'Hữu cơ (Organic)' },
  { key: 'cho-me', label: 'Dành cho mẹ' },
  { key: 'sua-cong-thuc', label: 'Sữa công thức' },
  { key: 'sua-tuoi', label: 'Sữa tươi' },
  { key: 'tri-nao', label: 'Phát triển trí não' },
  { key: 'an-vat', label: 'Ăn vặt lành mạnh' },
  { key: 'lam-dep', label: 'Làm đẹp cho mẹ' },
]);

export const BRANDS = Object.freeze([
  { key: 'lotte', label: 'Lotte Foods', origin: 'Hàn Quốc' },
  { key: 'chuchu', label: 'ChuChu', origin: 'Hàn Quốc' },
  { key: 'calciumore', label: 'Calciumore', origin: 'Hàn Quốc' },
  { key: 'sumo', label: 'Sumo Kids', origin: 'Hàn Quốc' },
  { key: 'sunggyung', label: 'Sung Gyung', origin: 'Hàn Quốc' },
  { key: 'busan', label: 'Busan', origin: 'Hàn Quốc' },
  { key: '365plus', label: 'Korea365', origin: 'Hàn Quốc' },
  { key: 'purevitality', label: 'Pure Vitality', origin: 'New Zealand' },
  { key: 'norco', label: 'Norco', origin: 'Úc' },
  { key: 'biostime', label: 'Biostime', origin: 'Úc / Pháp' },
  { key: 'pinkfong', label: 'Pinkfong', origin: 'Hàn Quốc' },
  { key: 'kinigini', label: 'Kinigini', origin: 'Hàn Quốc' },
  { key: 'alpha', label: 'Alpha', origin: 'Đức' },
  { key: 'sakuma', label: 'Sakuma Seika', origin: 'Nhật Bản' },
  { key: 'primefood', label: 'Prime Food', origin: 'Trung Quốc' },
  { key: 'kimjeongmoon', label: 'Kim Jeong Moon Aloe', origin: 'Hàn Quốc' },
  { key: 'cellhappy', label: 'Cell Happy Co', origin: 'Hàn Quốc' },
  { key: 'chera', label: 'Grace By Chera', origin: 'Hàn Quốc' },
  { key: 'clastive', label: 'Clastive', origin: 'Nhật Bản' },
  { key: 'kousa', label: 'Kousa', origin: 'Hàn Quốc' },
  { key: 'glutanex', label: 'Glutanex', origin: 'Hàn Quốc' },
  { key: 'rvblab', label: 'RVB LAB', origin: 'Ý' },
  { key: 'meso', label: 'Meso', origin: 'Đan Mạch' },
  { key: 'dermoioniq', label: 'Dermo Ioniq', origin: 'Pháp' },
  { key: 'anubis', label: 'Anubis', origin: 'Tây Ban Nha' },
  { key: 'arravite', label: 'Arravite', origin: 'Úc' },
  { key: 'hiskin', label: 'Hiskin', origin: 'Hàn Quốc' },
  { key: 'arganicare', label: 'Arganicare', origin: 'Ma-rốc' },
  { key: 'akiko', label: 'Akiko', origin: 'Nhật Bản' },
  { key: 'chef-to-factory', label: 'CF – Chef To Factory', origin: 'Việt Nam' },
  { key: 'vua-dinh-vi', label: 'Vua Đỉnh Vị', origin: 'Việt Nam' },
  { key: 'hexacare', label: 'Hexacare', origin: 'Pháp' },
  { key: 'boryeong-mud', label: 'Boryeong MUD+', origin: 'Hàn Quốc' },
  { key: 'kitea', label: 'Kitea', origin: 'Hàn Quốc' },
  { key: 'khac', label: 'Nhập khẩu', origin: '' },
  // ----- Polome có, HCK không có (theo trang sản phẩm Polome) -----
  { key: 'daycell', label: 'DayCell', origin: 'Hàn Quốc', moi: true },
  { key: 'avca', label: 'AVCA', origin: 'Hàn Quốc', moi: true },
  { key: 'mabelle', label: 'MaBelle', origin: 'Việt Nam', moi: true },
  { key: 'elbaono', label: 'ELBAONO', origin: 'Hàn Quốc', moi: true },
  { key: 'diego-dalla-palma', label: 'Diego dalla Palma', origin: 'Ý', moi: true },
]);

export const AGE_KEYS = AGES.map((a) => a.key);
export const NEED_KEYS = NEEDS.map((n) => n.key);
export const BRAND_KEYS = BRANDS.map((b) => b.key);

export const ageLabel = (k) => (AGES.find((a) => a.key === k) || {}).label || k;
export const needLabel = (k) => (NEEDS.find((n) => n.key === k) || {}).label || k;
export const brandLabel = (k) => (BRANDS.find((b) => b.key === k) || {}).label || k;

/**
 * Gộp dải tuổi như HCK `ageRange`: ['6-12m','1-3y','3-6y'] → '6 tháng – 6 tuổi'; ['0-6m','6-12m'] → '0–12 tháng'.
 * Giữ thứ tự của AGES (không phụ thuộc thứ tự nhập).
 */
export function ageRange(ages) {
  const list = AGES.filter((a) => (ages || []).includes(a.key));
  if (!list.length) return '';
  if (list.length === 1) return list[0].label;
  const first = list[0].label, last = list[list.length - 1].label;
  const start = first.split('–')[0].trim(), end = last.split('–')[1].trim();
  const u1 = first.includes('tháng') ? 'tháng' : 'tuổi', u2 = last.includes('tháng') ? 'tháng' : 'tuổi';
  if (u1 === u2) return `${start}–${end}`;
  return (start === '0' ? 'Sơ sinh' : `${start} ${u1}`) + ` – ${end}`;
}
