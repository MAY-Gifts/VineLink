import { TermiiTransaction } from '../types';
import { escapeCsvCell } from './csv';

export const OFFICIAL_RECHARGE_ACCOUNT = {
  bankName: 'Wema Bank',
  accountNumber: '6831631042',
  accountName: 'MFY / Termii Inc-OGH',
  provider: 'Termii Gateway Wallet',
} as const;

export type WalletHistoryStatusFilter = 'all' | 'delivered' | 'pending' | 'failed';

export function filterTermiiHistory(
  records: TermiiTransaction[],
  options: {
    search?: string;
    statusFilter?: WalletHistoryStatusFilter;
  }
): TermiiTransaction[] {
  const query = (options.search || '').trim().toLowerCase();
  const statusFilter = options.statusFilter || 'all';

  return records.filter(record => {
    if (statusFilter === 'delivered' && record.normalizedStatus !== 'delivered') {
      return false;
    }
    if (
      statusFilter === 'failed' &&
      record.normalizedStatus !== 'failed' &&
      record.normalizedStatus !== 'rejected'
    ) {
      return false;
    }
    if (
      statusFilter === 'pending' &&
      record.normalizedStatus !== 'pending' &&
      record.normalizedStatus !== 'unknown'
    ) {
      return false;
    }

    if (!query) return true;

    return (
      record.receiver.toLowerCase().includes(query) ||
      record.sender.toLowerCase().includes(query) ||
      record.message.toLowerCase().includes(query) ||
      record.messageId.toLowerCase().includes(query) ||
      record.status.toLowerCase().includes(query) ||
      record.createdAt.toLowerCase().includes(query)
    );
  });
}

export function buildTermiiHistoryCsv(
  records: TermiiTransaction[],
  currency = 'NGN'
): string {
  const headers = [
    'Date & Time',
    'Message ID',
    'Sender ID',
    'Recipient',
    'Channel',
    `Charge (${currency})`,
    'Status',
    'Message Excerpt',
  ];

  const rows = records.map(r => [
    r.createdAt || '—',
    r.messageId || r.id,
    r.sender || '—',
    r.receiver || '—',
    r.channel || 'generic',
    r.amount.toFixed(2),
    r.status || r.normalizedStatus,
    r.message.slice(0, 140),
  ]);

  return [headers, ...rows]
    .map(row => row.map(cell => escapeCsvCell(String(cell))).join(','))
    .join('\n');
}
