// KHO DỮ LIỆU BẰNG 1 FILE JSON – chỉ dùng cho bản chạy thử (demo) và kiểm thử, MỘT tiến trình.
// Trên Polome thật, dev viết kho cùng các hàm dưới đây (cùng tên, async, cùng kiểu trả về) đọc/ghi PostgreSQL (xem schema.sql).
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const EMPTY = () => ({ checkins: [], vouchers: [], voucherLog: [], ledger: [], holds: [], referrals: [], config: {}, meta: {}, log: [] });
const clone = (x) => (x == null ? x : structuredClone(x));
const inRange = (t, f) => (f.from == null || t >= f.from) && (f.to == null || t < f.to);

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
      try { renameSync(tmp, filePath); return; }
      catch (e) { if (!['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; const until = Date.now() + 30 * (i + 1); while (Date.now() < until) { /* chờ nhả file */ } }
    }
    writeFileSync(filePath, text);
  };
  const save = () => { if (filePath && !timer) timer = setTimeout(flush, 100); };
  if (filePath) process.on('exit', () => { if (timer) flush(); });
  let chain = Promise.resolve();
  const patchOne = (arr, pred, patch) => { const x = arr.find(pred); if (x) { Object.assign(x, clone(patch)); save(); } return !!x; };

  return {
    /** Chạy `fn` tuần tự (thay cho transaction có khoá của CSDL). Mọi thao tác ghi điểm / voucher chạy trong đây. */
    withLock(fn) { const run = chain.then(fn); chain = run.catch(() => {}); return run; },
    flush,

    // ----- Điểm danh (mỗi khách mỗi ngày 1 dòng; khoá duy nhất key = DD:sdt:ngày) -----
    /** @param {{phone?:string, month?:string, fromDay?:string, toDay?:string}} f */
    async listCheckins(f = {}) {
      return clone(db.checkins.filter((c) => (!f.phone || c.phone === f.phone) && (!f.month || c.day.slice(0, 7) === f.month)
        && (!f.fromDay || c.day >= f.fromDay) && (!f.toDay || c.day <= f.toDay)));
    },
    async insertCheckin(c) { if (db.checkins.some((x) => x.key === c.key)) return false; db.checkins.push(clone(c)); save(); return true; },
    async updateCheckin(id, patch) { return patchOne(db.checkins, (x) => x.id === id, patch); },

    // ----- Voucher khách (khoá duy nhất key = NGUỒN:sdt:kỳ) -----
    async getVoucher(code) { return clone(db.vouchers.find((v) => v.code === code) || null); },
    async findVoucherByKey(key) { return clone(db.vouchers.find((v) => v.key === key) || null); },
    /** @param {{phone?:string, source?:string, from?:number, to?:number, period?:string, status?:string}} f  (from/to theo issuedAt) */
    async listVouchers(f = {}) {
      return clone(db.vouchers.filter((v) => (!f.phone || v.phone === f.phone) && (!f.source || v.source === f.source)
        && (!f.status || v.status === f.status) && (!f.periodPrefix || String(v.period).startsWith(f.periodPrefix)) && inRange(v.issuedAt, f)));
    },
    async insertVoucher(v) { if (db.vouchers.some((x) => x.key === v.key || x.code === v.code)) return false; db.vouchers.push(clone(v)); save(); return true; },
    async updateVoucher(code, patch) { return patchOne(db.vouchers, (x) => x.code === code, patch); },
    async insertVoucherLog(e) { db.voucherLog.push(clone(e)); save(); },
    async listVoucherLog(f = {}) { return clone(db.voucherLog.filter((e) => (!f.code || e.code === f.code) && (!f.phone || e.phone === f.phone))); },

    // ----- Sổ điểm (sổ cái, chỉ thêm, không sửa / xoá; khoá duy nhất key khi có) -----
    /** @param {{phone?:string}} f */
    async listLedger(f = {}) { return clone(db.ledger.filter((e) => !f.phone || e.phone === f.phone)); },
    async findLedgerByKey(key) { return clone(db.ledger.find((e) => e.key && e.key === key) || null); },
    async insertLedger(e) { if (e.key && db.ledger.some((x) => x.key === e.key)) return false; db.ledger.push(clone(e)); save(); return true; },

    // ----- Giữ chỗ ưu đãi theo đơn -----
    async getHold(id) { return clone(db.holds.find((h) => h.id === id) || null); },
    /** Các giữ chỗ của 1 mã đơn (mới nhất cuối). */
    async listHoldsByOrder(orderCode) { return clone(db.holds.filter((h) => h.orderCode === orderCode)); },
    /** @param {{phone?:string, status?:string}} f */
    async listHolds(f = {}) { return clone(db.holds.filter((h) => (!f.phone || h.phone === f.phone) && (!f.status || h.status === f.status))); },
    async insertHold(h) { db.holds.push(clone(h)); save(); },
    async updateHold(id, patch) { return patchOne(db.holds, (x) => x.id === id, patch); },

    // ----- Quan hệ giới thiệu (mỗi người được giới thiệu 1 dòng) -----
    async getReferral(referee) { return clone(db.referrals.find((r) => r.referee === referee) || null); },
    async findReferralByOrder(orderCode) { return clone(db.referrals.find((r) => r.orderCode === orderCode) || null); },
    /** @param {{referrer?:string, status?:string}} f */
    async listReferrals(f = {}) { return clone(db.referrals.filter((r) => (!f.referrer || r.referrer === f.referrer) && (!f.status || r.status === f.status))); },
    async insertReferral(r) { if (db.referrals.some((x) => x.referee === r.referee)) return false; db.referrals.push(clone(r)); save(); return true; },
    async updateReferral(referee, patch) { return patchOne(db.referrals, (x) => x.referee === referee, patch); },

    // ----- Cấu hình (kind: 'checkin' | 'referral'), mốc chạy nền, nhật ký -----
    async getConfig(kind) { return clone(db.config[kind] ?? null); },
    async saveConfig(kind, c) { db.config[kind] = clone(c); save(); },
    async getMeta(key) { return clone(db.meta[key] ?? null); },
    async setMeta(key, value) { db.meta[key] = clone(value); save(); },
    async addLog(entry) { db.log.push(clone(entry)); if (db.log.length > 5000) db.log = db.log.slice(-5000); save(); },
    async listLog(limit = 200) { return clone(db.log.slice(-limit).reverse()); },
  };
}
