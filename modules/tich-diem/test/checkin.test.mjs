import test from 'node:test';
import assert from 'node:assert/strict';
import { isDoubleDay, streakEnding, longestStreak, rewardsFor, checkinPoints, inProgram, voucherValue, upcomingMilestones } from '../server/checkin.js';
import { DEFAULT_CHECKIN, normalizeCheckinConfig } from '../server/config.js';
import { vnDayStr, addDays, DAY_MS } from '../server/util.js';
import { setup, vn } from './helpers.mjs';

const cfg = JSON.parse(JSON.stringify(DEFAULT_CHECKIN));

test('ngày đôi: ngày = tháng', () => {
  assert.equal(isDoubleDay('2026-12-12'), true);
  assert.equal(isDoubleDay('2026-01-01'), true);
  assert.equal(isDoubleDay('2026-12-11'), false);
});

test('ngày theo giờ Việt Nam: 17:00 UTC đã là ngày hôm sau', () => {
  assert.equal(vnDayStr(Date.parse('2026-11-30T16:59:00Z')), '2026-11-30');
  assert.equal(vnDayStr(Date.parse('2026-11-30T17:00:00Z')), '2026-12-01');
});

test('chuỗi chỉ đếm trong cùng tháng, bỏ 1 ngày là đứt', () => {
  const s = new Set(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  assert.equal(streakEnding(s, '2026-12-02'), 2);          // sang tháng mới tính lại
  assert.equal(streakEnding(s, '2026-11-30'), 2);
  const gap = new Set(['2026-12-01', '2026-12-03']);
  assert.equal(streakEnding(gap, '2026-12-03'), 1);
  assert.equal(longestStreak(new Set(['2026-12-01', '2026-12-02', '2026-12-04'])), 2);
});

test('phần thưởng: ngày đôi theo ngày, mốc 10/20/30 theo tháng, cộng dồn', () => {
  assert.deepEqual(rewardsFor('2026-12-05', 9), []);
  assert.deepEqual(rewardsFor('2026-12-12', 10), [{ source: 'DOUBLE_DATE', period: '2026-12-12' }, { source: 'STREAK_10', period: '2026-12' }]);
  assert.equal(rewardsFor('2026-12-30', 30).length, 3);
});

test('giá trị mặc định như shop cũ: 1.000 điểm/ngày, ngày đôi 30k, mốc 10k/20k/30k, hạn 30 ngày, đơn từ 200k', () => {
  assert.equal(cfg.diemNgay, 1000);
  assert.equal(voucherValue(cfg, 'DOUBLE_DATE'), 30000);
  assert.deepEqual([10, 20, 30].map((m) => voucherValue(cfg, 'STREAK_' + m)), [10000, 20000, 30000]);
  assert.equal(cfg.hanNgay, 30); assert.equal(cfg.donToiThieu, 200000);
  assert.equal(voucherValue({ ...cfg, ngayDoi: { bat: false, giaTri: 30000 } }, 'DOUBLE_DATE'), 0);
});

test('ngày đặc biệt có số điểm riêng; chương trình có ngày bắt đầu / kết thúc', () => {
  const c = { ...cfg, ngayDacBiet: [{ ngay: '2026-10-20', ten: '20/10', diem: 50000 }] };
  assert.deepEqual(checkinPoints(c, '2026-10-20'), { points: 50000, special: '20/10' });
  assert.equal(checkinPoints(c, '2026-10-21').points, 1000);
  assert.equal(inProgram({ ...cfg, batDau: '2026-12-05' }, '2026-12-04'), false);
  assert.equal(inProgram({ ...cfg, ketThuc: '2026-12-05' }, '2026-12-06'), false);
  assert.equal(inProgram({ ...cfg, bat: false }, '2026-12-06'), false);
  assert.deepEqual(upcomingMilestones(cfg, 4, new Set()).map((x) => x.remaining), [6, 16, 26]);
});

test('chuẩn hoá cấu hình: kẹp số, hạn 1..365 ngày, phạm vi hợp lệ', () => {
  const c = normalizeCheckinConfig({ bat: 1, diemNgay: -5, hanNgay: 999, donToiThieu: 'abc', phamVi: { loai: 'xyz' }, mau: 'red', ngayDacBiet: [{ ngay: '2026-13-01', diem: 1 }] });
  assert.equal(c.diemNgay, 0); assert.equal(c.hanNgay, 365); assert.equal(c.donToiThieu, 0);
  assert.equal(c.phamVi.loai, 'tatca'); assert.equal(c.mau, '#E8552B'); assert.equal(c.ngayDacBiet.length, 0);
});

test('điểm danh: lần đầu trong ngày +1.000 điểm, bấm lại không cộng thêm', async () => {
  const { svc, store } = setup({ at: vn('2026-12-03') });
  const a = await svc.checkIn('0912000002', 'button');
  assert.equal(a.ok, true); assert.equal(a.isNew, true); assert.equal(a.points, 1000); assert.equal(a.streak, 1);
  const b = await svc.checkIn('0912000002', 'button');
  assert.equal(b.already, true); assert.equal(b.points, 0); assert.equal(b.balance, 1000);
  assert.equal((await store.listCheckins({})).length, 1);
  assert.equal((await store.listLedger({})).length, 1);
});

test('10 ngày liên tiếp → 1 voucher chuỗi 10 ngày, không cấp trùng; ngày đôi 12/12 → voucher ngày đôi', async () => {
  const { svc, store, clock } = setup();
  for (let i = 0; i < 12; i++) { clock.t = vn('2026-12-01') + i * DAY_MS; await svc.checkIn('0912000002', 'login'); }
  const vs = await store.listVouchers({ phone: '0912000002' });
  assert.deepEqual(vs.map((v) => v.source).sort(), ['DOUBLE_DATE', 'STREAK_10']);
  const s10 = vs.find((v) => v.source === 'STREAK_10');
  assert.equal(s10.value, 10000); assert.equal(s10.minOrder, 200000); assert.equal(s10.expiresAt - s10.issuedAt, 30 * DAY_MS);
  const o = await svc.checkinOverview('0912000002');
  assert.equal(o.streak, 12); assert.equal(o.count, 12); assert.equal(o.checkedInToday, true);
  assert.deepEqual(o.upcoming.map((x) => x.milestone), [20, 30]);
  assert.equal(o.points.balance, 12000);
});

test('bỏ lỡ 1 ngày: chuỗi tính lại; sang tháng mới: chuỗi về 1', async () => {
  const { svc, clock } = setup();
  for (const d of ['2026-12-01', '2026-12-02', '2026-12-04']) { clock.t = vn(d); await svc.checkIn('0912000003'); }
  assert.equal((await svc.checkinOverview('0912000003')).streak, 1);
  clock.t = vn('2026-12-31'); await svc.checkIn('0912000003');
  clock.t = vn('2027-01-01'); const r = await svc.checkIn('0912000003');
  assert.equal(r.streak, 1);
});

test('chương trình tắt / khách bị khoá / SĐT sai thì không điểm danh', async () => {
  const { svc, store } = setup();
  assert.equal((await svc.checkIn('0912000004')).code, 'BLOCKED');
  assert.equal((await svc.checkIn('12345')).code, 'BAD_PHONE');
  await store.saveConfig('checkin', { bat: false });
  assert.equal((await svc.checkIn('0912000002')).code, 'DISABLED');
});

test('tự điểm danh khi đăng nhập chỉ khi bật "tuDong"; lỗi không làm hỏng đăng nhập', async () => {
  const { svc, store } = setup();
  await store.saveConfig('checkin', { tuDong: false });
  assert.equal(await svc.afterLogin({ phone: '0912000002' }), null);
  await store.saveConfig('checkin', { tuDong: true });
  assert.equal((await svc.afterLogin({ phone: '0912000002' })).points, 1000);
  assert.equal(await svc.afterLogin(null), null);
});

test('2 yêu cầu điểm danh cùng lúc chỉ ghi 1 lần', async () => {
  const { svc, store } = setup();
  const rs = await Promise.all([1, 2, 3, 4].map(() => svc.checkIn('0912000002')));
  assert.equal(rs.filter((r) => r.isNew).length, 1);
  assert.equal((await svc.wallet('0912000002')).balance, 1000);
  assert.equal((await store.listCheckins({})).length, 1);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});
