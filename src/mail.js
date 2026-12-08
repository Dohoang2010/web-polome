// Gửi email qua Gmail (SMTP SSL cổng 465) – không cần thư viện.
// Tài khoản + mật khẩu ứng dụng Gmail nhập ở Admin › Bảo mật hệ thống (lưu data/bot-secrets.json).
const tls = require('tls');

const b64 = s => Buffer.from(String(s), 'utf8').toString('base64');
const head = s => `=?UTF-8?B?${b64(s)}?=`;

/** send({ user, pass, to, subject, text, host?, port? }) – lỗi thì ném Error */
function send({ user, pass, to, subject, text, host = 'smtp.gmail.com', port = 465 }) {
  if (!user || !pass || !to) return Promise.reject(new Error('Chưa đặt tài khoản / mật khẩu email'));
  const body = [`From: ${head('Polome')} <${user}>`, `To: ${to}`, `Subject: ${head(subject)}`, `Date: ${new Date().toUTCString()}`,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '',
    b64(text).replace(/.{76}/g, '$&\r\n')].join('\r\n');
  const steps = [['EHLO polome.vn', 250], ['AUTH LOGIN', 334], [b64(user), 334], [b64(pass.replace(/\s/g, '')), 235],
    [`MAIL FROM:<${user}>`, 250], ...String(to).split(/[,;\s]+/).filter(Boolean).map(t => [`RCPT TO:<${t}>`, 250]), ['DATA', 354], [body + '\r\n.', 250], ['QUIT', 221]];
  return new Promise((ok, fail) => {
    const sock = tls.connect({ host, port, servername: host }), done = e => { sock.destroy(); e ? fail(e) : ok(); };
    sock.setTimeout(15000, () => done(new Error('Hết thời gian chờ máy chủ email')));
    sock.on('error', done);
    let buf = '', i = -1; // -1 = chờ lời chào 220
    sock.on('data', d => {
      buf += d;
      const lines = buf.split('\r\n'); if (!/^\d{3} /.test(lines[lines.length - 2] || '')) return; // chờ đủ dòng cuối "250 ..."
      const code = +lines[lines.length - 2].slice(0, 3), want = i < 0 ? 220 : steps[i][1]; buf = '';
      if (code !== want) return done(new Error(`Email lỗi (${code}): ${lines[lines.length - 2].slice(4, 120)}`));
      if (++i >= steps.length) return done();
      sock.write(steps[i][0] + '\r\n');
      if (steps[i][1] === 221) setTimeout(() => done(), 500);
    });
  });
}

module.exports = { send };
