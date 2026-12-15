// KHÁCH TRUY CẬP WEBSITE – khối "Khách truy cập" ở trang Tổng quan (giống HCK): đang online, lượt xem, phiên, thời gian / phiên, theo giờ / ngày.
// Thuần: nhận sự kiện của script theo-doi.js (view | cart | order), không đọc/ghi gì.
import { vnDayKey, vnHour, addDays } from './util.js';

export const ONLINE_MS = 5 * 60e3;     // có lượt xem trong 5 phút qua = đang online
export const IDLE_MS = 30 * 60e3;      // 5–30 phút = còn mở web nhưng không hoạt động
export const SEARCH_PATH = '/tim-kiem'; // theo-doi.js ghi trang tìm kiếm (/san-pham?q=…) thành đường dẫn này

/**
 * @param {Array} events sự kiện từ đầu kỳ tới nay (và cả 30 phút trước để tính online)
 * @param {{start:number, end:number, from:string, to:string, preset:string}} range kỳ xem (hôm nay → theo giờ, dài hơn → theo ngày)
 * @param {{now:number, checkoutPaths?:string[]}} o
 */
export function visitReport(events, range, { now, checkoutPaths = ['/thanh-toan'] } = {}) {
  const online = new Map(), idle = new Set();
  const sessions = new Map(), visitors = new Set();
  const byHour = range.preset === 'today';
  const buckets = byHour ? Array(24).fill(0) : [];
  const days = []; if (!byHour) for (let d = range.from; d <= range.to; d = addDays(d, 1)) { days.push(d); buckets.push(0); }
  const dayIdx = new Map(days.map((d, i) => [d, i]));
  const n = { views: 0, searches: 0, carts: 0, checkouts: 0, purchases: 0 };
  const cartS = new Set(), checkS = new Set(), buyS = new Set();

  for (const e of events) {
    if (e.type === 'view' && now - e.at <= IDLE_MS) {
      if (now - e.at <= ONLINE_MS) { const o = online.get(e.vid); if (!o || o.at < e.at) online.set(e.vid, { at: e.at, page: e.page, device: e.device, source: (o && o.source) || e.source }); }
      else idle.add(e.vid);
    }
    if (!(e.at >= range.start && e.at < range.end)) continue;
    if (e.type === 'view') {
      n.views++; visitors.add(e.vid);
      const s = sessions.get(e.sid) || { first: e.at, last: e.at, views: 0 }; s.views++; s.first = Math.min(s.first, e.at); s.last = Math.max(s.last, e.at); sessions.set(e.sid, s);
      if (e.page === SEARCH_PATH) n.searches++;
      if (checkoutPaths.some((p) => e.page === p || e.page.startsWith(p + '/'))) checkS.add(e.sid);
      const i = byHour ? vnHour(e.at) : dayIdx.get(vnDayKey(e.at)); if (i != null) buckets[i]++;
    } else if (e.type === 'cart') cartS.add(e.sid);
    else if (e.type === 'order') buyS.add(e.sid);
  }
  for (const v of online.keys()) idle.delete(v);
  const ss = [...sessions.values()];
  const totalSec = ss.reduce((a, s) => a + (s.last - s.first) / 1000, 0);
  return {
    online: online.size, idle: idle.size,
    onlineList: [...online.values()].sort((a, b) => b.at - a.at).slice(0, 30).map((o) => ({ page: o.page, device: o.device, source: o.source, ago: Math.max(0, Math.round((now - o.at) / 1000)) })),
    views: n.views, sessions: ss.length, visitors: visitors.size,
    avgSec: ss.length ? Math.round(totalSec / ss.length) : 0,
    pagesPerSession: ss.length ? Math.round(n.views / ss.length * 10) / 10 : 0,
    bounce: ss.length ? Math.round(ss.filter((s) => s.views === 1).length / ss.length * 100) : 0,
    searches: n.searches, carts: cartS.size, checkouts: checkS.size, purchases: buyS.size,
    series: { unit: byHour ? 'hour' : 'day', labels: byHour ? buckets.map((_, h) => `${String(h).padStart(2, '0')}h`) : days.map((d) => `${d.slice(8)}/${d.slice(5, 7)}`), values: buckets },
  };
}

/** Mốc bắt đầu cần đọc sự kiện: đầu kỳ, hoặc 30 phút trước nếu sớm hơn (để tính online). */
export const visitSince = (range, now) => Math.min(range.start, now - IDLE_MS);
