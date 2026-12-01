// ĐIỂM DANH + VÍ VOUCHER (phần khách) – như `diemDanh_`, `capVoucher_`, `apiDdTongQuan`, `apiVcCuaToi`, `vcHetHanNen`.
import { addDays, dayVN, fail, isMonth, normPhone, phoneOk, randomId, vnDayStr, vnTime } from './util.js';
import { CHECKIN_SOURCE_LABEL, LEDGER, VC, VC_SOURCE } from './labels.js';
import { checkinMessage, checkinPoints, currentStreak, inProgram, longestStreak, publicCheckinConfig, rewardsFor, streakEnding, upcomingMilestones, voucherValue } from './checkin.js';
import { newVoucher, voucherView } from './voucher.js';

export function checkinService(ctx) {
  const { store, now } = ctx;

  /** Cấp 1 voucher (PHẢI gọi trong withLock). Khoá trùng → trả voucher cũ, không cấp thêm. */
  async function issueVoucher(phone, source, period, cfg) {
    const key = `${source}:${phone}:${period}`;
    const ex = await store.findVoucherByKey(key); if (ex) return { ok: true, dup: true, code: ex.code };
    const value = voucherValue(cfg, source); if (!value) return { ok: true, off: true };
    const v = newVoucher({ code: randomId('VC', 10), phone, source, period, cfg, value, now: now() });
    if (!(await store.insertVoucher(v))) return { ok: true, dup: true };
    await store.insertVoucherLog({ at: now(), code: v.code, phone, event: 'ISSUED', orderCode: '', by: 'hệ thống', note: `${VC_SOURCE[source]} ${period}` });
    return { ok: true, code: v.code, source, name: v.name, value, expiresAt: v.expiresAt };
  }

  /**
   * Điểm danh HÔM NAY cho 1 khách (ngày do máy chủ tính theo giờ Việt Nam). source: 'login' | 'button'.
   * Gọi lại bao nhiêu lần cũng chỉ cấp đúng 1 lần; thiếu phần nào (lỗi giữa chừng) thì lần sau tự cấp bù đúng phần thiếu.
   */
  async function checkIn(phone, source = 'button') {
    phone = normPhone(phone);
    const cfg = await ctx.checkinCfg(); const day = vnDayStr(now());
    if (!phoneOk(phone)) return fail('BAD_PHONE', 'Số điện thoại chưa đúng');
    if (!inProgram(cfg, day)) return fail('DISABLED', 'Chương trình điểm danh đang tạm dừng');
    const kh = await ctx.customer(phone); if (kh && kh.blocked) return fail('BLOCKED', 'Tài khoản đang bị khoá');
    return store.withLock(async () => {
      const month = day.slice(0, 7);
      const days = new Set((await store.listCheckins({ phone, month })).map((c) => c.day));
      const isNew = !days.has(day);
      let streak = isNew ? streakEnding(days, addDays(day, -1)) + 1 : streakEnding(days, day);
      let rec = null;
      if (isNew) {
        rec = { id: randomId('DD', 10), day, phone, at: now(), source, streak, points: 0, ledgerId: '', rewards: '', key: `DD:${phone}:${day}` };
        if (!(await store.insertCheckin(rec))) { rec = null; streak = streakEnding(new Set([...days, day]), day); }
        days.add(day);
      }
      const { points, special } = checkinPoints(cfg, day);
      const gd = points ? await ctx.addPoints(phone, LEDGER.EARN, points, 'CHECKIN', day, (special ? `Điểm danh ${special} ` : 'Điểm danh ngày ') + dayVN(day), 'hệ thống', `CHECKIN:${phone}:${day}`) : { ok: true };
      const got = [];
      for (const r of rewardsFor(day, streak)) { const x = await issueVoucher(phone, r.source, r.period, cfg); if (x.code && !x.dup) got.push(x); }
      const earned = rec && gd.ok && !gd.dup && points ? points : 0;
      if (rec) {
        await store.updateCheckin(rec.id, { points: earned, ledgerId: gd.id || '', rewards: got.map((x) => `${x.source} ${x.code}`).join(', ') });
        await ctx.log('Điểm danh', phone, `Điểm danh ${day} (${CHECKIN_SOURCE_LABEL[source] || source}), chuỗi ${streak} ngày, +${earned} điểm${got.length ? ', voucher: ' + got.map((x) => x.source).join(', ') : ''}`);
      }
      const balance = (await ctx.wallet(phone)).balance;
      return { ok: true, isNew: !!rec, already: !rec, day, streak, points: earned, vouchers: got, balance,
        message: rec ? checkinMessage(cfg.thongBao, earned, got.map((x) => x.name)) : 'Hôm nay bạn đã điểm danh rồi' };
    });
  }

  /** Gọi sau khi khách đăng nhập thành công. KHÔNG BAO GIỜ ném lỗi (lỗi điểm danh không làm hỏng đăng nhập). */
  async function afterLogin(user) {
    try {
      const cfg = await ctx.checkinCfg();
      if (!user || !user.phone || !cfg.bat || !cfg.tuDong) return null;
      return await checkIn(user.phone, 'login');
    } catch (e) { console.error('[tich-diem] afterLogin', e && e.message); return null; }
  }

  async function publicConfig() {
    const cfg = await ctx.checkinCfg(); const r = await ctx.referralCfg();
    return { ok: true, config: publicCheckinConfig(cfg, Number(r.giaTriDiem) || 1), today: vnDayStr(now()) };
  }

  /** Tổng quan trang điểm danh của khách. month = 'YYYY-MM' (mặc định tháng này; không cho xem tháng tương lai). */
  async function overview(phone, month) {
    phone = normPhone(phone);
    const cfg = await ctx.checkinCfg(); const r = await ctx.referralCfg(); const t = now();
    const today = vnDayStr(t); const thisMonth = today.slice(0, 7);
    const m = isMonth(month) && month <= thisMonth ? month : thisMonth;
    const rows = (await store.listCheckins({ phone, month: m })).sort((a, b) => (a.day < b.day ? -1 : 1));
    const days = new Set(rows.map((x) => x.day));
    const streak = m === thisMonth ? currentStreak(days, today) : 0;
    const got = (await store.listVouchers({ phone, periodPrefix: m })).map((v) => voucherView(v, t));
    const w = await ctx.wallet(phone);
    return {
      ok: true, today, month: m, config: publicCheckinConfig(cfg, Number(r.giaTriDiem) || 1), checkedInToday: m === thisMonth && days.has(today),
      streak, longest: longestStreak(days), count: rows.length,
      calendar: rows.map((x) => ({ day: x.day, time: vnTime(x.at), source: CHECKIN_SOURCE_LABEL[x.source] || x.source, streak: x.streak, points: x.points, rewards: x.rewards })),
      received: got, upcoming: upcomingMilestones(cfg, streak, new Set(got.map((v) => v.source))),
      points: { balance: w.balance, available: w.available }, inProgram: inProgram(cfg, today),
    };
  }

  /** Ví voucher của khách (chỉ voucher của chính mình). */
  async function myVouchers(phone) {
    phone = normPhone(phone); const t = now();
    const list = (await store.listVouchers({ phone })).sort((a, b) => b.issuedAt - a.issuedAt).map((v) => voucherView(v, t));
    const counts = { AVAILABLE: 0, RESERVED: 0, USED: 0, EXPIRED: 0, REVOKED: 0 };
    list.forEach((v) => { counts[v.status] = (counts[v.status] || 0) + 1; });
    const cfg = await ctx.checkinCfg(); const r = await ctx.referralCfg();
    return { ok: true, list, counts, expiringSoon: list.filter((v) => v.expiringSoon).length, config: publicCheckinConfig(cfg, Number(r.giaTriDiem) || 1) };
  }

  /** Chạy nền: ghi EXPIRED cho voucher AVAILABLE đã quá hạn. */
  async function expireVouchers() {
    return store.withLock(async () => {
      const t = now(); let n = 0;
      for (const v of await store.listVouchers({ status: VC.AVAILABLE })) {
        if (Number(v.expiresAt) > t) continue;
        await ctx.setVoucher(v.code, VC.EXPIRED, { event: 'EXPIRED' }); n++;
      }
      return n;
    });
  }

  return { issueVoucher, checkIn, afterLogin, checkinPublicConfig: publicConfig, checkinOverview: overview, myVouchers, expireVouchers };
}
