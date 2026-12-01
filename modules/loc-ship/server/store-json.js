// KHO DỮ LIỆU BẰNG 1 FILE JSON – chỉ dùng cho bản chạy thử (demo) và kiểm thử, một tiến trình.
// Trên Polome thật, dev viết kho cùng tên hàm, đọc/ghi PostgreSQL (xem schema.sql). Mọi hàm async.
// Gói chỉ lưu 3 thứ: cấu hình phí ship do chủ shop sửa, nhãn sản phẩm chủ shop sửa (đè lên data/san-pham-meta.json), nhật ký.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const EMPTY = () => ({ config: null, meta: {}, log: [] });
const clone = (x) => (x == null ? x : structuredClone(x));

/** @param {string|null} filePath null = chỉ giữ trong bộ nhớ (kiểm thử) */
export function createJsonStore(filePath = null) {
  let db = EMPTY();
  if (filePath && existsSync(filePath)) db = { ...EMPTY(), ...JSON.parse(readFileSync(filePath, 'utf8')) };
  const flush = () => {
    if (!filePath) return;
    mkdirSync(dirname(filePath), { recursive: true });
    const tmp = filePath + '.tmp'; const text = JSON.stringify(db, null, 1);
    writeFileSync(tmp, text);
    try { renameSync(tmp, filePath); } catch { writeFileSync(filePath, text); }   // Windows đôi khi khoá file: ghi thẳng
  };
  let chain = Promise.resolve();
  return {
    /** Chạy fn tuần tự (thay cho transaction). */
    withLock(fn) { const run = chain.then(fn); chain = run.catch(() => {}); return run; },
    async getConfig() { return clone(db.config); },
    async saveConfig(c) { db.config = clone(c); flush(); },
    /** Nhãn chủ shop đã sửa: { [slug]: { doTuoi, nhuCau, thuongHieu, gram, trangThai, capNhat, nguoiSua } } */
    async listMetaOverrides() { return clone(db.meta); },
    async upsertMetaOverride(slug, rec) { db.meta[String(slug)] = clone(rec); flush(); },
    async deleteMetaOverride(slug) { delete db.meta[String(slug)]; flush(); },
    async addLog(entry) { db.log.push(clone(entry)); if (db.log.length > 2000) db.log = db.log.slice(-2000); flush(); },
    async listLog(limit = 100) { return clone(db.log.slice(-limit).reverse()); },
  };
}
