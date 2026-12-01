// ADAPTER TÁCH NỀN BẰNG AI (TUỲ CHỌN) – chạy @imgly/background-removal-node ở TIẾN TRÌNH CON, giống HCK tach-nen.mjs.
//
// Giao diện mọi adapter tách nền phải có (dev có thể viết adapter khác cùng giao diện):
//   name: string
//   check(): Promise<{ ok:boolean, msg:string }>          dùng được không (đã cài gói chưa, còn đủ RAM không)
//   removeBackground(input:Buffer, { signal }): Promise<Buffer>   trả PNG nền trong suốt; PHẢI dừng ngay khi signal báo huỷ
//
// Vì sao tiến trình con: mô hình AI chiếm khoảng 1 GB RAM khi chạy (HCK đo trên VPS). Chạy trong tiến trình con thì xong việc
// hệ điều hành thu hồi hết RAM, máy chủ web chính không phình ra; quá giờ thì giết hẳn tiến trình (SIGKILL).
// Gói KHÔNG cài sẵn thư viện này. Dev cài trên VPS (xem README "Tách nền AI"): npm i @imgly/background-removal-node@1.4.5
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { freemem, tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomId } from '../util.js';

export const IMGLY_PACKAGE = '@imgly/background-removal-node';
export const IMGLY_VERSION = '1.4.5';   // bản HCK đang chạy (tools/may-chu-vps/package.json)
const DEFAULT_WORKER = join(dirname(fileURLToPath(import.meta.url)), '..', 'bg-worker.mjs');

/**
 * @param {object} [o]
 * @param {string} [o.cwd] thư mục có node_modules chứa @imgly/... (thường là thư mục gốc của app Polome)
 * @param {string} [o.workerScript] script tiến trình con (mặc định server/bg-worker.mjs)
 * @param {string} [o.tmpDir] thư mục tạm cho ảnh vào / ra
 * @param {'small'|'medium'} [o.model='medium'] 'small' nhẹ RAM hơn, viền kém hơn
 * @param {number} [o.minFreeMB=1100] RAM trống tối thiểu trước khi chạy (thiếu thì báo lỗi, không chạy)
 * @param {string[]} [o.nodeArgs] tham số thêm cho node con
 */
export function createImglyAdapter(o = {}) {
  const cwd = o.cwd || process.cwd();
  const workerScript = o.workerScript || DEFAULT_WORKER;
  const model = o.model === 'small' ? 'small' : 'medium';
  const minFreeMB = o.minFreeMB ?? 1100;
  const tmp = () => { const d = o.tmpDir || join(tmpdir(), 'polome-tach-nen'); mkdirSync(d, { recursive: true }); return d; };

  return {
    name: 'imgly',
    async check() {
      try { createRequire(join(cwd, 'package.json')).resolve(IMGLY_PACKAGE); }
      catch { return { ok: false, msg: `Chưa cài ${IMGLY_PACKAGE}@${IMGLY_VERSION} trong ${cwd}. Đang dùng bộ ghép ảnh bìa đơn giản.` }; }
      const free = Math.round(freemem() / 1048576);
      if (free < minFreeMB) return { ok: false, msg: `Máy chủ đang còn ${free} MB RAM trống, cần khoảng ${minFreeMB} MB để tách nền. Thử lại sau hoặc chọn "Không tách nền".` };
      return { ok: true, msg: `Tách nền AI sẵn sàng (mô hình ${model}).` };
    },
    removeBackground(input, { signal, ext = 'png' } = {}) {
      return new Promise((resolve, reject) => {
        if (signal && signal.aborted) return reject(new Error('Đã huỷ'));
        const id = randomId('', 10); const vao = join(tmp(), id + '-vao.' + (/^(png|jpg|webp)$/.test(ext) ? ext : 'png')); const ra = join(tmp(), id + '-ra.png');
        const clean = () => { for (const f of [vao, ra]) try { unlinkSync(f); } catch { /* bỏ qua */ } };
        writeFileSync(vao, input);
        // Chỉ chuyển vài biến môi trường cần thiết: tiến trình con không cần (và không nên thấy) mật khẩu CSDL, SMTP…
        const env = {}; for (const k of ['PATH', 'Path', 'SYSTEMROOT', 'HOME', 'USERPROFILE', 'TMP', 'TEMP', 'TMPDIR', 'LANG']) if (process.env[k]) env[k] = process.env[k];
        env.NODE_ENV = 'production';
        const child = spawn(process.execPath, [...(o.nodeArgs || []), workerScript, vao, ra, model, cwd], { cwd, env, stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
        let err = ''; child.stderr.on('data', (d) => { if (err.length < 4000) err += d; });
        const onAbort = () => { try { child.kill('SIGKILL'); } catch { /* đã thoát */ } };
        if (signal) signal.addEventListener('abort', onAbort, { once: true });
        child.on('error', (e) => { if (signal) signal.removeEventListener('abort', onAbort); clean(); reject(new Error('Không chạy được tiến trình tách nền: ' + e.message)); });
        child.on('close', (code) => {
          if (signal) signal.removeEventListener('abort', onAbort);
          try {
            if (signal && signal.aborted) return reject(new Error('Đã dừng tách nền (quá giờ)'));
            if (code === 0 && existsSync(ra)) return resolve(readFileSync(ra));
            reject(new Error('Tách nền lỗi: ' + (err.trim().split('\n').pop() || `mã thoát ${code}`).slice(-200)));
          } finally { clean(); }
        });
      });
    },
  };
}
