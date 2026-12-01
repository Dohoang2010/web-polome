/* Nạp các tệp JS của trình duyệt (public/do-chi-so/*.js) vào một "cửa sổ giả" để kiểm thử bằng node --test */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const THU_MUC = fileURLToPath(new URL('../public/do-chi-so/', import.meta.url));

export function napModule(tep = ['who-growth.js', 'noi-dung.js', 'cau-hinh.js', 'tinh-toan.js', 'goi-y.js', 've.js'], them = {}) {
  const ctx = vm.createContext({ console, Intl, ...them });
  ctx.window = ctx;
  for (const f of tep) vm.runInContext(readFileSync(THU_MUC + f, 'utf8'), ctx, { filename: f });
  return ctx.PolomeDCS;
}
export const THU_MUC_PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
