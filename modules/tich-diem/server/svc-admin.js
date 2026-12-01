// QUẢN TRỊ: thống kê, cấu hình, lịch sử, voucher đã cấp, giới thiệu, ví điểm, cộng / trừ điểm tay, nhật ký, xuất CSV.
// Như `apiQtDd*`, `apiQtVc*`, `apiQtGioiThieu`, `apiQtDiem*`, `apiQtGtCauHinh` của shop cũ. Router kiểm quyền trước khi gọi.
import { DEFAULT_CHECKIN, DEFAULT_REFERRAL, normalizeCheckinConfig, normalizeReferralConfig } from './config.js';
import { CHECKIN_SOURCE_LABEL, HOLD_LABEL, LEDGER, LEDGER_LABEL, REF, REF_LABEL, VC, VC_SOURCE } from './labels.js';
import { voucherStatus, voucherView } from './voucher.js';
import { walletSummary } from './points.js';
import { cut, fail, int, isDay, normPhone, phoneOk, toCsv, vnDate, vnDateTime, vnDayStr } from './util.js';

export function adminService(ctx) {
  const { store, now } = ctx;
  const range = (f = {}) => ({ from: isDay(f.from) ? f.from : '', to: isDay(f.to) ? f.to : '' });
  const inR = (day, k) => !(k.from && day < k.from) && !(k.to && day > k.to);
  const page = (list, f) => { if (f.all) return { total: list.length, page: 1, perPage: list.length, list }; const p = Math.max(1, int(f.page) || 1); const per = Math.min(200, Math.max(10, int(f.perPage) || 50)); return { total: list.length, page: p, perPage: per, list: list.slice((p - 1) * per, p * per) }; };
  const withNames = async (rows, key = 'phone') => { const m = await ctx.names([...new Set(rows.map((r) => r[key]))]); rows.forEach((r) => { r.name = m[r[key]] || ''; }); return rows; };

  // ===== Điểm danh & voucher =====
  async function checkinStats(f) {
    const k = range(f); const t = now(); const today = vnDayStr(t); const month = today.slice(0, 7);
    const rows = await store.listCheckins({}); const people = new Set(); let todayN = 0; let monthN = 0; let n = 0; let pts = 0;
    for (const r of rows) { if (r.day === today) todayN++; if (r.day.slice(0, 7) === month) monthN++; if (!inR(r.day, k)) continue; n++; pts += int(r.points); people.add(r.phone); }
    const bySource = {}; const byStatus = { AVAILABLE: 0, RESERVED: 0, USED: 0, EXPIRED: 0, REVOKED: 0 }; let issuedValue = 0; let usedValue = 0; let issued = 0;
    for (const v of await store.listVouchers({})) {
      if (!inR(vnDayStr(v.issuedAt), k)) continue; issued++;
      const st = voucherStatus(v, t); byStatus[st] = (byStatus[st] || 0) + 1;
      const s = bySource[v.source] || (bySource[v.source] = { source: v.source, label: VC_SOURCE[v.source] || v.source, issued: 0, used: 0, value: 0 });
      s.issued++; s.value += int(v.value); issuedValue += int(v.value);
      if (st === VC.USED) { s.used++; usedValue += int(v.value); }
    }
    const pv = Number((await ctx.referralCfg()).giaTriDiem) || 1;
    return { ok: true, range: k, participants: people.size, todayCount: todayN, monthCount: monthN, count: n, pointsGiven: pts, pointsValue: Math.round(pts * pv),
      vouchersIssued: issued, bySource: Object.values(bySource), byStatus, available: byStatus.AVAILABLE, used: byStatus.USED,
      useRate: issued ? Math.round(byStatus.USED * 1000 / issued) / 10 : 0, issuedValue, actualCost: usedValue + Math.round(pts * pv) };
  }
  async function checkinConfigAdmin() { return { ok: true, config: await ctx.checkinCfg(), defaults: DEFAULT_CHECKIN }; }
  async function saveCheckinConfig(d, by) {
    const before = await ctx.checkinCfg(); const c = normalizeCheckinConfig(d || {});
    await store.saveConfig('checkin', c);
    await ctx.log('Cấu hình điểm danh', by, `Cập nhật cấu hình điểm danh & voucher. Trước: ${JSON.stringify(before).slice(0, 400)} | Sau: ${JSON.stringify(c).slice(0, 400)}`);
    return { ok: true, config: await ctx.checkinCfg() };
  }
  async function checkinHistory(f = {}) {
    const k = range(f); const q = normPhone(f.phone || '');
    const rows = (await store.listCheckins({})).filter((r) => inR(r.day, k) && (!q || r.phone.includes(q))).sort((a, b) => b.at - a.at);
    const p = page(rows, f);
    p.list = await withNames(p.list.map((r) => ({ day: r.day, phone: r.phone, at: vnDateTime(r.at), source: CHECKIN_SOURCE_LABEL[r.source] || r.source, streak: r.streak, points: r.points, rewards: r.rewards })));
    return { ok: true, ...p };
  }
  async function voucherList(f = {}) {
    const k = range(f); const q = normPhone(f.phone || ''); const t = now();
    const rows = (await store.listVouchers({})).filter((v) => inR(vnDayStr(v.issuedAt), k) && (!q || v.phone.includes(q)) && (!f.source || v.source === f.source) && (!f.status || voucherStatus(v, t) === f.status))
      .sort((a, b) => b.issuedAt - a.issuedAt);
    const p = page(rows, f);
    p.list = await withNames(p.list.map((v) => ({ ...voucherView(v, t), phone: v.phone, note: v.note || '' })));
    return { ok: true, ...p };
  }
  /** Thu hồi voucher chưa dùng – bắt buộc lý do, ghi nhật ký (như `apiQtVcThuHoi`). */
  async function revokeVoucher(code, reason, by) {
    code = String(code || '').trim().toUpperCase(); reason = cut(reason, 200);
    if (!/^VC[A-Z0-9]{6,20}$/.test(code)) return fail('BAD_CODE', 'Mã voucher không hợp lệ');
    if (reason.length < 3) return fail('NEED_REASON', 'Nhập lý do thu hồi');
    return store.withLock(async () => {
      const v = await store.getVoucher(code); if (!v) return fail('NOT_FOUND', 'Không tìm thấy voucher');
      if (v.status === VC.USED) return fail('USED', `Voucher đã dùng cho đơn ${v.orderCode}, không thu hồi được`);
      if (v.status === VC.REVOKED) return { ok: true, already: true };
      await ctx.setVoucher(code, VC.REVOKED, { orderCode: v.orderCode || '', event: 'REVOKED', by, note: reason });
      await ctx.log('Voucher', v.phone, `Thu hồi voucher ${code} (${v.status}) – ${reason} – bởi ${by}`);
      return { ok: true };
    });
  }

  // ===== Giới thiệu & ví điểm =====
  async function referralOverview() {
    const list = (await store.listReferrals({})).sort((a, b) => b.createdAt - a.createdAt);
    const m = await ctx.names([...new Set(list.flatMap((r) => [r.referee, r.referrer]))]);
    const top = {};
    const rows = list.map((r) => {
      const t = top[r.referrer] || (top[r.referrer] = { phone: r.referrer, name: m[r.referrer] || '', people: 0, bought: 0, points: 0 });
      t.people++; if (r.status === REF.REWARDED) { t.bought++; t.points += int(r.rewardPoints); }
      return { referee: r.referee, refereeName: m[r.referee] || '', referrer: r.referrer, referrerName: m[r.referrer] || '', createdAt: vnDateTime(r.createdAt), source: r.source,
        status: r.status, statusLabel: REF_LABEL[r.status], orderCode: r.orderCode, discount: int(r.discount), pct: r.pct, rewardPct: r.rewardPct, base: int(r.base),
        rewardPoints: int(r.rewardPoints), updatedAt: r.updatedAt ? vnDateTime(r.updatedAt) : '', note: r.note || '' };
    });
    let rewarded = 0; let spent = 0;
    for (const e of await store.listLedger({})) {
      if (e.refType === 'ORDER' && (e.type === LEDGER.EARN || e.type === LEDGER.REVERSE)) rewarded += int(e.points);
      if (e.type === LEDGER.SPEND || e.type === LEDGER.REFUND) spent -= int(e.points);
    }
    const lastRun = await store.getMeta('lastRun');
    return { ok: true, config: await ctx.referralCfg(), list: rows, top: Object.values(top).sort((a, b) => b.points - a.points || b.people - a.people).slice(0, 10),
      totalRewarded: rewarded, totalSpent: spent, lastRun: lastRun ? vnDateTime(lastRun) : '', schedulerOk: !!lastRun && now() - lastRun < 45 * 60e3 };
  }
  async function referralConfigAdmin() { return { ok: true, config: await ctx.referralCfg(), defaults: DEFAULT_REFERRAL }; }
  async function saveReferralConfig(p, by) {
    const cur = await ctx.referralCfg(); const c = normalizeReferralConfig(p || {}, cur);
    await store.saveConfig('referral', c);
    const diff = Object.keys(c).filter((k) => String(c[k]) !== String(cur[k])).map((k) => `${k}: ${cur[k]} → ${c[k]}`);
    if (diff.length) await ctx.log('Cấu hình giới thiệu', by, diff.join('; '));
    return { ok: true, config: c };
  }
  async function wallets() {
    const [ledger, holds] = await Promise.all([store.listLedger({}), store.listHolds({})]);
    const by = new Map();
    for (const e of ledger) (by.get(e.phone) || by.set(e.phone, { e: [], h: [] }).get(e.phone)).e.push(e);
    for (const h of holds) (by.get(h.phone) || by.set(h.phone, { e: [], h: [] }).get(h.phone)).h.push(h);
    const list = [...by].map(([phone, x]) => { const w = walletSummary(x.e, x.h); return { phone, ...w, lastAt: w.lastAt ? vnDateTime(w.lastAt) : '' }; }).sort((a, b) => b.balance - a.balance);
    return { ok: true, list: await withNames(list) };
  }
  async function pointsHistory(phone) {
    phone = phone ? normPhone(phone) : '';
    const ledger = (await store.listLedger(phone ? { phone } : {})).sort((a, b) => b.at - a.at).slice(0, 1000)
      .map((e) => ({ at: vnDateTime(e.at), id: e.id, phone: e.phone, type: e.type, typeLabel: LEDGER_LABEL[e.type] || e.type, points: e.points, before: e.before, after: e.after, refType: e.refType, refId: e.refId, note: e.note, by: e.by }));
    const holds = (await store.listHolds(phone ? { phone } : {})).sort((a, b) => b.createdAt - a.createdAt).slice(0, 500)
      .map((h) => ({ id: h.id, phone: h.phone, orderCode: h.orderCode, points: h.points, status: h.status, statusLabel: HOLD_LABEL[h.status], at: vnDateTime(h.createdAt), processedAt: h.processedAt ? vnDateTime(h.processedAt) : '',
        refDiscount: h.refDiscount, voucherCode: h.voucherCode, voucherDiscount: h.voucherDiscount, orderTotal: h.orderTotal, note: h.note || '' }));
    const name = phone ? ((await ctx.names([phone]))[phone] || '') : '';
    return { ok: true, phone, name, wallet: phone ? await ctx.wallet(phone) : null, ledger, holds };
  }
  /** Cộng / trừ điểm tay: bắt buộc lý do, ghi sổ ADJUSTMENT + nhật ký; requestId chống bấm 2 lần (như `apiQtDiemDieuChinh`). */
  async function adjustPoints({ phone, points, reason, requestId } = {}, by) {
    phone = normPhone(phone); const d = int(points); reason = cut(reason, 200);
    if (!phoneOk(phone)) return fail('BAD_PHONE', 'Số điện thoại chưa đúng');
    if (!d) return fail('ZERO', 'Nhập số điểm khác 0');
    if (Math.abs(d) > 100000000) return fail('TOO_BIG', 'Số điểm quá lớn');
    if (reason.length < 3) return fail('NEED_REASON', 'Bắt buộc nhập lý do');
    return store.withLock(async () => {
      const w = await ctx.addPoints(phone, LEDGER.ADJUSTMENT, d, 'ADMIN', by, reason, by, requestId ? 'ADJ:' + cut(requestId, 40) : '');
      if (!w.ok) return w;
      if (!w.dup) await ctx.log('Điểm', phone, `${d > 0 ? '+' : ''}${d} điểm – ${reason} – bởi ${by}`);
      return { ok: true, dup: !!w.dup, balance: w.balance ?? (await ctx.wallet(phone)).balance };
    });
  }
  async function runNow(by) { const r = await ctx.runScheduled(); await ctx.log('Xử lý điểm', by, `Chạy xử lý ngay: ${JSON.stringify(r)}`); return r; }
  async function listLog(limit = 300) { return { ok: true, list: (await store.listLog(limit)).map((x) => ({ ...x, at: vnDateTime(x.at) })) }; }

  /** Xuất CSV (mở bằng Excel). kind: gioi-thieu | vi-diem | giao-dich | diem-danh | voucher */
  async function exportCsv(kind, f = {}) {
    const d = vnDate(now()).split('/').reverse().join('');
    if (kind === 'gioi-thieu') { const r = await referralOverview(); return { filename: `gioi-thieu-${d}.csv`, content: toCsv(['Người giới thiệu', 'Tên người GT', 'Khách được GT', 'Tên khách', 'Nguồn', 'Mã đơn', 'Giá trị đơn', 'Giảm', '% giảm', 'Điểm thưởng', '% thưởng', 'Trạng thái', 'Ngày', 'Cập nhật', 'Ghi chú'],
      r.list.map((x) => [x.referrer, x.referrerName, x.referee, x.refereeName, x.source, x.orderCode, x.base, x.discount, x.pct, x.rewardPoints, x.rewardPct, x.statusLabel, x.createdAt, x.updatedAt, x.note])) }; }
    if (kind === 'vi-diem') { const r = await wallets(); return { filename: `vi-diem-${d}.csv`, content: toCsv(['SĐT', 'Tên', 'Số dư', 'Đang giữ', 'Khả dụng', 'Tổng nhận', 'Tổng dùng', 'Số giao dịch', 'Gần nhất'], r.list.map((x) => [x.phone, x.name, x.balance, x.held, x.available, x.earned, x.spent, x.count, x.lastAt])) }; }
    if (kind === 'giao-dich') { const r = await pointsHistory(f.phone); return { filename: `giao-dich-diem-${d}.csv`, content: toCsv(['Thời gian', 'Mã GD', 'SĐT', 'Loại', 'Điểm', 'Số dư trước', 'Số dư sau', 'Tham chiếu', 'Nội dung', 'Người tạo'], r.ledger.map((x) => [x.at, x.id, x.phone, x.typeLabel, x.points, x.before, x.after, x.refId, x.note, x.by])) }; }
    if (kind === 'diem-danh') { const r = await checkinHistory({ ...f, all: true });
      return { filename: `diem-danh-${d}.csv`, content: toCsv(['Ngày', 'SĐT', 'Tên', 'Lúc', 'Nguồn', 'Chuỗi', 'Điểm', 'Phần thưởng'], r.list.map((x) => [x.day, x.phone, x.name, x.at, x.source, x.streak, x.points, x.rewards])) }; }
    if (kind === 'voucher') { const r = await voucherList({ ...f, all: true });
      return { filename: `voucher-${d}.csv`, content: toCsv(['Mã', 'SĐT', 'Tên', 'Nguồn', 'Giá trị', 'Đơn tối thiểu', 'Trạng thái', 'Mã đơn', 'Cấp lúc', 'Hết hạn', 'Ghi chú'], r.list.map((x) => [x.code, x.phone, x.name, x.sourceLabel, x.value, x.minOrder, x.statusLabel, x.orderCode, vnDateTime(x.issuedAt), vnDateTime(x.expiresAt), x.note])) }; }
    return { filename: 'trong.csv', content: toCsv(['Không có dữ liệu'], []) };
  }

  return { checkinStats, checkinConfigAdmin, saveCheckinConfig, checkinHistory, voucherList, revokeVoucher,
    referralOverview, referralConfigAdmin, saveReferralConfig, wallets, pointsHistory, adjustPoints, runNow, listLog, exportCsv };
}
