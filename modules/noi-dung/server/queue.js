// HÀNG ĐỢI VIỆC NẶNG – MỘT NGƯỜI LÀM (một việc một lúc), có giới hạn hàng chờ và hạn giờ.
// Dùng cho tách nền AI (mỗi lần ~1 GB RAM): hai ảnh cùng lúc có thể làm máy chủ 2 GB hết RAM → chỉ chạy lần lượt (như HCK `dangLam`).
import { randomId } from './util.js';

/**
 * @param {object} [o]
 * @param {number} [o.timeoutMs=120000] hạn giờ mỗi việc (HCK: 120 giây)
 * @param {number} [o.maxQueue=5] số việc chờ tối đa (không tính việc đang chạy)
 * @param {number} [o.keep=20] số việc đã xong giữ lại để trang quản trị hỏi kết quả
 * @param {number} [o.keepMs=1800000] giữ kết quả bao lâu (30 phút) – kết quả là ảnh trong RAM nên phải dọn
 * @param {number} [o.graceMs=10000] việc quá giờ: chờ nó dừng hẳn tối đa bao lâu trước khi chạy việc sau
 * @param {() => number} [o.now]
 */
export function createJobQueue(o = {}) {
  const timeoutMs = o.timeoutMs || 120000; const maxQueue = o.maxQueue ?? 5; const keep = o.keep || 20; const keepMs = o.keepMs || 1800000;
  const now = o.now || Date.now; const graceMs = o.graceMs ?? 10000;
  const jobs = new Map(); const waiting = []; let running = null;

  function prune() {
    const done = [...jobs.values()].filter((j) => j.status === 'done' || j.status === 'failed').sort((a, b) => b.finishedAt - a.finishedAt);
    done.forEach((j, i) => { if (i >= keep || now() - j.finishedAt > keepMs) jobs.delete(j.id); });
  }

  async function pump() {
    if (running || !waiting.length) return;
    const job = waiting.shift(); running = job;
    job.status = 'running'; job.startedAt = now();
    const ac = new AbortController(); let timer; let work = null;
    try {
      const timeout = new Promise((_, rej) => { timer = setTimeout(() => { setImmediate(() => ac.abort()); rej(new Error(`Quá ${Math.round(timeoutMs / 1000)} giây, đã dừng. Thử lại hoặc chọn cách "Không tách nền".`)); }, timeoutMs); });
      work = Promise.resolve().then(() => job.fn({ signal: ac.signal, job }));
      job.result = await Promise.race([work, timeout]);
      job.status = 'done';
    } catch (e) { job.status = 'failed'; job.error = String((e && e.message) || e).slice(0, 300); }
    finally {
      clearTimeout(timer); job.fn = null; job.finishedAt = now();
      // Quá giờ: chờ việc cũ dừng hẳn (tối đa graceMs) rồi mới chạy việc sau – tránh 2 việc nặng chạy cùng lúc.
      if (ac.signal.aborted || job.status === 'failed') await Promise.race([work && work.catch(() => {}), new Promise((r) => setTimeout(r, graceMs))]);
      running = null; prune();
    }
    setImmediate(pump);
  }

  return {
    /** Thêm việc. fn({signal}) → Promise<kết quả>. Phải dừng khi signal báo huỷ (adapter tách nền giết tiến trình con). */
    add(fn, meta = {}) {
      if (waiting.length >= maxQueue) return { ok: false, msg: `Đang có ${waiting.length + (running ? 1 : 0)} ảnh chờ xử lý. Đợi xong rồi làm tiếp nhé.` };
      const job = { id: randomId('job_', 12), status: 'queued', meta, createdAt: now(), startedAt: null, finishedAt: null, result: null, error: '', fn };
      jobs.set(job.id, job); waiting.push(job); setImmediate(pump);
      return { ok: true, id: job.id, position: waiting.length + (running ? 1 : 0) };
    },
    /** Trạng thái một việc (không kèm kết quả). */
    get(id) {
      const j = jobs.get(id); if (!j) return null;
      const position = j.status === 'queued' ? waiting.indexOf(j) + 1 + (running ? 1 : 0) : 0;
      return { id: j.id, status: j.status, position, error: j.error, meta: j.meta, createdAt: j.createdAt, startedAt: j.startedAt, finishedAt: j.finishedAt };
    },
    result(id) { const j = jobs.get(id); return j && j.status === 'done' ? j.result : null; },
    /** Bỏ kết quả sau khi đã dùng (giải phóng RAM). */
    forget(id) { const j = jobs.get(id); if (j && (j.status === 'done' || j.status === 'failed')) jobs.delete(id); },
    stats() { return { running: running ? running.id : null, waiting: waiting.length, kept: jobs.size, maxQueue, timeoutMs }; },
    /** Chờ tới khi hết việc (dùng trong kiểm thử). */
    async idle() { while (running || waiting.length) await new Promise((r) => setTimeout(r, 5)); },
  };
}
