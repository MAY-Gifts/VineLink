import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSmsMetrics,
  normalizePhoneNumber,
  prepareRecipients,
  isValidSenderId,
  chunkArray,
} from './sms';

test('calculateSmsMetrics handles empty, GSM-7 single, and GSM-7 multi-part messages', () => {
  assert.deepEqual(calculateSmsMetrics(''), {
    charCount: 0,
    segments: 0,
    encoding: 'GSM-7',
    perSegmentLimit: 160,
  });

  const single = calculateSmsMetrics('Hello from KOASTA SMS!');
  assert.equal(single.encoding, 'GSM-7');
  assert.equal(single.segments, 1);
  assert.equal(single.charCount, 22);

  const exact160 = 'A'.repeat(160);
  assert.equal(calculateSmsMetrics(exact160).segments, 1);

  const multi161 = 'A'.repeat(161);
  assert.equal(calculateSmsMetrics(multi161).segments, 2);
  assert.equal(calculateSmsMetrics(multi161).perSegmentLimit, 153);

  // Extended GSM-7 characters like € count as 2 septets
  const withEuro = 'Price: €10';
  assert.equal(calculateSmsMetrics(withEuro).encoding, 'GSM-7');
  assert.equal(calculateSmsMetrics(withEuro).charCount, 11);
});

test('calculateSmsMetrics detects Unicode messages and applies 70/67 limits', () => {
  const emojiMsg = 'Promo alert 🚀';
  const metrics = calculateSmsMetrics(emojiMsg);
  assert.equal(metrics.encoding, 'Unicode');
  assert.equal(metrics.segments, 1);
  assert.equal(metrics.perSegmentLimit, 70);

  const longUnicode = '🚀'.repeat(36); // 72 UTF-16 code units -> 2 segments
  const multi = calculateSmsMetrics(longUnicode);
  assert.equal(multi.encoding, 'Unicode');
  assert.equal(multi.segments, 2);
  assert.equal(multi.perSegmentLimit, 67);
});

test('normalizePhoneNumber converts local and E.164 formats to Termii international digits', () => {
  assert.equal(normalizePhoneNumber('+234 803-123-4567'), '2348031234567');
  assert.equal(normalizePhoneNumber('08031234567', '+234'), '2348031234567');
  assert.equal(normalizePhoneNumber('002348031234567'), '2348031234567');
  assert.equal(normalizePhoneNumber('0241234567', '+233'), '233241234567');
  assert.equal(normalizePhoneNumber('abc123'), null);
  assert.equal(normalizePhoneNumber('12345'), null);
});

test('prepareRecipients deduplicates normalized numbers and flags invalid inputs', () => {
  const result = prepareRecipients(
    ['+2348031234567', '0803 123 4567', '233241234567', 'invalid-phone', ''],
    '+234'
  );
  assert.deepEqual(result.valid, ['2348031234567', '233241234567']);
  assert.deepEqual(result.invalid, ['invalid-phone']);
  assert.equal(result.duplicatesRemoved, 1);
});

test('isValidSenderId enforces Termii 3-11 alphanumeric bounds', () => {
  assert.equal(isValidSenderId('KOASTA'), true);
  assert.equal(isValidSenderId('Koasta123'), true);
  assert.equal(isValidSenderId('AB'), false);
  assert.equal(isValidSenderId('TOO_LONG_SENDER_ID'), false);
  assert.equal(isValidSenderId('Bad@Sender'), false);
});

test('chunkArray splits arrays into bounded batches', () => {
  assert.deepEqual(chunkArray([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.deepEqual(chunkArray([], 5), []);
});
