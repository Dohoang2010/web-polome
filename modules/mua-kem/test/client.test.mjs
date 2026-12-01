// Trình duyệt và máy chủ phải so combo giống hệt nhau (không mở trình duyệt: lấy hàm matchCombo trong public/mua-kem.js ra chạy).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { matchCombo } from '../server/goi-y.js';

const src = readFileSync(new URL('../public/mua-kem.js', import.meta.url), 'utf8');
const body = src.slice(src.indexOf('function matchCombo'), src.indexOf('function init'));
const clientMatch = new Function(`${body}; return matchCombo;`)();

// Dạng combo trình duyệt nhận (renderBundleBlock gửi xuống: items {id, v|null, q})
const combos = [
  { id: 'a', name: 'A', price: 100, items: [{ id: 1, v: null, q: 1 }, { id: 2, v: 0, q: 1 }] },
  { id: 'b', name: 'B', price: 100, items: [{ id: 1, v: 1, q: 2 }, { id: 3, v: null, q: 1 }] },
];
const cases = [
  [{ id: 1, v: 0, q: 1 }, { id: 2, v: 0, q: 1 }],
  [{ id: 2, v: 0, q: 1 }, { id: 1, v: 5, q: 1 }],
  [{ id: 1, v: 0, q: 1 }, { id: 2, v: 1, q: 1 }],
  [{ id: 1, v: 1, q: 2 }, { id: 3, v: 0, q: 1 }],
  [{ id: 1, v: 0, q: 2 }, { id: 3, v: 0, q: 1 }],
  [{ id: 1, v: 0, q: 1 }, { id: 2, v: 0, q: 1 }, { id: 3, v: 0, q: 1 }],
  [{ id: 1, v: 0, q: 1 }],
];

test('matchCombo trình duyệt = máy chủ', () => {
  for (const sel of cases) {
    const s = matchCombo(sel, combos), c = clientMatch(sel, combos);
    assert.equal(c ? c.id : null, s ? s.id : null, JSON.stringify(sel));
  }
});

test('mua-kem.js ghi giỏ đúng định dạng Polome {id, v, q} và ưu tiên window.Cart', () => {
  assert.match(src, /const Cart = window\.Cart \|\|/);
  assert.match(src, /items\.push\(\{ id: Number\(id\), v: Number\(v\), q: q \}\)/);
  assert.match(src, /localStorage\.setItem\('cart'/);
});
