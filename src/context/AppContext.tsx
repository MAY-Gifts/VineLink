import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  AdminRole,
  AuditLog,
  Campaign,
  CampaignRecipient,
  ChurchSettings,
  CommunicationPreference,
  Contact,
  ContactGroup,
  Programme,
  ProgrammeStatus,
  ReportingPreferences,
  ScheduledMessage,
  SmsProviderConfig,
  TermiiSenderId,
  TermiiTransaction,
  UserProfile,
} from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { chunkArray, isGsm7Message, normalizePhoneNumber } from '../utils/sms';

interface CreateCampaignInput {
  name: string;
  senderId: string;
  channel?: 'generic' | 'dnd';
  programmeId?: string;
  message: string;
  recipients: Array<{ contactId?: string; name?: string; phone: string }>;
  cost: number;
  defaultCountryCode?: string;
}

export interface UpsertCsvContactsInput {
  newContacts: Array<{
    name: string;
    phone: string;
    email?: string;
    churchUnit?: string;
    departments?: string[];
    memberCategory?: string;
    notes?: string;
    status?: 'valid' | 'invalid' | 'unsubscribed';
  }>;
  updates: Array<{
    existingId: string;
    name?: string;
    email?: string;
    churchUnit?: string;
    departments?: string[];
    memberCategory?: string;
    notes?: string;
  }>;
  summaryMeta?: {
    totalProcessed: number;
    duplicatesSkipped: number;
    invalidSkipped: number;
    reviewCount: number;
  };
}

interface AppContextType {
  contacts: Contact[];
  groups: ContactGroup[];
  programmes: Programme[];
  campaigns: Campaign[];
  administrators: UserProfile[];
  churchSettings: ChurchSettings | null;
  smsProviderConfig: SmsProviderConfig | null;
  reportingPreferences: ReportingPreferences | null;
  auditLogs: AuditLog[];
  dataLoading: boolean;
  dataError: string | null;
  refreshData: () => Promise<void>;

  addContact: (contact: {
    name: string;
    phone: string;
    email?: string;
    churchUnit?: string;
    departments?: string[];
    memberCategory?: string;
    communicationPreference?: CommunicationPreference;
    notes?: string;
    status?: 'valid' | 'invalid' | 'unsubscribed';
  }) => Promise<{ success: boolean; error?: string }>;
  updateContact: (id: string, updates: Partial<Contact>) => Promise<{ success: boolean; error?: string }>;
  importContacts: (newContacts: Array<{
    name: string;
    phone: string;
    email?: string;
    churchUnit?: string;
    departments?: string[];
    memberCategory?: string;
    notes?: string;
    status?: 'valid' | 'invalid' | 'unsubscribed';
  }>) => Promise<{ success: boolean; error?: string; importedCount?: number }>;
  upsertCsvContacts: (input: UpsertCsvContactsInput) => Promise<{
    success: boolean;
    error?: string;
    importedCount: number;
    updatedCount: number;
  }>;
  deleteContact: (id: string) => Promise<{ success: boolean; error?: string }>;

  addGroup: (group: { name: string; description: string }) => Promise<{ success: boolean; error?: string }>;
  updateGroup: (id: string, updates: { name?: string; description?: string; isArchived?: boolean }, previousName?: string) => Promise<{ success: boolean; error?: string }>;
  deleteGroup: (id: string) => Promise<{ success: boolean; error?: string }>;

  addProgramme: (programme: Omit<Programme, 'id' | 'createdAt' | 'createdByName'>) => Promise<{ success: boolean; error?: string }>;
  updateProgramme: (id: string, updates: Partial<Programme>) => Promise<{ success: boolean; error?: string }>;

  createCampaign: (campaign: CreateCampaignInput) => Promise<{ success: boolean; error?: string; providerResponse?: unknown }>;
  fetchCampaignRecipients: (campaignId: string) => Promise<CampaignRecipient[]>;
  scheduledMessages: ScheduledMessage[];
  createScheduledMessage: (input: {
    title: string;
    messageBody: string;
    senderId: string;
    channel: 'generic' | 'dnd';
    scheduledAt: string;
    timezone: string;
    recipients: Array<{ contactId?: string; recipientName?: string; phone: string }>;
  }) => Promise<{ success: boolean; error?: string }>;
  cancelScheduledMessage: (id: string) => Promise<{ success: boolean; error?: string }>;
  retryScheduledMessage: (id: string) => Promise<{ success: boolean; error?: string }>;

  updateChurchSettings: (updates: Partial<ChurchSettings>) => Promise<{ success: boolean; error?: string }>;
  updateSmsProviderConfig: (updates: Partial<SmsProviderConfig>) => Promise<{ success: boolean; error?: string }>;
  updateReportingPreferences: (updates: Partial<ReportingPreferences>) => Promise<{ success: boolean; error?: string }>;
  updateAdministrator: (id: string, updates: { role?: AdminRole; isActive?: boolean; churchUnit?: string }) => Promise<{ success: boolean; error?: string }>;
  inviteAdministrator: (input: { fullName: string; email: string; role: AdminRole; churchUnit?: string }) => Promise<{ success: boolean; error?: string; message?: string }>;
  logAuditEvent: (
    action: string,
    entityType: string,
    entityId?: string,
    details?: Record<string, unknown>,
    description?: string
  ) => Promise<void>;

  smsBalance: number | null;
  balanceCurrency: string | null;
  balanceLoading: boolean;
  balanceError: string | null;
  retryBalance: () => Promise<void>;

  senderIds: TermiiSenderId[];
  senderIdsLoading: boolean;
  senderIdsError: string | null;
  senderIdsLoaded: boolean;
  refreshSenderIds: () => Promise<void>;

  termiiHistory: TermiiTransaction[];
  historyLoading: boolean;
  historyError: string | null;
  refreshHistory: () => Promise<void>;
  logRechargeNotice: (input: { amount: number; reference: string; notes?: string }) => Promise<{ success: boolean; error?: string }>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

function mapContactRow(row: any): Contact {
  const depts: string[] =
    Array.isArray(row.departments) && row.departments.length > 0
      ? row.departments
      : row.group_name
        ? [row.group_name]
        : [];
  const churchUnit = row.church_unit || depts[0] || row.group_name || undefined;
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email || undefined,
    churchUnit,
    group: depts[0] || row.group_name || undefined,
    departments: depts,
    memberCategory: row.member_category || undefined,
    communicationPreference: (row.communication_preference as CommunicationPreference) || 'sms_allowed',
    notes: row.notes || undefined,
    isArchived: Boolean(row.is_archived),
    status: row.status || 'valid',
    createdAt: row.created_at ? String(row.created_at).split('T')[0] : '',
    updatedAt: row.updated_at ? String(row.updated_at).split('T')[0] : undefined,
    createdBy: row.created_by || undefined,
    updatedBy: row.updated_by || undefined,
  };
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, session } = useAuth();

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [groups, setGroups] = useState<ContactGroup[]>([]);
  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [administrators, setAdministrators] = useState<UserProfile[]>([]);
  const [churchSettings, setChurchSettings] = useState<ChurchSettings | null>(null);
  const [smsProviderConfig, setSmsProviderConfig] = useState<SmsProviderConfig | null>(null);
  const [reportingPreferences, setReportingPreferences] = useState<ReportingPreferences | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [smsBalance, setSmsBalance] = useState<number | null>(null);
  const [balanceCurrency, setBalanceCurrency] = useState<string | null>(null);
  const [balanceLoading, setBalanceLoading] = useState<boolean>(false);
  const [balanceError, setBalanceError] = useState<string | null>(null);

  const [senderIds, setSenderIds] = useState<TermiiSenderId[]>([]);
  const [senderIdsLoading, setSenderIdsLoading] = useState<boolean>(false);
  const [senderIdsError, setSenderIdsError] = useState<string | null>(null);
  const [senderIdsLoaded, setSenderIdsLoaded] = useState<boolean>(false);

  const [termiiHistory, setTermiiHistory] = useState<TermiiTransaction[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [scheduledMessages, setScheduledMessages] = useState<ScheduledMessage[]>([]);

  const getAuthHeaders = useCallback((): Record<string, string> => {
    if (!session?.access_token) return {};
    return { Authorization: `Bearer ${session.access_token}` };
  }, [session?.access_token]);

  const fetchScheduledMessages = useCallback(async () => {
    if (!user || !session?.access_token) {
      setScheduledMessages([]);
      return;
    }
    try {
      const res = await fetch('/api/scheduled-messages', {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.messages)) {
        const mapped: ScheduledMessage[] = data.messages.map((m: any) => ({
          id: m.id,
          userId: m.user_id,
          createdBy: m.created_by,
          updatedBy: m.updated_by,
          title: m.title,
          messageBody: m.message_body,
          senderId: m.sender_id,
          channel: m.channel,
          scheduledAt: m.scheduled_at,
          timezone: m.timezone,
          status: m.status,
          recipientCount: m.recipient_count,
          processedAt: m.processed_at,
          completedAt: m.completed_at,
          lastError: m.last_error,
          createdAt: m.created_at,
          updatedAt: m.updated_at,
          recipients: Array.isArray(m.scheduled_message_recipients)
            ? m.scheduled_message_recipients.map((r: any) => ({
                id: r.id,
                scheduledMessageId: r.scheduled_message_id,
                contactId: r.contact_id,
                recipientName: r.recipient_name,
                phone: r.phone,
                status: r.status,
                providerMessageId: r.provider_message_id,
                errorMessage: r.error_message,
                sentAt: r.sent_at,
                deliveredAt: r.delivered_at,
                createdAt: r.created_at,
                updatedAt: r.updated_at,
              }))
            : [],
        }));
        setScheduledMessages(mapped);
      }
    } catch {
      // Non-fatal
    }
  }, [user, session?.access_token, getAuthHeaders]);

  const createScheduledMessage: AppContextType['createScheduledMessage'] = async input => {
    if (!user || !session?.access_token) {
      return { success: false, error: 'Authentication session required.' };
    }
    try {
      const res = await fetch('/api/scheduled-messages', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        await fetchScheduledMessages();
        return { success: true };
      }
      return { success: false, error: data.error || 'Failed to schedule message.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to schedule message.' };
    }
  };

  const cancelScheduledMessage: AppContextType['cancelScheduledMessage'] = async id => {
    if (!user || !session?.access_token) {
      return { success: false, error: 'Authentication session required.' };
    }
    try {
      const res = await fetch(`/api/scheduled-messages/${id}/cancel`, {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        await fetchScheduledMessages();
        return { success: true };
      }
      return { success: false, error: data.error || 'Failed to cancel message.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to cancel message.' };
    }
  };

  const retryScheduledMessage: AppContextType['retryScheduledMessage'] = async id => {
    if (!user || !session?.access_token) {
      return { success: false, error: 'Authentication session required.' };
    }
    try {
      const res = await fetch(`/api/scheduled-messages/${id}/retry`, {
        method: 'POST',
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        await fetchScheduledMessages();
        return { success: true };
      }
      return { success: false, error: data.error || 'Failed to retry message.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to retry message.' };
    }
  };

  const logAuditEvent = useCallback(
    async (
      action: string,
      entityType: string,
      entityId?: string,
      details?: Record<string, unknown>,
      description?: string
    ) => {
      if (!isSupabaseConfigured || !user) return;
      try {
        let recorded = false;
        if (session?.access_token) {
          const resp = await fetch('/api/audit/log', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...getAuthHeaders(),
            },
            body: JSON.stringify({
              action,
              entityType,
              entityId: entityId || '',
              description: description || '',
              details: details || {},
            }),
          });
          recorded = resp.ok;
        }

        if (!recorded) {
          const { error } = await supabase.from('audit_logs').insert({
            actor_id: user.id,
            actor_email: user.email,
            actor_name: user.fullName,
            action,
            entity_type: entityType,
            entity_id: entityId || '',
            details: details || {},
          });
          recorded = !error;
        }

        if (recorded && user.role === 'super_admin') {
          setAuditLogs(prev => [
            {
              id: crypto.randomUUID(),
              actorId: user.id,
              actorEmail: user.email,
              actorName: user.fullName,
              action,
              entityType,
              entityId: entityId || undefined,
              description: description || undefined,
              details: details || {},
              createdAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
            },
            ...prev,
          ]);
        }
      } catch {
        // Non-fatal
      }
    },
    [user, session?.access_token, getAuthHeaders]
  );

  // Authorized Administrators: Super Admins and Communications Admins can query Termii balance
  const fetchTermiiBalance = useCallback(async () => {
    if (!user || !session?.access_token || (user.role !== 'super_admin' && user.role !== 'communications_admin')) {
      setSmsBalance(null);
      setBalanceCurrency(null);
      setBalanceError(null);
      return;
    }
    setBalanceLoading(true);
    setBalanceError(null);
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const res = await fetch('/api/termii/balance', {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const data = await res.json();
      if (res.ok && data.configured && data.balance !== undefined && data.balance !== null) {
        setSmsBalance(Number(data.balance));
        setBalanceCurrency(data.currency || 'NGN');
        setBalanceError(null);
      } else {
        setSmsBalance(null);
        setBalanceCurrency(null);
        setBalanceError(data.error || 'Balance unavailable');
      }
    } catch (err: any) {
      setSmsBalance(null);
      setBalanceCurrency(null);
      setBalanceError(
        err?.name === 'AbortError' ? 'Balance request timed out' : err.message || 'Balance unavailable'
      );
    } finally {
      setBalanceLoading(false);
    }
  }, [user, session?.access_token, getAuthHeaders]);

  const fetchSenderIds = useCallback(async () => {
    if (!user || !session?.access_token) {
      setSenderIds([]);
      setSenderIdsError(null);
      setSenderIdsLoaded(false);
      return;
    }
    setSenderIdsLoading(true);
    setSenderIdsError(null);
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const res = await fetch('/api/termii/sender-ids', {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const data = await res.json();
      if (res.ok && data.configured && Array.isArray(data.senderIds)) {
        setSenderIds(data.senderIds);
        setSenderIdsError(null);
        setSenderIdsLoaded(true);
      } else {
        setSenderIds([]);
        setSenderIdsError(data.error || null);
        setSenderIdsLoaded(false);
      }
    } catch (err: any) {
      setSenderIds([]);
      setSenderIdsError(
        err?.name === 'AbortError' ? 'Sender ID lookup timed out' : err.message || 'Unable to load Sender IDs'
      );
      setSenderIdsLoaded(false);
    } finally {
      setSenderIdsLoading(false);
    }
  }, [user, session?.access_token, getAuthHeaders]);

  const fetchTermiiHistory = useCallback(async () => {
    if (!user || !session?.access_token || (user.role !== 'super_admin' && user.role !== 'communications_admin')) {
      setTermiiHistory([]);
      setHistoryError(null);
      return;
    }
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      const res = await fetch('/api/termii/history', {
        headers: getAuthHeaders(),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const data = await res.json();
      if (res.ok && Array.isArray(data.transactions)) {
        setTermiiHistory(data.transactions);
        setHistoryError(data.configured === false ? data.error || null : null);
      } else {
        setTermiiHistory([]);
        setHistoryError(data.error || 'Unable to retrieve transaction history from Termii.');
      }
    } catch (err: any) {
      setTermiiHistory([]);
      setHistoryError(
        err?.name === 'AbortError'
          ? 'Termii history request timed out'
          : err?.message || 'Unable to retrieve transaction history from Termii.'
      );
    } finally {
      setHistoryLoading(false);
    }
  }, [user, session?.access_token, getAuthHeaders]);

  const fetchDatabaseData = useCallback(async () => {
    if (!isSupabaseConfigured || !user || !session) {
      setContacts([]);
      setGroups([]);
      setProgrammes([]);
      setCampaigns([]);
      setScheduledMessages([]);
      setAdministrators([]);
      setChurchSettings(null);
      setSmsProviderConfig(null);
      setReportingPreferences(null);
      setAuditLogs([]);
      setDataLoading(false);
      setDataError(null);
      return;
    }

    setDataLoading(true);
    setDataError(null);

    try {
      await fetchScheduledMessages();

      const isSuperAdminUser = user.role === 'super_admin';
      const [
        contactsRes,
        groupsRes,
        campaignsRes,
        programmesRes,
        adminsRes,
        settingsRes,
        providerRes,
        reportingRes,
        auditRes,
      ] = await Promise.all([
        supabase.from('contacts').select('*').order('created_at', { ascending: false }),
        supabase.from('contact_groups').select('*').order('created_at', { ascending: false }),
        supabase.from('campaigns').select('*').order('created_at', { ascending: false }),
        supabase.from('programmes').select('*').order('event_date', { ascending: true }),
        isSuperAdminUser
          ? supabase.from('profiles').select('*').order('created_at', { ascending: true })
          : Promise.resolve({ data: [], error: null }),
        supabase.from('church_settings').select('*').eq('id', 'default').maybeSingle(),
        isSuperAdminUser
          ? supabase.from('sms_provider_config').select('*').eq('id', 'default').maybeSingle()
          : Promise.resolve({ data: null, error: null }),
        supabase.from('reporting_preferences').select('*').eq('id', 'default').maybeSingle(),
        isSuperAdminUser
          ? supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(250)
          : Promise.resolve({ data: [], error: null }),
      ]);

      const coreError = contactsRes.error || groupsRes.error || campaignsRes.error;
      if (coreError) {
        setDataError(coreError.message);
      }

      const mappedContacts: Contact[] = (contactsRes.data || []).map(mapContactRow);

      const mappedGroups: ContactGroup[] = (groupsRes.data || []).map((row: any) => ({
        id: row.id,
        name: row.name,
        description: row.description || '',
        isArchived: Boolean(row.is_archived),
        contactCount: mappedContacts.filter(
          c => !c.isArchived && (c.departments.includes(row.name) || c.group === row.name || c.churchUnit === row.name)
        ).length,
        createdAt: row.created_at ? String(row.created_at).split('T')[0] : '',
        updatedAt: row.updated_at ? String(row.updated_at).split('T')[0] : undefined,
      }));

      const mappedProgrammes: Programme[] = (!programmesRes.error && programmesRes.data ? programmesRes.data : []).map(
        (row: any) => ({
          id: row.id,
          title: row.title,
          description: row.description || '',
          category: row.category || 'Sunday Service',
          eventDate: row.event_date ? String(row.event_date).split('T')[0] : '',
          startTime: row.start_time || '',
          endTime: row.end_time || '',
          venue: row.venue || '',
          organisingDepartment: row.organising_department || '',
          status: (row.status as ProgrammeStatus) || 'scheduled',
          createdByName: row.created_by_name || '',
          createdAt: row.created_at ? String(row.created_at).split('T')[0] : '',
          updatedAt: row.updated_at ? String(row.updated_at).split('T')[0] : undefined,
        })
      );

      const mappedCampaigns: Campaign[] = (campaignsRes.data || []).map((row: any) => {
        const delivered = Number(row.delivered_count || 0);
        const failed = Number(row.failed_count || 0);
        const rejected = Number(row.rejected_count || 0);
        const hasDeliveryReports = delivered + failed + rejected > 0;
        return {
          id: row.id,
          name: row.name,
          senderId: row.sender_id,
          channel: row.channel === 'dnd' ? 'dnd' : 'generic',
          programmeId: row.programme_id || undefined,
          message: row.message,
          recipientCount: Number(row.recipient_count || 0),
          cost: Number(row.cost || 0),
          status: row.status || 'submitted',
          createdAt: row.created_at ? String(row.created_at).replace('T', ' ').substring(0, 16) : '',
          createdByName: row.created_by_name || undefined,
          queuedCount: Number(row.queued_count || 0),
          submittedCount: Number(row.submitted_count ?? row.recipient_count ?? 0),
          deliveredCount: delivered,
          failedCount: failed,
          rejectedCount: rejected,
          unknownCount: Number(row.unknown_count || 0),
          deliveryRate: hasDeliveryReports && row.delivery_rate !== null ? Number(row.delivery_rate) : null,
          failureReason: row.failure_reason || undefined,
          statusUpdatedAt: row.status_updated_at
            ? String(row.status_updated_at).replace('T', ' ').substring(0, 16)
            : undefined,
          deliveredAt: row.delivered_at
            ? String(row.delivered_at).replace('T', ' ').substring(0, 16)
            : undefined,
          failedAt: row.failed_at
            ? String(row.failed_at).replace('T', ' ').substring(0, 16)
            : undefined,
          providerMessageId: row.provider_message_id || undefined,
          providerResponse: row.provider_response || undefined,
        };
      });

      const mappedAdmins: UserProfile[] = (!adminsRes.error && adminsRes.data ? adminsRes.data : []).map(
        (row: any) => ({
          id: row.id,
          fullName: row.full_name,
          email: row.email,
          companyName: row.company_name || 'RCCG True Vine Assembly',
          churchUnit: row.church_unit || '',
          role: row.role === 'super_admin' ? 'super_admin' : 'communications_admin',
          isActive: row.is_active !== false,
          defaultSenderId: row.default_sender_id || '',
          defaultCountryCode: row.default_country_code || '+234',
          createdAt: row.created_at ? String(row.created_at).split('T')[0] : undefined,
        })
      );

      if (!settingsRes.error && settingsRes.data) {
        setChurchSettings({
          id: settingsRes.data.id,
          churchName: settingsRes.data.church_name || 'RCCG True Vine Assembly',
          organisationDetails: settingsRes.data.organisation_details || '',
          contactEmail: settingsRes.data.contact_email || '',
          contactPhone: settingsRes.data.contact_phone || '',
          address: settingsRes.data.address || '',
          defaultSenderId: settingsRes.data.default_sender_id || 'rccgtva',
          updatedAt: settingsRes.data.updated_at ? String(settingsRes.data.updated_at).split('T')[0] : undefined,
        });
      }

      if (!providerRes.error && providerRes.data) {
        setSmsProviderConfig({
          id: providerRes.data.id,
          providerName: providerRes.data.provider_name || 'Termii',
          defaultSenderId: providerRes.data.default_sender_id || 'rccgtva',
          defaultChannel: providerRes.data.default_channel === 'dnd' ? 'dnd' : 'generic',
          dlrWebhookEnabled: providerRes.data.dlr_webhook_enabled !== false,
          updatedAt: providerRes.data.updated_at ? String(providerRes.data.updated_at).split('T')[0] : undefined,
        });
      }

      if (!reportingRes.error && reportingRes.data) {
        setReportingPreferences({
          id: reportingRes.data.id,
          defaultPeriodDays: Number(reportingRes.data.default_period_days || 30),
          includeChurchHeader: reportingRes.data.include_church_header !== false,
          defaultExportFormat: reportingRes.data.default_export_format === 'csv' ? 'csv' : 'pdf',
          updatedAt: reportingRes.data.updated_at ? String(reportingRes.data.updated_at).split('T')[0] : undefined,
        });
      }

      const mappedAuditLogs: AuditLog[] = (!auditRes.error && auditRes.data ? auditRes.data : []).map((row: any) => ({
        id: row.id,
        actorId: row.actor_id || undefined,
        actorEmail: row.actor_email || '',
        actorName: row.actor_name || 'Administrator',
        action: row.action,
        entityType: row.entity_type,
        entityId: row.entity_id || undefined,
        description: row.description || undefined,
        ipAddress: row.ip_address || undefined,
        userAgent: row.user_agent || undefined,
        details: row.details || {},
        createdAt: row.created_at ? String(row.created_at).replace('T', ' ').substring(0, 16) : '',
      }));

      setContacts(mappedContacts);
      setGroups(mappedGroups);
      setProgrammes(mappedProgrammes);
      setCampaigns(mappedCampaigns);
      setAdministrators(mappedAdmins);
      setAuditLogs(mappedAuditLogs);
    } catch (err: any) {
      setDataError(err.message || 'Unable to load workspace records from database.');
    } finally {
      setDataLoading(false);
    }
  }, [user, session]);

  useEffect(() => {
    fetchDatabaseData();
  }, [fetchDatabaseData]);

  useEffect(() => {
    fetchTermiiBalance();
    fetchSenderIds();
    fetchTermiiHistory();
  }, [fetchTermiiBalance, fetchSenderIds, fetchTermiiHistory]);

  const addContact: AppContextType['addContact'] = async (contactData) => {
    if (!isSupabaseConfigured || !user) {
      return { success: false, error: 'Database connection unavailable. Please sign in.' };
    }
    const depts = (contactData.departments || []).filter(Boolean);
    const unit = contactData.churchUnit?.trim() || depts[0] || '';
    const pref = contactData.communicationPreference || 'sms_allowed';

    let result = await supabase
      .from('contacts')
      .insert({
        user_id: user.id,
        created_by: user.id,
        updated_by: user.id,
        name: contactData.name,
        phone: contactData.phone,
        email: contactData.email || null,
        church_unit: unit,
        group_name: unit || null,
        departments: depts,
        member_category: contactData.memberCategory || '',
        communication_preference: pref,
        notes: contactData.notes || '',
        status: pref === 'opted_out' ? 'unsubscribed' : contactData.status || 'valid',
      })
      .select('*')
      .single();

    if (result.error && /column .* does not exist/i.test(result.error.message)) {
      result = await supabase
        .from('contacts')
        .insert({
          user_id: user.id,
          name: contactData.name,
          phone: contactData.phone,
          email: contactData.email || null,
          group_name: depts[0] || null,
          status: contactData.status || 'valid',
        })
        .select('*')
        .single();
    }

    if (result.error) return { success: false, error: result.error.message };
    const created = mapContactRow(result.data);

    setContacts(prev => [created, ...prev]);
    await logAuditEvent(
      'contact_created',
      'contact',
      created.id,
      { name: created.name, departments: depts },
      `Added directory contact ${created.name}`
    );
    return { success: true };
  };

  const updateContact: AppContextType['updateContact'] = async (id, updates) => {
    if (!isSupabaseConfigured || !user) {
      return { success: false, error: 'Database connection unavailable.' };
    }

    const payload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    };
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.phone !== undefined) payload.phone = updates.phone;
    if (updates.email !== undefined) payload.email = updates.email || null;
    if (updates.departments !== undefined) {
      payload.departments = updates.departments;
      payload.group_name = updates.departments[0] || updates.churchUnit || null;
      payload.church_unit = updates.churchUnit !== undefined ? updates.churchUnit : updates.departments[0] || '';
    } else if (updates.churchUnit !== undefined) {
      payload.church_unit = updates.churchUnit;
    }
    if (updates.memberCategory !== undefined) payload.member_category = updates.memberCategory || '';
    if (updates.communicationPreference !== undefined) {
      payload.communication_preference = updates.communicationPreference;
      payload.status = updates.communicationPreference === 'opted_out' ? 'unsubscribed' : 'valid';
    }
    if (updates.notes !== undefined) payload.notes = updates.notes || '';
    if (updates.isArchived !== undefined) payload.is_archived = updates.isArchived;
    if (updates.status !== undefined) payload.status = updates.status;

    let { error } = await supabase.from('contacts').update(payload).eq('id', id);
    if (error && /column .* does not exist/i.test(error.message)) {
      const legacyPayload: Record<string, unknown> = {};
      if (updates.name !== undefined) legacyPayload.name = updates.name;
      if (updates.phone !== undefined) legacyPayload.phone = updates.phone;
      if (updates.email !== undefined) legacyPayload.email = updates.email || null;
      if (updates.departments !== undefined) legacyPayload.group_name = updates.departments[0] || null;
      if (updates.communicationPreference !== undefined) {
        legacyPayload.status = updates.communicationPreference === 'opted_out' ? 'unsubscribed' : 'valid';
      } else if (updates.status !== undefined) {
        legacyPayload.status = updates.status;
      }
      if (Object.keys(legacyPayload).length > 0) {
        const retry = await supabase.from('contacts').update(legacyPayload).eq('id', id);
        error = retry.error;
      } else {
        error = null;
      }
    }
    if (error) return { success: false, error: error.message };

    setContacts(prev =>
      prev.map(c =>
        c.id === id
          ? {
              ...c,
              ...updates,
              churchUnit: updates.churchUnit ?? (updates.departments ? updates.departments[0] : c.churchUnit),
              group: updates.departments ? updates.departments[0] : c.group,
              updatedAt: new Date().toISOString().split('T')[0],
              status:
                updates.communicationPreference === 'opted_out'
                  ? 'unsubscribed'
                  : updates.communicationPreference
                    ? 'valid'
                    : updates.status || c.status,
            }
          : c
      )
    );

    await logAuditEvent(
      updates.isArchived ? 'contact_archived' : 'contact_updated',
      'contact',
      id,
      { name: updates.name },
      `${updates.isArchived ? 'Archived' : 'Updated'} directory contact`
    );
    return { success: true };
  };

  const upsertCsvContacts: AppContextType['upsertCsvContacts'] = async (input) => {
    if (!isSupabaseConfigured || !user) {
      return { success: false, error: 'Database connection unavailable.', importedCount: 0, updatedCount: 0 };
    }

    let importedCount = 0;
    let updatedCount = 0;
    const insertedContacts: Contact[] = [];
    const updatedMap = new Map<string, Partial<Contact>>();

    // 1. Insert new rows in chunks
    if (input.newContacts.length > 0) {
      const rows = input.newContacts.map(c => {
        const depts = (c.departments || []).filter(Boolean);
        const unit = c.churchUnit || depts[0] || '';
        return {
          user_id: user.id,
          created_by: user.id,
          updated_by: user.id,
          name: c.name,
          phone: c.phone,
          email: c.email || null,
          church_unit: unit,
          group_name: unit || null,
          departments: depts,
          member_category: c.memberCategory || '',
          communication_preference: 'sms_allowed',
          notes: c.notes || '',
          status: c.status || 'valid',
        };
      });

      for (const batch of chunkArray(rows, 250)) {
        let res = await supabase.from('contacts').insert(batch).select('*');
        if (res.error && /column .* does not exist/i.test(res.error.message)) {
          const legacyBatch = batch.map(item => ({
            user_id: item.user_id,
            name: item.name,
            phone: item.phone,
            email: item.email,
            group_name: item.group_name,
            status: item.status,
          }));
          res = await supabase.from('contacts').insert(legacyBatch).select('*');
        }
        if (res.error) {
          return { success: false, error: res.error.message, importedCount, updatedCount };
        }
        if (res.data) {
          const mapped = res.data.map(mapContactRow);
          insertedContacts.push(...mapped);
          importedCount += mapped.length;
        }
      }
    }

    // 2. Apply non-empty updates to matched existing directory rows
    const nowIso = new Date().toISOString();
    for (const upd of input.updates) {
      const patch: Record<string, unknown> = {
        updated_at: nowIso,
        updated_by: user.id,
      };
      const localPatch: Partial<Contact> = { updatedAt: nowIso.split('T')[0] };

      if (upd.name) {
        patch.name = upd.name;
        localPatch.name = upd.name;
      }
      if (upd.email) {
        patch.email = upd.email;
        localPatch.email = upd.email;
      }
      if (upd.departments && upd.departments.length > 0) {
        patch.departments = upd.departments;
        patch.group_name = upd.departments[0];
        patch.church_unit = upd.churchUnit || upd.departments[0];
        localPatch.departments = upd.departments;
        localPatch.group = upd.departments[0];
        localPatch.churchUnit = upd.churchUnit || upd.departments[0];
      } else if (upd.churchUnit) {
        patch.church_unit = upd.churchUnit;
        localPatch.churchUnit = upd.churchUnit;
      }
      if (upd.memberCategory) {
        patch.member_category = upd.memberCategory;
        localPatch.memberCategory = upd.memberCategory;
      }
      if (upd.notes) {
        patch.notes = upd.notes;
        localPatch.notes = upd.notes;
      }

      const { error } = await supabase.from('contacts').update(patch).eq('id', upd.existingId);
      if (error) {
        return { success: false, error: error.message, importedCount, updatedCount };
      }
      updatedMap.set(upd.existingId, localPatch);
      updatedCount += 1;
    }

    setContacts(prev => {
      const patchedExisting = prev.map(c =>
        updatedMap.has(c.id) ? { ...c, ...updatedMap.get(c.id)! } : c
      );
      return [...insertedContacts, ...patchedExisting];
    });

    await logAuditEvent(
      'contacts_csv_imported',
      'contact',
      undefined,
      {
        imported_count: importedCount,
        updated_count: updatedCount,
        total_processed: input.summaryMeta?.totalProcessed ?? importedCount + updatedCount,
        duplicates_skipped: input.summaryMeta?.duplicatesSkipped ?? 0,
        invalid_skipped: input.summaryMeta?.invalidSkipped ?? 0,
        review_count: input.summaryMeta?.reviewCount ?? 0,
      },
      `CSV import completed: ${importedCount} added, ${updatedCount} updated`
    );

    return { success: true, importedCount, updatedCount };
  };

  const importContacts: AppContextType['importContacts'] = async (newContactsData) => {
    const res = await upsertCsvContacts({
      newContacts: newContactsData,
      updates: [],
    });
    return { success: res.success, error: res.error, importedCount: res.importedCount };
  };

  const deleteContact = async (id: string): Promise<{ success: boolean; error?: string }> => {
    if (!isSupabaseConfigured || !user) {
      return { success: false, error: 'Database connection unavailable.' };
    }

    const target = contacts.find(c => c.id === id);
    const { error } = await supabase.from('contacts').delete().eq('id', id);
    if (error) return { success: false, error: error.message };

    setContacts(prev => prev.filter(c => c.id !== id));
    await logAuditEvent(
      'contact_deleted',
      'contact',
      id,
      { name: target?.name },
      `Deleted contact ${target?.name || id}`
    );
    return { success: true };
  };

  const addGroup: AppContextType['addGroup'] = async (groupData) => {
    if (!isSupabaseConfigured || !user) {
      return { success: false, error: 'Database connection unavailable.' };
    }

    const { data, error } = await supabase
      .from('contact_groups')
      .insert({
        user_id: user.id,
        created_by: user.id,
        updated_by: user.id,
        name: groupData.name,
        description: groupData.description || null,
      })
      .select('*')
      .single();

    if (error) return { success: false, error: error.message };

    const created: ContactGroup = {
      id: data.id,
      name: data.name,
      description: data.description || '',
      isArchived: Boolean(data.is_archived),
      contactCount: 0,
      createdAt: String(data.created_at).split('T')[0],
    };
    setGroups(prev => [created, ...prev]);
    await logAuditEvent(
      'department_created',
      'department',
      created.id,
      { name: created.name },
      `Created department ${created.name}`
    );
    return { success: true };
  };

  const updateGroup: AppContextType['updateGroup'] = async (id, updates, previousName) => {
    if (!isSupabaseConfigured || !user) {
      return { success: false, error: 'Database connection unavailable.' };
    }

    const payload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    };
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.description !== undefined) payload.description = updates.description;
    if (updates.isArchived !== undefined) payload.is_archived = updates.isArchived;

    const { error } = await supabase.from('contact_groups').update(payload).eq('id', id);
    if (error) return { success: false, error: error.message };

    if (updates.name && previousName && updates.name !== previousName) {
      const affected = contacts.filter(
        c => c.departments.includes(previousName) || c.group === previousName || c.churchUnit === previousName
      );
      for (const c of affected) {
        const replaced = c.departments.map(d => (d === previousName ? updates.name! : d));
        const nextDepts = Array.from(
          new Set(replaced.includes(updates.name!) ? replaced : [...replaced, updates.name!])
        );
        await updateContact(c.id, {
          departments: nextDepts,
          churchUnit: c.churchUnit === previousName ? updates.name : c.churchUnit,
        });
      }
    }

    setGroups(prev => prev.map(g => (g.id === id ? { ...g, ...updates } : g)));
    await logAuditEvent(
      updates.isArchived ? 'department_archived' : 'department_updated',
      'department',
      id,
      { name: updates.name },
      `${updates.isArchived ? 'Archived' : 'Updated'} department`
    );
    return { success: true };
  };

  const deleteGroup = async (id: string): Promise<{ success: boolean; error?: string }> => {
    if (!isSupabaseConfigured || !user) {
      return { success: false, error: 'Database connection unavailable.' };
    }
    const target = groups.find(g => g.id === id);
    const { error } = await supabase.from('contact_groups').delete().eq('id', id);
    if (error) return { success: false, error: error.message };
    setGroups(prev => prev.filter(g => g.id !== id));
    await logAuditEvent(
      'department_deleted',
      'department',
      id,
      { name: target?.name },
      `Deleted department ${target?.name || id}`
    );
    return { success: true };
  };

  const addProgramme: AppContextType['addProgramme'] = async (prog) => {
    if (!isSupabaseConfigured || !user) {
      return { success: false, error: 'Database connection unavailable.' };
    }

    const { data, error } = await supabase
      .from('programmes')
      .insert({
        user_id: user.id,
        created_by: user.id,
        updated_by: user.id,
        title: prog.title,
        description: prog.description || '',
        category: prog.category,
        event_date: prog.eventDate,
        start_time: prog.startTime || '',
        end_time: prog.endTime || '',
        venue: prog.venue || '',
        organising_department: prog.organisingDepartment || '',
        status: prog.status || 'scheduled',
        created_by_name: user.fullName,
      })
      .select('*')
      .single();

    if (error) return { success: false, error: error.message };

    const created: Programme = {
      id: data.id,
      title: data.title,
      description: data.description || '',
      category: data.category,
      eventDate: String(data.event_date).split('T')[0],
      startTime: data.start_time || '',
      endTime: data.end_time || '',
      venue: data.venue || '',
      organisingDepartment: data.organising_department || '',
      status: data.status || 'scheduled',
      createdByName: data.created_by_name || user.fullName,
      createdAt: String(data.created_at).split('T')[0],
    };

    setProgrammes(prev => [...prev, created].sort((a, b) => a.eventDate.localeCompare(b.eventDate)));
    await logAuditEvent(
      'programme_created',
      'programme',
      created.id,
      { title: created.title, event_date: created.eventDate },
      `Scheduled programme "${created.title}"`
    );
    return { success: true };
  };

  const updateProgramme: AppContextType['updateProgramme'] = async (id, updates) => {
    if (!isSupabaseConfigured || !user) {
      return { success: false, error: 'Database connection unavailable.' };
    }

    const payload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
      updated_by: user.id,
    };
    if (updates.title !== undefined) payload.title = updates.title;
    if (updates.description !== undefined) payload.description = updates.description;
    if (updates.category !== undefined) payload.category = updates.category;
    if (updates.eventDate !== undefined) payload.event_date = updates.eventDate;
    if (updates.startTime !== undefined) payload.start_time = updates.startTime;
    if (updates.endTime !== undefined) payload.end_time = updates.endTime;
    if (updates.venue !== undefined) payload.venue = updates.venue;
    if (updates.organisingDepartment !== undefined) payload.organising_department = updates.organisingDepartment;
    if (updates.status !== undefined) payload.status = updates.status;

    const { error } = await supabase.from('programmes').update(payload).eq('id', id);
    if (error) return { success: false, error: error.message };

    setProgrammes(prev => prev.map(p => (p.id === id ? { ...p, ...updates } : p)));
    await logAuditEvent(
      'programme_updated',
      'programme',
      id,
      { status: updates.status, title: updates.title },
      `Updated programme ${updates.title || id}`
    );
    return { success: true };
  };

  const createCampaign: AppContextType['createCampaign'] = async (campaignData) => {
    if (!isSupabaseConfigured || !user || !session?.access_token) {
      return { success: false, error: 'Authentication session unavailable. Please sign in again.' };
    }
    if (campaignData.recipients.length === 0) {
      return { success: false, error: 'No valid recipients selected.' };
    }

    const channel = campaignData.channel === 'dnd' ? 'dnd' : 'generic';
    const defaultCountry = campaignData.defaultCountryCode || user.defaultCountryCode || '+234';
    const recipientCount = campaignData.recipients.length;
    const nowIso = new Date().toISOString();

    // 1. Create queued campaign record first for full accountability
    let campRow: any = null;
    const queuedInsert = await supabase
      .from('campaigns')
      .insert({
        user_id: user.id,
        created_by: user.id,
        updated_by: user.id,
        programme_id: campaignData.programmeId || null,
        name: campaignData.name,
        sender_id: campaignData.senderId,
        channel,
        message: campaignData.message,
        recipient_count: recipientCount,
        queued_count: recipientCount,
        submitted_count: 0,
        cost: campaignData.cost,
        status: 'queued',
        delivered_count: 0,
        failed_count: 0,
        rejected_count: 0,
        unknown_count: 0,
        delivery_rate: null,
        created_by_name: user.fullName,
        status_updated_at: nowIso,
      })
      .select('*')
      .single();

    if (!queuedInsert.error) {
      campRow = queuedInsert.data;
    } else if (/column .* does not exist/i.test(queuedInsert.error.message)) {
      const legacyInsert = await supabase
        .from('campaigns')
        .insert({
          user_id: user.id,
          name: campaignData.name,
          sender_id: campaignData.senderId,
          message: campaignData.message,
          recipient_count: recipientCount,
          cost: campaignData.cost,
          status: 'queued',
          delivered_count: 0,
          failed_count: 0,
          delivery_rate: null,
        })
        .select('*')
        .single();
      campRow = legacyInsert.data;
    }

    await logAuditEvent(
      'sms_campaign_created',
      'campaign',
      campRow?.id,
      { name: campaignData.name, sender_id: campaignData.senderId, recipient_count: recipientCount },
      `Queued SMS campaign "${campaignData.name}" for ${recipientCount} recipient(s)`
    );

    // 2. Dispatch via server-side Termii gateway
    let providerData: any = null;
    let dispatchErrorMsg = '';
    try {
      const resp = await fetch('/api/termii/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          to: campaignData.recipients.map(r => r.phone),
          sms: campaignData.message,
          from: campaignData.senderId,
          channel,
          type: isGsm7Message(campaignData.message) ? 'plain' : 'unicode',
          defaultCountryCode: defaultCountry,
        }),
      });
      providerData = await resp.json();
      if (!resp.ok || !providerData.success) {
        dispatchErrorMsg =
          providerData.error || 'Termii rejected or failed to submit the SMS announcement.';
      }
    } catch (e: any) {
      dispatchErrorMsg = e.message || 'Termii gateway request failed.';
    }

    const updatedAtIso = new Date().toISOString();

    if (dispatchErrorMsg) {
      const finalFailStatus = providerData?.rejected ? 'rejected' : 'failed';
      if (campRow?.id) {
        await supabase
          .from('campaigns')
          .update({
            status: finalFailStatus,
            queued_count: 0,
            failed_count: finalFailStatus === 'failed' ? recipientCount : 0,
            rejected_count: finalFailStatus === 'rejected' ? recipientCount : 0,
            failure_reason: dispatchErrorMsg,
            provider_response: providerData || { error: dispatchErrorMsg },
            status_updated_at: updatedAtIso,
            failed_at: updatedAtIso,
          })
          .eq('id', campRow.id);

        const failedCamp: Campaign = {
          id: campRow.id,
          name: campRow.name,
          senderId: campRow.sender_id,
          channel,
          programmeId: campaignData.programmeId,
          message: campRow.message,
          recipientCount,
          cost: Number(campRow.cost),
          status: finalFailStatus,
          createdAt: String(campRow.created_at).replace('T', ' ').substring(0, 16),
          createdByName: user.fullName,
          deliveredCount: 0,
          failedCount: finalFailStatus === 'failed' ? recipientCount : 0,
          rejectedCount: finalFailStatus === 'rejected' ? recipientCount : 0,
          deliveryRate: 0,
          failureReason: dispatchErrorMsg,
        };
        setCampaigns(prev => [failedCamp, ...prev]);
      }

      await logAuditEvent(
        'sms_campaign_failed',
        'campaign',
        campRow?.id,
        { reason: dispatchErrorMsg, status: finalFailStatus },
        `SMS campaign "${campaignData.name}" ${finalFailStatus}: ${dispatchErrorMsg}`
      );

      return {
        success: false,
        error: dispatchErrorMsg,
        providerResponse: providerData,
      };
    }

    const submittedCount = Number(providerData.submittedCount || recipientCount);
    const providerMessageId = providerData.messageId || providerData.response?.message_id || null;

    if (campRow?.id) {
      await supabase
        .from('campaigns')
        .update({
          recipient_count: submittedCount,
          queued_count: 0,
          submitted_count: submittedCount,
          status: 'submitted',
          provider_message_id: providerMessageId,
          provider_response: providerData.response || providerData,
          status_updated_at: updatedAtIso,
        })
        .eq('id', campRow.id);
    }

    // 3. Persist individual campaign_recipients for traceability & DLR updates
    try {
      const recipientLookup = new Map<string, { contactId?: string; name?: string }>();
      for (const r of campaignData.recipients) {
        const norm = normalizePhoneNumber(r.phone, defaultCountry);
        if (norm) recipientLookup.set(norm, { contactId: r.contactId, name: r.name });
      }

      const validPhones: string[] = Array.isArray(providerData.validRecipients)
        ? providerData.validRecipients
        : Array.from(recipientLookup.keys());

      const phoneToMsgId = new Map<string, string>();
      if (Array.isArray(providerData.batchResults)) {
        for (const batch of providerData.batchResults) {
          if (batch?.messageId && Array.isArray(batch.recipients)) {
            for (const recipientPhone of batch.recipients) {
              phoneToMsgId.set(String(recipientPhone), String(batch.messageId));
            }
          }
        }
      }

      if (validPhones.length > 0 && campRow?.id) {
        const recipientRows = validPhones.map(phone => {
          const meta = recipientLookup.get(phone);
          return {
            campaign_id: campRow.id,
            user_id: user.id,
            contact_id: meta?.contactId || null,
            recipient_name: meta?.name || '',
            phone,
            provider_message_id: phoneToMsgId.get(phone) || providerMessageId,
            delivery_status: 'submitted',
            status_detail: 'Submitted to Termii gateway; awaiting delivery confirmation (DLR)',
          };
        });
        for (const recipientBatch of chunkArray(recipientRows, 250)) {
          await supabase.from('campaign_recipients').insert(recipientBatch);
        }
      }
    } catch {
      // Safe fallback
    }

    const newCampaign: Campaign = {
      id: campRow?.id || crypto.randomUUID(),
      name: campaignData.name,
      senderId: campaignData.senderId,
      channel,
      programmeId: campaignData.programmeId,
      message: campaignData.message,
      recipientCount: submittedCount,
      cost: campaignData.cost,
      status: 'submitted',
      createdAt: campRow?.created_at
        ? String(campRow.created_at).replace('T', ' ').substring(0, 16)
        : updatedAtIso.replace('T', ' ').substring(0, 16),
      createdByName: user.fullName,
      queuedCount: 0,
      submittedCount,
      deliveredCount: 0,
      failedCount: 0,
      rejectedCount: 0,
      deliveryRate: null,
      statusUpdatedAt: updatedAtIso.replace('T', ' ').substring(0, 16),
      providerMessageId: providerMessageId || undefined,
      providerResponse: providerData.response || providerData,
    };

    setCampaigns(prev => [newCampaign, ...prev]);
    await logAuditEvent(
      'sms_campaign_submitted',
      'campaign',
      newCampaign.id,
      {
        name: campaignData.name,
        recipient_count: submittedCount,
        channel,
        sender_id: campaignData.senderId,
        provider_message_id: providerMessageId,
      },
      `Submitted campaign "${campaignData.name}" to ${submittedCount} recipient(s) using ${campaignData.senderId}`
    );

    fetchTermiiBalance();
    return { success: true, providerResponse: providerData };
  };

  const fetchCampaignRecipients = async (campaignId: string): Promise<CampaignRecipient[]> => {
    if (!isSupabaseConfigured || !user) return [];
    try {
      const { data, error } = await supabase
        .from('campaign_recipients')
        .select('*')
        .eq('campaign_id', campaignId)
        .order('created_at', { ascending: true });

      if (error || !data) return [];
      return data.map((row: any) => ({
        id: row.id,
        campaignId: row.campaign_id,
        contactId: row.contact_id || undefined,
        recipientName: row.recipient_name || '',
        phone: row.phone,
        providerMessageId: row.provider_message_id || undefined,
        deliveryStatus: row.delivery_status || 'submitted',
        statusDetail: row.status_detail || undefined,
        failureReason: row.failure_reason || undefined,
        dlrReceivedAt: row.dlr_received_at
          ? String(row.dlr_received_at).replace('T', ' ').substring(0, 16)
          : undefined,
        deliveredAt: row.delivered_at
          ? String(row.delivered_at).replace('T', ' ').substring(0, 16)
          : undefined,
        failedAt: row.failed_at
          ? String(row.failed_at).replace('T', ' ').substring(0, 16)
          : undefined,
        rejectedAt: row.rejected_at
          ? String(row.rejected_at).replace('T', ' ').substring(0, 16)
          : undefined,
        updatedAt: row.updated_at ? String(row.updated_at).replace('T', ' ').substring(0, 16) : '',
      }));
    } catch {
      return [];
    }
  };

  const updateChurchSettings: AppContextType['updateChurchSettings'] = async (updates) => {
    if (!isSupabaseConfigured || !user) {
      return { success: false, error: 'Database connection unavailable.' };
    }
    const payload = {
      id: 'default',
      church_name: updates.churchName ?? churchSettings?.churchName ?? 'RCCG True Vine Assembly',
      organisation_details: updates.organisationDetails ?? churchSettings?.organisationDetails ?? '',
      contact_email: updates.contactEmail ?? churchSettings?.contactEmail ?? '',
      contact_phone: updates.contactPhone ?? churchSettings?.contactPhone ?? '',
      address: updates.address ?? churchSettings?.address ?? '',
      default_sender_id: updates.defaultSenderId ?? churchSettings?.defaultSenderId ?? 'rccgtva',
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase.from('church_settings').upsert(payload);
    if (error) return { success: false, error: error.message };

    setChurchSettings({
      id: 'default',
      churchName: payload.church_name,
      organisationDetails: payload.organisation_details,
      contactEmail: payload.contact_email,
      contactPhone: payload.contact_phone,
      address: payload.address,
      defaultSenderId: payload.default_sender_id,
      updatedAt: payload.updated_at.split('T')[0],
    });
    await logAuditEvent(
      'church_settings_updated',
      'church_settings',
      'default',
      { church_name: payload.church_name, default_sender_id: payload.default_sender_id },
      `Updated assembly settings (Default Sender ID: ${payload.default_sender_id})`
    );
    return { success: true };
  };

  const updateSmsProviderConfig: AppContextType['updateSmsProviderConfig'] = async (updates) => {
    if (!isSupabaseConfigured || !user || user.role !== 'super_admin') {
      return { success: false, error: 'Super Administrator privileges are required.' };
    }
    const nowIso = new Date().toISOString();
    const payload = {
      id: 'default',
      provider_name: updates.providerName ?? smsProviderConfig?.providerName ?? 'Termii',
      default_sender_id: updates.defaultSenderId ?? smsProviderConfig?.defaultSenderId ?? churchSettings?.defaultSenderId ?? 'rccgtva',
      default_channel: updates.defaultChannel ?? smsProviderConfig?.defaultChannel ?? 'generic',
      dlr_webhook_enabled: updates.dlrWebhookEnabled ?? smsProviderConfig?.dlrWebhookEnabled ?? true,
      updated_by: user.id,
      updated_at: nowIso,
    };

    const { error } = await supabase.from('sms_provider_config').upsert(payload);
    if (error) return { success: false, error: error.message };

    // Keep church_settings default_sender_id synchronized
    await supabase
      .from('church_settings')
      .update({ default_sender_id: payload.default_sender_id, updated_by: user.id, updated_at: nowIso })
      .eq('id', 'default');

    setSmsProviderConfig({
      id: 'default',
      providerName: payload.provider_name,
      defaultSenderId: payload.default_sender_id,
      defaultChannel: payload.default_channel,
      dlrWebhookEnabled: payload.dlr_webhook_enabled,
      updatedAt: nowIso.split('T')[0],
    });
    setChurchSettings(prev => (prev ? { ...prev, defaultSenderId: payload.default_sender_id } : prev));

    await logAuditEvent(
      'sms_provider_config_updated',
      'sms_provider_config',
      'default',
      { default_sender_id: payload.default_sender_id, default_channel: payload.default_channel },
      `Updated SMS provider configuration (Sender ID: ${payload.default_sender_id})`
    );
    return { success: true };
  };

  const updateReportingPreferences: AppContextType['updateReportingPreferences'] = async (updates) => {
    if (!isSupabaseConfigured || !user || user.role !== 'super_admin') {
      return { success: false, error: 'Super Administrator privileges are required.' };
    }
    const nowIso = new Date().toISOString();
    const payload = {
      id: 'default',
      default_period_days: updates.defaultPeriodDays ?? reportingPreferences?.defaultPeriodDays ?? 30,
      include_church_header: updates.includeChurchHeader ?? reportingPreferences?.includeChurchHeader ?? true,
      default_export_format: updates.defaultExportFormat ?? reportingPreferences?.defaultExportFormat ?? 'pdf',
      updated_by: user.id,
      updated_at: nowIso,
    };

    const { error } = await supabase.from('reporting_preferences').upsert(payload);
    if (error) return { success: false, error: error.message };

    setReportingPreferences({
      id: 'default',
      defaultPeriodDays: payload.default_period_days,
      includeChurchHeader: payload.include_church_header,
      defaultExportFormat: payload.default_export_format,
      updatedAt: nowIso.split('T')[0],
    });

    await logAuditEvent(
      'reporting_preferences_updated',
      'reporting_preferences',
      'default',
      payload,
      'Updated reporting and export preferences'
    );
    return { success: true };
  };

  const updateAdministrator: AppContextType['updateAdministrator'] = async (id, updates) => {
    if (!isSupabaseConfigured || !user) {
      return { success: false, error: 'Database connection unavailable.' };
    }

    const payload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (updates.role !== undefined) payload.role = updates.role;
    if (updates.isActive !== undefined) payload.is_active = updates.isActive;
    if (updates.churchUnit !== undefined) payload.church_unit = updates.churchUnit;

    const { error } = await supabase.from('profiles').update(payload).eq('id', id);
    if (error) return { success: false, error: error.message };

    setAdministrators(prev => prev.map(a => (a.id === id ? { ...a, ...updates } : a)));
    const actionName =
      updates.isActive === true
        ? 'administrator_activated'
        : updates.isActive === false
          ? 'administrator_deactivated'
          : 'administrator_role_updated';
    await logAuditEvent(
      actionName,
      'profile',
      id,
      updates,
      `Administrator account updated (${actionName.replace(/_/g, ' ')})`
    );
    return { success: true };
  };

  const inviteAdministrator: AppContextType['inviteAdministrator'] = async (input) => {
    if (!session?.access_token) {
      return { success: false, error: 'Authentication session unavailable.' };
    }

    try {
      const res = await fetch('/api/admin/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'Failed to invite administrator.' };
      }
      await fetchDatabaseData();
      return { success: true, message: data.message };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Network error inviting administrator.' };
    }
  };

  const logRechargeNotice: AppContextType['logRechargeNotice'] = async ({ amount, reference, notes }) => {
    if (!user || !session?.access_token) {
      return { success: false, error: 'Authentication session unavailable.' };
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return { success: false, error: 'Please enter a valid transfer amount greater than 0.' };
    }

    await logAuditEvent(
      'wallet_recharge_transfer_logged',
      'wallet',
      reference.trim() || '6831631042',
      {
        amount,
        currency: balanceCurrency || 'NGN',
        bank_name: 'Wema Bank',
        account_number: '6831631042',
        account_name: 'MFY / Termii Inc-OGH',
        reference: reference.trim(),
        notes: notes?.trim() || '',
      },
      `Logged Wema Bank wallet transfer of ${amount.toLocaleString()} ${balanceCurrency || 'NGN'}${reference.trim() ? ` (Ref: ${reference.trim()})` : ''}`
    );

    await Promise.all([fetchTermiiBalance(), fetchTermiiHistory()]);
    return { success: true };
  };

  return (
    <AppContext.Provider
      value={{
        contacts,
        groups,
        programmes,
        campaigns,
        administrators,
        churchSettings,
        smsProviderConfig,
        reportingPreferences,
        auditLogs,
        dataLoading,
        dataError,
        refreshData: fetchDatabaseData,
        addContact,
        updateContact,
        importContacts,
        upsertCsvContacts,
        deleteContact,
        addGroup,
        updateGroup,
        deleteGroup,
        addProgramme,
        updateProgramme,
        createCampaign,
        fetchCampaignRecipients,
        updateChurchSettings,
        updateSmsProviderConfig,
        updateReportingPreferences,
        updateAdministrator,
        inviteAdministrator,
        logAuditEvent,
        smsBalance,
        balanceCurrency,
        balanceLoading,
        balanceError,
        retryBalance: fetchTermiiBalance,
        senderIds,
        senderIdsLoading,
        senderIdsError,
        senderIdsLoaded,
        refreshSenderIds: fetchSenderIds,
        termiiHistory,
        historyLoading,
        historyError,
        refreshHistory: fetchTermiiHistory,
        logRechargeNotice,
        scheduledMessages,
        createScheduledMessage,
        cancelScheduledMessage,
        retryScheduledMessage,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used within an AppProvider');
  return context;
};
