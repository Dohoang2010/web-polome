// Đọc 2 file dữ liệu đi kèm gói (đọc 1 lần, giữ trong bộ nhớ).
//   data/dia-chi.json     34 tỉnh/thành, 3.321 xã/phường (sau sáp nhập 2025; nguồn provinces.open-api.vn, như HCK js/diachi.js)
//   data/san-pham-meta.json  nhãn lọc + cân nặng của 69 sản phẩm Polome (xem _ghiChu trong file)
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
let diaChiCache = null;

/** @returns {Array<{t:string, x:string[]}>} */
export function loadDiaChi(file = join(DATA_DIR, 'dia-chi.json')) {
  if (!diaChiCache || file !== diaChiCache.file) diaChiCache = { file, data: JSON.parse(readFileSync(file, 'utf8')) };
  return diaChiCache.data;
}

/** @returns {Array<{id:number, slug:string, ten:string, danhMuc:string, thuongHieu:string, doTuoi:string[], nhuCau:string[], gram:number|null, nguon:string, trangThai:string, ghiChu?:string}>} */
export function loadProductMeta(file = join(DATA_DIR, 'san-pham-meta.json')) {
  return JSON.parse(readFileSync(file, 'utf8')).sanPham;
}
