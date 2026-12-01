// LUẬT HÀNG ĐỢI – thuần logic, không I/O: phân loại kết quả gửi, tính giờ thử lại, khoá chống trùng.
// HCK gửi 1 lần, lỗi thì chỉ ghi Logger (mất tin). Polome (mới): xếp hàng, thử lại có giãn cách, hết lượt thì vào "tin lỗi".

/**
 * Đọc phản hồi của bot (Zalo bot và Telegram cùng kiểu: { ok, result } hoặc { ok:false, error_code, description, parameters:{retry_after} }).
 * @param {{status:number, body?:any, retryAfterHeader?:string|null}} r
 * @returns {{ok:boolean, retryable:boolean, retryAfterMs:number, error:string}}
 */
export function classifyResponse(r) {
  const body = r.body && typeof r.body === 'object' ? r.body : null;
  const code = body && body.ok === false && Number(body.error_code) ? Number(body.error_code) : Number(r.status) || 0;
  const ok = code >= 200 && code < 300 && !(body && body.ok === false);
  if (ok) return { ok: true, retryable: false, retryAfterMs: 0, error: '' };
  const desc = body && body.description ? String(body.description).slice(0, 160) : '';
  let retryAfterMs = 0;
  const ra = (body && body.parameters && Number(body.parameters.retry_after)) || Number(r.retryAfterHeader);
  if (Number.isFinite(ra) && ra > 0) retryAfterMs = Math.min(ra, 6 * 3600) * 1000;
  // 408 quá giờ, 429 gửi nhanh quá, 5xx máy chủ bot lỗi → thử lại. 400/401/403/404 → sai token / chat id / bị chặn: thử lại vô ích.
  const retryable = code === 408 || code === 425 || code === 429 || code >= 500 || code === 0;
  const hint = code === 401 || code === 404 ? 'sai token hoặc bot đã bị xoá'
    : code === 403 ? 'bot bị chặn hoặc chưa được nhắn trước' : code === 400 ? 'sai chat id hoặc nội dung' : code === 429 ? 'gửi nhanh quá, bot bắt chờ' : '';
  return { ok: false, retryable, retryAfterMs, error: `HTTP ${code}${hint ? ' – ' + hint : ''}${desc ? ' (' + desc + ')' : ''}` };
}

/** Lỗi mạng / quá giờ: luôn thử lại. */
export const networkError = (e) => ({ ok: false, retryable: true, retryAfterMs: 0, error: e && e.name === 'TimeoutError' ? 'quá giờ chờ' : 'lỗi mạng' });

/**
 * Giờ thử lại tiếp theo. attempts = số lần đã thử (≥1).
 * @returns {number|null} số ms phải chờ, null = hết lượt (chuyển vào "tin lỗi")
 */
export function nextDelayMs(attempts, queueCfg, retryAfterMs = 0, rnd = Math.random) {
  const list = queueCfg.backoffSec; const i = attempts - 1;
  if (i >= list.length) return null;
  const j = Number(queueCfg.jitter) || 0;
  const base = list[i] * 1000 * (1 + (rnd() * 2 - 1) * j);
  return Math.round(Math.max(base, retryAfterMs));
}

/** Khoá chống trùng: cùng việc + cùng mã + cùng kênh chỉ gửi 1 lần. */
export const jobKey = (kind, ref, channel) => `${kind}:${String(ref).slice(0, 80)}:${channel}`;

/** Xoá token khỏi mọi chuỗi lỗi trước khi ghi log / lưu (phòng khi thư viện mạng in cả URL). */
export function scrub(text, secrets = []) {
  let s = String(text ?? '');
  for (const x of secrets) if (x && x.length >= 6) s = s.split(x).join('***');
  return s.replace(/bot\d{3,}:[\w-]{10,}/g, 'bot***');
}
