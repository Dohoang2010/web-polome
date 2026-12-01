// CẤU HÌNH – đọc từ biến môi trường POLOME_ND_* (xem .env.example). Gói KHÔNG có bí mật nào: chỉ địa chỉ web, thư mục, giới hạn.
import { join } from 'node:path';
import { colorOk, clampInt } from './util.js';

export const PERMS = {
  VIEW: 'content.view',        // xem các mục Nội dung & ảnh
  BANNER: 'banner.update',     // sửa banner trang chủ
  MEDIA: 'content.update',     // tải / sửa / xoá ảnh trong thư viện (như HCK: ảnh thuộc quyền nội dung)
  CONTENT: 'content.update',   // soạn bài Cẩm nang, trang nội dung
  MENU: 'content.update',      // sửa menu chính (HCK: menu thuộc quyền content)
  SEO: 'seo.update',           // sửa thẻ SEO
  COVER: 'product.update',     // tự làm ảnh bìa sản phẩm (HCK dùng quyền product.update)
};

/** Câu bắt buộc theo nhóm hàng (giữ nguyên từng chữ). Bài có gắn sản phẩm thuộc nhóm này thì cuối bài in câu tương ứng. */
export const DEFAULT_NOTICES = {
  vitamin: ['Thực phẩm này không phải là thuốc, không có tác dụng thay thế thuốc chữa bệnh.'],
  sua: ['Sữa mẹ là thức ăn tốt nhất cho sức khỏe và sự phát triển toàn diện của trẻ nhỏ.'],
};

/**
 * @param {Record<string,string|undefined>} [env=process.env]
 * @param {object} [over] ghi đè (Polome truyền thẳng khi khởi tạo)
 */
export function loadConfig(env = process.env, over = {}) {
  const e = (k) => (env[`POLOME_ND_${k}`] ?? '').trim();
  const cfg = {
    siteUrl: (e('SITE_URL') || 'http://160.250.4.124').replace(/\/+$/, ''),
    shopName: e('SHOP_NAME') || 'Polome',
    brandColor: colorOk(e('BRAND_COLOR'), '#E8552B'),
    mediaDir: e('MEDIA_DIR') || join(process.cwd(), 'uploads', 'noi-dung'),
    mediaUrl: (e('MEDIA_URL') || '/media/nd').replace(/\/+$/, ''),
    maxUploadMB: clampInt(e('MAX_UPLOAD_MB'), 1, 30, 8),
    articlePath: e('ARTICLE_PATH') || '/cam-nang',
    articleTitle: e('ARTICLE_TITLE') || 'Cẩm nang',
    pagePath: '/trang',
    servePages: e('SERVE_PAGES') === '1',
    bgRemoval: e('BG_REMOVAL') === 'imgly' ? 'imgly' : 'off',
    bgCwd: e('BG_CWD') || process.cwd(),
    bgModel: e('BG_MODEL') === 'small' ? 'small' : 'medium',
    bgTimeoutSec: clampInt(e('BG_TIMEOUT_SEC'), 20, 600, 120),
    bgMinFreeMB: clampInt(e('BG_MIN_FREE_MB'), 0, 16000, 1100),
    bgMaxQueue: clampInt(e('BG_MAX_QUEUE'), 1, 20, 5),
    tmpDir: e('TMP_DIR') || '',
    notices: DEFAULT_NOTICES,
    ...over,
  };
  try { cfg.siteHost = new URL(cfg.siteUrl).host.toLowerCase(); } catch { cfg.siteHost = ''; }
  return cfg;
}
