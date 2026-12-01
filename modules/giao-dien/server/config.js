// Đọc cấu hình từ biến môi trường POLOME_HT_* (xem .env.example). Không in giá trị bí mật ra nhật ký.

/** @param {Record<string,string|undefined>} [env] */
export function readEnv(env = process.env) {
  const n = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
  return {
    previewSecret: env.POLOME_HT_PREVIEW_SECRET || '',        // BÍ MẬT: khoá ký link xem thử
    siteUrl: (env.POLOME_HT_SITE_URL || '').replace(/\/$/, ''), // không bí mật: gốc web, vd https://polome.vn
    shopName: env.POLOME_HT_SHOP_NAME || 'Polome',             // không bí mật: tên shop trong lời chào ngày lễ
    cssFile: env.POLOME_HT_CSS_FILE || '',                     // tuỳ chọn: ghi file CSS ra đĩa mỗi lần xuất bản (nginx phục vụ thẳng)
    previewHours: n(env.POLOME_HT_PREVIEW_GIO, 168),           // hạn link xem thử mặc định (giờ)
    maxVersions: n(env.POLOME_HT_GIU_PHIEN_BAN, 100),          // số phiên bản giữ lại mỗi mục
  };
}

/** Kiểm tra khoá ký đủ mạnh (≥ 32 ký tự). Trả câu cảnh báo hoặc ''. */
export function secretWarning(secret) {
  if (!secret) return 'Chưa đặt POLOME_HT_PREVIEW_SECRET: đang dùng khoá tạm, link xem thử mất hiệu lực khi khởi động lại.';
  if (String(secret).length < 32) return 'POLOME_HT_PREVIEW_SECRET quá ngắn (cần ≥ 32 ký tự ngẫu nhiên).';
  return '';
}
