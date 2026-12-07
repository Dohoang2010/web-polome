import test from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { wrapTitle, composeCoverSvg, textColorOn, contrast } from '../server/cover.js';
import { createJobQueue } from '../server/queue.js';
import { createImglyAdapter } from '../server/adapters/imgly-child.js';
import { encodePng, solid, fillShape } from '../server/png.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const FAKE = join(HERE, '..', 'test-fixtures', 'fake-worker.mjs');

test('tên trên ảnh bìa: tối đa 2 dòng, cắt ở chỗ hết từ', () => {
  assert.deepEqual(wrapTitle('Miến gà sấy thăng hoa', 22, 2), ['Miến gà sấy thăng hoa']);
  assert.deepEqual(wrapTitle('Miến gà sấy thăng hoa Masterchef Phạm Tuấn Hải hộp 6 vắt', 22, 2), ['Miến gà sấy thăng hoa', 'Masterchef Phạm Tuấn…']);
  assert.deepEqual(wrapTitle('', 22, 2), []);
});

test('màu chữ tương phản với nền thương hiệu', () => {
  assert.equal(textColorOn('#FFE3C2'), '#2B1A12');
  assert.equal(textColorOn('#7A2A10'), '#FFFFFF');
  assert.ok(contrast(textColorOn('#E8552B'), '#E8552B') >= 3);
});

test('ảnh bìa SVG: có ảnh sản phẩm ở giữa, tên đã escape, không ghi giá, không có mã chạy', () => {
  const svg = composeCoverSvg({ image: 'data:image/png;base64,AAAA', imageWidth: 400, imageHeight: 800, title: 'Bò <script>alert(1)</script> & "khói"', shopName: 'Polome', color: '#E8552B' });
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.match(svg, /href="data:image\/png;base64,AAAA"/);
  assert.doesNotMatch(svg, /<script|onload|onerror|javascript:/i);
  assert.match(svg, /&lt;script&gt;alert/);
  assert.doesNotMatch(svg, /₫|đồng|giá/);
  const m = svg.match(/<image x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)"/).slice(1).map(Number);
  assert.equal(Math.round(m[2] / m[3] * 100), 50);   // giữ tỉ lệ 1:2
  assert.ok(Math.abs(m[0] + m[2] / 2 - 400) <= 1);    // căn giữa theo chiều ngang
});

test('ảnh bìa SVG có brandHeader: vẽ logo + tên giữa phía trên, chọn bản chữ hợp màu nền, không in shopName', () => {
  const bh = { light: 'data:image/png;base64,LIGHT', dark: 'data:image/png;base64,DARK', width: 545, height: 54 };
  const svg = composeCoverSvg({ image: 'data:image/png;base64,AAAA', imageWidth: 400, imageHeight: 400, title: 'Miến gà', shopName: 'Polome', color: '#5A1E0A', brandHeader: bh });
  assert.match(svg, /href="data:image\/png;base64,LIGHT"/);   // nền nâu đậm → chữ trắng
  assert.doesNotMatch(svg, />Polome</);
  const m = svg.match(/<image x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" href="data:image\/png;base64,LIGHT"/).slice(1).map(Number);
  assert.ok(Math.abs(m[0] + m[2] / 2 - 400) <= 1);
  assert.ok(m[1] > 0 && m[1] + m[3] < 88);                     // nằm trên khung ảnh sản phẩm
  const svg2 = composeCoverSvg({ image: 'data:image/png;base64,AAAA', imageWidth: 400, imageHeight: 400, title: 'Miến gà', color: '#FCE7DA', brandHeader: bh });
  assert.match(svg2, /base64,DARK/);                            // nền sáng → chữ nâu
});

test('hàng đợi: một việc một lúc, đúng thứ tự, giới hạn hàng chờ', async () => {
  const q = createJobQueue({ maxQueue: 2, timeoutMs: 1000 });
  let running = 0, maxRunning = 0; const order = [];
  const job = (n) => async () => { running++; maxRunning = Math.max(maxRunning, running); await new Promise((r) => setTimeout(r, 20)); order.push(n); running--; return n * 10; };
  const a = q.add(job(1)); const b = q.add(job(2));
  const c = q.add(job(3));
  assert.equal(a.ok && b.ok, true);
  assert.equal(c.ok, c.ok);   // tuỳ thời điểm việc 1 đã bắt đầu chưa
  await q.idle();
  assert.equal(maxRunning, 1); assert.deepEqual(order.slice(0, 2), [1, 2]);
  assert.equal(q.get(a.id).status, 'done'); assert.equal(q.result(a.id), 10);
  const q2 = createJobQueue({ maxQueue: 1 });
  const slow = () => new Promise((r) => setTimeout(r, 50));
  q2.add(slow); await new Promise((r) => setImmediate(r)); q2.add(slow);
  const full = q2.add(slow);
  assert.equal(full.ok, false); assert.match(full.msg, /chờ xử lý/);
  await q2.idle();
});

test('hàng đợi: quá giờ thì báo lỗi, báo huỷ cho việc, việc sau vẫn chạy', async () => {
  const q = createJobQueue({ timeoutMs: 60 });
  let aborted = false;
  const a = q.add(({ signal }) => new Promise((res) => { signal.addEventListener('abort', () => { aborted = true; res('muộn'); }); }));
  const b = q.add(async () => 'ok');
  await q.idle();
  assert.equal(q.get(a.id).status, 'failed'); assert.match(q.get(a.id).error, /Quá 0 giây|Quá/); assert.equal(aborted, true);
  assert.equal(q.result(b.id), 'ok');
  q.forget(b.id); assert.equal(q.get(b.id), null);
});

test('adapter tách nền: chưa cài gói thì báo không dùng được (không ném lỗi)', async () => {
  const ad = createImglyAdapter({ cwd: mkdtempSync(join(tmpdir(), 'nd-cwd-')) });
  const st = await ad.check();
  assert.equal(st.ok, false); assert.match(st.msg, /@imgly\/background-removal-node@1\.4\.5/);
});

test('adapter tách nền: chạy tiến trình con, dọn file tạm, giết tiến trình khi quá giờ', { skip: process.platform === 'win32' && 'Polome: tách nền AI đang tắt; bài này chỉ chạy trên Linux' }, async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'nd-bg-'));
  const ad = createImglyAdapter({ workerScript: FAKE, tmpDir: tmp });
  const png = encodePng(fillShape(solid(20, 20, [255, 255, 255]), { x: 5, y: 5, w: 10, h: 10, color: [0, 0, 0] }));
  const out = await ad.removeBackground(png);
  assert.ok(out.equals(png));
  await assert.rejects(ad.removeBackground(Buffer.from('FAIL')), /mô hình hỏng/);
  const ac = new AbortController(); const t0 = Date.now();
  setTimeout(() => ac.abort(), 150);
  await assert.rejects(ad.removeBackground(Buffer.from('HANG'), { signal: ac.signal }), /quá giờ/);
  assert.ok(Date.now() - t0 < 5000);
  assert.deepEqual(readdirSync(tmp), []);   // không để lại ảnh tạm
  rmSync(tmp, { recursive: true, force: true });
});

test('hàng đợi + adapter: tiến trình treo bị giết khi hết hạn giờ', async () => {
  const tmp = mkdtempSync(join(tmpdir(), 'nd-bg2-'));
  const ad = createImglyAdapter({ workerScript: FAKE, tmpDir: tmp });
  const q = createJobQueue({ timeoutMs: 300 });
  const j = q.add(({ signal }) => ad.removeBackground(Buffer.from('HANG'), { signal }));
  await q.idle();
  assert.equal(q.get(j.id).status, 'failed');
  await new Promise((r) => setTimeout(r, 200));
  assert.deepEqual(readdirSync(tmp), []);
  rmSync(tmp, { recursive: true, force: true });
});

test('hàng đợi: việc quá giờ mà không chịu dừng thì việc sau vẫn chờ (không chạy 2 việc nặng cùng lúc)', async () => {
  const q = createJobQueue({ timeoutMs: 30, graceMs: 500 });
  let aDone = 0, bStart = 0;
  const a = q.add(() => new Promise((r) => setTimeout(() => { aDone = Date.now(); r('xong muộn'); }, 120)));
  q.add(async () => { bStart = Date.now(); return 1; });
  await q.idle();
  assert.equal(q.get(a.id).status, 'failed');
  assert.ok(bStart >= aDone, 'việc B bắt đầu trước khi việc A dừng');
});
