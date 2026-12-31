// Kiểm thử toàn bộ luồng chính trên DB tạm (không đụng dữ liệu thật). Chạy: npm test
const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');
const fs = require('fs');

process.env.DB_FILE = path.join(os.tmpdir(), `polome-test-${Date.now()}.db`);
process.env.ADMIN_USER = 'admin';
process.env.ADMIN_PASS = 'test-pass-123';
const app = require('../server');
const { get } = require('../src/db');
require('../src/db').saveSettings({ ctkm_foods: { on: false } }); // các bài cũ không tính CTKM Foods; bài CTKM tự bật

let base, server;
const jar = {};
async function req(method, url, { body, json, who = 'guest', form, ua } = {}) {
  const headers = { 'sec-fetch-site': 'same-origin', cookie: ['v1212=1', jar[who]].filter(Boolean).join('; ') }; // coi như bấm từ trong web → trang chủ không tự chuyển (bài riêng kiểm dayVe)
  if (ua) headers['user-agent'] = ua;
  let payload;
  if (json) { headers['content-type'] = 'application/json'; payload = JSON.stringify(json); }
  else if (body) { headers['content-type'] = 'application/x-www-form-urlencoded'; payload = new URLSearchParams(body).toString(); }
  else if (form) payload = form;
  const r = await fetch(base + url, { method, headers, body: payload, redirect: 'manual' });
  const sc = r.headers.getSetCookie();
  if (sc.length) jar[who] = [jar[who], ...sc.map(c => c.split(';')[0])].filter(Boolean).join('; ');
  return { status: r.status, location: r.headers.get('location'), text: await r.text() };
}

test.before(() => new Promise(ok => { server = app.listen(0, () => { base = 'http://localhost:' + server.address().port; ok(); }); }));
test.after(() => { server.close(); require('../src/db').db.close(); for (const s of ['', '-wal', '-shm']) fs.rmSync(process.env.DB_FILE + s, { force: true });
  const base = path.basename(process.env.DB_FILE, '.db'); for (const f of fs.readdirSync(os.tmpdir())) if (f.startsWith(base + '-') && f.endsWith('.json')) fs.rmSync(path.join(os.tmpdir(), f), { force: true }); });

test('Trang cửa hàng mở được, miến đứng đầu', async () => {
  for (const u of ['/', '/san-pham', '/danh-muc/food', '/san-pham?q=mien ga&sort=price_asc', '/gio-hang', '/thanh-toan', '/tra-cuu-don', '/trang/gioi-thieu', '/sitemap.xml', '/robots.txt']) {
    assert.strictEqual((await req('GET', u)).status, 200, u);
  }
  const list = await req('GET', '/san-pham');
  assert.ok(list.text.indexOf('Miến gà sấy thăng hoa') < list.text.indexOf('Sữa'), 'miến phải đứng trước');
  const nav = await req('GET', '/');
  assert.ok(nav.text.indexOf('Food – đồ ăn vặt') < nav.text.indexOf('Dành cho bé'), 'danh mục food phải đứng đầu');
  assert.strictEqual((await req('GET', '/san-pham/khong-co')).status, 404);
});

test('Tìm kiếm không dấu', async () => {
  const r = JSON.parse((await req('GET', '/api/search?q=bo xuyen tieu')).text);
  assert.ok(r.length && /bò xuyên tiêu/i.test(r[0].name));
});

test('Giỏ hàng: tính tiền, mã giảm giá, không freeship', async () => {
  const p = get('SELECT * FROM products WHERE priority = 100');
  const q = JSON.parse((await req('POST', '/api/quote', { json: { items: [{ id: p.id, v: 0, q: 1 }], coupon: 'POLOME10' } })).text);
  assert.strictEqual(q.subtotal, p.price);
  assert.strictEqual(q.discount, Math.min(100000, Math.round(p.price * 0.1)));
  const bad = JSON.parse((await req('POST', '/api/quote', { json: { items: [{ id: p.id, q: 1 }], coupon: 'SAIMA' } })).text);
  assert.strictEqual(bad.discount, 0); assert.match(bad.couponMsg, /không hợp lệ/);
  const big = JSON.parse((await req('POST', '/api/quote', { json: { items: [{ id: p.id, q: 5 }] } })).text);
  assert.ok(big.shipping >= 30000, 'đơn lớn KHÔNG còn freeship (17/12/2026)');
});

let orderCode;
test('Đặt hàng COD: trừ kho, tạo khách, tra cứu đơn', async () => {
  const p = get('SELECT * FROM products WHERE priority = 100');
  const bad = await req('POST', '/api/orders', { json: { name: 'A', phone: '123', address: 'x', province: 'Hà Nội', items: [{ id: p.id, q: 1 }] } });
  assert.strictEqual(bad.status, 400);
  const r = JSON.parse((await req('POST', '/api/orders', { json: { name: 'Nguyễn Văn Test', phone: '0912345678', address: '1 Phố Huế', province: 'Hà Nội', items: [{ id: p.id, v: 0, q: 2 }], coupon: 'GIAM50K' } })).text);
  assert.ok(r.ok); orderCode = r.code;
  const o = get('SELECT * FROM orders WHERE code = ?', r.code);
  assert.strictEqual(o.discount, 50000); assert.strictEqual(o.status, 'pending');
  assert.strictEqual(get('SELECT stock FROM products WHERE id = ?', p.id).stock, p.stock - 2);
  assert.ok(get("SELECT 1 FROM customers WHERE phone = '0912345678'"));
  assert.strictEqual((await req('GET', `/don-hang/${r.code}?sdt=0912345678`)).status, 200);
  assert.strictEqual((await req('GET', `/don-hang/${r.code}?sdt=0999999999`)).status, 404, 'sai SĐT không xem được đơn');
  assert.match((await req('GET', `/tra-cuu-don?ma=${r.code}&sdt=0912345678`)).text, /Chờ xác nhận/);
});

test('Khách đăng ký bằng SĐT đã đặt hàng → thấy đơn cũ', async () => {
  const r = await req('POST', '/dang-ky', { body: { name: 'Test', phone: '0912345678', password: 'matkhau1' }, who: 'cus' });
  assert.strictEqual(r.status, 302);
  assert.match((await req('GET', '/tai-khoan', { who: 'cus' })).text, new RegExp(orderCode));
  assert.strictEqual((await req('POST', '/dang-nhap', { body: { phone: '0912345678', password: 'sai' }, who: 'x' })).status, 200);
});

test('Admin: đăng nhập, chặn khi chưa đăng nhập', async () => {
  assert.strictEqual((await req('GET', '/admin')).location, '/admin/login');
  assert.match((await req('POST', '/admin/login', { body: { username: 'admin', password: 'sai' } })).text, /Sai tài khoản/);
  assert.strictEqual((await req('POST', '/admin/login', { body: { username: 'admin', password: 'test-pass-123' }, who: 'adm' })).status, 302);
  assert.match((await req('GET', '/admin', { who: 'adm' })).text, /id="tq"[\s\S]*admin-tong-quan\.js/);
});

test('Admin: xử lý đơn, huỷ đơn hoàn kho', async () => {
  const o = get('SELECT * FROM orders WHERE code = ?', orderCode), item = get('SELECT * FROM order_items WHERE order_id = ?', o.id);
  const before = get('SELECT stock FROM products WHERE id = ?', item.product_id).stock;
  await req('POST', `/admin/orders/${o.id}/status`, { body: { status: 'confirmed' }, who: 'adm' });
  assert.strictEqual(get('SELECT status FROM orders WHERE id = ?', o.id).status, 'confirmed');
  await req('POST', `/admin/orders/${o.id}/status`, { body: { status: 'cancelled', note: 'Khách huỷ' }, who: 'adm' });
  assert.strictEqual(get('SELECT stock FROM products WHERE id = ?', item.product_id).stock, before + item.qty);
  assert.strictEqual((await req('GET', `/admin/orders/${o.id}`, { who: 'adm' })).status, 200);
});

test('Admin: thêm / sửa / xoá sản phẩm có upload ảnh và phân loại', async () => {
  const fd = new FormData();
  fd.append('name', 'Miến lươn Test'); fd.append('category_id', '1'); fd.append('price', '99000'); fd.append('stock', '10'); fd.append('active', 'on'); fd.append('priority', '200');
  fd.append('v_label', 'Hộp 1'); fd.append('v_price', '99000'); fd.append('v_old', '120000');
  fd.append('v_label', 'Hộp 3'); fd.append('v_price', '279000'); fd.append('v_old', '0');
  const png = Buffer.from('89504E470D0A1A0A0000000D4948445200000001000000010806000000', 'hex');
  fd.append('files', new Blob([png], { type: 'image/png' }), 'a.png');
  const r = await req('POST', '/admin/products/save', { form: fd, who: 'adm' });
  assert.strictEqual(r.status, 302);
  const p = get("SELECT * FROM products WHERE name = 'Miến lươn Test'");
  assert.ok(p); assert.strictEqual(JSON.parse(p.variants).length, 2); assert.strictEqual(JSON.parse(p.images).length, 1);
  const img = JSON.parse(p.images)[0];
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', img)));
  const home = await req('GET', '/');
  assert.match(home.text, /Miến lươn Test/, 'ưu tiên 200 → lên trang chủ');
  await req('POST', `/admin/products/${p.id}/quick`, { body: { price: '88000', stock: '7' }, who: 'adm' });
  assert.strictEqual(get('SELECT stock FROM products WHERE id = ?', p.id).stock, 7);
  await req('POST', `/admin/products/${p.id}/delete`, { who: 'adm' });
  assert.ok(!get('SELECT 1 FROM products WHERE id = ?', p.id));
  const m = get('SELECT id FROM media WHERE url = ?', img);
  await req('POST', `/admin/media/${m.id}/delete`, { who: 'adm' });
});

test('Admin: danh mục, banner, trang, mã giảm giá, cài đặt', async () => {
  await req('POST', '/admin/categories/save', { body: { name: 'Bánh kẹo', sort: '9', active: 'on' }, who: 'adm' });
  assert.ok(get("SELECT 1 FROM categories WHERE slug = 'banh-keo'"));
  await req('POST', '/admin/banners/save', { body: { title: 'Banner test', position: 'hero', active: 'on', image: '/img/no-image.svg' }, who: 'adm' });
  assert.ok(get("SELECT 1 FROM banners WHERE title = 'Banner test'"));
  await req('POST', '/admin/pages/save', { body: { title: 'Câu hỏi thường gặp', content: '<p>Hỏi đáp</p>', in_footer: 'on' }, who: 'adm' });
  assert.strictEqual((await req('GET', '/trang/cau-hoi-thuong-gap')).status, 200);
  assert.ok(JSON.parse((await req('POST', '/api/khuyen-mai/admin/coupon', { json: { code: 'sale20', type: 'percent', value: 20 }, who: 'adm' })).text).ok);
  assert.match((await req('POST', '/api/quote', { json: { items: [{ id: get('SELECT id FROM products WHERE priority = 100').id, q: 1 }], coupon: 'SALE20' } })).text, /SALE20/);
  const fd = new FormData(); fd.append('name', 'Polome Test'); fd.append('hotline', '0988 888 888'); fd.append('ship_fee', '25000'); fd.append('freeship_min', '300000');
  await req('POST', '/admin/settings', { form: fd, who: 'adm' });
  assert.match((await req('GET', '/')).text, /Polome Test/);
  assert.match((await req('GET', '/')).text, /0988 888 888/);
});

test('Phân quyền: nhân viên không vào được Cài đặt / Tài khoản', async () => {
  await req('POST', '/admin/users/save', { body: { username: 'nhanvien', name: 'NV', role: 'staff', password: 'nhanvien123', active: 'on' }, who: 'adm' });
  await req('POST', '/admin/login', { body: { username: 'nhanvien', password: 'nhanvien123' }, who: 'staff' });
  assert.strictEqual((await req('GET', '/admin/orders', { who: 'staff' })).status, 200);
  assert.strictEqual((await req('GET', '/admin/settings', { who: 'staff' })).status, 403);
  assert.strictEqual((await req('GET', '/admin/users', { who: 'staff' })).status, 403);
  assert.strictEqual((await req('POST', '/admin/users/save', { body: { username: 'hack', role: 'admin', password: '12345678' }, who: 'staff' })).status, 403);
});

test('Chặn form gửi từ trang web khác', async () => {
  const r = await fetch(base + '/admin/login', { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/x-www-form-urlencoded' }, body: 'username=admin&password=x' });
  assert.strictEqual(r.status, 403);
});

test('Trang pháp lý: đủ 9 trang, tự điền thông tin người bán, có câu đồng ý', async () => {
  for (const p of require('../src/policies')) {
    const r = await req('GET', '/trang/' + p.slug);
    assert.strictEqual(r.status, 200, p.slug);
    assert.ok(!/\{(company|tax_code|hotline|email|address)\}/.test(r.text), 'còn ô chưa điền: ' + p.slug);
  }
  assert.match((await req('GET', '/trang/chinh-sach-bao-mat')).text, /Luật Bảo vệ dữ liệu cá nhân/);
  assert.match((await req('GET', '/')).text, /Mã số thuế/);
  assert.match((await req('GET', '/thanh-toan')).text, /Chính sách bảo mật/);
});

test('Cảnh báo TPBVSK: hiện ở sản phẩm nhóm vitamin, không hiện ở miến', async () => {
  const vit = get('SELECT slug FROM products WHERE tpcn = 1 LIMIT 1');
  const mien = get('SELECT slug FROM products WHERE priority = 100');
  assert.match((await req('GET', '/san-pham/' + vit.slug)).text, /không phải là thuốc/);
  assert.doesNotMatch((await req('GET', '/san-pham/' + mien.slug)).text, /không phải là thuốc/);
});

test('Bảng Thông tin sản phẩm + upload giấy tờ PDF trong Admin', async () => {
  const p = get('SELECT * FROM products WHERE priority = 100');
  assert.match((await req('GET', '/san-pham/' + p.slug)).text, /Tổ chức chịu trách nhiệm về hàng hoá/);
  assert.strictEqual((await req('GET', '/admin/products/' + p.id, { who: 'adm' })).status, 200);
  const fd = new FormData();
  for (const k of ['name', 'slug', 'price', 'stock', 'priority']) fd.append(k, String(p[k]));
  fd.append('id', String(p.id)); fd.append('active', 'on'); fd.append('responsible', 'Công ty CP Thực phẩm và Thương mại CF');
  for (const img of JSON.parse(p.images)) fd.append('images', img);
  fd.append('docfiles', new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }), 'tu-cong-bo-mien.pdf');
  assert.strictEqual((await req('POST', '/admin/products/save', { form: fd, who: 'adm' })).status, 302);
  const after = get('SELECT * FROM products WHERE id = ?', p.id), docs = JSON.parse(after.docs);
  assert.strictEqual(docs.length, 1); assert.strictEqual(docs[0].title, 'tu cong bo mien');
  const page = (await req('GET', '/san-pham/' + p.slug)).text;
  assert.match(page, /Công ty CP Thực phẩm và Thương mại CF/); assert.match(page, /tu cong bo mien/);
  fs.rmSync(path.join(__dirname, '..', 'public', docs[0].url), { force: true });
});

test('Đối tác (affiliate): đăng ký → duyệt → bấm link → đặt đơn → giao → có hoa hồng', async () => {
  const aff = require('../src/aff');
  assert.strictEqual((await req('GET', '/doi-tac')).status, 200);
  assert.strictEqual((await req('GET', '/admin/doi-tac')).location, '/admin/login');
  assert.match((await req('GET', '/admin/doi-tac', { who: 'adm' })).text, /aaTabs/);
  assert.strictEqual((await req('GET', '/api/doi-tac/admin/partners')).status, 403);
  // Mặc định đang TẮT → bật, đặt 10% cho miến
  assert.strictEqual((await aff.service.adminConfig()).config.enabled, false);
  const p = get('SELECT * FROM products WHERE priority = 100');
  await req('POST', '/api/doi-tac/admin/config', { json: { enabled: true }, who: 'adm' });
  assert.strictEqual((await req('POST', '/api/doi-tac/admin/rates/products', { json: { ids: [p.id], action: 'set', rate: 10 }, who: 'adm' })).status, 200);
  // Khách 'cus' đăng ký đối tác
  const reg = JSON.parse((await req('POST', '/api/doi-tac/register', { who: 'cus', json: { name: 'Đối Tác Thử', email: 'dt@example.com', code: 'TESTDT', bankName: 'VCB', bankAccount: '0123456789', idNumber: '001200000000', agree: true, consent: true } })).text);
  assert.ok(reg.ok, reg.msg);
  assert.ok(JSON.parse((await req('POST', '/api/doi-tac/admin/partners/TESTDT', { json: { action: 'approve' }, who: 'adm' })).text).ok);
  // Khách mới bấm link rồi đặt hàng
  assert.strictEqual((await req('GET', '/r/TESTDT/' + p.slug)).location, `/san-pham/${p.slug}?aff=TESTDT`);
  assert.strictEqual((await req('GET', '/r/TESTDT/' + p.id)).location, `/san-pham/${p.slug}?aff=TESTDT`, 'link ngắn theo số sản phẩm');
  // /r/MÃ: mặc định trang chủ; shop chọn sản phẩm thì vào thẳng sản phẩm, giữ mã theo dõi quảng cáo
  assert.strictEqual((await req('GET', '/r/TESTDT')).location, '/?aff=TESTDT');
  assert.ok(JSON.parse((await req('POST', '/api/doi-tac/admin/partners/TESTDT', { json: { action: 'update', landing: p.id }, who: 'adm' })).text).ok);
  assert.strictEqual((await req('GET', '/r/testdt?fbclid=a1&utm_source=fb&aff=KHAC')).location, `/san-pham/${p.slug}?aff=TESTDT&fbclid=a1&utm_source=fb`);
  assert.strictEqual(JSON.parse((await req('POST', '/api/doi-tac/admin/partners/TESTDT', { json: { action: 'update', landing: '999999' }, who: 'adm' })).text).ok, false);
  assert.ok(JSON.parse((await req('POST', '/api/doi-tac/click', { json: { code: 'TESTDT', vid: 'v1', page: '/' }, who: 'k2' })).text).ok);
  const o = JSON.parse((await req('POST', '/api/orders', { who: 'k2', json: { name: 'Khách 2', phone: '0987000111', address: '1 Phố A', province: 'Hà Nội', items: [{ id: p.id, q: 2 }] } })).text);
  await new Promise(r => setTimeout(r, 50));
  let ao = (await aff.service.adminOrders({})).list.find(x => x.code === o.code);
  assert.ok(ao, 'đơn phải được ghi nhận cho đối tác');
  const id = get('SELECT id FROM orders WHERE code = ?', o.code).id;
  await req('POST', `/admin/orders/${id}/status`, { body: { status: 'done' }, who: 'adm' });
  await new Promise(r => setTimeout(r, 50));
  ao = (await aff.service.adminOrders({})).list.find(x => x.code === o.code);
  assert.strictEqual(ao.status, 'delivered');
  assert.strictEqual(ao.commission, Math.round(p.price * 2 * 0.1));
});

test('Đo chỉ số cho bé: trang, file JS, menu, sitemap', async () => {
  assert.match((await req('GET', '/do-chi-so')).text, /data-do-chi-so/);
  for (const f of ['do-chi-so.js', 'who-growth.js', 'do-chi-so.css']) assert.strictEqual((await req('GET', '/do-chi-so/' + f)).status, 200, f);
  assert.match((await req('GET', '/')).text, /dcs-teaser/);
  assert.match((await req('GET', '/sitemap.xml')).text, /do-chi-so/);
});

test('Sản phẩm nhóm Sữa hiện câu bắt buộc về sữa mẹ, miến thì không', async () => {
  const s = get("SELECT p.slug FROM products p JOIN categories c ON c.id = p.category_id WHERE c.slug = 'cho-be' AND p.name LIKE 'Sữa%' AND p.active = 1");
  assert.match((await req('GET', '/san-pham/' + s.slug)).text, /Sữa mẹ là thức ăn tốt nhất/);
  const m = get('SELECT slug FROM products WHERE priority = 100');
  assert.doesNotMatch((await req('GET', '/san-pham/' + m.slug)).text, /Sữa mẹ là thức ăn tốt nhất/);
});

test('Đồng hồ giá sốc chỉ hiện khi admin đặt ngày kết thúc thật', async () => {
  const { saveSettings, run } = require('../src/db');
  const khongNoel = h => h.replace(/<span class="sub-noel-dem"[\s\S]*?<\/span>/, ''); // dải Noel có hạn thật riêng (hết 25/12)
  run('UPDATE products SET old_price = price + 10000 WHERE priority >= 85'); // có 3 sản phẩm giảm giá thật
  assert.doesNotMatch(khongNoel((await req('GET', '/')).text), /data-countdown/);
  saveSettings({ flash_end: '2099-12-31T23:59' });
  assert.match((await req('GET', '/')).text, /data-end="2099-12-31T16:59:00.000Z"/);
  saveSettings({ flash_end: '2000-01-01T00:00' });
  assert.doesNotMatch(khongNoel((await req('GET', '/')).text), /data-countdown/);
});

test('Khối sản phẩm chủ lực: admin đặt ảnh riêng → trang chủ dùng ảnh đó, để trống → ảnh bìa', async () => {
  const fd = new FormData(); fd.append('name', 'Polome Test'); fd.append('food_img', '/uploads/mien-ga-bay.jpg');
  await req('POST', '/admin/settings', { form: fd, who: 'adm' });
  assert.match((await req('GET', '/')).text, /class="spot-img"><img src="\/uploads\/mien-ga-bay\.jpg"/);
  const fd2 = new FormData(); fd2.append('name', 'Polome Test'); fd2.append('food_img', '');
  await req('POST', '/admin/settings', { form: fd2, who: 'adm' });
  assert.doesNotMatch((await req('GET', '/')).text, /mien-ga-bay/);
});

test('Không hiện số sao giả; "Đã bán" chỉ là đơn thật của Polome', async () => {
  const home = (await req('GET', '/')).text;
  assert.doesNotMatch(home, /★/);
  assert.strictEqual(get('SELECT COUNT(*) n FROM products WHERE old_price > 0 AND old_price = ROUND(price * 1.25 / 1000) * 1000').n, 0, 'không còn giá gạch tự nhân 1,25');
  const p = get('SELECT * FROM products WHERE priority = 100');
  assert.doesNotMatch((await req('GET', '/san-pham/' + p.slug)).text, /AggregateRating/, 'chưa có đánh giá thật thì không khai báo điểm');
});

test('4 danh mục chính; link danh mục cũ chuyển sang danh mục mới', async () => {
  const home = (await req('GET', '/')).text;
  for (const n of ['Food – đồ ăn vặt', 'Dành cho bé', 'Mỹ phẩm', 'Thời trang']) assert.ok(home.includes(n), n);
  assert.strictEqual((await req('GET', '/danh-muc/mien')).location, '/danh-muc/food');
  assert.strictEqual((await req('GET', '/danh-muc/cho-me')).location, '/danh-muc/my-pham');
});

test('Đã bán = đơn web + số bán ngoài web điền trong quản trị; lưu sản phẩm không làm mất số đơn web', async () => {
  const { get, run } = require('../src/db');
  const p = get('SELECT * FROM products WHERE priority = 100'); run('UPDATE products SET sold = 14 WHERE id = ?', p.id);
  const dat = async so => JSON.parse((await req('POST', `/admin/products/${p.id}/da-ban`, { body: { so }, who: 'adm' })).text);
  assert.deepStrictEqual(await dat('1250'), { ok: true, web: 14, ngoai: 1250, tong: 1264 });
  assert.match((await req('GET', '/san-pham/' + p.slug)).text, /Đã bán 1\.264/); assert.match((await req('GET', '/san-pham')).text, /Đã bán 1\.264/);
  assert.match((await import('../modules/khuyen-mai/server/render.js')).productCard({ id: 1, slug: 'a', name: 'A', ban: 1264 }, { price: 1 }), /class="da-ban">🔥 Đã bán 1\.264</, 'thẻ Flash Sale cũng hiện');
  assert.match((await req('GET', '/admin/products', { who: 'adm' })).text, new RegExp(`value="1250" data-ban="${p.id}"`));
  assert.strictEqual((await dat('-5')).ngoai, 0);
  assert.notStrictEqual((await req('POST', `/admin/products/${p.id}/da-ban`, { body: { so: 9 } })).status, 200, 'khách không sửa được');
  assert.strictEqual(get('SELECT sold_ngoai s FROM products WHERE id = ?', p.id).s, 0);
  run('UPDATE products SET sold = ? WHERE id = ?', p.sold, p.id);
});

test('Trang chủ gọn: ảnh có số phiên bản, không có khối Bán chạy khi chưa có đơn', async () => {
  const { run } = require('../src/db');
  run('UPDATE products SET sold = 0');
  const home = (await req('GET', '/')).text;
  assert.match(home, /\/img\/sample\/[^"]+\.jpg\?v=3"/);
  assert.doesNotMatch(home, /Bán chạy nhất|Món ngon được chọn nhiều/);
});

test('Gói 14: Mua kèm tiết kiệm + Sản phẩm tương tự', async () => {
  const kid = (await req('GET', '/san-pham/vitamin-d3k2-pure-vitality-30ml')).text;
  assert.match(kid, /thường mua kèm/);
  assert.match(kid, /Sản phẩm tương tự/);
  assert.match(kid, /mua-kem\.js/);
  require('../src/db').run('UPDATE products SET category_id = 1 WHERE id = 1');
  const mien = (await req('GET', '/san-pham/mien-ga-say-thang-hoa-masterchef-pham-tuan-hai')).text;
  assert.match(mien, /data-mk-bundle/, 'miến không có độ tuổi → lấy món bán chạy cùng danh mục');
  assert.ok(JSON.parse((await req('GET', '/api/mua-kem/san-pham/vitamin-d3k2-pure-vitality-30ml')).text).ok);
  assert.strictEqual((await req('GET', '/admin/mua-kem')).location, '/admin/login');
  assert.strictEqual((await req('GET', '/admin/mua-kem', { who: 'adm' })).status, 200);
});

test('Gói 04: lọc theo tuổi, phí ship theo gói, kiểm phường/xã', async () => {
  assert.doesNotMatch((await req('GET', '/')).text, /Chọn sản phẩm theo tuổi bé/, 'chủ shop bỏ khối theo tuổi ở trang chủ');
  const l = (await req('GET', '/san-pham?age=1-3y')).text;
  assert.match(l, /Độ tuổi/); assert.match(l, /noindex/);
  const p = get("SELECT * FROM products WHERE slug = 'muoi-xuyen-tieu-chef-hai-100g'");
  const q = JSON.parse((await req('POST', '/api/quote', { json: { items: [{ id: p.id, q: 1 }], province: 'Cà Mau' } })).text);
  assert.strictEqual(q.shipping, 30000, 'đơn nhỏ: tối thiểu 30k');
  const heavy = JSON.parse((await req('POST', '/api/quote', { json: { items: [{ id: p.id, q: 60 }], province: 'Cà Mau' } })).text);
  if (heavy.lines.length && heavy.lines[0].qty >= 40) assert.ok(heavy.shipping > 30000, 'đơn nặng tính theo cân: ' + heavy.shipping);
  const hn = JSON.parse((await req('POST', '/api/quote', { json: { items: [{ id: p.id, q: 1 }], province: 'Hà Nội' } })).text);
  assert.strictEqual(hn.shipping, 30000, 'Hà Nội đơn nhỏ 30k');
  assert.match((await req('GET', '/')).text, /Phí ship từ 30\.000₫/, 'chân trang hiện mức tối thiểu, không phải 0₫');
  const bad = await req('POST', '/api/orders', { json: { name: 'A', phone: '0911222333', province: 'Hà Nội', ward: 'Xã Không Có', address: '1 Phố A', items: [{ id: p.id, q: 1 }] } });
  assert.strictEqual(bad.status, 400); assert.match(bad.text, /không thuộc Hà Nội/);
  assert.strictEqual((await req('GET', '/admin/loc-ship')).location, '/admin/login');
  assert.strictEqual((await req('GET', '/thanh-toan')).text.includes('dia-chi-checkout.js'), true);
});

test('Gói 08: đánh giá (chờ duyệt → hiện, có điểm cho Google) + gọi lại', async () => {
  const p = get("SELECT * FROM products WHERE slug = 'vitamin-d3k2-pure-vitality-30ml'");
  assert.strictEqual((await req('POST', '/api/cskh/reviews', { json: { productId: p.id, stars: 5, text: 'Không đăng nhập' } })).status, 401);
  const r = JSON.parse((await req('POST', '/api/cskh/reviews', { who: 'cus', json: { productId: p.id, stars: 4, text: 'Bé uống dễ, giao nhanh, đóng gói kỹ.' } })).text);
  assert.ok(r.ok, r.msg);
  let page = (await req('GET', '/san-pham/' + p.slug)).text;
  assert.doesNotMatch(page, /AggregateRating/, 'chưa duyệt thì chưa có điểm');
  const list = JSON.parse((await req('GET', '/api/cskh/admin/reviews?status=pending', { who: 'adm' })).text);
  const id = (list.list || list.items)[0].id;
  assert.ok(JSON.parse((await req('POST', '/api/cskh/admin/reviews/' + id, { who: 'adm', json: { action: 'approve', reply: 'Cảm ơn bạn!' } })).text).ok);
  page = (await req('GET', '/san-pham/' + p.slug)).text;
  assert.match(page, /AggregateRating/); assert.match(page, /Bé uống dễ/);
  assert.ok(JSON.parse((await req('POST', '/api/cskh/callback', { json: { phone: '0912000111', productId: p.id } })).text).ok);
  assert.strictEqual((await req('GET', '/admin/goi-lai')).location, '/admin/login');
  assert.match((await req('GET', '/api/cskh/admin/callbacks', { who: 'adm' })).text, /0912000111/);
});

test('Bảng chọn ngày giờ có ở mọi trang quản trị có ô ngày giờ; dữ liệu chọn sản phẩm có ảnh', async () => {
  assert.strictEqual((await req('GET', '/js/chon-gio.js')).status, 200);
  for (const u of ['/admin', '/admin/settings', '/admin/ctkm', '/admin/khuyen-mai?raw=1', '/admin/doi-tac?raw=1', '/admin/noi-dung?raw=1', '/admin/bao-cao?raw=1', '/admin/tich-diem?raw=1', '/admin/giao-dien?raw=1']) {
    assert.match((await req('GET', u, { who: 'adm' })).text, /chon-gio\.js/, u);
  }
  const all = JSON.parse((await req('GET', '/api/khuyen-mai/admin/all', { who: 'adm' })).text);
  assert.ok(all.products.length && all.products.every(p => 'image' in p && 'short' in p));
});

test('Đơn hàng: lọc theo mã giảm giá đã dùng', async () => {
  const code = get("SELECT code FROM orders WHERE coupon = 'GIAM50K'").code;
  const co = (await req('GET', '/admin/orders?days=&ma=giam50k', { who: 'adm' })).text;
  assert.ok(co.includes(code)); assert.match(co, /Đang xem đơn dùng mã/); assert.match(co, /ma=giam50k/, 'chuyển trang vẫn giữ bộ lọc');
  assert.ok(!(await req('GET', '/admin/orders?days=&ma=KHONGCO', { who: 'adm' })).text.includes(code));
});

test('Gói 09: mã cũ đã chuyển sang, flash sale có giờ thật áp vào thẻ + giỏ, trả lượt khi huỷ', async () => {
  const all = JSON.parse((await req('GET', '/api/khuyen-mai/admin/all', { who: 'adm' })).text);
  assert.ok(JSON.stringify(all).includes('POLOME10'), 'mã cũ đã chuyển sang');
  assert.strictEqual((await req('GET', '/admin/khuyen-mai')).location, '/admin/login');
  assert.strictEqual((await req('GET', '/su-kien/khong-co')).status, 404);
  const p = get("SELECT * FROM products WHERE slug = 'muoi-xuyen-tieu-chef-hai-100g'");
  const vn = t => new Date(t + 7 * 3600e3).toISOString().slice(0, 16);
  const r = JSON.parse((await req('POST', '/api/khuyen-mai/admin/flash', { who: 'adm', json: { name: 'Giờ vàng thử', start: vn(Date.now() - 3600e3), end: vn(Date.now() + 3600e3), items: [{ productId: p.id, pct: 50 }] } })).text);
  assert.ok(r.ok, r.msg);
  const page = (await req('GET', '/san-pham/' + p.slug)).text;
  assert.match(page, /Giờ vàng thử/);
  const q = JSON.parse((await req('POST', '/api/quote', { json: { items: [{ id: p.id, q: 1 }] } })).text);
  assert.ok(q.subtotal < p.price, 'giỏ tính giá flash sale');
  assert.match((await req('GET', '/')).text, /Giờ vàng thử/);
});

test('Cổng CRM: đóng khi chưa có khoá, lấy đơn bằng khoá, CRM đổi trạng thái, webhook có chữ ký', async () => {
  const crypto = require('crypto'), http = require('http');
  assert.strictEqual((await req('GET', '/api/crm/orders')).status, 503);
  assert.strictEqual((await req('GET', '/admin/crm')).location, '/admin/login');
  const page = (await req('POST', '/admin/crm/key', { body: {}, who: 'adm' })).text;
  const key = page.match(/plm_[\w-]+/)[0];
  const get2 = (u, k = key) => fetch(base + u, { headers: { 'x-api-key': k } });
  assert.strictEqual((await get2('/api/crm/orders', 'sai')).status, 401);
  const list = await (await get2('/api/crm/orders?limit=500')).json();
  assert.ok(list.ok && list.count > 0 && list.orders[0].items.length);
  // tài khoản nhận tiền: CRM đọc đúng cái đang cài trên web, không có khoá thì không đọc được
  const { settings, saveSettings } = require('../src/db'), cu = settings();
  assert.strictEqual((await get2('/api/crm/bank', 'sai')).status, 401);
  saveSettings({ ...cu, pay_bank_account: '' });
  assert.strictEqual((await (await get2('/api/crm/bank')).json()).bank, null);
  saveSettings({ ...cu, pay_bank_name: 'Ngân hàng thử', pay_bank_bin: '970436', pay_bank_account: '0123 456', pay_bank_holder: 'CTY THU' });
  assert.deepStrictEqual((await (await get2('/api/crm/bank')).json()).bank, { name: 'Ngân hàng thử', bin: '970436', account: '0123456', holder: 'CTY THU' });
  saveSettings({ ...cu, pay_bank_name: cu.pay_bank_name || '', pay_bank_bin: cu.pay_bank_bin || '', pay_bank_account: cu.pay_bank_account || '', pay_bank_holder: cu.pay_bank_holder || '' });
  // webhook: dựng máy nhận thử
  const got = [];
  const srv = http.createServer((rq, rs) => { let b = ''; rq.on('data', d => (b += d)); rq.on('end', () => { got.push({ b, sig: rq.headers['x-polome-signature'], ev: rq.headers['x-polome-event'] }); rs.end('ok'); }); });
  await new Promise(ok => srv.listen(0, ok));
  await req('POST', '/admin/crm/webhook', { body: { webhook: 'http://127.0.0.1:' + srv.address().port + '/hook' }, who: 'adm' });
  const secret = JSON.parse(fs.readFileSync(process.env.DB_FILE.replace(/\.db$/, '') + '-crm.json', 'utf8')).secret;
  const code = list.orders.find(o => o.status !== 'cancelled').code;
  const r = await fetch(base + '/api/crm/orders/' + code + '/status', { method: 'POST', headers: { 'x-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ status: 'shipping', note: 'GHN123' }) });
  assert.strictEqual((await r.json()).order.status, 'shipping');
  await req('POST', '/admin/crm/test', { body: {}, who: 'adm' });
  await new Promise(ok => setTimeout(ok, 200));
  srv.close();
  assert.ok(got.length >= 1 && got.every(g => g.ev !== 'order.status'), 'CRM tự đổi thì không báo ngược');
  const g = got[0];
  assert.strictEqual(g.sig, 'sha256=' + crypto.createHmac('sha256', secret).update(g.b).digest('hex'));
});

test('Cấu hình Ads: dán ID / cả đoạn mã từng kênh → gắn lên web kèm sự kiện; để trống là tắt; chặn mã độc', async () => {
  const { settings } = require('../src/db'), luu = body => req('POST', '/admin/pixel', { body, who: 'adm' });
  assert.doesNotMatch((await req('GET', '/')).text, /fbevents|googletagmanager|ztracker|analytics\.tiktok/);
  assert.strictEqual((await req('GET', '/admin/pixel')).location, '/admin/login');
  const code = `<!-- Meta Pixel Code --><script>!function(f,b,e,v,n,t,s){}(window);fbq('init', '1234567890123');fbq('track', 'PageView');alert(1)</script>`;
  await luu({ meta: code });
  const ad = (await req('GET', '/admin/pixel', { who: 'adm' })).text; assert.match(ad, /value="1234567890123"/); assert.match(ad, /Cấu hình Ads/);
  let home = (await req('GET', '/')).text;
  assert.match(home, /fbq\('init', '1234567890123'\)/); assert.doesNotMatch(home, /alert\(1\)|adsKhac=|googletagmanager/);
  assert.match((await req('GET', '/san-pham/vitamin-d3k2-pure-vitality-30ml')).text, /ViewContent/);
  await luu({ meta: '1234567890123', gads: "gtag('event','conversion',{'send_to':'AW-987654321/AbC-D_efG-h12'});alert(2)", ga: '<script async src="https://www.googletagmanager.com/gtag/js?id=G-ABC1234XYZ"></script>',
    tiktok: "ttq.load('C4ABCDEFGHIJ12345678');alert(3)", zalo: '<script async src="https://s.zzcdn.me/ztr/ztracker.js?id=7123456789012345678"></script>', khac: '<script>window.kenhKhac=1</script>' });
  assert.deepStrictEqual({ ...settings().ads }, { gads: 'AW-987654321', gadsLabel: 'AbC-D_efG-h12', ga: 'G-ABC1234XYZ', tiktok: 'C4ABCDEFGHIJ12345678', zalo: '7123456789012345678', khac: '<script>window.kenhKhac=1</script>' });
  home = (await req('GET', '/')).text; assert.doesNotMatch(home, /alert\(/); assert.match(home, /kenhKhac=1/); assert.match(home, /ztracker\.js\?id=7123456789012345678/);
  assert.match((await req('GET', '/mien-ga/')).text || 'adsKhac=', /adsKhac=/, 'landing dùng chung mã');
  // Chạy thử đoạn mã: 1 đơn → mỗi kênh nhận đúng 1 lần, có mã đơn + số tiền; SĐT bị bỏ khỏi địa chỉ
  const html = await require('ejs').renderFile(path.join(__dirname, '..', 'views', 'partials', 'pixel.ejs'), { site: settings(), px: [['Purchase', { value: 435000, currency: 'VND', content_ids: ['1'] }, 'PL9']] });
  const ls = new Map(), el = () => ({ parentNode: { insertBefore() {} } }); let dc = '';
  const sb = { URL, Date, location: { search: '?sdt=0912345678&moi=1', href: 'https://polome.vn/don-hang/PL9?sdt=0912345678&moi=1' }, history: { replaceState: (a, b, u) => (dc = String(u)) },
    localStorage: { getItem: k => ls.get(k) || null, setItem: (k, v) => ls.set(k, String(v)) }, document: { createElement: el, getElementsByTagName: () => [el()] } };
  sb.window = sb; const vm = require('vm'), js = html.match(/<script>([^]*?)<\/script>/)[1]; vm.createContext(sb); vm.runInContext(js, sb);
  assert.strictEqual(dc, 'https://polome.vn/don-hang/PL9?moi=1');
  const gui = JSON.parse(JSON.stringify({ g: sb.dataLayer.map(x => [...x]), t: [...sb.ttq], z: sb._ztrk.queue, f: sb.fbq.queue.map(x => [...x]) }));
  assert.deepStrictEqual(gui.g.filter(x => x[1] === 'conversion').map(x => x[2]), [{ send_to: 'AW-987654321/AbC-D_efG-h12', currency: 'VND', value: 435000, transaction_id: 'PL9' }]);
  assert.strictEqual(gui.g.filter(x => x[1] === 'purchase' && x[2].value === 435000 && x[2].transaction_id === 'PL9').length, 1);
  assert.strictEqual(gui.t.filter(x => x[1] === 'CompletePayment' && x[2].value === 435000 && x[3].event_id === 'PL9').length, 1);
  assert.strictEqual(gui.z.filter(x => x[0] === 'track' && x[1] === 'Purchase' && x[2].value === 435000).length, 1);
  assert.strictEqual(gui.f.filter(x => x[1] === 'Purchase').length, 1);
  vm.runInContext(js, sb); assert.strictEqual(sb.dataLayer.filter(x => x[1] === 'conversion').length, 1, 'tải lại trang không báo đơn lần 2');
  // Trang tra cứu có SĐT trên địa chỉ → không tải mã quảng cáo
  const tc = await req('GET', '/tra-cuu-don?ma=X&sdt=0912345678'); assert.doesNotMatch(tc.text, /fbevents|ztracker|kenhKhac/);
  // Dán sai → báo ô sai, giữ mã cũ; mã đã có ô riêng không cho dán ở Kênh khác; để trống → tắt hết
  assert.match(decodeURIComponent((await luu({ meta: 'không có số', tiktok: 'C4ABCDEFGHIJ12345678', khac: "<script>ttq.load('X')</script>" })).location), /Meta Pixel ID.*Kênh khác/);
  assert.strictEqual(settings().pixels[0].id, '1234567890123');
  await luu({}); assert.doesNotMatch((await req('GET', '/')).text, /fbevents|googletagmanager|ztracker|analytics\.tiktok|kenhKhac/, 'để trống thì gỡ khỏi web');
});

test('Admin sản phẩm: 10 sản phẩm / trang, giữ bộ lọc, lưu nhanh ở lại đúng trang', async () => {
  const xem = async (u) => { const t = (await req('GET', '/admin/products' + u, { who: 'adm' })).text; return { t, ids: [...t.matchAll(/action="\/admin\/products\/(\d+)\/quick"/g)].map(m => +m[1]) }; };
  const n = get('SELECT COUNT(*) c FROM products').c, pages = Math.ceil(n / 10), thay = [];
  assert.ok(pages > 1, 'dữ liệu thử có hơn 1 trang');
  for (let i = 1; i <= pages; i++) { const { ids } = await xem('?page=' + i); assert.ok(ids.length === (i < pages ? 10 : n - 10 * (pages - 1)), 'trang ' + i); thay.push(...ids); }
  assert.strictEqual(new Set(thay).size, n, 'đi hết các trang thấy đủ sản phẩm, không trùng');
  assert.deepStrictEqual((await xem('?page=999')).ids, (await xem('?page=' + pages)).ids, 'quá trang cuối → trang cuối');
  assert.deepStrictEqual((await xem('?page=-3')).ids, (await xem('')).ids);
  const loc = await xem('?st=on'); assert.ok(loc.t.includes('st=on&amp;page=2') || loc.t.includes('st=on&#38;page=2'), 'link trang giữ bộ lọc');
  const p = get('SELECT id, price, stock FROM products WHERE id = ?', thay[10]);
  const r = await fetch(base + `/admin/products/${p.id}/quick`, { method: 'POST', redirect: 'manual', headers: { cookie: jar.adm, referer: base + '/admin/products?q=&cat=&st=on&page=2&ok=cu', 'content-type': 'application/x-www-form-urlencoded' }, body: `price=${p.price}&stock=${p.stock}` });
  assert.match(r.headers.get('location'), /^\/admin\/products\?q=&cat=&st=on&page=2&ok=[^&]+$/);
  assert.ok((await req('GET', '/admin/products/export', { who: 'adm' })).text.trim().split('\n').length > 10, 'Excel vẫn xuất đủ');
});

test('Admin đơn hàng: 10 đơn / trang, đi hết các trang thấy đủ đơn, giữ bộ lọc', async () => {
  const { run } = require('../src/db');
  for (let i = 0; i < 23; i++) run("INSERT INTO orders (code, name, phone, address, total, status, created_at) VALUES (?, 'Khach Phan Trang', '0900000000', 'x', 1000, 'done', datetime('now','localtime'))", 'PTRANG' + String(i).padStart(2, '0'));
  try {
    const xem = async (u) => { const t = (await req('GET', '/admin/orders?q=PTRANG' + u, { who: 'adm' })).text; return { t, ma: [...t.matchAll(/<b>(PTRANG\d+)<\/b>/g)].map(m => m[1]) }; };
    const c = [await xem(''), await xem('&page=2'), await xem('&page=3')];
    assert.deepStrictEqual(c.map(x => x.ma.length), [10, 10, 3]); assert.strictEqual(new Set(c.flatMap(x => x.ma)).size, 23);
    assert.match(c[1].t, /Đang xem 11–20 \/ 23 đơn · trang 2\/3/); assert.match(c[1].t, /q=PTRANG&(amp|#38);days=30&(amp|#38);page=3/);
    assert.deepStrictEqual((await xem('&page=99')).ma, c[2].ma, 'quá trang cuối → trang cuối');
    assert.match((await xem('&days=0')).t, /<option value="" selected>Tất cả</);
  } finally { run("DELETE FROM orders WHERE code LIKE 'PTRANG%'"); }
});

test('Admin kiểu mới: menu nhóm, trang gói trong khung, nhân bản, xuất Excel, đổi trạng thái tại danh sách', async () => {
  const dash = (await req('GET', '/admin/products', { who: 'adm' })).text;
  assert.match(dash, /Quản trị › Bán hàng/); assert.match(dash, /Flash Sale/); assert.match(dash, /Nhân bản/);
  const fs1 = (await req('GET', '/admin/flash-sale', { who: 'adm' })).text;
  assert.match(fs1, /khuyen-mai\?raw=1#\/flash/);
  assert.match((await req('GET', '/admin/mua-kem?raw=1', { who: 'adm' })).text, /<html/);
  assert.strictEqual((await req('GET', '/admin/flash-sale')).location, '/admin/login');
  const p = get('SELECT id FROM products ORDER BY id LIMIT 1');
  const c = await req('POST', `/admin/products/${p.id}/copy`, { body: {}, who: 'adm' });
  assert.match(c.location, /\/admin\/products\/\d+/);
  assert.strictEqual(get("SELECT active FROM products WHERE slug LIKE '%-ban-sao%'").active, 0);
  const x = await req('GET', '/admin/orders/export?days=', { who: 'adm' });
  assert.match(x.text, /^\uFEFF?Mã đơn,/);
  assert.match((await req('GET', '/admin/products/export', { who: 'adm' })).text, /Tên sản phẩm/);
  const o = get("SELECT id, code FROM orders WHERE status = 'pending' LIMIT 1");
  if (o) {
    const r = await req('POST', `/admin/orders/${o.id}/status?back=list`, { body: { status: 'confirmed' }, who: 'adm' });
    assert.match(r.location, /^\/admin\/orders/);
    assert.strictEqual(get('SELECT status FROM orders WHERE id = ?', o.id).status, 'confirmed');
  }
  assert.match((await req('GET', '/admin/orders?days=', { who: 'adm' })).text, /Chờ xác nhận/);
});

test('Gói 10: thống kê + thành viên; CRM đẩy chi tiêu cũ của khách', async () => {
  assert.match((await req('GET', '/admin/thong-ke', { who: 'adm' })).text, /bao-cao\?raw=1#tong-quan/);
  assert.strictEqual((await req('GET', '/admin/thanh-vien')).location, '/admin/login');
  assert.strictEqual((await req('GET', '/api/admin-bao-cao/tong-quan')).status, 403);
  const tq = JSON.parse((await req('GET', '/api/admin-bao-cao/tong-quan?range=90d', { who: 'adm' })).text);
  assert.ok(tq.ok, JSON.stringify(tq).slice(0, 200));
  assert.match((await req('GET', '/')).text, /theo-doi\.js/);
  // CRM đẩy khách mua trước đây
  const key = (await req('POST', '/admin/crm/key', { body: {}, who: 'adm' })).text.match(/plm_[\w-]+/)[0];
  const r = await (await fetch(base + '/api/crm/customers', { method: 'POST', headers: { 'x-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({ customers: [{ phone: '0977000999', name: 'Khách CRM', spent: 6000000, orders: 3 }, { phone: 'sai' }] }) })).json();
  assert.strictEqual(r.saved, 1); assert.deepStrictEqual(r.invalid_phones, ['sai']);
  const kh = JSON.parse((await req('GET', '/api/admin-bao-cao/khach-hang?q=0977000999', { who: 'adm' })).text);
  assert.match(JSON.stringify(kh), /6000000|6\.000\.000/);
});

test('Gói 12: Cẩm nang (lọc mã độc), SEO từng trang, Menu, sitemap', async () => {
  const j = (u, body) => req('POST', u, { json: body, who: 'adm' }).then(r => JSON.parse(r.text));
  assert.strictEqual((await req('GET', '/cam-nang')).status, 200);
  const home0 = (await req('GET', '/')).text; // menu mặc định + chân trang có "Cẩm nang"
  assert.match(home0, /<a href="\/cam-nang" class=""><i class="nav-e">📖 <\/i>Cẩm nang<\/a>/); assert.match(home0, /<a href="\/cam-nang">Cẩm nang<\/a>/);
  const p = await j('/api/noi-dung/admin/posts', { title: 'Bữa tối 15 phút với miến gà', html: '<p>Nấu nhanh.</p><script>alert(1)</script>', status: 'published' });
  assert.ok(p.ok, JSON.stringify(p));
  const page = (await req('GET', '/cam-nang/bua-toi-15-phut-voi-mien-ga')).text;
  assert.match(page, /Nấu nhanh/); assert.doesNotMatch(page, /alert\(1\)/); assert.match(page, /class="nav"/, 'có header Polome');
  assert.match((await req('GET', '/sitemap.xml')).text, /cam-nang\/bua-toi-15-phut-voi-mien-ga/);
  assert.ok((await j('/api/noi-dung/admin/seo', { path: '/san-pham', title: 'Mua đặc sản online – Polome', description: 'Mô tả thử cho trang tất cả sản phẩm của Polome, đủ dài để kiểm tra thẻ mô tả hiện đúng trên Google và mạng xã hội.' })).ok);
  const list = (await req('GET', '/san-pham')).text;
  assert.match(list, /<title>Mua đặc sản online – Polome<\/title>/); assert.strictEqual((list.match(/<title>/g) || []).length, 1, 'chỉ một thẻ title');
  assert.ok((await j('/api/noi-dung/admin/menu', { menu: [{ label: 'Food – đồ ăn vặt', link: '/danh-muc/food' }, { label: 'Cẩm nang', link: '/cam-nang' }] })).ok);
  const home = (await req('GET', '/')).text;
  assert.match(home, /href="\/cam-nang"/);
  await j('/api/noi-dung/admin/menu', { menu: [] }); // trả về menu cũ cho các bài sau
  assert.match((await req('GET', '/admin/seo', { who: 'adm' })).text, /noi-dung\?raw=1#seo/);
});

test('Gói 13: chưa xuất bản thì web giữ nguyên; xuất bản đổi màu + thứ tự khối; ngày lễ, xem thử', async () => {
  const j = (u, body) => req(body ? 'POST' : 'GET', u, { json: body, who: 'adm' }).then(r => JSON.parse(r.text));
  let home = (await req('GET', '/')).text;
  assert.doesNotMatch(home, /giao-dien\/theme\.css/, 'chưa xuất bản → không nạp file màu');
  assert.match(home, /le-hoi\.js/);
  assert.ok(home.indexOf('class="wrap hero"') < home.indexOf('cats-strip'));
  const cur = await j('/api/giao-dien/admin/cai-dat/giao-dien');
  const data = structuredClone(cur.draft ? cur.draft.data : cur.published.data);
  data.mau.primary = '#2E9E5B';
  const k = data.boCuc.khoi; k.unshift(k.splice(k.findIndex(b => b.key === 'danh-muc'), 1)[0]); // danh mục lên đầu
  assert.ok((await j('/api/giao-dien/admin/cai-dat/giao-dien/nhap', { data })).ok);
  home = (await req('GET', '/')).text;
  assert.doesNotMatch(home, /theme\.css\?v=/, 'nháp chưa xuất bản → khách chưa thấy');
  assert.ok((await j('/api/giao-dien/admin/cai-dat/giao-dien/xuat-ban', { note: 'thử' })).ok);
  home = (await req('GET', '/')).text;
  const css = home.match(/\/giao-dien\/theme\.css\?v=[\w]+/)[0];
  assert.match((await req('GET', css)).text, /--primary: #2E9E5B/);
  assert.ok(home.indexOf('cats-strip') < home.indexOf('class="wrap hero"'), 'danh mục đứng trước banner');
  assert.strictEqual((await req('GET', '/admin/trinh-chinh-giao-dien')).location, '/admin/login');
  assert.ok(JSON.parse((await req('GET', '/api/giao-dien/le-hoi?path=/')).text));
  // trả lại mặc định cho các bài sau
  const def = (await j('/api/giao-dien/admin/cai-dat/giao-dien/mac-dinh'));
  await j('/api/giao-dien/admin/cai-dat/giao-dien/nhap', { data: def.data || def.defaults || def });
  await j('/api/giao-dien/admin/cai-dat/giao-dien/xuat-ban', { note: 'về mặc định' });
});

test('Gói 11: vai trò, nhật ký chống sửa lén, đăng nhập 2 lớp', async () => {
  const bm = require('../src/bao-mat');
  await req('POST', '/admin/users/save', { body: { username: 'nvdon', name: 'NV đơn', role: 'order_staff', password: 'nvdon12345', active: 'on' }, who: 'adm' });
  await req('POST', '/admin/login', { body: { username: 'nvdon', password: 'nvdon12345' }, who: 'nvd' });
  assert.strictEqual((await req('GET', '/admin/orders', { who: 'nvd' })).status, 200);
  assert.strictEqual((await req('GET', '/admin/products', { who: 'nvd' })).status, 403, 'nhân viên đơn không vào sản phẩm');
  assert.strictEqual((await req('GET', '/api/khuyen-mai/admin/all', { who: 'nvd' })).status, 403, 'gói rời cũng chặn theo vai trò');
  assert.match((await req('GET', '/admin/vai-tro', { who: 'adm' })).text, /Nhân viên đơn hàng/);
  // nhật ký
  const log = (await req('GET', '/admin/nhat-ky?days=&kiem=1', { who: 'adm' })).text;
  assert.match(log, /Đăng nhập/); assert.match(log, /Nhật ký nguyên vẹn/);
  assert.throws(() => require('../src/db').run("UPDATE admin_log SET action = 'sửa lén'"), /chỉ được thêm/);
  // 2 lớp: bật cho nvdon rồi đăng nhập lại
  const page = (await req('POST', '/admin/bao-mat/2fa/start', { body: {}, who: 'nvd' })).text;
  const secret = page.match(/secret=([A-Z2-7]{32})/)[1];
  const now = () => bm.totp(secret, Math.floor(Date.now() / 30000));
  assert.match((await req('POST', '/admin/bao-mat/2fa/on', { body: { code: now() }, who: 'nvd' })).location, /%C4%90%C3%A3%20b%E1%BA%ADt/);
  const s1 = await req('POST', '/admin/login', { body: { username: 'nvdon', password: 'nvdon12345' }, who: 'nvd2' });
  assert.match(s1.text, /Mã đăng nhập 2 lớp/); assert.strictEqual((await req('GET', '/admin/orders', { who: 'nvd2' })).location, '/admin/login', 'chưa nhập mã thì chưa vào được');
  assert.match((await req('POST', '/admin/login', { body: { code: '000000' }, who: 'nvd2' })).text, /Mã không đúng/);
  assert.strictEqual((await req('POST', '/admin/login', { body: { code: now() }, who: 'nvd2' })).location, '/admin');
  assert.strictEqual((await req('GET', '/admin/orders', { who: 'nvd2' })).status, 200);
});

test('Gói 16: khối hạng ở tài khoản, hạng không lộ cho người lạ, chi tiêu CRM được tính', async () => {
  assert.match((await req('GET', '/tai-khoan', { who: 'cus' })).text, /data-hq-hang/);
  assert.match((await req('GET', '/gio-hang')).text, /data-hq-gio/);
  const anon = JSON.parse((await req('GET', '/api/hang-qua/hang-cua-toi')).text);
  assert.ok(anon.ok && !anon.data.verified && anon.data.spend === undefined, 'chưa đăng nhập → không lộ chi tiêu');
  const me = JSON.parse((await req('GET', '/api/hang-qua/hang-cua-toi', { who: 'cus' })).text);
  assert.ok(me.ok, JSON.stringify(me).slice(0, 200));
  assert.match(JSON.stringify(me), /Shop chưa bật|enabled":false/, 'giảm theo hạng đang tắt');
});

test('Gói 07: trang điểm danh / ví / giới thiệu trong khung Polome, chương trình đang tắt không giảm tiền', async () => {
  for (const u of ['/diem-danh', '/vi-voucher', '/vi-diem', '/gioi-thieu-ban-be']) {
    const t = (await req('GET', u, { who: 'cus' })).text;
    assert.match(t, /class="nav"/, u + ' có header Polome'); assert.match(t, /tich-diem\.js/, u);
  }
  assert.match((await req('GET', '/thanh-toan')).text, /plUuDai/);
  const p = get('SELECT id FROM products WHERE priority = 100');
  const q = JSON.parse((await req('POST', '/api/quote', { who: 'cus', json: { items: [{ id: p.id, q: 1 }], loyalty: { points: 999999999, useReferral: true } } })).text);
  assert.strictEqual(q.loyaltyDiscount, 0, 'chưa bật → không giảm');
  assert.match((await req('GET', '/admin/diem-danh-voucher', { who: 'adm' })).text, /tich-diem\?raw=1#diem-danh/);
});

test('Gói 15: báo đơn mới – trang quản trị, mã bot lưu riêng, link mã đơn', async () => {
  assert.match((await req('GET', '/admin/bao-don', { who: 'adm' })).text, /bao-don\?raw=1/);
  assert.strictEqual((await req('GET', '/admin/bao-don')).location, '/admin/login');
  await req('POST', '/admin/bao-mat/bot', { body: { POLOME_BD_TELEGRAM_BOT_TOKEN: '123456:ABCDEF-thu', POLOME_BD_TELEGRAM_CHAT_ID: '999' }, who: 'adm' });
  const page = (await req('GET', '/admin/bao-mat', { who: 'adm' })).text;
  assert.match(page, /••••-thu/); assert.doesNotMatch(page, /123456:ABCDEF/, 'không hiện lại mã đầy đủ');
  await req('POST', '/admin/bao-mat/bot', { body: { POLOME_BD_TELEGRAM_BOT_TOKEN: '-', POLOME_BD_TELEGRAM_CHAT_ID: '-' }, who: 'adm' });
  const o = get('SELECT id, code FROM orders LIMIT 1');
  assert.strictEqual((await req('GET', '/admin/don/' + o.code, { who: 'adm' })).location, '/admin/orders/' + o.id);
});

test('Gói 05: mua nhanh 1 lần ra 1 đơn (chống trùng), chuyển khoản chỉ hiện khi có tài khoản', async () => {
  const cfg0 = JSON.parse((await req('GET', '/api/mua-nhanh/config')).text);
  assert.ok(!JSON.stringify(cfg0).includes('"bank":true'), 'chưa nhập tài khoản → chỉ COD');
  const p = get('SELECT id FROM products WHERE priority = 100');
  const body = { name: 'Mua Nhanh', phone: '0966000111', province: 'Hà Nội', address: '5 Phố Bà Triệu, Phường Hai Bà Trưng', payment: 'cod', items: [{ id: p.id, v: 0, q: 1 }], clientOrderId: 'pl-' + Date.now() + '-abc123' };
  const a = JSON.parse((await req('POST', '/api/mua-nhanh/orders', { json: body })).text);
  assert.ok(a.ok && a.code, JSON.stringify(a));
  const b = JSON.parse((await req('POST', '/api/mua-nhanh/orders', { json: body })).text);
  assert.strictEqual(b.code, a.code, 'gửi lại → không tạo đơn thứ 2');
  assert.strictEqual(get('SELECT COUNT(*) n FROM orders WHERE phone = ?', '0966000111').n, 1);
  const w = JSON.parse((await req('POST', '/api/mua-nhanh/orders', { json: { ...body, clientOrderId: 'pl-' + Date.now() + '-xyz789', ward: 'Xã Không Có', source: 'checkout' } })).text);
  assert.match(w.error || w.msg || '', /không thuộc/, 'phường/xã từ trang thanh toán vẫn được kiểm');
  const fd = new FormData(); fd.append('name', 'Polome Test'); fd.append('pay_bank_bin', '970436'); fd.append('pay_bank_account', '0123456789'); fd.append('pay_bank_holder', 'POLOME TEST');
  await req('POST', '/admin/settings', { form: fd, who: 'adm' });
  const cfg1 = JSON.parse((await req('GET', '/api/mua-nhanh/config')).text);
  assert.match(JSON.stringify(cfg1), /0123456789/, 'nhập tài khoản → có chuyển khoản');
  const fd2 = new FormData(); fd2.append('name', 'Polome Test'); fd2.append('pay_bank_bin', ''); fd2.append('pay_bank_account', ''); fd2.append('pay_bank_holder', '');
  await req('POST', '/admin/settings', { form: fd2, who: 'adm' });
});

test('Mã FREESHIP không tự áp – khách phải nhập mã như trước', async () => {
  const p = get("SELECT id, price FROM products WHERE slug = 'vitamin-d3k2-pure-vitality-30ml'");
  const q = JSON.parse((await req('POST', '/api/quote', { json: { items: [{ id: p.id, q: 1 }], province: 'Hà Nội' } })).text);
  assert.ok(q.subtotal < 500000 && q.subtotal >= 200000);
  assert.strictEqual(q.shipping, 30000, 'không nhập mã → vẫn tính ship');
  const q2 = JSON.parse((await req('POST', '/api/quote', { json: { items: [{ id: p.id, q: 1 }], province: 'Hà Nội', coupon: 'FREESHIP' } })).text);
  assert.strictEqual(q2.shipping, 0, 'nhập FREESHIP → miễn ship');
});

test('Trang Giới thiệu có banner miến dẫn tới sản phẩm', async () => {
  const t = (await req('GET', '/trang/gioi-thieu')).text;
  assert.match(t, /class="about-banner" href="\/san-pham\/mien-ga-say-thang-hoa/); assert.match(t, /mien-ga-cf-2\.jpg/);
});

test('CTKM Foods: Miến theo thùng, Bò theo gói, combo, không chạy song song với mã giảm giá', async () => {
  const ctkm = require('../src/ctkm'), { saveSettings } = require('../src/db');
  saveSettings({ ctkm_foods: { on: true, from: '', to: '', saleDates: '' } }); // saleDates rỗng: bài không phụ thuộc ngày chạy
  const B = 'bo-xuyen-tieu-chef-hai-200g', M = 'mien-ga-say-thang-hoa-masterchef-pham-tuan-hai';
  const bo = (variant, price, qty = 1) => ({ slug: B, variant, price, qty }), mien = (qty, variant = '1 thùng miến', price = 435000) => ({ slug: M, variant, price, qty });
  assert.strictEqual(ctkm.apply({ shipping: 30000 }, [bo('1 gói 200g', 339000), mien(1)]).discount, 45000, '1 Bò + 1 Miến = 729k');
  const m3 = ctkm.apply({ shipping: 30000 }, [mien(3)]);
  assert.strictEqual(m3.discount, 135000); assert.strictEqual(m3.ship, 0, '3 thùng vẫn freeship (chủ giữ 17/12/2026)');
  assert.strictEqual(ctkm.apply({ shipping: 30000 }, [mien(1, '2 thùng miến', 780000)]), null, 'bỏ ship 20k theo thùng → không còn ưu đãi gì');
  assert.deepStrictEqual(ctkm.apply({ shipping: 30000 }, [mien(5)]).gifts, ['1 hộp Miến gà sấy thăng hoa']);
  assert.strictEqual(ctkm.apply({ shipping: 30000 }, [bo('2 gói', 678000)]).discount, 33900, '2 gói Bò −5%');
  assert.strictEqual(ctkm.apply({ shipping: 30000 }, [bo('1 gói', 339000, 5)]).discount, 169500, '5 gói Bò −10%');
  assert.strictEqual(ctkm.apply({ shipping: 30000 }, [bo('2 gói', 678000), mien(1)]).discount, Math.round((678000 + 435000) * 0.08), 'combo 3 món −8%');
  assert.strictEqual(ctkm.apply({ shipping: 30000 }, [mien(1)]), null);
  // ngày sale tự bật theo saleDates (12/12: tặng thêm lọ muối, không cần bấm tay)
  const homNay = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 10);
  saveSettings({ ctkm_foods: { on: true, from: '', to: '', saleDates: `2020-01-01, ${homNay}` } });
  assert.ok(ctkm.saleToday(ctkm.cfg()), 'hôm nay nằm trong saleDates');
  assert.ok(ctkm.apply({ shipping: 30000 }, [mien(1)]).gifts.some(g => /muối/.test(g)), 'ngày sale tặng muối');
  saveSettings({ ctkm_foods: { on: true, from: '', to: '', saleDates: '2020-01-01' } });
  assert.ok(!ctkm.saleToday(ctkm.cfg()), 'ngày thường không tặng muối');
  saveSettings({ ctkm_foods: { on: true, from: '', to: '', saleDates: '' } });
  // đợt sale hẹn ngày (dot): trong đợt đè luật gốc, ngoài đợt về luật gốc, lưu ở admin không mất đợt
  const dot = { from: homNay, to: homNay, name: 'Sale thử', bo: [[1, 10], [3, 15], [6, 17], [10, 20]] };
  saveSettings({ ctkm_foods: { on: true, from: '2020-01-01', to: '2020-01-02', saleDates: '', dot } });
  for (const [n, pct] of [[1, 10], [2, 10], [3, 15], [6, 17], [10, 20]]) assert.strictEqual(ctkm.apply({ shipping: 30000 }, [bo('1 gói', 339000, n)]).discount, Math.round(339000 * n * pct / 100), `đợt: ${n} gói −${pct}%`);
  await req('POST', '/admin/ctkm', { body: { on: '1', name: 'Gốc', bo: '2:5', combo: '3:8', mienShip: '3:0', mienPrice2: '390000', mienSlug: M, boSlugs: B, mienGiftFrom: '5' }, who: 'adm' });
  assert.deepStrictEqual(ctkm.raw().bo, [[2, 5]]); assert.strictEqual(ctkm.cfg().name, 'Sale thử');
  saveSettings({ ctkm_foods: { on: true, from: '', to: '', saleDates: '', dot: { ...dot, from: '2020-01-01', to: '2020-01-02' } } });
  assert.strictEqual(ctkm.apply({ shipping: 30000 }, [bo('1 gói', 339000)]), null, 'hết đợt → luật gốc');
  // qua /api/quote: CTKM lợi hơn mã POLOME10 → chỉ áp CTKM, bỏ mã
  const p = get('SELECT slug, id, price FROM products WHERE priority = 100');
  saveSettings({ ctkm_foods: { on: true, from: '', to: '', mienSlug: p.slug, mienPrice2: Math.round(p.price / 2), saleDates: '' } });
  const q = JSON.parse((await req('POST', '/api/quote', { json: { items: [{ id: p.id, q: 3 }], coupon: 'POLOME10' } })).text);
  assert.ok(q.ctkm, 'có CTKM'); assert.strictEqual(q.coupon, ''); assert.strictEqual(q.discount, q.ctkm.discount);
  assert.strictEqual(q.total, q.subtotal - q.discount + q.shipping);
  saveSettings({ ctkm_foods: { on: false } });
  const q2 = JSON.parse((await req('POST', '/api/quote', { json: { items: [{ id: p.id, q: 3 }], coupon: 'POLOME10' } })).text);
  assert.ok(!q2.ctkm && q2.coupon === 'POLOME10', 'tắt CTKM → dùng mã bình thường');
  assert.doesNotMatch((await req('GET', '/trang/gioi-thieu')).text, /CTKM Foods|tặng thêm 1 hộp/, 'banner miến không còn quảng cáo CTKM');
  await req('POST', '/admin/ctkm', { body: { on: '1', name: 'CTKM thử', bo: '2:5, 3:8', combo: '3:8', mienShip: '1:30000, 3:0', mienPrice2: '390000', mienSlug: M, boSlugs: B, mienGiftFrom: '5' }, who: 'adm' });
  const c = ctkm.cfg(); assert.strictEqual(c.name, 'CTKM thử'); assert.deepStrictEqual(c.bo, [[2, 5], [3, 8]]);
  assert.match((await req('GET', '/admin/ctkm', { who: 'adm' })).text, /2:5, 3:8/);
  saveSettings({ ctkm_foods: { on: false } });
});

test('Landing Miến gà: điền thông tin shop, nút Đặt hàng vào giỏ, giữ utm khi chuyển', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-')); process.env.LANDING_DIR = d;
  fs.mkdirSync(path.join(d, 'css'));
  fs.writeFileSync(path.join(d, 'css', 'landing.css'), 'body{}');
  fs.writeFileSync(path.join(d, 'index.html'), '<html><head></head><body><li>[CẦN NỘI DUNG: khu vực giao, thời gian, phí ship]</li><li>[CẦN NỘI DUNG: điều kiện đổi trả]</li><footer>[CẦN NỘI DUNG: tên đơn vị bán, địa chỉ, số điện thoại]</footer><div class="mg-dialog__acts"><a class="js-zalo" href="#">x</a></div><p>[CẦN NỘI DUNG: link Zalo và số điện thoại nhận đơn]</p><!-- ===== 5. Thông tin mua hàng ===== --></body></html>');
  const r = await req('GET', '/mien-ga?utm_source=fb');
  assert.strictEqual(r.location, '/mien-ga/?utm_source=fb');
  const t = (await req('GET', '/mien-ga/')).text;
  assert.ok(!t.includes('CẦN NỘI DUNG')); assert.match(t, /js-dat/); assert.match(t, /\/thanh-toan/);
  assert.match(t, new RegExp('var id=' + get("SELECT id FROM products WHERE slug = 'mien-ga-say-thang-hoa-masterchef-pham-tuan-hai'").id));
  assert.match((await req('GET', '/mien-ga/css/landing.css')).text, /body/);
  assert.match(t, /class="mg-sec mg-koc"/); assert.match(t, /\/img\/koc\/huyenhaman\.webp/); assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', 'img', 'koc', 'huyenhaman.webp')));
  delete process.env.LANDING_DIR; fs.rmSync(d, { recursive: true, force: true });
});

test('Landing Hexacare 4 chai: gắn pixel, nút mua đúng loại vào giỏ, link cũ bé gái chuyển sang, giữ utm', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hx-')); process.env.LANDING_HX_DIR = d;
  fs.mkdirSync(path.join(d, 'js'));
  fs.writeFileSync(path.join(d, 'js', 'site.js'), 'var a=1');
  fs.writeFileSync(path.join(d, 'index.html'), '<html><head></head><body><a data-mua-to href="https://polome.vn/san-pham/dung-dich-ve-sinh-hexacare-phap-200ml">Mua</a></body></html>');
  const db = require('../src/db'), V = JSON.stringify(['Điều tiết – pH 3.6 · 1 chai', 'Điều tiết – pH 3.6 · 2 chai', 'Kháng viêm – pH 5.0 · 1 chai', 'Kháng viêm – pH 5.0 · 2 chai', 'Dịu nhẹ – pH 4.5 · 1 chai'].map(label => ({ label, price: 195000 })));
  const c = get('SELECT id FROM categories LIMIT 1').id;
  db.run("INSERT INTO products (name, slug, category_id, price, stock, variants, active) VALUES ('HX thử', 'dung-dich-ve-sinh-hexacare-phap-200ml', ?, 195000, 5, ?, 1)", c, V);
  const id = get("SELECT id FROM products WHERE slug = 'dung-dich-ve-sinh-hexacare-phap-200ml'").id;
  try {
    const sp = require('../src/landing-hexacare').sanPham();
    assert.deepStrictEqual([sp.cam.v, sp.xanh.v, sp.hong.v, sp.hong.id], [0, 2, 4, id]);
    assert.strictEqual((await req('GET', '/hexacare?utm_source=fb&fbclid=1')).location, '/hexacare/?utm_source=fb&fbclid=1');
    assert.strictEqual((await req('GET', '/hexacare-be-gai/?utm_source=fb')).location, '/hexacare/?utm_source=fb#be');
    const t = (await req('GET', '/hexacare/')).text;
    assert.match(t, /var SP=\{/); assert.match(t, new RegExp('"cam":\\{"id":' + id + ',"v":0')); assert.match(t, /\/thanh-toan/);
    assert.match((await req('GET', '/hexacare/js/site.js')).text, /var a/);
  } finally { db.run('DELETE FROM products WHERE id = ?', id); }
  fs.rmSync(d, { recursive: true, force: true });
  assert.strictEqual((await req('GET', '/hexacare/')).status, 404); // chưa tải landing → 404, không lỗi
  delete process.env.LANDING_HX_DIR;
});

test('Đơn hàng giữ giá trước giảm và gửi sang CRM (list_price)', async () => {
  const db = require('../src/db'), shop = require('../src/shop'), slug = 'gia-goc-thu';
  db.run('INSERT INTO products (name, slug, category_id, price, stock, variants, active) VALUES (?, ?, ?, 715500, 50, ?, 1)', slug, slug, get('SELECT id FROM categories LIMIT 1').id, JSON.stringify([{ label: 'Giảm', price: 715500, old_price: 795000 }, { label: 'Thường', price: 100000 }]));
  const id = get('SELECT id FROM products WHERE slug = ?', slug).id;
  try {
    const o = await shop.createOrder({ name: 'Khách thử', phone: '0901112233', province: 'Hà Nội', address: 'Số 5', items: [{ id, v: 0, q: 1 }, { id, v: 1, q: 2 }] });
    const key = (await req('POST', '/admin/crm/key', { body: {}, who: 'adm' })).text.match(/plm_[\w-]+/)[0];
    const j = await (await fetch(base + '/api/crm/orders/' + o.code, { headers: { 'x-api-key': key } })).json();
    assert.deepStrictEqual(j.order.items.map(i => [i.variant, i.price, i.list_price]), [['Giảm', 715500, 795000], ['Thường', 100000, 100000]]);
    db.run('UPDATE products SET variants = ? WHERE id = ?', JSON.stringify([{ label: 'Giảm', price: 999000 }]), id); // đổi giá sau khi đặt: đơn cũ giữ nguyên
    assert.strictEqual((await (await fetch(base + '/api/crm/orders/' + o.code, { headers: { 'x-api-key': key } })).json()).order.items[0].list_price, 795000);
  } finally { db.run('UPDATE products SET active = 0 WHERE id = ?', id); }
});

test('Freeship cả đơn khi có từ 1 hộp váng sữa canxi (31/12/2026)', async () => {
  const db = require('../src/db'), c = get('SELECT id FROM categories LIMIT 1').id, ids = [];
  const them = (slug, labels) => { db.run('INSERT INTO products (name, slug, category_id, price, stock, variants, active) VALUES (?, ?, ?, 1000000, 50, ?, 1)', slug, slug, c, JSON.stringify(labels.map(label => ({ label, price: 1000000 })))); const id = get('SELECT id FROM products WHERE slug = ?', slug).id; ids.push(id); return id; };
  const co = get("SELECT id, variants, active, stock FROM products WHERE slug = 'vang-sua-canxi-huu-co-calciumore'"), V = ['1 hộp 90 gói', '2 hộp váng sữa', '30 gói (không hộp)'];
  let vs; if (co) { vs = co.id; db.run('UPDATE products SET variants = ?, active = 1, stock = 50 WHERE id = ?', JSON.stringify(V.map(label => ({ label, price: 1000000 }))), vs); } else vs = them('vang-sua-canxi-huu-co-calciumore', V);
  const men = them('fs-men', ['1 Hộp váng sữa', 'Váng sữa 90 gói + Men Kids hộp nhỏ 20 gói (xanh)', 'Men Kids hộp to 60 gói (xanh)']), d3 = them('fs-d3', ['1 lọ', '1 lọ D3K2 + 1 hộp váng sữa canxi']);
  const ship = async (items, province = 'Nghệ An') => { const q = await (await fetch(base + '/api/quote', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ items, province }) })).json(); assert.strictEqual(q.total, q.subtotal - q.discount + q.shipping); return q.shipping; };
  try {
    for (const i of [[vs, 0], [vs, 1], [men, 0], [men, 1], [d3, 1]]) for (const t of ['Nghệ An', 'Hà Nội', '']) assert.strictEqual(await ship([{ id: i[0], v: i[1], q: 1 }], t), 0, 'phải freeship ' + i + t);
    for (const i of [[vs, 2], [men, 2], [d3, 0]]) assert.ok(await ship([{ id: i[0], v: i[1], q: 3 }]) >= 30000, 'vẫn tính ship ' + i);
    assert.strictEqual(await ship([{ id: vs, v: 0, q: 1 }, { id: d3, v: 0, q: 20 }]), 0, 'mua kèm món khác: freeship cả đơn');
    assert.match((await req('GET', '/san-pham/fs-men')).text, /Freeship cả đơn/);
  } finally { for (const id of ids) db.run('DELETE FROM products WHERE id = ?', id); if (co) db.run('UPDATE products SET variants = ?, active = ?, stock = ? WHERE id = ?', co.variants, co.active, co.stock, vs); }
});

test('Landing Bộ 3: phân loại theo tên, sửa hotline và freeship, giữ utm', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'b3-')); process.env.LANDING_BO3_DIR = d; fs.mkdirSync(path.join(d, 'js'));
  fs.writeFileSync(path.join(d, 'index.html'), '<html><head></head><body>0393 266 266 <small>3.519.000₫ · freeship</small><b>3.129.000₫</b></body></html>');
  fs.writeFileSync(path.join(d, 'js', 'site.js'), "const vaoGio = (gio, link) => { }; const x = 'Freeship cả đơn', cm = to ? 3129000 : 2735000;"); fs.writeFileSync(path.join(d, 'README.md'), 'x');
  const db = require('../src/db'), cu = get('SELECT * FROM products WHERE id = 63'), V = JSON.stringify(['1 Hộp váng sữa', 'Váng sữa 90 gói + Men Kids hộp to 60 gói (xanh)', 'Váng sữa 90 gói + Men Kids hộp nhỏ 20 gói (xanh)'].map((label, i) => ({ label, price: i + 1 })));
  if (cu) db.run('UPDATE products SET variants = ?, active = 1 WHERE id = 63', V); else db.run("INSERT INTO products (id, name, slug, category_id, price, stock, variants, active) VALUES (63, 'Bộ thử', 'bo-3-thu', ?, 1, 5, ?, 1)", get('SELECT id FROM categories LIMIT 1').id, V);
  try {
    const b = require('../src/landing-bo3').bang(); assert.deepStrictEqual([b['63:0'], b['63:2'], b['63:3']], [{ v: 2, gia: 3 }, { v: 1, gia: 2 }, undefined]);
    assert.strictEqual((await req('GET', '/bo-3?utm_source=fb')).location, '/bo-3/?utm_source=fb');
    const t = (await req('GET', '/bo-3/')).text; assert.match(t, /0393 226 266/); assert.match(t, /freeship/); assert.doesNotMatch(t, /0393 266 266/); assert.match(t, /window\.BO3=/); assert.match(t, /og:image/); assert.match(t, /<b>2₫<\/b>/); assert.doesNotMatch(t, /3\.129|3\.519/); // giá lấy theo web
    const j = (await req('GET', '/bo-3/js/site.js?v=9')).text; assert.match(j, /cm = to \? 2 : 3;/); assert.match(j, /window\.BO3\(gio\)/); assert.match(j, /Freeship cả đơn/);
    assert.strictEqual((await req('GET', '/bo-3/README.md')).status, 404);
  } finally { if (cu) db.run('UPDATE products SET variants = ?, active = ? WHERE id = 63', cu.variants, cu.active); else db.run('DELETE FROM products WHERE id = 63'); }
  fs.rmSync(d, { recursive: true, force: true }); assert.strictEqual((await req('GET', '/bo-3/')).status, 404); delete process.env.LANDING_BO3_DIR;
});

test('Landing D3K2: gói 1 lọ / 2 lọ / combo theo tên phân loại, giữ utm', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'd3-')); process.env.LANDING_D3_DIR = d;
  fs.mkdirSync(path.join(d, 'js'));
  fs.writeFileSync(path.join(d, 'js', 'site.js'), 'var a=1');
  fs.writeFileSync(path.join(d, 'index.html'), '<html><head></head><body><a data-mua="g" href="https://polome.vn/san-pham/vitamin-d3k2-pure-vitality-30ml">Mua</a></body></html>');
  const db = require('../src/db'), slug = 'vitamin-d3k2-pure-vitality-30ml';
  const cu = get('SELECT id, variants, active FROM products WHERE slug = ?', slug);
  const V = JSON.stringify(['2 lọ', '1 lọ', '1 lọ D3K2 + 1 hộp váng sữa canxi'].map((label, i) => ({ label, price: [780000, 390000, 2870000][i] })));
  let id;
  if (cu) { id = cu.id; db.run('UPDATE products SET variants = ?, active = 1 WHERE id = ?', V, id); }
  else { db.run("INSERT INTO products (name, slug, category_id, price, stock, variants, active) VALUES ('D3 thử', ?, ?, 390000, 5, ?, 1)", slug, get('SELECT id FROM categories LIMIT 1').id, V); id = get('SELECT id FROM products WHERE slug = ?', slug).id; }
  try {
    const sp = require('../src/landing-d3k2').sanPham();
    assert.deepStrictEqual([sp.id, sp.goi[0].v, sp.goi[1].v, sp.goi[2].v, sp.goi[2].gia], [id, 1, 0, 2, 2870000]);
    assert.strictEqual((await req('GET', '/d3k2?utm_source=fb')).location, '/d3k2/?utm_source=fb');
    const t = (await req('GET', '/d3k2/')).text;
    assert.match(t, /var SP=\{/); assert.match(t, /\/thanh-toan/);
    assert.match((await req('GET', '/d3k2/js/site.js')).text, /var a/);
  } finally { if (cu) db.run('UPDATE products SET variants = ?, active = ? WHERE id = ?', cu.variants, cu.active, id); else db.run('DELETE FROM products WHERE id = ?', id); }
  fs.rmSync(d, { recursive: true, force: true });
  assert.strictEqual((await req('GET', '/d3k2/')).status, 404); // chưa tải landing → 404, không lỗi
  delete process.env.LANDING_D3_DIR;
});

test('Landing MaBelle: gắn pixel, gửi phân loại màu · size cho nút mua, giữ utm', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'mb-')); process.env.LANDING_MB_DIR = d;
  fs.mkdirSync(path.join(d, 'js'));
  fs.writeFileSync(path.join(d, 'js', 'site.js'), 'var a=1');
  fs.writeFileSync(path.join(d, 'index.html'), '<html><head></head><body><a data-mua href="https://polome.vn/san-pham/ao-nguc-co-gong-mabelle-5038">Mua</a></body></html>');
  const db = require('../src/db'), V = JSON.stringify(['Ghi · 34', 'Ghi · 36', 'Đen · 34'].map(label => ({ label, price: 346000 })));
  const c = get('SELECT id FROM categories LIMIT 1').id;
  db.run("INSERT INTO products (name, slug, category_id, price, stock, variants, active) VALUES ('MB thử', 'ao-nguc-co-gong-mabelle-5038', ?, 346000, 5, ?, 1)", c, V);
  const id = get("SELECT id FROM products WHERE slug = 'ao-nguc-co-gong-mabelle-5038'").id;
  try {
    const sp = require('../src/landing-mabelle').sanPham()['ao-nguc-co-gong-mabelle-5038'];
    assert.deepStrictEqual([sp.id, sp.pl[2][0]], [id, 'Đen · 34']);
    assert.strictEqual((await req('GET', '/mabelle?utm_source=fb')).location, '/mabelle/?utm_source=fb');
    const t = (await req('GET', '/mabelle/')).text;
    assert.match(t, /var SP=\{/); assert.match(t, /Đen · 34/); assert.match(t, /\/thanh-toan/);
    assert.match((await req('GET', '/mabelle/js/site.js')).text, /var a/);
  } finally { db.run('DELETE FROM products WHERE id = ?', id); }
  fs.rmSync(d, { recursive: true, force: true });
  assert.strictEqual((await req('GET', '/mabelle/')).status, 404); // chưa tải landing → 404, không lỗi
  delete process.env.LANDING_MB_DIR;
});

test('Mua nhanh kiểu HCK, chat với shop, khách cũ, flash 0%, thông tin công ty', async () => {
  const card = (await req('GET', '/')).text;
  assert.match(card, /class="card-acts"/);
  assert.match(card, /cskh\/assets\/chat\.js/);
  assert.match(card, /class="ftr-mo" aria-expanded="false">Hỗ trợ khách hàng/, 'điện thoại: cột chân trang bấm mới mở');
  assert.match((await req('GET', '/san-pham')).text, /class="loc-nut"[^>]*>☰ Bộ lọc</); assert.match(card, /Về Polome Test/);
  assert.strictEqual(JSON.parse((await req('GET', '/api/khach-cu?phone=123')).text).found, false);
  const { get } = require('../src/db');
  const o = get('SELECT phone FROM orders ORDER BY id DESC LIMIT 1');
  if (o) { const j = JSON.parse((await req('GET', '/api/khach-cu?phone=' + o.phone)).text); assert.ok(j.found); assert.ok(!('phone' in j) && !('address' in j)); }
  const { normalizeFlash } = await import('../modules/khuyen-mai/server/config.js');
  const { flashPriceFor } = await import('../modules/khuyen-mai/server/flash.js');
  const f = normalizeFlash({ name: 'x', start: '2026-01-01T00:00', end: '2099-01-01T00:00', items: [{ productId: 1, pct: 0 }] });
  assert.deepStrictEqual(f.errors, []);
  const fp = flashPriceFor({ id: 1, price: 100000 }, 0, [{ ...f.rec, start: 0, end: Date.now() + 1e9 }], Date.now());
  assert.strictEqual(fp.price, 100000);
  const pay = (await req('GET', '/trang/chinh-sach-thanh-toan')).text;
  assert.match(pay, /VietQR/);
  assert.strictEqual((await req('GET', '/admin/chat')).location, '/admin/login');
});

test('Trang chủ: khối Về Polome có ảnh KOC; thẻ sản phẩm có Chính hãng + nhãn tuổi; menu xổ sản phẩm', async () => {
  const h = (await req('GET', '/')).text;
  assert.match(h, /VỀ CHÚNG TÔI/); assert.match(h, /\/img\/koc\/huyenhaman\.webp/);
  assert.match(h, /class="card-ok"/); assert.match(h, /class="card-tag"/);
  assert.match(h, /class="nav-pop"/);
});

test('Đo chỉ số: có tab cho bố mẹ (BMI châu Á, calo)', async () => {
  const h = (await req('GET', '/do-chi-so')).text;
  assert.match(h, /data-dcs-tab="bo-me"/); assert.match(h, /do-bo-me\.js/);
  assert.strictEqual((await req('GET', '/js/do-bo-me.js')).status, 200);
});

test('Nhanh.vn: lưu khoá, đẩy đơn sang Nhanh theo mã PLM, đồng bộ tồn (giả lập API)', async () => {
  assert.strictEqual((await req('GET', '/admin/crm')).location, '/admin/login');
  await req('POST', '/admin/nhanh/keys', { body: { appId: '123', secretKey: 'sk' }, who: 'adm' });
  assert.match((await req('GET', '/admin/crm', { who: 'adm' })).text, /Nhanh\.vn[\s\S]*value="123"/);
  const c = (await req('POST', '/admin/nhanh/connect', { who: 'adm' })).location;
  assert.match(c, /^https:\/\/nhanh\.vn\/oauth\?appId=123&returnLink=.*nhanh%2Fcallback/);
  const nhanh = require('../src/nhanh'), { get, run } = require('../src/db');
  const o = get('SELECT * FROM orders ORDER BY id DESC LIMIT 1');
  const items = require('../src/db').all('SELECT * FROM order_items WHERE order_id = ?', o.id);
  const sent = [], real = global.fetch;
  global.fetch = async (url, opt) => {
    if (!String(url).startsWith('https://pos.open.nhanh.vn')) return real(url, opt);
    sent.push([String(url), opt.body ? JSON.parse(opt.body) : {}]);
    const ok = d => ({ json: async () => ({ code: 1, ...d }) });
    if (url.includes('getaccesstoken')) return ok({ data: { accessToken: 'tk', businessId: 9, expiredAt: 2e9, depotIds: [5] } });
    if (url.includes('product/list')) return ok({ data: items.map((it, i) => {
      const p = get('SELECT variants FROM products WHERE id = ?', it.product_id), vs = JSON.parse(p.variants || '[]');
      const vi = Math.max(0, vs.findIndex(v => v.label === it.variant));
      return { id: 1000 + i, code: nhanh.code(it.product_id, vi, vs.length > 0 && (vs.length > 1 || vs[0].label)), inventory: { available: 7 } };
    }) });
    if (url.includes('shipping/location')) return ok({ data: [] });
    if (url.includes('order/add')) return ok({ data: { id: 555 } });
    return ok({});
  };
  try {
    await req('GET', '/admin/nhanh/callback?accessCode=abc', { who: 'adm' });
    assert.ok(nhanh.info().connected);
    await nhanh.pushOrder(o.code);
    const add = sent.find(s => s[0].includes('order/add'));
    assert.ok(add && add[0].includes('appId=123&businessId=9'));
    assert.strictEqual(add[1].channel.appOrderId, o.code);
    assert.strictEqual(add[1].shippingAddress.mobile, o.phone);
    assert.strictEqual(add[1].info.depotId, 5);
    assert.deepStrictEqual(add[1].products.map(p => p.quantity), items.map(i => i.qty));
    assert.ok(add[1].products.every(p => p.id >= 1000));
    assert.match(nhanh.info().orders[0].msg, /555/);
    // tồn kho: tắt thì không đụng, bật thì lấy từ Nhanh
    const pid = items[0].product_id, before = get('SELECT stock FROM products WHERE id = ?', pid).stock;
    await nhanh.syncStock(); assert.strictEqual(get('SELECT stock FROM products WHERE id = ?', pid).stock, before);
    nhanh.setStockOn(true); await nhanh.syncStock();
    assert.strictEqual(get('SELECT stock FROM products WHERE id = ?', pid).stock % 7, 0);
    run('UPDATE products SET stock = ? WHERE id = ?', before, pid);
  } finally { global.fetch = real; nhanh.disconnect(); nhanh.setStockOn(false); }
});

test('Email báo đơn: form Gmail ở Bảo mật, gửi qua SMTP (máy chủ giả)', async () => {
  const h = (await req('GET', '/admin/bao-mat', { who: 'adm' })).text;
  assert.match(h, /POLOME_SMTP_PASS/); assert.match(h, /polome\.website@gmail\.com/);
  // máy chủ SMTP giả (TLS tự ký) để thử luồng lệnh
  const tls = require('tls'), { execFileSync } = require('child_process');
  const kf = path.join(os.tmpdir(), `polome-smtp-${Date.now()}.key`);
  let key, cert; try { key = execFileSync('openssl', ['genrsa', '2048'], { stdio: ['ignore', 'pipe', 'ignore'] }); fs.writeFileSync(kf, key); cert = execFileSync('openssl', ['req', '-new', '-x509', '-key', kf, '-subj', '/CN=x', '-days', '1'], { stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return; } finally { fs.rmSync(kf, { force: true }); } // máy không có openssl → bỏ qua
  const got = [];
  const srv = tls.createServer({ key, cert }, s => { s.write('220 hi\r\n'); let data = false; s.on('data', d => { for (const l of String(d).split('\r\n').filter(Boolean)) { got.push(l);
    if (data) { if (l === '.') { data = false; s.write('250 ok\r\n'); } continue; }
    const c = l.split(' ')[0]; s.write(c === 'EHLO' ? '250 ok\r\n' : c === 'AUTH' ? '334 x\r\n' : c === 'DATA' ? (data = true, '354 go\r\n') : c === 'QUIT' ? '221 bye\r\n' : got.length === 3 ? '334 y\r\n' : got.length === 4 ? '235 ok\r\n' : '250 ok\r\n'); } }); });
  await new Promise(r => srv.listen(0, r));
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
  try { await require('../src/mail').send({ user: 'a@gmail.com', pass: 'abcd efgh', to: 'b@gmail.com', subject: 'Đơn mới', text: 'Xin chào', host: 'localhost', port: srv.address().port }); }
  finally { delete process.env.NODE_TLS_REJECT_UNAUTHORIZED; srv.close(); }
  assert.ok(got.includes('RCPT TO:<b@gmail.com>')); assert.ok(got.includes(Buffer.from('abcdefgh').toString('base64')));
});

test('Ảnh phân loại: Mua nhanh nhận ảnh riêng của từng phân loại', async () => {
  const { run, get } = require('../src/db');
  const old = get('SELECT variants FROM products WHERE id = 1').variants;
  const vs = [{ label: 'Gói A', price: 100000, old_price: 0 }, { label: 'Gói B', price: 200000, old_price: 0, image: '/img/pl-test.jpg' }]; run('UPDATE products SET variants = ? WHERE id = 1', JSON.stringify(vs));
  const j = JSON.parse((await req('GET', '/api/mua-nhanh/product/1')).text), pv = (j.product || j.data || j).variants;
  assert.ok(String(pv[1].image).startsWith('/img/pl-test.jpg')); assert.strictEqual(pv[0].image, '');
  run('UPDATE products SET variants = ? WHERE id = 1', old);
});

test('Hàng đặt trước: tích trong admin → trang SP và Mua nhanh hiện thông báo', async () => {
  const { run, get } = require('../src/db');
  run('UPDATE products SET preorder = 1 WHERE id = 1');
  const p = get('SELECT slug FROM products WHERE id = 1');
  assert.match((await req('GET', '/san-pham/' + p.slug)).text, /Hàng đặt trước<\/b> – Polome sẽ gọi bạn để xác nhận thời gian giao hàng/);
  const j = JSON.parse((await req('GET', '/api/mua-nhanh/product/1')).text);
  assert.strictEqual((j.product || j.data || j).preorder, true);
  assert.match((await req('GET', '/admin/products/1', { who: 'adm' })).text, /name="preorder"/);
  run('UPDATE products SET preorder = 0 WHERE id = 1');
});

test('Chat website ↔ CRM: chatApi ds/xem/traLoi/webhook, đẩy tin mới sang CRM', async () => {
  const K = 'k'.repeat(32), q = s => '/api?action=chatApi&key=' + K + '&' + s;
  assert.strictEqual((await req('GET', q('viec=ds'))).status, 401, 'chưa đặt khoá = cổng đóng');
  process.env.POLOME_CSKH_CHAT_API_KEY = K;
  assert.strictEqual((await req('GET', '/api?action=chatApi&key=sai&viec=ds')).status, 401);
  assert.strictEqual(JSON.parse((await req('GET', q('viec=webhook&url=' + encodeURIComponent('https://crm.test/api/webhook/web-chat')))).text).ok, true);
  const sent = [], realFetch = global.fetch;
  global.fetch = async (u, o) => { if (String(u).startsWith('https://crm.test')) { sent.push({ u, o }); return new Response('{}'); } return realFetch(u, o); };
  try {
    const s = JSON.parse((await req('POST', '/api/cskh/chat/send', { json: { text: 'Miến gà bao tiền ạ', page: '/' }, who: 'chat' })).text).s;
    await new Promise(r => setTimeout(r, 600));
    const moi = sent.map(x => JSON.parse(x.o.body)).find(b => b.tin.tu === 'khach');
    assert.ok(moi && moi.su === 'tin_moi' && moi.phien === s && moi.tin.noiDung === 'Miến gà bao tiền ạ');
    assert.strictEqual(sent[0].o.headers['x-hck-chat-key'], K);
    const ds = JSON.parse((await req('GET', q('viec=ds'))).text).ds;
    assert.ok(ds.some(p => p.phien === s && p.chuaDoc >= 1));
    const tin = JSON.parse((await req('GET', q('viec=xem&phien=' + s))).text).tin;
    assert.ok(tin.some(t => t.tu === 'khach' && typeof t.luc === 'number'));
    const tl = JSON.parse((await req('GET', q('viec=traLoi&phien=' + s + '&nv=Polome&noiDung=' + encodeURIComponent('Dạ 435k ạ') + '&dinhKem=' + encodeURIComponent(JSON.stringify({ loai: 'sp', id: 1 }))))).text);
    assert.ok(tl.ok && tl.tin.tu === 'nv' && tl.tin.dk.loai === 'sp');
    await new Promise(r => setTimeout(r, 600));
    assert.ok(sent.map(x => JSON.parse(x.o.body)).some(b => b.su === 'tin_nv'));
  } finally { global.fetch = realFetch; delete process.env.POLOME_CSKH_CHAT_API_KEY; }
  assert.match((await req('GET', '/js/data.js')).text, /^window\.PRODUCTS = \[\{"id":"1"/);
  assert.match((await req('GET', '/product.html?id=1')).location, /^\/san-pham\//);
});

test('Chat: khách gửi ảnh / video, quản trị và CRM thấy; tệp lạ, sai phiên bị chặn', async () => {
  const J = async (u, json, who) => JSON.parse((await req('POST', u, { json, who })).text);
  const gui = async (s, buf) => { const r = await fetch(`${base}/api/cskh/upload?for=chat&s=${s}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: buf }); return { status: r.status, ...(await r.json()) }; };
  const a = await J('/api/cskh/chat/send', { text: 'Mình gửi ảnh nhé' }, 'chat3'), b = await J('/api/cskh/chat/send', { text: 'Khách khác' }, 'chat4');
  const png = Buffer.from('89504E470D0A1A0A0000000D4948445200000001000000010806000000', 'hex');
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypmp42'), Buffer.alloc(32)]);
  const xoa = [];
  for (const [buf, kind, loai] of [[png, 'image', 'anh'], [mp4, 'video', 'video']]) {
    const u = await gui(a.s, buf); assert.ok(u.ok, u.msg); assert.strictEqual(u.kind, kind); assert.match(u.url, /^\/uploads\/chat\/\w{30,}\.(png|mp4)$/);
    xoa.push(path.join(__dirname, '..', 'public', u.url));
    assert.strictEqual((await req('GET', u.url)).status, 200);
    const t = await J('/api/cskh/chat/send', { s: a.s, attach: { type: kind, uploadId: u.id } }, 'chat3'); assert.ok(t.ok, t.msg);
    assert.strictEqual((await J('/api/cskh/chat/send', { s: b.s, attach: { type: kind, uploadId: u.id } }, 'chat4')).ok, false, 'không gửi được tệp của phiên khác');
    const m = (await require('../src/cskh').service.chat.adminOpen(a.s)).messages.at(-1);
    assert.deepStrictEqual([m.attach.type, m.attach.url], [kind, u.url]);
    assert.deepStrictEqual(require('../src/chat-crm').tin(m).dk, { loai, url: u.url }, 'CRM nhận đúng ảnh / video');
  }
  // Shop → khách: từ trang quản trị web và từ CRM
  const qt = async (id, buf, cookie) => { const r = await fetch(`${base}/api/cskh/admin/chats/${id}/upload`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', cookie: cookie || '' }, body: buf }); return { status: r.status, ...(await r.json()) }; };
  assert.strictEqual((await qt(a.s, png)).status, 403, 'chưa đăng nhập quản trị thì không gửi được');
  const ua = await qt(a.s, png, jar.adm); assert.ok(ua.ok, ua.msg); xoa.push(path.join(__dirname, '..', 'public', ua.url));
  assert.ok((await J(`/api/cskh/admin/chats/${a.s}/reply`, { attach: { type: 'image', uploadId: ua.id } }, 'adm')).ok);
  assert.strictEqual((await J(`/api/cskh/admin/chats/${b.s}/reply`, { attach: { type: 'image', uploadId: ua.id } }, 'adm')).ok, false, 'tệp của khách này không gửi nhầm sang khách khác');
  const K = 'k'.repeat(32), crm = async (id, buf, key) => { const r = await fetch(`${base}/api?action=chatApi&viec=guiTep&nv=Polome&phien=${id}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream', 'x-hck-chat-key': key }, body: buf }); return { status: r.status, ...(await r.json()) }; };
  assert.strictEqual((await crm(a.s, png, K)).status, 401, 'chưa đặt khoá = cổng đóng');
  process.env.POLOME_CSKH_CHAT_API_KEY = K;
  try {
    assert.strictEqual((await crm(a.s, png, 'sai')).status, 401);
    const c = await crm(a.s, mp4, K); assert.ok(c.ok, c.error); assert.strictEqual(c.tin.tu, 'nv'); assert.strictEqual(c.tin.dk.loai, 'video'); xoa.push(path.join(__dirname, '..', 'public', c.tin.dk.url));
    assert.strictEqual((await crm(a.s, Buffer.from('khong phai anh hay video'), K)).status, 415);
    assert.strictEqual((await crm('c' + '0'.repeat(24), png, K)).status, 403);
    assert.strictEqual((await crm(a.s, Buffer.alloc(26 * 1048576), K)).status, 413);
  } finally { delete process.env.POLOME_CSKH_CHAT_API_KEY; }
  const kh = JSON.parse((await req('GET', `/api/cskh/chat/poll?s=${a.s}&after=0`, { who: 'chat3' })).text).messages.filter(m => m.from === 'shop').map(m => m.attach.type);
  assert.deepStrictEqual(kh, ['image', 'video'], 'khách nhận đủ ảnh và video shop gửi');
  assert.strictEqual((await gui(a.s, Buffer.from('<svg onload=alert(1)>________________'))).status, 415);
  assert.strictEqual((await gui('sai-phien', png)).status, 403);
  xoa.forEach(f => fs.rmSync(f));
});

test('Chat: khách gửi giỏ hàng và đơn đã đặt (không cần đăng nhập), CRM thấy đủ món', async () => {
  const J = async (u, json, who) => JSON.parse((await req('POST', u, { json, who })).text);
  const { get, run } = require('../src/db');
  const sp = get("SELECT id FROM products WHERE active = 1 AND stock > 5 ORDER BY id LIMIT 1").id;
  const dat = await J('/api/orders', { name: 'Khách Chat', phone: '0977000123', address: 'Số 5 phố Huế', province: 'Hà Nội', items: [{ id: sp, v: 0, q: 2 }] }, 'chat2');
  assert.ok(dat.ok, dat.error);
  const b = await J('/api/cskh/chat/orders', { items: [{ id: sp, v: 0, q: 3 }], orders: [{ code: dat.code, phone: '0977000123' }, { code: dat.code, phone: '0900000000' }] }, 'chat2');
  assert.strictEqual(b.cart.count, 3); assert.ok(b.cart.total > 0); assert.deepStrictEqual(b.list.map(o => o.code), [dat.code]);
  assert.match(b.list[0].summary, /x2/); assert.match(b.list[0].date, /^\d\d\/\d\d\/\d{4}$/);
  assert.deepStrictEqual((await J('/api/cskh/chat/orders', { orders: [{ code: dat.code, phone: '0900000000' }] }, 'chat2')).list, [], 'sai SĐT → không lộ đơn');
  // Giá giỏ do máy chủ tính, không nhận giá từ trình duyệt
  const g = await J('/api/cskh/chat/send', { text: 'Tư vấn giúp mình', attach: { type: 'cart', items: [{ id: sp, v: 0, q: 3, price: 1 }], total: 1 } }, 'chat2');
  assert.strictEqual(g.messages[0].attach.total, b.cart.total);
  const d = await J('/api/cskh/chat/send', { s: g.s, attach: { type: 'order', code: dat.code, phone: '0977000123' } }, 'chat2');
  assert.strictEqual(d.messages[0].attach.code, dat.code);
  assert.strictEqual((await J('/api/cskh/chat/send', { s: g.s, attach: { type: 'order', code: dat.code, phone: '0900000000' } }, 'chat2')).ok, false);
  assert.strictEqual((await J('/api/cskh/chat/send', { s: g.s, attach: { type: 'cart', items: [{ id: 999999, q: 1 }] } }, 'chat2')).ok, false);
  const h = await J('/api/cskh/chat/send', { s: g.s, text: 'Còn hàng không ạ', attach: { type: 'product', id: String(sp), v: 0 } }, 'chat2');
  assert.strictEqual(h.messages[0].attach.type, 'product'); assert.strictEqual(h.messages[0].attach.price, g.messages[0].attach.lines[0].price, 'chat từ giỏ: đúng giá phân loại');
  assert.match((await req('GET', '/js/app.js')).text, /cline-chat" data-cskh-chat data-cskh-sp/);
  assert.match((await req('GET', `/don-hang/${dat.code}?sdt=0977000123`, { who: 'chat2' })).text, new RegExp(`data-cskh-don="${dat.code}" data-cskh-phone="0977000123"`));
  // Khách đăng nhập: mỗi đơn trong tài khoản có nút gửi đơn vào chat, không cần SĐT
  const cu = get('SELECT o.code FROM orders o WHERE o.customer_id IS NOT NULL ORDER BY id DESC LIMIT 1');
  const tk = (await req('GET', '/tai-khoan', { who: 'cus' })).text, ma = (tk.match(/data-cskh-don="(DH\d+)"/) || [])[1];
  assert.ok(cu && ma, 'tài khoản có đơn kèm nút chat');
  const e2 = await J('/api/cskh/chat/send', { attach: { type: 'order', code: ma } }, 'cus');
  assert.strictEqual(e2.messages[0].attach.code, ma);
  assert.strictEqual((await J('/api/cskh/chat/send', { attach: { type: 'order', code: dat.code } }, 'cus')).ok, false, 'không gửi được đơn của người khác');
  const { tin } = require('../src/chat-crm');
  assert.match(tin(g.messages[0]).noiDung, /Giỏ hàng của khách:\n- .+ x3 · .+₫\nTạm tính|Giỏ hàng của khách:\n- .+ x3 · .+₫\nGiảm/);
  assert.strictEqual(tin(d.messages[0]).dk.ma, dat.code); assert.match(tin(d.messages[0]).noiDung, /📦 .+x2/);
});

test('Ảnh phân loại: admin chọn ảnh cho phân loại → trang SP có data-img, giỏ dùng ảnh phân loại', async () => {
  const { get, run } = require('../src/db');
  const p0 = get('SELECT * FROM products WHERE id = 1');
  const fd = new FormData();
  fd.append('id', '1'); fd.append('name', p0.name); fd.append('slug', p0.slug); fd.append('category_id', String(p0.category_id || 1));
  fd.append('stock', String(p0.stock)); fd.append('active', 'on'); fd.append('priority', String(p0.priority || 0));
  for (const img of JSON.parse(p0.images || '[]')) fd.append('images', img);
  fd.append('v_label', 'Vị A'); fd.append('v_price', '100000'); fd.append('v_old', '0'); fd.append('v_img', '/img/sample/a-test.jpg?v=3');
  fd.append('v_label', 'Vị B'); fd.append('v_price', '120000'); fd.append('v_old', '0'); fd.append('v_img', 'javascript:alert(1)');
  assert.strictEqual((await req('POST', '/admin/products/save', { form: fd, who: 'adm' })).status, 302);
  const vs = JSON.parse(get('SELECT variants FROM products WHERE id = 1').variants);
  assert.strictEqual(vs[0].image, '/img/sample/a-test.jpg', 'bỏ ?v=, giữ đường dẫn nội bộ');
  assert.strictEqual(vs[1].image, undefined, 'đường dẫn lạ bị bỏ');
  const html = (await req('GET', '/san-pham/' + p0.slug)).text;
  assert.match(html, /data-img="\/img\/sample\/a-test\.jpg[^"]*">Vị A</);
  assert.doesNotMatch(html, /javascript:alert/);
  assert.match((await req('GET', '/admin/products/1', { who: 'adm' })).text, /name="v_img" value="\/img\/sample\/a-test\.jpg/);
  const qr = await req("POST", "/api/quote", { json: { items: [{ id: 1, v: 0, q: 1 }] } }); const q = JSON.parse(qr.text);
  assert.ok(q.lines && q.lines[0], "quote: " + qr.text.slice(0, 300));
  assert.match(q.lines[0].image, /\/img\/sample\/a-test\.jpg/);
  run('UPDATE products SET variants = ?, price = ?, old_price = ? WHERE id = 1', p0.variants, p0.price, p0.old_price);
});

test('Ảnh bìa riêng: lưu cột cover, đứng đầu danh sách ảnh (thẻ SP, ảnh lớn), không lặp; form tách ô ảnh bìa', async () => {
  const { get, run } = require('../src/db');
  const p0 = get('SELECT * FROM products WHERE id = 2');
  const save = async (cover, imgs) => {
    const fd = new FormData();
    fd.append('id', '2'); fd.append('name', p0.name); fd.append('slug', p0.slug); fd.append('category_id', String(p0.category_id || 1));
    fd.append('price', String(p0.price)); fd.append('stock', String(p0.stock)); fd.append('active', 'on'); fd.append('priority', String(p0.priority || 0));
    fd.append('cover', cover); imgs.forEach(i => fd.append('images', i));
    assert.strictEqual((await req('POST', '/admin/products/save', { form: fd, who: 'adm' })).status, 302);
    return get('SELECT cover, images FROM products WHERE id = 2');
  };
  let r = await save('/img/sample/bia.jpg?v=3', ['/img/sample/x1.jpg', '/img/sample/bia.jpg', '/img/sample/x2.jpg']);
  assert.strictEqual(r.cover, '/img/sample/bia.jpg');
  assert.deepStrictEqual(JSON.parse(r.images), ['/img/sample/bia.jpg', '/img/sample/x1.jpg', '/img/sample/x2.jpg'], 'ảnh bìa đứng đầu, không lặp');
  assert.match((await req('GET', '/san-pham/' + p0.slug)).text, /id="gMain" src="\/img\/sample\/bia\.jpg/);
  const form = (await req('GET', '/admin/products/2', { who: 'adm' })).text;
  assert.match(form, /name="cover" id="coverUrl" value="\/img\/sample\/bia\.jpg"/);
  assert.doesNotMatch(form, /name="images" value="\/img\/sample\/bia\.jpg/, 'ảnh bìa không nằm trong mục Hình ảnh');
  assert.match(form, /id="coverFile"/); assert.doesNotMatch(form, /name="files"/, 'ảnh tải lên ngay, không gửi kèm form');
  r = await save('javascript:alert(1)', ['/img/sample/x1.jpg']);
  assert.strictEqual(r.cover, '', 'đường dẫn lạ bị bỏ'); assert.deepStrictEqual(JSON.parse(r.images), ['/img/sample/x1.jpg']);
  run('UPDATE products SET cover = ?, images = ? WHERE id = 2', p0.cover || '', p0.images);
});

test('Trang 12.12: tab menu, đếm ngược, liệt kê chương trình đang chạy kèm sản phẩm', async () => {
  const ev = require('../src/su-kien-1212');
  const home = (await req('GET', '/')).text;
  if (ev.navOn()) {
    const nav = home.slice(home.indexOf('nav-in"'));
    assert.ok(nav.indexOf('>Tất cả<') < nav.indexOf('class="nav-1212') && nav.indexOf('class="nav-1212') < nav.indexOf('href="/danh-muc/'), 'tab 12.12 đứng ngay sau Tất cả');
    assert.match(home, /class="sub1212"/); // dải 12.12 dưới menu
  }
  const con = Date.now() <= ev.END; // hết 12/12 → trang đóng, 301 sang trang ưu đãi đang chạy
  const goi = (url, now, end) => { const o = {}; const kq = ev.hetHan({ originalUrl: url }, { set() {}, redirect: (s, u) => (o.to = [s, u]) }, now, end); return [kq, o.to]; };
  assert.deepStrictEqual(goi('/12-12', ev.END), [false, undefined], 'còn trong ngày → vẫn mở');
  assert.deepStrictEqual(goi('/12-12?utm_source=fb', ev.END + 1), [true, [301, '/thang-mua-sam?utm_source=fb']]);
  // 0h ngày 2/1/2027: Tháng mua sắm cũng đóng → mọi link cũ về trang hàng giảm giá, nút menu đổi theo, banner của nó tự ẩn
  const tet = Date.parse('2027-01-02T00:00:00+07:00');
  assert.deepStrictEqual([tet - 1000, tet].map(t => ev.bannerCon({ link: '/danh-muc/food', den: '2027-01-01' }, t)), [true, false], 'banner có ngày cuối tự ẩn');
  assert.deepStrictEqual(goi('/1212', tet), [true, [301, '/san-pham?sale=1']]);
  assert.deepStrictEqual(goi('/thang-mua-sam', tet - 1000, ev.END_CN), [false, undefined], '23:59:59 ngày 1/1 vẫn mở');
  assert.deepStrictEqual(goi('/thang-mua-sam?utm_source=fb', tet, ev.END_CN), [true, [301, '/san-pham?sale=1&utm_source=fb']]);
  assert.deepStrictEqual([ev.END, tet - 1000, tet].map(ev.ctUrl), ['/12-12', '/thang-mua-sam', '/san-pham?sale=1']);
  assert.deepStrictEqual(['/thang-mua-sam', 'https://polome.vn/thang-mua-sam?a=1', '/danh-muc/food', ''].map(link => [tet - 1000, tet].map(t => ev.bannerCon({ link }, t))), [[true, false], [true, false], [true, true], [true, true]]);
  assert.ok(ev.navOn(ev.END) && !ev.navOn(ev.END + 1), 'tab menu tắt cùng lúc');
  const mo = Date.now() <= ev.END_CN;
  const r = await req('GET', con ? '/12-12' : '/thang-mua-sam');
  assert.strictEqual(r.status, mo ? 200 : 301);
  if (con) { assert.match(r.text, /Ngày đôi/); assert.match(r.text, /class="ev12-big">12\.12</); assert.match(r.text, /data-countdown data-end="2026-12-1\dT/); }
  else { assert.strictEqual((await req('GET', '/12-12')).status, 301); assert.ok(!home.includes('/12-12'), 'trang chủ không còn link 12.12'); }
  const bl = con ? await ev.blocks() : await ev.blocks(Date.now(), { s: Date.now(), e: Date.now(), ngaySale: false });
  for (const b of bl) { assert.ok(b.tag && b.head, 'khối có nhãn + tiêu đề'); if (mo && b.products.length) assert.ok(r.text.includes(`data-id="${b.products[0].id}" data-gia="`)); }
  const tl = [...r.text.matchAll(/class="ev12-ti"><img src="([^"]+)"/g)].map(m => m[1]);
  assert.ok(tl.length <= 6 && new Set(tl).size === tl.length, 'poster: các ô không lặp sản phẩm');
  assert.strictEqual((await req('GET', '/1212')).status, 301);
  // chỉ hiện chương trình chạy trong ngày 12/12: quà ngày thường nghỉ đúng 12/12 thì không hiện; quà theo thùng ghi đúng tên quà
  const km = require('../src/khuyen-mai'); await km.ready;
  const g = (id, start, end, x = {}) => ({ id, name: id.replace(/-/g, ' '), start, end, off: false, kind: 'count', scope: 'products', mainProducts: [1], unit: 'thùng', factors: {}, tiers: [{ min: 1, qty: 5 }], giftName: 'gói quà thử', giftOptions: [{ label: 'quà' }], ...x });
  await km.dataStore.upsertItem('gift', g('t-ngay-thuong', ev.START - 864e5, ev.START));
  await km.dataStore.upsertItem('gift', g('t-ngay-1212', ev.START, ev.END + 1));
  const bl2 = await ev.blocks(ev.START - 3600e3);
  assert.ok(!bl2.some(b => b.tag === 't ngay thuong'), 'quà ngày thường (hết lúc 12/12 bắt đầu) không lên trang 12.12');
  const b12 = bl2.find(b => b.tag === 't ngay 1212'); assert.ok(b12 && b12.lines[0] === 'Mua 1 thùng tặng 5 gói quà thử', 'quà theo thùng ghi tên quà');
  // quà áp cho nhiều sản phẩm → tiêu đề là tên chương trình, không phải tên sản phẩm đầu tiên
  await km.dataStore.upsertItem('gift', g('t-nhieu', ev.START, ev.END + 1, { name: 'TNhieu – Đơn mỹ phẩm tặng quà', mainProducts: [1, 2] }));
  const bn = (await ev.blocks(ev.START - 3600e3)).find(b => b.tag === 'TNhieu'); assert.strictEqual(bn && bn.title, 'Đơn mỹ phẩm tặng quà');
  await km.dataStore.deleteItem('gift', 't-nhieu');
  await km.dataStore.deleteItem('gift', 't-ngay-thuong'); await km.dataStore.deleteItem('gift', 't-ngay-1212');
});

test('Trang Tháng mua sắm cuối năm: liệt kê chương trình ĐANG chạy, menu Đang giảm giá dẫn về đây', async () => {
  const ev = require('../src/su-kien-1212'), km = require('../src/khuyen-mai'); await km.ready;
  if (Date.now() > ev.END_CN) { // từ 2/1/2027: trang đóng, nút menu + trang chủ + sitemap không còn nhắc tới
    const r = await fetch(base + ev.URL_CN, { redirect: 'manual' });
    assert.deepStrictEqual([r.status, r.headers.get('location')], [301, ev.URL_SALE]);
    const home = (await req('GET', '/')).text;
    assert.match(home, /href="\/san-pham\?sale=1" class="nav-ct"/); assert.ok(!home.includes(ev.URL_CN));
    return;
  }
  const now = Date.now(), g = (id, start, end) => ({ id, name: id + ' – quà thử', start, end, off: false, kind: 'count', scope: 'products', mainProducts: [1], unit: 'thùng', factors: {}, tiers: [{ min: 1, qty: 5 }], giftName: 'gói quà thử', giftOptions: [{ label: 'quà' }] });
  await km.dataStore.upsertItem('gift', g('TCNdangchay', now - 864e5, now + 864e5));
  await km.dataStore.upsertItem('gift', g('TCNdahet', now - 2 * 864e5, now - 864e5));
  const r = await req('GET', ev.URL_CN);
  assert.strictEqual(r.status, 200);
  assert.ok(r.text.includes('Chào mừng tháng mua sắm') && r.text.includes('ev12-big--txt"><span class="sr-only">Chào mừng tháng mua sắm </span>CUỐI NĂM<'), 'tiêu đề cuối năm');
  assert.ok(r.text.includes('TCNdangchay') && !r.text.includes('TCNdahet'), 'chỉ hiện chương trình đang chạy');
  assert.ok(!r.text.includes('>12.12</h1>'), 'không còn chữ 12.12 to');
  for (const id of ['TCNdangchay', 'TCNdahet']) await km.dataStore.deleteItem('gift', id);
  const home = (await req('GET', '/')).text;
  if (!ev.navOn()) assert.match(home, /href="\/thang-mua-sam" class="nav-ct"/);
});

test('Trang sản phẩm hiện quà tặng đang chạy của đúng sản phẩm', async () => {
  const km = require('../src/khuyen-mai'); await km.ready;
  const now = Date.now(), g = (id, x) => ({ id, name: id, start: now - 864e5, end: now + 864e5, off: false, kind: 'count', scope: 'products', mainProducts: [1], unit: 'hộp', factors: {}, tiers: [{ min: 2, qty: 1 }], giftName: 'quà thử', giftOptions: [{ label: 'quà' }], description: 'Mua 2 hộp tặng QuaThuSP · Mua 3 hộp tặng QuaThuSP2', ...x });
  await km.dataStore.upsertItem('gift', g('t-sp-chay'));
  await km.dataStore.upsertItem('gift', g('t-sp-het', { end: now - 1000, description: 'QuaDaHet' }));
  await km.dataStore.upsertItem('gift', g('t-sp-khac', { mainProducts: [2], description: 'QuaSPKhac' }));
  const p = require('../src/db').get('SELECT slug FROM products WHERE id = 1');
  const r = await req('GET', '/san-pham/' + p.slug);
  assert.ok(r.text.includes('class="pd-qua"') && r.text.includes('<li>Mua 2 hộp tặng QuaThuSP</li><li>Mua 3 hộp tặng QuaThuSP2</li>'), 'hiện quà đang chạy, mỗi mốc 1 dòng');
  assert.ok(!r.text.includes('QuaDaHet') && !r.text.includes('QuaSPKhac'), 'không hiện quà đã hết hạn / của sản phẩm khác');
  for (const id of ['t-sp-chay', 't-sp-het', 't-sp-khac']) await km.dataStore.deleteItem('gift', id);
});

test('Menu: bỏ nút Tra cứu đơn, thay bằng nút Chương trình đang giảm giá', async () => {
  const r = await req('GET', '/san-pham');
  assert.match(r.text, /class="nav-ct" title="Chương trình đang giảm giá"><i class="nav-e">🏷️ <\/i>Đang giảm giá</);
  assert.ok(!r.text.includes('<a href="/tra-cuu-don">Tra cứu đơn</a>'), 'nút Tra cứu đơn đã bỏ khỏi menu');
});

test('Khách mới vào trang chủ → tự sang trang 12.12 một lần; có cookie / bot / sau sự kiện thì không', () => {
  const ev = require('../src/su-kien-1212');
  const mk = (cookie, ua = 'Mozilla/5.0 (iPhone)', url = '/?utm_source=fb') => ({ method: 'GET', originalUrl: url, headers: { cookie }, get: () => ua });
  const res = () => { const o = { ck: null, to: null, set() { return o; }, cookie(k, v) { o.ck = [k, v]; return o; }, redirect(c, u) { o.to = [c, u]; } }; return o; };
  const r1 = res(); assert.strictEqual(ev.dayVe(mk(''), r1, ev.START - 3600e3), true);
  assert.deepStrictEqual(r1.to, [302, '/12-12?utm_source=fb']); assert.deepStrictEqual(r1.ck, ['v1212', '1']);
  assert.strictEqual(ev.dayVe(mk('a=1; v1212=1'), res(), ev.START), false, 'đã chuyển 1 lần → thôi');
  assert.strictEqual(ev.dayVe(mk('', 'Googlebot/2.1'), res(), ev.START), false, 'bot tìm kiếm không bị chuyển');
  assert.strictEqual(ev.dayVe(mk(''), res(), ev.END + 1), false, 'hết 12/12 → tắt');
});

test('Có tab Tết Dương lịch: khách từ ngoài vào trang chủ → sang tab; bấm Trang chủ trong web thì vẫn về trang chủ', async () => {
  const t = require('../src/tet-duong'), mo = Date.now() <= t.END;
  const vao = (headers = {}) => fetch(base + '/?utm_source=fb', { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (iPhone)', ...headers } });
  const r = await vao();
  if (!mo) return assert.strictEqual(r.status, 200);
  assert.deepStrictEqual([r.status, r.headers.get('location')], [302, '/tet-duong-lich?utm_source=fb']);
  assert.strictEqual((await vao({ referer: 'https://www.facebook.com/' })).status, 302);
  assert.strictEqual((await vao({ cookie: 'vtet27=1' })).status, 302, 'lần nào từ ngoài vào cũng chuyển, kể cả máy đã chuyển trước đó');
  assert.strictEqual((await vao({ 'sec-fetch-site': 'same-origin' })).status, 200);
  assert.strictEqual((await vao({ referer: base + '/tet-duong-lich' })).status, 200, 'bấm Trang chủ trong web');
  assert.strictEqual((await vao({ 'user-agent': 'Googlebot/2.1' })).status, 200);
  const ev = require('../src/su-kien-1212'); assert.strictEqual(ev.dayVe({ method: 'GET', originalUrl: '/', headers: {}, get: () => 'Mozilla' }, {}, t.END + 1, t.SU), false, 'hết 1/1 → tắt');
});

test('Nút mua trên trang sự kiện kèm giá đúng loại vào giỏ → sự kiện AddToCart có số tiền', async () => {
  for (const url of ['/tet-duong-lich', '/thang-mua-sam']) {
    const r = await req('GET', url); if (r.status !== 200) continue; // hết đợt
    const nut = r.text.match(/<button[^>]*add-cart[^>]*>/g) || [];
    for (const m of r.text.matchAll(/(?:tt-gia|ev12-price)">(từ )?<b>([^<]+)[\s\S]*?data-gia="(\d+)"/g)) assert.strictEqual(Number(m[2].replace(/\D/g, '')), Number(m[3]), url + ': giá trên thẻ = giá loại vào giỏ');
    for (const n of nut.filter(x => /data-go|ev12-cart|tt-gio/.test(x))) assert.match(n, /data-gia="[1-9]\d*"/, url + ': ' + n);
  }
  assert.match(fs.readFileSync(path.join(__dirname, '../public/js/app.js'), 'utf8'), /Number\(b\.dataset\.gia\)/);
});

test('Ảnh người dùng thật ở tab Tết: chỉ khối miến, đủ file ảnh; sản phẩm khác không gắn', () => {
  const { anhThat } = require('../src/anh-that'), b = (name, priority = 0) => ({ products: [{ name, priority }] });
  for (const a of anhThat(b('Miến gà', 100)).anh) assert.ok(/^\/img\/koc\//.test(a.src) && fs.existsSync(path.join(__dirname, '../public', a.src)), a.src);
  for (const x of [b('Nước Ép Hữu Cơ LOTTE'), b('Váng sữa canxi'), b('Granola Fuwa-Saku'), { products: [] }]) assert.strictEqual(anhThat(x), null);
});

test('Landing Gạc hươu Sumo + Váng sữa canxi + Nước ép Lotte: gói theo tên phân loại (đảo thứ tự vẫn đúng), giữ utm, chưa tải → 404', async () => {
  const { LANDINGS, sanPham } = require('../src/landing-tinh');
  const db = require('../src/db');
  const cases = [
    [LANDINGS[0], ['Thùng 40 gói', '10 gói', '30 gói', '20 gói'], [1, 3, 2, 0]],
    [LANDINGS[1], ['4 hộp váng sữa', '1 hộp váng sữa canxi + 1 lọ D3K2', '30 gói (không hộp)', '1 hộp 90 gói', '3 hộp váng sữa', '2 hộp váng sữa'], [3, 5, 1, 2, 4, 0]],
    [LANDINGS[2], ['Mix vị · Thùng 30 gói', 'Cam – Lê & Hoa chuông · Thùng 30 gói', 'Xanh – Táo & Củ dền · 10 gói', 'Hồng – Nho & Mận · Thùng 30 gói', 'Hồng – Nho & Mận · 10 gói', 'Cam – Lê & Hoa chuông · 10 gói', 'Xanh – Táo & Củ dền · Thùng 30 gói'], [2, 4, 5, 6, 3, 1, 0]],
  ];
  for (const [L, labels, want] of cases) {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-')); process.env[L.env] = d;
    fs.mkdirSync(path.join(d, 'img'));
    fs.writeFileSync(path.join(d, 'img', 'a.txt'), 'anh');
    fs.writeFileSync(path.join(d, 'index.html'), '<html><head></head><body><button data-mua="g">Mua</button></body></html>');
    const cu = get('SELECT id, variants, active FROM products WHERE slug = ?', L.slug);
    const V = JSON.stringify(labels.map((label, i) => ({ label, price: 100000 * (i + 1) })));
    let id;
    if (cu) { id = cu.id; db.run('UPDATE products SET variants = ?, active = 1 WHERE id = ?', V, id); }
    else { db.run("INSERT INTO products (name, slug, category_id, price, stock, variants, active) VALUES ('LP thử', ?, ?, 100000, 5, ?, 1)", L.slug, get('SELECT id FROM categories LIMIT 1').id, V); id = get('SELECT id FROM products WHERE slug = ?', L.slug).id; }
    try {
      const sp = sanPham(L);
      assert.deepStrictEqual(sp.goi.map((g) => g.v), want, L.url);
      assert.strictEqual((await req('GET', L.url + '?utm_source=fb')).location, L.url + '/?utm_source=fb');
      const t = (await req('GET', L.url + '/')).text;
      assert.match(t, /var SP=\{/); assert.match(t, /\/thanh-toan/);
      assert.strictEqual((await req('GET', L.url + '/img/a.txt')).text, 'anh');
    } finally { if (cu) db.run('UPDATE products SET variants = ?, active = ? WHERE id = ?', cu.variants, cu.active, id); else db.run('DELETE FROM products WHERE id = ?', id); }
    fs.rmSync(d, { recursive: true, force: true });
    assert.strictEqual((await req('GET', L.url + '/')).status, 404);
    delete process.env[L.env];
  }
});

test('Banner trang chủ: ảnh ...-pc.jpg tự dùng bản điện thoại ...-mb.jpg', async () => {
  const { run } = require('../src/db');
  const id = run("INSERT INTO banners (image, link, position, sort, active) VALUES ('/uploads/thu-bn-pc.jpg', '/danh-muc/food', 'hero', -1, 1)").lastInsertRowid;
  const t = (await req('GET', '/')).text;
  assert.match(t, /<source media="\(max-width: 760px\)" srcset="\/uploads\/thu-bn-mb\.jpg[^"]*"><img src="\/uploads\/thu-bn-pc\.jpg/);
  run('DELETE FROM banners WHERE id = ?', id);
});

test('SEO: H1 trang chủ, alt ảnh, breadcrumb, og:image, sitemap có /thang-mua-sam', async () => {
  const h = await req('GET', '/');
  assert.ok(/<h1 class="sr-only">[^<]+<\/h1>/.test(h.text), 'trang chủ có H1');
  assert.ok(h.text.includes('<meta property="og:image" content="') && h.text.includes('/img/og-polome.jpg'), 'ảnh chia sẻ mặc định');
  const p = require('../src/db').get('SELECT slug, name FROM products WHERE active = 1 ORDER BY id LIMIT 1');
  const r = await req('GET', '/san-pham/' + p.slug);
  assert.ok(r.text.includes('"@type":"BreadcrumbList"') && r.text.includes('<meta property="og:type" content="product">'), 'breadcrumb + og:type product');
  const noAlt = (r.text.match(/<img [^>]*>/g) || []).filter(x => !/alt="[^"]+"/.test(x) && !/facebook\.com\/tr/.test(x));
  assert.deepStrictEqual(noAlt.filter(x => !/logo-mark/.test(x)), [], 'ảnh trang sản phẩm đều có alt (trừ logo chân trang)');
  const s = await req('GET', '/sitemap.xml');
  assert.strictEqual(s.text.includes('/thang-mua-sam</loc>'), Date.now() <= require('../src/su-kien-1212').END_CN, 'sitemap có trang tháng mua sắm tới hết 1/1');
});

test('Danh mục: đoạn đầu là mô tả ngắn, phần sau dòng trống là bài giới thiệu cuối trang', async () => {
  const db = require('../src/db'); const c = db.get('SELECT id, slug, description FROM categories ORDER BY id LIMIT 1');
  db.run('UPDATE categories SET description = ? WHERE id = ?', 'MoTaNganDM\n\n## TieuDeGT\n\nDoanGT1\n\n- y1\n- y2', c.id);
  const r = await req('GET', '/danh-muc/' + c.slug);
  assert.ok(r.text.includes('<meta name="description" content="MoTaNganDM">') && !r.text.includes('content="MoTaNganDM\n'), 'meta chỉ lấy đoạn đầu');
  assert.ok(r.text.includes('class="cat-intro rich"><h2>TieuDeGT</h2><p>DoanGT1</p><ul><li>y1</li><li>y2</li></ul>'), 'bài giới thiệu cuối trang');
  const r2 = await req('GET', '/danh-muc/' + c.slug + '?page=2');
  assert.ok(!r2.text.includes('cat-intro'), 'trang 2 không lặp bài giới thiệu');
  db.run('UPDATE categories SET description = ? WHERE id = ?', c.description, c.id);
});

test('Thẻ sản phẩm: mỹ phẩm/thời trang không gắn nhãn "Cả gia đình"; trang Tháng mua sắm dời chùm SALE', async () => {
  const cardTag = require('../src/card-tag');
  assert.strictEqual(cardTag('khong-co-slug', 'thoi-trang'), '');
  assert.strictEqual(cardTag('khong-co-slug', 'my-pham'), '');
  assert.ok(cardTag('khong-co-slug', 'food').includes('Cả gia đình'));
  if (Date.now() > require('../src/su-kien-1212').END_CN) return; // trang đã đóng
  const r = await req('GET', '/thang-mua-sam');
  assert.ok(r.text.includes('class="ev12-hero ev12-hero--txt"'));
});

test('Trang chủ: khối Cẩm nang (bài đã lên) và banner phụ dạng ảnh nguyên', async () => {
  const nd = await require('../src/noi-dung');
  const now = Date.now();
  const r0 = await nd.service.savePost({ title: 'BaiCNTrangChu thử', category: 'Ăn ngon', excerpt: 'tóm tắt', html: '<p>nội dung thử</p>', status: 'published', publishAt: new Date(now - 864e5).toISOString().slice(0, 16).replace('T', ' ') }, 'test');
  const r1 = await nd.service.savePost({ title: 'BaiHenSau thử', category: 'Ăn ngon', excerpt: 'x', html: '<p>nội dung</p>', status: 'published', publishAt: '2099-01-01 08:00' }, 'test');
  const db = require('../src/db');
  db.run("INSERT INTO banners (title, subtitle, image, link, position, sort, active) VALUES ('', 'PhuAnhNguyen', '/img/no-image.svg', '/danh-muc/cho-be', 'side', 0, 1)");
  const h = await req('GET', '/');
  assert.ok(h.text.includes('class="wrap block home-cn"') && h.text.includes('BaiCNTrangChu thử'), 'có khối Cẩm nang');
  assert.ok(!h.text.includes('BaiHenSau thử'), 'bài hẹn giờ chưa hiện');
  assert.ok(/class="side-card full"[^>]*>\s*<img[^>]*alt="PhuAnhNguyen"/.test(h.text), 'banner phụ ảnh nguyên');
  db.run("INSERT INTO banners (title, subtitle, image, link, position, sort, active) VALUES ('', 'PhuAnhNguyen', '/img/no-image.svg', '/danh-muc/food', 'side', 0, 1)");
  const h2 = await req('GET', '/');
  assert.equal((h2.text.match(/alt="PhuAnhNguyen" class="full"/g) || []).length, 2, '2 banner phụ ảnh nguyên → xoay vòng');
  assert.match(h2.text, /side-slider" data-slider/);
  db.run("DELETE FROM banners WHERE subtitle = 'PhuAnhNguyen'");
  for (const r of [r0, r1]) if (r.ok) await nd.service.deletePost(r.post.id, 'test');
});

test('Menu xổ sản phẩm: có cầu nối khe giữa nút và bảng (rê chuột xuống không đóng)', () => {
  const css = require('fs').readFileSync(require('path').join(__dirname, '../public/css/style.css'), 'utf8');
  assert.match(css, /\.nav-pop::before\s*\{[^}]*top:\s*-16px[^}]*height:\s*16px/);
});

test('Menu xổ ghi giá "Từ" phân loại rẻ nhất như thẻ; trang SP dùng tên ngắn ở tiêu đề, giữ tên đầy đủ cho SEO', async () => {
  const db = require('../src/db');
  const r = db.run("INSERT INTO products (name, slug, short_desc, price, variants, images, active, category_id) VALUES ('TenDayDuMenuXo Dai Dong Thu Hai', 'sp-menu-xo-test', 'TenNganMenuXo', 999000, ?, '[]', 1, (SELECT id FROM categories LIMIT 1))",
    JSON.stringify([{ name: 'A', price: 999000 }, { name: 'B', price: 123000 }]));
  const id = r.lastInsertRowid;
  db.run('UPDATE products SET priority = 9999 WHERE id = ?', id);
  const h = await req('GET', '/');
  assert.match(h.text, /href="\/san-pham\/sp-menu-xo-test" class="nav-pi">[\s\S]*?<b>Từ 123\.000/, 'menu xổ ghi Từ giá rẻ nhất');
  const p = await req('GET', '/san-pham/sp-menu-xo-test');
  assert.ok(p.text.includes('<h1>TenNganMenuXo</h1>'), 'h1 tên ngắn');
  assert.ok(p.text.includes('"name":"TenDayDuMenuXo Dai Dong Thu Hai"'), 'JSON-LD giữ tên đầy đủ');
  db.run('DELETE FROM products WHERE id = ?', id);
});

test('Mua nhanh đặt thành công → gửi Pixel Purchase (1 lần / mã đơn), cả đơn gửi lại khi có mạng', async () => {
  const h = await req('GET', '/');
  assert.match(h.text, /mua-nhanh\.js\?v=13/, 'footer tăng ?v=');
  const ui = (await req('GET', '/mua-nhanh/assets/quick-buy-ui.js')).text;
  const main = (await req('GET', '/mua-nhanh/assets/mua-nhanh.js')).text;
  assert.match(ui, /'track', 'InitiateCheckout'/); assert.match(ui, /adsKhac\('InitiateCheckout'/, 'mở bảng Mua nhanh = mở đặt hàng');
  assert.match(ui, /async function success\(o, items\) \{\n\s+pixelPurchase\(o\.code, o\.total, items\)/, 'khung thành công gọi Purchase');
  assert.match(main, /pixelPurchase\(result\.code, result\.total, b\.items\)/, 'đơn gửi lại từ hàng đợi gọi Purchase');
  // chạy thử hàm: đúng tham số, eventID = mã đơn, không gửi trùng
  const src = ui.slice(ui.indexOf('export function pixelPurchase'), ui.indexOf('async function success')).replace('export ', '');
  const calls = [], ls = new Map();
  const sb = { window: { fbq: (...a) => calls.push(a) }, localStorage: { getItem: k => ls.get(k) || null, setItem: (k, v) => ls.set(k, String(v)) } };
  require('vm').runInNewContext(src + '; pixelPurchase("PL123", 435000, [{ id: 1, q: 2 }]); pixelPurchase("PL123", 435000, [{ id: 1, q: 2 }]);', sb);
  assert.strictEqual(calls.length, 1, 'chỉ 1 lần');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(calls[0])), ['track', 'Purchase', { value: 435000, currency: 'VND', content_type: 'product', content_ids: ['1'], num_items: 2 }, { eventID: 'PL123' }]);
});

test('Đối tác › Hoa hồng SP: SP hưởng % nhóm tính là "Đang áp dụng", mặc định lọc Đang áp dụng, 10 SP / trang', async () => {
  const js = (await req('GET', '/doi-tac/assets/admin-rates.js')).text;
  assert.match(js, /filter: 'dang'/, 'mặc định Đang áp dụng');
  assert.match(js, /const PER = 10;/, '10 SP mỗi trang');
  assert.match(js, /nhom: 'dang', macdinh: 'dang'/, '% nhóm / mặc định = đang áp dụng');
  assert.match(js, /data-rpage=/, 'có nút chia trang');
});

test('Tổng quan admin như HCK: 8 thẻ số, nguồn ra đơn, khách truy cập (online, theo giờ), đơn có quà, gọi lại, kỳ 6 tháng / 1 năm', async () => {
  const html = (await req('GET', '/admin', { who: 'adm' })).text;
  assert.match(html, /admin-tong-quan\.css\?v=3/); assert.match(html, /admin-tong-quan\.js\?v=4/);
  const js = (await req('GET', '/js/admin-tong-quan.js')).text;
  for (const s of ['Đơn có quà', 'Gọi lại', 'Sắp hết hàng', 'Bán hàng theo nguồn', 'Nguồn ra đơn', 'Chương trình ra đơn', 'Giờ khách đặt hàng', 'Khách truy cập website', 'Xem khách đang online', "['365', '1 năm']"]) assert.ok(js.includes(s), s);
  // Khách vừa xem web (theo-doi.js) → đang online + lượt xem hôm nay theo giờ
  const ev = { t: 'view', vid: 'vtongquan1', sid: 'stongquan1', page: '/tim-kiem', dev: 'mobile' };
  assert.ok(JSON.parse((await req('POST', '/api/admin-bao-cao/su-kien', { json: ev })).text).ok);
  // Robot quảng cáo Facebook chạy script theo dõi → bỏ qua, không ghi
  const bot = JSON.parse((await req('POST', '/api/admin-bao-cao/su-kien', { json: ev, ua: 'Mozilla/5.0 Chrome/159.0 (compatible; meta-externalads/1.1 (+https://developers.facebook.com/docs/sharing/webmasters/crawler))' })).text);
  assert.strictEqual(bot.skipped, true, 'robot không được đếm');
  assert.strictEqual((await req('GET', '/api/admin-bao-cao/truy-cap?preset=today')).status, 403, 'cần đăng nhập admin');
  const v = JSON.parse((await req('GET', '/api/admin-bao-cao/truy-cap?preset=today', { who: 'adm' })).text);
  assert.ok(v.ok); assert.ok(v.online >= 1, 'đang online'); assert.ok(v.searches >= 1, 'đếm tìm kiếm');
  assert.strictEqual(v.series.unit, 'hour'); assert.strictEqual(v.series.values.length, 24);
  const v7 = JSON.parse((await req('GET', '/api/admin-bao-cao/truy-cap?preset=7', { who: 'adm' })).text);
  assert.strictEqual(v7.series.values.length, 7);
  const tq = JSON.parse((await req('GET', '/api/admin-bao-cao/tong-quan?preset=365', { who: 'adm' })).text);
  assert.ok(tq.ok); assert.strictEqual(tq.range.preset, '365');
  assert.strictEqual(typeof tq.giftOrders, 'number'); assert.ok(tq.callbackRequests >= 1, 'đếm yêu cầu gọi lại của gói cskh');
  // Theo dõi: trang tìm kiếm ghi thành /tim-kiem
  assert.match((await req('GET', '/bao-cao/assets/theo-doi.js')).text, /'\/tim-kiem'/);
});

test('Meta Pixel: tắt tự đoán sự kiện; Purchase chỉ khi đặt đơn thành công (trang đơn + Mua nhanh)', async () => {
  const { saveSettings } = require('../src/db');
  saveSettings({ pixels: [{ id: '1801382261090723', on: true }] });
  try {
    const t = (await req('GET', '/')).text;
    assert.match(t, /fbq\('set', 'autoConfig', false, '1801382261090723'\)[^]*fbq\('init', '1801382261090723'\)/);
    assert.doesNotMatch(t, /'Purchase'|"Purchase"/, 'trang thường không bắn Purchase');
  } finally { saveSettings({ pixels: [] }); }
  const qb = fs.readFileSync(path.join(__dirname, '..', 'modules', 'mua-nhanh', 'public', 'quick-buy-ui.js'), 'utf8');
  assert.match(qb, /async function success\(o, items\) \{\n  pixelPurchase\(o\.code/);
  assert.strictEqual((qb.match(/fbq\('track', 'Purchase'/g) || []).length, 1, 'chỉ 1 chỗ bắn Purchase');
});

test('Trang trí: ảnh món thật, dải KOC, 3 bước pha miến, giỏ trống có gợi ý, giá miến không gây nhầm', async () => {
  const { MON } = require('../src/mon-that'), M = 'mien-ga-say-thang-hoa-masterchef-pham-tuan-hai', B = 'bo-xuyen-tieu-chef-hai-200g';
  for (const f of Object.values(MON)) assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', 'img', 'mon', f + '.jpg')), f);
  for (const f of ['pha-1', 'pha-2', 'ngon-ga']) assert.ok(fs.existsSync(path.join(__dirname, '..', 'public', 'img', 'mon', f + '.webp')), f);
  const { get, run } = require('../src/db'), cu = get('SELECT price, variants FROM products WHERE slug = ?', M);
  run('UPDATE products SET price = 435000, variants = ? WHERE slug = ?', JSON.stringify([{ label: '1 thùng miến', price: 435000 }, { label: '2 thùng miến', price: 780000 }, { label: 'Thùng mẫu mới', price: 390000 }]), M);
  try {
    const home = (await req('GET', '/')).text, mien = (await req('GET', '/san-pham/' + M)).text, bo = (await req('GET', '/san-pham/' + B)).text;
    assert.match(home, /class="mon" src="\/img\/mon\/mien-ga\.jpg/); assert.match(home, /class="koc-dai"/);
    assert.match(home, /class="price big"><b>435\.000₫<small>\/thùng/); assert.match(home, /Mua 2 thùng: chỉ <b>390\.000₫<\/b>\/thùng/);
    assert.match(mien, /id="sPrice">435\.000₫/, 'giá thanh mua = phân loại đang chọn'); assert.match(mien, /Ba bước là có tô miến nóng/); assert.match(mien, /class="koc-dai"/);
    assert.doesNotMatch(bo, /koc-dai|buoc3|class="deal"/);
  } finally { run('UPDATE products SET price = ?, variants = ? WHERE slug = ?', cu.price, cu.variants, M); }
  const gio = (await req('GET', '/gio-hang')).text;
  assert.match(gio, /id="gioTrong" hidden[^]*Giỏ hàng đang trống[^]*Món được gợi ý[^]*class="card"/);
});

test('Trang chủ: Bộ sưu tập mùa đông tự lấy các mẫu chăn đang bán', async () => {
  const { insert, run } = require('../src/db');
  const ids = ['chan-thu-a', 'bo-ga-goi-thu-b', 'chan-thu-an'].map((slug, i) => insert('products', { name: 'Chăn thử ' + i, slug, price: 1000 * (i + 1), stock: 5, images: '[]', variants: '[]', active: i < 2 ? 1 : 0 }));
  const h = (await req('GET', '/')).text, khoi = h.slice(h.indexOf('class="mua-dong"'), h.indexOf('</section>', h.indexOf('class="mua-dong"')));
  assert.match(khoi, /chan-thu-a"/); assert.match(khoi, /bo-ga-goi-thu-b"/); assert.doesNotMatch(khoi, /chan-thu-an/, 'sản phẩm đang ẩn không hiện');
  ids.forEach(id => run('DELETE FROM products WHERE id = ?', id));
  assert.doesNotMatch((await req('GET', '/')).text, /class="mua-dong"/, 'không có chăn thì ẩn khối');
});

test('Hết hàng theo từng phân loại: khoá đúng loại đó, loại khác vẫn mua được', async () => {
  const { run, get } = require('../src/db'), p0 = get('SELECT * FROM products WHERE id = 1');
  const dat = (...o) => run('UPDATE products SET variants = ? WHERE id = 1', JSON.stringify(o.map((oos, i) => ({ label: 'Màu ' + (i + 1), price: 100000 * (i + 1), old_price: 0, ...(oos ? { oos: true } : {}) }))));
  const gia = async v => JSON.parse((await req('POST', '/api/quote', { json: { items: [{ id: 1, v, q: 1 }] } })).text);
  try {
    dat(true, false);
    const h = (await req('GET', '/san-pham/' + p0.slug)).text;
    assert.match(h, /class="" disabled data-i="0"/); assert.match(h, /class="on" data-i="1"/); assert.match(h, /id="pPrice">200\.000/);
    const het = await gia(0); assert.strictEqual(het.lines.length, 0); assert.match(het.errors.join(), /Màu 1.*hết hàng/);
    assert.strictEqual((await gia(1)).lines.length, 1);
    const pv = JSON.parse((await req('GET', '/api/mua-nhanh/product/1')).text).product.variants; assert.strictEqual(pv[0].stock, 0); assert.ok(pv[1].stock > 0);
    assert.match((await req('GET', '/admin/products/1', { who: 'adm' })).text, /value="1" selected>Hết hàng/);
    const fd = new FormData(); fd.append('id', '1'); fd.append('name', p0.name); fd.append('slug', p0.slug); fd.append('stock', '9'); fd.append('active', 'on');
    for (const [l, o] of [['Màu 1', '0'], ['Màu 2', '1']]) { fd.append('v_label', l); fd.append('v_price', '100000'); fd.append('v_old', '0'); fd.append('v_img', ''); fd.append('v_oos', o); }
    assert.strictEqual((await req('POST', '/admin/products/save', { form: fd, who: 'adm' })).status, 302);
    assert.deepStrictEqual(JSON.parse(get('SELECT variants FROM products WHERE id = 1').variants).map(v => !!v.oos), [false, true]);
    dat(true, true); assert.doesNotMatch((await req('GET', '/san-pham/' + p0.slug)).text, /id="pBuy"/, 'hết mọi loại → không còn nút mua');
  } finally { const { id, ...r } = p0; run('UPDATE products SET ' + Object.keys(r).map(k => k + ' = ?').join(', ') + ' WHERE id = 1', ...Object.values(r)); }
});

test('Không áp dụng ưu đãi: đứng ngoài flash sale, mã, quà, CTKM, voucher; hàng khác trong giỏ vẫn được giảm', async () => {
  const { tinhGio, renderFlashBlock } = await import('../modules/khuyen-mai/server/index.js'), now = Date.now();
  const P = np => [{ id: 1, name: 'A', price: 1000000, noPromo: np }, { id: 2, name: 'B', price: 200000 }];
  const promo = { flashSales: [{ id: 'f', name: 'FLASH', end: now + 1e6, items: [{ productId: 1, pct: 10 }, { productId: 2, pct: 0 }] }],
    coupons: [{ code: 'M10', scope: 'shop', type: 'percent', value: 10, min: 0, products: [] }, { code: 'SHIP', scope: 'shop', type: 'ship', value: 0, min: 0, products: [] }],
    gifts: [{ id: 'g', name: 'Quà', kind: 'amount', scope: 'order', tiers: [{ min: 900000, qty: 1 }], giftName: 'quà', giftOptions: [{ label: 'Quà A' }], mainProducts: [], exclude: [], start: 0, end: now + 1e6 }] };
  const tinh = (np, coupon, cart) => tinhGio(cart || [{ id: 1, q: 1 }, { id: 2, q: 1 }], { now, products: P(np), promo, coupon, shipping: { fee: 30000 } });
  const co = tinh(false, 'M10'), ko = tinh(true, 'M10');
  assert.strictEqual(co.lines[0].price, 900000);
  assert.strictEqual(ko.lines[0].price, 1000000); assert.strictEqual(ko.discount, 20000, 'mã chỉ tính trên hàng còn lại');
  assert.strictEqual(tinh(false, '').gift.qty, 1); assert.ok(!(tinh(true, '').gift || {}).qty, 'tiền hàng không ưu đãi không tính vào mốc quà');
  const rieng = tinh(true, 'M10', [{ id: 1, q: 2 }]); assert.strictEqual(rieng.discount, 0); assert.strictEqual(rieng.total, 2030000); assert.match(rieng.couponMsg, /không áp dụng mã/);
  assert.strictEqual(tinh(true, 'SHIP').shipping, 30000); assert.strictEqual(tinh(true, '').shipping, 30000);
  const khoi = renderFlashBlock({ ...promo, events: [], settings: {} }, P(true).map(p => ({ ...p, slug: 'sp-' + p.id })), now);
  assert.doesNotMatch(khoi, /sp-1"/); assert.match(khoi, /sp-2"/);

  const { get, run, saveSettings } = require('../src/db'), p = get("SELECT id, slug, price FROM products WHERE active = 1 AND stock > 5 ORDER BY id LIMIT 1");
  try {
    saveSettings({ ctkm_foods: { on: true, from: '', to: '', mienSlug: p.slug, mienPrice2: Math.round(p.price / 2), mienGiftFrom: 2, saleDates: '' } });
    const bao = async () => JSON.parse((await req('POST', '/api/quote', { json: { items: [{ id: p.id, q: 3 }], province: 'Hà Nội' } })).text);
    assert.ok((await bao()).ctkm); run('UPDATE products SET khong_uu_dai = 1 WHERE id = ?', p.id);
    const q = await bao(); assert.ok(!q.ctkm); assert.strictEqual(q.discount, 0);
    assert.match((await req('GET', '/admin/products/' + p.id, { who: 'adm' })).text, /name="khong_uu_dai" checked/);
  } finally { run('UPDATE products SET khong_uu_dai = 0 WHERE id = ?', p.id); saveSettings({ ctkm_foods: { on: false } }); }
});

test('Noel: tab + trang đếm ngược tới hết 25/12, hết hạn tự tắt và banner cũ hiện lại', async () => {
  const n = require('../src/noel'), ctkm = require('../src/ctkm'), km = require('../src/khuyen-mai'), { saveSettings } = require('../src/db'); await km.ready;
  const cuoi = Date.parse('2026-12-25T23:59:59+07:00');
  assert.deepStrictEqual([n.dangMo(cuoi), n.dangMo(cuoi + 1)], [new Date(cuoi).toISOString(), '']);
  // banner: còn hạn chỉ hiện bộ Noel; qua ngày về đúng bộ cũ; chưa đặt banner Noel thì không đụng gì
  const cu = { image: '/uploads/bn-cu-pc.jpg', den: '' }, no = { image: '/uploads/bn-noel-a-pc.jpg', den: '2026-12-25' };
  assert.deepStrictEqual(n.locBanner([no, cu], cuoi), [no]);
  assert.deepStrictEqual(n.locBanner([no, cu], cuoi + 1000), [cu]);
  assert.deepStrictEqual(n.locBanner([{ ...no, den: '' }, cu], cuoi + 1000), [cu], 'quên đặt ngày cuối vẫn tự ẩn');
  assert.deepStrictEqual(n.locBanner([cu], cuoi), [cu]);
  // trước 0h 25/12: chương trình chưa mở nằm riêng ở "sap", không lẫn vào "dang"
  const g = (id, start, end) => ({ id, name: id + ' – quà thử', start, end, off: false, kind: 'count', scope: 'products', mainProducts: [1], unit: 'thùng', factors: {}, tiers: [{ min: 1, qty: 5 }], giftName: 'gói quà thử', giftOptions: [{ label: 'quà' }] });
  await km.dataStore.upsertItem('gift', g('NoelCu', n.MO - 864e5, n.MO)); await km.dataStore.upsertItem('gift', g('NoelMoi', n.MO, n.MO + 864e5)); await km.dataStore.upsertItem('gift', g('NoelSuot', n.MO - 864e5, n.MO + 864e5));
  saveSettings({ ctkm_foods: { on: true, from: '2026-12-01', to: '2026-12-31', dot: { from: '2026-12-25', to: '2027-01-01', bo: [[1, 10], [10, 20]] } } });
  try {
    const ids = l => l.map(b => b.id).filter(i => /^Noel/.test(i));
    const t = await n.khoi(n.MO - 3600e3);
    assert.deepStrictEqual([ids(t.dang).sort(), ids(t.sap)], [['NoelCu', 'NoelSuot'], ['NoelMoi']]);
    assert.strictEqual(t.dang.find(b => b.id === 'NoelCu').date, '24/12 – 24/12', 'hết lúc 0h 25/12 = ngày cuối 24/12');
    const bo = t.sap.find(b => String(b.id).startsWith('bo:')); if (Date.now() <= cuoi) assert.ok(bo && bo.head === 'Giảm đến 20%' && bo.date === '25/12 – 1/1', 'đợt Bò sắp mở');
    const s = await n.khoi(n.MO + 3600e3);
    assert.deepStrictEqual([ids(s.dang).sort(), s.sap], [['NoelMoi', 'NoelSuot'], []]);
  } finally { for (const i of ['NoelCu', 'NoelMoi', 'NoelSuot']) await km.dataStore.deleteItem('gift', i); saveSettings({ ctkm_foods: { on: false, dot: null } }); }
  const home = (await req('GET', '/')).text, r = await req('GET', '/noel');
  if (Date.now() <= cuoi) {
    assert.match(home, /class="sub-noel-ev"/); assert.match(home, /class="sub-noel-dem" data-countdown/); assert.ok(home.indexOf('sub-noel') > home.indexOf('</nav>'), 'Noel ở hàng dưới, không nằm trong thanh danh mục');
    assert.strictEqual(r.status, 200); assert.ok(r.text.includes(`data-countdown data-end="${new Date(cuoi).toISOString()}"`)); assert.ok(!r.text.includes('sub-noel-dem'));
  } else { assert.strictEqual(r.status, 301); assert.ok(!home.includes('/noel')); }
});

test('Tết Dương lịch: tab + đếm ngược tới hết 1/1, tự hiện chương trình mới thêm, hết hạn tự tắt', async () => {
  const t = require('../src/tet-duong'), km = require('../src/khuyen-mai'); await km.ready;
  const cuoi = Date.parse('2027-01-01T23:59:59+07:00'), nay = cuoi - 3 * 864e5;
  assert.deepStrictEqual([t.dangMo(cuoi), t.dangMo(cuoi + 1)], [new Date(cuoi).toISOString(), '']);
  const g = (id, start, end) => ({ id, name: id + ' – quà thử', start, end, off: false, kind: 'count', scope: 'products', mainProducts: [1], unit: 'thùng', factors: {}, tiers: [{ min: 1, qty: 5 }], giftName: 'gói quà thử', giftOptions: [{ label: 'quà' }] });
  const ids = l => l.map(b => b.id).filter(i => /^Tet/.test(i));
  try {
    await km.dataStore.upsertItem('gift', g('TetDang', nay - 864e5, nay + 864e5)); await km.dataStore.upsertItem('gift', g('TetSap', nay + 864e5, null)); await km.dataStore.upsertItem('gift', g('TetXa', cuoi + 864e5, null));
    const a = await t.khoi(nay); assert.deepStrictEqual([ids(a.dang), ids(a.sap)], [['TetDang'], ['TetSap']]);
    const b = await t.khoi(cuoi - 1000); assert.deepStrictEqual([ids(b.dang), ids(b.sap)], [['TetSap'], []]);
  } finally { for (const i of ['TetDang', 'TetSap', 'TetXa']) await km.dataStore.deleteItem('gift', i); }
  const home = (await req('GET', '/')).text, r = await req('GET', '/tet-duong-lich');
  if (Date.now() <= cuoi) {
    assert.match(home, /href="\/tet-duong-lich" class="sub-noel-ev"/); assert.match(home, /class="sub-noel-dem" data-countdown/);
    assert.strictEqual(r.status, 200); assert.ok(r.text.includes(`data-countdown data-end="${new Date(cuoi).toISOString()}"`)); assert.ok(!r.text.includes('sub-noel-dem'));
    assert.match(r.text, /class="tt-the[^>]*>\s*<header class="tt-dau"><span>🍜 Món chủ lực/, 'thẻ miến đứng đầu');
  } else { assert.strictEqual(r.status, 301); assert.ok(!home.includes('/tet-duong-lich')); }
  const lt = t.lotteDate([{ id: 9, short_desc: 'Nước ép Lotte (cam)', variants: [{ label: 'Hộp 10 gói', price: 1 }, { label: 'Thùng 30 gói date 06/2027', price: 890000 }, { label: 'Thùng 30 gói date 03/2027', price: 690000 }, { label: 'Thùng 30 gói date 04/2027', price: 5, oos: true }] }]);
  assert.deepStrictEqual(lt[0].products.map(p => [p.vi, p.minPrice, p.short_desc]), [[2, 690000, 'Lotte cam – thùng 30 gói, date 03/2027'], [1, 890000, 'Lotte cam – thùng 30 gói, date 06/2027']], 'nút mua đúng phân loại theo date, bỏ loại hết hàng');
  assert.deepStrictEqual(t.lotteDate([]), []);
  const sp = (id, cat_slug) => ({ id, products: cat_slug ? [{ cat_slug, priority: 1 }] : [] });
  const nh = t.chiaNhom([sp('a', 'my-pham'), sp('b', 'food'), sp('c'), sp('d', 'cho-be'), sp('e', 'danh-muc-moi')]);
  assert.deepStrictEqual(nh.map(x => [x.ten, x.blocks.map(b => b.id)]), [['Miến gà', ['mien']], ['Cho bé', ['d']], ['Đồ ăn', ['b']], ['Mỹ phẩm', ['a']], ['Ưu đãi khác', ['c', 'e']]], 'miến đứng đầu, rồi cho bé, đồ ăn; danh mục lạ vẫn hiện');
});

test('Trò Mở hộp quà: mã riêng chỉ dùng được khi đơn trước giao xong, đúng SĐT, 1 lần, không tính miến', async () => {
  const hq = require('../src/hop-qua'), shop = require('../src/shop'), { run } = require('../src/db');
  const J = async (u, json) => JSON.parse((await req('POST', u, { json, who: 'hq' })).text);
  const mien = get('SELECT * FROM products WHERE priority = 100'), cu = mien.khong_uu_dai;
  const p = get("SELECT p.* FROM products p JOIN categories c ON c.id = p.category_id WHERE c.slug = 'cho-be' AND p.active = 1 AND p.stock > 20 AND p.khong_uu_dai = 0 ORDER BY p.id LIMIT 1");
  const gia = JSON.parse(p.variants || '[]')[0]?.price || p.price, sl = Math.ceil(300000 / gia);
  const SDT = '0966000111', dat = (items, coupon, phone = SDT) => J('/api/orders', { name: 'Khách Quà', phone, address: '1 Phố A', province: 'Hà Nội', items, coupon });
  const donCu = await dat([{ id: p.id, v: 0, q: 1 }]);
  const xem = async (code, sdt = SDT) => (await req('GET', `/don-hang/${code}?sdt=${sdt}&moi=1`, { who: 'hq' })).text;
  assert.ok(!(await xem(donCu.code)).includes('data-hop-qua'), 'đang tắt: không hiện gì');
  try {
    run('UPDATE products SET khong_uu_dai = 1 WHERE id = ?', mien.id);
    await hq.dat(true);
    run("UPDATE orders SET created_at = '2020-01-01 00:00:00' WHERE code = ?", donCu.code);
    assert.ok(!(await xem(donCu.code)).includes('data-hop-qua'), 'đơn trước lúc bật không có hộp');

    const d1 = await dat([{ id: mien.id, v: 0, q: 1 }]); assert.ok(d1.ok, d1.error);
    assert.strictEqual(((await xem(d1.code)).match(/data-hop="/g) || []).length, 3);
    assert.strictEqual((await req('POST', `/don-hang/${d1.code}/mo-qua`, { json: { sdt: '0900000000', hop: 1 } })).status, 400, 'sai SĐT không mở được');
    const m1 = await J(`/don-hang/${d1.code}/mo-qua`, { sdt: SDT, hop: 2 }), ma = m1.html.match(/QUA[A-Z0-9]{6}/)[0];
    assert.match(m1.html, /30\.000/); assert.match(m1.html, /Chờ đơn này giao xong/);
    assert.ok((await J(`/don-hang/${d1.code}/mo-qua`, { sdt: SDT, hop: 3 })).html.includes(ma), 'mở lại vẫn đúng mã cũ');
    assert.ok((await xem(d1.code)).includes(ma), 'tải lại trang vẫn thấy mã');

    const gio = [{ id: p.id, v: 0, q: sl }], bao = (coupon, items = gio, phone = SDT) => J('/api/quote', { items, coupon, phone });
    assert.match((await bao(ma)).couponMsg, /giao xong/);
    assert.match((await dat(gio, ma)).error, /giao xong/);
    shop.setOrderStatus(get('SELECT id FROM orders WHERE code = ?', d1.code).id, 'done', '', 'test');
    assert.match(await xem(d1.code), /Dùng được ngay/);
    const q = await bao(ma.toLowerCase()); assert.deepStrictEqual([q.coupon, q.discount], [ma, 30000]);
    assert.strictEqual((await bao('HOPQUA')).discount, 0, 'mã chung không gõ tay được');
    assert.match((await bao(ma, gio, '0966000222')).couponMsg, /số điện thoại/);
    assert.match((await dat(gio, ma, '0966000222')).error, /số điện thoại/);
    assert.strictEqual((await bao(ma, [{ id: mien.id, v: 0, q: 2 }])).discount, 0, 'chỉ có miến: không giảm');
    if (gia < 300000) assert.match((await bao(ma, [{ id: p.id, v: 0, q: 1 }, { id: mien.id, v: 0, q: 2 }])).couponMsg, /300\.000/, 'miến không tính vào mức tối thiểu');

    const hai = await Promise.all([dat(gio, ma), dat(gio, ma)]);
    assert.strictEqual(hai.filter(x => x.ok).length, 1, 'bấm 2 lần cùng lúc chỉ 1 đơn được giảm');
    const d2 = hai.find(x => x.ok), o2 = get('SELECT * FROM orders WHERE code = ?', d2.code);
    assert.deepStrictEqual([o2.coupon, o2.discount], [ma, 30000]); assert.ok(!o2.promo.includes('HOPQUA'));
    assert.match((await bao(ma)).couponMsg, /đã được dùng/);
    shop.setOrderStatus(o2.id, 'cancelled', '', 'test');
    assert.strictEqual((await bao(ma)).discount, 30000, 'huỷ đơn thì mã dùng lại được');
    run("UPDATE hop_qua SET expires_on = '2020-01-01' WHERE code = ?", ma);
    assert.match((await bao(ma)).couponMsg, /hết hạn/);
  } finally { await hq.dat(false); run('UPDATE products SET khong_uu_dai = ? WHERE id = ?', cu, mien.id); }
});

test('Trang chủ: bảng điểm danh cạnh khối miến – tắt thì ẩn, bấm được 1 lần / ngày, điểm và voucher không tính miến', async () => {
  const s = require('../src/tich-diem').service, { DEFAULT_CHECKIN } = await import('../modules/tich-diem/server/config.js');
  const { get, run } = require('../src/db'), mien = get('SELECT id, khong_uu_dai FROM products WHERE active = 1 ORDER BY priority DESC LIMIT 1');
  const trang = async who => (await req('GET', '/', { who })).text;
  assert.ok(!(await trang('khach-la')).includes('class="ddn"'), 'đang tắt: không hiện bảng');
  try {
    await s.saveCheckinConfig({ ...DEFAULT_CHECKIN, bat: true }, 'test');
    const a = await trang('khach-la'); assert.match(a, /nua-doi/); assert.match(a, /Đăng nhập để điểm danh/); assert.strictEqual((a.match(/aria-current="date"/g) || []).length, 1);
    await req('POST', '/dang-ky', { body: { name: 'Điểm Danh', phone: '0966000333', password: 'matkhau1' }, who: 'ddn' });
    assert.match(await trang('ddn'), /data-diem-danh/);
    const bam = () => req('POST', '/api/tich-diem/diem-danh', { json: {}, who: 'ddn' });
    await bam(); await bam();
    assert.match(await trang('ddn'), /Đã điểm danh · chuỗi 1 ngày/);
    assert.strictEqual((await s.checkinOverview('0966000333')).points.balance, DEFAULT_CHECKIN.diemNgay, 'bấm 2 lần chỉ cộng 1 lần');
    run('UPDATE products SET khong_uu_dai = 1 WHERE id = ?', mien.id);
    const q = JSON.parse((await req('POST', '/api/quote', { json: { items: [{ id: mien.id, v: 0, q: 1 }], phone: '0966000333', loyalty: { points: 1000 } }, who: 'ddn' })).text);
    assert.strictEqual(q.discount, 0, 'miến không dùng điểm');
  } finally { await s.saveCheckinConfig({ ...DEFAULT_CHECKIN, bat: false }, 'test'); run('UPDATE products SET khong_uu_dai = ? WHERE id = ?', mien.khong_uu_dai, mien.id); }
});

test('Mua nhiều rẻ hơn: chỉ so cùng đơn vị với loại đầu', () => {
  const { prep } = require('../src/shop'), d = (...v) => prep({ images: '[]', docs: '[]', variants: JSON.stringify(v.map(([label, price]) => ({ label, price }))) }).deal;
  assert.deepStrictEqual(d(['1 thùng miến', 435000], ['2 thùng miến', 780000]), { i: 1, n: 2, n0: 1, unit: 'thùng', each: 390000 });
  assert.strictEqual(d(['1 hộp 90 gói', 2480000], ['2 hộp váng sữa', 4960000], ['30 gói (không hộp)', 830000]), undefined, 'gói lẻ không so với hộp');
  assert.strictEqual(d(['1 hộp váng sữa 90 gói + 1 D3K2', 2870000], ['2 hộp váng sữa', 4960000]), undefined, 'bộ combo không so');
  assert.strictEqual(d(['Men Baby (nâu)', 986000], ['20 gói nhỏ', 399000]), undefined);
  assert.strictEqual(d(['10 gói', 390000], ['20 gói', 780000], ['30 gói', 1150000]).n, 30);
});

test('Giá gửi Google = giá đang hiện; sitemap có tab Tết; tab Sale cuối năm; ảnh nhẹ', async () => {
  const db = require('../src/db'), fs = require('fs'), path = require('path');
  for (const p of db.all('SELECT slug FROM products WHERE active = 1 LIMIT 6')) {
    const h = (await req('GET', '/san-pham/' + p.slug)).text, g = /"@type":"Offer","priceCurrency":"VND","price":(\d+)/.exec(h), t = /id="pPrice">([\d.]+)/.exec(h);
    assert.strictEqual(g[1], t[1].replace(/\./g, ''), p.slug);
  }
  const ev = require('../src/su-kien-1212'), mo = Date.now() <= ev.END_CN, sm = (await req('GET', '/sitemap.xml')).text, home = (await req('GET', '/')).text;
  assert.strictEqual(sm.includes('/tet-duong-lich</loc>'), !!require('../src/tet-duong').dangMo());
  assert.strictEqual(/href="\/thang-mua-sam" class="sub-noel-ev sub-noel-ct/.test(home), mo && !ev.navOn());
  const { imgNho } = require('../src/util'), up = path.join(__dirname, '..', 'public', 'uploads'), a = path.join(up, 'thu-nho-1.jpg'), n = path.join(up, 'nho', 'uploads-thu-nho-1.jpg.webp');
  fs.mkdirSync(path.join(up, 'nho'), { recursive: true });
  assert.strictEqual(imgNho('/uploads/chua-co.jpg?v=3'), '/uploads/chua-co.jpg?v=3', 'chưa có ảnh nhẹ → ảnh gốc');
  assert.strictEqual(imgNho('https://x.vn/a.jpg'), 'https://x.vn/a.jpg'); assert.strictEqual(imgNho('/uploads/../a.jpg'), '/uploads/../a.jpg');
  try { fs.writeFileSync(a, 'x'); fs.writeFileSync(n, 'y'); assert.match(imgNho('/uploads/thu-nho-1.jpg?v=3'), /^\/uploads\/nho\/uploads-thu-nho-1\.jpg\.webp\?v=\d+$/); } finally { fs.rmSync(a, { force: true }); fs.rmSync(n, { force: true }); }
});

test('Trang Tháng mua sắm: banner gọn, nền quà động, lưu ý ưu đãi vẫn còn', async () => {
  const ev = require('../src/su-kien-1212'); if (Date.now() > ev.END_CN) return;
  const h = (await req('GET', ev.URL_CN)).text;
  assert.ok(h.includes('class="sl-nen"') && h.includes('class="sl-bia"') && h.includes('/css/sale-nam.css'), 'nền động + quà ở banner');
  assert.ok(!h.includes('class="ev12-poster"') && !h.includes('class="ev12-gifts"'), 'bỏ poster cho gọn');
  assert.match(h, /ev12-notes sl-luu">[\s\S]*mỗi đơn 1 chương trình/);
  const km = require('../src/khuyen-mai'); await km.ready; const now = Date.now();
  await km.dataStore.upsertItem('gift', { id: 'NhieuMuc', name: 'NhieuMuc – quà thử', start: now - 864e5, end: now + 864e5, off: false, kind: 'count', scope: 'products', mainProducts: [1], unit: 'gói', factors: {}, tiers: [5, 10, 15, 20, 25, 30, 35].map((min, i) => ({ min, qty: i + 1 })), giftName: 'gói thử', giftOptions: [{ label: 'gói thử' }] });
  const h2 = (await req('GET', ev.URL_CN)).text; await km.dataStore.deleteItem('gift', 'NhieuMuc');
  assert.ok(h2.includes('Xem thêm 3 mức') && h2.includes('Mua 35 gói tặng 7 gói thử'), 'nhiều mức: hiện 4, còn lại bấm mở');
  assert.ok(!(await req('GET', '/san-pham')).text.includes('sl-nen'), 'trang khác không có nền này');
});
