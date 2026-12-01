// NHẬN DIỆN TỆP KHÁCH GỬI (ảnh đánh giá, ảnh/video chat) – hàm thuần.
// Như HCK (tools/may-chu-vps/src/may-chu.js: loaiTep): xem nội dung tệp, KHÔNG tin đuôi file hay Content-Type khách gửi.

/** @param {Uint8Array} b @returns {{kind:'image'|'video', ext:string, mime:string}|null} */
export function sniffFile(b) {
  if (!b || b.length < 12) return null;
  const ascii = (s, e) => String.fromCharCode(...b.subarray(s, e));
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return { kind: 'image', ext: 'jpg', mime: 'image/jpeg' };
  if (b[0] === 0x89 && ascii(1, 4) === 'PNG' && b[4] === 0x0D && b[5] === 0x0A && b[6] === 0x1A && b[7] === 0x0A) return { kind: 'image', ext: 'png', mime: 'image/png' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { kind: 'image', ext: 'webp', mime: 'image/webp' };
  if (ascii(0, 4) === 'GIF8') return { kind: 'image', ext: 'gif', mime: 'image/gif' };
  if (ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12);
    if (/^(hei|mif1|msf1|avif)/.test(brand)) return null;   // ảnh HEIC/AVIF: trình duyệt khác không xem được → từ chối
    return /^qt/.test(brand) ? { kind: 'video', ext: 'mov', mime: 'video/quicktime' } : { kind: 'video', ext: 'mp4', mime: 'video/mp4' };
  }
  if (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) return { kind: 'video', ext: 'webm', mime: 'video/webm' };
  return null;
}

/**
 * Kiểm tra tệp theo mục đích. purpose: 'review' (chỉ ảnh) | 'chat' (ảnh, video nếu bật).
 * Trả { ok, msg } hoặc { ok:true, type }.
 */
export function checkUpload(buf, purpose, cfg) {
  if (!buf || !buf.length) return { ok: false, status: 400, msg: 'Chưa có tệp' };
  const t = sniffFile(buf);
  if (!t) return { ok: false, status: 415, msg: 'Chỉ gửi được ảnh (JPG, PNG, WEBP, GIF)' + (purpose === 'chat' && cfg.upload.allowVideoInChat ? ' hoặc video (MP4, MOV, WEBM)' : '') };
  if (t.kind === 'video' && !(purpose === 'chat' && cfg.upload.allowVideoInChat)) return { ok: false, status: 415, msg: 'Chỉ gửi được ảnh' };
  const max = t.kind === 'video' ? cfg.upload.maxVideoBytes : cfg.upload.maxImageBytes;
  if (buf.length > max) return { ok: false, status: 413, msg: `Tệp quá lớn (tối đa ${Math.round(max / 1048576)}MB)` };
  return { ok: true, type: t };
}
