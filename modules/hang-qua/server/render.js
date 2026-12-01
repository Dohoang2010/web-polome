// HTML các khối khách thấy (thuần, mọi chữ đều esc). Máy chủ render 1 lần, trình duyệt chỉ chèn vào (public/hang-qua.js),
// nên trang render phía máy chủ của Polome cũng in được trực tiếp (accountBlockHtml / cartBoxHtml).
import { esc, money } from './util.js';

const pct = (l) => (l.pct ? `giảm ${l.pct}%` : '—');

/** Bậc hạng (HCK tier-ladder). */
function ladderHtml(ladder) {
  return `<ol class="hq-ladder">${ladder.map((l) => `<li class="${l.current ? 'is-on' : ''} ${l.reached ? 'is-done' : ''}"><b>${esc(l.label)}</b><small>${l.min ? 'từ ' + money(l.min) : 'khởi đầu'}</small><em>${pct(l)}</em></li>`).join('')}</ol>`;
}

/**
 * Khối "Hạng của bạn" ở /tai-khoan (HCK account.html thangHang + theThanhVien).
 * @param {object} v kết quả service.myTier(user)
 */
export function renderTierBlock(v) {
  if (!v || !v.show) return '';
  const head = '<h2 class="hq-h">Hạng của bạn</h2>';
  if (!v.loggedIn) {
    return `<section class="hq-card" aria-labelledby="hq-hang-h">${head.replace('<h2', '<h2 id="hq-hang-h"')}<p>Hạng xét theo tổng tiền bạn đã mua tại shop (không tính đơn huỷ / hoàn). Ưu đãi hạng tự trừ vào đơn khi bạn đăng nhập đúng số điện thoại đặt hàng.</p>${ladderHtml(v.ladder)}<a class="hq-btn" href="${esc(v.loginUrl)}">Đăng nhập xem hạng</a></section>`;
  }
  if (!v.verified) {
    const msg = v.reason === 'otp' ? 'Xác thực số điện thoại bằng mã OTP để xem hạng và nhận ưu đãi hạng.' : 'Tài khoản chưa có số điện thoại hợp lệ để xét hạng.';
    return `<section class="hq-card" aria-labelledby="hq-hang-h"><h2 class="hq-h" id="hq-hang-h">Hạng của bạn</h2><p>${esc(msg)}</p>${ladderHtml(v.ladder)}${v.otpUrl ? `<a class="hq-btn" href="${esc(v.otpUrl)}">Xác thực số điện thoại</a>` : ''}</section>`;
  }
  const p = v.progress, cur = p.current;
  const loi = p.next ? `Mua thêm <b>${money(p.need)}</b> để lên hạng <b>${esc(p.next.label)}</b> – giảm <b>${p.next.pct}%</b> mọi đơn.`
    : `Bạn đang ở hạng cao nhất${cur.pct ? ` – giảm <b>${cur.pct}%</b> mọi đơn` : ''}. Cảm ơn bạn!`;
  const uuDai = !v.enabled ? '<p class="hq-muted">Shop chưa bật giảm giá theo hạng. Tổng chi tiêu vẫn được ghi nhận để xét hạng.</p>'
    : cur.pct ? `<p class="hq-tag">Ưu đãi hạng ${esc(cur.label)}: −${cur.pct}% mọi đơn, tự áp dụng, không cần nhập mã. Không cộng dồn với mã giảm giá: web tự giữ mức có lợi hơn.</p>` : '';
  return `<section class="hq-card" aria-labelledby="hq-hang-h"><h2 class="hq-h" id="hq-hang-h">Hạng của bạn</h2>
<div class="hq-row"><div><span class="hq-muted">Tổng đã chi tiêu</span><b class="hq-sum">${money(p.spend)}</b></div><span class="hq-badge">${esc(cur.label)}</span></div>
<div class="hq-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.percent}" aria-label="Tiến độ lên hạng"><i style="width:${p.percent}%"></i></div>
<p>${loi}</p>${uuDai}${ladderHtml(p.ladder)}<p class="hq-muted">Tính trên ${v.count} đơn, không tính đơn huỷ / hoàn. Số liệu cập nhật sau vài phút.</p></section>`;
}

/**
 * Khối giỏ hàng / thanh toán: dòng giải thích hạng – mã + quà tặng có chọn vị (HCK giftBox).
 * @param {{ note: {kind,text}|null, gift: ReturnType<import('./gift-view.js').giftView> }} v
 */
export function renderCartBox(v) {
  if (!v) return '';
  const out = [];
  if (v.note) out.push(`<p class="hq-note hq-note--${esc(v.note.kind)}">${esc(v.note.text)}</p>`);
  const g = v.gift;
  if (g && g.state === 'blocked') out.push(`<div class="hq-gift hq-gift--off"><b>Quà tặng</b><p>${esc(g.blockedReason)}</p></div>`);
  if (g && g.state === 'hint') out.push(`<div class="hq-gift hq-gift--hint"><b>${esc(g.title)}</b><p>${esc(g.hint)}</p></div>`);
  if (g && g.state === 'gift') {
    const giam = g.choice === 'giam';
    const chon = g.orDiscountPct && g.orDiscountAmount ? `<fieldset class="hq-chips"><legend>Nhận quà hay giảm tiền</legend>
<label class="hq-chip"><input type="radio" name="hq-qua-giam" value="qua" ${giam ? '' : 'checked'}> Nhận quà</label>
<label class="hq-chip"><input type="radio" name="hq-qua-giam" value="giam" ${giam ? 'checked' : ''}> Giảm ${g.orDiscountPct}% (−${money(g.orDiscountAmount)})</label></fieldset>` : '';
    const vi = g.items.filter((x, i) => x.options.length > 1 && !(i === 0 && giam)).map((x) => `<fieldset class="hq-chips"><legend>Chọn vị cho ${esc(x.qty + ' ' + x.name)}</legend>${x.options.map((o) =>
      `<label class="hq-chip"><input type="radio" name="hq-vi" data-ct="${esc(x.programmeId)}" value="${esc(o)}" ${o === x.chosen ? 'checked' : ''}> ${esc(o)}</label>`).join('')}</fieldset>`).join('');
    out.push(`<div class="hq-gift"><b>${esc(giam ? `Đơn này chọn giảm ${g.orDiscountPct}% thay quà` : g.title)}</b>${g.reason ? `<p class="hq-muted">${esc(g.reason)}</p>` : ''}${chon}${vi}
${g.text ? `<p class="hq-gift-text">Quà đi kèm đơn: <b>${esc(g.text)}</b></p>` : ''}${g.hint ? `<p class="hq-muted">${esc(g.hint)}</p>` : ''}</div>`);
  }
  return out.length ? `<div class="hq-box" aria-live="polite">${out.join('')}</div>` : '';
}
