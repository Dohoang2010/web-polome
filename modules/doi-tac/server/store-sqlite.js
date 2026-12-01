// KHO DỮ LIỆU SQLITE cho Polome – cùng các hàm với store-json.js, lưu chung file data/shop.db.
// Mỗi bản ghi là 1 dòng JSON trong bảng aff_kv (coll = loại, id = khoá). Lượt bấm / đơn có thêm cột at, partner để lọc nhanh.
// Polome chạy 1 tiến trình nên withLock chỉ cần chạy tuần tự.

/** @param {import('node:sqlite').DatabaseSync} db */
export function createSqliteStore(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS aff_kv (coll TEXT NOT NULL, id TEXT NOT NULL, at INTEGER, partner TEXT, data TEXT NOT NULL, PRIMARY KEY (coll, id));
    CREATE INDEX IF NOT EXISTS aff_kv_at ON aff_kv (coll, at);
    CREATE TABLE IF NOT EXISTS aff_log (id INTEGER PRIMARY KEY AUTOINCREMENT, data TEXT NOT NULL);`);
  const q = (sql) => db.prepare(sql);
  const parse = (r) => (r ? JSON.parse(r.data) : null);
  const get = (coll, id) => parse(q('SELECT data FROM aff_kv WHERE coll = ? AND id = ?').get(coll, String(id)));
  const list = (coll) => q('SELECT data FROM aff_kv WHERE coll = ? ORDER BY rowid').all(coll).map(parse);
  const put = (coll, id, obj) => q(`INSERT INTO aff_kv (coll, id, at, partner, data) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (coll, id) DO UPDATE SET at = excluded.at, partner = excluded.partner, data = excluded.data`)
    .run(coll, String(id), Number.isFinite(obj?.at) ? obj.at : null, obj?.partnerCode ?? null, JSON.stringify(obj ?? null));
  const patch = (coll, id, p) => { const o = get(coll, id); if (o) put(coll, id, { ...o, ...structuredClone(p) }); };
  const del = (coll, id) => q('DELETE FROM aff_kv WHERE coll = ? AND id = ?').run(coll, String(id));
  const map = (coll) => Object.fromEntries(q('SELECT id, data FROM aff_kv WHERE coll = ?').all(coll).map((r) => [r.id, JSON.parse(r.data)]));
  // Lọc theo at / partner bằng SQL, phần còn lại lọc trong JS
  const range = (coll, f) => {
    let sql = 'SELECT data FROM aff_kv WHERE coll = ?'; const args = [coll];
    if (f.since != null) { sql += ' AND at >= ?'; args.push(f.since); }
    if (f.until != null) { sql += ' AND at < ?'; args.push(f.until); }
    if (f.partnerCode) { sql += ' AND partner = ?'; args.push(f.partnerCode); }
    return q(sql + ' ORDER BY rowid').all(...args).map(parse);
  };
  let chain = Promise.resolve();

  return {
    withLock(fn) { const run = chain.then(fn); chain = run.catch(() => {}); return run; },
    flush() {},

    async getPartner(code) { return get('partner', code); },
    async findPartner({ phone, userId } = {}) {
      return list('partner').find((p) => (userId != null && userId !== '' && String(p.userId) === String(userId)) || (phone && p.phone === phone)) || null;
    },
    async listPartners() { return list('partner'); },
    async insertPartner(p) { put('partner', p.code, p); },
    async updatePartner(code, p) { patch('partner', code, p); },

    async insertClick(c) { put('click', c.id, c); },
    async getClick(id) { return get('click', id); },
    async updateClick(id, p) { patch('click', id, p); },
    async listClicks(f = {}) { return range('click', f); },

    async getOrder(code) { return get('order', code); },
    async insertOrder(o) { put('order', o.code, o); },
    async updateOrder(code, p) { patch('order', code, p); },
    async listOrders(f = {}) {
      return range('order', f).filter((o) => (!f.status || o.status === f.status) && (!f.source || o.source === f.source));
    },

    async insertPeriod(p) { put('period', p.id, p); },
    async getPeriod(id) { return get('period', id); },
    async updatePeriod(id, p) { patch('period', id, p); },
    async listPeriods(f = {}) {
      return list('period').filter((p) => (!f.partnerCode || p.partnerCode === f.partnerCode) && (!f.month || p.month === f.month) && (!f.status || p.status === f.status));
    },

    async listProductRates() { return map('prate'); },
    async upsertProductRate(id, rec) { put('prate', id, rec); },
    async listCategoryRates() { return map('crate'); },
    async upsertCategoryRate(cat, rec) { put('crate', cat, rec); },
    async deleteCategoryRate(cat) { del('crate', cat); },

    async listCampaigns() { return list('campaign'); },
    async getCampaign(id) { return get('campaign', id); },
    async upsertCampaign(c) { put('campaign', c.id, c); },
    async deleteCampaign(id) { del('campaign', id); },

    async getConfig() { return get('config', 'main'); },
    async saveConfig(c) { put('config', 'main', c); },
    async getMeta(key) { return get('meta', key); },
    async setMeta(key, value) { put('meta', key, value); },
    async addLog(entry) {
      q('INSERT INTO aff_log (data) VALUES (?)').run(JSON.stringify(entry));
      q('DELETE FROM aff_log WHERE id <= (SELECT MAX(id) - 5000 FROM aff_log)').run();
    },
    async listLog(limit = 200) { return q('SELECT data FROM aff_log ORDER BY id DESC LIMIT ?').all(limit).map(parse); },
  };
}
