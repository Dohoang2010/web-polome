// "GỌI LẠI CHO TÔI" – nghiệp vụ. Luật thuần nằm ở callback.js.
import { CALLBACK_STATUS_LABEL, CALLBACK_STATUS } from './config.js';
import { MIN_MS, randomId, cut } from './util.js';
import { validateCallback, statusOk, isOpen, callbackRow, noteClean } from './callback.js';

/** @param {import('./service.js').Ctx} c */
export function callbackService(c) {
  const { store, cfg, now, limiter, notifier } = c;
  const busyMsg = () => 'Hệ thống đang bận, bạn thử lại sau ít phút' + (cfg.hotline ? ` hoặc gọi hotline ${cfg.hotline}` : '') + ' nhé';

  return {
    /** Khách để lại SĐT. Giới hạn số lần như HCK (8/số/10 phút, 150/10 phút toàn shop) + theo máy. Gửi trùng khi yêu cầu cũ còn mở → không tạo thêm. */
    async request(user, body = {}, { ip = '' } = {}) {
      const v = validateCallback(body); if (!v.ok) return v;
      const { phone, productId, page } = v.value; const t = now();
      if (!limiter.hit('cbi:' + ip, cfg.callback.perIp10m, 600e3) || !limiter.hit('cbp:' + phone, cfg.callback.perPhone10m, 600e3)) return { ok: false, code: 'RATE_LIMITED', msg: busyMsg() };
      if (!limiter.hit('cbg', cfg.callback.global10m, 600e3)) {
        notifier.shop({ kind: 'callback', title: 'Cảnh báo: quá nhiều yêu cầu gọi lại', text: `Hơn ${cfg.callback.global10m} yêu cầu trong 10 phút (có thể bot gửi rác). Yêu cầu vượt giới hạn đã bị chặn.` }).catch(() => {});
        return { ok: false, code: 'RATE_LIMITED', msg: busyMsg() };
      }
      const product = productId ? await c.productById(productId) : null;
      const r = await store.withLock(async () => {
        const open = (await store.listCallbacks({ phone })).find((x) => isOpen(x) && t - x.createdAt < cfg.callback.dedupeMinutes * MIN_MS);
        if (open) {
          const patch = { repeat: (open.repeat || 0) + 1, updatedAt: t };
          if (product && !open.productId) { patch.productId = String(product.id); patch.productName = product.name; }
          await store.updateCallback(open.id, patch); return { ...open, ...patch, duplicate: true };
        }
        const rec = { id: randomId('cb', 8), phone, productId: product ? String(product.id) : '', productName: product ? product.name : '', page,
          userId: user && user.id != null ? String(user.id) : null, status: 'new', note: '', createdAt: t, updatedAt: t,
          consentVersion: cfg.callback.consentVersion, consentAt: t, repeat: 0 };
        await store.insertCallback(rec); return rec;
      });
      if (!r.duplicate) {
        await store.addLog({ at: t, area: 'callback', actor: phone, action: 'Yêu cầu gọi lại' + (r.productName ? ' – ' + r.productName : '') });
        notifier.shop({ kind: 'callback', title: `Yêu cầu gọi lại: ${phone}`,
          text: [r.productName ? `Sản phẩm: ${r.productName}` : '', r.page ? `Trang: ${r.page}` : ''].filter(Boolean).join('\n') || 'Khách để lại số, chưa chọn sản phẩm',
          link: c.adminLink('/admin/goi-lai') }).catch(() => {});
      }
      return { ok: true, duplicate: !!r.duplicate, msg: `Đã nhận yêu cầu! Shop sẽ gọi số ${phone} trong giờ làm việc (${cfg.hours.open}:00 – ${cfg.hours.close}:00); ngoài giờ sẽ gọi vào sáng hôm sau.` };
    },

    async adminList({ status = '' } = {}) {
      const all = await store.listCallbacks({});
      const counts = { all: all.length }; CALLBACK_STATUS.forEach((s) => { counts[s] = 0; });
      all.forEach((x) => { counts[x.status] = (counts[x.status] || 0) + 1; });
      const list = all.filter((x) => !status || status === 'all' || x.status === status).sort((a, b) => b.createdAt - a.createdAt).slice(0, 500).map(callbackRow);
      return { ok: true, counts, labels: CALLBACK_STATUS_LABEL, list };
    },

    async adminUpdate(id, { status, note } = {}, actor = 'quản trị') {
      if (status != null && !statusOk(status)) return { ok: false, msg: 'Trạng thái không hợp lệ' };
      if (status == null && note == null) return { ok: false, msg: 'Chưa có thay đổi' };
      const t = now();
      const r = await store.withLock(async () => {
        const old = await store.getCallback(String(id)); if (!old) return null;
        const patch = { updatedAt: t, handledBy: cut(actor, 40) };
        if (status != null) patch.status = String(status);
        if (note != null) patch.note = noteClean(note);
        await store.updateCallback(old.id, patch); return { ...old, ...patch };
      });
      if (!r) return { ok: false, msg: 'Không thấy yêu cầu' };
      await store.addLog({ at: t, area: 'callback', actor, action: `Gọi lại ${r.phone}: ${CALLBACK_STATUS_LABEL[r.status]}${note != null ? ' (ghi chú)' : ''}` });
      return { ok: true, item: callbackRow(r) };
    },
  };
}
