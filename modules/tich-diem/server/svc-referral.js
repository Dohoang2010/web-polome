// GIỚI THIỆU BẠN BÈ + VÍ ĐIỂM (phần khách) – như `apiGtKiemTra`, `apiDangKy` (kèm ref), `gtLienKet`, `apiGtCuaToi`, `apiDiemCuaToi`.
import { fail, maskPhone, normPhone, phoneOk } from './util.js';
import { HOLD, REF, REF_LABEL, LEDGER_LABEL } from './labels.js';
import { checkLink, checkReferral, publicReferralConfig, referralLink, shareText } from './referral.js';

export function referralService(ctx) {
  const { store, now } = ctx;

  /** Tạo quan hệ giới thiệu (PHẢI gọi trong withLock, sau khi đã kiểm tra mã). Đã có thì trả bản cũ. */
  async function linkReferral(referee, referrer, source) {
    const ex = await store.getReferral(referee); if (ex) return ex;
    const t = now();
    const r = { referee, referrer, createdAt: t, source: source || '', status: REF.LINKED, orderCode: '', holdId: '', discount: 0, pct: 0, rewardPct: 0, base: 0, rewardPoints: 0, updatedAt: t, note: '' };
    await store.insertReferral(r);
    await ctx.log('Giới thiệu', referee, `Liên kết với người giới thiệu ${referrer} (${source || ''})`);
    return r;
  }

  /** Kiểm tra mã giới thiệu (không ghi). Giới hạn 20 lần / giờ cho mỗi cặp SĐT – mã. */
  async function checkCode(ref, phone) {
    ref = normPhone(ref); phone = phone ? normPhone(phone) : '';
    if (!ctx.rate(`gtkt_${phone}_${ref}`, 20, 3600)) return fail('RATE_LIMIT', 'Bạn thử lại sau ít phút nhé');
    const cfg = await ctx.referralCfg();
    const [referrer, referee, link] = await Promise.all([ctx.customer(ref), phone ? ctx.customer(phone) : null, phone ? store.getReferral(phone) : null]);
    return checkReferral({ cfg, ref, phone, link, referrer, referee });
  }

  /**
   * Gọi sau khi Polome tạo tài khoản mới mà khách có mã giới thiệu (ô nhập hoặc link ?ref=).
   * Không ném lỗi: mã sai thì trả lỗi để hiện cho khách, tài khoản vẫn được tạo.
   */
  async function linkOnSignup(phone, ref) {
    try {
      phone = normPhone(phone); ref = normPhone(ref);
      if (!ref) return null;
      const cfg = await ctx.referralCfg();
      const [referrer, referee, link] = await Promise.all([ctx.customer(ref), ctx.customer(phone), store.getReferral(phone)]);
      const x = checkReferral({ cfg, ref, phone, link, referrer, referee }); if (!x.ok) return x;
      return await store.withLock(async () => {
        const l = await store.getReferral(phone); const e = checkLink(l, ref, ''); if (e) return e;
        if (!l) await linkReferral(phone, ref, 'Đăng ký');
        return x;
      });
    } catch (e) { console.error('[tich-diem] linkOnSignup', e && e.message); return fail('ERROR', 'Chưa ghi nhận được mã giới thiệu'); }
  }

  async function publicConfig() { return { ok: true, ...publicReferralConfig(await ctx.referralCfg()) }; }

  /** Trang giới thiệu của khách đang đăng nhập (không lộ thông tin người được giới thiệu: SĐT che). */
  async function myReferral(phone) {
    phone = normPhone(phone); if (!phoneOk(phone)) return fail('BAD_PHONE', 'Tài khoản chưa có số điện thoại hợp lệ');
    const cfg = await ctx.referralCfg();
    const list = (await store.listReferrals({ referrer: phone })).sort((a, b) => b.createdAt - a.createdAt);
    let bought = 0; let totalPoints = 0;
    list.forEach((r) => { if (r.status === REF.REWARDED) { bought++; totalPoints += Number(r.rewardPoints) || 0; } });
    const mine = await store.getReferral(phone);
    const link = referralLink(ctx.siteUrl, ctx.referralLandingPath, phone);
    return {
      ok: true, code: phone, link, shareText: shareText(cfg, { phone, link, shopName: ctx.shopName }), config: publicReferralConfig(cfg),
      count: list.length, bought, totalPoints,
      list: list.slice(0, 100).map((r) => ({ customer: maskPhone(r.referee), createdAt: r.createdAt, status: r.status, statusLabel: REF_LABEL[r.status], points: Number(r.rewardPoints) || 0 })),
      myReferrer: mine ? { referrer: maskPhone(mine.referrer), status: mine.status, statusLabel: REF_LABEL[mine.status] } : null,
    };
  }

  /** Ví điểm của khách đang đăng nhập: số dư, đang giữ, khả dụng, 100 giao dịch gần nhất. */
  async function myPoints(phone) {
    phone = normPhone(phone);
    const cfg = await ctx.referralCfg(); const pv = Number(cfg.giaTriDiem) || 1;
    const [entries, holds] = await Promise.all([store.listLedger({ phone }), store.listHolds({ phone })]);
    const w = await ctx.wallet(phone);
    const history = entries.sort((a, b) => b.at - a.at).slice(0, 100)
      .map((e) => ({ at: e.at, type: e.type, typeLabel: LEDGER_LABEL[e.type] || e.type, points: e.points, after: e.after, note: e.note, orderCode: e.refType === 'ORDER' ? e.refId : '' }));
    const held = holds.filter((h) => h.status === HOLD.HELD && Number(h.points)).map((h) => ({ orderCode: h.orderCode, points: h.points, at: h.createdAt }));
    return { ok: true, phone, balance: w.balance, held: w.held, available: w.available, earned: w.earned, spent: w.spent, saved: Math.round(w.spent * pv),
      pointValue: pv, maxPercent: Number(cfg.diemToiDaPhanTram), history, holds: held };
  }

  return { linkReferral, checkReferralCode: checkCode, linkOnSignup, referralPublicConfig: publicConfig, myReferral, myPoints };
}
