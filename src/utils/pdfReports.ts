import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  AuditLog,
  Campaign,
  Contact,
  Programme,
} from '../types';
import {
  computeAccurateDeliveryMetrics,
  formatProgrammeDateReadable,
  resolveCampaignStatusLabel,
} from './programmes';
import { escapeCsvCell } from './csv';

export type ReportType =
  | 'contacts'
  | 'campaigns'
  | 'delivery'
  | 'programmes'
  | 'audit';

export interface ReportSummaryMetric {
  label: string;
  value: string;
}

export interface ReportDataset {
  type: ReportType;
  title: string;
  periodLabel: string;
  generatedAtLabel: string;
  filePrefix: string;
  summaryMetrics: ReportSummaryMetric[];
  headers: string[];
  rows: string[][];
  phoneColumnIndexes?: number[];
}

export interface BuildReportInput {
  type: ReportType;
  fromDate?: string;
  toDate?: string;
  selectedCampaignId?: string;
  isSuperAdmin: boolean;
  contacts: Contact[];
  campaigns: Campaign[];
  programmes: Programme[];
  auditLogs: AuditLog[];
  now?: Date;
}

function formatPeriodLabel(fromDate?: string, toDate?: string): string {
  if (fromDate && toDate) return `${fromDate} to ${toDate}`;
  if (fromDate) return `From ${fromDate}`;
  if (toDate) return `Up to ${toDate}`;
  return 'All Recorded Dates';
}

function inDateRange(isoTimestampOrDate: string | undefined, fromDate?: string, toDate?: string): boolean {
  if (!fromDate && !toDate) return true;
  if (!isoTimestampOrDate) return false;
  const datePart = isoTimestampOrDate.slice(0, 10);
  if (fromDate && datePart < fromDate) return false;
  if (toDate && datePart > toDate) return false;
  return true;
}

export function buildReportDataset(input: BuildReportInput): ReportDataset {
  const {
    type,
    fromDate,
    toDate,
    selectedCampaignId,
    isSuperAdmin,
    contacts,
    campaigns,
    programmes,
    auditLogs,
    now = new Date(),
  } = input;

  const periodLabel = formatPeriodLabel(fromDate, toDate);
  const generatedAtLabel = `${now.toISOString().slice(0, 16).replace('T', ' ')} UTC`;

  if (type === 'contacts') {
    const filtered = contacts.filter(c => inDateRange(c.createdAt, fromDate, toDate));
    const activeCount = filtered.filter(c => !c.isArchived).length;
    const optedOutCount = filtered.filter(
      c => c.communicationPreference === 'opted_out' || c.status === 'unsubscribed'
    ).length;

    return {
      type,
      title: 'Contact Directory Report',
      periodLabel,
      generatedAtLabel,
      filePrefix: 'vinelink-contact-directory-report',
      summaryMetrics: [
        { label: 'Total Records', value: String(filtered.length) },
        { label: 'Active Members', value: String(activeCount) },
        { label: 'Opted Out', value: String(optedOutCount) },
        { label: 'Archived', value: String(filtered.length - activeCount) },
      ],
      headers: [
        'Full Name',
        'Phone Number',
        'Church Unit / Departments',
        'Category',
        'SMS Preference',
        'Status',
        'Added Date',
      ],
      rows: filtered.map(c => [
        c.name,
        c.phone,
        c.departments.length > 0 ? c.departments.join('; ') : c.churchUnit || 'Unassigned',
        c.memberCategory || 'Member',
        c.communicationPreference.replace('_', ' '),
        c.isArchived ? 'Archived' : 'Active',
        c.createdAt || '',
      ]),
      phoneColumnIndexes: [1],
    };
  }

  if (type === 'campaigns') {
    const filtered = campaigns.filter(c => {
      if (selectedCampaignId && selectedCampaignId !== 'all' && c.id !== selectedCampaignId) {
        return false;
      }
      return inDateRange(c.createdAt, fromDate, toDate);
    });
    const totalRecipients = filtered.reduce((acc, c) => acc + c.recipientCount, 0);
    const totalSegments = filtered.reduce((acc, c) => acc + c.cost, 0);

    return {
      type,
      title: 'Campaign Activity Report',
      periodLabel,
      generatedAtLabel,
      filePrefix: 'vinelink-campaign-activity-report',
      summaryMetrics: [
        { label: 'Campaigns', value: String(filtered.length) },
        { label: 'Total Recipients', value: totalRecipients.toLocaleString() },
        { label: 'Total Segments', value: totalSegments.toLocaleString() },
        {
          label: 'Confirmed Delivered',
          value: filtered.reduce((acc, c) => acc + c.deliveredCount, 0).toLocaleString(),
        },
      ],
      headers: [
        'Campaign Title',
        'Dispatched',
        'Created By',
        'Sender ID',
        'Route',
        'Recipients',
        'Segments',
        'Status',
      ],
      rows: filtered.map(c => [
        c.name,
        c.createdAt,
        c.createdByName || 'Administrator',
        c.senderId,
        (c.channel || 'generic').toUpperCase(),
        String(c.recipientCount),
        String(c.cost),
        resolveCampaignStatusLabel(c.status),
      ]),
    };
  }

  if (type === 'programmes') {
    const filtered = programmes.filter(p => inDateRange(p.eventDate, fromDate, toDate));
    const scheduledCount = filtered.filter(p => p.status === 'scheduled').length;
    const completedCount = filtered.filter(p => p.status === 'completed').length;

    return {
      type,
      title: 'Programme Schedule Report',
      periodLabel,
      generatedAtLabel,
      filePrefix: 'vinelink-programme-report',
      summaryMetrics: [
        { label: 'Total Programmes', value: String(filtered.length) },
        { label: 'Scheduled', value: String(scheduledCount) },
        { label: 'Completed', value: String(completedCount) },
        {
          label: 'Departments',
          value: String(new Set(filtered.map(p => p.organisingDepartment).filter(Boolean)).size),
        },
      ],
      headers: [
        'Programme Title',
        'Event Date',
        'Time',
        'Category',
        'Organising Department',
        'Venue',
        'Status',
      ],
      rows: filtered.map(p => [
        p.title,
        formatProgrammeDateReadable(p.eventDate),
        p.startTime ? (p.endTime ? `${p.startTime} - ${p.endTime}` : p.startTime) : '—',
        p.category,
        p.organisingDepartment || 'General Assembly',
        p.venue || '—',
        p.status,
      ]),
    };
  }

  if (type === 'audit') {
    const safeLogs = isSuperAdmin
      ? auditLogs.filter(log => inDateRange(log.createdAt, fromDate, toDate))
      : [];

    return {
      type,
      title: 'Administrative Activity Report',
      periodLabel,
      generatedAtLabel,
      filePrefix: 'vinelink-admin-activity-report',
      summaryMetrics: [
        { label: 'Audit Entries', value: String(safeLogs.length) },
        {
          label: 'Unique Admins',
          value: String(new Set(safeLogs.map(l => l.actorEmail).filter(Boolean)).size),
        },
        {
          label: 'Unique Actions',
          value: String(new Set(safeLogs.map(l => l.action)).size),
        },
        {
          label: 'Access Scope',
          value: isSuperAdmin ? 'Super Admin' : 'Restricted',
        },
      ],
      headers: [
        'Timestamp (UTC)',
        'Administrator',
        'Action',
        'Resource',
        'Description',
      ],
      rows: safeLogs.map(l => [
        l.createdAt.replace('T', ' ').slice(0, 19),
        l.actorName ? `${l.actorName} (${l.actorEmail})` : l.actorEmail || 'System',
        l.action,
        l.entityId ? `${l.entityType} (${l.entityId})` : l.entityType,
        l.description || '—',
      ]),
    };
  }

  // Default: SMS Delivery Report ('delivery')
  const filteredDelivery = campaigns.filter(c => {
    if (selectedCampaignId && selectedCampaignId !== 'all' && c.id !== selectedCampaignId) {
      return false;
    }
    return c.status !== 'draft' && inDateRange(c.createdAt, fromDate, toDate);
  });

  const submittedTotal = filteredDelivery.reduce(
    (acc, c) => acc + (c.submittedCount ?? c.recipientCount),
    0
  );
  const deliveredTotal = filteredDelivery.reduce((acc, c) => acc + c.deliveredCount, 0);
  const failedTotal = filteredDelivery.reduce((acc, c) => acc + c.failedCount, 0);
  const rejectedTotal = filteredDelivery.reduce((acc, c) => acc + (c.rejectedCount || 0), 0);
  const overallMetrics = computeAccurateDeliveryMetrics({
    recipientCount: submittedTotal,
    deliveredCount: deliveredTotal,
    failedCount: failedTotal,
    rejectedCount: rejectedTotal,
    status: 'submitted',
  });

  return {
    type: 'delivery',
    title: 'SMS Delivery Report',
    periodLabel,
    generatedAtLabel,
    filePrefix: 'vinelink-sms-delivery-report',
    summaryMetrics: [
      { label: 'Submitted', value: submittedTotal.toLocaleString() },
      { label: 'Delivered', value: deliveredTotal.toLocaleString() },
      { label: 'Failed / Rejected', value: (failedTotal + rejectedTotal).toLocaleString() },
      {
        label: 'Pending / Rate',
        value:
          overallMetrics.deliveryRate !== null
            ? `${overallMetrics.deliveryRate}% (${overallMetrics.pendingCount} pend.)`
            : `${overallMetrics.pendingCount} Pending DLR`,
      },
    ],
    headers: [
      'Campaign',
      'Dispatched',
      'Sender ID',
      'Status',
      'Submitted',
      'Delivered',
      'Failed / Rej',
      'Pending DLR',
      'Rate',
    ],
    rows: filteredDelivery.map(c => {
      const m = computeAccurateDeliveryMetrics({
        recipientCount: c.recipientCount,
        deliveredCount: c.deliveredCount,
        failedCount: c.failedCount,
        rejectedCount: c.rejectedCount,
        status: c.status,
      });
      return [
        c.name,
        c.createdAt,
        c.senderId,
        resolveCampaignStatusLabel(c.status),
        String(c.recipientCount),
        String(c.deliveredCount),
        String(m.negativeCount),
        String(m.pendingCount),
        m.deliveryRate !== null ? `${m.deliveryRate}%` : 'Pending DLR',
      ];
    }),
  };
}

export function buildReportCsvContent(dataset: ReportDataset): string {
  const phoneCols = new Set(dataset.phoneColumnIndexes || []);
  const headerLine = dataset.headers.map(h => escapeCsvCell(h)).join(',');
  const dataLines = dataset.rows.map(row =>
    row
      .map((cell, idx) =>
        escapeCsvCell(cell, { preservePhonePlus: phoneCols.has(idx) })
      )
      .join(',')
  );
  return [headerLine, ...dataLines].join('\n');
}

export function generateVineLinkPdfReport(
  dataset: ReportDataset,
  options?: { churchName?: string; includeChurchHeader?: boolean }
): void {
  const churchName = (options?.churchName || 'RCCG True Vine Assembly').trim();
  const includeChurchHeader = options?.includeChurchHeader !== false;

  const doc = new jsPDF({
    orientation: dataset.headers.length >= 7 ? 'landscape' : 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 40;
  let cursorY = 40;

  if (includeChurchHeader) {
    doc.setFillColor(63, 81, 53); // Deep Olive #3F5135
    doc.roundedRect(marginX, cursorY, pageWidth - marginX * 2, 74, 8, 8, 'F');

    doc.setTextColor(220, 228, 211); // Light Sage #DCE4D3
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(`${churchName.toUpperCase()} · VINELINK PLATFORM`, marginX + 16, cursorY + 22);

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(17);
    doc.text(dataset.title, marginX + 16, cursorY + 44);

    doc.setTextColor(220, 228, 211);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
      `Reporting Period: ${dataset.periodLabel}   |   Generated: ${dataset.generatedAtLabel}`,
      marginX + 16,
      cursorY + 61
    );

    cursorY += 90;
  } else {
    doc.setTextColor(41, 45, 37);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(`VineLink — ${dataset.title}`, marginX, cursorY + 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(
      `Reporting Period: ${dataset.periodLabel}   |   Generated: ${dataset.generatedAtLabel}`,
      marginX,
      cursorY + 30
    );
    cursorY += 46;
  }

  // Summary metrics bar
  if (dataset.summaryMetrics.length > 0) {
    const gap = 10;
    const boxCount = dataset.summaryMetrics.length;
    const boxWidth = (pageWidth - marginX * 2 - gap * (boxCount - 1)) / boxCount;

    dataset.summaryMetrics.forEach((metric, index) => {
      const boxX = marginX + index * (boxWidth + gap);
      doc.setFillColor(248, 245, 235); // Soft Cream #F8F5EB
      doc.setDrawColor(233, 226, 208); // Sand #E9E2D0
      doc.roundedRect(boxX, cursorY, boxWidth, 44, 6, 6, 'FD');

      doc.setTextColor(116, 121, 109);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text(metric.label.toUpperCase(), boxX + 10, cursorY + 16);

      doc.setTextColor(41, 45, 37);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(String(metric.value), boxX + 10, cursorY + 34);
    });

    cursorY += 60;
  }

  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX, bottom: 46 },
    head: [dataset.headers],
    body: dataset.rows.length > 0
      ? dataset.rows
      : [[`No records matched for ${dataset.periodLabel}.`, ...dataset.headers.slice(1).map(() => '')]],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: [41, 45, 37],
      cellPadding: 6,
      lineColor: [233, 226, 208],
      lineWidth: 0.5,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [63, 81, 53],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 245, 235],
    },
  });

  const totalPages = doc.getNumberOfPages();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(116, 121, 109);
    doc.text(`${churchName} · VineLink`, marginX, pageHeight - 20);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginX, pageHeight - 20, {
      align: 'right',
    });
  }

  const dateSlug = new Date().toISOString().split('T')[0];
  doc.save(`${dataset.filePrefix}-${dateSlug}.pdf`);
}
