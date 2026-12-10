import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProgrammeAnnouncementText,
  partitionProgrammes,
  buildCalendarMonthGrid,
  resolveCampaignStatusLabel,
  resolveRecipientStatusLabel,
  computeAccurateDeliveryMetrics,
  validateConfiguredSenderId,
} from './programmes';

test('buildProgrammeAnnouncementText prepares clean RCCG True Vine Assembly draft', () => {
  const text = buildProgrammeAnnouncementText({
    title: 'Thanksgiving Sunday Service',
    category: 'Sunday Service',
    eventDate: '2026-12-13',
    startTime: '08:00',
    venue: 'Main Sanctuary',
    description: 'Join us for a special service.',
  });
  assert.match(text, /RCCG True Vine Assembly: Thanksgiving Sunday Service/);
  assert.match(text, /at 08:00/);
  assert.match(text, /Venue: Main Sanctuary/);
});

test('partitionProgrammes sorts upcoming ascending and past descending', () => {
  const items = [
    { id: '1', eventDate: '2026-12-01', status: 'scheduled' },
    { id: '2', eventDate: '2026-12-20', status: 'scheduled' },
    { id: '3', eventDate: '2026-12-12', status: 'scheduled' },
    { id: '4', eventDate: '2026-12-15', status: 'archived' },
  ];
  const { upcoming, past } = partitionProgrammes(items, '2026-12-10');
  assert.deepEqual(upcoming.map(i => i.id), ['3', '2']);
  assert.deepEqual(past.map(i => i.id), ['4', '1']);
});

test('buildCalendarMonthGrid generates full week rows', () => {
  const cells = buildCalendarMonthGrid(2026, 11); // December 2026
  assert.equal(cells.length % 7, 0);
  const validDays = cells.filter(c => c.dayNumber !== null);
  assert.equal(validDays.length, 31);
  assert.equal(validDays[0].dateIso, '2026-12-01');
  assert.equal(validDays[30].dateIso, '2026-12-31');
});

test('computeAccurateDeliveryMetrics never classifies unconfirmed messages as delivered and tracks rejected', () => {
  const unconfirmed = computeAccurateDeliveryMetrics({
    recipientCount: 50,
    deliveredCount: 0,
    failedCount: 0,
    status: 'submitted',
  });
  assert.equal(unconfirmed.pendingCount, 50);
  assert.equal(unconfirmed.deliveryRate, null);

  const partial = computeAccurateDeliveryMetrics({
    recipientCount: 10,
    deliveredCount: 6,
    failedCount: 1,
    rejectedCount: 1,
    status: 'partially_delivered',
  });
  assert.equal(partial.negativeCount, 2);
  assert.equal(partial.pendingCount, 2);
  assert.equal(partial.deliveryRate, 75);
  assert.equal(resolveCampaignStatusLabel('sending'), 'Submitted');
  assert.equal(resolveCampaignStatusLabel('rejected'), 'Rejected');
  assert.equal(resolveRecipientStatusLabel('submitted'), 'Pending delivery confirmation');
});

test('validateConfiguredSenderId flags unapproved or missing rccgtva without substituting another ID', () => {
  const unregistered = validateConfiguredSenderId('rccgtva', [{ senderId: 'OtherID', status: 'active' }], true);
  assert.equal(unregistered.senderId, 'rccgtva');
  assert.equal(unregistered.state, 'unregistered');
  assert.match(unregistered.warning || '', /rccgtva/);

  const pending = validateConfiguredSenderId('rccgtva', [{ senderId: 'rccgtva', status: 'pending' }], true);
  assert.equal(pending.state, 'pending');
  assert.match(pending.warning || '', /pending/);

  const approved = validateConfiguredSenderId('rccgtva', [{ senderId: 'rccgtva', status: 'active' }], true);
  assert.equal(approved.state, 'approved');
  assert.equal(approved.warning, null);
});

