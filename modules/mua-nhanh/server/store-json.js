// KHO CHỐNG TRÙNG BẰNG 1 FILE JSON – chỉ dùng cho bản chạy thử và kiểm thử (một tiến trình).
// Gói KHÔNG có kho đơn hàng riêng: đơn vẫn nằm trong bảng đơn của Polome (qua hook createOrder).
// Kho này chỉ nhớ "mã đơn tạm của khách (clientOrderId) → mã đơn Polome" để gửi lại không tạo đơn thứ hai.
// Trên Polome thật: viết store-postgres.js có đúng các hàm dưới đây, đọc/ghi bảng pay_idem (schema.sql).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const clone = (x) => (x == null ? x : structuredClone(x));

/** @param {string|null} filePath null = chỉ giữ trong bộ nhớ */
export function createJsonStore(filePath = null) {
  let db = { idem: {} };
  if (filePath && existsSync(filePath)) { try { db = { idem: {}, ...JSON.parse(readFileSync(filePath, 'utf8')) }; } catch { db = { idem: {} }; } }
  let timer = null;
  const flush = () => {
    if (!filePath) return;
    if (timer) { clearTimeout(timer); timer = null; }
    mkdirSync(dirname(filePath), { recursive: true });
    const tmp = filePath + '.tmp'; const text = JSON.stringify(db);
    writeFileSync(tmp, text);
    try { renameSync(tmp, filePath); } catch { writeFileSync(filePath, text); }
  };
  const save = () => { if (filePath && !timer) timer = setTimeout(flush, 100); };
  if (filePath) process.on('exit', () => { if (timer) flush(); });
  let chain = Promise.resolve();

  return {
    /** Chạy fn tuần tự (thay cho transaction có khoá của CSDL). */
    withLock(fn) { const run = chain.then(fn); chain = run.catch(() => {}); return run; },
    flush,
    /** @returns {Promise<{clientId, fp, status:'pending'|'done', result:object|null, createdAt:number, updatedAt:number}|null>} */
    async getIdem(clientId) { return clone(db.idem[clientId] || null); },
    /** Thêm bản ghi mới. Đã có thì trả false (CSDL: INSERT … ON CONFLICT DO NOTHING, xem số dòng). */
    async insertIdem(rec) { if (db.idem[rec.clientId]) return false; db.idem[rec.clientId] = clone(rec); save(); return true; },
    async updateIdem(clientId, patch) { if (db.idem[clientId]) { Object.assign(db.idem[clientId], clone(patch)); save(); } },
    async deleteIdem(clientId) { delete db.idem[clientId]; save(); },
    /** Xoá bản ghi tạo trước mốc thời gian. Trả số dòng đã xoá. */
    async purgeIdem(before) { let n = 0; for (const [k, v] of Object.entries(db.idem)) if (v.createdAt < before) { delete db.idem[k]; n++; } if (n) save(); return n; },
  };
}
