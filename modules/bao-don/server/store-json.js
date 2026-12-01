// KHO DỮ LIỆU BẰNG 1 FILE JSON – chỉ cho bản chạy thử và kiểm thử (1 tiến trình).
// Trên Polome thật, dev viết kho cùng tên hàm nhưng đọc/ghi PostgreSQL (schema.sql). Mọi hàm đều async.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const EMPTY = () => ({ jobs: [], keys: {}, digests: [], config: null, meta: {}, seq: 0 });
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
    try { renameSync(tmp, filePath); } catch { writeFileSync(filePath, text); }   // Windows đôi khi khoá file: ghi thẳng
  };
  const save = () => { if (filePath && !timer) timer = setTimeout(flush, 100); };
  if (filePath) process.on('exit', () => { if (timer) flush(); });
  let chain = Promise.resolve();

  return {
    /** Chạy fn tuần tự (thay cho transaction / khoá hàng của cơ sở dữ liệu). */
    withLock(fn) { const run = chain.then(fn); chain = run.catch(() => {}); return run; },
    flush,

    // ----- cấu hình chủ shop sửa ở /admin/bao-don -----
    async getConfig() { return clone(db.config); },
    async saveConfig(c) { db.config = clone(c); save(); },

    // ----- khoá chống trùng (mã đơn đã báo) -----
    async hasKey(k) { return Object.prototype.hasOwnProperty.call(db.keys, k); },
    async addKey(k, ts) { db.keys[k] = ts; save(); },
    async pruneKeys(before) { for (const [k, t] of Object.entries(db.keys)) if (t < before) delete db.keys[k]; save(); },

    // ----- hàng đợi tin -----
    /** job: { kind, ref, channel, key, title, subject, text, link, status:'pending', attempts:0, nextAt, createdAt } → trả id */
    async addJob(job) { const id = ++db.seq; db.jobs.push({ ...clone(job), id }); save(); return id; },
    async getJob(id) { return clone(db.jobs.find((j) => j.id === Number(id)) || null); },
    async updateJob(id, patch) { const j = db.jobs.find((x) => x.id === Number(id)); if (j) { Object.assign(j, clone(patch)); save(); } return clone(j || null); },
    async deleteJob(id) { const n = db.jobs.length; db.jobs = db.jobs.filter((j) => j.id !== Number(id)); save(); return db.jobs.length < n; },
    /** Tin đến hạn gửi, cũ trước. */
    async dueJobs(now, limit) { return clone(db.jobs.filter((j) => j.status === 'pending' && j.nextAt <= now).sort((a, b) => a.nextAt - b.nextAt || a.id - b.id).slice(0, limit)); },
    /** status: 'pending' | 'sent' | 'dead'; mới nhất trước. */
    async listJobs({ status, limit = 100 } = {}) { return clone(db.jobs.filter((j) => !status || j.status === status).sort((a, b) => b.id - a.id).slice(0, limit)); },
    async countJobs() { const c = { pending: 0, sent: 0, dead: 0 }; for (const j of db.jobs) c[j.status] = (c[j.status] || 0) + 1; return c; },
    /** Xoá tin đã gửi cũ hơn mốc (tin lỗi giữ đến khi chủ shop xử lý). */
    async pruneSent(before) { db.jobs = db.jobs.filter((j) => !(j.status === 'sent' && (j.sentAt || j.createdAt) < before)); save(); },

    // ----- tóm tắt đơn cho tổng kết ngày (không có SĐT / tên / địa chỉ) -----
    async addDigest(d) { if (!db.digests.some((x) => x.code === d.code && x.type === d.type)) { db.digests.push(clone(d)); save(); } },
    async setDigestStatus(code, status) { for (const d of db.digests) if (d.code === code) d.status = status; save(); },
    async digestsBetween(from, to) { return clone(db.digests.filter((d) => d.createdAt >= from && d.createdAt < to)); },
    async pruneDigests(before) { db.digests = db.digests.filter((d) => d.createdAt >= before); save(); },

    // ----- linh tinh (ngày đã gửi tổng kết, kênh tạm dừng vì 429…) -----
    async getMeta(k) { return clone(db.meta[k]); },
    async setMeta(k, v) { db.meta[k] = clone(v); save(); },
  };
}
