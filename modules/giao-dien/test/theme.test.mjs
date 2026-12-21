// Kiểm thử trình chỉnh giao diện (server/theme.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../server/theme.js';

test('Mặc định đúng nhận diện Polome: --primary #CC4318, Montserrat cho cả chữ và tiêu đề', () => {
  const css = T.buildCss(T.DEFAULT_THEME);
  assert.match(css, /--primary: #CC4318;/);
  assert.match(css, /--font-body: 'Montserrat'/);
  assert.match(css, /--font-head: 'Montserrat'/);
  assert.match(T.fontHref(T.DEFAULT_THEME), /family=Montserrat.*display=swap/);
});

test('Đổi màu chính → sắc độ đậm nhạt tự tính theo (như HCK apTheme)', () => {
  const css = T.buildCss({ mau: { primary: '#2F6FDB' } });
  assert.match(css, /--primary-100: #/);
  assert.match(css, new RegExp(`--primary-700: ${T.toi('#2F6FDB', 0.24)};`));
  assert.match(css, new RegExp(`--primary-50: ${T.pha('#2F6FDB', 0.055)};`));
});

test('--primary-strong luôn đạt tương phản ≥ 4.6:1 với chữ trắng (WCAG AA)', () => {
  for (const c of ['#E8552B', '#FFB020', '#F0537A', '#2E9E5B', '#FFFF00', '#111111']) {
    const s = T.datTuongPhan(c);
    assert.ok(T.tuongPhan(s, '#FFFFFF') >= 4.6, c + ' → ' + s);
  }
  assert.equal(T.datTuongPhan('#111111'), '#111111');           // đã đủ đậm thì giữ nguyên
});

test('Công thức tương phản WCAG: đen/trắng = 21:1', () => {
  assert.equal(Math.round(T.tuongPhan('#000000', '#FFFFFF')), 21);
  assert.equal(T.tuongPhan('#777777', '#777777'), 1);
});

test('Chặn dữ liệu xấu: màu sai, phông ngoài danh sách (không cho chèn CSS)', () => {
  assert.throws(() => T.normalizeTheme({ mau: { primary: 'red;}body{display:none' } }), /Màu chính/);
  assert.throws(() => T.normalizeTheme({ chu: { body: "Arial'; } * { x: y" } }), /Phông chữ/);
  assert.equal(T.normalizeTheme({ mau: { primary: '#abc' } }).mau.primary, '#AABBCC');
});

test('Giới hạn: cỡ chữ 16–20px, bo góc 0–24, số cột 1–2 / 2–6', () => {
  const t = T.normalizeTheme({ chu: { co: 12 }, bo: { radius: 99 }, boCuc: { cotSanPham: { mobile: 5, desktop: 1 }, rongToiDa: 100 } });
  assert.equal(t.chu.co, 16); assert.equal(t.bo.radius, 24);
  assert.deepEqual(t.boCuc.cotSanPham, { mobile: 2, desktop: 2 });
  assert.equal(t.boCuc.rongToiDa, 960);
});

test('Khối trang chủ: đổi thứ tự, ẩn khối; khối mới mà bản cũ chưa biết được thêm cuối', () => {
  const t = { boCuc: { khoi: [{ key: 'ban-chay', bat: true }, { key: 'banner', bat: false }, { key: 'banner', bat: true }, { key: 'x y' }] } };
  const keys = T.homeBlocks(t);
  assert.equal(keys[0], 'ban-chay');
  assert.ok(!keys.includes('banner'));
  assert.equal(T.normalizeTheme(t).boCuc.khoi.length, T.HOME_BLOCKS.length);
});

test('Lớp header cho <html> và luật CSS áp trực tiếp theo bộ chọn cấu hình', () => {
  const t = { boCuc: { header: { sticky: false, hienTimKiem: false } } };
  assert.deepEqual(T.htmlClasses(t), ['pl-no-sticky', 'pl-an-tim']);
  const css = T.buildCss(t, { selectors: { header: '.site-header', productGrid: '.grid', container: '' } });
  assert.match(css, /\.site-header \{ position: static !important; \}/);
  assert.match(css, /\.grid \{ display: grid;/);
  assert.ok(!/max-width: var\(--container\)/.test(css));
});

test('Cảnh báo tương phản cho quản trị (không chặn lưu)', () => {
  const w = T.contrastWarnings(T.normalizeTheme({ mau: { ink: '#CCCCCC', primary: '#E8552B' } }));
  assert.ok(w.some((x) => /Màu chữ trên nền trang/.test(x)));
  assert.ok(w.some((x) => /--primary-strong/.test(x)));          // #E8552B với chữ trắng < 4.5
});

test('Mã băm ?v= đổi khi CSS đổi', () => {
  assert.notEqual(T.shortHash(T.buildCss({})), T.shortHash(T.buildCss({ mau: { primary: '#000000' } })));
  assert.equal(T.shortHash('abc'), T.shortHash('abc'));
});
