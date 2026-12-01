/* Quản trị › Khuyến mãi – Hạng khách & quy tắc dùng chung, Tính thử giỏ hàng, Nhật ký. */
(() => {
  'use strict';
  const KM = window.KM, { esc, money, vnText } = KM;

  // ---------- Hạng khách & quy tắc ----------
  const SET_FIELDS = [
    { k: 'tiersEnabled', t: 'check', label: 'BẬT giảm giá theo hạng cho khách', help: 'Đang tắt theo lựa chọn của chủ shop: web chỉ tính thử, không giảm cho khách.' },
    { k: 'verifiedOnly', t: 'check', label: 'Chỉ giảm khi khách đã đăng nhập đúng số điện thoại đặt hàng' },
    { k: 'levels', t: 'rows', label: 'Các hạng (tổng chi tiêu các đơn không huỷ / hoàn)', addLabel: 'Thêm hạng', fields: [
      { k: 'label', label: 'Tên hạng' }, { k: 'min', t: 'number', label: 'Từ (đ)', min: 0, step: 100000 }, { k: 'pct', t: 'number', label: 'Giảm mọi đơn (%)', min: 0, step: 0.5 }, { k: 'key', label: 'Mã hạng' }] },
    { k: 'tierWithCoupon', t: 'check', label: 'Cho dùng ưu đãi hạng CÙNG mã giảm giá', help: 'Tắt (như shop cũ): web tự lấy mức có lợi hơn cho khách.' },
    { k: 'giftWithCoupon', t: 'check', label: 'Cho nhận quà khi dùng mã giảm tiền', help: 'Tắt (như shop cũ): dùng mã giảm tiền thì không kèm quà.' },
    { k: 'giftWithFreeship', t: 'check', label: 'Mã chỉ miễn phí ship vẫn được nhận quà' },
    { k: 'giftWithTier', t: 'check', label: 'Khách có hạng vẫn được nhận quà', help: 'Chương trình "chỉ khách chưa có hạng" vẫn chặn riêng.' },
    { k: 'multiEnabled', t: 'check', label: 'Bật "mua nhiều giảm %" theo từng sản phẩm (shop cũ: mua từ 2 giảm 3%)' },
    { k: 'multiMin', t: 'number', label: 'Mua từ (cái)', min: 2, step: 1 }, { k: 'multiPct', t: 'number', label: 'Giảm (%)', min: 0, step: 0.5 },
    { k: 'showCompareAt', t: 'check', label: 'In "giá trước giảm" do admin nhập làm giá gạch ngang', help: 'Chỉ bật khi giá đó là giá shop đã thật sự bán trước đợt giảm. Không dùng giá tự nhân.' },
  ];
  KM.tab('cai-dat', 'Hạng & quy tắc', (body) => {
    const s = KM.data.settings;
    const v = { tiersEnabled: s.tiers.enabled, verifiedOnly: s.tiers.verifiedOnly, levels: s.tiers.levels, ...s.rules, multiEnabled: s.multiBuy.enabled, multiMin: s.multiBuy.minQty, multiPct: s.multiBuy.pct, showCompareAt: s.display.showCompareAt };
    body.innerHTML = `<div class="km-card"><h2>Hạng khách & quy tắc dùng chung ưu đãi</h2>
      <p class="km-note ${s.tiers.enabled ? '' : 'km-note--ok'}">${s.tiers.enabled ? '⚠ Ưu đãi hạng ĐANG BẬT: khách đủ hạng được giảm % mọi đơn.' : 'Ưu đãi hạng đang TẮT: chỉ cấu hình và tính thử, khách chưa được giảm.'}</p>
      <form id="kmSet" novalidate>${KM.formHtml(SET_FIELDS, v)}${KM.canEdit ? '<div class="km-btns"><button class="km-btn">Lưu cài đặt</button></div>' : ''}</form></div>`;
    KM.$('#kmSet').onsubmit = async (e) => {
      e.preventDefault();
      const d = KM.collect(e.target, SET_FIELDS);
      if (d.tiersEnabled && !s.tiers.enabled && !(await KM.ask({ title: 'Bật giảm giá theo hạng?', html: '<p>Từ lúc lưu, khách đủ hạng sẽ được giảm % trên mọi đơn. Ưu đãi hạng không cộng dồn với mã (trừ khi bật ở dưới).</p>', ok: 'Bật' }))) return;
      const r = await KM.run('/settings', { tiers: { enabled: d.tiersEnabled, verifiedOnly: d.verifiedOnly, levels: d.levels },
        rules: { tierWithCoupon: d.tierWithCoupon, giftWithCoupon: d.giftWithCoupon, giftWithFreeship: d.giftWithFreeship, giftWithTier: d.giftWithTier },
        multiBuy: { enabled: d.multiEnabled, minQty: d.multiMin, pct: d.multiPct }, display: { showCompareAt: d.showCompareAt } }, 'Đã lưu cài đặt');
      if (r) KM.refresh();
    };
  });

  // ---------- Tính thử ----------
  const TRY_FIELDS = [
    { k: 'items', t: 'rows', label: 'Giỏ hàng thử', addLabel: 'Thêm sản phẩm', fields: [{ k: 'id', t: 'product', label: 'Sản phẩm' }, { k: 'v', t: 'variant', label: 'Phân loại' }, { k: 'q', t: 'number', label: 'Số lượng', min: 1, step: 1 }] },
    { k: 'coupon', label: 'Mã giảm giá' }, { k: 'at', t: 'datetime', label: 'Tính vào lúc (trống = bây giờ)' },
    { k: 'spend', t: 'number', label: 'Khách đã chi (đ) – để xem hạng', min: 0, step: 100000 }, { k: 'verified', t: 'check', label: 'Khách đã đăng nhập đúng SĐT' },
    { k: 'giftChoice', t: 'select', label: 'Khách chọn', opts: [['qua', 'Nhận quà'], ['giam', 'Giảm % thay quà (nếu có)']] },
  ];
  let lastTry = { items: [{ q: 1 }] };
  KM.tab('tinh-thu', 'Tính thử', (body) => {
    body.innerHTML = `<div class="km-card"><h2>Tính thử một giỏ hàng</h2><p class="km-note">Xem web sẽ tính đơn thế nào với các chương trình đang cài (kể cả hạng khách khi đang tắt). Không tạo đơn, không trừ lượt mã.</p>
      <form id="kmTry" novalidate>${KM.formHtml(TRY_FIELDS, lastTry)}<div class="km-btns"><button class="km-btn">Tính</button></div></form><div id="kmTryOut"></div></div>`;
    KM.$('#kmTry').onsubmit = async (e) => {
      e.preventDefault();
      const d = KM.collect(e.target, TRY_FIELDS); lastTry = d;
      const r = await KM.run('/thu', { ...d, items: d.items.filter((i) => i.id).map((i) => ({ id: Number(i.id), v: Number(i.v) || 0, q: Number(i.q) || 1 })), spend: d.spend === '' ? null : d.spend });
      if (!r) return; const q = r.result;
      KM.$('#kmTryOut').innerHTML = `<h3>Kết quả</h3>
        ${q.lines.map((l) => `<div class="km-small">${l.qty} × ${esc(l.name)}${l.variant ? ' – ' + esc(l.variant) : ''}: <b>${money(l.price)}</b>${l.strikePrice ? ` <s>${money(l.strikePrice)}</s>` : ''}${l.flash ? ' ⚡ ' + esc(l.flash.name) : ''}${l.comboQty ? ` · ${l.comboQty} cái trong combo` : ''}</div>`).join('')}
        ${q.errors.map((x) => `<p class="km-note">${esc(x)}</p>`).join('')}
        <div class="km-sum" style="margin-top:10px">${q.breakdown.map((b) => `<div class="${b.key === 'total' ? 'km-total' : ''}"><span>${esc(b.label)}</span><span>${b.key === 'shipping' && b.free ? 'Miễn phí' : (b.amount < 0 ? '−' : '') + money(Math.abs(b.amount))}</span></div>`).join('')}</div>
        ${q.couponMsg ? `<p class="km-note">Mã: ${esc(q.couponMsg)}</p>` : ''}
        ${q.gift && q.gift.qty ? `<p class="km-note km-note--ok">🎁 Tặng ${esc(q.gift.description)} – ${esc(q.gift.reason)}${q.gift.options.length > 1 ? ` (khách chọn: ${esc(q.gift.options.join(' / '))})` : ''}${q.gift.orDiscountPct ? ` · hoặc giảm ${q.gift.orDiscountPct}% (−${money(q.gift.orDiscountAmount)})` : ''}</p>` : ''}
        ${q.gift && q.gift.blockedReason ? `<p class="km-note">Không kèm quà: ${esc(q.gift.blockedReason)}</p>` : ''}
        ${q.gift && q.gift.hint ? `<p class="km-small">Gợi ý cho khách: ${esc(q.gift.hint)}</p>` : ''}
        <p class="km-small km-muted">Hạng: ${esc(q.tier.label)} (${q.tier.pct}%) · ${q.tier.enabled ? (q.tier.applied ? 'đã giảm' : 'không giảm (chưa xác thực / mã lợi hơn)') : 'ưu đãi hạng đang tắt'} · Ship tính thử: phí mặc định của gói.</p>`;
    };
  });

  // ---------- Nhật ký ----------
  KM.tab('nhat-ky', 'Nhật ký', async (body) => {
    const r = await KM.api('/log');
    body.innerHTML = `<div class="km-card"><h2>Nhật ký thay đổi</h2>${r.ok && r.list.length ? `<div class="km-tbl"><table><thead><tr><th>Lúc</th><th>Ai</th><th>Việc</th><th>Chi tiết</th></tr></thead><tbody>
      ${r.list.map((x) => `<tr><td>${esc(vnText(x.at))}</td><td>${esc(x.by)}</td><td>${esc(x.action)}</td><td>${esc(x.detail)}</td></tr>`).join('')}</tbody></table></div>` : KM.empty('Chưa có thay đổi nào')}</div>`;
  });
})();
