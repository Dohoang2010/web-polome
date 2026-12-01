// THANH TOÁN + XỬ LÝ THEO TRẠNG THÁI ĐƠN – như `apiGtGiuCho` (giữ chỗ) và `xuLyDiemGT` (xử lý nền) của shop cũ.
// Luồng trên Polome (đồng bộ, không có CRM ngoài):
//   POST /api/orders → reserve() trả số tiền giảm → Polome lưu đơn → orderCreated() (trừ điểm, voucher USED)
//   đổi trạng thái đơn → orderStatusChanged(): đã giao → thưởng người giới thiệu; huỷ / hoàn → hoàn điểm, trả voucher, thu hồi thưởng.
import { DAY_MS, cut, fail, int, maskPhone, money, normPhone, phoneOk, randomId } from './util.js';
import { HOLD, LEDGER, ORDER_STATUSES, REF, VC } from './labels.js';
import { checkLink, checkReferral, refFail } from './referral.js';
import { checkVoucher, normVoucherCode, VOUCHER_CODE_RE } from './voucher.js';
import { effectiveBase, maxRedeemPoints, referralDiscount, referralRewardPoints, reversal } from './points.js';

const resetLink = (t, note) => ({ status: REF.LINKED, orderCode: '', holdId: '', discount: 0, pct: 0, rewardPct: 0, base: 0, rewardPoints: 0, updatedAt: t, ...(note ? { note } : {}) });

export function checkoutService(ctx) {
  const { store, now } = ctx;

  /**
   * Giữ chỗ ưu đãi cho 1 đơn (dryRun = chỉ tính thử, không ghi – dùng cho xem trước ở trang thanh toán).
   * input: { orderCode, phone, goodsTotal (tiền hàng sau giảm sản phẩm, chưa ship), otherDiscount (mã giảm giá / hạng),
   *          orderTotal, lines:[{productId, category, total}], voucherCode, points (số điểm muốn dùng), useReferral, referralCode }
   * user: khách đang đăng nhập (getCurrentUser) – dùng điểm / voucher bắt buộc đăng nhập ĐÚNG SĐT đặt hàng.
   */
  async function reserve(user, input = {}, { dryRun = false } = {}) {
    const cfg = await ctx.referralCfg(); const dcfg = await ctx.checkinCfg();
    const phone = normPhone(input.phone); const orderCode = cut(input.orderCode, 30);
    if (!phoneOk(phone)) return fail('BAD_PHONE', 'Số điện thoại chưa đúng');
    if (!dryRun && !/^[A-Z0-9-]{6,30}$/i.test(orderCode)) return fail('BAD_ORDER', 'Mã đơn không hợp lệ');
    // Dòng hàng Polome đánh dấu noPromo (vd sản phẩm pháp luật cấm khuyến mại) không tính vào tiền hàng được giảm / dùng điểm / thưởng.
    const excluded = (Array.isArray(input.lines) ? input.lines : []).reduce((t, l) => t + (l && l.noPromo ? Math.max(0, int(l.total)) : 0), 0);
    const goods = Math.max(0, int(input.goodsTotal) - excluded); const other = Math.max(0, int(input.otherDiscount)); const orderTotal = Math.max(0, int(input.orderTotal));
    const wanted = Math.max(0, int(input.points)); const useRef = !!input.useReferral && input.useReferral !== '0';
    const vcCode = normVoucherCode(input.voucherCode);
    if (vcCode && !VOUCHER_CODE_RE.test(vcCode)) return fail('VOUCHER_NOT_FOUND', 'Mã voucher không hợp lệ');
    const own = !!(user && normPhone(user.phone) === phone);
    let ref = '';
    if (useRef) {   // đọc hồ sơ khách ngoài khoá (chậm), trong khoá chỉ kiểm tra lại dữ liệu của gói
      const link0 = await store.getReferral(phone);
      ref = normPhone(input.referralCode || (link0 ? link0.referrer : ''));
      if (!ref) return refFail('INVALID_REFERRAL_CODE', 'Bạn nhập mã giới thiệu trước nhé');
      const [referrer, referee] = await Promise.all([ctx.customer(ref), ctx.customer(phone)]);
      const x = checkReferral({ cfg, ref, phone, orderCode, link: link0, referrer, referee }); if (!x.ok) return x;
      if (cfg.canXacThuc && !own) return fail('REQUIRE_LOGIN', 'Bạn đăng nhập đúng số điện thoại đặt hàng để nhận ưu đãi giới thiệu nhé.');
      if (goods < (Number(cfg.donToiThieu) || 0)) return fail('MIN_ORDER', `Ưu đãi giới thiệu áp dụng cho đơn từ ${money(cfg.donToiThieu)}.`);
    }
    if (wanted > 0 && !own) return fail('REQUIRE_AUTH', 'Bạn đăng nhập đúng số điện thoại đặt hàng để dùng điểm nhé.');
    if (vcCode && !own) return fail('REQUIRE_AUTH_VC', 'Bạn đăng nhập đúng số điện thoại đặt hàng để dùng voucher nhé.');

    const body = async () => {
      const t = now(); let heldBack = 0;
      // Đơn này đã giữ chỗ trước đó (khách bấm lại) → trả chỗ cũ rồi tính lại
      for (const h of orderCode ? await store.listHoldsByOrder(orderCode) : []) {
        if (h.phone !== phone) return fail('BAD_ORDER', 'Mã đơn đã được dùng');
        if (h.status === HOLD.USED || h.status === HOLD.REFUNDED) return fail('ORDER_DONE', 'Đơn này đã được xử lý');
        if (h.status !== HOLD.HELD) continue;
        heldBack += int(h.points);
        if (!dryRun) { await store.updateHold(h.id, { status: HOLD.RELEASED, processedAt: t, note: 'Khách đặt lại đơn' }); if (h.voucherCode) await ctx.releaseVoucher(h.voucherCode, orderCode, 'Khách đặt lại đơn ' + orderCode); }
      }
      let link = await store.getReferral(phone);
      if (!dryRun && link && link.status === REF.PENDING && link.orderCode === orderCode) { await store.updateReferral(phone, resetLink(t)); link = await store.getReferral(phone); }
      let refDisc = 0; let pct = 0;
      if (useRef) {
        const e = checkLink(link, ref, orderCode); if (e) return e;   // kiểm tra lại trong khoá (2 tab cùng lúc)
        if (!link && !dryRun) await ctx.linkReferral(phone, ref, 'Thanh toán');
        pct = Number(cfg.giam) || 0; refDisc = referralDiscount(goods, pct);
      }
      let vcDisc = 0;
      if (vcCode) {
        const xv = checkVoucher(await store.getVoucher(vcCode), { phone, orderCode, goodsBase: Math.max(0, goods - refDisc), lines: (input.lines || []).filter((l) => !(l && l.noPromo)), now: t });
        if (!xv.ok) return xv; vcDisc = xv.discount;
      }
      const pv = Number(cfg.giaTriDiem) || 1; let pts = 0;
      if (wanted > 0) {
        const w = await ctx.wallet(phone);
        pts = maxRedeemPoints({ goodsTotal: goods, referralDiscount: refDisc, otherDiscount: other, voucherDiscount: vcDisc, maxPercent: cfg.diemToiDaPhanTram, pointValue: pv, available: w.available + (dryRun ? heldBack : 0), wanted });
      }
      const res = { ok: true, holdId: '', referralDiscount: refDisc, referralPercent: pct, referrer: useRef ? maskPhone(ref) : '', points: pts, pointsDiscount: Math.round(pts * pv),
        voucherDiscount: vcDisc, voucherCode: vcDisc ? vcCode : '', combineWithTier: !!dcfg.ketHopHang, excludedGoods: excluded };
      res.totalDiscount = res.referralDiscount + res.pointsDiscount + res.voucherDiscount;
      if (dryRun || (!refDisc && !pts && !vcDisc)) return res;
      const holdId = randomId('GC', 10);
      await store.insertHold({ id: holdId, phone, orderCode, points: pts, status: HOLD.HELD, createdAt: t, processedAt: null, referrer: useRef ? ref : '', refDiscount: refDisc,
        base: goods, refPct: pct, rewardPct: useRef ? Number(cfg.thuong) || 0 : 0, orderTotal, note: '', voucherCode: vcDisc ? vcCode : '', voucherDiscount: vcDisc });
      if (vcDisc) { await ctx.setVoucher(vcCode, VC.RESERVED, { orderCode, holdId, event: 'RESERVED', by: phone, note: 'Giữ cho đơn ' + orderCode }); await ctx.log('Voucher', phone, `Giữ voucher ${vcCode} (−${money(vcDisc)}) cho đơn ${orderCode} (${holdId})`); }
      if (useRef) {
        await store.updateReferral(phone, { status: REF.PENDING, orderCode, holdId, discount: refDisc, pct, rewardPct: Number(cfg.thuong) || 0, base: goods, rewardPoints: 0, updatedAt: t });
        await ctx.log('Giới thiệu', phone, `Dùng ưu đãi giới thiệu ${pct}% (−${money(refDisc)}) cho đơn ${orderCode}, người giới thiệu ${ref}`);
      }
      if (pts) await ctx.log('Điểm', phone, `Giữ ${pts} điểm cho đơn ${orderCode} (${holdId})`);
      res.holdId = holdId; return res;
    };
    return dryRun ? body() : store.withLock(body);
  }

  /** Xem trước ưu đãi (không ghi gì). */
  const quote = (user, input) => reserve(user, input, { dryRun: true });

  /** Kiểm tra 1 voucher cho giỏ hiện tại (ô "Dùng voucher" ở trang thanh toán). */
  async function validateVoucher(user, { code, goodsTotal, lines, orderCode = '' } = {}) {
    if (!user || !user.phone) return fail('REQUIRE_AUTH_VC', 'Bạn đăng nhập để dùng voucher nhé.');
    const c = normVoucherCode(code); if (!VOUCHER_CODE_RE.test(c)) return fail('VOUCHER_NOT_FOUND', 'Mã voucher không hợp lệ');
    const r = checkVoucher(await store.getVoucher(c), { phone: normPhone(user.phone), orderCode, goodsBase: goodsTotal, lines, now: now() });
    return r.ok ? { ok: true, code: c, discount: r.discount } : r;
  }

  /** Đơn đã lưu: trừ điểm đang giữ (SPEND), voucher → USED. Trong khoá. */
  async function confirmHold(h, note) {
    if (int(h.points)) {
      const w = await ctx.addPoints(h.phone, LEDGER.SPEND, -int(h.points), 'ORDER', h.orderCode, 'Dùng điểm cho đơn ' + h.orderCode, 'hệ thống', 'SPEND:' + h.id);
      if (!w.ok) { await store.updateHold(h.id, { note: 'Lỗi trừ điểm: ' + w.msg }); return false; }
    }
    await store.updateHold(h.id, { status: HOLD.USED, processedAt: now() });
    if (h.voucherCode) await ctx.setVoucher(h.voucherCode, VC.USED, { orderCode: h.orderCode, holdId: h.id, event: 'USED', note: note || `Đơn ${h.orderCode} đã lưu` });
    return true;
  }
  async function releaseHold(h, note) {
    await store.updateHold(h.id, { status: HOLD.RELEASED, processedAt: now(), note });
    if (h.voucherCode) await ctx.releaseVoucher(h.voucherCode, h.orderCode, note);
  }

  /** HOOK – Polome đã lưu đơn thành công. */
  async function orderCreated(orderCode) {
    return store.withLock(async () => {
      let used = 0;
      for (const h of await store.listHoldsByOrder(String(orderCode))) if (h.status === HOLD.HELD && (await confirmHold(h))) used++;
      return { ok: true, used };
    });
  }

  /** HOOK – Polome lưu đơn thất bại sau khi đã giữ chỗ: trả lại ngay (không cần chờ hết giờ giữ). */
  async function release(orderCode, reason = 'Đơn không lưu được') {
    return store.withLock(async () => {
      let n = 0;
      for (const h of await store.listHoldsByOrder(String(orderCode))) if (h.status === HOLD.HELD) { await releaseHold(h, reason); n++; }
      const r = await store.findReferralByOrder(String(orderCode));
      if (r && r.status === REF.PENDING) await store.updateReferral(r.referee, resetLink(now(), `Đơn ${orderCode}: ${reason} – ưu đãi được dùng lại`));
      return { ok: true, released: n };
    });
  }

  /**
   * HOOK – trạng thái đơn đổi. status: 'confirmed' | 'delivered' | 'cancelled' | 'returned'.
   * opt.finalTotal: tổng tiền cuối của đơn (khi hoàn một phần, thấp hơn tổng lúc đặt) – để tính lại thưởng giới thiệu.
   */
  async function orderStatusChanged(orderCode, status, opt = {}) {
    orderCode = String(orderCode || ''); status = String(status || '');
    if (!ORDER_STATUSES.includes(status)) return fail('BAD_STATUS', 'Trạng thái đơn không hợp lệ');
    const cfg = await ctx.referralCfg(); const pv = Number(cfg.giaTriDiem) || 1; const follow = (Number(cfg.theoDoiNgay) || 60) * DAY_MS;
    const cancelLike = status === 'cancelled' || status === 'returned'; const word = status === 'returned' ? 'hoàn hàng' : 'đã huỷ';
    return store.withLock(async () => {
      const t = now(); const out = { ok: true, used: 0, released: 0, refunded: 0, rewarded: 0, reversed: 0, relinked: 0 };
      const holds = await store.listHoldsByOrder(orderCode);
      for (const h of holds) {
        if (h.status === HOLD.HELD) {
          if (!cancelLike) { if (await confirmHold(h)) out.used++; }
          else { await releaseHold(h, `Đơn ${word} trước khi xử lý`); out.released++; }
        } else if (h.status === HOLD.USED && cancelLike && t - (h.processedAt || h.createdAt) < follow && (int(h.points) || h.voucherCode)) {
          const r = int(h.points) ? await ctx.addPoints(h.phone, LEDGER.REFUND, int(h.points), 'ORDER', orderCode, `Hoàn điểm do đơn ${orderCode} ${word}`, 'hệ thống', 'REFUND:' + h.id) : { ok: true };
          if (r.ok) { await store.updateHold(h.id, { status: HOLD.REFUNDED, processedAt: t }); out.refunded++; if (h.voucherCode) await ctx.releaseVoucher(h.voucherCode, orderCode, `Đơn ${orderCode} ${word}`); }
        }
      }
      const g = await store.findReferralByOrder(orderCode);
      if (!g) return out;
      const hold = holds.find((h) => h.id === g.holdId) || null;
      const target = () => referralRewardPoints(effectiveBase(g.base, hold ? hold.orderTotal : 0, opt.finalTotal), g.rewardPct, pv);
      if (g.status === REF.PENDING) {
        if (status === 'delivered') {
          const pts = target();
          const e = await ctx.addPoints(g.referrer, LEDGER.EARN, pts, 'ORDER', orderCode, `Thưởng giới thiệu: đơn ${orderCode} của khách ${maskPhone(g.referee)}`, 'hệ thống', 'EARN:' + orderCode);
          if (!e.ok) { out.error = e.msg; return out; }
          await store.updateReferral(g.referee, { status: REF.REWARDED, rewardPoints: pts, updatedAt: t }); out.rewarded++;
          await ctx.log('Giới thiệu', g.referrer, `Cộng ${pts} điểm thưởng giới thiệu (đơn ${orderCode})`);
          if (pts > 0) {
            await ctx.notify(`Cộng ${pts.toLocaleString('vi-VN')} điểm cho ${g.referrer} – giới thiệu khách ${maskPhone(g.referee)} (đơn ${orderCode} đã giao)`);
            const kh = await ctx.customer(g.referrer);
            if (kh && kh.email) await ctx.email({ to: kh.email, subject: `Bạn vừa nhận ${pts.toLocaleString('vi-VN')} điểm từ ${ctx.shopName}`,
              text: `Bạn vừa nhận được ${pts.toLocaleString('vi-VN')} điểm từ đơn hàng của người bạn đã giới thiệu.\n1 điểm = ${pv}đ, dùng để giảm giá khi đặt hàng tại ${ctx.siteUrl || ctx.shopName}.\nXem ví điểm: ${ctx.siteUrl}/vi-diem` });
          }
        } else if (cancelLike) {   // huỷ trước khi giao → quay lại "Đã liên kết": khách vẫn dùng ưu đãi được ở đơn đầu tiếp theo
          await store.updateReferral(g.referee, resetLink(t, `Đơn ${orderCode} ${word} trước khi giao – ưu đãi được dùng lại`)); out.relinked++;
        }
      } else if (g.status === REF.REWARDED && t - g.updatedAt < follow) {
        const awarded = int(g.rewardPoints);
        const want = cancelLike ? 0 : (status === 'delivered' && opt.finalTotal ? target() : awarded);
        if (want < awarded) {
          const rv = reversal(awarded, want, (await ctx.wallet(g.referrer)).balance);
          const w = rv.take ? await ctx.addPoints(g.referrer, LEDGER.REVERSE, -rv.take, 'ORDER', orderCode, `Thu hồi điểm thưởng: đơn ${orderCode} ${want ? 'hoàn một phần' : word}`, 'hệ thống', `REVERSE:${orderCode}:${want}`) : { ok: true };
          if (w.ok) {
            await store.updateReferral(g.referee, { rewardPoints: awarded - rv.take, updatedAt: t, ...(want ? {} : { status: REF.REVOKED }), ...(rv.partial ? { note: `Chỉ thu hồi được ${rv.take}/${rv.need} điểm (khách đã dùng bớt)` } : {}) });
            await ctx.log('Giới thiệu', g.referrer, `Thu hồi ${rv.take} điểm thưởng (đơn ${orderCode})`); out.reversed++;
          }
        }
      }
      return out;
    });
  }

  /**
   * Chạy nền (mỗi 30 phút, MỘT tiến trình): voucher quá hạn → EXPIRED; giữ chỗ quá `giuChoGio` giờ mà Polome chưa báo đã lưu đơn → trả lại;
   * giới thiệu "Chờ giao" của giữ chỗ đã trả → quay lại "Đã liên kết".
   */
  async function runScheduled() {
    const cfg = await ctx.referralCfg(); const maxAge = (Number(cfg.giuChoGio) || 72) * 3600e3;
    const expired = await ctx.expireVouchers();
    const r = await store.withLock(async () => {
      const t = now(); let released = 0; let relinked = 0;
      for (const h of await store.listHolds({ status: HOLD.HELD })) if (t - h.createdAt > maxAge) { await releaseHold(h, 'Quá hạn, chưa thấy đơn'); released++; }
      for (const g of await store.listReferrals({ status: REF.PENDING })) {
        const h = g.holdId ? await store.getHold(g.holdId) : null;
        if (!h || h.status === HOLD.RELEASED) { await store.updateReferral(g.referee, resetLink(t, `Đơn ${g.orderCode} không thấy – ưu đãi được dùng lại`)); relinked++; }
      }
      await store.setMeta('lastRun', t);
      return { released, relinked };
    });
    return { ok: true, expired, ...r };
  }

  return { reserve, quote, validateVoucher, orderCreated, release, orderStatusChanged, runScheduled };
}
