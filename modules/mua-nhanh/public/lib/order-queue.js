// Hàng đợi đơn trên máy khách: mất mạng lúc đặt thì đơn nằm lại trong máy, lần mở web sau (hoặc khi có mạng lại) tự gửi.
// Chuyển từ HCK js/app.js (queueOrder / flushOrders, khoá mc_order_queue). Khác HCK:
//   - mỗi đơn có clientOrderId, máy chủ nhận trùng thì trả lại đúng đơn cũ → gửi lại bao nhiêu lần cũng không ra 2 đơn;
//   - lưu đơn vào hàng đợi TRƯỚC khi gửi (đóng trang giữa chừng vẫn còn);
//   - đơn quá hạn (mặc định 72 giờ) thì bỏ và báo khách, không âm thầm gửi đơn cũ;
//   - đơn bị máy chủ từ chối hẳn (hết hàng, sai SĐT…) thì bỏ khỏi hàng đợi và báo lý do, không thử lại mãi.
// Logic thuần: storage và send được truyền vào (trình duyệt: localStorage + fetch; kiểm thử: bộ nhớ giả).

export const QUEUE_KEY = 'pl_order_queue';
export const LOCK_KEY = 'pl_order_queue_lock';
export const DEFAULT_MAX_AGE_MS = 72 * 3600 * 1000;
export const MAX_ITEMS = 10;

/**
 * Xếp loại kết quả một lần gửi.
 * @param {number|null} status mã HTTP; null = lỗi mạng (fetch ném lỗi)
 * @param {object|null} json thân trả về
 * @returns {'ok'|'retry'|'reject'}
 *   ok     – máy chủ đã có đơn (mới tạo hoặc trùng clientOrderId) → bỏ khỏi hàng đợi
 *   retry  – mất mạng, máy chủ lỗi tạm, đang xử lý (409), bị giới hạn (429) → giữ lại, lần sau gửi tiếp
 *   reject – dữ liệu không hợp lệ / hết hàng (400, 422…) → bỏ khỏi hàng đợi, báo khách
 */
export function classify(status, json) {
  if (status == null) return 'retry';
  if (status >= 200 && status < 300 && json && json.ok && json.code) return 'ok';
  if (status === 408 || status === 409 || status === 425 || status === 429 || status >= 500) return 'retry';
  if (status >= 200 && status < 300) return 'retry'; // 200 mà không có mã đơn: coi như chưa chắc, thử lại (máy chủ chống trùng)
  return 'reject';
}

const readList = (storage, key) => { try { const v = JSON.parse(storage.getItem(key) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const writeList = (storage, key, list) => { try { storage.setItem(key, JSON.stringify(list)); } catch { /* đầy bộ nhớ: bỏ qua */ } };

/**
 * @param {{storage:{getItem,setItem,removeItem?}, send:(entry)=>Promise<{status:number|null, json:any}>, now?:()=>number, maxAgeMs?:number, key?:string}} o
 */
export function createOrderQueue({ storage, send, now = Date.now, maxAgeMs = DEFAULT_MAX_AGE_MS, key = QUEUE_KEY }) {
  const list = () => readList(storage, key);
  const save = (l) => writeList(storage, key, l.slice(-MAX_ITEMS));
  let flushing = null;

  const api = {
    list,
    size: () => list().length,
    /** Lưu một đơn (trùng clientOrderId thì thay). entry: { clientOrderId, body, createdAt?, meta? } (meta: tên món… để báo khách) */
    add(entry) {
      const l = list().filter((x) => x.clientOrderId !== entry.clientOrderId);
      l.push({ clientOrderId: entry.clientOrderId, body: entry.body, meta: entry.meta || null, createdAt: entry.createdAt || now(), tries: entry.tries || 0, lastTry: 0 });
      save(l);
    },
    remove(id) { save(list().filter((x) => x.clientOrderId !== id)); },
    /** Gửi một đơn ngay (đơn đã nằm trong hàng đợi). Trả { kind, status, json }. */
    async sendOne(id) {
      const e = list().find((x) => x.clientOrderId === id); if (!e) return { kind: 'missing' };
      let r; try { r = await send(e); } catch { r = { status: null, json: null }; }
      const kind = classify(r.status, r.json);
      if (kind === 'retry') save(list().map((x) => (x.clientOrderId === id ? { ...x, tries: (x.tries || 0) + 1, lastTry: now() } : x)));
      else api.remove(id);
      return { kind, status: r.status, json: r.json, entry: e };
    },
    /**
     * Gửi lần lượt mọi đơn đang chờ. Không chạy 2 lần cùng lúc trong 1 trang.
     * @returns {Promise<{sent:Array, rejected:Array, kept:Array, expired:Array}>}
     */
    flush() {
      if (flushing) return flushing;
      flushing = (async () => {
        const out = { sent: [], rejected: [], kept: [], expired: [] };
        const t = now();
        for (const e of list()) {
          if (t - (e.createdAt || 0) > maxAgeMs) { api.remove(e.clientOrderId); out.expired.push(e); continue; }
          const r = await api.sendOne(e.clientOrderId);
          if (r.kind === 'ok') out.sent.push({ entry: e, result: r.json });
          else if (r.kind === 'reject') out.rejected.push({ entry: e, error: (r.json && (r.json.error || r.json.msg)) || 'Đơn không hợp lệ' });
          else if (r.kind === 'retry') {
            out.kept.push(e);
            if (r.status == null) { // vẫn mất mạng: dừng, giữ các đơn còn lại cho lần sau
              const seen = new Set(out.kept.map((x) => x.clientOrderId));
              for (const rest of list()) if (!seen.has(rest.clientOrderId)) out.kept.push(rest);
              break;
            }
          }
        }
        return out;
      })().finally(() => { flushing = null; });
      return flushing;
    },
  };
  return api;
}

/**
 * Khoá đơn giản giữa các tab (localStorage): chỉ 1 tab gửi hàng đợi tại một thời điểm. Hết hạn sau ttlMs.
 * Không tuyệt đối (2 tab có thể cùng lấy khoá trong vài ms) – không sao vì máy chủ đã chống trùng theo clientOrderId.
 */
export function tryLock(storage, owner, now = Date.now, ttlMs = 30000) {
  try {
    const cur = JSON.parse(storage.getItem(LOCK_KEY) || 'null');
    if (cur && cur.owner !== owner && now() - cur.at < ttlMs) return false;
    storage.setItem(LOCK_KEY, JSON.stringify({ owner, at: now() }));
    return JSON.parse(storage.getItem(LOCK_KEY) || 'null').owner === owner;
  } catch { return true; }
}
export function unlock(storage, owner) {
  try { const cur = JSON.parse(storage.getItem(LOCK_KEY) || 'null'); if (cur && cur.owner === owner) storage.setItem(LOCK_KEY, 'null'); } catch { /* bỏ qua */ }
}

/** Bộ nhớ giả cho kiểm thử / máy không có localStorage. */
export function memoryStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _map: m };
}
