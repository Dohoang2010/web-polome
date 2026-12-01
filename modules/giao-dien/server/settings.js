// KHO CẤU HÌNH CÓ PHIÊN BẢN – dùng chung cho mọi gói: Bản nháp → Xem thử → Xuất bản; Lịch sử, So sánh, Khôi phục.
// Chuyển cách làm của HCK (m-versions.js, preview.js, README "Cách hoạt động"): mọi thay đổi là bản nháp, khách chỉ thấy
// sau khi bấm Xuất bản; mỗi lần Xuất bản là một phiên bản; Khôi phục đưa nội dung cũ về BẢN NHÁP (chưa lên web ngay);
// link xem thử chụp lại bản nháp lúc tạo, có mã riêng, tự hết hạn (mặc định 7 ngày), không cho Google đánh chỉ mục.
import { bad, HttpError, clone, sameJson, str } from './util.js';
import { diffValues } from './diff.js';
import { newId, signToken, verifyToken } from './token.js';

const KEY_RE = /^[a-z0-9][a-z0-9.-]{0,39}$/;
const actorOf = (a) => str(a || 'quản trị', 60);

/**
 * @param {object} o
 * @param {object} o.store         kho (store-json.js khi thử, PostgreSQL khi chạy thật)
 * @param {string} o.secret        khoá ký link xem thử (POLOME_HT_PREVIEW_SECRET)
 * @param {string} [o.siteUrl]     gốc web để dựng link xem thử, vd 'https://polome.vn'
 * @param {number} [o.maxVersions] giữ tối đa bao nhiêu phiên bản mỗi khoá (mặc định 100)
 * @param {number} [o.previewHours] hạn link xem thử mặc định (giờ), mặc định 168 = 7 ngày như HCK
 * @param {(key:string, data:any, version:number)=>any} [o.onPublished] gọi sau mỗi lần xuất bản (vd ghi lại file CSS)
 * @param {() => number} [o.now]
 */
export function createSettingsService(o) {
  const { store } = o;
  const now = o.now || Date.now;
  const maxVersions = o.maxVersions || 100;
  const specs = new Map();
  const log = (action, key, by, detail = '') => store.addLog({ at: now(), action, key, by: actorOf(by), detail: str(detail, 300) });

  function spec(key) { const s = specs.get(key); if (!s) throw new HttpError(404, 'Không có mục cấu hình: ' + str(key, 40)); return s; }

  /**
   * Đăng ký một loại cấu hình. Gói khác gọi hàm này để có nháp/xem thử/phiên bản cho cấu hình của mình.
   * @param {string} key vd 'giao-dien', 'le-hoi', 'doi-tac'
   * @param {{label:string, defaults:()=>any, normalize?:(data:any)=>any, labels?:Record<string,string>,
   *          warnings?:(data:any)=>string[], perms?:{view?:string, edit?:string, publish?:string}}} s
   */
  function register(key, s) {
    if (!KEY_RE.test(key)) throw new Error('Tên khoá cấu hình không hợp lệ: ' + key);
    if (!s || typeof s.defaults !== 'function') throw new Error('Cần hàm defaults() cho ' + key);
    specs.set(key, { label: s.label || key, defaults: s.defaults, normalize: s.normalize || ((x) => x), labels: s.labels || {}, warnings: s.warnings || (() => []),
      perms: { view: 'giao-dien.view', edit: 'giao-dien.edit', publish: 'giao-dien.publish', ...(s.perms || {}) } });
  }
  const keys = () => [...specs.entries()].map(([key, s]) => ({ key, label: s.label, perms: s.perms }));

  async function state(key) { return (await store.getSetting(key)) || { key, publishedVersion: 0, draft: null }; }

  /** Bản đang chạy trên web. Chưa xuất bản lần nào → mặc định, version 0. */
  async function getPublished(key) {
    const s = spec(key); const st = await state(key);
    if (st.publishedVersion) { const v = await store.getVersion(key, st.publishedVersion); if (v) return { version: v.version, data: v.data, at: v.at, by: v.by }; }
    return { version: 0, data: s.normalize(s.defaults()), at: null, by: null };
  }

  /** Dữ liệu cho trang quản trị: bản nháp (nếu có) + bản đang chạy. */
  async function getEditing(key) {
    const s = spec(key); const st = await state(key); const pub = await getPublished(key);
    const d = st.draft;
    const data = d ? d.data : pub.data;
    return { ok: true, key, label: s.label, published: pub, hasDraft: !!d, draft: d ? { at: d.at, by: d.by, baseVersion: d.baseVersion, restoredFrom: d.restoredFrom || null } : null,
      stale: !!d && d.baseVersion !== pub.version, data, warnings: s.warnings(data), changes: d ? diffValues(pub.data, d.data, { labels: s.labels }).length : 0 };
  }

  /** Lưu bản nháp (khách chưa thấy). Dữ liệu được chuẩn hoá bằng normalize của khoá đó. */
  async function saveDraft(key, data, by) {
    const s = spec(key);
    const norm = s.normalize(clone(data));
    return store.withLock(async () => {
      const st = await state(key); const pub = await getPublished(key);
      const keepBase = st.draft ? st.draft.baseVersion : pub.version;
      if (sameJson(norm, pub.data)) { await store.putSetting(key, { ...st, draft: null }); return { ok: true, hasDraft: false, data: norm, warnings: s.warnings(norm), msg: 'Giống hệt bản đang chạy – không còn bản nháp.' }; }
      await store.putSetting(key, { ...st, draft: { data: norm, at: now(), by: actorOf(by), baseVersion: keepBase, restoredFrom: st.draft ? st.draft.restoredFrom || null : null } });
      return { ok: true, hasDraft: true, data: norm, warnings: s.warnings(norm), stale: keepBase !== pub.version };
    });
  }

  async function discardDraft(key, by) {
    spec(key);
    await store.withLock(async () => { const st = await state(key); await store.putSetting(key, { ...st, draft: null }); });
    await log('bo-nhap', key, by);
    return { ok: true };
  }

  /** Xuất bản bản nháp thành phiên bản mới. */
  async function publish(key, by, note) {
    const s = spec(key);
    const r = await store.withLock(async () => {
      const st = await state(key);
      if (!st.draft) throw bad('Chưa có thay đổi nào để xuất bản.');
      const pub = await getPublished(key);
      const version = (st.publishedVersion || 0) + 1;
      const rec = { version, data: st.draft.data, at: now(), by: actorOf(by), note: str(note, 200) || (st.draft.restoredFrom ? `Khôi phục từ phiên bản #${st.draft.restoredFrom}` : ''),
        restoredFrom: st.draft.restoredFrom || null, changes: diffValues(pub.data, st.draft.data, { labels: s.labels }).length };
      await store.insertVersion(key, rec);
      await store.putSetting(key, { ...st, publishedVersion: version, draft: null });
      const all = await store.listVersions(key, 100000);
      const old = all.slice(maxVersions).map((v) => v.version).filter((v) => v !== version);
      if (old.length) await store.deleteVersions(key, old);
      return rec;
    });
    await log('xuat-ban', key, by, `#${r.version} ${r.note}`);
    if (o.onPublished) { try { await o.onPublished(key, r.data, r.version); } catch (e) { console.error('[giao-dien] onPublished', e && e.message); } }
    return { ok: true, version: r.version, at: r.at };
  }

  /** Lịch sử (mới nhất trước), không kèm dữ liệu. */
  async function history(key, limit = 50) {
    spec(key); const st = await state(key);
    const list = await store.listVersions(key, Math.min(200, Math.max(1, limit)));
    return { ok: true, current: st.publishedVersion || 0, list: list.map((v) => ({ version: v.version, at: v.at, by: v.by, note: v.note || '', restoredFrom: v.restoredFrom || null, changes: v.changes ?? null, current: v.version === st.publishedVersion })) };
  }

  /** Lấy dữ liệu theo tên: số phiên bản, 'published' (đang chạy), 'draft' (bản nháp, không có → đang chạy), 'default'. */
  async function resolveRef(key, ref) {
    const s = spec(key);
    if (ref === 'published' || ref === 'dang-chay') { const p = await getPublished(key); return { data: p.data, label: p.version ? `Đang chạy (#${p.version})` : 'Mặc định' }; }
    if (ref === 'draft' || ref === 'nhap') { const st = await state(key); if (st.draft) return { data: st.draft.data, label: 'Bản nháp' }; const p = await getPublished(key); return { data: p.data, label: 'Bản nháp (chưa có, = đang chạy)' }; }
    if (ref === 'default' || ref === 'mac-dinh') return { data: s.normalize(s.defaults()), label: 'Mặc định' };
    const n = Number(ref); if (!Number.isInteger(n) || n < 1) throw bad('Phiên bản không hợp lệ');
    const v = await store.getVersion(key, n); if (!v) throw new HttpError(404, `Không còn phiên bản #${n}`);
    return { data: v.data, label: `Phiên bản #${n}` };
  }

  /** So sánh hai bản, viết thành dòng tiếng Việt dễ đọc. */
  async function compare(key, from, to = 'draft') {
    const s = spec(key); const a = await resolveRef(key, from); const b = await resolveRef(key, to);
    const changes = diffValues(a.data, b.data, { labels: s.labels });
    return { ok: true, from: a.label, to: b.label, changes };
  }

  /** Khôi phục: đưa nội dung phiên bản cũ về BẢN NHÁP (chưa lên web). Bấm Xuất bản mới lên web. */
  async function restore(key, version, by) {
    const s = spec(key); const n = Number(version);
    const v = await store.getVersion(key, n); if (!v) throw new HttpError(404, `Không còn phiên bản #${version}`);
    const data = s.normalize(clone(v.data));       // chuẩn hoá lại: bản cũ thiếu trường mới thì lấy mặc định
    await store.withLock(async () => {
      const st = await state(key); const pub = await getPublished(key);
      await store.putSetting(key, { ...st, draft: { data, at: now(), by: actorOf(by), baseVersion: pub.version, restoredFrom: n } });
    });
    await log('khoi-phuc', key, by, `#${n} → bản nháp`);
    return { ok: true, restoredFrom: n, msg: `Đã đưa phiên bản #${n} về bản nháp. Bấm Xuất bản để đưa lên web.` };
  }

  /* ---------- Link xem thử ---------- */
  const linkOf = (token) => `${(o.siteUrl || '').replace(/\/$/, '')}/?xem=${token}`;

  /** Chụp lại bản nháp hiện tại của các khoá, tạo link có chữ ký, sống `hours` giờ. */
  async function createPreview(keyList, by, hours) {
    const list = (Array.isArray(keyList) && keyList.length ? keyList : [...specs.keys()]).filter((k) => specs.has(k)).slice(0, 20);
    if (!list.length) throw bad('Chưa chọn mục nào để xem thử');
    const h = Math.max(1, Math.min(720, Number(hours) || o.previewHours || 168));
    const data = {};
    for (const k of list) data[k] = (await getEditing(k)).data;
    const id = newId(); const exp = Math.floor((now() + h * 3600e3) / 1000) * 1000;   // làm tròn giây: mã chỉ chứa giây
    await store.insertPreview({ id, keys: list, data, createdAt: now(), exp, by: actorOf(by), revokedAt: null });
    await log('tao-link-xem', list.join(','), by, `hết hạn sau ${h} giờ`);
    const token = signToken(id, exp, o.secret);
    return { ok: true, id, token, url: linkOf(token), exp };
  }

  /** Mở link xem thử: kiểm chữ ký, hạn, đã thu hồi chưa. */
  async function resolvePreview(token) {
    const v = verifyToken(token, o.secret, now()); if (!v.ok) return { ok: false, reason: v.reason };
    const p = await store.getPreview(v.id);
    if (!p || p.exp !== v.exp) return { ok: false, reason: 'sai' };
    if (p.revokedAt) return { ok: false, reason: 'thu-hoi' };
    return { ok: true, id: p.id, data: p.data, keys: p.keys, createdAt: p.createdAt, exp: p.exp };
  }

  async function listPreviews() {
    const t = now();
    return { ok: true, list: (await store.listPreviews()).filter((p) => !p.revokedAt && p.exp > t)
      .map((p) => ({ id: p.id, keys: p.keys, createdAt: p.createdAt, exp: p.exp, by: p.by, url: linkOf(signToken(p.id, p.exp, o.secret)) })) };
  }
  async function revokePreview(id, by) {
    const p = await store.getPreview(String(id || '')); if (!p) throw new HttpError(404, 'Không thấy link xem thử');
    await store.updatePreview(p.id, { revokedAt: now() });
    await log('thu-hoi-link-xem', p.keys.join(','), by);
    return { ok: true };
  }
  /** Dọn link đã hết hạn hơn 30 ngày (gọi hằng ngày). */
  const cleanup = () => store.deletePreviewsBefore(now() - 30 * 864e5);

  /** Cấu hình mặc định của khoá (nút "Khôi phục mặc định" đưa cái này vào bản nháp). */
  const getDefaults = async (key) => { const s = spec(key); return { ok: true, data: s.normalize(s.defaults()) }; };

  return { register, keys, getDefaults, getPublished, getEditing, saveDraft, discardDraft, publish, history, compare, restore,
    createPreview, resolvePreview, listPreviews, revokePreview, cleanup, listLog: (n) => store.listLog(n) };
}
