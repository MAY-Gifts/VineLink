import { TermiiSenderId } from '../types';

export interface ProgrammeSummaryInput {
  title: string;
  category: string;
  eventDate: string;
  startTime?: string;
  endTime?: string;
  venue?: string;
  description?: string;
}

export function formatProgrammeDateReadable(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function buildProgrammeAnnouncementText(programme: ProgrammeSummaryInput): string {
  const readableDate = formatProgrammeDateReadable(programme.eventDate);
  const timePart = programme.startTime
    ? programme.endTime
      ? `${programme.startTime} - ${programme.endTime}`
      : programme.startTime
    : '';

  const lines = [
    `RCCG True Vine Assembly: ${programme.title}`,
    readableDate ? `Date: ${readableDate}${timePart ? ` at ${timePart}` : ''}` : '',
    programme.venue ? `Venue: ${programme.venue}` : '',
    programme.description ? programme.description.trim() : '',
  ].filter(Boolean);

  return lines.join('\n');
}

export function partitionProgrammes<T extends { eventDate: string; status: string }>(
  programmes: T[],
  todayIso: string
): { upcoming: T[]; past: T[] } {
  const upcoming: T[] = [];
  const past: T[] = [];

  for (const item of programmes) {
    if (item.status === 'archived' || item.status === 'completed' || item.eventDate < todayIso) {
      past.push(item);
    } else {
      upcoming.push(item);
    }
  }

  upcoming.sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  past.sort((a, b) => b.eventDate.localeCompare(a.eventDate));

  return { upcoming, past };
}

export interface CalendarCell {
  dateIso: string | null;
  dayNumber: number | null;
}

export function buildCalendarMonthGrid(year: number, monthZeroIndexed: number): CalendarCell[] {
  const firstDayOfWeek = new Date(year, monthZeroIndexed, 1).getDay(); // 0 = Sun
  const daysInMonth = new Date(year, monthZeroIndexed + 1, 0).getDate();
  const cells: CalendarCell[] = [];

  for (let i = 0; i < firstDayOfWeek; i++) {
    cells.push({ dateIso: null, dayNumber: null });
  }

  const mm = String(monthZeroIndexed + 1).padStart(2, '0');
  for (let day = 1; day <= daysInMonth; day++) {
    const dd = String(day).padStart(2, '0');
    cells.push({
      dateIso: `${year}-${mm}-${dd}`,
      dayNumber: day,
    });
  }

  while (cells.length % 7 !== 0) {
    cells.push({ dateIso: null, dayNumber: null });
  }

  return cells;
}

export function resolveCampaignStatusLabel(status: string): string {
  const map: Record<string, string> = {
    draft: 'Draft',
    queued: 'Queued',
    processing: 'Processing',
    sending: 'Submitted',
    submitted: 'Submitted',
    accepted: 'Accepted',
    pending: 'Pending delivery confirmation',
    partially_delivered: 'Partially Delivered',
    completed: 'Delivered',
    delivered: 'Delivered',
    failed: 'Failed',
    rejected: 'Rejected',
    unknown: 'Unknown',
  };
  return map[status] || status;
}

export function resolveRecipientStatusLabel(status: string): string {
  const map: Record<string, string> = {
    created: 'Queued',
    queued: 'Queued',
    submitted: 'Pending delivery confirmation',
    accepted: 'Pending delivery confirmation',
    pending: 'Pending delivery confirmation',
    delivered: 'Delivered',
    failed: 'Failed',
    rejected: 'Rejected',
    unknown: 'Unknown',
  };
  return map[status] || status;
}

export function computeAccurateDeliveryMetrics(input: {
  recipientCount: number;
  deliveredCount: number;
  failedCount: number;
  rejectedCount?: number;
  status: string;
}): { pendingCount: number; negativeCount: number; deliveryRate: number | null } {
  const total = Math.max(0, input.recipientCount);
  const delivered = Math.max(0, input.deliveredCount);
  const failed = Math.max(0, input.failedCount);
  const rejected = Math.max(0, input.rejectedCount || 0);
  const negativeCount = failed + rejected;
  const reported = delivered + negativeCount;
  const pendingCount = Math.max(0, total - reported);
  const deliveryRate = reported > 0 ? Number(((delivered / reported) * 100).toFixed(2)) : null;

  return { pendingCount, negativeCount, deliveryRate };
}

export interface SenderIdValidationResult {
  senderId: string;
  state: 'approved' | 'pending' | 'unregistered' | 'unverified';
  rawStatus?: string;
  warning: string | null;
}

export function validateConfiguredSenderId(
  configuredSenderId: string,
  senderIds: TermiiSenderId[],
  senderIdsLoaded: boolean
): SenderIdValidationResult {
  const cleanId = (configuredSenderId || '').trim();
  if (!cleanId) {
    return {
      senderId: '',
      state: 'unverified',
      warning: 'No Sender ID is configured. Set an approved Sender ID (e.g. rccgtva) in Administration.',
    };
  }

  if (!senderIdsLoaded) {
    return {
      senderId: cleanId,
      state: 'unverified',
      warning: null,
    };
  }

  const matched = senderIds.find(s => s.senderId.toLowerCase() === cleanId.toLowerCase());
  if (!matched) {
    return {
      senderId: cleanId,
      state: 'unregistered',
      warning: `Configured Sender ID "${cleanId}" is not registered in your Termii account yet. Sending may be rejected until Termii approves "${cleanId}".`,
    };
  }

  const status = matched.status.toLowerCase();
  if (status === 'active' || status === 'approved' || status === 'unblocked') {
    return {
      senderId: matched.senderId,
      state: 'approved',
      rawStatus: matched.status,
      warning: null,
    };
  }

  return {
    senderId: matched.senderId,
    state: 'pending',
    rawStatus: matched.status,
    warning: `Configured Sender ID "${matched.senderId}" currently has status "${matched.status}" in Termii and is not yet active for live dispatch.`,
  };
}
