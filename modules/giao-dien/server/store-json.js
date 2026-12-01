// KHO DỮ LIỆU BẰNG 1 FILE JSON – chỉ dùng cho bản chạy thử (demo) và kiểm thử, một tiến trình.
// Trên Polome thật, dev viết kho cùng các hàm dưới đây (cùng tên, async, cùng kiểu trả về) đọc/ghi PostgreSQL (schema.sql).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const EMPTY = () => ({ settings: {}, versions: {}, previews: [], log: [] });
const clone = (x) => (x == null ? x : structuredClone(x));

/** @param {string|null} filePath đường dẫn file JSON; null = chỉ giữ trong bộ nhớ (kiểm thử) */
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
      catch (e) { if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; const until = Date.now() + 30 * (i + 1); while (Date.now() < until) { /* chờ nhả file (Windows) */ } }
    }
    writeFileSync(filePath, text);
  };
  const save = () => { if (filePath && !timer) timer = setTimeout(flush, 100); };
  if (filePath) process.on('exit', () => { if (timer) flush(); });
  let chain = Promise.resolve();

  return {
    /** Chạy fn tuần tự (thay cho transaction có khoá của CSDL). */
    withLock(fn) { const run = chain.then(fn); chain = run.catch(() => {}); return run; },
    flush,

    // ----- Trạng thái từng khoá cấu hình: { key, publishedVersion, draft: {data, at, by, baseVersion, restoredFrom} | null } -----
    async getSetting(key) { return clone(db.settings[key] || null); },
    async putSetting(key, rec) { db.settings[key] = clone({ ...rec, key }); save(); },
    async listSettings() { return clone(Object.values(db.settings)); },

    // ----- Phiên bản đã xuất bản: { key, version, data, at, by, note, restoredFrom } -----
    async insertVersion(key, rec) { (db.versions[key] = db.versions[key] || []).push(clone({ ...rec, key })); save(); },
    async getVersion(key, version) { return clone((db.versions[key] || []).find((v) => v.version === version) || null); },
    /** Mới nhất trước. */
    async listVersions(key, limit = 50) { return clone((db.versions[key] || []).slice().sort((a, b) => b.version - a.version).slice(0, limit)); },
    async deleteVersions(key, versions) { const s = new Set(versions); db.versions[key] = (db.versions[key] || []).filter((v) => !s.has(v.version)); save(); },

    // ----- Link xem thử: { id, keys, data, createdAt, exp, by, revokedAt } -----
    async insertPreview(p) { db.previews.push(clone(p)); save(); },
    async getPreview(id) { return clone(db.previews.find((p) => p.id === id) || null); },
    async updatePreview(id, patch) { const p = db.previews.find((x) => x.id === id); if (p) { Object.assign(p, clone(patch)); save(); } },
    async listPreviews() { return clone(db.previews.slice().reverse()); },
    async deletePreviewsBefore(ms) { db.previews = db.previews.filter((p) => p.exp >= ms); save(); },

    // ----- Nhật ký thao tác -----
    async addLog(entry) { db.log.push(clone(entry)); if (db.log.length > 3000) db.log = db.log.slice(-3000); save(); },
    async listLog(limit = 200) { return clone(db.log.slice(-limit).reverse()); },
  };
}
