// KHO DỮ LIỆU BẰNG 1 FILE JSON – chỉ dùng cho bản chạy thử (demo) và kiểm thử.
// Trên Polome thật, dev viết một kho cùng các hàm dưới đây nhưng đọc/ghi PostgreSQL (xem schema.sql).
// Mọi hàm đều async để đổi sang cơ sở dữ liệu không phải sửa service.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const EMPTY = () => ({ partners: [], clicks: [], orders: [], periods: [], productRates: {}, categoryRates: {}, campaigns: [], config: null, meta: {}, log: [] });
const clone = (x) => (x == null ? x : structuredClone(x));

/**
 * @param {string|null} filePath đường dẫn file JSON; null = chỉ giữ trong bộ nhớ (kiểm thử)
 */
export function createJsonStore(filePath = null) {
  let db = EMPTY();
  if (filePath && existsSync(filePath)) db = { ...EMPTY(), ...JSON.parse(readFileSync(filePath, 'utf8')) };

  // Gom nhiều lần ghi liên tiếp thành 1 lần (Windows hay khoá file khi ghi dồn dập).
  let timer = null;
  const flush = () => {
    if (!filePath) return;
    if (timer) { clearTimeout(timer); timer = null; }
    mkdirSync(dirname(filePath), { recursive: true });
    const tmp = filePath + '.tmp'; const text = JSON.stringify(db);
    writeFileSync(tmp, text);
    for (let i = 0; i < 5; i++) {
      try { renameSync(tmp, filePath); return; }   // ghi nguyên tử: không để lại file hỏng nửa chừng
      catch (e) { if (e.code !== 'EPERM' && e.code !== 'EBUSY' && e.code !== 'EACCES') throw e; const until = Date.now() + 30 * (i + 1); while (Date.now() < until) { /* chờ chương trình khác nhả file */ } }
    }
    writeFileSync(filePath, text);   // vẫn bị khoá: ghi thẳng
  };
  const save = () => { if (filePath && !timer) timer = setTimeout(flush, 100); };
  if (filePath) process.on('exit', () => { if (timer) flush(); });
  let chain = Promise.resolve();

  return {
    /** Chạy `fn` tuần tự (thay cho transaction của cơ sở dữ liệu). */
    withLock(fn) { const run = chain.then(fn); chain = run.catch(() => {}); return run; },
    /** Ghi ngay xuống đĩa (bản thử gọi trước khi mở lại file). */
    flush,

    // ----- Đối tác -----
    async getPartner(code) { return clone(db.partners.find((p) => p.code === code) || null); },
    async findPartner({ phone, userId } = {}) {
      return clone(db.partners.find((p) => (userId != null && userId !== '' && String(p.userId) === String(userId)) || (phone && p.phone === phone)) || null);
    },
    async listPartners() { return clone(db.partners); },
    async insertPartner(p) { db.partners.push(clone(p)); save(); },
    async updatePartner(code, patch) { const p = db.partners.find((x) => x.code === code); if (p) { Object.assign(p, clone(patch)); save(); } },

    // ----- Lượt bấm -----
    async insertClick(c) { db.clicks.push(clone(c)); save(); },
    async getClick(id) { return clone(db.clicks.find((c) => c.id === id) || null); },
    async updateClick(id, patch) { const c = db.clicks.find((x) => x.id === id); if (c) { Object.assign(c, clone(patch)); save(); } },
    /** @param {{since?:number, partnerCode?:string}} f */
    async listClicks(f = {}) {
      return clone(db.clicks.filter((c) => (f.since == null || c.at >= f.since) && (!f.partnerCode || c.partnerCode === f.partnerCode)));
    },

    // ----- Đơn gắn đối tác -----
    async getOrder(code) { return clone(db.orders.find((o) => o.code === code) || null); },
    async insertOrder(o) { db.orders.push(clone(o)); save(); },
    async updateOrder(code, patch) { const o = db.orders.find((x) => x.code === code); if (o) { Object.assign(o, clone(patch)); save(); } },
    /** @param {{partnerCode?:string, status?:string, source?:string, since?:number, until?:number}} f */
    async listOrders(f = {}) {
      return clone(db.orders.filter((o) => (!f.partnerCode || o.partnerCode === f.partnerCode) && (!f.status || o.status === f.status)
        && (!f.source || o.source === f.source) && (f.since == null || o.at >= f.since) && (f.until == null || o.at < f.until)));
    },

    // ----- Kỳ thanh toán -----
    async insertPeriod(p) { db.periods.push(clone(p)); save(); },
    async getPeriod(id) { return clone(db.periods.find((p) => p.id === id) || null); },
    async updatePeriod(id, patch) { const p = db.periods.find((x) => x.id === id); if (p) { Object.assign(p, clone(patch)); save(); } },
    /** @param {{partnerCode?:string, month?:string, status?:string}} f */
    async listPeriods(f = {}) {
      return clone(db.periods.filter((p) => (!f.partnerCode || p.partnerCode === f.partnerCode) && (!f.month || p.month === f.month) && (!f.status || p.status === f.status)));
    },

    // ----- Mức hoa hồng theo sản phẩm / nhóm hàng -----
    async listProductRates() { return clone(db.productRates); },
    async upsertProductRate(productId, rec) { db.productRates[String(productId)] = clone(rec); save(); },
    async listCategoryRates() { return clone(db.categoryRates); },
    async upsertCategoryRate(category, rec) { db.categoryRates[String(category)] = clone(rec); save(); },
    async deleteCategoryRate(category) { delete db.categoryRates[String(category)]; save(); },

    // ----- Chiến dịch riêng -----
    async listCampaigns() { return clone(db.campaigns); },
    async getCampaign(id) { return clone(db.campaigns.find((c) => c.id === id) || null); },
    async upsertCampaign(c) { const i = db.campaigns.findIndex((x) => x.id === c.id); if (i > -1) db.campaigns[i] = clone(c); else db.campaigns.push(clone(c)); save(); },
    async deleteCampaign(id) { db.campaigns = db.campaigns.filter((c) => c.id !== id); save(); },

    // ----- Cấu hình, mốc chạy nền, nhật ký -----
    async getConfig() { return clone(db.config); },
    async saveConfig(c) { db.config = clone(c); save(); },
    async getMeta(key) { return clone(db.meta[key] ?? null); },
    async setMeta(key, value) { db.meta[key] = clone(value); save(); },
    async addLog(entry) { db.log.push(clone(entry)); if (db.log.length > 5000) db.log = db.log.slice(-5000); save(); },
    async listLog(limit = 200) { return clone(db.log.slice(-limit).reverse()); },
  };
}
