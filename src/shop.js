// Nghiệp vụ bán hàng: sản phẩm, giỏ hàng, mã giảm giá, đặt hàng
const { all, get, run, tx, insert, settings } = require('./db');
const { searchText, cleanPhone, phoneOk, imgV } = require('./util');
const { toPolomeQuote } = require('../modules/khuyen-mai/server/index.js');

const STATUS = {
  pending: 'Chờ xác nhận', confirmed: 'Đã xác nhận', shipping: 'Đang giao', done: 'Hoàn thành', cancelled: 'Đã huỷ',
};

// Chuẩn hoá 1 dòng sản phẩm từ DB
function prep(p) {
  if (!p) return p;
  p.images = JSON.parse(p.images || '[]').map(imgV);
  p.docs = JSON.parse(p.docs || '[]');
  p.variants = JSON.parse(p.variants || '[]').map(v => (v.image ? { ...v, image: imgV(v.image) } : v));
  p.image = p.images[0] || '/img/no-image.svg';
  p.highlightList = String(p.highlights || '').split('\n').map(s => s.trim()).filter(Boolean);
  // Giá "từ": phân loại rẻ nhất
  if (p.variants.length) {
    const con = p.variants.filter(v => !v.oos), v = (con.length ? con : p.variants).reduce((a, b) => (b.price < a.price ? b : a));
    p.minPrice = v.price; p.minOld = v.old_price || 0;
  } else { p.minPrice = p.price; p.minOld = p.old_price; }
  p.v0 = Math.max(0, p.variants.findIndex(v => !v.oos)); // phân loại chọn sẵn = loại đầu tiên còn hàng
  p.off = p.minOld > p.minPrice ? Math.round((1 - p.minPrice / p.minOld) * 100) : 0;
  // Mua nhiều rẻ hơn: phân loại "2 thùng…" có giá mỗi thùng thấp hơn mua lẻ → ghi rõ, khỏi nhầm với giá mua 1
  // Chỉ so CÙNG đơn vị với loại đầu ("1 thùng" ↔ "2 thùng"); "1 hộp 90 gói" ↔ "30 gói" hay bộ combo có dấu + thì bỏ qua
  const dem = v => /^(\d+)\s+([^\s(]+)/.exec(String((v && v.label) || '')), g = p.variants.length > 1 && !String(p.variants[0].label).includes('+') ? dem(p.variants[0]) : null, n0 = g ? Number(g[1]) : 0;
  if (n0) p.variants.some((v, i) => {
    const m = dem(v), n = m ? Number(m[1]) : 0;
    if (n <= n0 || v.oos || m[2].toLowerCase() !== g[2].toLowerCase() || v.price / n >= p.variants[0].price / n0) return false;
    p.deal = { i, n, n0, unit: m[2], each: Math.round(v.price / n) }; return true;
  });
  p.ban = (p.sold || 0) + (p.sold_ngoai || 0); // "Đã bán" hiện cho khách = đơn web + bán ngoài web
  return p;
}

// Mọi phân loại đều hết → khách thấy cả sản phẩm hết hàng (chỉ đổi khi hiển thị, không ghi vào kho)
const hetMau = p => { if (p && p.variants.length && p.variants.every(v => v.oos)) p.stock = 0; return p; };

const SORTS = {
  pop: 'p.priority DESC, p.featured DESC, p.sold DESC, p.id DESC',
  new: 'p.id DESC',
  price_asc: 'p.price ASC', price_desc: 'p.price DESC',
  best: 'p.sold + p.sold_ngoai DESC', sale: '(CASE WHEN p.old_price > p.price THEN 1.0 - p.price * 1.0 / p.old_price ELSE 0 END) DESC',
};

// Tìm / lọc / sắp xếp sản phẩm cho cửa hàng
function listProducts({ q = '', cat = '', min = 0, max = 0, sort = 'pop', page = 1, per = 20, featured = false, sale = false, includeInactive = false } = {}) {
  const w = [], a = [];
  if (!includeInactive) w.push('p.active = 1');
  if (q) for (const t of searchText(q).split(/\s+/).filter(Boolean)) { w.push('p.search LIKE ?'); a.push('%' + t + '%'); }
  if (cat) { w.push('c.slug = ?'); a.push(cat); }
  if (min) { w.push('p.price >= ?'); a.push(min); }
  if (max) { w.push('p.price <= ?'); a.push(max); }
  if (featured) w.push('p.featured = 1');
  if (sale) w.push('p.old_price > p.price');
  const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
  const from = 'FROM products p LEFT JOIN categories c ON c.id = p.category_id ' + where;
  const total = get('SELECT COUNT(*) n ' + from, ...a).n;
  const rows = all(`SELECT p.*, c.name cat_name, c.slug cat_slug ${from} ORDER BY ${SORTS[sort] || SORTS.pop} LIMIT ? OFFSET ?`, ...a, per, (page - 1) * per);
  return { items: rows.map(prep).map(hetMau), total, page, pages: Math.max(1, Math.ceil(total / per)) };
}

const productBySlug = slug => hetMau(prep(get('SELECT p.*, c.name cat_name, c.slug cat_slug, c.tpcn cat_tpcn FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.slug = ? AND p.active = 1', slug)));
const categories = () => all('SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.active = 1) n FROM categories c WHERE c.active = 1 ORDER BY c.sort, c.id');

// Kiểm tra mã giảm giá
function checkCoupon(code, subtotal) {
  if (!code) return { ok: false };
  const c = get('SELECT * FROM coupons WHERE UPPER(code) = UPPER(?) AND active = 1', String(code).trim());
  if (!c) return { ok: false, msg: 'Mã giảm giá không tồn tại' };
  const now = new Date().toISOString().slice(0, 16);
  if (c.starts_at && now < c.starts_at) return { ok: false, msg: 'Mã chưa đến thời gian áp dụng' };
  if (c.ends_at && now > c.ends_at) return { ok: false, msg: 'Mã đã hết hạn' };
  if (c.usage_limit && c.used >= c.usage_limit) return { ok: false, msg: 'Mã đã hết lượt sử dụng' };
  if (subtotal < c.min_order) return { ok: false, msg: `Đơn tối thiểu ${c.min_order.toLocaleString('vi-VN')}₫ để dùng mã` };
  let discount = 0, freeship = false;
  if (c.type === 'percent') { discount = Math.round(subtotal * c.value / 100); if (c.max_discount) discount = Math.min(discount, c.max_discount); }
  else if (c.type === 'fixed') discount = Math.min(c.value, subtotal);
  else if (c.type === 'ship') freeship = true;
  return { ok: true, code: c.code, discount, freeship, desc: c.description };
}

// Tính giỏ hàng: luôn lấy giá từ DB (không tin giá trình duyệt gửi)
function quote(items = [], couponCode = '') {
  const s = settings(), lines = [], errors = [];
  for (const it of (Array.isArray(items) ? items : []).slice(0, 50)) {
    const p = prep(get('SELECT * FROM products WHERE id = ? AND active = 1', Number(it.id)));
    if (!p) { errors.push('Có sản phẩm không còn bán, đã bỏ khỏi giỏ'); continue; }
    const vi = Number(it.v) || 0, v = p.variants.length ? p.variants[vi] || p.variants[0] : null;
    let qty = Math.max(1, Math.min(99, parseInt(it.q, 10) || 1));
    if (p.stock <= 0) { errors.push(`"${p.name}" đã hết hàng`); continue; }
    if (v && v.oos) { errors.push(`"${p.short_desc || p.name} – ${v.label}" đã hết hàng`); continue; }
    if (qty > p.stock) { qty = p.stock; errors.push(`"${p.name}" chỉ còn ${p.stock} sản phẩm`); }
    lines.push({ id: p.id, v: v ? p.variants.indexOf(v) : 0, name: p.name, slug: p.slug, image: (v && v.image) || p.image, variant: v ? v.label : '', price: v ? v.price : p.price, basePrice: p.variants.length ? p.variants[0].price : p.price, qty, stock: p.stock, noPromo: !!p.khong_uu_dai });
  }
  const subtotal = lines.reduce((t, l) => t + l.price * l.qty, 0);
  const c = couponCode ? checkCoupon(couponCode, subtotal) : { ok: false };
  const discount = c.ok ? c.discount : 0;
  const freeship = c.ok && c.freeship || (Number(s.freeship_min) > 0 && subtotal - discount >= Number(s.freeship_min));
  const shipping = !lines.length || freeship ? 0 : Number(s.ship_fee || 0);
  return { lines, subtotal, discount, shipping, total: Math.max(0, subtotal - discount + shipping), coupon: c.ok ? c.code : '', couponMsg: couponCode && !c.ok ? c.msg : (c.ok ? 'Đã áp dụng mã ' + c.code : ''), errors, freeshipMin: Number(s.freeship_min || 0), freeshipCoupon: !!(c.ok && c.freeship) };
}

// Báo giá đầy đủ, luôn tính ở máy chủ: tiền hàng + khuyến mãi (gói 09: flash sale, combo, mã, quà) + phí ship (gói 04).
// Có orderCode → đang đặt đơn: giữ lượt dùng mã cho đơn này, trả { q, summary }.
async function quoteFull(body = {}, user = null, orderCode = '') {
  const km = require('./khuyen-mai'), loc = require('./loc-ship');
  await km.ready;
  const base = quote(body.items, ''); // bỏ hàng ẩn / hết hàng, giới hạn theo tồn kho
  const b = { ...body, items: base.lines.map(l => ({ id: l.id, v: l.v, q: l.qty })) };
  // Mã từ trò Mở hộp quà: kiểm mã riêng của khách rồi tính tiền bằng mã chung HOPQUA
  const hq = require('./hop-qua'), qua = body.coupon ? hq.tim(body.coupon) : null, kq = qua && hq.kiem(qua, body.phone);
  if (kq && !kq.ok && orderCode) throw new Error(kq.msg);
  if (qua) b.coupon = kq.ok ? hq.MA_CHUNG : '';
  else if (hq.chuan(body.coupon) === hq.MA_CHUNG) b.coupon = 'KHONGCOMANAY'; // mã chung không cho gõ tay
  let q, summary = null;
  if (orderCode) {
    const k = await km.placeOrder(orderCode, b, user);
    if (!k.ok) throw new Error(k.msg);
    q = toPolomeQuote(k.quote); summary = k.summary;
  } else q = await km.quote(b, user);
  q.errors = [...base.errors, ...(q.errors || [])];
  if (qua) {
    if (q.coupon === hq.MA_CHUNG) q.coupon = qua.code;
    q.couponMsg = kq.ok ? String(q.couponMsg || '').replaceAll(hq.MA_CHUNG, qua.code) : kq.msg;
    if (summary) summary = JSON.parse(JSON.stringify(summary).replaceAll(hq.MA_CHUNG, qua.code));
  }
  // Ảnh phân loại (10/12/2026): dòng giỏ hiện ảnh của phân loại khách chọn (gói 09 chỉ biết ảnh chính của SP)
  if (Array.isArray(q.lines)) q.lines = q.lines.map(l => { const b = base.lines.find(x => x.id === Number(l.id) && x.v === (Number(l.v) || 0)); return b ? { ...l, image: b.image || l.image, noPromo: b.noPromo } : l; });
  // Gói 07: giảm giới thiệu / voucher / điểm (chương trình tắt → 0)
  const L = body.loyalty || {}, loyal = require('./tich-diem');
  const lin = { orderCode, phone: body.phone, goodsTotal: q.subtotal - q.discount, otherDiscount: q.discount, orderTotal: q.total,
    lines: base.lines.map(l => ({ productId: l.id, total: l.price * l.qty, noPromo: l.noPromo })), voucherCode: L.voucherCode, points: L.points, useReferral: L.useReferral, referralCode: L.referralCode };
  const lu = (L.voucherCode || L.points || L.useReferral) ? (orderCode ? await loyal.reserve(user, lin) : await loyal.quote(user, lin)) : null;
  if (lu && lu.ok === false && orderCode && lu.code !== 'ERROR') { await require('./khuyen-mai').orderStatusChanged(orderCode, 'cancelled'); throw new Error(lu.msg); }
  q.loyaltyDiscount = lu && lu.ok !== false ? Math.min(Math.max(0, q.subtotal - q.discount), lu.totalDiscount || 0) : 0;
  if (q.loyaltyDiscount) { q.discount += q.loyaltyDiscount; if (summary) summary.loyalty = { discount: q.loyaltyDiscount, voucher: L.voucherCode || '', points: lu.pointsUsed || 0 }; }
  const ship = await loc.quote({ province: body.province, method: body.shipMethod, subtotal: q.subtotal - q.discount, freeshipCoupon: q.shipping === 0,
    lines: base.lines.map(l => ({ slug: l.slug, qty: l.qty, price: l.price, basePrice: l.basePrice })) });
  if (ship.method === 'express') { q.shipping = ship.fee; q.freeshipMin = 0; } // hoả tốc: phí cố định, không freeship
  else if (ship.fee !== null) q.shipping = ship.fee; // phí theo cân của gói 04 (có giá phân loại) là số cuối
  q.ship = ship; q.shippingText = ship.fee === null && q.shipping ? ship.text : '';
  // CTKM Foods: các chương trình KHÔNG chạy song song → chọn bên lợi hơn cho khách (CTKM hoặc mã/flash sale/điểm)
  const baseShip = ship.fee === null ? q.shipping : ship.fee;
  const ck = require('./ctkm').apply({ shipping: ship.method === 'express' ? 0 : baseShip }, base.lines);
  if (ck) {
    const ckShip = ck.ship === null ? baseShip : ck.ship;
    const other = (base.subtotal - q.subtotal) + q.discount + Math.max(0, baseShip - q.shipping);
    if (ck.discount + (baseShip - ckShip) > other || (!other && ck.gifts.length)) {
      if (orderCode) { await km.orderStatusChanged(orderCode, 'cancelled'); if (q.loyaltyDiscount) await require('./tich-diem').release(orderCode); summary = {}; }
      const had = q.coupon || q.loyaltyDiscount;
      q.lines = base.lines; q.subtotal = base.subtotal; q.discount = ck.discount; q.shipping = ship.method === 'express' ? q.shipping : ckShip;
      q.coupon = ''; q.loyaltyDiscount = 0; q.km = {}; q.ctkm = ck;
      q.couponMsg = had ? `Đang áp dụng ${ck.name} (lợi hơn) – không dùng chung mã/ưu đãi khác` : '';
      if (summary) summary.ctkm = ck;
    }
  }
  q.total = Math.max(0, q.subtotal - q.discount) + q.shipping;
  return orderCode ? { q, summary } : q;
}

function newCode() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  for (;;) {
    const code = `DH${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}${Math.floor(1000 + Math.random() * 9000)}`;
    if (!get('SELECT 1 FROM orders WHERE code = ?', code)) return code;
  }
}

/** Giá trước giảm (giá web gạch ngang) của 1 dòng hàng; 0 = không giảm. Ghi vào đơn lúc đặt để CRM biết khách được giảm bao nhiêu. */
function giaGoc(l) {
  const p = get('SELECT price, old_price, variants FROM products WHERE id = ?', Number(l.id)); if (!p) return 0;
  const v = JSON.parse(p.variants || '[]')[Number(l.v) || 0] || p, g = Math.max(Number(v.price) || 0, Number(v.old_price) || 0);
  return g > l.price ? g : 0;
}

// Đặt hàng COD
async function createOrder(body, customer) {
  const customerId = customer && customer.id;
  const name = String(body.name || '').trim().slice(0, 100), phone = cleanPhone(body.phone);
  if (!name) throw new Error('Vui lòng nhập họ tên');
  if (!phoneOk(phone)) throw new Error('Số điện thoại chưa đúng (10 số, bắt đầu bằng 0)');
  // Gói 04: kiểm tỉnh / phường-xã / số nhà (có ô xã thì bắt buộc chọn xã)
  const addr = require('./loc-ship').checkAddress(body, { requireWard: 'ward' in body });
  if (!addr.ok) throw new Error(addr.msg);
  const province = addr.tinh, address = [addr.chiTiet, addr.xa].filter(Boolean).join(', ').slice(0, 300);
  const code = newCode();
  const { q, summary } = await quoteFull(body, customer, code);
  const km = require('./khuyen-mai'), goc = q.lines.map(l => ({ id: Number(l.id), variant: l.variant, gia: giaGoc(l) })).filter(x => x.gia);
  if (!q.lines.length || q.ship.fee === null) {
    km.orderStatusChanged(code, 'cancelled'); // trả lượt mã đã giữ
    throw new Error(!q.lines.length ? q.errors[0] || 'Giỏ hàng trống' : 'Vui lòng chọn tỉnh / thành phố để tính phí giao hàng');
  }
  const note = (q.ship.method === 'express' ? '🚀 Giao hoả tốc. ' : '') + String(body.note || '');

  try { return tx(() => {
    const hq = require('./hop-qua'), qua = q.coupon && hq.tim(q.coupon), kq = qua && hq.kiem(qua, phone);
    if (kq && !kq.ok) throw new Error(kq.msg); // 2 đơn cùng lúc dùng 1 mã quà → đơn sau bị chặn
    // Khách hàng: tìm theo SĐT, chưa có thì tạo
    let cus = customerId ? get('SELECT * FROM customers WHERE id = ?', customerId) : get('SELECT * FROM customers WHERE phone = ?', phone);
    if (!cus) cus = { id: insert('customers', { name, phone, email: body.email || '', address, province }) };
    else run("UPDATE customers SET name = COALESCE(NULLIF(name,''), ?), address = ?, province = ? WHERE id = ?", name, address, province, cus.id);

    const orderId = insert('orders', {
      code, customer_id: cus.id, name, phone, email: String(body.email || '').slice(0, 100), address, province,
      note: note.slice(0, 500), subtotal: q.subtotal, discount: q.discount, shipping: q.shipping, total: q.total, coupon: q.coupon, payment: body.payment === 'bank' ? 'bank' : 'cod', client_order_id: String(body.clientOrderId || '').slice(0, 60), promo: JSON.stringify({ ...(summary || {}), ...(goc.length ? { goc } : {}) }),
    });
    for (const l of q.lines) {
      insert('order_items', { order_id: orderId, product_id: l.id, name: l.name, variant: l.variant, image: l.image, price: l.price, qty: l.qty });
      run('UPDATE products SET stock = stock - ?, sold = sold + ? WHERE id = ?', l.qty, l.qty, l.id);
    }
    insert('order_logs', { order_id: orderId, status: 'pending', note: 'Khách đặt hàng', by_user: 'Khách' });
    return { code, total: q.total, q, phone };
  }); } catch (e) { km.orderStatusChanged(code, 'cancelled'); if (q.loyaltyDiscount) require('./tich-diem').release(code); throw e; }
  finally { if (q.loyaltyDiscount && get('SELECT 1 FROM orders WHERE code = ?', code)) require('./tich-diem').orderCreated(code); }
}

// Đổi trạng thái đơn; huỷ thì hoàn kho, mở lại từ huỷ thì trừ kho lại
function setOrderStatus(id, status, note, by) {
  if (!STATUS[status]) throw new Error('Trạng thái không hợp lệ');
  const o = get('SELECT * FROM orders WHERE id = ?', id); if (!o) throw new Error('Không tìm thấy đơn');
  if (o.status === status && !note) return;
  tx(() => {
    const items = all('SELECT * FROM order_items WHERE order_id = ?', id);
    const sign = status === 'cancelled' && o.status !== 'cancelled' ? 1 : (o.status === 'cancelled' && status !== 'cancelled' ? -1 : 0);
    for (const it of items) if (sign) run('UPDATE products SET stock = stock + ?, sold = MAX(0, sold - ?) WHERE id = ?', sign * it.qty, sign * it.qty, it.product_id);
    run("UPDATE orders SET status = ?, updated_at = datetime('now','localtime') WHERE id = ?", status, id);
    insert('order_logs', { order_id: id, status, note: note || '', by_user: by || '' });
  });
  if (o.status !== status) require('./aff').statusChanged(o.code, status);
  if (by !== 'CRM') require('./crm').notify('order.status', o.code); // báo CRM, trừ khi chính CRM đổi
  if (o.status !== status) Promise.resolve(require('./bao-cao').orderStatusChanged(o.code, { done: 'delivered' }[status] || status, { from: o.status, by })).catch(() => {}); // lịch sử trạng thái (gói 10)
  if (status === 'cancelled' && o.status !== 'cancelled') require('./khuyen-mai').orderStatusChanged(o.code, 'cancelled'); // trả lượt mã
  if (o.status !== status) require('./bao-don').notifyStatusChange(o.code, o.status, status, by); // gói 15
  if (o.status !== status) require('./tich-diem').orderStatusChanged(o.code, { done: 'delivered', confirmed: 'confirmed', shipping: 'confirmed' }[status] || status, { finalTotal: o.total }); // gói 07: điểm, voucher, thưởng giới thiệu
}

module.exports = { STATUS, prep, listProducts, productBySlug, categories, checkCoupon, quote, quoteFull, createOrder, setOrderStatus };
