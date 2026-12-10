import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import {
  getTermiiBaseUrl,
  isTermiiSuccessPayload,
  extractTermiiErrorMessage,
  normalizeSenderIdList,
  verifyTermiiWebhookSignature,
  classifyTermiiDlrStatus,
  extractDlrFailureReason,
  computeWebhookPayloadHash,
  recomputeCampaignRollup,
} from './termii';

test('getTermiiBaseUrl strips trailing slashes and defaults cleanly', () => {
  assert.equal(getTermiiBaseUrl(), 'https://api.termii.com');
  assert.equal(getTermiiBaseUrl('https://v3.api.termii.com/'), 'https://v3.api.termii.com');
});

test('isTermiiSuccessPayload distinguishes genuine Termii acceptance from errors', () => {
  assert.equal(
    isTermiiSuccessPayload(true, { code: 'ok', message_id: '9122821', message: 'Successfully Sent' }),
    true
  );
  assert.equal(
    isTermiiSuccessPayload(false, { code: 'ok', message_id: '9122821' }),
    false
  );
  assert.equal(
    isTermiiSuccessPayload(true, { message: 'Sender ID not found or unapproved' }),
    false
  );
  assert.equal(
    isTermiiSuccessPayload(true, { error: 'Insufficient balance' }),
    false
  );
});

test('extractTermiiErrorMessage returns Termii error strings cleanly', () => {
  assert.equal(extractTermiiErrorMessage({ message: 'Invalid API Key' }), 'Invalid API Key');
  assert.equal(extractTermiiErrorMessage({}, 'Fallback'), 'Fallback');
});

test('normalizeSenderIdList parses Termii paginated sender ID responses', () => {
  const list = normalizeSenderIdList({
    content: [
      { sender_id: 'rccgtva', status: 'Active', company: 'RCCG True Vine Assembly' },
      { sender_id: 'ALERTS', status: 'Pending' },
    ],
  });
  assert.deepEqual(list, [
    { senderId: 'rccgtva', status: 'active', company: 'RCCG True Vine Assembly', createdAt: undefined },
    { senderId: 'ALERTS', status: 'pending', company: undefined, createdAt: undefined },
  ]);
});

test('verifyTermiiWebhookSignature validates HMAC SHA512 signatures securely', () => {
  const secret = 'test_secret_key';
  const body = JSON.stringify({ message_id: '123', status: 'DELIVERED' });
  const validSig = crypto.createHmac('sha512', secret).update(body).digest('hex');

  assert.equal(verifyTermiiWebhookSignature(body, validSig, secret), true);
  assert.equal(verifyTermiiWebhookSignature(body, 'invalid_sig', secret), false);
  assert.equal(verifyTermiiWebhookSignature(body, undefined, secret), false);
  assert.equal(verifyTermiiWebhookSignature(body, validSig, ''), false);
  assert.equal(verifyTermiiWebhookSignature(body, validSig, undefined), false);
});

test('classifyTermiiDlrStatus classifies delivered, failed, rejected, pending, and unknown accurately', () => {
  assert.equal(classifyTermiiDlrStatus('DELIVERED'), 'delivered');
  assert.equal(classifyTermiiDlrStatus('DND Active on Phone Number'), 'failed');
  assert.equal(classifyTermiiDlrStatus('Message Failed'), 'failed');
  assert.equal(classifyTermiiDlrStatus('Sender ID Rejected'), 'rejected');
  assert.equal(classifyTermiiDlrStatus('SENT'), 'pending');
  assert.equal(classifyTermiiDlrStatus('QUEUED'), 'pending');
  assert.equal(classifyTermiiDlrStatus(''), 'unknown');
  assert.equal(classifyTermiiDlrStatus('SOMETHING_UNRECOGNIZED'), 'unknown');
});

test('extractDlrFailureReason produces safe human-readable reasons without secrets', () => {
  assert.match(
    extractDlrFailureReason({ status: 'DND Active on Phone Number' }, 'failed'),
    /Do-Not-Disturb/
  );
  assert.match(
    extractDlrFailureReason({ status: 'Message Rejected', reason: 'Invalid Sender' }, 'rejected'),
    /Invalid Sender/
  );
  assert.equal(extractDlrFailureReason({ status: 'DELIVERED' }, 'delivered'), '');
});

test('computeWebhookPayloadHash produces deterministic SHA-256 digests for deduplication', () => {
  const h1 = computeWebhookPayloadHash('{"message_id":"1","status":"DELIVERED"}');
  const h2 = computeWebhookPayloadHash('{"message_id":"1","status":"DELIVERED"}');
  const h3 = computeWebhookPayloadHash('{"message_id":"1","status":"FAILED"}');
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.equal(h1.length, 64);
});

test('recomputeCampaignRollup computes counts, rate, and status from recipients', () => {
  const partial = recomputeCampaignRollup({
    recipientCount: 4,
    recipients: [
      { delivery_status: 'delivered' },
      { delivery_status: 'rejected' },
      { delivery_status: 'submitted' },
      { delivery_status: 'submitted' },
    ],
  });
  assert.equal(partial.delivered, 1);
  assert.equal(partial.rejected, 1);
  assert.equal(partial.failed, 0);
  assert.equal(partial.pending, 2);
  assert.equal(partial.deliveryRate, 50);
  assert.equal(partial.status, 'partially_delivered');

  const allDelivered = recomputeCampaignRollup({
    recipientCount: 2,
    recipients: [{ delivery_status: 'delivered' }, { delivery_status: 'delivered' }],
  });
  assert.equal(allDelivered.status, 'delivered');
  assert.equal(allDelivered.deliveryRate, 100);
});
