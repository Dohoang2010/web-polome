// Kiểm thử bộ lọc HTML với các mẫu tấn công XSS quen thuộc (OWASP XSS Filter Evasion, PortSwigger cheat sheet, mXSS).
import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeHtml, safeUrl, decodeEntities, linesToHtml, ALLOWED_TAGS } from '../server/sanitize.js';

/** Kiểm tra cấu trúc đầu ra: mọi thẻ nằm trong danh sách cho phép, mọi thuộc tính cho phép, link an toàn. */
function assertSafe(out, label) {
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g; let m;
  while ((m = tagRe.exec(out))) {
    const tag = m[1].toLowerCase();
    assert.ok(ALLOWED_TAGS[tag], `${label}: thẻ lạ <${tag}> trong ${out}`);
    const attrRe = /\s([a-z-]+)="([^"]*)"/g; let a; let rest = m[2];
    while ((a = attrRe.exec(m[2]))) {
      assert.ok(ALLOWED_TAGS[tag].includes(a[1]), `${label}: thuộc tính lạ ${a[1]} trong ${out}`);
      if (a[1] === 'href' || a[1] === 'src') {
        const v = decodeEntities(a[2]).replace(/[\s\u0000-\u001F]/g, '').toLowerCase();
        assert.ok(!/^(javascript|vbscript|data|file):/.test(v), `${label}: link nguy hiểm ${a[2]}`);
      }
      rest = rest.replace(a[0], '');
    }
    assert.match(rest, /^\s*$/, `${label}: phần thừa trong thẻ "${rest}" (${out})`);
  }
  assert.doesNotMatch(out, /<script|<iframe|<svg|<style|<object|<embed|<math|<form|<base|<meta|<link/i, label);
  for (const t of out.match(/<[a-z][^>]*>/gi) || []) assert.doesNotMatch(t.replace(/"[^"]*"/g, '""'), /\son[a-z]+\s*=/i, `${label}: còn on*=`);
}

const PAYLOADS = [
  '<script>alert(1)</script>',
  '<SCRIPT SRC=//xss.example/x.js></SCRIPT>',
  '<img src=x onerror=alert(1)>',
  '<img src="x" alt="a" onerror = "alert(1)">',
  '<IMG SRC=JaVaScRiPt:alert(1)>',
  '<img src=x:alert(alt) onerror=eval(src) alt=0>',
  '<img src="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+">',
  '<a href="javascript:alert(1)">x</a>',
  '<a href=" JaVaScRiPt:alert(1)">x</a>',
  '<a href="jav&#x09;ascript:alert(1)">x</a>',
  '<a href="jav\tascript:alert(1)">x</a>',
  '<a href="&#106;avascript:alert(1)">x</a>',
  '<a href="&#0000106&#0000097vascript:alert(1)">x</a>',
  '<a href="&#x6A&#x61&#x76&#x61&#x73&#x63&#x72&#x69&#x70&#x74&#x3A;alert(1)">x</a>',
  '<a href="javascript&colon;alert(1)">x</a>',
  '<a href="java\u0000script:alert(1)">x</a>',
  '<a href="vbscript:msgbox(1)">x</a>',
  '<a href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==">x</a>',
  '<a href="//evil.example/x">x</a>',
  '<a href="/\\evil.example">x</a>',
  '<a href="/trang/a" onclick="alert(1)">x</a>',
  '<a href="/x" style="position:fixed;top:0">x</a>',
  '<svg onload=alert(1)>',
  '<svg><script>alert(1)</script></svg>',
  '<math><mi xlink:href="javascript:alert(1)">x</mi></math>',
  '<iframe src="javascript:alert(1)"></iframe>',
  '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  '<object data="javascript:alert(1)"></object>',
  '<embed src="javascript:alert(1)">',
  '<style>@import "//evil.example/x.css";</style>',
  '<div style="background:url(javascript:alert(1))">x</div>',
  '<p style="behavior:url(x.htc)">x</p>',
  '<base href="javascript:alert(1)//">',
  '<meta http-equiv="refresh" content="0;url=javascript:alert(1)">',
  '<link rel="stylesheet" href="//evil.example/x.css">',
  '<form action="javascript:alert(1)"><button formaction="javascript:alert(1)">x</button></form>',
  '<input onfocus=alert(1) autofocus>',
  '<details open ontoggle=alert(1)>',
  '<body onload=alert(1)>',
  '<scr<script>ipt>alert(1)</script>',
  '<<script>script>alert(1)<</script>/script>',
  '<!--<script>alert(1)--><script>alert(2)</script>',
  '<!--><img src=x onerror=alert(1)>-->',
  '<p title="</p><script>alert(1)</script>">x</p>',
  '<p title=\'"><script>alert(1)</script>\'>x</p>',
  '<noscript><p title="</noscript><img src=x onerror=alert(1)>"></noscript>',
  '<textarea><script>alert(1)</script></textarea>',
  '<template><script>alert(1)</script></template>',
  '<img src=x onerror=alert(1)//',
  '<img/src=x/onerror=alert(1)>',
  '<a href="https://ok.example" onmouseover="alert(1)"\nonclick="alert(2)">x</a>',
  '<a\u000Bhref="javascript:alert(1)">x</a>',
  '<![CDATA[<script>alert(1)</script>]]>',
  '<?xml version="1.0"?><script>alert(1)</script>',
  '"><script>alert(1)</script>',
  '<video><source onerror="alert(1)"></video>',
  '<audio src=x onerror=alert(1)>',
  '<table background="javascript:alert(1)"><tr><td>x</td></tr></table>',
  '<span data-x="1" class="a" id="b" onclick="x">ok</span>',
  '<h2 id="javascript:alert(1)">x</h2>',
  '<img src="https://ok.example/a.jpg" srcset="javascript:alert(1) 1x" alt="a">',
  '<a href="https://ok.example/" target="_top">x</a>',
  '<isindex type=image src=1 onerror=alert(1)>',
  '<marquee onstart=alert(1)>x</marquee>',
  '<x onclick=alert(1)>x</x>',
];

test('mẫu tấn công XSS: đầu ra không còn thẻ / thuộc tính / link nguy hiểm', () => {
  for (const p of PAYLOADS) {
    const { html } = sanitizeHtml(p);
    assertSafe(html, JSON.stringify(p));
  }
});

test('lọc 2 lần cho cùng kết quả (ổn định)', () => {
  for (const p of PAYLOADS) {
    const a = sanitizeHtml(p).html;
    assert.equal(sanitizeHtml(a).html, a, JSON.stringify(p));
  }
});

test('thẻ script / style bị bỏ cả nội dung, thẻ lạ chỉ bỏ vỏ', () => {
  assert.equal(sanitizeHtml('<p>a<script>alert(1)</script>b</p>').html, '<p>ab</p>');
  assert.equal(sanitizeHtml('<div class="x"><p>Chữ</p></div>').html, '<p>Chữ</p>');
  assert.equal(sanitizeHtml('<font color=red>Đỏ</font>').html, 'Đỏ');
  const r = sanitizeHtml('<style>p{}</style><p>x</p>');
  assert.equal(r.html, '<p>x</p>');
  assert.ok(r.warnings.includes('bỏ thẻ <style>'));
});

test('giữ nội dung hợp lệ của bài Cẩm nang', () => {
  const src = '<h2 id="buoc-1">Bước 1</h2><p>Ngâm <strong>miến</strong> 3 phút &amp; để ráo.</p><ul><li>Một</li><li>Hai</li></ul>'
    + '<figure><img src="/media/nd/a-800.webp" alt="Bát miến" width="800" height="600"><figcaption>Bát miến</figcaption></figure>'
    + '<p><a href="/san-pham/mien-ga">Xem sản phẩm</a> · <a href="tel:0900000000">Gọi</a></p>';
  const { html, warnings } = sanitizeHtml(src);
  assert.equal(warnings.length, 0, warnings.join());
  assert.ok(html.includes('<h2 id="buoc-1">Bước 1</h2>'));
  assert.ok(html.includes('<strong>miến</strong> 3 phút &amp; để ráo.'));
  assert.ok(html.includes('<img src="/media/nd/a-800.webp" alt="Bát miến" width="800" height="600" loading="lazy" decoding="async">'));
  assert.ok(html.includes('<a href="/san-pham/mien-ga">Xem sản phẩm</a>'));
  assert.ok(html.includes('<a href="tel:0900000000">'));
});

test('link ngoài được gắn rel và target, link nội bộ thì không', () => {
  const { html } = sanitizeHtml('<a href="https://ngoai.example/x">a</a><a href="https://polome.vn/y">b</a>', { siteHost: 'polome.vn' });
  assert.ok(html.includes('<a href="https://ngoai.example/x" rel="noopener noreferrer nofollow" target="_blank">a</a>'));
  assert.ok(html.includes('<a href="https://polome.vn/y">b</a>'));
});

test('ảnh thiếu alt bị cảnh báo; thẻ không đóng được tự đóng', () => {
  const r = sanitizeHtml('<p><img src="/a.jpg"><b>đậm');
  assert.ok(r.warnings.includes('ảnh thiếu mô tả (alt)'));
  assert.equal(r.html, '<p><img src="/a.jpg" alt="" loading="lazy" decoding="async"><b>đậm</b></p>');
});

test('chữ có dấu < > & được escape, thực thể được giữ nghĩa', () => {
  assert.equal(sanitizeHtml('1 < 2 > 0 &lt;b&gt; &hellip; &unknown;').html, '1 &lt; 2 &gt; 0 &lt;b&gt; … &amp;unknown;');
});

test('safeUrl', () => {
  assert.equal(safeUrl('/san-pham/a?x=1#b'), '/san-pham/a?x=1#b');
  assert.equal(safeUrl('anh/a.jpg'), 'anh/a.jpg');
  assert.equal(safeUrl('https://a.example/x'), 'https://a.example/x');
  assert.equal(safeUrl('mailto:a@b.vn'), 'mailto:a@b.vn');
  assert.equal(safeUrl('mailto:a@b.vn', 'src'), '');
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl('//evil.example'), '');
  assert.equal(safeUrl('https:'), '');
  assert.equal(safeUrl('data:image/png;base64,AAAA', 'src'), '');
});

test('nội dung kiểu HCK (mỗi dòng một đoạn) chuyển sang HTML đã lọc', () => {
  const { html } = linesToHtml(['## Cách nấu', 'Đun sôi <b>nước</b>.', '- Bước 1', '- Bước 2', '![Bát miến](/img/a.jpg)', '[[sp:mien-ga]]', '<script>x</script>']);
  assert.equal(html, '<h2>Cách nấu</h2>\n<p>Đun sôi <b>nước</b>.</p>\n<ul>\n<li>Bước 1</li>\n<li>Bước 2</li>\n</ul>\n'
    + '<figure><img src="/img/a.jpg" alt="Bát miến" loading="lazy" decoding="async"><figcaption>Bát miến</figcaption></figure>\n<p>[[sp:mien-ga]]</p>\n<p></p>');
});

test('lồng quá sâu không làm treo, đầu vào rất dài bị cắt', () => {
  const deep = '<b>'.repeat(5000) + 'x';
  const r = sanitizeHtml(deep);
  assert.ok(r.html.length < 1000);
  const long = sanitizeHtml('a'.repeat(400000));
  assert.equal(long.html.length, 300000);
});
