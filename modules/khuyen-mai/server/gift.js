// QUÀ TẶNG THEO ĐƠN / THEO THÙNG (thuần) – chuyển từ HCK js/app.js ctDangChay / ctDat / giftForGop / giftFor / giftForCu.
import { inScope, money, plKey } from './util.js';
import { allowedByEvent } from './flash.js';

/** Phân loại "2 thùng" tính là 2 thùng khi đơn vị trùng; không đọc được thì 1 (HCK heSoMacDinh). */
export function leadNumber(label, unit) {
  const m = String(label || '').trim().match(/^(\d+)\s*([^\s\d·(]+)/);
  return m && unit && m[2].toLowerCase() === String(unit).toLowerCase() ? Number(m[1]) : 1;
}

/** Hệ số quy đổi 1 đơn vị trong giỏ ra số "thùng/hộp" của chương trình đếm số lượng. */
export function unitFactor(g, line) {
  const f = g.factors || {};
  const k1 = `${line.id}:${line.v || 0}`, k2 = `${line.id}:*`;
  if (f[k1] != null) return Number(f[k1]) || 0;
  if (f[k2] != null) return Number(f[k2]) || 0;
  const label = String(line.variant || '');
  if (g.keyword && !label.toLowerCase().includes(String(g.keyword).toLowerCase())) return 0;   // HCK: chỉ đếm phân loại có chữ "thùng"
  return leadNumber(label, g.unit);
}

const includes = (g, l) => (g.scope === 'order' ? !inScope(g.exclude, g.excludeVariants, l) : inScope(g.mainProducts, g.mainVariants, l));

/** Mức khách đã đạt: tổng tiền hoặc tổng số lượng quy đổi. Phần đã vào combo không tính (HCK: combo đã giảm không nhận quà). */
export function measure(g, lines) {
  return (lines || []).reduce((s, l) => {
    if (!includes(g, l)) return s;
    const q = l.eligibleQty ?? l.qty;
    if (g.kind === 'count') return s + q * unitFactor(g, l);
    return s + (l.eligibleTotal ?? l.total);
  }, 0);
}

/** Lựa chọn quà còn dùng được (quà là sản phẩm thì phải còn bán, còn hàng). */
function giftChoices(g, productById) {
  return (g.giftOptions || []).filter((o) => !o.off).map((o) => {
    if (!o.productId) return o.label ? { label: o.label, productId: null, value: 0, isDefault: !!o.isDefault } : null;
    const p = productById(o.productId); if (!p || p.hidden || (p.stock != null && p.stock <= 0)) return null;
    if (o.variant) { // quà là đúng 1 phân loại: hết hàng / không còn thì bỏ lựa chọn này
      const v = (p.variants || []).find((x) => plKey(x.label) === plKey(o.variant));
      return v && !v.oos ? { label: o.label || `${p.short_desc || p.name} – ${v.label}`, productId: p.id, value: Number(v.price) || 0, isDefault: !!o.isDefault } : null;
    }
    const prices = Array.isArray(p.variants) && p.variants.length ? p.variants.filter((v) => !v.oos).map((v) => Number(v.price)) : [Number(p.price)];
    return { label: o.label || p.name, productId: p.id, value: prices.length ? Math.min(...prices) : 0, isDefault: !!o.isDefault };
  }).filter(Boolean);
}

/** Chương trình quà đang chạy (đúng giờ, không tắt, còn quà để tặng). */
export function activeGifts(gifts, now, { pausing = null, productById = () => null } = {}) {
  return (gifts || []).filter((g) => g && !g.off && g.end != null && (g.start == null || now >= g.start) && now < g.end && allowedByEvent(g, pausing))
    .map((g) => ({ g, choices: giftChoices(g, productById) })).filter((x) => x.choices.length && (x.g.tiers || []).length);
}

const moc = (g, v) => (g.kind === 'count' ? `${v} ${g.unit}` : money(v));
/** 'Mua từ 1.000.000₫ tặng 1 hộp quà · Từ 2.000.000₫ tặng 2 hộp quà' (HCK ctMoTa) */
export function giftText(g) {
  return g.description || (g.tiers || []).map((b, i) => (g.kind === 'count' ? `${i ? '' : 'Mua '}${b.min} ${g.unit} tặng ${b.qty} ${g.giftName}` : `${i ? 'Từ' : 'Mua từ'} ${money(b.min)} tặng ${b.qty} ${g.giftName}`)).join(' · ');
}

/**
 * Chọn quà cho giỏ.
 * - Các chương trình KHÔNG cộng dồn: lấy chương trình có giá trị quà cao nhất (số quà × giá trị 1 phần quà).
 * - Chương trình "cộng dồn" (stack) được ghép thêm.
 * - Gợi ý "Mua thêm … để được tặng …" theo chương trình khách gần đạt nhất.
 * - Khách VIP (đang có hạng giảm %) không nhận chương trình "chỉ khách mới".
 * @param {Array} lines dòng giỏ đã tính giá
 * @param {Array} active kết quả activeGifts()
 * @param {object} o { vip:boolean }
 */
export function pickGift(lines, active, o = {}) {
  let best = null, bestValue = 0, hint = '', near = 0;
  const extras = [];
  for (const { g, choices } of active || []) {
    if (g.newCustomersOnly && o.vip) continue;
    const dat = measure(g, lines); if (!dat) continue;
    const reached = [...g.tiers].reverse().find((b) => dat >= b.min), next = g.tiers.find((b) => dat < b.min);
    if (reached) {
      const pick = { programmeId: g.id, qty: reached.qty, name: g.giftName, options: choices.map((c) => c.label),
        defaultOption: (choices.find((c) => c.isDefault) || choices[0] || {}).label || '',   // thêm cho gói 16: vị tự chọn khi khách chưa chọn
        reason: g.kind === 'count' ? `Mua ${dat} ${g.unit} sản phẩm chương trình` : `Mua ${g.scope === 'order' ? 'đơn' : 'sản phẩm chương trình'} từ ${money(reached.min)}`,
        orDiscountPct: g.orDiscountPct || 0, orDiscountAmount: g.orDiscountPct && g.kind === 'amount' ? Math.round(dat * g.orDiscountPct / 100) : 0 };
      if (g.stack) extras.push(pick);
      else {
        const unitValue = g.giftValue || Math.min(...choices.map((c) => c.value || Infinity)) || 1;
        const value = reached.qty * (Number.isFinite(unitValue) ? unitValue : 1);
        if (value > bestValue) { bestValue = value; best = pick; }
      }
    }
    if (next && dat / next.min > near) {
      near = dat / next.min;
      const them = g.kind === 'count' ? 'nữa' : g.scope === 'order' ? '' : 'sản phẩm chương trình';
      hint = ['Mua thêm', moc(g, next.min - dat), them, 'để được tặng', next.qty, `${g.giftName}.`].filter((x) => x !== '').join(' ');
    }
  }
  if (!best && !extras.length) return hint ? { qty: 0, hint } : null;
  const main = best || extras.shift();
  const all = [main, ...extras];
  return { ...main, hint, description: all.map((x) => `${x.qty} ${x.name}`).join(' + '), reason: all.map((x) => x.reason).join(' · '),
    programmeIds: all.map((x) => x.programmeId), extras: extras.map((x) => ({ programmeId: x.programmeId, qty: x.qty, name: x.name, options: x.options, defaultOption: x.defaultOption })) };
}

/**
 * Quy tắc dùng chung quà (HCK giftFor + maChoQua):
 * coupon = kết quả applyCoupon (đã áp được), couponUsed = mã giảm tiền có được tính (không bị ưu đãi hạng thay)
 * @returns {string} lý do chặn quà, '' = không chặn
 */
export function giftBlockReason(rules, { coupon, couponUsed, vip, tierLabel = '', tierPct = 0 }) {
  if (!rules.giftWithTier && vip) return `Hạng ${tierLabel} đã được giảm ${tierPct}% nên đơn không kèm quà tặng.`;
  if (coupon && coupon.ok) {
    const moneyOff = coupon.discount > 0 && couponUsed !== false;
    const hasCoupon = moneyOff || !!coupon.freeship, shipOnly = !moneyOff;
    if (!rules.giftWithCoupon && hasCoupon && !(rules.giftWithFreeship && shipOnly)) return 'Mã giảm giá không dùng chung với quà tặng – bỏ mã để nhận quà.';
  }
  return '';
}
