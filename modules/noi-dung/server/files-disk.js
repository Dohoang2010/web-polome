// LƯU FILE ẢNH XUỐNG Ổ ĐĨA – kho file mặc định. Polome đã có chỗ lưu ảnh (dropzone trong admin cũ)?
// Thì truyền hooks.files của Polome (cùng 3 hàm save / read / remove) thay cho file này.
// nginx nên phục vụ thẳng thư mục này ở `mediaUrl` (xem README), Node chỉ phục vụ khi chạy thử.
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';

/** Khoá file hợp lệ: 'nam-thang/ten-file.webp' – chỉ chữ thường, số, '-', '_', '.', '/'; không '..'. */
export const keyOk = (k) => /^[a-z0-9][a-z0-9/_.-]{0,180}$/.test(String(k || '')) && !String(k).includes('..') && !String(k).includes('//');

/**
 * @param {{dir:string, urlPrefix:string}} o
 * @returns {{save:Function, read:Function, remove:Function, pathOf:Function}}
 */
export function createDiskFiles({ dir, urlPrefix }) {
  const root = resolve(dir);
  const pathOf = (key) => {
    if (!keyOk(key)) throw new Error('Tên file không hợp lệ');
    const p = resolve(join(root, key));
    if (!p.startsWith(root + sep)) throw new Error('Tên file không hợp lệ');
    return p;
  };
  return {
    /** Ghi file (nguyên tử: ghi tạm rồi đổi tên). Trả { url }. */
    async save({ key, buffer }) {
      const p = pathOf(key); mkdirSync(dirname(p), { recursive: true });
      writeFileSync(p + '.tmp', buffer); renameSync(p + '.tmp', p);
      return { url: `${urlPrefix}/${key}` };
    },
    async read(key) { const p = pathOf(key); return existsSync(p) ? readFileSync(p) : null; },
    async remove(key) { try { unlinkSync(pathOf(key)); } catch { /* đã xoá */ } },
    pathOf,
  };
}
