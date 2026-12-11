import crypto from 'crypto';
export {
  type TermiiChannel,
  type DlrOutcome,
  type TermiiSenderIdRecord,
  type TermiiTransactionRecord,
  getTermiiBaseUrl,
  isTermiiSuccessPayload,
  extractTermiiErrorMessage,
  normalizeSenderIdList,
  classifyTermiiDlrStatus,
  extractDlrFailureReason,
  recomputeCampaignRollup,
  normalizeTermiiHistoryList,
  summarizeTermiiHistory,
} from './termiiCore';

export function verifyTermiiWebhookSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secretKey: string | undefined
): boolean {
  const normalizedSecret = (secretKey || '').trim();
  const normalizedSignature = (signatureHeader || '').trim();
  if (!normalizedSecret || !normalizedSignature) return false;

  const expected = crypto
    .createHmac('sha512', normalizedSecret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(normalizedSignature, 'utf8');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function computeWebhookPayloadHash(rawBody: string): string {
  return crypto.createHash('sha256').update(rawBody || '').digest('hex');
}
