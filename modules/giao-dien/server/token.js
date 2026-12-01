// MÃ LINK XEM THỬ có chữ ký HMAC-SHA256 – không I/O (chỉ tính toán).
// Dạng: <id>.<hạn, giây, base36>.<chữ ký>. Đổi một ký tự bất kỳ → chữ ký sai → không xem được.
// Khoá ký lấy từ biến môi trường POLOME_HT_PREVIEW_SECRET (xem config.js).
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export const newId = () => randomBytes(12).toString('base64url');          // 16 ký tự, không đoán được

const sig = (body, secret) => createHmac('sha256', String(secret)).update(body).digest('base64url').slice(0, 32);

/** @param {string} id @param {number} expMs hạn (ms) @param {string} secret */
export function signToken(id, expMs, secret) {
  if (!secret) throw new Error('Thiếu khoá ký link xem thử');
  const body = `${id}.${Math.floor(expMs / 1000).toString(36)}`;
  return `${body}.${sig(body, secret)}`;
}

/** @returns {{ok:true, id:string, exp:number} | {ok:false, reason:'sai'|'het-han'}} */
export function verifyToken(token, secret, now = Date.now()) {
  const m = /^([A-Za-z0-9_-]{8,40})\.([0-9a-z]{1,12})\.([A-Za-z0-9_-]{32})$/.exec(String(token || ''));
  if (!m || !secret) return { ok: false, reason: 'sai' };
  const want = Buffer.from(sig(`${m[1]}.${m[2]}`, secret)), got = Buffer.from(m[3]);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return { ok: false, reason: 'sai' };
  const exp = parseInt(m[2], 36) * 1000;
  if (now >= exp) return { ok: false, reason: 'het-han' };
  return { ok: true, id: m[1], exp };
}
