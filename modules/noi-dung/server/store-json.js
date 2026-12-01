// KHO DỮ LIỆU BẰNG 1 FILE JSON – chỉ dùng cho bản chạy thử (demo) và kiểm thử (một tiến trình).
// Trên Polome thật, dev viết kho cùng các hàm dưới đây nhưng đọc/ghi CSDL (xem schema.sql). Mọi hàm đều async.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const EMPTY = () => ({ banners: [], media: [], posts: [], menu: null, seo: [], log: [] });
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
      catch (e) { if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; const until = Date.now() + 30 * (i + 1); while (Date.now() < until) { /* Windows đang khoá file */ } }
    }
    writeFileSync(filePath, text);
  };
  const save = () => { if (filePath && !timer) timer = setTimeout(flush, 100); };
  if (filePath) process.on('exit', () => { if (timer) flush(); });
  let chain = Promise.resolve();
  const upsert = (arr, rec, key = 'id') => { const i = arr.findIndex((x) => x[key] === rec[key]); if (i > -1) arr[i] = clone(rec); else arr.push(clone(rec)); save(); };

  return {
    /** Chạy `fn` tuần tự (thay cho transaction). */
    withLock(fn) { const run = chain.then(fn); chain = run.catch(() => {}); return run; },
    flush,

    // ----- Banner -----
    async listBanners() { return clone(db.banners); },
    async getBanner(id) { return clone(db.banners.find((b) => b.id === id) || null); },
    async upsertBanner(b) { upsert(db.banners, b); },
    async deleteBanner(id) { db.banners = db.banners.filter((b) => b.id !== id); save(); },
    /** @param {Array<{id:string, order:number}>} orders */
    async setBannerOrder(orders) { for (const o of orders) { const b = db.banners.find((x) => x.id === o.id); if (b) b.order = o.order; } save(); },

    // ----- Thư viện ảnh -----
    /** @param {{q?:string, limit?:number}} f – q tìm trong tên file + mô tả ảnh (không dấu, chữ thường đã chuẩn hoá ở service) */
    async listMedia(f = {}) {
      let list = [...db.media].sort((a, b) => b.createdAt - a.createdAt);
      if (f.q) list = list.filter((m) => (m.searchText || '').includes(f.q));
      return clone(list.slice(0, f.limit || 200));
    },
    async getMedia(id) { return clone(db.media.find((m) => m.id === id) || null); },
    async insertMedia(m) { db.media.push(clone(m)); save(); },
    async updateMedia(id, patch) { const m = db.media.find((x) => x.id === id); if (m) { Object.assign(m, clone(patch)); save(); } },
    async deleteMedia(id) { db.media = db.media.filter((m) => m.id !== id); save(); },

    // ----- Bài viết / trang -----
    async listPosts(f = {}) { return clone(db.posts.filter((p) => !f.kind || p.kind === f.kind)); },
    async getPost(id) { return clone(db.posts.find((p) => p.id === id) || null); },
    async getPostBySlug(kind, slug) { return clone(db.posts.find((p) => p.kind === kind && p.slug === slug) || null); },
    async upsertPost(p) { upsert(db.posts, p); },
    async deletePost(id) { db.posts = db.posts.filter((p) => p.id !== id); save(); },

    // ----- Menu (một bản ghi) -----
    async getMenu() { return clone(db.menu); },
    async saveMenu(menu) { db.menu = clone(menu); save(); },

    // ----- SEO theo đường dẫn -----
    async listSeo() { return clone(db.seo); },
    async getSeo(path) { return clone(db.seo.find((s) => s.path === path) || null); },
    async upsertSeo(entry) { upsert(db.seo, entry, 'path'); },
    async deleteSeo(path) { db.seo = db.seo.filter((s) => s.path !== path); save(); },

    // ----- Nhật ký -----
    async addLog(entry) { db.log.push(clone(entry)); if (db.log.length > 3000) db.log = db.log.slice(-3000); save(); },
    async listLog(limit = 200) { return clone(db.log.slice(-limit).reverse()); },
  };
}
