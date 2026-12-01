// ĐÁNH GIÁ SẢN PHẨM – nghiệp vụ (dùng store + hook). Luật thuần nằm ở reviews.js.
import { REVIEW_STATUS } from './config.js';
import { HttpError, cut, randomId } from './util.js';
import { validateReview, publicName, decideStatus, sortPublic, summarize, publicReview, productIdOk, productJsonLd } from './reviews.js';

/** @param {import('./service.js').Ctx} c */
export function reviewService(c) {
  const { store, cfg, hooks, now, limiter, notifier } = c;

  /** Ảnh đính kèm: chỉ nhận mã ảnh mà CHÍNH người này vừa tải lên (không nhận URL tuỳ ý). */
  async function resolvePhotos(ids, ownerKey) {
    const out = [];
    for (const id of (Array.isArray(ids) ? ids : []).slice(0, 12)) {
      if (out.length >= cfg.review.maxPhotos) break;
      const u = await store.getUpload(String(id));
      if (u && u.owner === ownerKey && u.purpose === 'review' && u.kind === 'image') out.push({ id: u.id, url: u.url });
    }
    return out;
  }

  return {
    /** Trang sản phẩm: điểm, đếm sao, danh sách đang hiện, và bài của chính khách (kể cả đang chờ). */
    async forProduct(productId, user) {
      if (!productIdOk(productId)) return { ok: false, msg: 'Thiếu mã sản phẩm' };
      const approved = await store.listReviews({ productId: String(productId), status: REVIEW_STATUS.APPROVED });
      const s = summarize(approved);
      let mine = null;
      if (user && user.id != null) {
        const m = await store.findReview({ productId: String(productId), userId: String(user.id) });
        if (m) mine = { ...publicReview(m), status: m.status, photoItems: (m.photos || []).map((p) => ({ id: p.id, url: p.url })) };
      }
      return { ok: true, ...s, loggedIn: !!(user && user.id != null), list: sortPublic(approved).slice(0, 100).map(publicReview), mine };
    },

    /** Điểm cho nhiều sản phẩm một lúc (thẻ sản phẩm ở trang danh mục) – HCK apiDgTomTat. */
    async summary(ids) {
      const map = {};
      for (const id of [...new Set(ids)].filter(productIdOk).slice(0, 100)) {
        const s = summarize(await store.listReviews({ productId: id, status: REVIEW_STATUS.APPROVED }));
        if (s.count) map[id] = { count: s.count, avg: s.avg };
      }
      return { ok: true, map };
    },

    /** Dữ liệu cho máy chủ Polome render sẵn khối đánh giá + JSON-LD (tốt cho SEO). */
    async blockData(product) {
      const id = String(product?.id ?? '');
      if (!productIdOk(id)) return { summary: { count: 0, avg: 0, hist: [0, 0, 0, 0, 0] }, list: [], jsonLd: null };
      const approved = await store.listReviews({ productId: id, status: REVIEW_STATUS.APPROVED });
      return { summary: summarize(approved), list: sortPublic(approved).slice(0, 20).map(publicReview), jsonLd: productJsonLd(product, approved) };
    },

    /** Khách gửi / sửa đánh giá. Mỗi khách 1 bài / sản phẩm (gửi lại = sửa), như HCK. */
    async submit(user, body) {
      if (!user || user.id == null) throw new HttpError(401, 'Bạn đăng nhập để gửi đánh giá nhé');
      if (user.blocked) return { ok: false, msg: 'Tài khoản đang bị khoá' };
      const v = validateReview(body, cfg); if (!v.ok) return v;
      const { productId, stars, text } = v.value;
      const product = await c.productById(productId);
      if (c.hasCatalog() && !product) return { ok: false, msg: 'Không thấy sản phẩm này' };
      if (!limiter.hit('rv:' + user.id, cfg.review.perUserPerHour, 3600e3)) return { ok: false, msg: 'Bạn gửi nhiều quá, thử lại sau ít phút nhé' };
      const ownerKey = 'u:' + user.id;
      const photos = await resolvePhotos(body.photos, ownerKey);
      let verified = false;
      if (typeof hooks.hasPurchased === 'function') {
        try { verified = !!(await hooks.hasPurchased({ user, productId })); } catch (e) { console.error('[cskh] hasPurchased', e && e.message); }
      }
      const displayName = v.value.name || publicName(user.name, user.phone, cfg.review.namePrefix);
      const status = decideStatus({ verified, autoApproveVerified: cfg.review.autoApproveVerified });
      const t = now();
      const r = await store.withLock(async () => {
        const old = await store.findReview({ productId, userId: String(user.id) });
        const rec = { productId, productName: product?.name || cut(body.productName, 160), userId: String(user.id), phone: String(user.phone || ''),
          displayName, stars, text, photos, verified, status, updatedAt: t };
        if (old) { await store.updateReview(old.id, rec); return { ...old, ...rec, edited: true }; }   // giữ câu trả lời cũ của shop (HCK)
        const fresh = { id: randomId('rv', 8), createdAt: t, reply: '', replyAt: null, ...rec };
        await store.insertReview(fresh); return fresh;
      });
      await store.addLog({ at: t, area: 'review', actor: user.phone || String(user.id), action: `${r.edited ? 'Sửa' : 'Viết'} đánh giá ${stars}★ cho ${r.productName || productId}${verified ? ' (đã mua)' : ' (chờ duyệt)'}` });
      notifier.shop({ kind: 'review', title: `Đánh giá ${stars}★ – ${r.productName || productId}`,
        text: `${displayName} (${user.phone || 'không SĐT'})${verified ? ' · đã mua' : ' · CHỜ DUYỆT'}\n${text.slice(0, 300)}${photos.length ? `\n[${photos.length} ảnh]` : ''}`,
        link: c.adminLink('/admin/danh-gia') }).catch(() => {});
      return { ok: true, status, verified, review: { ...publicReview(r), status },
        msg: status === REVIEW_STATUS.APPROVED ? 'Cảm ơn bạn đã đánh giá! Đánh giá đã hiện trên trang sản phẩm.' : 'Cảm ơn bạn! Đánh giá sẽ hiện sau khi shop xem qua (thường trong ngày).' };
    },

    // ----- Quản trị -----
    async adminList({ status = '' } = {}) {
      const all = await store.listReviews({});
      const counts = { all: all.length, pending: 0, approved: 0, hidden: 0 };
      all.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; });
      const list = all.filter((r) => !status || status === 'all' || r.status === status).sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt)).slice(0, 500)
        .map((r) => ({ ...publicReview(r), productId: r.productId, productName: r.productName || '', phone: r.phone, status: r.status }));
      return { ok: true, counts, list };
    },

    /** action: approve | hide | pending; reply: chuỗi (rỗng = xoá câu trả lời). */
    async adminAction(id, { action, reply } = {}, actor = 'quản trị') {
      const map = { approve: REVIEW_STATUS.APPROVED, hide: REVIEW_STATUS.HIDDEN, pending: REVIEW_STATUS.PENDING };
      if (action && !map[action]) return { ok: false, msg: 'Thao tác không hợp lệ' };
      if (!action && reply == null) return { ok: false, msg: 'Chưa có thay đổi' };
      const t = now();
      const r = await store.withLock(async () => {
        const old = await store.getReview(String(id)); if (!old) return null;
        const patch = {};
        if (action) patch.status = map[action];
        if (reply != null) { patch.reply = cut(reply, cfg.review.replyMaxChars); patch.replyAt = patch.reply ? t : null; patch.replyBy = patch.reply ? actor : ''; }
        await store.updateReview(old.id, patch); return { ...old, ...patch };
      });
      if (!r) return { ok: false, msg: 'Không thấy đánh giá' };
      await store.addLog({ at: t, area: 'review', actor, action: `${action ? 'Đặt trạng thái ' + map[action] : ''}${reply != null ? ' Trả lời' : ''} đánh giá ${r.id}`.trim() });
      return { ok: true, review: { ...publicReview(r), productId: r.productId, productName: r.productName || '', phone: r.phone, status: r.status } };
    },
  };
}
