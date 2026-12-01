// CHAT VỚI SHOP – nghiệp vụ (khách, quản trị, phần mềm chat ngoài). Luật thuần nằm ở chat.js.
import { FROM, hoursText } from './config.js';
import { HttpError, cut, inWorkingHours, normPhone, phoneOk, phoneInText, maskPhone } from './util.js';
import { newConversationId, conversationIdOk, isFreshStart, autoGreeting, conversationPatch, publicMessage, conversationRow, cleanPage, describeAttach } from './chat.js';

/** @param {import('./service.js').Ctx} c */
export function chatService(c) {
  const { store, cfg, hooks, now, limiter, notifier } = c;

  /** Khách chỉ đọc được cuộc chat của mình: biết mã cuộc chat, và nếu cuộc chat đã gắn tài khoản thì phải đúng tài khoản đó. */
  const canAccess = (conv, user) => conv.userId == null || (user && user.id != null && String(user.id) === String(conv.userId));

  /** Tìm (hoặc tạo) cuộc chat cho người đang hỏi. create=false: không tạo mới. */
  async function openConversation(user, s, { create = true, page = '', name = '', phone = '' } = {}) {
    let conv = conversationIdOk(s) ? await store.getConversation(s) : null;
    if (conv && !canAccess(conv, user)) conv = null;   // phiên của người khác (máy dùng chung, đã đăng xuất) → coi như không có
    if (!conv && user && user.id != null) conv = await store.findConversationByUser(String(user.id));
    if (!conv && !create) return null;
    const t = now();
    if (!conv) {
      conv = { id: newConversationId(), userId: user && user.id != null ? String(user.id) : null, name: '', phone: '', page: '',
        createdAt: t, lastAt: t, msgCount: 0, unreadShop: 0, unreadCustomer: 0, lastText: '', lastFrom: '', customerReadId: 0 };
      await store.insertConversation(conv);
    }
    const patch = {};
    if (user && user.id != null && conv.userId == null) patch.userId = String(user.id);   // khách đăng nhập giữa chừng → gắn tài khoản
    const nm = cut((user && user.name) || name, 60); if (nm && nm !== conv.name) patch.name = nm;
    const ph = normPhone((user && user.phone) || phone); if (phoneOk(ph) && ph !== conv.phone) patch.phone = ph;
    const pg = cleanPage(page); if (pg && pg !== conv.page) patch.page = pg;
    if (Object.keys(patch).length) { await store.updateConversation(conv.id, patch); conv = { ...conv, ...patch }; }
    return conv;
  }

  async function addMessage(conv, msg) {
    const m = await store.insertMessage({ convId: conv.id, at: now(), ...msg });
    const patch = conversationPatch(conv, m);
    await store.updateConversation(conv.id, patch); Object.assign(conv, patch);
    return m;
  }

  /** Đính kèm khách gửi. Ảnh/video: mã tệp của chính cuộc chat. Sản phẩm: lấy từ danh mục. Đơn: phải là đơn của tài khoản đang đăng nhập. */
  async function resolveAttach(a, conv, user, { staff = false } = {}) {
    if (!a || typeof a !== 'object') return null;
    if (a.type === 'image' || a.type === 'video') {
      if (staff) return null;
      const u = await store.getUpload(String(a.uploadId || ''));
      return u && u.owner === 'c:' + conv.id && u.purpose === 'chat' ? { type: u.kind, url: u.url } : null;
    }
    if (a.type === 'product') {
      const p = await c.productById(String(a.id || ''));
      return p ? { type: 'product', id: String(p.id), name: p.name, price: Number(p.price) || 0, image: p.image || '', url: c.productUrl(p), invite: staff && !!a.invite } : null;
    }
    if (a.type === 'order' && !staff && user && typeof hooks.listMyOrders === 'function') {
      const o = (await hooks.listMyOrders(user) || []).find((x) => String(x.code) === String(a.code || ''));
      return o ? { type: 'order', code: String(o.code), total: Number(o.total) || 0, status: cut(o.status, 40), date: cut(o.date, 20), summary: cut(o.summary, 200) } : null;
    }
    return null;
  }

  return {
    canAccess,
    /** Lấy mã cuộc chat trước khi gửi ảnh (tạo mới nếu chưa có). */
    async start(user, { s, page } = {}, { ip = '' } = {}) {
      if (!limiter.hit('chs:' + ip, cfg.chat.perIp10m, 600e3)) return { ok: false, msg: 'Bạn thao tác nhanh quá, chờ một chút nhé' };
      const conv = await openConversation(user, s, { page });
      return { ok: true, s: conv.id };
    },

    /** Khách gửi tin. body: { s?, text?, attach?, topic?, page?, name?, phone? } */
    async send(user, body = {}, { ip = '' } = {}) {
      const text = cut(body.text, cfg.chat.maxChars);
      const topic = cfg.chat.quickTopics.find((q) => q[0] === body.topic && q[2] !== '#don');
      const msgText = topic ? topic[2] : text;
      if (!msgText && !body.attach) return { ok: false, msg: 'Bạn nhập nội dung nhé' };
      if (!limiter.hit('chi:' + ip, cfg.chat.perIp10m, 600e3)) return { ok: false, msg: 'Bạn gửi nhanh quá, chờ một chút rồi gửi tiếp nhé' };
      return store.withLock(async () => {
        const conv = await openConversation(user, body.s, { page: body.page, name: body.name, phone: body.phone });
        if (!limiter.hit('chc:' + conv.id, cfg.chat.perSession10m, 600e3)) return { ok: false, s: conv.id, msg: 'Bạn gửi nhanh quá, chờ một chút rồi gửi tiếp nhé' };
        const attach = await resolveAttach(body.attach, conv, user);
        if (!msgText && !attach) return { ok: false, s: conv.id, msg: 'Tệp hoặc sản phẩm không hợp lệ' };
        const t = now(); const fresh = isFreshStart(conv, t, cfg.chat.gapMinutes);
        const out = [await addMessage(conv, { from: FROM.CUSTOMER, text: msgText, attach })];
        if (topic && topic[3]) out.push(await addMessage(conv, { from: FROM.AUTO, text: topic[3] }));
        const greet = autoGreeting({ fresh, topicReply: !!(topic && topic[3]), inHours: inWorkingHours(t, cfg.hours), cfg, hoursLabel: hoursText(cfg) });
        if (greet) out.push(await addMessage(conv, { from: FROM.SYSTEM, text: greet }));
        // Khách gõ SĐT trong tin → ghi lại cho nhân viên gọi (HCK)
        const ph = phoneInText(msgText);
        if (ph && !conv.phone) { await store.updateConversation(conv.id, { phone: ph }); conv.phone = ph; }
        if (ph) await store.addLog({ at: t, area: 'chat', actor: ph, action: 'Khách để lại số trong chat: ' + msgText.slice(0, 200) });
        // Tin của khách mà nhân viên đang thấy ngay trong khung thì không cần "chưa đọc" của khách cho tin hệ thống
        await store.updateConversation(conv.id, { unreadCustomer: 0, customerReadId: out[out.length - 1].id }); conv.unreadCustomer = 0;
        if (fresh) {
          notifier.shop({ kind: 'chat', title: `Khách chat trên web${conv.name ? ' – ' + conv.name : ''}${conv.phone ? ' (' + conv.phone + ')' : ''}`,
            text: ((msgText ? msgText + ' ' : '') + describeAttach(attach)).slice(0, 300), link: c.adminLink('/admin/chat#' + conv.id) }).catch(() => {});
        }
        notifier.chatWebhook({ event: 'new_message', conversation: conversationRow(conv), message: publicMessage(out[0]) }).catch(() => {});
        return { ok: true, s: conv.id, messages: out.map(publicMessage) };
      });
    },

    /** Khách đọc tin mới (sau mã tin `after`). Không có cuộc chat thì trả rỗng (không tạo mới). */
    async poll(user, { s, after = 0 } = {}) {
      const conv = await openConversation(user, s, { create: false });
      const inHours = inWorkingHours(now(), cfg.hours);
      if (!conv) return { ok: true, s: '', messages: [], unread: 0, inHours, reset: !!s };
      const list = await store.listMessages(conv.id, { afterId: Number(after) || 0, limit: 200 });
      return { ok: true, s: conv.id, messages: list.map(publicMessage), unread: conv.unreadCustomer || 0, inHours, reset: !!s && s !== conv.id };
    },

    /** Khách mở khung chat → đã đọc tới tin `upTo`. */
    async read(user, { s, upTo } = {}) {
      const conv = await openConversation(user, s, { create: false });
      if (!conv) return { ok: true };
      const id = Math.max(Number(conv.customerReadId) || 0, Number(upTo) || 0);
      await store.updateConversation(conv.id, { customerReadId: id, unreadCustomer: 0 });
      return { ok: true };
    },

    /** Đơn của khách đang đăng nhập (để gửi vào chat). Cần hook listMyOrders. */
    async myOrders(user) {
      if (!user) throw new HttpError(401, 'Bạn đăng nhập để xem đơn đã đặt nhé');
      if (typeof hooks.listMyOrders !== 'function') return { ok: true, list: [] };
      const list = (await hooks.listMyOrders(user) || []).slice(0, 20).map((o) => ({ code: String(o.code), total: Number(o.total) || 0, status: cut(o.status, 40), date: cut(o.date, 20), summary: cut(o.summary, 200) }));
      return { ok: true, list };
    },

    // ----- Quản trị / phần mềm chat ngoài -----
    async adminList() {
      const list = (await store.listConversations({ limit: 200 })).filter((x) => x.msgCount > 0).map(conversationRow);
      return { ok: true, list, totalUnread: list.reduce((s, x) => s + x.unread, 0) };
    },
    /** Mở cuộc chat: trả tin (sau `after`) và đánh dấu shop đã đọc. */
    async adminOpen(id, { after = 0 } = {}) {
      const conv = conversationIdOk(id) ? await store.getConversation(id) : null;
      if (!conv) return { ok: false, msg: 'Không thấy cuộc chat' };
      const list = await store.listMessages(conv.id, { afterId: Number(after) || 0, limit: 500 });
      if (conv.unreadShop) await store.updateConversation(conv.id, { unreadShop: 0 });
      return { ok: true, conversation: { ...conversationRow(conv), unread: 0, phoneMasked: maskPhone(conv.phone) }, messages: list.map(publicMessage) };
    },
    /** Nhân viên trả lời: chữ và/hoặc sản phẩm (invite=true → khách thấy nút "Đặt hàng ngay"). */
    async adminReply(id, { text, attach } = {}, actor = 'Nhân viên') {
      const conv = conversationIdOk(id) ? await store.getConversation(id) : null;
      if (!conv) return { ok: false, msg: 'Không thấy cuộc chat' };
      const t = cut(text, cfg.chat.staffMaxChars);
      const a = await resolveAttach(attach, conv, null, { staff: true });
      if (!t && !a) return { ok: false, msg: 'Chưa có nội dung' };
      const m = await store.withLock(() => addMessage(conv, { from: FROM.SHOP, text: t, attach: a, staff: cut(actor, 40) }));
      return { ok: true, message: publicMessage(m) };
    },
  };
}
