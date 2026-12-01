// KHO DỮ LIỆU BẰNG 1 FILE JSON – chỉ dùng cho bản chạy thử (demo) và kiểm thử, MỘT tiến trình.
// Trên Polome thật, dev viết kho cùng các hàm dưới đây nhưng đọc/ghi PostgreSQL (xem schema.sql). Mọi hàm đều async.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const EMPTY = () => ({ reviews: [], uploads: [], conversations: [], messages: [], callbacks: [], log: [], seq: 0 });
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
      try { renameSync(tmp, filePath); return; }   // ghi nguyên tử
      catch (e) { if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; const until = Date.now() + 30 * (i + 1); while (Date.now() < until) { /* chờ Windows nhả file */ } }
    }
    writeFileSync(filePath, text);
  };
  const save = () => { if (filePath && !timer) timer = setTimeout(flush, 100); };
  if (filePath) process.on('exit', () => { if (timer) flush(); });
  let chain = Promise.resolve();
  const upd = (arr, key, id, patch) => { const x = arr.find((r) => r[key] === id); if (x) { Object.assign(x, clone(patch)); save(); } };

  return {
    /** Chạy `fn` tuần tự (thay cho transaction có khoá). */
    withLock(fn) { const run = chain.then(fn); chain = run.catch(() => {}); return run; },
    flush,

    // ----- Đánh giá -----
    async getReview(id) { return clone(db.reviews.find((r) => r.id === id) || null); },
    async findReview({ productId, userId }) { return clone(db.reviews.find((r) => r.productId === productId && r.userId === userId) || null); },
    async insertReview(r) { db.reviews.push(clone(r)); save(); },
    async updateReview(id, patch) { upd(db.reviews, 'id', id, patch); },
    /** @param {{productId?:string, status?:string}} f */
    async listReviews(f = {}) { return clone(db.reviews.filter((r) => (!f.productId || r.productId === f.productId) && (!f.status || r.status === f.status))); },

    // ----- Tệp đã tải lên (ảnh đánh giá, ảnh/video chat) -----
    async insertUpload(u) { db.uploads.push(clone(u)); if (db.uploads.length > 20000) db.uploads = db.uploads.slice(-20000); save(); },
    async getUpload(id) { return clone(db.uploads.find((u) => u.id === id) || null); },

    // ----- Cuộc chat -----
    async getConversation(id) { return clone(db.conversations.find((c) => c.id === id) || null); },
    /** Cuộc chat mới nhất của một tài khoản. */
    async findConversationByUser(userId) {
      const l = db.conversations.filter((c) => c.userId != null && String(c.userId) === String(userId)).sort((a, b) => b.lastAt - a.lastAt);
      return clone(l[0] || null);
    },
    async insertConversation(c) { db.conversations.push(clone(c)); save(); },
    async updateConversation(id, patch) { upd(db.conversations, 'id', id, patch); },
    /** Mới nhất trước. */
    async listConversations({ limit = 200 } = {}) { return clone([...db.conversations].sort((a, b) => b.lastAt - a.lastAt).slice(0, limit)); },

    // ----- Tin nhắn -----
    /** Gán mã tăng dần (như cột bigserial) và trả lại tin đã lưu. */
    async insertMessage(m) { const rec = { ...clone(m), id: ++db.seq }; db.messages.push(rec); save(); return clone(rec); },
    /** Tin sau mã `afterId` (tăng dần). afterId = 0 → `limit` tin MỚI NHẤT. */
    async listMessages(convId, { afterId = 0, limit = 200 } = {}) {
      const l = db.messages.filter((m) => m.convId === convId && m.id > afterId);
      return clone(afterId ? l.slice(0, limit) : l.slice(-limit));
    },

    // ----- Yêu cầu gọi lại -----
    async insertCallback(c) { db.callbacks.push(clone(c)); save(); },
    async getCallback(id) { return clone(db.callbacks.find((c) => c.id === id) || null); },
    async updateCallback(id, patch) { upd(db.callbacks, 'id', id, patch); },
    /** @param {{phone?:string, status?:string}} f */
    async listCallbacks(f = {}) { return clone(db.callbacks.filter((c) => (!f.phone || c.phone === f.phone) && (!f.status || c.status === f.status))); },

    // ----- Nhật ký -----
    async addLog(e) { db.log.push(clone(e)); if (db.log.length > 5000) db.log = db.log.slice(-5000); save(); },
    async listLog(limit = 200) { return clone(db.log.slice(-limit).reverse()); },
  };
}
