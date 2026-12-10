import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Users,
  History,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Lock,
  UserPlus,
  UserCheck,
  UserX,
  Search,
  FileText,
  Filter,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { isValidSenderId } from '../../utils/sms';
import { validateConfiguredSenderId } from '../../utils/programmes';
import { AdminRole } from '../../types';

export type AdministrationTab = 'church' | 'administrators' | 'audit';

interface AdministrationProps {
  defaultTab?: AdministrationTab;
}

export const Administration: React.FC<AdministrationProps> = ({ defaultTab = 'church' }) => {
  const { user, session, isSuperAdmin, resetPassword, refreshProfile } = useAuth();
  const {
    churchSettings,
    smsProviderConfig,
    reportingPreferences,
    administrators,
    auditLogs,
    updateChurchSettings,
    updateSmsProviderConfig,
    updateReportingPreferences,
    updateAdministrator,
    inviteAdministrator,
    smsBalance,
    balanceCurrency,
    balanceLoading,
    balanceError,
    retryBalance,
    senderIds,
    senderIdsLoading,
    senderIdsLoaded,
    refreshSenderIds,
  } = useApp();

  const [activeTab, setActiveTab] = useState<AdministrationTab>(defaultTab);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Church Settings form (Super Admin editable)
  const [churchName, setChurchName] = useState(churchSettings?.churchName || 'RCCG True Vine Assembly');
  const [organisationDetails, setOrganisationDetails] = useState(churchSettings?.organisationDetails || '');
  const [contactEmail, setContactEmail] = useState(churchSettings?.contactEmail || '');
  const [contactPhone, setContactPhone] = useState(churchSettings?.contactPhone || '');
  const [address, setAddress] = useState(churchSettings?.address || '');
  const [savingChurch, setSavingChurch] = useState(false);

  // Super Admin SMS Provider Config form (restricted strictly to Super Admin)
  const [providerDefaultSenderId, setProviderDefaultSenderId] = useState(
    smsProviderConfig?.defaultSenderId || churchSettings?.defaultSenderId || 'rccgtva'
  );
  const [providerDefaultChannel, setProviderDefaultChannel] = useState<'generic' | 'dnd'>(
    smsProviderConfig?.defaultChannel || 'generic'
  );
  const [providerDlrEnabled, setProviderDlrEnabled] = useState(
    smsProviderConfig?.dlrWebhookEnabled ?? true
  );
  const [savingProvider, setSavingProvider] = useState(false);

  // Sender ID request (Super Admin only)
  const [reqSenderId, setReqSenderId] = useState('');
  const [reqCompany, setReqCompany] = useState('RCCG True Vine Assembly');
  const [reqUsecase, setReqUsecase] = useState('');
  const [reqSubmitting, setReqSubmitting] = useState(false);
  const [reqMessage, setReqMessage] = useState<string | null>(null);
  const [reqError, setReqError] = useState<string | null>(null);

  // Reporting Preferences form (Super Admin editable)
  const [defaultPeriodDays, setDefaultPeriodDays] = useState<number>(
    reportingPreferences?.defaultPeriodDays ?? 30
  );
  const [includeChurchHeader, setIncludeChurchHeader] = useState<boolean>(
    reportingPreferences?.includeChurchHeader ?? true
  );
  const [defaultExportFormat, setDefaultExportFormat] = useState<'pdf' | 'csv'>(
    reportingPreferences?.defaultExportFormat ?? 'pdf'
  );
  const [savingReporting, setSavingReporting] = useState(false);

  // Personal Profile Preferences
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [churchUnit, setChurchUnit] = useState(user?.churchUnit || '');
  const [defaultSenderId, setDefaultSenderId] = useState(user?.defaultSenderId || '');
  const [defaultCountryCode, setDefaultCountryCode] = useState(user?.defaultCountryCode || '+234');
  const [savingProfile, setSavingProfile] = useState(false);
  const [resetFeedback, setResetFeedback] = useState<string | null>(null);

  // Invite Administrator form (Super Admin)
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteUnit, setInviteUnit] = useState('');
  const [inviteRole, setInviteRole] = useState<AdminRole>('communications_admin');
  const [inviting, setInviting] = useState(false);
  const [adminUpdatingId, setAdminUpdatingId] = useState<string | null>(null);

  // Audit logs multi-criteria filters (Super Admin)
  const [auditQuery, setAuditQuery] = useState('');
  const [auditAdminFilter, setAuditAdminFilter] = useState('all');
  const [auditActionFilter, setAuditActionFilter] = useState('all');
  const [auditResourceFilter, setAuditResourceFilter] = useState('all');
  const [auditFromDate, setAuditFromDate] = useState('');
  const [auditToDate, setAuditToDate] = useState('');

  useEffect(() => {
    if (churchSettings) {
      setChurchName(churchSettings.churchName || 'RCCG True Vine Assembly');
      setOrganisationDetails(churchSettings.organisationDetails || '');
      setContactEmail(churchSettings.contactEmail || '');
      setContactPhone(churchSettings.contactPhone || '');
      setAddress(churchSettings.address || '');
      if (!smsProviderConfig?.defaultSenderId) {
        setProviderDefaultSenderId(churchSettings.defaultSenderId || 'rccgtva');
      }
    }
  }, [churchSettings, smsProviderConfig?.defaultSenderId]);

  useEffect(() => {
    if (smsProviderConfig) {
      setProviderDefaultSenderId(smsProviderConfig.defaultSenderId || 'rccgtva');
      setProviderDefaultChannel(smsProviderConfig.defaultChannel || 'generic');
      setProviderDlrEnabled(smsProviderConfig.dlrWebhookEnabled ?? true);
    }
  }, [smsProviderConfig]);

  useEffect(() => {
    if (reportingPreferences) {
      setDefaultPeriodDays(reportingPreferences.defaultPeriodDays ?? 30);
      setIncludeChurchHeader(reportingPreferences.includeChurchHeader ?? true);
      setDefaultExportFormat(reportingPreferences.defaultExportFormat ?? 'pdf');
    }
  }, [reportingPreferences]);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName || '');
      setChurchUnit(user.churchUnit || '');
      setDefaultSenderId(user.defaultSenderId || '');
      setDefaultCountryCode(user.defaultCountryCode || '+234');
    }
  }, [user]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    if (type === 'success') {
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const handleSaveChurchInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setSavingChurch(true);
    const res = await updateChurchSettings({
      churchName: churchName.trim() || 'RCCG True Vine Assembly',
      organisationDetails: organisationDetails.trim(),
      contactEmail: contactEmail.trim(),
      contactPhone: contactPhone.trim(),
      address: address.trim(),
    });
    setSavingChurch(false);
    if (!res.success) {
      showToast('error', res.error || 'Failed to save church settings.');
    } else {
      showToast('success', 'Church settings saved to database.');
    }
  };

  const handleSaveProviderConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    const cleanSender = providerDefaultSenderId.trim();
    if (!isValidSenderId(cleanSender)) {
      showToast('error', 'Default Sender ID must be 3–11 alphanumeric characters (e.g. rccgtva).');
      return;
    }
    setSavingProvider(true);
    const res = await updateSmsProviderConfig({
      defaultSenderId: cleanSender,
      defaultChannel: providerDefaultChannel,
      dlrWebhookEnabled: providerDlrEnabled,
    });
    setSavingProvider(false);
    if (!res.success) {
      showToast('error', res.error || 'Failed to update SMS provider configuration.');
    } else {
      showToast('success', `SMS provider configuration updated (Default Sender ID: ${cleanSender}).`);
    }
  };

  const handleSaveReportingPrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setSavingReporting(true);
    const res = await updateReportingPreferences({
      defaultPeriodDays: Math.max(1, Math.min(3650, Number(defaultPeriodDays) || 30)),
      includeChurchHeader,
      defaultExportFormat,
    });
    setSavingReporting(false);
    if (!res.success) {
      showToast('error', res.error || 'Failed to save reporting preferences.');
    } else {
      showToast('success', 'Reporting preferences persisted to database.');
    }
  };

  const handleSavePersonalProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured || !user) {
      showToast('error', 'Database connection unavailable.');
      return;
    }
    setSavingProfile(true);
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim(),
        church_unit: churchUnit.trim(),
        default_sender_id: defaultSenderId.trim(),
        default_country_code: defaultCountryCode,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id);
    setSavingProfile(false);

    if (error) {
      showToast('error', error.message);
      return;
    }
    await refreshProfile();
    showToast('success', 'Your administrator preferences have been saved.');
  };

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    setResetFeedback(null);
    const { error } = await resetPassword(user.email);
    setResetFeedback(
      error ? `Error: ${error}` : `Password reset instructions sent to ${user.email}.`
    );
  };

  const handleInviteAdministrator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setInviting(true);
    const res = await inviteAdministrator({
      fullName: inviteName.trim(),
      email: inviteEmail.trim(),
      role: inviteRole,
      churchUnit: inviteUnit.trim(),
    });
    setInviting(false);
    if (!res.success) {
      showToast('error', res.error || 'Failed to invite administrator.');
      return;
    }
    setInviteName('');
    setInviteEmail('');
    setInviteUnit('');
    showToast('success', res.message || 'Administrator invitation sent.');
  };

  const handleToggleAdminRole = async (id: string, currentRole: AdminRole) => {
    if (!isSuperAdmin || id === user?.id) return;
    setAdminUpdatingId(id);
    const nextRole: AdminRole = currentRole === 'super_admin' ? 'communications_admin' : 'super_admin';
    const res = await updateAdministrator(id, { role: nextRole });
    setAdminUpdatingId(null);
    if (!res.success) showToast('error', res.error || 'Unable to update administrator role.');
    else showToast('success', 'Administrator role updated.');
  };

  const handleToggleAdminActive = async (id: string, currentActive: boolean) => {
    if (!isSuperAdmin || id === user?.id) return;
    setAdminUpdatingId(id);
    const res = await updateAdministrator(id, { isActive: !currentActive });
    setAdminUpdatingId(null);
    if (!res.success) showToast('error', res.error || 'Unable to update account status.');
    else showToast('success', !currentActive ? 'Administrator activated.' : 'Administrator deactivated.');
  };

  const handleRequestSenderId = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin || !session?.access_token) return;
    setReqSubmitting(true);
    setReqMessage(null);
    setReqError(null);
    try {
      const res = await fetch('/api/termii/sender-ids/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          senderId: reqSenderId.trim(),
          company: reqCompany.trim(),
          usecase: reqUsecase.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setReqMessage(data.message || 'Sender ID submitted for Termii approval.');
        setReqSenderId('');
        setReqUsecase('');
        refreshSenderIds();
      } else {
        setReqError(data.error || 'Unable to submit Sender ID request.');
      }
    } catch (err: any) {
      setReqError(err.message || 'Network error requesting Sender ID.');
    } finally {
      setReqSubmitting(false);
    }
  };

  // Distinct audit filter options
  const auditFilterOptions = useMemo(() => {
    const admins = new Map<string, string>();
    const actions = new Set<string>();
    const resources = new Set<string>();
    for (const log of auditLogs) {
      if (log.actorEmail) admins.set(log.actorEmail, `${log.actorName} (${log.actorEmail})`);
      if (log.action) actions.add(log.action);
      if (log.entityType) resources.add(log.entityType);
    }
    return {
      admins: Array.from(admins.entries()).sort((a, b) => a[1].localeCompare(b[1])),
      actions: Array.from(actions).sort(),
      resources: Array.from(resources).sort(),
    };
  }, [auditLogs]);

  const filteredAuditLogs = useMemo(() => {
    const q = auditQuery.trim().toLowerCase();
    return auditLogs.filter(l => {
      if (auditAdminFilter !== 'all' && l.actorEmail !== auditAdminFilter) return false;
      if (auditActionFilter !== 'all' && l.action !== auditActionFilter) return false;
      if (auditResourceFilter !== 'all' && l.entityType !== auditResourceFilter) return false;

      const logDate = l.createdAt.slice(0, 10);
      if (auditFromDate && logDate && logDate < auditFromDate) return false;
      if (auditToDate && logDate && logDate > auditToDate) return false;

      if (!q) return true;
      return (
        l.action.toLowerCase().includes(q) ||
        l.actorName.toLowerCase().includes(q) ||
        l.actorEmail.toLowerCase().includes(q) ||
        l.entityType.toLowerCase().includes(q) ||
        (l.description || '').toLowerCase().includes(q)
      );
    });
  }, [
    auditLogs,
    auditQuery,
    auditAdminFilter,
    auditActionFilter,
    auditResourceFilter,
    auditFromDate,
    auditToDate,
  ]);

  const senderIdCheck = useMemo(
    () => validateConfiguredSenderId(providerDefaultSenderId, senderIds, senderIdsLoaded),
    [providerDefaultSenderId, senderIds, senderIdsLoaded]
  );

  const tabs: Array<{ id: AdministrationTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'church', label: 'Church & Settings', icon: Building2 },
    { id: 'administrators', label: 'Administrators & Roles', icon: Users },
    ...(isSuperAdmin ? [{ id: 'audit' as const, label: 'Audit Logs', icon: History }] : []),
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-[#292D25]">Administration &amp; Governance</h2>
        <p className="text-sm text-[#74796D]">
          Manage RCCG True Vine Assembly configuration, administrator access control, and governance audit records.
        </p>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-2xl border text-sm flex items-start gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E9E2D0] pb-3" role="tablist">
        {tabs.map(tab => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#3F5135] text-white'
                  : 'bg-[#FFFDF6] text-[#292D25] border border-[#E9E2D0] hover:bg-[#F8F5EB]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Church Settings, Provider Config (Super Admin only), Reporting Preferences & Personal Profile */}
      {activeTab === 'church' && (
        <div className="space-y-8">
          <form onSubmit={handleSaveChurchInfo} className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-[#E9E2D0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#292D25]">Church Assembly Information</h3>
                <p className="text-xs text-[#74796D]">
                  {isSuperAdmin
                    ? 'Super Administrators can update assembly details persisted across all sessions.'
                    : 'Only Super Administrators may modify assembly settings.'}
                </p>
              </div>
              <span className="text-xs font-semibold text-[#536B43]">
                {isSuperAdmin ? 'Editable' : 'Read Only'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="church-name" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Church Name
                </label>
                <input
                  id="church-name"
                  type="text"
                  disabled={!isSuperAdmin}
                  value={churchName}
                  onChange={e => setChurchName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25] disabled:opacity-70"
                />
              </div>
              <div>
                <label htmlFor="church-email" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Official Contact Email
                </label>
                <input
                  id="church-email"
                  type="email"
                  disabled={!isSuperAdmin}
                  value={contactEmail}
                  onChange={e => setContactEmail(e.target.value)}
                  placeholder="communications@truevine.org"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25] disabled:opacity-70"
                />
              </div>
              <div>
                <label htmlFor="church-phone" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Church Office Phone
                </label>
                <input
                  id="church-phone"
                  type="text"
                  disabled={!isSuperAdmin}
                  value={contactPhone}
                  onChange={e => setContactPhone(e.target.value)}
                  placeholder="+234..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm font-mono text-[#292D25] disabled:opacity-70"
                />
              </div>
              <div>
                <label htmlFor="church-address" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Assembly Address / Parish Details
                </label>
                <input
                  id="church-address"
                  type="text"
                  disabled={!isSuperAdmin}
                  value={address}
                  onChange={e => setAddress(e.target.value)}
                  placeholder="Parish street address, city..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25] disabled:opacity-70"
                />
              </div>
            </div>

            <div>
              <label htmlFor="church-details" className="block text-xs font-semibold text-[#292D25] mb-1">
                Organisation Notes
              </label>
              <textarea
                id="church-details"
                rows={2}
                disabled={!isSuperAdmin}
                value={organisationDetails}
                onChange={e => setOrganisationDetails(e.target.value)}
                className="w-full p-3.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25] resize-none disabled:opacity-70"
              />
            </div>

            {isSuperAdmin && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingChurch}
                  className="px-6 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm disabled:opacity-50"
                >
                  {savingChurch ? 'Saving...' : 'Save Church Information'}
                </button>
              </div>
            )}
          </form>

          {/* SMS Provider Configuration — Available to all Admins (Editing Super Admin only) */}
          {user && (
            <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E9E2D0] pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#292D25] flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#3F5135]" /> SMS Gateway & Credit Balance
                  </h3>
                  <p className="text-xs text-[#74796D]">
                    {isSuperAdmin
                      ? 'Configure assembly-wide Termii routing and validate your default Sender ID.'
                      : 'View real-time Termii SMS credit balance and gateway connectivity.'}
                  </p>
                </div>
                <div className="text-xs font-semibold text-[#3F5135] tabular-nums">
                  {balanceLoading
                    ? 'Checking balance...'
                    : smsBalance !== null
                      ? `Balance: ${smsBalance.toLocaleString()} ${balanceCurrency || 'NGN'}`
                      : balanceError || 'Gateway unconfigured'}
                </div>
              </div>

              {senderIdCheck.warning && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>{senderIdCheck.warning}</span>
                </div>
              )}

              <form onSubmit={handleSaveProviderConfig} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="provider-default-sender" className="block text-xs font-semibold text-[#292D25] mb-1">
                      Default Sender ID
                    </label>
                    <input
                      id="provider-default-sender"
                      type="text"
                      maxLength={11}
                      disabled={!isSuperAdmin}
                      value={providerDefaultSenderId}
                      onChange={e => setProviderDefaultSenderId(e.target.value)}
                      placeholder="rccgtva"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm font-mono text-[#292D25] disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label htmlFor="provider-default-channel" className="block text-xs font-semibold text-[#292D25] mb-1">
                      Default Delivery Route
                    </label>
                    <select
                      id="provider-default-channel"
                      disabled={!isSuperAdmin}
                      value={providerDefaultChannel}
                      onChange={e => setProviderDefaultChannel(e.target.value === 'dnd' ? 'dnd' : 'generic')}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] text-sm text-[#292D25] disabled:opacity-70"
                    >
                      <option value="generic">Generic Route (Standard)</option>
                      <option value="dnd">DND Route (Urgent Bypass)</option>
                    </select>
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#292D25] cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!isSuperAdmin}
                        checked={providerDlrEnabled}
                        onChange={e => setProviderDlrEnabled(e.target.checked)}
                        className="w-4 h-4 rounded border-[#E9E2D0] text-[#3F5135] disabled:opacity-70"
                      />
                      <span>Track Termii DLR Webhooks</span>
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={senderIdsLoading || balanceLoading}
                    onClick={() => { retryBalance(); refreshSenderIds(); }}
                    className="px-4 py-2 rounded-xl border border-[#E9E2D0] text-xs font-semibold text-[#292D25] hover:bg-[#F8F5EB]"
                  >
                    Refresh Termii Balance & IDs
                  </button>
                  {isSuperAdmin && (
                    <button
                      type="submit"
                      disabled={savingProvider}
                      className="px-6 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm disabled:opacity-50"
                    >
                      {savingProvider ? 'Saving...' : 'Save Provider Settings'}
                    </button>
                  )}
                </div>
              </form>

              <div className="pt-4 border-t border-[#E9E2D0] grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#292D25]">
                    Termii Registered Sender IDs
                  </h4>
                  {senderIds.length === 0 ? (
                    <p className="text-xs text-[#74796D] p-3 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
                      No Sender IDs returned from Termii yet. Submit a registration request on the right or inspect your Termii dashboard.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-36 overflow-y-auto">
                      {senderIds.map(s => (
                        <div key={s.senderId} className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0] text-xs">
                          <span className="font-mono font-semibold text-[#292D25]">{s.senderId}</span>
                          <span className="font-semibold capitalize text-[#3F5135]">{s.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <form onSubmit={handleRequestSenderId} className="space-y-3 p-4 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#292D25]">
                    Request New Termii Sender ID
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      maxLength={11}
                      aria-label="New Sender ID"
                      value={reqSenderId}
                      onChange={e => setReqSenderId(e.target.value)}
                      placeholder="rccgtva"
                      className="px-3 py-2 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] text-xs font-mono text-[#292D25]"
                    />
                    <input
                      type="text"
                      required
                      aria-label="Organisation Name"
                      value={reqCompany}
                      onChange={e => setReqCompany(e.target.value)}
                      className="px-3 py-2 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] text-xs text-[#292D25]"
                    />
                  </div>
                  <input
                    type="text"
                    required
                    aria-label="Sample Message or Use Case"
                    value={reqUsecase}
                    onChange={e => setReqUsecase(e.target.value)}
                    placeholder="Sample church notice / service reminder..."
                    className="w-full px-3 py-2 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] text-xs text-[#292D25]"
                  />
                  {reqError && <p className="text-[11px] text-red-700">{reqError}</p>}
                  {reqMessage && <p className="text-[11px] text-[#3F5135] font-semibold">{reqMessage}</p>}
                  <button
                    type="submit"
                    disabled={reqSubmitting}
                    className="w-full py-2 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {reqSubmitting ? 'Submitting...' : 'Submit Sender ID Request'}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* Reporting Preferences */}
          <form onSubmit={handleSaveReportingPrefs} className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-[#E9E2D0] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#292D25] flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#3F5135]" /> Reporting Preferences
                </h3>
                <p className="text-xs text-[#74796D]">
                  Default reporting window and church branding header preferences stored in Supabase.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#536B43]">
                {isSuperAdmin ? 'Editable' : 'Read Only'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="report-period-days" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Default Reporting Window
                </label>
                <select
                  id="report-period-days"
                  disabled={!isSuperAdmin}
                  value={defaultPeriodDays}
                  onChange={e => setDefaultPeriodDays(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] text-sm text-[#292D25] disabled:opacity-70"
                >
                  <option value={7}>Last 7 days</option>
                  <option value={30}>Last 30 days</option>
                  <option value={90}>Last 90 days</option>
                  <option value={365}>Last 12 months</option>
                </select>
              </div>
              <div>
                <label htmlFor="report-export-fmt" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Preferred Export Format
                </label>
                <select
                  id="report-export-fmt"
                  disabled={!isSuperAdmin}
                  value={defaultExportFormat}
                  onChange={e => setDefaultExportFormat(e.target.value === 'csv' ? 'csv' : 'pdf')}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] text-sm text-[#292D25] disabled:opacity-70"
                >
                  <option value="pdf">Formatted PDF Document</option>
                  <option value="csv">Spreadsheet CSV</option>
                </select>
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#292D25] cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!isSuperAdmin}
                    checked={includeChurchHeader}
                    onChange={e => setIncludeChurchHeader(e.target.checked)}
                    className="w-4 h-4 rounded border-[#E9E2D0] text-[#3F5135]"
                  />
                  <span>Include RCCG True Vine Assembly Header</span>
                </label>
              </div>
            </div>

            {isSuperAdmin && (
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingReporting}
                  className="px-6 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm disabled:opacity-50"
                >
                  {savingReporting ? 'Saving...' : 'Save Reporting Preferences'}
                </button>
              </div>
            )}
          </form>

          {/* Personal Administrator Preferences */}
          <form onSubmit={handleSavePersonalProfile} className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-6 sm:p-8 space-y-5">
            <h3 className="text-base font-bold text-[#292D25] border-b border-[#E9E2D0] pb-3">
              My Administrator Profile &amp; Security
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="admin-fullname" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Full Name
                </label>
                <input
                  id="admin-fullname"
                  type="text"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25]"
                />
              </div>
              <div>
                <label htmlFor="admin-unit" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Church Unit / Ministry Role
                </label>
                <input
                  id="admin-unit"
                  type="text"
                  value={churchUnit}
                  onChange={e => setChurchUnit(e.target.value)}
                  placeholder="e.g. Media & Communications"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25]"
                />
              </div>
              <div>
                <label htmlFor="admin-default-sender" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Personal Default Sender ID (Optional Override)
                </label>
                <input
                  id="admin-default-sender"
                  type="text"
                  maxLength={11}
                  value={defaultSenderId}
                  onChange={e => setDefaultSenderId(e.target.value)}
                  placeholder={churchSettings?.defaultSenderId || 'rccgtva'}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm font-mono text-[#292D25]"
                />
              </div>
              <div>
                <label htmlFor="admin-country-code" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Default Country Code
                </label>
                <select
                  id="admin-country-code"
                  value={defaultCountryCode}
                  onChange={e => setDefaultCountryCode(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] text-sm text-[#292D25]"
                >
                  <option value="+234">Nigeria (+234)</option>
                  <option value="+44">United Kingdom (+44)</option>
                  <option value="+1">United States / Canada (+1)</option>
                  <option value="+233">Ghana (+233)</option>
                  <option value="+254">Kenya (+254)</option>
                  <option value="+27">South Africa (+27)</option>
                </select>
              </div>
            </div>

            <div className="pt-2 border-t border-[#E9E2D0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Lock className="w-4 h-4 text-[#3F5135]" />
                <div>
                  <p className="text-xs font-semibold text-[#292D25]">Password Reset</p>
                  <p className="text-[11px] text-[#74796D]">
                    {resetFeedback || 'Send a password reset link to your email via Supabase Auth.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  className="px-4 py-2 rounded-xl border border-[#E9E2D0] text-xs font-semibold text-[#292D25] hover:bg-[#F8F5EB]"
                >
                  Send Reset Link
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-5 py-2 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-xs disabled:opacity-50"
                >
                  {savingProfile ? 'Saving...' : 'Save Preferences'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Tab 2: Administrators & Roles */}
      {activeTab === 'administrators' && (
        <div className="space-y-8">
          {isSuperAdmin && (
            <form onSubmit={handleInviteAdministrator} className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-6 space-y-4">
              <h3 className="text-base font-bold text-[#292D25] flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#3F5135]" /> Provision New Administrator
              </h3>
              <p className="text-xs text-[#74796D]">
                Invite an authorised church leader or communications team member via Supabase Auth. Public registration remains disabled.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  aria-label="Administrator full name"
                  value={inviteName}
                  onChange={e => setInviteName(e.target.value)}
                  placeholder="Full name"
                  className="px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25]"
                />
                <input
                  type="email"
                  required
                  aria-label="Administrator email"
                  value={inviteEmail}
                  onChange={e => setInviteEmail(e.target.value)}
                  placeholder="Email address"
                  className="px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25]"
                />
                <input
                  type="text"
                  aria-label="Church unit"
                  value={inviteUnit}
                  onChange={e => setInviteUnit(e.target.value)}
                  placeholder="Church unit (e.g. Media)"
                  className="px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25]"
                />
                <select
                  aria-label="Administrator role"
                  value={inviteRole}
                  onChange={e => setInviteRole(e.target.value as AdminRole)}
                  className="px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] text-sm text-[#292D25]"
                >
                  <option value="communications_admin">Communications Admin</option>
                  <option value="super_admin">Super Administrator</option>
                </select>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={inviting}
                  className="px-5 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-xs disabled:opacity-50"
                >
                  {inviting ? 'Sending Invite...' : 'Send Administrator Invite'}
                </button>
              </div>
            </form>
          )}

          <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E9E2D0] flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[#292D25]">Authorised Administrators</h3>
                <p className="text-xs text-[#74796D]">
                  {isSuperAdmin
                    ? 'Manage roles and active access status across the leadership team.'
                    : 'Super Administrators manage administrator provisioning and role changes.'}
                </p>
              </div>
              <span className="text-xs font-semibold text-[#3F5135] tabular-nums">
                {administrators.length} account(s)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E9E2D0] bg-[#F8F5EB]/70 text-xs font-semibold text-[#74796D] uppercase">
                    <th className="py-3 px-5">Administrator</th>
                    <th className="py-3 px-5">Unit</th>
                    <th className="py-3 px-5">Role</th>
                    <th className="py-3 px-5">Access</th>
                    {isSuperAdmin && <th className="py-3 px-5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E2D0] text-sm">
                  {administrators.length === 0 ? (
                    <tr>
                      <td colSpan={isSuperAdmin ? 5 : 4} className="py-8 text-center text-[#74796D]">
                        No administrator profile rows returned yet.
                      </td>
                    </tr>
                  ) : (
                    administrators.map(admin => {
                      const isSelf = admin.id === user?.id;
                      return (
                        <tr key={admin.id} className="hover:bg-[#F8F5EB]/50">
                          <td className="py-3.5 px-5">
                            <p className="font-semibold text-[#292D25]">
                              {admin.fullName} {isSelf ? '(You)' : ''}
                            </p>
                            <p className="text-xs text-[#74796D]">{admin.email}</p>
                          </td>
                          <td className="py-3.5 px-5 text-xs text-[#74796D]">
                            {admin.churchUnit || 'General Assembly'}
                          </td>
                          <td className="py-3.5 px-5 text-xs font-semibold text-[#3F5135]">
                            {admin.role === 'super_admin' ? 'Super Administrator' : 'Communications Admin'}
                          </td>
                          <td className="py-3.5 px-5 text-xs font-semibold">
                            <span className={admin.isActive ? 'text-[#536B43]' : 'text-red-700'}>
                              {admin.isActive ? 'Active' : 'Deactivated'}
                            </span>
                          </td>
                          {isSuperAdmin && (
                            <td className="py-3.5 px-5 text-right whitespace-nowrap">
                              {!isSelf ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={adminUpdatingId === admin.id}
                                    onClick={() => handleToggleAdminRole(admin.id, admin.role)}
                                    className="px-3 py-1.5 rounded-lg border border-[#E9E2D0] bg-[#F8F5EB] hover:bg-[#DCE4D3]/50 text-xs font-semibold text-[#292D25]"
                                  >
                                    {admin.role === 'super_admin' ? 'Set Comms Admin' : 'Make Super Admin'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={adminUpdatingId === admin.id}
                                    onClick={() => handleToggleAdminActive(admin.id, admin.isActive)}
                                    aria-label={admin.isActive ? `Deactivate ${admin.fullName}` : `Activate ${admin.fullName}`}
                                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                                      admin.isActive
                                        ? 'border-red-200 text-red-700 hover:bg-red-50'
                                        : 'border-[#879779] text-[#3F5135] hover:bg-[#DCE4D3]/50'
                                    }`}
                                  >
                                    {admin.isActive ? (
                                      <>
                                        <UserX className="w-3.5 h-3.5" /> Deactivate
                                      </>
                                    ) : (
                                      <>
                                        <UserCheck className="w-3.5 h-3.5" /> Activate
                                      </>
                                    )}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-xs text-[#74796D]">Current Session</span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Immutable Audit Logs (Super Admin Only, Multi-Criteria Filterable) */}
      {activeTab === 'audit' && isSuperAdmin && (
        <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] overflow-hidden">
          <div className="p-5 border-b border-[#E9E2D0] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#292D25]">Administrative Audit Logs</h3>
                <p className="text-xs text-[#74796D]">
                  Immutable governance record covering logins, failures, invitations, directory changes, campaigns, settings, and exports.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#3F5135] tabular-nums">
                Showing {filteredAuditLogs.length} of {auditLogs.length}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div className="relative lg:col-span-2">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#74796D]" />
                <input
                  type="text"
                  aria-label="Search audit logs"
                  value={auditQuery}
                  onChange={e => setAuditQuery(e.target.value)}
                  placeholder="Search description, email, or action..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-xs text-[#292D25]"
                />
              </div>

              <select
                aria-label="Filter by administrator"
                value={auditAdminFilter}
                onChange={e => setAuditAdminFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] text-xs text-[#292D25]"
              >
                <option value="all">All Administrators</option>
                {auditFilterOptions.admins.map(([email, label]) => (
                  <option key={email} value={email}>{label}</option>
                ))}
              </select>

              <select
                aria-label="Filter by action"
                value={auditActionFilter}
                onChange={e => setAuditActionFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] text-xs text-[#292D25]"
              >
                <option value="all">All Actions</option>
                {auditFilterOptions.actions.map(act => (
                  <option key={act} value={act}>{act.replace(/_/g, ' ')}</option>
                ))}
              </select>

              <select
                aria-label="Filter by resource type"
                value={auditResourceFilter}
                onChange={e => setAuditResourceFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] text-xs text-[#292D25]"
              >
                <option value="all">All Resources</option>
                {auditFilterOptions.resources.map(res => (
                  <option key={res} value={res}>{res}</option>
                ))}
              </select>

              <div className="flex items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-[#74796D] shrink-0" />
                <button
                  type="button"
                  onClick={() => {
                    setAuditQuery('');
                    setAuditAdminFilter('all');
                    setAuditActionFilter('all');
                    setAuditResourceFilter('all');
                    setAuditFromDate('');
                    setAuditToDate('');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] hover:bg-[#DCE4D3]/40 text-xs font-semibold text-[#292D25]"
                >
                  Clear Filters
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
              <div className="flex items-center gap-2">
                <label htmlFor="audit-from-date" className="text-[11px] font-semibold text-[#74796D] whitespace-nowrap">
                  From:
                </label>
                <input
                  id="audit-from-date"
                  type="date"
                  value={auditFromDate}
                  onChange={e => setAuditFromDate(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-xs text-[#292D25]"
                />
              </div>
              <div className="flex items-center gap-2">
                <label htmlFor="audit-to-date" className="text-[11px] font-semibold text-[#74796D] whitespace-nowrap">
                  To:
                </label>
                <input
                  id="audit-to-date"
                  type="date"
                  value={auditToDate}
                  onChange={e => setAuditToDate(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-xs text-[#292D25]"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E9E2D0] bg-[#F8F5EB]/70 text-xs font-semibold text-[#74796D] uppercase">
                  <th className="py-3 px-5">Timestamp</th>
                  <th className="py-3 px-5">Administrator</th>
                  <th className="py-3 px-5">Action</th>
                  <th className="py-3 px-5">Resource</th>
                  <th className="py-3 px-5">Description &amp; Metadata</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E2D0] text-xs">
                {filteredAuditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#74796D]">
                      No audit events match your current filters.
                    </td>
                  </tr>
                ) : (
                  filteredAuditLogs.map(log => (
                    <tr key={log.id} className="hover:bg-[#F8F5EB]/50">
                      <td className="py-3 px-5 font-mono text-[#74796D] tabular-nums whitespace-nowrap">
                        {log.createdAt}
                      </td>
                      <td className="py-3 px-5">
                        <p className="font-semibold text-[#292D25]">{log.actorName}</p>
                        <p className="text-[11px] text-[#74796D]">{log.actorEmail}</p>
                        {log.ipAddress && (
                          <p className="text-[10px] font-mono text-[#879779]">IP: {log.ipAddress}</p>
                        )}
                      </td>
                      <td className="py-3 px-5 font-semibold text-[#3F5135]">
                        {log.action.replace(/_/g, ' ')}
                      </td>
                      <td className="py-3 px-5 text-[#74796D]">
                        {log.entityType}
                        {log.entityId && (
                          <span className="block font-mono text-[10px] text-[#879779] truncate max-w-28">
                            {log.entityId}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-5 text-[#74796D] max-w-xs">
                        {log.description && (
                          <p className="text-[#292D25] font-medium mb-0.5">{log.description}</p>
                        )}
                        <p className="font-mono text-[10px] truncate">
                          {log.details && Object.keys(log.details).length > 0
                            ? JSON.stringify(log.details)
                            : '—'}
                        </p>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
