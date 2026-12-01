// KHO DỮ LIỆU BẰNG 1 FILE JSON – chỉ dùng cho bản chạy thử (demo) và kiểm thử, 1 tiến trình.
// Trên Polome thật, dev viết kho cùng tên hàm nhưng đọc/ghi PostgreSQL (xem schema.sql). Mọi hàm đều async.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const EMPTY = () => ({ overrides: {}, config: null, log: [] });
const clone = (x) => (x == null ? x : structuredClone(x));

/** @param {string|null} filePath null = chỉ giữ trong bộ nhớ (kiểm thử) */
export function createJsonStore(filePath = null) {
  let db = EMPTY();
  if (filePath && existsSync(filePath)) db = { ...EMPTY(), ...JSON.parse(readFileSync(filePath, 'utf8')) };
  const save = () => {
    if (!filePath) return;
    mkdirSync(dirname(filePath), { recursive: true });
    const tmp = filePath + '.tmp'; writeFileSync(tmp, JSON.stringify(db, null, 1));
    try { renameSync(tmp, filePath); } catch { writeFileSync(filePath, JSON.stringify(db, null, 1)); }
  };
  return {
    // ----- Thiết lập riêng từng sản phẩm: bộ mua kèm, tắt khối, ghim tương tự -----
    /** @returns {Promise<Record<string, {productId:number, companions:Array<{productId:number, variant:number}>, bundleOff:boolean, pins:number[], note:string, updatedAt:number, by:string}>>} */
    async listOverrides() { return clone(db.overrides); },
    async getOverride(productId) { return clone(db.overrides[String(productId)] || null); },
    async upsertOverride(productId, rec) { db.overrides[String(productId)] = clone(rec); save(); },
    async deleteOverride(productId) { delete db.overrides[String(productId)]; save(); },
    // ----- Cấu hình, nhật ký -----
    async getConfig() { return clone(db.config); },
    async saveConfig(c) { db.config = clone(c); save(); },
    async addLog(e) { db.log.push(clone(e)); if (db.log.length > 2000) db.log = db.log.slice(-2000); save(); },
    async listLog(limit = 200) { return clone(db.log.slice(-limit).reverse()); },
  };
}
