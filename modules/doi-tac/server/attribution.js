// GHI NHẬN ĐƠN CHO ĐỐI TÁC (thuần).
// Quy tắc giống HCK (`apiAffGanDon`):
//  - Mỗi lần khách bấm link `?aff=MÃ`, máy chủ cấp một MÃ LƯỢT BẤM và ghi sổ (không bịa được ở trình duyệt).
//  - Khách gõ SĐT trên máy đã bấm link → nối SĐT với lượt bấm, nên đặt ở máy khác trong hạn vẫn tính ("Qua link – khác máy").
//  - Ứng viên = lượt bấm trên máy này + lượt bấm đã nối với SĐT đặt hàng, còn trong hạn (mặc định 7 ngày từ lúc bấm).
//    Chọn lượt bấm SAU CÙNG (2 đối tác → người được bấm sau cùng).
//  - Đối tác của lượt đó phải đang "Đã duyệt"; không thì đơn không tính cho ai.
//  - SĐT đặt hàng trùng SĐT đối tác (hoặc cùng tài khoản) → "Tự mua", 0đ.
import { DAY_MS, normPhone } from './util.js';
import { PARTNER_STATUS } from './labels.js';

/** Lượt bấm sau cùng còn hạn khớp máy này (clickId) hoặc SĐT đặt hàng. */
export function pickClick(clicks, { clickId, phone, now, windowDays }) {
  const from = now - Number(windowDays) * DAY_MS;
  const ph = phone ? normPhone(phone) : '';
  let chosen = null;
  for (const c of clicks || []) {
    if (!c || c.at < from || c.at > now) continue;
    const match = (clickId && c.id === clickId) || (ph && c.phone && c.phone === ph);
    if (match && (!chosen || c.at > chosen.at)) chosen = c;
  }
  return chosen;
}

/** Nguồn đơn: cùng máy / khác máy / tự mua. */
export function decideSource(click, clickId, partner, order) {
  const ph = normPhone(order.phone);
  if (partner && ((partner.phone && normPhone(partner.phone) === ph) || (partner.userId && order.userId && String(partner.userId) === String(order.userId)))) return 'self';
  return clickId && click.id === clickId ? 'link' : 'other_device';
}

/**
 * @param {{clicks:object[], getPartner:(code:string)=>object|null, clickId?:string, order:{phone:string, userId?:string},
 *          now:number, config:object}} p
 * @returns {null | {click:object, partner:object, source:string}}
 */
export function attribute({ clicks, getPartner, clickId, order, now, config }) {
  if (!config.enabled) return null;
  const click = pickClick(clicks, { clickId, phone: order.phone, now, windowDays: config.windowDays });
  if (!click) return null;
  const partner = getPartner(click.partnerCode);
  if (!partner || partner.status !== PARTNER_STATUS.APPROVED) return null;
  return { click, partner, source: decideSource(click, clickId, partner, order) };
}
