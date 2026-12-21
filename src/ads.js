// Cấu hình Ads: ô nào cũng nhận ID hoặc cả đoạn mã nền tảng đưa → chỉ giữ lại đúng ID (không chèn mã lạ lên web).
// Lưu ở settings: pixels (Meta, dạng cũ [{id,name,on}]) và ads { gads, gadsLabel, ga, tiktok, zalo, khac }.
const tim = (t, ...res) => { for (const re of res) { const m = re.exec(t); if (m) return m[1]; } return ''; };
const DOC = {
  gads: t => tim(t, /\b(AW-\d{6,15})\b/i).toUpperCase() || (/^\d{8,12}$/.test(t) ? 'AW-' + t : ''),
  gadsLabel: t => tim(t, /AW-\d+\/([\w-]{6,40})/i, /^([\w-]{6,40})$/),
  ga: t => tim(t, /\b(G-[A-Z0-9]{6,14})\b/i).toUpperCase(),
  tiktok: t => tim(t, /ttq\.load\(\s*['"]([A-Z0-9]{15,30})['"]/i, /sdkid=([A-Z0-9]{15,30})/i, /^([A-Z0-9]{15,30})$/i).toUpperCase(),
  zalo: t => tim(t, /ztracker\.js\?id=(\d{16,25})/, /^(\d{16,25})$/),
};
const TEN = { meta: 'Meta Pixel ID', gads: 'Google Ads – ID', gadsLabel: 'Google Ads – Nhãn chuyển đổi', ga: 'Google Analytics', tiktok: 'TikTok Pixel ID', zalo: 'Zalo Pixel ID' };

// Meta: gắn được nhiều pixel, cách nhau dấu phẩy
function docMeta(t) {
  const ids = [...t.matchAll(/fbq\(\s*['"]init['"]\s*,\s*['"](\d{6,20})['"]/g)].map(m => m[1]);
  return [...new Set(ids.length ? ids : t.match(/\b\d{10,20}\b/g) || [])];
}

/** Đọc form → { ads, pixels, loi: [tên ô dán sai] }. Ô trống = tắt; ô sai = giữ giá trị cũ. */
function doc(body, cu, metaCu, duocSuaKhac) {
  const ads = { ...cu }, loi = [], lay = k => String(body[k] || '').trim().slice(0, 20000);
  for (const k of Object.keys(DOC)) { const t = lay(k), v = t && DOC[k](t); if (t && !v) loi.push(TEN[k]); else ads[k] = v; }
  if (!ads.gadsLabel && !loi.includes(TEN.gadsLabel)) ads.gadsLabel = tim(lay('gads'), /AW-\d+\/([\w-]{6,40})/i); // dán cả đoạn chuyển đổi vào ô ID
  const m = lay('meta'), ids = docMeta(m); let pixels = metaCu;
  if (m && !ids.length) loi.push(TEN.meta);
  else pixels = ids.map(id => ({ name: 'Pixel ads', addedAt: new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }), ...metaCu.find(x => x.id === id), id, on: true }));
  if (duocSuaKhac) {
    const k = lay('khac');
    if (/fbevents\.js|ttq\.load|gtag\/js|ztracker\.js/i.test(k)) loi.push('Kênh khác (mã này đã có ô riêng ở trên, dán lại sẽ bị đếm đôi)'); else ads.khac = k;
  }
  return { ads, pixels, loi };
}
module.exports = { doc };
