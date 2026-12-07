// TỰ LÀM ẢNH BÌA SẢN PHẨM – chép luồng HCK anh-bia.js: ảnh gốc → (tách nền AI | xoá nền trắng | giữ nguyên) → ghép vào khung
// → xem trước → bấm "Dùng ảnh này" mới lưu vào thư viện. Mỗi lần một ảnh (hàng đợi một người làm).
// Không có adapter AI (mặc định): vẫn chạy được bằng bộ ghép đơn giản (cover.js). Không gọi API trả phí nào.
import { readFileSync } from 'node:fs';
import { HttpError, oneLine, colorOk, slugify } from './util.js';
import { sniffImage, altError } from './media.js';
import { toRgba } from './image-pipeline.js';
import { encodePng, whiteToAlpha } from './png.js';
import { composeCoverSvg } from './cover.js';
import { fromBase64 } from './service.js';

const MB = 1048576;
export const COVER_MODES = { ai: 'Tách nền tự động (AI)', white: 'Xoá nền trắng', keep: 'Giữ nguyên nền' };

/**
 * @param {object} o
 * @param {object} o.config @param {object} o.store @param {object} o.files
 * @param {object} o.content createContentService(...) (dùng storeImage để lưu ảnh bìa vào thư viện)
 * @param {object} o.queue createJobQueue(...)
 * @param {object|null} [o.adapter] adapter tách nền (adapters/imgly-child.js) hoặc null
 * @param {any} [o.imageLib] sharp (nếu có)
 * @param {object} [o.hooks] { setProductCover?(productId, {url, mediaId}) }
 */
export function createCoverService({ config: cfg, store, files, content, queue, adapter = null, imageLib = null, hooks = {} }) {
  // Ảnh đầu ảnh bìa (logo + tên shop) – cfg.brandHeader = { light: file PNG chữ trắng, dark: file PNG chữ nâu }. Không có thì in shopName.
  let brandHeader = null;
  if (cfg.brandHeader) {
    try {
      const [l, d] = [cfg.brandHeader.light, cfg.brandHeader.dark].map((f) => readFileSync(f)); const i = sniffImage(l);
      if (i) brandHeader = { light: `data:image/png;base64,${l.toString('base64')}`, dark: `data:image/png;base64,${d.toString('base64')}`, width: i.width, height: i.height };
    } catch { brandHeader = null; }
  }
  async function aiStatus() {
    if (!adapter) return { ok: false, msg: 'Tách nền AI đang tắt (POLOME_ND_BG_REMOVAL chưa đặt là imgly). Dùng "Xoá nền trắng" hoặc "Giữ nguyên nền".' };
    try { return await adapter.check(); } catch (e) { return { ok: false, msg: 'Không kiểm tra được bộ tách nền: ' + e.message }; }
  }

  async function status() {
    return { ok: true, ai: await aiStatus(), imageLib: !!imageLib, output: imageLib ? 'jpeg' : 'svg', modes: COVER_MODES, brandColor: cfg.brandColor, queue: queue.stats(),
      note: imageLib ? '' : 'Máy chủ chưa có thư viện ảnh (sharp): ảnh bìa xuất dạng SVG. Facebook / Zalo không hiện ảnh SVG khi chia sẻ link; cài sharp để xuất JPG.' };
  }

  /** Việc nặng chạy trong hàng đợi. */
  async function make({ buffer, info, mode, title, color, signal }) {
    const notes = []; let png = null; let w = info.width, h = info.height; let transparent = false;
    if (mode === 'ai') {
      const st = await aiStatus();
      if (st.ok) {
        png = await adapter.removeBackground(buffer, { signal, ext: info.ext });
        const i2 = sniffImage(png); if (!i2) throw new Error('Bộ tách nền trả về ảnh hỏng');
        w = i2.width; h = i2.height; transparent = true;
        if (imageLib) png = await imageLib(png).trim({ threshold: 1 }).png().toBuffer({ resolveWithObject: true }).then((r) => { w = r.info.width; h = r.info.height; return r.data; }).catch(() => png);
      } else { notes.push(st.msg); mode = 'white'; }
    }
    if (signal && signal.aborted) throw new Error('Đã dừng');
    if (mode === 'white') {
      const rgba = await toRgba(buffer, info, imageLib);
      if (rgba) {
        const n = whiteToAlpha(rgba);
        if (n > rgba.width * rgba.height * 0.02) transparent = true; else notes.push('Ảnh không có nền trắng rõ ràng: giữ nguyên nền.');
        png = imageLib ? await imageLib(rgba.data, { raw: { width: rgba.width, height: rgba.height, channels: 4 } }).png().toBuffer() : encodePng(rgba);
        w = rgba.width; h = rgba.height;
      } else { notes.push('Chưa có thư viện ảnh nên không đọc được điểm ảnh JPG/WebP: giữ nguyên nền. Dùng ảnh PNG hoặc cài sharp.'); mode = 'keep'; }
    }
    if (signal && signal.aborted) throw new Error('Đã dừng');
    const image = png ? `data:image/png;base64,${png.toString('base64')}` : `data:${info.mime};base64,${buffer.toString('base64')}`;
    const svg = composeCoverSvg({ image, imageWidth: w, imageHeight: h, title, color, shopName: cfg.shopName, brandHeader, transparent });
    if (imageLib) {
      const bia = await imageLib(Buffer.from(svg)).resize(800, 800).flatten({ background: '#ffffff' }).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
      const thumb = await imageLib(bia).resize(420, 420).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
      return { format: 'jpeg', mime: 'image/jpeg', buffer: bia, thumb, width: 800, height: 800, mode, notes, title };
    }
    return { format: 'svg', mime: 'image/svg+xml', buffer: Buffer.from(svg), thumb: null, width: 800, height: 800, mode, notes, title };
  }

  /**
   * Bắt đầu làm ảnh bìa. body: { data (base64) | mediaId, mode: 'ai'|'white'|'keep', title, color?, productId? }
   * Trả { ok, jobId, position } ngay; trang quản trị hỏi lại job(id) mỗi 1–2 giây.
   */
  async function start(body, actor) {
    let buffer;
    if (body.mediaId) {
      const m = await store.getMedia(String(body.mediaId)); if (!m) throw new HttpError(404, 'Không thấy ảnh trong thư viện.');
      buffer = await files.read(m.key); if (!buffer) throw new HttpError(404, 'File ảnh không còn trên máy chủ.');
    } else buffer = fromBase64(body.data, cfg.maxUploadMB * MB);
    const info = sniffImage(buffer);
    if (!info) return { ok: false, msg: 'Chưa có ảnh JPG / PNG / WebP hợp lệ.' };
    if (!imageLib && buffer.length > 4 * MB) return { ok: false, msg: 'Ảnh nặng quá 4 MB (máy chủ chưa có thư viện ảnh để thu nhỏ). Chọn ảnh nhẹ hơn.' };
    const mode = COVER_MODES[body.mode] ? body.mode : 'white';
    const title = oneLine(body.title, 80);
    if (!title) return { ok: false, msg: 'Cần tên sản phẩm để in lên ảnh bìa.' };
    const color = colorOk(body.color, cfg.brandColor);
    const r = queue.add(({ signal }) => make({ buffer, info, mode, title, color, signal }), { title, mode, by: actor, productId: oneLine(body.productId, 60) });
    if (!r.ok) return r;
    return { ok: true, jobId: r.id, position: r.position };
  }

  /** Trạng thái việc; xong thì kèm ảnh xem trước (data URL). */
  function job(id) {
    const st = queue.get(String(id)); if (!st) throw new HttpError(404, 'Việc này không còn (quá 30 phút hoặc máy chủ đã khởi động lại). Làm lại nhé.');
    const out = { ok: true, ...st, modeLabel: COVER_MODES[st.meta.mode] };
    if (st.status === 'done') {
      const r = queue.result(st.id);
      out.preview = `data:${r.mime};base64,${r.buffer.toString('base64')}`; out.format = r.format; out.notes = r.notes; out.usedMode = COVER_MODES[r.mode];
    }
    return out;
  }

  /** "Dùng ảnh này": lưu ảnh bìa vào thư viện (và gắn vào sản phẩm nếu Polome có hook setProductCover). */
  async function use(id, body, actor) {
    const st = queue.get(String(id)); const r = st && queue.result(st.id);
    if (!r) throw new HttpError(404, 'Ảnh bìa này không còn. Làm lại nhé.');
    const alt = oneLine(body.alt || `Ảnh bìa ${r.title}`, 180); const ae = altError(alt); if (ae) return { ok: false, msg: ae };
    const info = r.format === 'svg' ? { type: 'svg', mime: 'image/svg+xml', ext: 'svg', width: 800, height: 800 } : { ...sniffImage(r.buffer) };
    const media = await content.storeImage({ buffer: r.buffer, info, filename: 'anh-bia-' + (slugify(r.title, 40) || 'san-pham'), alt, title: r.title, actor, generated: true });
    queue.forget(st.id);
    let attached = false;
    if (st.meta.productId && hooks.setProductCover) {
      try { await hooks.setProductCover(st.meta.productId, { url: media.url, mediaId: media.id, alt }); attached = true; } catch (e) { console.error('[noi-dung] setProductCover', e && e.message); }
    }
    return { ok: true, media, attached };
  }

  return { status, start, job, use, make };
}
