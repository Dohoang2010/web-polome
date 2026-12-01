// KHO DỮ LIỆU BẰNG 1 FILE JSON – chỉ dùng cho bản chạy thử (demo) và kiểm thử.
// Trên Polome thật, dev viết một kho cùng các hàm dưới đây nhưng đọc/ghi PostgreSQL (xem schema.sql).
// Mọi hàm đều async để đổi sang cơ sở dữ liệu không phải sửa service.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const KINDS = ['flash', 'combo', 'coupon', 'gift', 'event'];
const EMPTY = () => ({ items: { flash: [], combo: [], coupon: [], gift: [], event: [] }, settings: null, couponUses: [], log: [] });
const clone = (x) => (x == null ? x : structuredClone(x));
const keyOf = (kind, rec) => (kind === 'coupon' ? rec.code : rec.id);

/** @param {string|null} filePath đường dẫn file JSON; null = chỉ giữ trong bộ nhớ (kiểm thử) */
export function createJsonStore(filePath = null) {
  let db = EMPTY();
  if (filePath && existsSync(filePath)) { const d = JSON.parse(readFileSync(filePath, 'utf8')); db = { ...EMPTY(), ...d, items: { ...EMPTY().items, ...(d.items || {}) } }; }

  let timer = null;
  const flush = () => {
    if (!filePath) return;
    if (timer) { clearTimeout(timer); timer = null; }
    mkdirSync(dirname(filePath), { recursive: true });
    const tmp = filePath + '.tmp', text = JSON.stringify(db);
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
  const list = (kind) => { if (!db.items[kind]) throw new Error('Loại không hợp lệ: ' + kind); return db.items[kind]; };

  return {
    /** Chạy fn tuần tự (thay cho transaction có khoá của cơ sở dữ liệu). */
    withLock(fn) { const run = chain.then(fn); chain = run.catch(() => {}); return run; },
    flush,

    // ----- Flash sale / combo / mã / quà / sự kiện (id; riêng mã giảm giá dùng code làm khoá) -----
    async listItems(kind) { return clone(list(kind)); },
    async getItem(kind, id) { return clone(list(kind).find((r) => keyOf(kind, r) === id) || null); },
    async upsertItem(kind, rec) { const l = list(kind); const i = l.findIndex((r) => keyOf(kind, r) === keyOf(kind, rec)); if (i > -1) l[i] = clone(rec); else l.push(clone(rec)); save(); },
    async deleteItem(kind, id) { db.items[kind] = list(kind).filter((r) => keyOf(kind, r) !== id); save(); },

    // ----- Cài đặt chung (hạng khách, quy tắc dùng chung, mua nhiều, giá gạch) -----
    async getSettings() { return clone(db.settings); },
    async saveSettings(s) { db.settings = clone(s); save(); },

    // ----- Lượt dùng mã -----
    async insertCouponUse(u) { db.couponUses.push(clone(u)); save(); },
    /** Đổi trạng thái mọi lượt dùng mã của 1 đơn (vd 'released' khi đơn huỷ). */
    async updateCouponUsesByOrder(orderCode, patch) { let n = 0; db.couponUses.forEach((u) => { if (u.orderCode === orderCode) { Object.assign(u, clone(patch)); n++; } }); if (n) save(); return n; },
    /** Số lượt đang tính (status 'used') của mã, tổng và theo SĐT. */
    async countCouponUses(code, phone) {
      const us = db.couponUses.filter((u) => u.code === code && u.status === 'used');
      return { total: us.length, byCustomer: phone ? us.filter((u) => u.phone === phone).length : 0 };
    },
    async couponUseTotals() { const out = {}; db.couponUses.forEach((u) => { if (u.status === 'used') out[u.code] = (out[u.code] || 0) + 1; }); return out; },

    // ----- Nhật ký -----
    async addLog(e) { db.log.push(clone(e)); if (db.log.length > 3000) db.log = db.log.slice(-3000); save(); },
    async listLog(limit = 200) { return clone(db.log.slice(-limit).reverse()); },
  };
}
