// TIẾN TRÌNH CON TÁCH NỀN (do adapters/imgly-child.js gọi):  node bg-worker.mjs <ảnh vào> <ảnh ra.png> <small|medium> <thư mục có node_modules>
// Thư viện @imgly/background-removal-node (giấy phép AGPL-3.0, mã nguồn: https://github.com/imgly/background-removal-js).
// Mô hình nằm sẵn trong gói, chạy offline, không gọi mạng, không tốn phí. Gói KHÔNG cài sẵn: xem README mục "Tách nền AI".
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [vao, ra, model = 'medium', goc = process.cwd()] = process.argv.slice(2);
try {
  // Tìm gói theo thư mục app (không theo vị trí file này) để chép gói vào đâu cũng chạy.
  const duong = createRequire(join(goc, 'package.json')).resolve('@imgly/background-removal-node');
  const { removeBackground } = await import(pathToFileURL(duong).href);
  const blob = await removeBackground(pathToFileURL(vao).href, { model, output: { format: 'image/png', quality: 1 } });
  writeFileSync(ra, Buffer.from(await blob.arrayBuffer()));
  process.exit(0);
} catch (e) {
  process.stderr.write(String((e && e.message) || e) + '\n');
  process.exit(1);
}
