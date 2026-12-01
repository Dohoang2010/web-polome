// LUẬT ĐÁNH GIÁ SẢN PHẨM – hàm thuần, không đọc/ghi gì (chuyển từ HCK tools/apps-script.gs: apiDgGui, apiDgDs, dgTenAn_).
import { REVIEW_STATUS } from './config.js';
import { cut, maskPhone } from './util.js';

/** Mã sản phẩm hợp lệ (HCK: /^[\w-]{1,60}$/). */
export const productIdOk = (id) => /^[\w-]{1,60}$/.test(String(id ?? ''));

/**
 * Kiểm tra dữ liệu khách gửi. Trả { ok, msg } hoặc { ok:true, value:{productId, stars, text, name} }.
 * HCK: 1–5 sao, nội dung ít nhất 10 ký tự, tối đa 1500; tên hiển thị tối đa 40.
 */
export function validateReview(body, cfg) {
  const productId = String(body?.productId ?? '').trim();
  if (!productIdOk(productId)) return { ok: false, msg: 'Sản phẩm không hợp lệ' };
  const stars = Math.round(Number(body?.stars) || 0);
  if (stars < 1 || stars > 5) return { ok: false, msg: 'Bạn chọn số sao (1–5) nhé' };
  const text = cut(body?.text, cfg.review.maxChars);
  if (text.length < cfg.review.minChars) return { ok: false, msg: `Bạn viết thêm vài dòng cảm nhận (ít nhất ${cfg.review.minChars} ký tự) nhé` };
  return { ok: true, value: { productId, stars, text, name: cut(body?.name, 40) } };
}

/**
 * Tên hiện công khai (HCK dgTenAn_): có tên → lấy tên gọi (chữ cuối), có tiền tố tuỳ chọn ("Mẹ Hà");
 * không có tên → "Khách 090••••567". Không bao giờ hiện SĐT đầy đủ.
 */
export function publicName(fullName, phone, prefix = '') {
  const t = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (t.length) { const given = t.length > 1 ? t[t.length - 1] : t[0]; return (prefix ? prefix + ' ' : '') + given; }
  return 'Khách ' + maskPhone(phone);
}

/**
 * Trạng thái khi khách gửi / sửa đánh giá (HCK apiDgGui):
 * - đã mua (hook đơn hàng xác nhận) và bật tự duyệt → hiện ngay;
 * - còn lại → chờ duyệt (kể cả bài đã bị ẩn mà khách sửa lại).
 */
export function decideStatus({ verified, autoApproveVerified }) {
  return verified && autoApproveVerified ? REVIEW_STATUS.APPROVED : REVIEW_STATUS.PENDING;
}

/** Thứ tự hiện công khai (HCK): đã mua trước, có ảnh trước, mới trước. */
export function sortPublic(list) {
  return [...list].sort((a, b) => (Number(!!b.verified) - Number(!!a.verified))
    || ((b.photos?.length || 0) - (a.photos?.length || 0)) || (b.createdAt - a.createdAt));
}

/** Điểm trung bình (1 chữ số thập phân) + đếm theo số sao, CHỈ từ bài đang hiện. */
export function summarize(list) {
  const hist = [0, 0, 0, 0, 0]; let sum = 0, count = 0;
  for (const r of list) {
    if (r.status !== REVIEW_STATUS.APPROVED) continue;
    const s = Number(r.stars); if (!(s >= 1 && s <= 5)) continue;
    hist[s - 1]++; sum += s; count++;
  }
  return { count, avg: count ? Math.round((sum / count) * 10) / 10 : 0, hist };
}

/** Bản công khai của 1 đánh giá (không SĐT, không mã người dùng). */
export function publicReview(r) {
  return { id: r.id, name: r.displayName, stars: r.stars, text: r.text, photos: (r.photos || []).map((p) => p.url),
    verified: !!r.verified, createdAt: r.createdAt, updatedAt: r.updatedAt || r.createdAt,
    reply: r.reply || '', replyAt: r.replyAt || null };
}

/**
 * Dữ liệu có cấu trúc cho Google (schema.org). Chỉ tạo khi có ít nhất 1 đánh giá THẬT đang hiện.
 * Trả null khi chưa có → không được tự thêm điểm giả.
 * @param {{name:string, id?:string|number, url?:string, image?:string}} product
 * @param {Array} approved danh sách đánh giá đang hiện (đã lọc)
 */
export function aggregateRating(approved) {
  const s = summarize(approved);
  if (!s.count) return null;
  return { '@type': 'AggregateRating', ratingValue: s.avg, reviewCount: s.count, bestRating: 5, worstRating: 1 };
}
export function productJsonLd(product, approved) {
  const agg = aggregateRating(approved);
  if (!agg || !product?.name) return null;
  const top = sortPublic(approved.filter((r) => r.status === REVIEW_STATUS.APPROVED)).slice(0, 5);
  const ld = { '@context': 'https://schema.org', '@type': 'Product', name: product.name, aggregateRating: agg,
    review: top.map((r) => ({ '@type': 'Review', author: { '@type': 'Person', name: r.displayName },
      datePublished: new Date(r.createdAt).toISOString().slice(0, 10), reviewBody: String(r.text).slice(0, 500),
      reviewRating: { '@type': 'Rating', ratingValue: r.stars, bestRating: 5, worstRating: 1 } })) };
  if (product.id != null) ld.sku = String(product.id);
  if (product.url) ld.url = product.url;
  if (product.image) ld.image = product.image;
  return ld;
}

/** Nhúng JSON vào <script type="application/ld+json"> an toàn (không để chuỗi "</script>" thoát ra). */
export const jsonForScript = (obj) => JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
