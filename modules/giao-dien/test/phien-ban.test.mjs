// Kiểm thử kho cấu hình có phiên bản: nháp → xem thử → xuất bản; lịch sử, so sánh, khôi phục; link xem thử có chữ ký.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSettingsService } from '../server/settings.js';
import { createJsonStore } from '../server/store-json.js';
import { diffValues } from '../server/diff.js';
import { signToken, verifyToken } from '../server/token.js';
import { normalizeTheme, DEFAULT_THEME, THEME_LABELS } from '../server/theme.js';

function make() {
  let t = Date.parse('2026-12-01T09:00:00+07:00') + 123;   // lẻ mili giây: mã link chỉ chứa giây
  const clock = { now: () => t, tick: (ms) => { t += ms; } };
  const published = [];
  const s = createSettingsService({ store: createJsonStore(null), secret: 'khoa-thu-nghiem', siteUrl: 'https://polome.test', now: clock.now, maxVersions: 5,
    onPublished: (k, d, v) => published.push([k, v]) });
  s.register('giao-dien', { label: 'Giao diện', defaults: () => DEFAULT_THEME, normalize: normalizeTheme, labels: THEME_LABELS });
  s.register('doi-tac', { label: 'Đối tác', defaults: () => ({ enabled: false, rate: 10 }), normalize: (d) => ({ enabled: !!d.enabled, rate: Number(d.rate) || 0 }),
    perms: { edit: 'affiliate.settings' } });
  return { s, clock, published };
}
const theme = (primary) => ({ ...DEFAULT_THEME, mau: { ...DEFAULT_THEME.mau, primary } });

test('Chưa xuất bản lần nào → bản đang chạy là mặc định, phiên bản 0', async () => {
  const { s } = make();
  const p = await s.getPublished('giao-dien');
  assert.equal(p.version, 0);
  assert.equal(p.data.mau.primary, '#CC4318');
});

test('Lưu nháp không đổi bản đang chạy; xuất bản mới đổi', async () => {
  const { s, published } = make();
  await s.saveDraft('giao-dien', theme('#2F6FDB'), 'Chị A');
  assert.equal((await s.getPublished('giao-dien')).data.mau.primary, '#CC4318');
  const e = await s.getEditing('giao-dien');
  assert.equal(e.hasDraft, true); assert.equal(e.data.mau.primary, '#2F6FDB'); assert.equal(e.changes, 1);
  const r = await s.publish('giao-dien', 'Chị A', 'Đổi màu xanh');
  assert.equal(r.version, 1);
  assert.equal((await s.getPublished('giao-dien')).data.mau.primary, '#2F6FDB');
  assert.equal((await s.getEditing('giao-dien')).hasDraft, false);
  assert.deepEqual(published, [['giao-dien', 1]]);
});

test('Không có thay đổi thì không cho xuất bản; nháp giống hệt bản đang chạy thì tự bỏ', async () => {
  const { s } = make();
  await assert.rejects(s.publish('giao-dien', 'A'), /Chưa có thay đổi/);
  const r = await s.saveDraft('giao-dien', DEFAULT_THEME, 'A');
  assert.equal(r.hasDraft, false);
});

test('Dữ liệu sai bị chặn ngay khi lưu nháp (dùng normalize của từng khoá)', async () => {
  const { s } = make();
  await assert.rejects(s.saveDraft('giao-dien', { mau: { primary: 'xanh' } }, 'A'), /Màu chính/);
  await assert.rejects(s.saveDraft('khong-co', {}, 'A'), /Không có mục cấu hình/);
});

test('Lịch sử + so sánh dễ đọc + khôi phục về bản nháp', async () => {
  const { s, clock } = make();
  await s.saveDraft('giao-dien', theme('#111111'), 'A'); await s.publish('giao-dien', 'A', 'bản 1');
  clock.tick(60e3);
  await s.saveDraft('giao-dien', { ...theme('#222222'), chu: { body: 'Inter', heading: 'Lora', co: 17 } }, 'B'); await s.publish('giao-dien', 'B', 'bản 2');
  const h = await s.history('giao-dien');
  assert.deepEqual(h.list.map((x) => x.version), [2, 1]);
  assert.equal(h.list[0].current, true);
  const c = await s.compare('giao-dien', 1, 'published');
  const muc = c.changes.map((x) => x.muc);
  assert.ok(muc.includes('Màu chính') && muc.includes('Phông chữ nội dung') && muc.includes('Cỡ chữ nền (px)'));
  assert.equal(c.changes.find((x) => x.muc === 'Màu chính').truoc, '#111111');
  const r = await s.restore('giao-dien', 1, 'C');
  assert.equal(r.restoredFrom, 1);
  assert.equal((await s.getPublished('giao-dien')).data.mau.primary, '#222222', 'khôi phục chưa lên web');
  assert.equal((await s.getEditing('giao-dien')).data.mau.primary, '#111111');
  const p = await s.publish('giao-dien', 'C');
  assert.equal(p.version, 3);
  assert.equal((await s.history('giao-dien')).list[0].note, 'Khôi phục từ phiên bản #1');
});

test('Giữ tối đa maxVersions phiên bản, bản đang chạy không bao giờ bị xoá', async () => {
  const { s } = make();
  for (let i = 1; i <= 7; i++) { await s.saveDraft('doi-tac', { enabled: true, rate: i }, 'A'); await s.publish('doi-tac', 'A'); }
  const h = await s.history('doi-tac');
  assert.deepEqual(h.list.map((x) => x.version), [7, 6, 5, 4, 3]);
  assert.equal((await s.getPublished('doi-tac')).data.rate, 7);
  await assert.rejects(s.restore('doi-tac', 1, 'A'), /Không còn phiên bản #1/);
});

test('Gói khác dùng chung kho: khoá riêng, quyền riêng', async () => {
  const { s } = make();
  const k = s.keys().find((x) => x.key === 'doi-tac');
  assert.equal(k.perms.edit, 'affiliate.settings');
  assert.equal(k.perms.view, 'giao-dien.view');
  await s.saveDraft('doi-tac', { enabled: 1, rate: '12' }, 'A');
  assert.deepEqual((await s.getEditing('doi-tac')).data, { enabled: true, rate: 12 });
});

test('Bỏ bản nháp → quay về bản đang chạy; nhật ký ghi lại thao tác', async () => {
  const { s } = make();
  await s.saveDraft('doi-tac', { enabled: true, rate: 5 }, 'A');
  await s.publish('doi-tac', 'A');
  await s.saveDraft('doi-tac', { enabled: true, rate: 6 }, 'B');
  await s.discardDraft('doi-tac', 'B');
  const st = await s.getEditing('doi-tac');
  assert.equal(st.hasDraft, false); assert.equal(st.data.rate, 5);
  const log = await s.listLog(10);
  assert.deepEqual(log.map((x) => x.action), ['bo-nhap', 'xuat-ban']);
});

test('Link xem thử: chụp bản nháp lúc tạo, có chữ ký, hết hạn, thu hồi được', async () => {
  const { s, clock } = make();
  await s.saveDraft('giao-dien', theme('#2F6FDB'), 'A');
  const l = await s.createPreview(['giao-dien'], 'A', 24);
  assert.match(l.url, /^https:\/\/polome\.test\/\?xem=/);
  await s.saveDraft('giao-dien', theme('#000000'), 'A');               // sửa tiếp sau khi tạo link
  let r = await s.resolvePreview(l.token);
  assert.equal(r.ok, true); assert.equal(r.data['giao-dien'].mau.primary, '#2F6FDB');
  assert.equal((await s.getPublished('giao-dien')).version, 0, 'web thật không đổi');
  const sai = l.token.slice(0, -1) + (l.token.endsWith('A') ? 'B' : 'A');
  assert.equal((await s.resolvePreview(sai)).ok, false);
  assert.equal((await s.listPreviews()).list.length, 1);
  clock.tick(25 * 3600e3);
  r = await s.resolvePreview(l.token); assert.deepEqual(r, { ok: false, reason: 'het-han' });
  const l2 = await s.createPreview(['giao-dien'], 'A');
  assert.ok(Math.abs(l2.exp - clock.now() - 168 * 3600e3) < 1000, 'mặc định 7 ngày như HCK');
  await s.revokePreview(l2.id, 'A');
  assert.deepEqual(await s.resolvePreview(l2.token), { ok: false, reason: 'thu-hoi' });
});

test('Chữ ký: đổi hạn trong mã → sai; khoá khác → sai', () => {
  const t = signToken('abcdefgh12345678', Date.parse('2027-01-01'), 'k1');
  assert.equal(verifyToken(t, 'k1', Date.parse('2026-12-01')).ok, true);
  assert.equal(verifyToken(t, 'k2', Date.parse('2026-12-01')).ok, false);
  const [id, , sig] = t.split('.');
  assert.equal(verifyToken(`${id}.zzzzzz.${sig}`, 'k1', Date.parse('2026-12-01')).ok, false);
  assert.equal(verifyToken('rac', 'k1').ok, false);
});

test('So sánh chung: mảng có id → thêm / xoá / sửa / đổi thứ tự', () => {
  const a = { ds: [{ id: 'a', ten: 'A', bat: true }, { id: 'b', ten: 'B' }], x: 1 };
  const b = { ds: [{ id: 'c', ten: 'C' }, { id: 'a', ten: 'A', bat: false }], x: 1, y: 'mới' };
  const d = diffValues(a, b, { labels: { 'ds.bat': 'Bật', ds: 'Chiến dịch', y: 'Ghi chú' } });
  const kieu = d.map((x) => x.kieu + ':' + x.muc);
  assert.ok(kieu.includes('them:Chiến dịch – C'));
  assert.ok(kieu.includes('xoa:Chiến dịch – B'));
  assert.ok(kieu.includes('sua:Bật – A'));
  assert.ok(kieu.includes('them:Ghi chú'));
  assert.equal(d.find((x) => x.muc === 'Bật – A').sau, 'Tắt');
  assert.deepEqual(diffValues({ q: [1, 2] }, { q: [1, 2] }), []);
});
