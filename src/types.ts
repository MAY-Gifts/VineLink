export type AdminRole = 'super_admin' | 'communications_admin';

export type CommunicationPreference = 'sms_allowed' | 'announcements_only' | 'opted_out';

export interface Contact {
  id: string;
  name: string;
  phone: string;
  email?: string;
  churchUnit?: string;
  group?: string;
  departments: string[];
  memberCategory?: string;
  communicationPreference: CommunicationPreference;
  notes?: string;
  isArchived?: boolean;
  createdAt: string;
  updatedAt?: string;
  createdBy?: string;
  updatedBy?: string;
  status: 'valid' | 'invalid' | 'unsubscribed';
}

export interface ContactGroup {
  id: string;
  name: string;
  description: string;
  contactCount: number;
  isArchived?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export type ProgrammeCategory =
  | 'Sunday Service'
  | 'Midweek Service'
  | 'Prayer Meeting'
  | 'Special Programme'
  | 'Conference'
  | 'Youth Programme'
  | 'Departmental Meeting'
  | 'Other';

export type ProgrammeStatus = 'scheduled' | 'completed' | 'cancelled' | 'archived';

export interface Programme {
  id: string;
  title: string;
  description: string;
  category: ProgrammeCategory | string;
  eventDate: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  venue: string;
  organisingDepartment: string;
  status: ProgrammeStatus;
  createdByName: string;
  createdAt: string;
  updatedAt?: string;
}

export type CampaignStatus =
  | 'draft'
  | 'queued'
  | 'processing'
  | 'sending'
  | 'submitted'
  | 'accepted'
  | 'partially_delivered'
  | 'completed'
  | 'delivered'
  | 'failed'
  | 'rejected'
  | 'unknown';

export type RecipientDeliveryStatus =
  | 'created'
  | 'queued'
  | 'submitted'
  | 'accepted'
  | 'pending'
  | 'delivered'
  | 'failed'
  | 'rejected'
  | 'unknown';

export interface CampaignRecipient {
  id: string;
  campaignId: string;
  contactId?: string;
  recipientName: string;
  phone: string;
  providerMessageId?: string;
  deliveryStatus: RecipientDeliveryStatus;
  statusDetail?: string;
  failureReason?: string;
  dlrReceivedAt?: string;
  deliveredAt?: string;
  failedAt?: string;
  rejectedAt?: string;
  updatedAt: string;
}

export interface Campaign {
  id: string;
  name: string;
  senderId: string;
  channel?: 'generic' | 'dnd';
  programmeId?: string;
  message: string;
  recipientCount: number;
  cost: number;
  status: CampaignStatus;
  createdAt: string;
  createdByName?: string;
  queuedCount?: number;
  submittedCount?: number;
  deliveredCount: number;
  failedCount: number;
  rejectedCount?: number;
  unknownCount?: number;
  deliveryRate: number | null;
  failureReason?: string;
  statusUpdatedAt?: string;
  deliveredAt?: string;
  failedAt?: string;
  providerMessageId?: string;
  providerResponse?: unknown;
}

export interface Transaction {
  id: string;
  date: string;
  description: string;
  campaignRef?: string;
  amount: number;
  type: 'credit' | 'debit';
  status: 'success' | 'pending' | 'failed';
}

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  companyName: string;
  churchUnit?: string;
  role: AdminRole;
  isActive: boolean;
  defaultSenderId: string;
  defaultCountryCode: string;
  createdAt?: string;
}

export interface ChurchSettings {
  id: string;
  churchName: string;
  organisationDetails: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  defaultSenderId: string;
  updatedAt?: string;
}

export interface SmsProviderConfig {
  id: string;
  providerName: string;
  defaultSenderId: string;
  defaultChannel: 'generic' | 'dnd';
  dlrWebhookEnabled: boolean;
  updatedAt?: string;
}

export interface ReportingPreferences {
  id: string;
  defaultPeriodDays: number;
  includeChurchHeader: boolean;
  defaultExportFormat: 'pdf' | 'csv';
  updatedAt?: string;
}

export interface AuditLog {
  id: string;
  actorId?: string;
  actorEmail: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId?: string;
  description?: string;
  ipAddress?: string;
  userAgent?: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface TermiiSenderId {
  senderId: string;
  status: string;
  company?: string;
  createdAt?: string;
}

export interface TermiiTransaction {
  id: string;
  messageId: string;
  sender: string;
  receiver: string;
  message: string;
  amount: number;
  status: string;
  normalizedStatus: 'delivered' | 'failed' | 'rejected' | 'pending' | 'unknown';
  channel: string;
  sendBy: string;
  createdAt: string;
}

export type ScheduledMessageStatus =
  | 'draft'
  | 'scheduled'
  | 'processing'
  | 'sent'
  | 'partially_sent'
  | 'failed'
  | 'cancelled';

export type ScheduledMessageRecipientStatus =
  | 'pending'
  | 'submitted'
  | 'delivered'
  | 'failed'
  | 'rejected'
  | 'unknown';

export interface ScheduledMessageRecipient {
  id: string;
  scheduledMessageId: string;
  contactId?: string;
  recipientName: string;
  phone: string;
  status: ScheduledMessageRecipientStatus;
  providerMessageId?: string;
  errorMessage?: string;
  sentAt?: string;
  deliveredAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduledMessage {
  id: string;
  userId: string;
  createdBy?: string;
  updatedBy?: string;
  title: string;
  messageBody: string;
  senderId: string;
  channel: 'generic' | 'dnd';
  scheduledAt: string;
  timezone: string;
  status: ScheduledMessageStatus;
  recipientCount: number;
  processedAt?: string;
  completedAt?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
  recipients?: ScheduledMessageRecipient[];
}


