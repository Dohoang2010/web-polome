// GIỚI HẠN SỐ LẦN (cửa sổ trượt) – giữ trong bộ nhớ, đủ cho 1 tiến trình Node.
// Polome chạy nhiều tiến trình (pm2 cluster) thì truyền `limiter` riêng dùng Redis / bảng CSDL với cùng hàm hit().

/**
 * @param {{now?:()=>number, maxKeys?:number}} [o]
 * @returns {{hit(key:string, max:number, windowMs:number):boolean, reset():void}}
 */
export function createMemoryLimiter({ now = Date.now, maxKeys = 50000 } = {}) {
  const m = new Map();
  return {
    /** Ghi 1 lần cho `key`. Trả false (và KHÔNG ghi) nếu trong `windowMs` đã đủ `max` lần. */
    hit(key, max, windowMs) {
      const t = now(); const list = (m.get(key) || []).filter((x) => t - x < windowMs);
      if (list.length >= max) { m.set(key, list); return false; }
      list.push(t); m.set(key, list);
      if (m.size > maxKeys) { for (const k of m.keys()) { m.delete(k); if (m.size <= maxKeys * 0.9) break; } }
      return true;
    },
    reset() { m.clear(); },
  };
}
