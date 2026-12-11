import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OFFICIAL_RECHARGE_ACCOUNT,
  filterTermiiHistory,
  buildTermiiHistoryCsv,
} from './wallet';
import {
  normalizeTermiiHistoryList,
  summarizeTermiiHistory,
} from '../../server/termiiCore';

test('OFFICIAL_RECHARGE_ACCOUNT matches RCCG True Vine Assembly Wema Bank account', () => {
  assert.equal(OFFICIAL_RECHARGE_ACCOUNT.accountNumber, '6831631042');
  assert.equal(OFFICIAL_RECHARGE_ACCOUNT.accountName, 'MFY / Termii Inc-OGH');
  assert.equal(OFFICIAL_RECHARGE_ACCOUNT.bankName, 'Wema Bank');
});

test('normalizeTermiiHistoryList parses Termii array & wrapped objects and sorts newest first', () => {
  const raw = [
    {
      sender: 'rccgtva',
      receiver: '2348011112222',
      message: 'Midweek Service',
      amount: 4.5,
      status: 'Delivered',
      sms_type: 'generic',
      send_by: 'api',
      message_id: 'msg-older',
      created_at: '2026-12-01 09:00:00',
    },
    {
      sender: 'rccgtva',
      receiver: '2348099998888',
      message: 'Sunday Thanksgiving',
      amount: 5.0,
      status: 'DND Failed',
      sms_type: 'dnd',
      send_by: 'api',
      message_id: 'msg-newer',
      created_at: '2026-12-10 14:30:00',
    },
  ];

  const normalized = normalizeTermiiHistoryList({ data: raw });
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].messageId, 'msg-newer');
  assert.equal(normalized[0].normalizedStatus, 'failed');
  assert.equal(normalized[1].messageId, 'msg-older');
  assert.equal(normalized[1].normalizedStatus, 'delivered');

  const summary = summarizeTermiiHistory(normalized);
  assert.equal(summary.totalTransactions, 2);
  assert.equal(summary.totalSpent, 9.5);
  assert.equal(summary.deliveredCount, 1);
  assert.equal(summary.failedCount, 1);
});

test('filterTermiiHistory filters by status and search text', () => {
  const records = normalizeTermiiHistoryList([
    {
      sender: 'rccgtva',
      receiver: '2348011112222',
      message: 'Prayer meeting tonight',
      amount: 4.0,
      status: 'Delivered',
      message_id: 'm1',
      created_at: '2026-12-10 12:00:00',
    },
    {
      sender: 'rccgtva',
      receiver: '2348033334444',
      message: 'Choir rehearsal',
      amount: 4.0,
      status: 'Rejected',
      message_id: 'm2',
      created_at: '2026-12-09 10:00:00',
    },
  ]);

  assert.equal(filterTermiiHistory(records, { statusFilter: 'delivered' }).length, 1);
  assert.equal(filterTermiiHistory(records, { statusFilter: 'failed' }).length, 1);
  assert.equal(filterTermiiHistory(records, { search: 'choir' }).length, 1);
  assert.equal(filterTermiiHistory(records, { search: '2348011112222' }).length, 1);
});

test('buildTermiiHistoryCsv escapes formula injection while preserving headers', () => {
  const records = normalizeTermiiHistoryList([
    {
      sender: 'rccgtva',
      receiver: '2348011112222',
      message: '=SUM(A1:A2)',
      amount: 4.0,
      status: 'Delivered',
      message_id: 'm1',
      created_at: '2026-12-10 12:00:00',
    },
  ]);

  const csv = buildTermiiHistoryCsv(records, 'NGN');
  assert.match(csv, /Charge \(NGN\)/);
  assert.match(csv, /'=SUM\(A1:A2\)/);
});
