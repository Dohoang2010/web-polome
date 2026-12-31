// CẤU HÌNH, NHÃN VÀ BIẾN MÔI TRƯỜNG.
// Số liệu mặc định lấy theo shop cũ (Hương Chất Kids, HCK) để chủ shop quen tay. Mỗi số có ghi nguồn.

/** Quyền quản trị. Mặc định ai là admin cũng có cả 3 quyền (hooks.can không có thì dùng isAdmin). */
export const PERMS = { REVIEW: 'cskh.review', CHAT: 'cskh.chat', CALLBACK: 'cskh.callback' };

export const REVIEW_STATUS = { PENDING: 'pending', APPROVED: 'approved', HIDDEN: 'hidden' };
export const REVIEW_STATUS_LABEL = { pending: 'Chờ duyệt', approved: 'Đang hiện', hidden: 'Đã ẩn' };

export const CALLBACK_STATUS = ['new', 'called', 'no_answer', 'done', 'spam'];
export const CALLBACK_STATUS_LABEL = { new: 'Mới', called: 'Đã gọi', no_answer: 'Không nghe máy', done: 'Xong', spam: 'Rác / gửi nhầm' };

/** Người gửi tin chat. */
export const FROM = { CUSTOMER: 'customer', SHOP: 'shop', AUTO: 'auto', SYSTEM: 'system' };

export const DEFAULT_CONFIG = {
  shopName: 'Polome',
  hotline: '',          // vd '0900 000 000' – chủ shop điền (không bí mật)
  zaloLink: '',         // vd 'https://zalo.me/0900000000' (không bí mật)
  notifyEmail: '',      // email nhận báo tin mới (không bí mật)
  siteUrl: '',          // gốc web, vd 'https://polome.vn' – dùng cho link trong tin báo
  hours: { open: 8, close: 22 },   // HCK: giờ tư vấn 8:00 – 22:00
  review: {
    minChars: 10, maxChars: 1500,  // HCK: ít nhất 10 ký tự, tối đa 1500
    maxPhotos: 4,                  // HCK: tối đa 4 ảnh
    autoApproveVerified: true,     // HCK: khách đã mua → hiện ngay; chưa mua → chờ duyệt
    perUserPerHour: 15,            // HCK: demGioiHan('dg_'+sdt, 15, 3600)
    namePrefix: '',                // HCK dùng "Mẹ" + tên; Polome bán cho cả nhà nên để trống
    replyMaxChars: 1000,           // HCK: trả lời tối đa 1000 ký tự
  },
  chat: {
    maxChars: 1000,                // HCK: tin khách tối đa 1000 ký tự
    staffMaxChars: 2000,           // HCK: tin nhân viên tối đa 2000 ký tự
    perSession10m: 40,             // HCK: demGioiHan('chat_'+phien, 40, 600)
    perIp10m: 120,                 // mới: chặn một máy mở nhiều phiên để spam
    gapMinutes: 30,                // HCK: khách quay lại sau 30 phút → lại tự trả lời + báo shop
    pollOpenSec: 5, pollClosedSec: 60, adminPollSec: 8,   // HCK: 5 giây khi mở khung, 60 giây khi đóng, admin 8 giây
    greeting: [
      'Chào bạn, Polome rất vui được hỗ trợ!',
      'Bạn cần tư vấn chọn sản phẩm hay hỗ trợ đơn hàng? Cứ nhắn, gửi ảnh hoặc sản phẩm cần hỏi, shop trả lời ngay nhé.',
    ],
    autoReplyOpen: 'Shop đã nhận được tin nhắn của bạn và sẽ trả lời trong ít phút. Bạn để lại số điện thoại nếu muốn shop gọi lại nhé.',
    autoReplyClosed: 'Shop đã nhận được tin nhắn của bạn. Hiện ngoài giờ làm việc ({hours}), shop sẽ trả lời sớm nhất vào sáng mai. Bạn để lại số điện thoại để shop gọi lại nhé.',
    // Nút chọn nhanh: [mã, chữ trên nút, câu khách gửi, câu tự trả lời]. Không ghi công dụng chữa bệnh.
    quickTopics: [
      ['tu-van', 'Tư vấn chọn sản phẩm', 'Shop tư vấn giúp mình chọn sản phẩm với ạ.', 'Bạn cho shop biết đang tìm món gì, dùng cho ai (người lớn, bé mấy tuổi) và ngân sách khoảng bao nhiêu nhé. Nhân viên sẽ gợi ý sản phẩm phù hợp.'],
      ['don-hang', 'Hỗ trợ đơn hàng', '#don', ''],
      ['giao-hang', 'Phí ship và thời gian giao', 'Shop cho mình hỏi phí ship và thời gian giao hàng ạ.', 'Bạn cho shop xin tỉnh / thành nhận hàng nhé. Phí ship và thời gian giao hiện ở bước thanh toán; nhân viên sẽ báo cụ thể cho bạn.'],
    ],
    staffTemplates: [
      'Dạ shop chào bạn ạ. Bạn cần shop hỗ trợ gì ạ?',
      'Dạ bạn cho shop xin số điện thoại, nhân viên gọi lại tư vấn kỹ cho bạn ngay ạ.',
      'Dạ đơn của bạn shop đang kiểm tra, bạn chờ shop ít phút nhé ạ.',
      'Dạ bạn bấm "Đặt hàng ngay" trên thẻ sản phẩm trong khung chat để đặt nhanh nhé ạ.',
      'Dạ shop cảm ơn bạn đã tin tưởng Polome ạ.',
    ],
  },
  callback: {
    perPhone10m: 8,                // HCK: 8 yêu cầu / số / 10 phút (giới hạn đơn, gọi lại đi chung)
    global10m: 150,                // HCK: 150 yêu cầu / 10 phút toàn shop
    perIp10m: 10,                  // mới: mỗi máy tối đa 10 yêu cầu / 10 phút
    dedupeMinutes: 30,             // mới: cùng số gửi lại khi yêu cầu cũ chưa xử lý → không tạo thêm, không báo lại
    consentText: 'Bằng việc bấm "Gọi lại cho tôi", bạn đồng ý để {shop} dùng số điện thoại này chỉ để gọi lại tư vấn cho yêu cầu này.',
    consentVersion: '2026-12-01',
  },
  upload: {
    maxImageBytes: 8 * 1048576,    // ảnh đã được trình duyệt thu nhỏ còn 1600px trước khi gửi (HCK)
    maxVideoBytes: 25 * 1048576,   // HCK: tối đa 25MB
    allowVideoInChat: true,        // HCK cho gửi video trong chat; đánh giá chỉ nhận ảnh
    perOwner10m: 15, perIp10m: 40, // HCK: 15 tệp / phiên, 40 tệp / IP trong 10 phút
    perStaff10m: 60,               // nhân viên gửi cho 1 khách: 60 tệp / 10 phút
  },
};

const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
function merge(base, extra) {
  const out = { ...base };
  for (const k of Object.keys(extra || {})) {
    if (extra[k] === undefined) continue;
    out[k] = isObj(base[k]) && isObj(extra[k]) ? merge(base[k], extra[k]) : extra[k];
  }
  return out;
}

/** Ghép cấu hình riêng vào mặc định, kiểm tra giờ làm việc. */
export function normalizeConfig(c = {}) {
  const out = merge(structuredClone(DEFAULT_CONFIG), c);
  const o = Number(out.hours.open), cl = Number(out.hours.close);
  out.hours = { open: o >= 0 && o < 24 ? o : 8, close: cl > o && cl <= 24 ? cl : 22 };
  return out;
}

/** Chữ giờ làm việc, vd "8:00 – 22:00". */
export const hoursText = (cfg) => `${cfg.hours.open}:00 – ${cfg.hours.close}:00`;

/**
 * Đọc giá trị KHÔNG bí mật từ biến môi trường (chủ shop điền). Trả về phần cấu hình để truyền vào createCskh({ config }).
 * @param {Record<string,string|undefined>} env thường là process.env
 */
export function configFromEnv(env = {}) {
  const v = (k) => (env[k] || '').trim() || undefined;
  return { shopName: v('POLOME_CSKH_SHOP_NAME'), hotline: v('POLOME_CSKH_HOTLINE'), zaloLink: v('POLOME_CSKH_ZALO_LINK'),
    notifyEmail: v('POLOME_CSKH_NOTIFY_EMAIL'), siteUrl: v('POLOME_CSKH_SITE_URL') };
}

/**
 * Đọc khoá BÍ MẬT từ biến môi trường. Không ghi ra log, không trả về trình duyệt.
 * Thiếu biến nào thì kênh đó tắt (tin báo in ra console thay thế).
 */
export function secretsFromEnv(env = {}) {
  const v = (k) => (env[k] || '').trim();
  return {
    zaloBotToken: v('POLOME_CSKH_ZALO_BOT_TOKEN'), zaloChatId: v('POLOME_CSKH_ZALO_BOT_CHAT_ID'),
    telegramBotToken: v('POLOME_CSKH_TELEGRAM_BOT_TOKEN'), telegramChatId: v('POLOME_CSKH_TELEGRAM_CHAT_ID'),
    chatWebhook: v('POLOME_CSKH_CHAT_WEBHOOK'), chatApiKey: v('POLOME_CSKH_CHAT_API_KEY'),
  };
}
