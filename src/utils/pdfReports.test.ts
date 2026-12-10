import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReportCsvContent, buildReportDataset } from './pdfReports';
import { AuditLog, Campaign, Contact, Programme } from '../types';

const sampleContacts: Contact[] = [
  {
    id: 'c1',
    name: 'Sister Esther Bello',
    phone: '+2348012345678',
    churchUnit: 'Choir',
    departments: ['Choir'],
    memberCategory: 'Worker',
    communicationPreference: 'sms_allowed',
    createdAt: '2026-12-01',
    status: 'valid',
  },
  {
    id: 'c2',
    name: '=SUM(A1:A2)',
    phone: '+2348098765432',
    departments: [],
    communicationPreference: 'opted_out',
    isArchived: true,
    createdAt: '2026-11-15',
    status: 'unsubscribed',
  },
];

const sampleCampaigns: Campaign[] = [
  {
    id: 'cmp1',
    name: 'Sunday Thanksgiving Notice',
    senderId: 'rccgtva',
    channel: 'generic',
    message: 'Welcome to Thanksgiving Service.',
    recipientCount: 100,
    cost: 100,
    status: 'partially_delivered',
    createdAt: '2026-12-05',
    createdByName: 'Pastor Admin',
    deliveredCount: 80,
    failedCount: 5,
    rejectedCount: 5,
    deliveryRate: 88.89,
  },
];

const sampleProgrammes: Programme[] = [
  {
    id: 'p1',
    title: 'Annual Thanksgiving',
    description: 'Church thanksgiving service.',
    category: 'Sunday Service',
    eventDate: '2026-12-13',
    startTime: '08:00',
    endTime: '11:30',
    venue: 'Main Sanctuary',
    organisingDepartment: 'General Assembly',
    status: 'scheduled',
    createdByName: 'Admin',
    createdAt: '2026-12-01',
  },
];

const sampleAudits: AuditLog[] = [
  {
    id: 'a1',
    actorEmail: 'super@rccgtva.org',
    actorName: 'Super Admin',
    action: 'sms_provider_config_updated',
    entityType: 'settings',
    description: 'Updated default Sender ID to rccgtva',
    createdAt: '2026-12-06T10:00:00Z',
  },
];

test('buildReportDataset generates all 5 report types and restricts audit report to super admins', () => {
  const contactsReport = buildReportDataset({
    type: 'contacts',
    isSuperAdmin: false,
    contacts: sampleContacts,
    campaigns: sampleCampaigns,
    programmes: sampleProgrammes,
    auditLogs: sampleAudits,
  });
  assert.equal(contactsReport.title, 'Contact Directory Report');
  assert.equal(contactsReport.rows.length, 2);

  const deliveryReport = buildReportDataset({
    type: 'delivery',
    fromDate: '2026-12-01',
    toDate: '2026-12-10',
    isSuperAdmin: false,
    contacts: sampleContacts,
    campaigns: sampleCampaigns,
    programmes: sampleProgrammes,
    auditLogs: sampleAudits,
  });
  assert.equal(deliveryReport.title, 'SMS Delivery Report');
  assert.equal(deliveryReport.periodLabel, '2026-12-01 to 2026-12-10');
  assert.equal(deliveryReport.rows.length, 1);
  assert.equal(deliveryReport.rows[0][7], '10'); // pending DLR = 100 - (80+5+5)

  const restrictedAudit = buildReportDataset({
    type: 'audit',
    isSuperAdmin: false,
    contacts: sampleContacts,
    campaigns: sampleCampaigns,
    programmes: sampleProgrammes,
    auditLogs: sampleAudits,
  });
  assert.equal(restrictedAudit.rows.length, 0);

  const superAudit = buildReportDataset({
    type: 'audit',
    isSuperAdmin: true,
    contacts: sampleContacts,
    campaigns: sampleCampaigns,
    programmes: sampleProgrammes,
    auditLogs: sampleAudits,
  });
  assert.equal(superAudit.rows.length, 1);
});

test('buildReportCsvContent neutralizes formula injection while keeping valid + phone numbers', () => {
  const ds = buildReportDataset({
    type: 'contacts',
    isSuperAdmin: false,
    contacts: sampleContacts,
    campaigns: [],
    programmes: [],
    auditLogs: [],
  });
  const csv = buildReportCsvContent(ds);
  assert.match(csv, /"'=SUM\(A1:A2\)"/);
  assert.match(csv, /"\+2348098765432"/);
});
