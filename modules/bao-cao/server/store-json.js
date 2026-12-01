// KHO DỮ LIỆU BẰNG 1 FILE JSON – chỉ dùng cho bản chạy thử (demo) và kiểm thử, một tiến trình.
// Trên Polome thật, dev viết kho cùng các hàm dưới đây nhưng đọc/ghi PostgreSQL (xem schema.sql).
// Gói KHÔNG lưu đơn hàng hay khách hàng: những thứ đó Polome giữ, gói đọc qua hook. Gói chỉ lưu:
//   events (lượt xem / thêm giỏ, ẩn danh), orderSources (nguồn của từng đơn), statusHistory (lịch sử trạng thái), log (nhật ký thao tác).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const EMPTY = () => ({ events: [], orderSources: {}, statusHistory: [], log: [], meta: {} });
const clone = (x) => (x == null ? x : structuredClone(x));

/** @param {string|null} filePath null = chỉ giữ trong bộ nhớ (kiểm thử) */
export function createJsonStore(filePath = null) {
  let db = EMPTY();
  if (filePath && existsSync(filePath)) db = { ...EMPTY(), ...JSON.parse(readFileSync(filePath, 'utf8')) };
  let timer = null;
  const flush = () => {
    if (!filePath) return;
    if (timer) { clearTimeout(timer); timer = null; }
    mkdirSync(dirname(filePath), { recursive: true });
    const tmp = filePath + '.tmp'; const text = JSON.stringify(db);
    writeFileSync(tmp, text);
    for (let i = 0; i < 5; i++) {
      try { renameSync(tmp, filePath); return; }
      catch (e) { if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; const until = Date.now() + 30 * (i + 1); while (Date.now() < until) { /* chờ Windows nhả file */ } }
    }
    writeFileSync(filePath, text);
  };
  const save = () => { if (filePath && !timer) timer = setTimeout(flush, 200); };
  if (filePath) process.on('exit', () => { if (timer) flush(); });

  return {
    flush,
    // ----- Sự kiện truy cập (phễu) -----
    async insertEvent(e) { db.events.push(clone(e)); save(); },
    async insertEvents(list) { for (const e of list) db.events.push(clone(e)); save(); },
    /** @param {{since:number, until:number}} f until loại trừ */
    async listEvents(f = {}) { return clone(db.events.filter((e) => (f.since == null || e.at >= f.since) && (f.until == null || e.at < f.until))); },
    /** Xoá sự kiện cũ hơn mốc; trả số dòng đã xoá. */
    async deleteEventsBefore(ts) { const n = db.events.length; db.events = db.events.filter((e) => e.at >= ts); if (n !== db.events.length) save(); return n - db.events.length; },

    // ----- Nguồn của từng đơn -----
    async upsertOrderSource(code, rec) { db.orderSources[String(code)] = clone(rec); save(); },
    async getOrderSource(code) { return clone(db.orderSources[String(code)] || null); },
    /** Toàn bộ nguồn đơn dạng { mã đơn: {source, campaign, landing, vid, sid, at} } (bản thật: lọc theo danh sách mã). */
    async mapOrderSources(codes) {
      if (!codes) return clone(db.orderSources);
      const out = {}; for (const c of codes) if (db.orderSources[c]) out[c] = clone(db.orderSources[c]); return out;
    },

    // ----- Lịch sử trạng thái -----
    async insertStatusHistory(h) { db.statusHistory.push(clone(h)); save(); },
    async listStatusHistory(code) { return clone(db.statusHistory.filter((h) => h.code === code).sort((a, b) => a.at - b.at)); },

    // ----- Nhật ký, mốc chạy nền -----
    async addLog(entry) { db.log.push(clone(entry)); if (db.log.length > 5000) db.log = db.log.slice(-5000); save(); },
    async listLog(limit = 200) { return clone(db.log.slice(-limit).reverse()); },
    async getMeta(key) { return clone(db.meta[key] ?? null); },
    async setMeta(key, value) { db.meta[key] = clone(value); save(); },
  };
}
