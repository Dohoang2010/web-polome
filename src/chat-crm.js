// NỐI CHAT WEBSITE ↔ CRM (crm.polome.vn › Chat Website), theo chuẩn "chatApi" CRM đang dùng:
//   CRM gọi web:  GET /api?action=chatApi&key=…&viec=ds | xem | traLoi | webhook
//   CRM gửi ảnh / video: POST /api?action=chatApi&viec=guiTep&phien=…&nv=…  thân = nguyên tệp (application/octet-stream), khoá ở header x-hck-chat-key
//   Web đẩy CRM:  POST <địa chỉ CRM đăng ký> kèm header x-hck-chat-key, mỗi khi có tin mới.
// Khoá = POLOME_CSKH_CHAT_API_KEY trong .env (CRM giữ cùng khoá ở CHAT_API_KEY). Trống = cổng đóng.
const crypto = require('crypto');
const fs = require('fs');
const express = require('express');
const { all, get } = require('./db');
const { dataFile, imgV } = require('./util');

const FILE = dataFile('chat-crm');
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return {}; } };
const KEY = () => process.env.POLOME_CSKH_CHAT_API_KEY || '';
const keyOk = k => { const a = Buffer.from(String(k || '')), b = Buffer.from(KEY()); return b.length >= 16 && a.length === b.length && crypto.timingSafeEqual(a, b); };
const TU = { customer: 'khach', shop: 'nv', auto: 'tu-dong', system: 'he-thong' };

function dk(a) {
  if (!a) return null;
  if (a.type === 'image' || a.type === 'video') return { loai: a.type === 'image' ? 'anh' : 'video', url: a.url };
  if (a.type === 'product') return { loai: 'sp', id: String(a.id), ten: a.name, gia: a.price, anh: a.image };
  if (a.type === 'order') return { loai: 'don', ma: a.code, tong: a.total, trangThai: a.status };
  return null;
}
// CRM chưa có thẻ giỏ hàng / danh sách món của đơn → ghi rõ bằng chữ trong tin
const vnd = n => (Number(n) || 0).toLocaleString('vi-VN') + '₫';
function chu(m) {
  const a = m.attach || {}, t = m.text || '';
  if (a.type === 'cart') return [t, '🛒 Giỏ hàng của khách:', ...a.lines.map(l => `- ${l.name}${l.variant ? ' (' + l.variant + ')' : ''} x${l.qty} · ${vnd(l.price * l.qty)}`),
    (a.discount ? `Giảm ${vnd(a.discount)} · ` : '') + `Tạm tính ${vnd(a.total)} (chưa gồm ship)`].filter(Boolean).join('\n');
  if (a.type === 'order' && a.summary) return [t, '📦 ' + a.summary].filter(Boolean).join('\n');
  return t;
}
const tin = m => ({ ma: String(m.id), luc: m.at, tu: TU[m.from] || 'he-thong', noiDung: chu(m), nv: m.staff || null, dk: dk(m.attach) });
const phien = c => ({ phien: c.id, ten: c.name, sdt: c.phone, trang: c.page, soTin: c.msgCount, chuaDoc: c.unread, cuoi: c.lastText, cuoiTu: TU[c.lastFrom] || '', luc: c.lastAt });

// GET /api?action=chatApi…
async function api(req, res, next) {
  if (req.query.action !== 'chatApi') return next();
  if (!keyOk(req.query.key)) return res.status(401).json({ ok: false, error: 'Sai khoá' });
  const chat = require('./cskh').service.chat, q = req.query;
  try {
    if (q.viec === 'ds') return res.json({ ok: true, ds: (await chat.adminList()).list.map(phien) });
    if (q.viec === 'xem') {
      const r = await chat.adminOpen(String(q.phien || ''));
      if (!r.ok) return res.json({ ok: false, error: r.msg });
      return res.json({ ok: true, tin: r.messages.filter(m => m.at > (Number(q.sau) || 0)).map(tin) });
    }
    if (q.viec === 'traLoi') {
      let d = {}; try { d = JSON.parse(q.dinhKem || '{}') || {}; } catch { /* bỏ */ }
      const attach = d.loai === 'sp' && d.id ? { type: 'product', id: String(d.id) } : undefined;
      const r = await chat.adminReply(String(q.phien || ''), { text: q.noiDung || '', attach }, String(q.nv || 'Polome'));
      return res.json(r.ok ? { ok: true, tin: tin(r.message) } : { ok: false, error: r.msg });
    }
    if (q.viec === 'webhook') {
      if (!/^https:\/\//.test(q.url || '')) return res.json({ ok: false, error: 'Địa chỉ phải là https' });
      fs.writeFileSync(FILE, JSON.stringify({ ...load(), url: q.url, at: new Date().toISOString() }));
      return res.json({ ok: true });
    }
    res.json({ ok: false, error: 'viec không hợp lệ' });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
}

// POST /api?action=chatApi&viec=guiTep – kiểm khoá TRƯỚC khi nhận tệp
function guiTep(req, res, next) {
  if (req.query.action !== 'chatApi') return next();
  if (!keyOk(req.get('x-hck-chat-key'))) return res.status(401).json({ ok: false, error: 'Sai khoá' });
  if (req.query.viec !== 'guiTep') return res.json({ ok: false, error: 'viec không hợp lệ' });
  const { service } = require('./cskh'), max = Math.max(service.cfg.upload.maxImageBytes, service.cfg.upload.maxVideoBytes);
  express.raw({ type: 'application/octet-stream', limit: max })(req, res, async loi => {
    if (loi) return res.status(loi.status || 400).json({ ok: false, error: loi.status === 413 ? `Tệp quá lớn (tối đa ${Math.round(max / 1048576)}MB)` : 'Chưa nhận được tệp' });
    try {
      const id = String(req.query.phien || '');
      const u = await service.upload(Buffer.isBuffer(req.body) ? req.body : null, { purpose: 'chat', s: id, staff: true });
      if (!u.ok) return res.status(u.status || 400).json({ ok: false, error: u.msg });
      const r = await service.chat.adminReply(id, { attach: { type: u.kind, uploadId: u.id } }, String(req.query.nv || 'Polome'));
      res.json(r.ok ? { ok: true, tin: tin(r.message) } : { ok: false, error: r.msg });
    } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });
}

// Tin mới (khách / tự trả lời / nhân viên) → đẩy sang CRM. Gọi sau khi lưu tin.
function push(m) {
  const url = load().url; if (!url || !KEY() || !m) return;
  setTimeout(async () => {
    try {
      const c = await require('./cskh').store.getConversation(m.convId); if (!c) return;
      const body = { su: m.from === 'shop' ? 'tin_nv' : 'tin_moi', phien: c.id, sdt: c.phone || '',
        khach: { ten: c.name || '', sdt: c.phone || '', trang: c.page || '' }, tin: tin(m) };
      await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-hck-chat-key': KEY() }, body: JSON.stringify(body), signal: AbortSignal.timeout(8000) });
    } catch { /* CRM tự quét bù mỗi phút */ }
  }, 300).unref();
}

// Danh mục cho nút "Thẻ SP" của CRM (đọc window.PRODUCTS) + link thẻ sản phẩm /product.html?id=
function dataJs(req, res) {
  const ds = all('SELECT id, name, price, images FROM products WHERE active = 1 ORDER BY priority DESC, id')
    .map(p => ({ id: String(p.id), name: p.name, price: p.price, image: imgV(JSON.parse(p.images || '[]')[0] || '') }));
  res.type('js').send('window.PRODUCTS = ' + JSON.stringify(ds) + ';\n');
}
function productLink(req, res) {
  const p = get('SELECT slug FROM products WHERE id = ?', Number(req.query.id) || 0);
  res.redirect(301, p ? '/san-pham/' + p.slug : '/san-pham');
}

module.exports = { api, guiTep, push, dataJs, productLink, tin, phien };
