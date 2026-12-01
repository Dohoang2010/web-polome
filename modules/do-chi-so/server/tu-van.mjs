/* =====================================================================
   ĐO CHỈ SỐ CHO BÉ – NHẬN "NHỜ TƯ VẤN CHO BÉ" (Polome, không cần thư viện ngoài)
   Shop cũ gửi SĐT + số đo của bé về máy chủ khi mẹ bấm "Nhờ tư vấn cho bé". Phần này làm lại việc đó
   cho Polome, thêm điều kiện bắt buộc: mẹ phải tích đồng ý (dữ liệu của trẻ em là dữ liệu cá nhân).

   Dùng trong app Node của Polome (http thuần hoặc Express đều được, chữ ký (req, res)):
     import { taoXuLyTuVan, luuVaoTepJsonl } from './modules/02-do-chi-so-be/server/tu-van.mjs';
     const xuLy = taoXuLyTuVan({ luu: luuVaoTepJsonl('/var/lib/polome/tu-van-do-chi-so.jsonl'), tinProxy: true });
     // http thuần:  if (req.method === 'POST' && req.url === '/api/do-chi-so/tu-van') return xuLy(req, res);
     // Express:     app.post('/api/do-chi-so/tu-van', xuLy);   (KHÔNG đặt express.json() trước route này)
   Muốn lưu vào CSDL của Polome: truyền luu: async (banGhi) => { ...INSERT... }.
   Muốn báo cho shop (Zalo, email…): truyền baoShop: async (banGhi) => { ... } (lỗi ở đây không làm hỏng yêu cầu).
   Không ghi số điện thoại hay số đo ra console/log.
   ===================================================================== */
import { appendFile, readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

const MAX_BODY = 4096;

/* Cắt ngắn, bỏ ký tự điều khiển, chặn công thức khi mở bằng Excel/Sheets (=, +, -, @) */
export function oChu(v, max = 200) {
  const t = String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max);
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}
export function chuanSdt(v) {
  const s = String(v == null ? '' : v).replace(/[\s.()-]/g, '').replace(/^\+?84(?=\d{9}$)/, '0');
  return /^0\d{9}$/.test(s) ? s : '';
}
const soTrong = (v, min, max, le = 1) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v == null ? '' : v).replace(',', '.'));
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 10 ** le) / 10 ** le : null;
};

/* Kiểm tra nội dung gửi lên. Trả { ok: true, banGhi } hoặc { ok: false, msg } */
export function kiemTraGoi(p, bayGio = new Date()) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return { ok: false, msg: 'Dữ liệu không hợp lệ' };
  if (p.dongY !== true) return { ok: false, msg: 'Mẹ cần tích ô đồng ý gửi thông tin để shop tư vấn' };
  const sdt = chuanSdt(p.sdt);
  if (!sdt) return { ok: false, msg: 'Số điện thoại chưa đúng (10 số, bắt đầu bằng 0)' };
  const gioiTinh = p.gioiTinh === 1 || p.gioiTinh === 2 ? p.gioiTinh : null;
  const ngayDo = /^\d{4}-\d{2}-\d{2}$/.test(String(p.ngayDo || '')) ? p.ngayDo : null;
  const cao = soTrong(p.cao, 30, 220), nang = soTrong(p.nang, 1, 150, 2), tuoiThang = soTrong(p.tuoiThang, 0, 229);
  if (!gioiTinh || !ngayDo || cao === null || nang === null || tuoiThang === null) return { ok: false, msg: 'Thiếu số đo của bé, mẹ đo lại rồi gửi nhé' };
  return {
    ok: true,
    banGhi: {
      id: randomUUID(),
      luc: bayGio.toISOString(),
      nguon: 'do-chi-so',
      ten: oChu(p.ten, 60),
      sdt,
      tenBe: oChu(p.tenBe, 30),
      gioiTinh: gioiTinh === 1 ? 'Bé trai' : 'Bé gái',
      tuoi: oChu(p.tuoi, 40),
      tuoiThang, ngayDo, cao, nang,
      danhGia: oChu(p.danhGia, 1500),
      tinhTrang: oChu(p.tinhTrang, 600),
      dongY: { luc: bayGio.toISOString(), phienBan: oChu(p.phienBanDongY, 60) },
      trangThai: 'Chưa gọi',
    },
  };
}

/* Lưu mỗi yêu cầu thành một dòng JSON (tệp chỉ chủ máy đọc được) */
export function luuVaoTepJsonl(duongDan) {
  return (banGhi) => appendFile(duongDan, JSON.stringify(banGhi) + '\n', { encoding: 'utf8', mode: 0o600 });
}
/* Xoá các dòng cũ hơn giuNgay ngày (chạy định kỳ, VD mỗi đêm). Trả về số dòng đã xoá. */
export async function donDepTep(duongDan, giuNgay = 180, bayGio = Date.now()) {
  let text;
  try { text = await readFile(duongDan, 'utf8'); } catch { return 0; }
  const han = bayGio - giuNgay * 864e5;
  const dong = text.split('\n').filter(Boolean);
  const giu = dong.filter((d) => { try { return Date.parse(JSON.parse(d).luc) >= han; } catch { return false; } });
  await writeFile(duongDan, giu.map((d) => d + '\n').join(''), { encoding: 'utf8', mode: 0o600 });
  return dong.length - giu.length;
}

/* Giới hạn số lần gửi trong một khoảng thời gian (bộ nhớ trong tiến trình) */
function taoGioiHan(toiDa, cuaSoMs) {
  const m = new Map();
  return (khoa, bayGio = Date.now()) => {
    const ds = (m.get(khoa) || []).filter((t) => bayGio - t < cuaSoMs);
    if (ds.length >= toiDa) { m.set(khoa, ds); return false; }
    ds.push(bayGio); m.set(khoa, ds);
    if (m.size > 10000) m.delete(m.keys().next().value);
    return true;
  };
}

const traJson = (res, ma, obj) => {
  res.writeHead(ma, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(obj));
};

function docBody(req) {
  return new Promise((ok, loi) => {
    let n = 0, qua = false; const phan = [];
    /* Quá lớn: bỏ phần còn lại (vẫn đọc hết để trả được mã 413), không giữ trong bộ nhớ */
    req.on('data', (c) => { if (qua) return; n += c.length; if (n > MAX_BODY) { qua = true; loi(Object.assign(new Error('qua-lon'), { ma: 413 })); } else phan.push(c); });
    req.on('end', () => ok(Buffer.concat(phan).toString('utf8')));
    req.on('error', loi);
  });
}

export function taoXuLyTuVan({ luu, baoShop = null, gioiHanSdt = 5, gioiHanIp = 20, cuaSoMs = 3600e3, tinProxy = false, nguonChoPhep = [] } = {}) {
  if (typeof luu !== 'function') throw new Error('taoXuLyTuVan cần hàm luu(banGhi)');
  const quaSdt = taoGioiHan(gioiHanSdt, cuaSoMs), quaIp = taoGioiHan(gioiHanIp, cuaSoMs);
  return async function xuLyTuVan(req, res) {
    if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return traJson(res, 405, { ok: false, msg: 'Chỉ nhận POST' }); }
    /* Chỉ nhận từ chính trang của shop */
    const origin = req.headers.origin;
    if (origin) {
      let host = '';
      try { host = new URL(origin).host; } catch { /* origin lạ */ }
      if (host !== req.headers.host && !nguonChoPhep.includes(origin)) return traJson(res, 403, { ok: false, msg: 'Không được phép' });
    }
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return traJson(res, 415, { ok: false, msg: 'Sai định dạng' });
    const ip = (tinProxy && String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
    if (!quaIp(ip)) return traJson(res, 429, { ok: false, msg: 'Mẹ gửi nhiều quá, thử lại sau ít phút nhé' });
    let p;
    try { p = JSON.parse(await docBody(req)); } catch (e) {
      return traJson(res, e && e.ma === 413 ? 413 : 400, { ok: false, msg: e && e.ma === 413 ? 'Dữ liệu quá lớn' : 'Dữ liệu không hợp lệ' });
    }
    if (p && typeof p.web === 'string' && p.web) return traJson(res, 200, { ok: true }); // ô bẫy bot: giả vờ nhận, không lưu
    const kt = kiemTraGoi(p);
    if (!kt.ok) return traJson(res, 400, kt);
    if (!quaSdt(kt.banGhi.sdt)) return traJson(res, 429, { ok: false, msg: 'Shop đã nhận thông tin của mẹ rồi, sẽ gọi sớm nhé' });
    try { await luu(kt.banGhi); } catch { return traJson(res, 500, { ok: false, msg: 'Chưa lưu được, mẹ gọi hotline giúp shop nhé' }); }
    if (baoShop) Promise.resolve().then(() => baoShop(kt.banGhi)).catch(() => { /* báo lỗi không làm hỏng yêu cầu */ });
    return traJson(res, 200, { ok: true });
  };
}
