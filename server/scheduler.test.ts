import test from 'node:test';
import assert from 'node:assert/strict';
import { validateScheduledTime } from './scheduler';

test('validateScheduledTime rejects past dates and invalid formats', () => {
  const pastDate = new Date(Date.now() - 3600 * 1000).toISOString();
  const resPast = validateScheduledTime(pastDate);
  assert.equal(resPast.valid, false);
  assert.match(resPast.error || '', /future/i);

  const resInvalid = validateScheduledTime('not-a-date');
  assert.equal(resInvalid.valid, false);
});

test('validateScheduledTime accepts future dates', () => {
  const futureDate = new Date(Date.now() + 3600 * 24 * 1000).toISOString();
  const resFuture = validateScheduledTime(futureDate);
  assert.equal(resFuture.valid, true);
});
