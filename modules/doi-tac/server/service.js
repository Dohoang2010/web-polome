// DỊCH VỤ ĐỐI TÁC: ghép các hàm thuần (commission / attribution / payout) với kho dữ liệu.
// Không phụ thuộc Express hay cơ sở dữ liệu cụ thể: kho (store) và các hàm của Polome (hooks) được truyền vào.
import { normalizeConfig, MAX_RATE } from './config.js';
import { computeCommission, partnerProductRate } from './commission.js';
import { attribute } from './attribution.js';
import { applyStatus, buildPeriod, isCloseDue, partnerBuckets } from './payout.js';
import {
  CAMPAIGN_STATUS, ORDER_STATUS as OS, ORDER_STATUS_LABEL, PARTNER_STATUS as PS, PARTNER_STATUS_LABEL,
  PERIOD_STATUS, PERIOD_STATUS_LABEL, SOURCE_LABEL, TAX_TYPES, TAX_TYPE_LABEL,
} from './labels.js';
import {
  DAY_MS, HttpError, cut, emailOk, int, maskEmail, maskPhone, maskTail, normCode, normPhone, parseVnLocal, pct, phoneOk,
  randomId, stripDiacritics, toCsv, vnDDMM, vnDate, vnDateTime, vnLocalInput, vnMonth, vnYYMMDD,
} from './util.js';

const COUNTED = (o) => o.status !== OS.CANCELLED && o.status !== OS.NOT_COUNTED;

/**
 * @param {object} opt
 * @param {object} opt.store kho dữ liệu (xem store-json.js)
 * @param {object} [opt.hooks] hàm của Polome:
 *   listProducts(): Promise<Array<{id, name, slug, price, category, image?, hidden?}>>
 *   sendEmail?({to, subject, text}), notifyShop?(text), shopName?: string
 * @param {() => number} [opt.now] đồng hồ (kiểm thử / demo tua thời gian)
 * @param {string} [opt.siteUrl] gốc web để tạo link, vd 'https://polome.vn' (không có '/' cuối)
 */
export function createAffiliateService({ store, hooks = {}, now = () => Date.now(), siteUrl = '' }) {
  const shop = hooks.shopName || 'Polome';
  const site = String(siteUrl || '').replace(/\/+$/, '');

  // ---------- giới hạn số lần (chống spam lượt bấm / đăng ký) ----------
  const hits = new Map();
  function allow(key, max, windowMs) {
    const t = now(); const arr = (hits.get(key) || []).filter((x) => x > t - windowMs);
    if (hits.size > 20000) hits.clear();
    if (arr.length >= max) { hits.set(key, arr); return false; }
    arr.push(t); hits.set(key, arr); return true;
  }
  const formIds = new Map();   // chống tạo trùng chiến dịch khi bấm 2 lần

  const getConfig = async () => normalizeConfig((await store.getConfig()) || {});
  const log = (area, ref, text, by = 'hệ thống') => store.addLog({ at: now(), area, ref, text, by });
  const safe = async (fn) => { try { await fn(); } catch (e) { console.error('[doi-tac]', e && e.message); } };
  const email = (to, subject, text) => (hooks.sendEmail && emailOk(to) ? safe(() => hooks.sendEmail({ to, subject, text })) : null);

  async function products() {
    const list = hooks.listProducts ? await hooks.listProducts() : [];
    return (list || []).map((p) => ({ id: String(p.id), name: String(p.name || ''), slug: String(p.slug || ''), price: Number(p.price) || 0,
      category: p.category != null ? String(p.category) : '', image: p.image || '', hidden: !!p.hidden }));
  }
  async function rateCtx(cfg) {
    return { config: cfg, productRates: await store.listProductRates(), categoryRates: await store.listCategoryRates(), campaigns: await store.listCampaigns() };
  }
  const link = (code, slug) => (slug ? `${site}/san-pham/${slug}?aff=${code}` : `${site}/?aff=${code}`);
  const shortLink = (code, slug) => `${site}/r/${code}${slug ? '/' + slug : ''}`;

  // =====================================================================
  // 1. CÔNG KHAI: thông tin chương trình, lượt bấm, nối SĐT
  // =====================================================================
  async function getPublicInfo() {
    const c = await getConfig();
    return { ok: true, enabled: c.enabled, intro: c.intro, mechanism: c.mechanism, showRates: c.showRates, rates: c.showRates ? c.rates : null,
      windowDays: c.windowDays, returnDays: c.returnDays, payDay: c.payDay, taxRate: c.taxRate, taxThreshold: c.taxThreshold };
  }

  /** Khách mở link ?aff=MÃ → cấp mã lượt bấm. userPhone: SĐT nếu khách đang đăng nhập (nối luôn). */
  async function recordClick({ code, vid, page, device, userPhone } = {}) {
    const cfg = await getConfig();
    if (!cfg.enabled) return { ok: false, msg: 'Chương trình đối tác đang tạm dừng' };
    const ma = normCode(code); const v = String(vid || '').replace(/[^\w-]/g, '').slice(0, 40);
    if (!allow('click:' + (v || 'x'), 60, 3600e3)) return { ok: false, msg: 'Quá nhiều lượt' };
    const p = await store.getPartner(ma);
    if (!p || p.status !== PS.APPROVED) return { ok: false, msg: 'Mã đối tác không hợp lệ' };
    const t = now(); const ph = normPhone(userPhone);
    const click = { id: randomId('LB', 16), at: t, partnerCode: ma, page: cut(page, 120), vid: v, phone: phoneOk(ph) ? ph : '', linkedAt: phoneOk(ph) ? t : null, device: cut(device, 20) };
    await store.insertClick(click);
    return { ok: true, clickId: click.id, code: ma, days: cfg.windowDays };
  }

  /** Khách gõ SĐT trên máy đã bấm link → nối để đặt ở máy khác vẫn tính. */
  async function linkPhone({ clickId, phone } = {}) {
    const ph = normPhone(phone); const id = String(clickId || '').slice(0, 24);
    if (!phoneOk(ph) || !id) return { ok: false };
    if (!allow('link:' + id, 20, 3600e3)) return { ok: false };
    const cfg = await getConfig();
    return store.withLock(async () => {
      const c = await store.getClick(id);
      if (!c || c.at < now() - cfg.windowDays * DAY_MS) return { ok: false };
      if (!c.phone) await store.updateClick(id, { phone: ph, linkedAt: now() });
      return { ok: true };
    });
  }

  // =====================================================================
  // 2. ĐỐI TÁC: đăng ký, bảng điều khiển
  // =====================================================================
  /** user: tài khoản Polome đang đăng nhập {id, phone, name?, email?} */
  async function register(user, f = {}) {
    if (!user) throw new HttpError(401, 'Bạn đăng nhập tài khoản Polome trước khi đăng ký đối tác.');
    const name = cut(f.name, 80), ph = normPhone(user.phone || f.phone), mail = cut(f.email, 120).toLowerCase(), want = normCode(f.code);
    if (name.length < 2) return { ok: false, msg: 'Nhập họ tên' };
    if (!phoneOk(ph)) return { ok: false, msg: 'Số điện thoại chưa đúng' };
    if (!emailOk(mail)) return { ok: false, msg: 'Email chưa đúng' };
    if (f.code && (want.length < 3 || want.length > 12)) return { ok: false, msg: 'Mã đối tác 3–12 chữ / số, không dấu' };
    if (!cut(f.bankName, 60) || !cut(f.bankAccount, 30)) return { ok: false, msg: 'Nhập ngân hàng và số tài khoản nhận hoa hồng' };
    if (!cut(f.idNumber, 20)) return { ok: false, msg: 'Nhập số CCCD hoặc mã số thuế (để khấu trừ thuế TNCN theo quy định)' };
    if (!f.agree) return { ok: false, msg: 'Bạn đánh dấu đồng ý cơ chế hoa hồng nhé' };
    if (!f.consent) return { ok: false, msg: 'Bạn đánh dấu đồng ý cho shop dùng CCCD / tài khoản ngân hàng để trả tiền và khai thuế' };
    if (!allow('reg:' + ph, 3, 3600e3)) return { ok: false, msg: 'Thử lại sau 1 giờ' };
    const taxType = TAX_TYPES.includes(f.taxType) ? f.taxType : 'individual';
    return store.withLock(async () => {
      if (await store.findPartner({ userId: user.id, phone: ph })) return { ok: false, msg: 'Tài khoản / số điện thoại này đã đăng ký đối tác. Liên hệ shop nếu cần hỗ trợ.' };
      let code = want;
      if (!code) {
        const base = normCode(stripDiacritics(name).split(/\s+/).pop()).slice(0, 8) || 'DT';
        code = base; for (let i = 2; await store.getPartner(code); i++) code = base + i;
      } else if (await store.getPartner(code)) return { ok: false, msg: `Mã ${code} đã có người dùng, chọn mã khác nhé` };
      const t = now();
      await store.insertPartner({ code, userId: user.id != null ? String(user.id) : '', name, phone: ph, email: mail, channel: cut(f.channel, 300),
        bankName: cut(f.bankName, 60), bankAccount: cut(f.bankAccount, 30), accountHolder: cut(f.accountHolder, 80) || name.toUpperCase(),
        idNumber: cut(f.idNumber, 20), taxType, status: PS.PENDING, registeredAt: t, approvedAt: null, approvedBy: '', note: '', consentAt: t });
      await log('Đối tác', code, `Đăng ký mới: ${name} – ${ph}`);
      if (hooks.notifyShop) await safe(() => hooks.notifyShop(`Đối tác mới đăng ký: ${name} – ${ph} (mã ${code}). Vào Quản trị › Đối tác để duyệt.`));
      return { ok: true, code, msg: `Đã gửi đăng ký. Shop sẽ duyệt và báo qua email ${maskEmail(mail)}.` };
    });
  }

  async function partnerOf(user) {
    if (!user) return null;
    return store.findPartner({ userId: user.id, phone: normPhone(user.phone) });
  }

  /** Trang đối tác: biết khách là ai, đã đăng ký chưa, đã duyệt thì trả bảng điều khiển. */
  async function getMe(user) {
    if (!user) return { ok: true, user: null, partner: null };
    const u = { name: user.name || '', phone: normPhone(user.phone), email: user.email || '' };
    const p = await partnerOf(user);
    if (!p) return { ok: true, user: u, partner: null };
    if (p.status !== PS.APPROVED) return { ok: true, user: u, partner: { code: p.code, status: p.status, statusLabel: PARTNER_STATUS_LABEL[p.status], note: p.status === PS.REJECTED ? p.note : '' } };
    return { ok: true, user: u, partner: { code: p.code, status: p.status, statusLabel: PARTNER_STATUS_LABEL[p.status] }, dashboard: await dashboard(p) };
  }

  async function dashboard(p) {
    const cfg = await getConfig(); const t = now();
    const clicks = await store.listClicks({ partnerCode: p.code });
    const perDay = {}; clicks.forEach((c) => { const d = vnDDMM(c.at); perDay[d] = (perDay[d] || 0) + 1; });
    const chart = []; for (let k = 13; k >= 0; k--) { const d = vnDDMM(t - k * DAY_MS); chart.push({ day: d, clicks: perDay[d] || 0 }); }
    const orders = (await store.listOrders({ partnerCode: p.code })).sort((a, b) => b.at - a.at);
    const periods = (await store.listPeriods({ partnerCode: p.code })).sort((a, b) => b.closedAt - a.closedAt);
    const sold = {}; orders.filter(COUNTED).forEach((o) => (o.lines || []).forEach((l) => { if (l.productId !== '*') sold[l.productId] = (sold[l.productId] || 0) + 1; }));
    const ctx = await rateCtx(cfg); const camps = Object.fromEntries(ctx.campaigns.map((c) => [c.id, c]));
    const prods = (await products()).filter((x) => !x.hidden).map((x) => {
      const m = partnerProductRate(x, p.code, t, ctx); if (!m) return null;
      const c = m.campaign ? camps[m.campaign] : null;
      return { id: x.id, name: x.name, slug: x.slug, price: x.price, image: x.image, category: x.category, rate: m.rate, approx: Math.round(x.price * m.rate / 100),
        campaign: c ? { name: c.name, end: c.end ? vnDate(c.end) : '' } : null, link: link(p.code, x.slug), shortLink: shortLink(p.code, x.id), soldByYou: sold[x.id] || 0 };
    }).filter(Boolean);
    return {
      partner: { code: p.code, name: p.name, phone: maskPhone(p.phone), email: maskEmail(p.email), bankName: p.bankName, bankAccount: maskTail(p.bankAccount),
        accountHolder: p.accountHolder, taxType: p.taxType, taxTypeLabel: TAX_TYPE_LABEL[p.taxType] || p.taxType },
      links: { home: link(p.code), short: shortLink(p.code) },
      totals: { clicks: clicks.length, ...partnerBuckets(orders, periods, { now: t, returnDays: cfg.returnDays }) },
      chart,
      orders: orders.slice(0, 100).map((o) => ({ code: o.code, date: vnDateTime(o.at), customer: maskPhone(o.phone), source: o.source, sourceLabel: SOURCE_LABEL[o.source],
        items: o.itemsText || '', goodsTotal: o.goodsTotal, rate: o.rate, commission: o.commission, status: o.status, statusLabel: ORDER_STATUS_LABEL[o.status], periodId: o.periodId || '' })),
      periods: periods.map((x) => ({ id: x.id, date: vnDate(x.closedAt), orderCount: x.orderCount, gross: x.gross, adjustment: x.adjustment, tax: x.tax, net: x.net,
        status: x.status, statusLabel: PERIOD_STATUS_LABEL[x.status], paidAt: x.paidAt ? vnDate(x.paidAt) : '' })),
      products: prods,
      config: { windowDays: cfg.windowDays, returnDays: cfg.returnDays, payDay: cfg.payDay, taxRate: cfg.taxRate, taxThreshold: cfg.taxThreshold,
        showRates: cfg.showRates, rates: cfg.showRates ? cfg.rates : null, mechanism: cfg.mechanism },
    };
  }

  // =====================================================================
  // 3. HAI CHỖ POLOME PHẢI GỌI: tạo đơn, đổi trạng thái đơn
  // =====================================================================
  /**
   * Gọi NGAY SAU KHI Polome lưu đơn mới (mọi đơn web; module tự quyết có tính cho đối tác nào không).
   * @param {{code:string, phone:string, userId?:string|number, items:Array<{productId, qty, price, category?, name?}>,
   *          goodsTotal?:number, orderTotal?:number, shipping?:number}} order
   *   goodsTotal = tiền hàng khách trả SAU giảm giá, KHÔNG gồm phí ship. Thiếu thì lấy orderTotal − shipping.
   * @param {{clickId?:string}} ctx clickId: đọc từ cookie bằng readClickId(req)
   */
  async function onOrderCreated(order = {}, { clickId } = {}) {
    const cfg = await getConfig();
    if (!cfg.enabled) return { ok: true, attributed: false };
    const code = String(order.code || '').trim().slice(0, 40); const ph = normPhone(order.phone);
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(code) || !phoneOk(ph)) return { ok: false, msg: 'Thiếu mã đơn / SĐT' };
    if (!allow('order:' + ph, 30, 3600e3)) return { ok: false, msg: 'Quá nhiều yêu cầu' };
    const goods = Math.max(0, int(order.goodsTotal != null ? order.goodsTotal : (Number(order.orderTotal) || 0) - (Number(order.shipping) || 0)));
    const items = (Array.isArray(order.items) ? order.items : []).slice(0, 100).map((x) => ({ productId: x.productId ?? x.id, qty: Number(x.qty ?? x.q) || 1, price: Number(x.price) || 0, category: x.category, name: x.name }));
    if (items.some((x) => x.category == null || !x.name)) {   // thiếu nhóm hàng / tên → tra từ danh sách sản phẩm của Polome
      const byId = Object.fromEntries((await products()).map((p) => [p.id, p]));
      items.forEach((x) => { const p = byId[String(x.productId)]; if (p) { if (x.category == null) x.category = p.category; if (!x.name) x.name = p.name; } });
    }
    return store.withLock(async () => {
      const old = await store.getOrder(code);
      if (old) return { ok: true, attributed: true, duplicate: true, partnerCode: old.partnerCode, source: old.source };
      const t = now();
      const clicks = await store.listClicks({ since: t - cfg.windowDays * DAY_MS });
      const partners = Object.fromEntries((await store.listPartners()).map((p) => [p.code, p]));
      const att = attribute({ clicks, getPartner: (c) => partners[c] || null, clickId: String(clickId || ''), order: { phone: ph, userId: order.userId }, now: t, config: cfg });
      if (!att) return { ok: true, attributed: false };
      const com = computeCommission({ items, goodsTotal: goods, source: att.source, partnerCode: att.partner.code, ts: t }, await rateCtx(cfg));
      const self = att.source === 'self';
      await store.insertOrder({ code, at: t, phone: ph, userId: order.userId != null ? String(order.userId) : '', partnerCode: att.partner.code, source: att.source,
        clickId: att.click.id, clickAt: att.click.at, goodsTotal: goods, orderTotal: int(order.orderTotal ?? goods), rate: com.rate, commission: com.commission,
        lines: com.lines, campaigns: com.campaigns, status: self ? OS.NOT_COUNTED : OS.PENDING, deliveredAt: null, periodId: null, deductedIn: null, updatedAt: t,
        itemsText: items.map((x) => `${x.name || 'SP ' + x.productId} ×${x.qty}`).join('; ').slice(0, 300), assignedBy: 'web', note: self ? 'Đối tác tự mua – không tính' : '' });
      if (!att.click.phone) await store.updateClick(att.click.id, { phone: ph, linkedAt: t });
      return { ok: true, attributed: true, partnerCode: att.partner.code, source: att.source, commission: com.commission };
    });
  }

  /**
   * Gọi MỖI KHI trạng thái đơn đổi trên Polome (admin bấm, đơn vị vận chuyển báo…).
   * @param {string} code mã đơn
   * @param {string} status 'delivered' | 'cancelled' | 'returned' (hoặc chữ tiếng Việt như "Đã giao", "Đã huỷ", "Đã hoàn hàng")
   * @param {{at?:number, goodsTotal?:number}} [opt] at: lúc đổi (mặc định bây giờ); goodsTotal: tiền hàng cuối nếu hoàn một phần
   */
  async function onOrderStatusChanged(code, status, opt = {}) {
    return store.withLock(async () => {
      const o = await store.getOrder(String(code || ''));
      if (!o) return { ok: true, tracked: false };
      const patch = applyStatus(o, status, { at: opt.at ?? now(), goodsTotal: opt.goodsTotal });
      if (!patch) return { ok: true, tracked: true, changed: false, status: o.status };
      await store.updateOrder(o.code, patch);
      return { ok: true, tracked: true, changed: true, status: patch.status };
    });
  }

  // =====================================================================
  // 4. CHẠY NỀN + CHỐT KỲ
  // =====================================================================
  async function closeNoLock(by) {
    const cfg = await getConfig(); const t = now();
    const partners = await store.listPartners(); const orders = await store.listOrders();
    const taken = new Set((await store.listPeriods()).map((p) => p.id)); const ids = [];
    for (const p of partners) {
      const b = buildPeriod(p, orders, { closeAt: t, config: cfg, takenIds: taken });
      if (!b) continue;
      await store.insertPeriod(b.period); taken.add(b.period.id); ids.push(b.period.id);
      for (const c of b.includeCodes) await store.updateOrder(c, { periodId: b.period.id });
      for (const c of b.deductCodes) await store.updateOrder(c, { deductedIn: b.period.id });
    }
    if (ids.length) await log('Đối tác', by, `Chốt kỳ thanh toán ${vnYYMMDD(t)}: ${ids.length} đối tác`, by);
    return { ok: true, count: ids.length, periods: ids };
  }
  /** Chốt kỳ ngay (nút trong quản trị). Bình thường hệ thống tự chốt từ ngày trả hằng tháng. */
  const closePeriods = (by = 'hệ thống') => store.withLock(() => closeNoLock(by));

  /** Gọi định kỳ (vd 30 phút / lần). Tự chốt kỳ từ ngày trả, mỗi tháng 1 lần. */
  async function runScheduled() {
    return store.withLock(async () => {
      const cfg = await getConfig(); const t = now();
      if (!isCloseDue(t, cfg.payDay, await store.getMeta('lastClosedMonth'))) return { ok: true, closed: 0 };
      const r = await closeNoLock('hệ thống');
      await store.setMeta('lastClosedMonth', vnMonth(t));
      return { ok: true, closed: r.count, periods: r.periods };
    });
  }

  // =====================================================================
  // 5. QUẢN TRỊ
  // =====================================================================
  async function sensitiveView(by, what) {
    if (allow('view:' + by + ':' + what, 1, 3600e3)) await log('Bảo mật', by, `Xem CCCD / số tài khoản đối tác (${what})`, by);
  }

  async function adminPartners({ showSensitive = false, by = '' } = {}) {
    const clicks = await store.listClicks(); const orders = await store.listOrders(); const st = {};
    const s = (m) => (st[m] = st[m] || { clicks: 0, orders: 0, revenue: 0, commission: 0 });
    clicks.forEach((c) => s(c.partnerCode).clicks++);
    orders.forEach((o) => { if (o.status === OS.PENDING || o.status === OS.DELIVERED) { const x = s(o.partnerCode); x.orders++; x.revenue += o.goodsTotal; x.commission += o.commission; } });
    if (showSensitive) await sensitiveView(by, 'danh sách');
    const list = (await store.listPartners()).sort((a, b) => b.registeredAt - a.registeredAt).map((p) => ({
      code: p.code, name: p.name, phone: p.phone, email: p.email, channel: p.channel, bankName: p.bankName,
      bankAccount: showSensitive ? p.bankAccount : maskTail(p.bankAccount), accountHolder: p.accountHolder,
      idNumber: showSensitive ? p.idNumber : maskTail(p.idNumber, 3), masked: !showSensitive,
      taxType: p.taxType, status: p.status, statusLabel: PARTNER_STATUS_LABEL[p.status], registered: vnDate(p.registeredAt),
      approved: p.approvedAt ? vnDate(p.approvedAt) : '', note: p.note || '', landing: p.landing || '', stats: st[p.code] || { clicks: 0, orders: 0, revenue: 0, commission: 0 },
    }));
    return { ok: true, list, products: (await products()).filter((x) => !x.hidden).map((x) => ({ id: x.id, name: x.name })) };
  }

  async function partnerAction(code, action, data = {}, by = 'quản trị') {
    return store.withLock(async () => {
      const p = await store.getPartner(normCode(code));
      if (!p) return { ok: false, msg: 'Không thấy đối tác' };
      const allowed = { approve: [PS.PENDING, PS.REJECTED], reject: [PS.PENDING], lock: [PS.APPROVED], unlock: [PS.LOCKED], update: Object.values(PS) };
      if (!allowed[action]) return { ok: false, msg: 'Thao tác không hợp lệ' };
      if (!allowed[action].includes(p.status)) return { ok: false, msg: `Không ${action === 'lock' ? 'khoá' : 'đổi'} được đối tác đang "${PARTNER_STATUS_LABEL[p.status]}"` };
      const patch = {};
      if (action === 'approve') Object.assign(patch, { status: PS.APPROVED, approvedAt: now(), approvedBy: by });
      if (action === 'reject') Object.assign(patch, { status: PS.REJECTED, note: cut(data.note, 300) });
      if (action === 'lock') patch.status = PS.LOCKED;
      if (action === 'unlock') patch.status = PS.APPROVED;
      if (action === 'update') {
        if (data.taxType != null) { if (!TAX_TYPES.includes(data.taxType)) return { ok: false, msg: 'Hình thức thuế không hợp lệ' }; patch.taxType = data.taxType; }
        if (data.note != null) patch.note = cut(data.note, 300);
        if (data.landing != null) { const id = String(data.landing); if (id && !(await products()).some((x) => x.id === id && !x.hidden)) return { ok: false, msg: 'Sản phẩm không còn bán' }; patch.landing = id; }
      }
      await store.updatePartner(p.code, patch);
      const what = { approve: 'Duyệt', reject: 'Từ chối', lock: 'Khoá', unlock: 'Mở khoá', update: 'Cập nhật' + (patch.taxType ? ' hình thức thuế: ' + TAX_TYPE_LABEL[patch.taxType] : '') + (patch.landing != null ? ' trang mở khi bấm link: ' + (patch.landing ? 'sản phẩm ' + patch.landing : 'trang chủ') : '') }[action];
      await log('Đối tác', p.code, `${what} – bởi ${by}`, by);
      if (action === 'approve') await email(p.email, `Chào mừng bạn trở thành đối tác ${shop}`,
        `Xin chào ${p.name},\n\nĐăng ký đối tác của bạn đã được duyệt. Mã đối tác: ${p.code}\nĐăng nhập tài khoản ${shop} rồi vào ${site}/doi-tac để lấy link sản phẩm và theo dõi hoa hồng.\n\n${shop}`);
      if (action === 'reject') await email(p.email, `Kết quả đăng ký đối tác ${shop}`,
        `Xin chào ${p.name},\n\nRất tiếc đăng ký đối tác của bạn chưa được duyệt lúc này.${patch.note ? '\nLý do: ' + patch.note : ''}\n\n${shop}`);
      return { ok: true };
    });
  }

  const orderRow = (o) => ({
    code: o.code, date: vnDateTime(o.at), month: vnMonth(o.at), phone: o.phone, partnerCode: o.partnerCode, source: o.source, sourceLabel: SOURCE_LABEL[o.source],
    clickAt: o.clickAt ? vnDateTime(o.clickAt) : '', gapMinutes: o.clickAt ? Math.round((o.at - o.clickAt) / 60000) : null,
    items: o.itemsText || '', goodsTotal: o.goodsTotal, rate: o.rate, commission: o.commission, status: o.status, statusLabel: ORDER_STATUS_LABEL[o.status],
    delivered: o.deliveredAt ? vnDate(o.deliveredAt) : '', periodId: o.periodId || '', deductedIn: o.deductedIn || '', assignedBy: o.assignedBy || '', note: o.note || '',
  });

  /** Đơn theo nguồn. f: {partner, source, status, month 'YYYY-MM'} */
  async function adminOrders(f = {}) {
    const all = (await store.listOrders({ partnerCode: f.partner ? normCode(f.partner) : undefined, source: f.source || undefined, status: f.status || undefined }))
      .filter((o) => !f.month || vnMonth(o.at) === f.month).sort((a, b) => b.at - a.at);
    const bySource = {};
    all.forEach((o) => { const b = bySource[o.source] = bySource[o.source] || { label: SOURCE_LABEL[o.source], orders: 0, goods: 0, commission: 0 };
      b.orders++; if (COUNTED(o)) { b.goods += o.goodsTotal; b.commission += o.commission; } });
    const partners = (await store.listPartners()).filter((p) => p.status === PS.APPROVED).map((p) => ({ code: p.code, name: p.name }));
    return { ok: true, list: all.slice(0, 2000).map(orderRow), total: all.length, bySource, partners };
  }

  /** Gán tay đơn Zalo / gọi điện cho đối tác. d: {orderCode, phone, partnerCode, goodsTotal, source: 'zalo'|'manual', reason, rate?} */
  async function manualAssign(d = {}, by = 'quản trị') {
    const cfg = await getConfig();
    const code = String(d.orderCode || '').trim().slice(0, 40), ph = normPhone(d.phone), ma = normCode(d.partnerCode);
    const source = d.source === 'zalo' ? 'zalo' : 'manual', goods = Math.max(0, int(d.goodsTotal)), reason = cut(d.reason, 200);
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(code) || !phoneOk(ph) || !goods) return { ok: false, msg: 'Nhập mã đơn, SĐT khách và tiền hàng' };
    if (reason.length < 3) return { ok: false, msg: 'Bắt buộc ghi lý do' };
    const override = d.rate === '' || d.rate == null ? null : pct(d.rate, MAX_RATE);
    if (d.rate !== '' && d.rate != null && override == null) return { ok: false, msg: `Tỉ lệ từ 0 đến ${MAX_RATE}%` };
    return store.withLock(async () => {
      const p = await store.getPartner(ma);
      if (!p || p.status !== PS.APPROVED) return { ok: false, msg: 'Mã đối tác không hợp lệ hoặc chưa duyệt' };
      if (await store.getOrder(code)) return { ok: false, msg: 'Đơn này đã được gắn đối tác' };
      const t = now(); const self = p.phone === ph;
      const com = self ? { rate: 0, commission: 0, lines: [], campaigns: [] }
        : override != null ? { rate: override, commission: Math.round(goods * override / 100), lines: [{ productId: '*', base: goods, rate: override, commission: Math.round(goods * override / 100), basis: 'manual_rate', campaign: '' }], campaigns: [] }
          : computeCommission({ items: [], goodsTotal: goods, source, partnerCode: ma, ts: t }, await rateCtx(cfg));
      await store.insertOrder({ code, at: t, phone: ph, userId: '', partnerCode: ma, source: self ? 'self' : source, clickId: '', clickAt: null, goodsTotal: goods, orderTotal: goods,
        rate: com.rate, commission: com.commission, lines: com.lines, campaigns: com.campaigns, status: self ? OS.NOT_COUNTED : OS.PENDING, deliveredAt: null,
        periodId: null, deductedIn: null, updatedAt: t, itemsText: cut(d.items, 300), assignedBy: by, note: reason });
      await log('Đối tác', ma, `Gán tay đơn ${code} (${SOURCE_LABEL[source]}) – ${reason} – bởi ${by}`, by);
      return { ok: true, commission: com.commission, self };
    });
  }

  /** Bảng hoa hồng theo sản phẩm + nhóm hàng + hiệu quả. */
  async function adminRates() {
    const cfg = await getConfig(); const pr = await store.listProductRates(); const cr = await store.listCategoryRates();
    const perf = {}; (await store.listOrders()).filter(COUNTED).forEach((o) => (o.lines || []).forEach((l) => {
      const a = perf[l.productId] = perf[l.productId] || { orders: 0, goods: 0, commission: 0 }; a.orders++; a.goods += l.base; a.commission += l.commission; }));
    const ps = await products(); const cats = [...new Set(ps.map((p) => p.category).filter(Boolean))];
    return { ok: true, defaults: cfg.rates, onlyListedProducts: cfg.onlyListedProducts,
      products: ps.map((p) => ({ ...p, rate: pr[p.id] || null, perf: perf[p.id] || { orders: 0, goods: 0, commission: 0 } })),
      categories: cats.map((c) => ({ category: c, rate: cr[c] || null, count: ps.filter((p) => p.category === c).length })) };
  }

  /** Sửa hàng loạt: action = set (rate) | default (về mức mặc định) | exclude (loại bỏ) | restore (khôi phục) */
  async function setProductRates({ ids, action, rate } = {}, by = 'quản trị') {
    const list = (Array.isArray(ids) ? ids : String(ids || '').split(',')).map((x) => String(x).trim().replace(/[^\w-]/g, '')).filter(Boolean).slice(0, 500);
    if (!list.length) return { ok: false, msg: 'Chưa chọn sản phẩm' };
    if (!['set', 'default', 'exclude', 'restore'].includes(action)) return { ok: false, msg: 'Thao tác không hợp lệ' };
    const r = pct(rate, MAX_RATE);
    if (action === 'set' && r == null) return { ok: false, msg: `Tỉ lệ hoa hồng từ 0 đến ${MAX_RATE}%` };
    return store.withLock(async () => {
      const cur = await store.listProductRates(); const t = now();
      for (const id of list) {
        const old = cur[id] || null;
        const rec = { rate: old ? old.rate : null, excluded: old ? !!old.excluded : false, since: old && old.since ? old.since : t, updatedAt: t, updatedBy: by };
        if (action === 'set') Object.assign(rec, { rate: r, excluded: false, since: t });
        if (action === 'default') Object.assign(rec, { rate: null, excluded: false });
        if (action === 'exclude') rec.excluded = true;
        if (action === 'restore') rec.excluded = false;
        await store.upsertProductRate(id, rec);
      }
      await log('Hoa hồng SP', by, `${{ set: 'Đặt ' + r + '%', default: 'Về mức mặc định', exclude: 'Loại bỏ', restore: 'Khôi phục' }[action]} cho ${list.length} SP: ${list.slice(0, 20).join(', ')}`, by);
      return { ok: true, count: list.length };
    });
  }

  /** Mức theo nhóm hàng (bổ sung cho Polome). action = set (rate; trống = mức mặc định) | exclude | clear */
  async function setCategoryRate({ category, action, rate } = {}, by = 'quản trị') {
    const cat = cut(category, 80); if (!cat) return { ok: false, msg: 'Chưa chọn nhóm hàng' };
    const r = rate === '' || rate == null ? null : pct(rate, MAX_RATE);
    if (action === 'set' && rate !== '' && rate != null && r == null) return { ok: false, msg: `Tỉ lệ từ 0 đến ${MAX_RATE}%` };
    return store.withLock(async () => {
      if (action === 'clear') await store.deleteCategoryRate(cat);
      else if (action === 'set') await store.upsertCategoryRate(cat, { rate: r, excluded: false, updatedAt: now(), updatedBy: by });
      else if (action === 'exclude') await store.upsertCategoryRate(cat, { rate: null, excluded: true, updatedAt: now(), updatedBy: by });
      else return { ok: false, msg: 'Thao tác không hợp lệ' };
      await log('Hoa hồng nhóm hàng', by, `${cat}: ${action}${r != null ? ' ' + r + '%' : ''}`, by);
      return { ok: true };
    });
  }

  function campaignState(c, t) {
    if (c.status === CAMPAIGN_STATUS.STOPPED) return 'Đã dừng';
    if (c.start && c.start > t) return 'Sắp diễn ra';
    if (c.end && c.end < t) return 'Đã kết thúc';
    return 'Đang diễn ra';
  }
  async function adminCampaigns() {
    const t = now(); const perf = {};
    (await store.listOrders()).filter(COUNTED).forEach((o) => { const seen = new Set();
      (o.lines || []).forEach((l) => { if (!l.campaign) return; const a = perf[l.campaign] = perf[l.campaign] || { orders: 0, goods: 0, commission: 0 };
        if (!seen.has(l.campaign)) { a.orders++; seen.add(l.campaign); } a.goods += l.base; a.commission += l.commission; }); });
    const list = (await store.listCampaigns()).sort((a, b) => b.createdAt - a.createdAt).map((c) => ({ ...c, state: campaignState(c, t),
      startInput: vnLocalInput(c.start), endInput: vnLocalInput(c.end), startText: c.start ? vnDateTime(c.start) : '', endText: c.end ? vnDateTime(c.end) : 'Không giới hạn',
      perf: perf[c.id] || { orders: 0, goods: 0, commission: 0 } }));
    const partners = (await store.listPartners()).filter((p) => p.status === PS.APPROVED || p.status === PS.LOCKED).map((p) => ({ code: p.code, name: p.name, status: p.status }));
    return { ok: true, list, partners };
  }

  /** d: {id?, name, partners: string[], allProducts: bool, allRate, rates: {productId: %}, start, end ('YYYY-MM-DDTHH:mm' giờ VN), formId} */
  async function saveCampaign(d = {}, by = 'quản trị') {
    const name = cut(d.name, 100); const partners = [...new Set((Array.isArray(d.partners) ? d.partners : String(d.partners || '').split(',')).map(normCode).filter(Boolean))];
    const allProducts = !!d.allProducts && d.allProducts !== '0'; const allRate = allProducts ? pct(d.allRate, MAX_RATE) : null; const rates = {};
    for (const [k, v] of Object.entries(d.rates || {}).slice(0, 500)) { const r = pct(v, MAX_RATE); if (r != null) rates[String(k).replace(/[^\w-]/g, '')] = r; }
    if (name.length < 2) return { ok: false, msg: 'Nhập tên chiến dịch' };
    if (!partners.length) return { ok: false, msg: 'Chọn ít nhất 1 đối tác' };
    if (allProducts && allRate == null) return { ok: false, msg: `Nhập % chung (0–${MAX_RATE}%)` };
    if (!allProducts && !Object.keys(rates).length) return { ok: false, msg: 'Chọn ít nhất 1 sản phẩm và nhập %' };
    const start = d.start ? parseVnLocal(d.start) : now(); const end = d.end ? parseVnLocal(d.end) : null;
    if (!Number.isFinite(start) || (end != null && (!Number.isFinite(end) || end <= start))) return { ok: false, msg: 'Thời gian chưa đúng (kết thúc phải sau bắt đầu)' };
    return store.withLock(async () => {
      const known = new Set((await store.listPartners()).map((p) => p.code)); const ok = partners.filter((m) => known.has(m));
      if (!ok.length) return { ok: false, msg: 'Không thấy đối tác' };
      const t = now();
      if (d.id) {
        const old = await store.getCampaign(String(d.id)); if (!old) return { ok: false, msg: 'Không thấy chiến dịch' };
        await store.upsertCampaign({ ...old, name, partners: ok, allProducts, allRate, rates: allProducts ? {} : rates, start, end, updatedAt: t });
        await log('Chiến dịch ĐT', old.id, `Sửa: ${name} – bởi ${by}`, by);
        return { ok: true, id: old.id };
      }
      const fk = d.formId ? 'f:' + String(d.formId).replace(/[^\w-]/g, '').slice(0, 40) : '';
      if (fk && formIds.has(fk)) return { ok: true, id: formIds.get(fk), duplicate: true };
      const taken = new Set((await store.listCampaigns()).map((c) => c.id)); let id;
      do { id = 'CD' + vnYYMMDD(t) + String(Math.floor(Math.random() * 9000 + 1000)); } while (taken.has(id));
      await store.upsertCampaign({ id, name, partners: ok, allProducts, allRate, rates: allProducts ? {} : rates, start, end, status: CAMPAIGN_STATUS.RUNNING, createdAt: t, createdBy: by, updatedAt: t });
      if (fk) formIds.set(fk, id);
      await log('Chiến dịch ĐT', id, `Tạo: ${name} (${ok.join(', ')}) – bởi ${by}`, by);
      return { ok: true, id };
    });
  }
  async function setCampaignStatus(id, action, by = 'quản trị') {
    return store.withLock(async () => {
      const c = await store.getCampaign(String(id)); if (!c) return { ok: false, msg: 'Không thấy chiến dịch' };
      const status = action === 'run' ? CAMPAIGN_STATUS.RUNNING : CAMPAIGN_STATUS.STOPPED;
      await store.upsertCampaign({ ...c, status, updatedAt: now() });
      await log('Chiến dịch ĐT', c.id, `${status === CAMPAIGN_STATUS.RUNNING ? 'Chạy lại' : 'Dừng'} – bởi ${by}`, by);
      return { ok: true };
    });
  }
  async function deleteCampaign(id, by = 'quản trị') {
    return store.withLock(async () => {
      const c = await store.getCampaign(String(id)); if (!c) return { ok: false, msg: 'Không thấy chiến dịch' };
      await store.deleteCampaign(c.id); await log('Chiến dịch ĐT', c.id, `Xoá: ${c.name} – bởi ${by}`, by);
      return { ok: true };
    });
  }

  /** Hoa hồng & thuế theo tháng chốt kỳ. */
  async function adminPeriods({ month = '', showSensitive = false, by = '' } = {}) {
    const partners = Object.fromEntries((await store.listPartners()).map((p) => [p.code, p]));
    const all = await store.listPeriods();
    const months = [...new Set([vnMonth(now()), ...all.map((p) => p.month)])].sort().reverse();
    if (showSensitive) await sensitiveView(by, 'kỳ thanh toán');
    const list = all.filter((p) => !month || p.month === month).sort((a, b) => b.closedAt - a.closedAt).map((x) => {
      const p = partners[x.partnerCode] || {};
      return { id: x.id, date: vnDate(x.closedAt), month: x.month, partnerCode: x.partnerCode, name: p.name || '', idNumber: showSensitive ? p.idNumber : maskTail(p.idNumber, 3),
        taxType: x.taxType, taxTypeLabel: TAX_TYPE_LABEL[x.taxType] || '', bankName: p.bankName || '', bankAccount: showSensitive ? p.bankAccount : maskTail(p.bankAccount),
        accountHolder: p.accountHolder || '', orderCount: x.orderCount, gross: x.gross, adjustment: x.adjustment, taxable: x.taxable, tax: x.tax, net: x.net,
        status: x.status, statusLabel: PERIOD_STATUS_LABEL[x.status], paidAt: x.paidAt ? vnDateTime(x.paidAt) : '', txnRef: x.txnRef || '', paidBy: x.paidBy || '',
        orderCodes: x.orderCodes || [], deductedCodes: x.deductedCodes || [], note: x.note || '' };
    });
    const sum = (f) => list.reduce((a, x) => a + (f(x) || 0), 0);
    return { ok: true, months, month, list, masked: !showSensitive,
      totals: { gross: sum((x) => x.gross), adjustment: sum((x) => x.adjustment), taxable: sum((x) => x.taxable), tax: sum((x) => x.tax), net: sum((x) => x.net),
        unpaid: sum((x) => (x.status === PERIOD_STATUS.UNPAID ? x.net : 0)), paid: sum((x) => (x.status === PERIOD_STATUS.PAID ? x.net : 0)), count: list.length } };
  }

  async function payPeriod(id, txnRef, by = 'quản trị') {
    const ref = cut(txnRef, 60); if (ref.length < 3) return { ok: false, msg: 'Nhập mã giao dịch chuyển khoản' };
    return store.withLock(async () => {
      const x = await store.getPeriod(String(id)); if (!x) return { ok: false, msg: 'Không thấy kỳ' };
      if (x.status === PERIOD_STATUS.PAID) return { ok: false, msg: 'Kỳ này đã trả rồi' };
      await store.updatePeriod(x.id, { status: PERIOD_STATUS.PAID, paidAt: now(), txnRef: ref, paidBy: by });
      const vnd = (n) => Number(n).toLocaleString('vi-VN') + 'đ';
      await log('Đối tác', x.partnerCode, `Đã trả kỳ ${x.id}: thực nhận ${vnd(x.net)}, thuế TNCN ${vnd(x.tax)} – GD ${ref}`, by);
      const p = await store.getPartner(x.partnerCode);
      if (p) await email(p.email, `Hoa hồng đối tác ${shop} – kỳ ${x.month.split('-').reverse().join('/')}`,
        `Xin chào ${p.name},\n\nShop đã chuyển hoa hồng kỳ ${x.id}:\n- Tổng hoa hồng: ${vnd(x.gross)}${x.adjustment ? '\n- Điều chỉnh (hoàn hàng): ' + vnd(x.adjustment) : ''}\n- Thuế TNCN đã khấu trừ: ${vnd(x.tax)}\n- Thực nhận: ${vnd(x.net)}\n- Mã giao dịch: ${ref}\n\nChi tiết tại ${site}/doi-tac\n\n${shop}`);
      return { ok: true };
    });
  }

  async function adminConfig() { return { ok: true, config: await getConfig() }; }
  async function saveConfig(patch = {}, by = 'quản trị') {
    return store.withLock(async () => {
      const cur = await getConfig();
      const next = normalizeConfig({ ...cur, ...patch, rates: { ...cur.rates, ...(patch.rates || {}) } }, cur);
      await store.saveConfig(next);
      await log('Cấu hình đối tác', by, `${JSON.stringify(next.rates)}, hạn ${next.windowDays} ngày, đổi trả ${next.returnDays} ngày, trả ngày ${next.payDay}, thuế ${next.taxRate}% từ ${next.taxThreshold}`, by);
      return { ok: true, config: next };
    });
  }

  /** Xuất CSV: kind = partners | orders | tax (bảng kê thuế TNCN, theo tháng chốt kỳ) */
  async function exportCsv(kind, { month = '', showSensitive = false, by = '' } = {}) {
    const tag = month || vnYYMMDD(now());
    if (kind === 'partners') {
      const { list } = await adminPartners({ showSensitive, by });
      return { filename: `doi-tac-${tag}.csv`, content: toCsv(['Mã', 'Họ tên', 'SĐT', 'Email', 'Kênh bán', 'Ngân hàng', 'Số TK', 'Chủ TK', 'CCCD/MST', 'Hình thức thuế', 'Trạng thái', 'Đăng ký', 'Lượt bấm', 'Đơn', 'Doanh thu', 'Hoa hồng'],
        list.map((x) => [x.code, x.name, x.phone, x.email, x.channel, x.bankName, x.bankAccount, x.accountHolder, x.idNumber, TAX_TYPE_LABEL[x.taxType] || x.taxType, x.statusLabel, x.registered, x.stats.clicks, x.stats.orders, x.stats.revenue, x.stats.commission])) };
    }
    if (kind === 'orders') {
      const { list } = await adminOrders({ month });
      return { filename: `don-doi-tac-${tag}.csv`, content: toCsv(['Mã đơn', 'Thời gian', 'SĐT khách', 'Đối tác', 'Nguồn', 'Bấm lúc', 'Phút từ lúc bấm', 'Sản phẩm', 'Tiền tính HH', '% HH', 'Hoa hồng', 'Trạng thái', 'Giao lúc', 'Kỳ trả', 'Trừ ở kỳ', 'Người gán', 'Ghi chú'],
        list.map((x) => [x.code, x.date, x.phone, x.partnerCode, x.sourceLabel, x.clickAt, x.gapMinutes ?? '', x.items, x.goodsTotal, x.rate, x.commission, x.statusLabel, x.delivered, x.periodId, x.deductedIn, x.assignedBy, x.note])) };
    }
    if (kind === 'tax') {
      const { list } = await adminPeriods({ month, showSensitive, by });
      return { filename: `bang-ke-thue-tncn-doi-tac-${tag}.csv`, content: toCsv(['Kỳ', 'Ngày chốt', 'Mã đối tác', 'Họ tên', 'CCCD / MST', 'Hình thức', 'Thu nhập (hoa hồng)', 'Điều chỉnh', 'Thu nhập tính thuế', 'Thuế TNCN đã khấu trừ', 'Thực nhận', 'Ngân hàng', 'Số TK', 'Chủ TK', 'Trạng thái', 'Ngày trả', 'Mã GD', 'Ghi chú'],
        list.map((x) => [x.id, x.date, x.partnerCode, x.name, x.idNumber, x.taxTypeLabel, x.gross, x.adjustment, x.taxable, x.tax, x.net, x.bankName, x.bankAccount, x.accountHolder, x.statusLabel, x.paidAt, x.txnRef, x.note])) };
    }
    throw new HttpError(404, 'Không có loại file này');
  }

  return {
    getConfig, getPublicInfo, recordClick, linkPhone, register, getMe,
    onOrderCreated, onOrderStatusChanged, runScheduled, closePeriods,
    adminPartners, partnerAction, adminOrders, manualAssign, adminRates, setProductRates, setCategoryRate,
    adminCampaigns, saveCampaign, setCampaignStatus, deleteCampaign, adminPeriods, payPeriod, adminConfig, saveConfig, exportCsv,
    listLog: (n) => store.listLog(n),
    /** Sản phẩm mở ra khi khách bấm link gọn /r/MÃ của đối tác ('' = trang chủ; sản phẩm đã ẩn cũng về trang chủ). */
    landingSlug: async (code) => { const p = await store.getPartner(normCode(code)); return p && p.landing ? ((await products()).find((x) => x.id === String(p.landing) && !x.hidden) || {}).slug || '' : ''; },
    slugById: async (id) => ((await products()).find((x) => x.id === String(id)) || {}).slug || '',
  };
}
