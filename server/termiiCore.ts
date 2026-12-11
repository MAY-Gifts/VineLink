export type TermiiChannel = 'generic' | 'dnd';

export type DlrOutcome = 'delivered' | 'failed' | 'rejected' | 'pending' | 'unknown';

export interface TermiiSenderIdRecord {
  senderId: string;
  status: string;
  company?: string;
  createdAt?: string;
}

export function getTermiiBaseUrl(envUrl?: string): string {
  const raw = (envUrl || 'https://api.termii.com').trim();
  return raw.replace(/\/+$/, '');
}

export function isTermiiSuccessPayload(httpOk: boolean, data: any): boolean {
  if (!httpOk || !data || typeof data !== 'object') {
    return false;
  }
  if (data.error) {
    return false;
  }
  if (typeof data.code === 'string' && data.code.toLowerCase() === 'ok') {
    return true;
  }
  if (typeof data.message_id === 'string' && data.message_id.length > 0) {
    return true;
  }
  if (typeof data.message_id_str === 'string' && data.message_id_str.length > 0) {
    return true;
  }
  return false;
}

export function extractTermiiErrorMessage(data: any, fallback = 'Termii gateway rejected the request.'): string {
  if (!data || typeof data !== 'object') return fallback;
  if (typeof data.message === 'string' && data.message.trim()) return data.message.trim();
  if (typeof data.error === 'string' && data.error.trim()) return data.error.trim();
  return fallback;
}

export function normalizeSenderIdList(data: any): TermiiSenderIdRecord[] {
  const rows = Array.isArray(data?.content)
    ? data.content
    : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data)
        ? data
        : [];

  return rows
    .filter((item: any) => item && typeof item.sender_id === 'string')
    .map((item: any) => ({
      senderId: item.sender_id,
      status: String(item.status || 'unknown').toLowerCase(),
      company: item.company || undefined,
      createdAt: item.created_at || undefined,
    }));
}

export function classifyTermiiDlrStatus(status: string | undefined): DlrOutcome {
  const normalized = (status || '').trim().toUpperCase();
  if (!normalized) return 'unknown';

  if (normalized === 'DELIVERED' || normalized === 'DELIVERED TO HANDSET' || normalized === 'SUCCESS') {
    return 'delivered';
  }
  if (
    normalized.includes('REJECT') ||
    normalized.includes('INVALID SENDER') ||
    normalized.includes('BLACKLIST') ||
    normalized.includes('SPAM')
  ) {
    return 'rejected';
  }
  if (
    normalized.includes('FAILED') ||
    normalized.includes('DND') ||
    normalized.includes('UNDELIVERED') ||
    normalized.includes('EXPIRED') ||
    normalized.includes('ERROR')
  ) {
    return 'failed';
  }
  if (
    normalized.includes('SENT') ||
    normalized.includes('PENDING') ||
    normalized.includes('QUEUED') ||
    normalized.includes('SUBMITTED') ||
    normalized.includes('ACCEPTED') ||
    normalized.includes('BUFFER')
  ) {
    return 'pending';
  }
  return 'unknown';
}

export function extractDlrFailureReason(
  payload: Record<string, unknown> | undefined,
  outcome: DlrOutcome
): string {
  if (outcome !== 'failed' && outcome !== 'rejected') {
    return '';
  }
  const rawStatus = String(payload?.status || '').trim();
  const explicit =
    (typeof payload?.reason === 'string' && payload.reason.trim()) ||
    (typeof payload?.error === 'string' && payload.error.trim()) ||
    (typeof payload?.status_description === 'string' && payload.status_description.trim()) ||
    '';

  if (/dnd/i.test(rawStatus) || /dnd/i.test(explicit)) {
    return 'Blocked by carrier Do-Not-Disturb (DND) filter. Use the DND route for urgent notices if approved.';
  }
  if (outcome === 'rejected') {
    return explicit || `Message rejected by carrier or gateway (${rawStatus || 'Rejected'}). Verify Sender ID approval and recipient format.`;
  }
  return explicit || `Delivery failed (${rawStatus || 'Failed'}). Recipient may be unreachable or out of coverage.`;
}

export function recomputeCampaignRollup(input: {
  recipientCount: number;
  recipients: Array<{ delivery_status: string }>;
  fallbackOutcome?: DlrOutcome;
  currentDelivered?: number;
  currentFailed?: number;
  currentRejected?: number;
}): {
  delivered: number;
  failed: number;
  rejected: number;
  pending: number;
  unknown: number;
  deliveryRate: number | null;
  status: 'submitted' | 'partially_delivered' | 'delivered' | 'failed' | 'rejected';
} {
  let delivered = Number(input.currentDelivered || 0);
  let failed = Number(input.currentFailed || 0);
  let rejected = Number(input.currentRejected || 0);
  let unknown = 0;

  if (input.recipients.length > 0) {
    delivered = input.recipients.filter(r => r.delivery_status === 'delivered').length;
    rejected = input.recipients.filter(r => r.delivery_status === 'rejected').length;
    failed = input.recipients.filter(r => r.delivery_status === 'failed').length;
    unknown = input.recipients.filter(r => r.delivery_status === 'unknown').length;
  } else if (input.fallbackOutcome === 'delivered') {
    delivered += 1;
  } else if (input.fallbackOutcome === 'rejected') {
    rejected += 1;
  } else if (input.fallbackOutcome === 'failed') {
    failed += 1;
  }

  const total = Math.max(0, Number(input.recipientCount || input.recipients.length || 0));
  const negativeTotal = failed + rejected;
  const terminalTotal = delivered + negativeTotal;
  const pending = Math.max(0, total - terminalTotal - unknown);
  const deliveryRate = terminalTotal > 0 ? Number(((delivered / terminalTotal) * 100).toFixed(2)) : null;

  let status: 'submitted' | 'partially_delivered' | 'delivered' | 'failed' | 'rejected' = 'submitted';
  if (terminalTotal > 0) {
    if (delivered > 0 && negativeTotal === 0 && terminalTotal >= total) {
      status = 'delivered';
    } else if (delivered === 0 && rejected > 0 && failed === 0 && terminalTotal >= total) {
      status = 'rejected';
    } else if (delivered === 0 && negativeTotal >= total) {
      status = 'failed';
    } else {
      status = 'partially_delivered';
    }
  }

  return {
    delivered,
    failed,
    rejected,
    pending,
    unknown,
    deliveryRate,
    status,
  };
}

export interface TermiiTransactionRecord {
  id: string;
  messageId: string;
  sender: string;
  receiver: string;
  message: string;
  amount: number;
  status: string;
  normalizedStatus: DlrOutcome;
  channel: string;
  sendBy: string;
  createdAt: string;
}

/**
 * Normalizes Termii's /api/sms/inbox history response (array or paginated wrapper)
 * into deterministic transaction records ordered newest-first.
 */
export function normalizeTermiiHistoryList(data: any): TermiiTransactionRecord[] {
  const rows = Array.isArray(data)
    ? data
    : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.content)
        ? data.content
        : Array.isArray(data?.history)
          ? data.history
          : [];

  return rows
    .filter((item: any) => item && typeof item === 'object')
    .map((item: any, idx: number): TermiiTransactionRecord => {
      const messageId = String(item.message_id || item.message_id_str || item.id || '').trim();
      const rawStatus = String(item.status || 'Unknown').trim();
      const createdAt = String(item.created_at || item.date_created || '').trim();
      const parsedAmount = Number(item.amount ?? 0);

      return {
        id: messageId || `termii-row-${idx}-${createdAt || 'na'}`,
        messageId,
        sender: String(item.sender || item.from || '').trim(),
        receiver: String(item.receiver || item.to || '').trim(),
        message: String(item.message || item.sms || '').trim(),
        amount: Number.isFinite(parsedAmount) ? parsedAmount : 0,
        status: rawStatus,
        normalizedStatus: classifyTermiiDlrStatus(rawStatus),
        channel: String(item.sms_type || item.channel || 'generic').trim(),
        sendBy: String(item.send_by || 'api').trim(),
        createdAt,
      };
    })
    .sort((a: TermiiTransactionRecord, b: TermiiTransactionRecord) => {
      if (!a.createdAt && !b.createdAt) return 0;
      if (!a.createdAt) return 1;
      if (!b.createdAt) return -1;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

export function summarizeTermiiHistory(records: TermiiTransactionRecord[]): {
  totalTransactions: number;
  totalSpent: number;
  deliveredCount: number;
  pendingCount: number;
  failedCount: number;
} {
  let totalSpent = 0;
  let deliveredCount = 0;
  let pendingCount = 0;
  let failedCount = 0;

  for (const r of records) {
    totalSpent += Number.isFinite(r.amount) ? r.amount : 0;
    if (r.normalizedStatus === 'delivered') deliveredCount += 1;
    else if (r.normalizedStatus === 'failed' || r.normalizedStatus === 'rejected') failedCount += 1;
    else pendingCount += 1;
  }

  return {
    totalTransactions: records.length,
    totalSpent: Number(totalSpent.toFixed(2)),
    deliveredCount,
    pendingCount,
    failedCount,
  };
}

