// Kiểm thử: ghi nhận đơn cho đối tác (hạn 7 ngày, người bấm sau cùng, khác máy, tự mua).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attribute, pickClick, decideSource } from '../server/attribution.js';
import { normalizeConfig } from '../server/config.js';

const DAY = 864e5;
const NOW = Date.UTC(2026, 11, 15, 5);
const cfg = normalizeConfig({});
const partners = {
  MAI: { code: 'MAI', phone: '0900000201', userId: 'u2', status: 'approved' },
  LAN: { code: 'LAN', phone: '0900000202', userId: 'u3', status: 'approved' },
  KHOA: { code: 'KHOA', phone: '0900000203', status: 'locked' },
};
const getPartner = (c) => partners[c] || null;
const order = { phone: '0900000101', userId: 'u1' };

test('bấm link trên cùng máy, đặt trong hạn → "Qua link"', () => {
  const clicks = [{ id: 'LB1', at: NOW - 2 * DAY, partnerCode: 'MAI' }];
  const r = attribute({ clicks, getPartner, clickId: 'LB1', order, now: NOW, config: cfg });
  assert.equal(r.partner.code, 'MAI'); assert.equal(r.source, 'link');
});

test('hạn 7 ngày tính từ lượt bấm: đúng 7 ngày còn tính, quá 1 ms thì không', () => {
  assert.ok(pickClick([{ id: 'A', at: NOW - 7 * DAY, partnerCode: 'MAI' }], { clickId: 'A', now: NOW, windowDays: 7 }));
  assert.equal(pickClick([{ id: 'A', at: NOW - 7 * DAY - 1, partnerCode: 'MAI' }], { clickId: 'A', now: NOW, windowDays: 7 }), null);
  const r = attribute({ clicks: [{ id: 'A', at: NOW - 8 * DAY, partnerCode: 'MAI' }], getPartner, clickId: 'A', order, now: NOW, config: cfg });
  assert.equal(r, null);
});

test('bấm lại link làm mới hạn: lượt bấm mới nhất còn hạn vẫn tính', () => {
  const clicks = [{ id: 'OLD', at: NOW - 10 * DAY, partnerCode: 'MAI' }, { id: 'NEW', at: NOW - 1 * DAY, partnerCode: 'MAI' }];
  assert.equal(attribute({ clicks, getPartner, clickId: 'NEW', order, now: NOW, config: cfg }).click.id, 'NEW');
});

test('hai đối tác → tính cho người được bấm SAU CÙNG', () => {
  const clicks = [
    { id: 'L1', at: NOW - 3 * DAY, partnerCode: 'MAI', phone: '0900000101' },
    { id: 'L2', at: NOW - 1 * DAY, partnerCode: 'LAN' },
  ];
  const r = attribute({ clicks, getPartner, clickId: 'L2', order, now: NOW, config: cfg });
  assert.equal(r.partner.code, 'LAN'); assert.equal(r.source, 'link');
});

test('khác máy: lượt bấm đã nối SĐT, đặt ở máy khác (không có mã lượt) → "Qua link – khác máy"', () => {
  const clicks = [{ id: 'L1', at: NOW - 2 * DAY, partnerCode: 'MAI', phone: '0900000101' }];
  const r = attribute({ clicks, getPartner, clickId: '', order: { phone: '+84 900 000 101' }, now: NOW, config: cfg });
  assert.equal(r.source, 'other_device');
});

test('SĐT đặt hàng trùng SĐT đối tác, hoặc cùng tài khoản → "Tự mua"', () => {
  const clicks = [{ id: 'L1', at: NOW - DAY, partnerCode: 'MAI' }];
  assert.equal(attribute({ clicks, getPartner, clickId: 'L1', order: { phone: '0900000201' }, now: NOW, config: cfg }).source, 'self');
  assert.equal(decideSource(clicks[0], 'L1', partners.MAI, { phone: '0911111111', userId: 'u2' }), 'self');
});

test('đối tác bị khoá / mã không tồn tại → không tính cho ai (không lùi về đối tác trước)', () => {
  const clicks = [{ id: 'L1', at: NOW - 3 * DAY, partnerCode: 'MAI' }, { id: 'L2', at: NOW - DAY, partnerCode: 'KHOA' }];
  assert.equal(attribute({ clicks, getPartner, clickId: 'L2', order: { phone: '0900000101' }, now: NOW, config: { ...cfg } }), null);
  assert.equal(attribute({ clicks: [{ id: 'X', at: NOW, partnerCode: 'KHONGCO' }], getPartner, clickId: 'X', order, now: NOW, config: cfg }), null);
});

test('chương trình đang tắt → không ghi nhận đơn mới', () => {
  const clicks = [{ id: 'L1', at: NOW - DAY, partnerCode: 'MAI' }];
  assert.equal(attribute({ clicks, getPartner, clickId: 'L1', order, now: NOW, config: { ...cfg, enabled: false } }), null);
});

test('không có lượt bấm nào khớp máy hoặc SĐT → không tính', () => {
  const clicks = [{ id: 'L1', at: NOW - DAY, partnerCode: 'MAI', phone: '0999999999' }];
  assert.equal(attribute({ clicks, getPartner, clickId: 'KHAC', order, now: NOW, config: cfg }), null);
});
