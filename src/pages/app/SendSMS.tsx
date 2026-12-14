import React, { useState, useEffect, useMemo } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Send,
  Users,
  FolderKanban,
  AlertCircle,
  CheckCircle2,
  Smartphone,
  ShieldAlert,
  CalendarDays,
  Search,
  AlertTriangle,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import { Programme } from '../../types';
import {
  calculateSmsMetrics,
  isValidSenderId,
  normalizePhoneNumber,
} from '../../utils/sms';
import {
  buildProgrammeAnnouncementText,
  formatProgrammeDateReadable,
  validateConfiguredSenderId,
} from '../../utils/programmes';

interface ComposeLocationState {
  programme?: Programme;
  departmentName?: string;
}

export const SendSMS: React.FC = () => {
  const { user, isSuperAdmin } = useAuth();
  const {
    contacts,
    groups,
    programmes,
    churchSettings,
    smsProviderConfig,
    smsBalance,
    balanceCurrency,
    senderIds,
    senderIdsLoaded,
    senderIdsError,
    createCampaign,
    createScheduledMessage,
  } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const routeState = (location.state as ComposeLocationState | null) || null;

  const activeGroups = useMemo(() => groups.filter(g => !g.isArchived), [groups]);
  const activeContacts = useMemo(() => contacts.filter(c => !c.isArchived), [contacts]);

  const configuredDefaultSenderId = useMemo(
    () =>
      (
        smsProviderConfig?.defaultSenderId ||
        churchSettings?.defaultSenderId ||
        user?.defaultSenderId ||
        'rccgtva'
      ).trim(),
    [smsProviderConfig?.defaultSenderId, churchSettings?.defaultSenderId, user?.defaultSenderId]
  );

  const [linkedProgrammeId, setLinkedProgrammeId] = useState<string>(
    routeState?.programme?.id || ''
  );
  const [campaignName, setCampaignName] = useState<string>(
    routeState?.programme
      ? `${routeState.programme.title} Announcement`
      : routeState?.departmentName
        ? `${routeState.departmentName} Notice`
        : ''
  );
  const [senderId, setSenderId] = useState(configuredDefaultSenderId);
  const [senderIdTouched, setSenderIdTouched] = useState(false);
  const [channel, setChannel] = useState<'generic' | 'dnd'>(
    smsProviderConfig?.defaultChannel === 'dnd' ? 'dnd' : 'generic'
  );
  const [channelTouched, setChannelTouched] = useState(false);
  const [audienceMode, setAudienceMode] = useState<'departments' | 'directory' | 'manual'>(
    routeState?.departmentName
      ? 'departments'
      : activeGroups.length > 0
        ? 'departments'
        : activeContacts.length > 0
          ? 'directory'
          : 'manual'
  );
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>(
    routeState?.departmentName ? [routeState.departmentName] : []
  );
  const [includeAllDirectory, setIncludeAllDirectory] = useState(false);

  // Individual / filtered directory picker
  const [directorySearch, setDirectorySearch] = useState('');
  const [directoryCategory, setDirectoryCategory] = useState('all');
  const [selectedContactIds, setSelectedContactIds] = useState<string[]>([]);

  const [manualNumbers, setManualNumbers] = useState('');
  const [message, setMessage] = useState<string>(
    routeState?.programme ? buildProgrammeAnnouncementText(routeState.programme) : ''
  );

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState<'immediate' | 'scheduled'>('immediate');
  const [scheduledDate, setScheduledDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  });
  const [scheduledTime, setScheduledTime] = useState<string>('09:00');
  const [timezone, setTimezone] = useState<string>('Africa/Lagos');

  const defaultCountryCode = user?.defaultCountryCode || '+234';

  useEffect(() => {
    if (!senderIdTouched && configuredDefaultSenderId) {
      setSenderId(configuredDefaultSenderId);
    }
  }, [configuredDefaultSenderId, senderIdTouched]);

  useEffect(() => {
    if (!channelTouched && smsProviderConfig?.defaultChannel) {
      setChannel(smsProviderConfig.defaultChannel === 'dnd' ? 'dnd' : 'generic');
    }
  }, [smsProviderConfig?.defaultChannel, channelTouched]);

  const senderValidation = useMemo(
    () => validateConfiguredSenderId(senderId, senderIds, senderIdsLoaded),
    [senderId, senderIds, senderIdsLoaded]
  );

  const selectedProgramme = useMemo(
    () => programmes.find(p => p.id === linkedProgrammeId) || routeState?.programme || null,
    [programmes, linkedProgrammeId, routeState?.programme]
  );

  const handleAttachProgramme = (progId: string) => {
    setLinkedProgrammeId(progId);
    const prog = programmes.find(p => p.id === progId);
    if (prog) {
      if (!campaignName.trim()) setCampaignName(`${prog.title} Announcement`);
      if (!message.trim()) setMessage(buildProgrammeAnnouncementText(prog));
    }
  };

  const toggleDepartment = (deptName: string) => {
    setIncludeAllDirectory(false);
    setSelectedDepartments(prev =>
      prev.includes(deptName) ? prev.filter(d => d !== deptName) : [...prev, deptName]
    );
  };

  const visiblePickerContacts = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    return activeContacts.filter(c => {
      const matchesSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.departments.some(d => d.toLowerCase().includes(q));
      const matchesCat =
        directoryCategory === 'all' || (c.memberCategory || 'Member') === directoryCategory;
      return matchesSearch && matchesCat;
    });
  }, [activeContacts, directorySearch, directoryCategory]);

  const toggleContactId = (id: string) => {
    setSelectedContactIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const selectAllVisibleContacts = () => {
    const eligibleIds = visiblePickerContacts
      .filter(c => c.communicationPreference !== 'opted_out' && c.status !== 'unsubscribed')
      .map(c => c.id);
    setSelectedContactIds(Array.from(new Set([...selectedContactIds, ...eligibleIds])));
  };

  // Compute eligible, opted-out, duplicate, and invalid recipients cleanly
  const recipientResolution = useMemo(() => {
    const eligible: Array<{ contactId?: string; name?: string; phone: string }> = [];
    const seenPhones = new Set<string>();
    let optedOutExcluded = 0;
    let duplicatesRemoved = 0;
    const invalidNumbers: string[] = [];

    const addCandidate = (candidate: {
      contactId?: string;
      name?: string;
      phone: string;
      optedOut?: boolean;
    }) => {
      if (candidate.optedOut) {
        optedOutExcluded += 1;
        return;
      }
      const norm = normalizePhoneNumber(candidate.phone, defaultCountryCode);
      if (!norm) {
        invalidNumbers.push(candidate.phone);
        return;
      }
      if (seenPhones.has(norm)) {
        duplicatesRemoved += 1;
        return;
      }
      seenPhones.add(norm);
      eligible.push({
        contactId: candidate.contactId,
        name: candidate.name,
        phone: norm,
      });
    };

    if (audienceMode === 'departments') {
      const targetContacts = includeAllDirectory
        ? activeContacts
        : activeContacts.filter(c =>
            selectedDepartments.some(
              dept => c.departments.includes(dept) || c.group === dept
            )
          );
      for (const c of targetContacts) {
        addCandidate({
          contactId: c.id,
          name: c.name,
          phone: c.phone,
          optedOut: c.communicationPreference === 'opted_out' || c.status === 'unsubscribed',
        });
      }
    } else if (audienceMode === 'directory') {
      const idSet = new Set(selectedContactIds);
      for (const c of activeContacts) {
        if (!idSet.has(c.id)) continue;
        addCandidate({
          contactId: c.id,
          name: c.name,
          phone: c.phone,
          optedOut: c.communicationPreference === 'opted_out' || c.status === 'unsubscribed',
        });
      }
    } else {
      const rawEntries = manualNumbers
        .split(/[\n,;]+/)
        .map(v => v.trim())
        .filter(Boolean);
      for (const raw of rawEntries) {
        addCandidate({ phone: raw });
      }
    }

    return {
      eligible,
      optedOutExcluded,
      duplicatesRemoved,
      invalidNumbers,
    };
  }, [
    audienceMode,
    includeAllDirectory,
    selectedDepartments,
    activeContacts,
    selectedContactIds,
    manualNumbers,
    defaultCountryCode,
  ]);

  const recipientCount = recipientResolution.eligible.length;
  const smsMetrics = useMemo(() => calculateSmsMetrics(message), [message]);
  const totalSegments = recipientCount * Math.max(1, smsMetrics.segments);

  const handleReviewCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!campaignName.trim()) {
      setErrorMsg('Please enter a campaign title for church records.');
      return;
    }
    if (!isValidSenderId(senderId)) {
      setErrorMsg('Sender ID must be 3–11 alphanumeric characters approved in Termii.');
      return;
    }
    if (!message.trim()) {
      setErrorMsg('Please compose the SMS message before reviewing.');
      return;
    }
    if (recipientCount === 0) {
      setErrorMsg('Select at least one valid, non-opted-out recipient phone number.');
      return;
    }

    setShowConfirmModal(true);
  };

  const handleConfirmSend = async () => {
    if (isSending) return;
    setIsSending(true);
    setErrorMsg('');

    if (deliveryMode === 'scheduled') {
      const scheduledAtIso = new Date(`${scheduledDate}T${scheduledTime}:00`).toISOString();
      const result = await createScheduledMessage({
        title: campaignName.trim() || 'Scheduled Announcement',
        messageBody: message,
        senderId: senderId.trim(),
        channel,
        scheduledAt: scheduledAtIso,
        timezone,
        recipients: recipientResolution.eligible.map(r => ({
          contactId: r.contactId,
          recipientName: r.name,
          phone: r.phone,
        })),
      });

      setIsSending(false);
      setShowConfirmModal(false);

      if (result.success) {
        setSuccessMsg('SMS announcement scheduled successfully.');
        setTimeout(() => {
          navigate('/app/scheduled');
        }, 1200);
      } else {
        setErrorMsg(result.error || 'Failed to schedule message.');
      }
      return;
    }

    const result = await createCampaign({
      name: campaignName.trim(),
      senderId: senderId.trim(),
      channel,
      programmeId: linkedProgrammeId || undefined,
      message,
      recipients: recipientResolution.eligible,
      cost: totalSegments,
      defaultCountryCode,
    });

    setIsSending(false);

    if (result.success) {
      setShowConfirmModal(false);
      setSuccessMsg(
        `Announcement submitted to Termii for ${recipientCount.toLocaleString()} recipient${recipientCount === 1 ? '' : 's'}.`
      );
      setTimeout(() => {
        navigate('/app/campaigns');
      }, 1200);
    } else {
      setShowConfirmModal(false);
      setErrorMsg(result.error || 'Failed to submit announcement to Termii.');
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#292D25]">Compose Church SMS</h2>
          <p className="text-sm text-[#74796D]">
            Prepare announcements for departments or church members and review before dispatching via Termii.
          </p>
        </div>
        {user && (
          <Link
            to="/app/wallet"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FFFDF6] hover:bg-[#F8F5EB] border border-[#E9E2D0] text-xs font-semibold text-[#74796D] tabular-nums transition-colors"
          >
            <span>
              Gateway Balance:{' '}
              <strong className="text-[#292D25]">
                {smsBalance !== null
                  ? `${smsBalance.toLocaleString()} ${balanceCurrency || 'NGN'}`
                  : 'Unavailable'}
              </strong>
            </span>
            <span className="text-[#3F5135] underline">Recharge</span>
          </Link>
        )}
      </div>

      {selectedProgramme && (
        <div className="p-4 rounded-2xl bg-[#DCE4D3]/50 border border-[#879779]/40 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CalendarDays className="w-5 h-5 text-[#3F5135] shrink-0" />
            <div className="text-xs">
              <p className="font-bold text-[#292D25]">
                Linked Programme: {selectedProgramme.title}
              </p>
              <p className="text-[#536B43]">
                {formatProgrammeDateReadable(selectedProgramme.eventDate)}
                {selectedProgramme.venue ? ` · ${selectedProgramme.venue}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setLinkedProgrammeId('')}
            aria-label="Detach programme"
            className="p-1.5 rounded-lg text-[#3F5135] hover:bg-[#FFFDF6]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {user && smsBalance !== null && smsBalance <= 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 text-sm flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <span>
            Termii SMS balance is currently {smsBalance} {balanceCurrency || 'NGN'}. Top up your Termii account before sending live broadcasts.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleReviewCampaign} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          {/* 1. Details */}
          <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-6 space-y-5">
            <h3 className="text-base font-bold text-[#292D25] border-b border-[#E9E2D0] pb-3">
              1. Announcement Details
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="campaign-name-input" className="block text-xs font-semibold text-[#292D25] mb-1.5">
                  Campaign Title
                </label>
                <input
                  id="campaign-name-input"
                  type="text"
                  required
                  value={campaignName}
                  onChange={e => setCampaignName(e.target.value)}
                  placeholder="e.g. Sunday Thanksgiving Reminder"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                />
              </div>

              <div>
                <label htmlFor="programme-link-select" className="block text-xs font-semibold text-[#292D25] mb-1.5">
                  Link Church Programme (Optional)
                </label>
                <select
                  id="programme-link-select"
                  value={linkedProgrammeId}
                  onChange={e => handleAttachProgramme(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                >
                  <option value="">General Church Notice</option>
                  {programmes
                    .filter(p => p.status !== 'archived')
                    .map(p => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({p.eventDate})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sender-id-input" className="block text-xs font-semibold text-[#292D25] mb-1.5">
                  Sender ID (Default: {configuredDefaultSenderId})
                </label>
                <input
                  id="sender-id-input"
                  type="text"
                  required
                  maxLength={11}
                  value={senderId}
                  onChange={e => {
                    setSenderIdTouched(true);
                    setSenderId(e.target.value);
                  }}
                  placeholder="rccgtva"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm font-mono text-[#292D25]"
                />
                {senderValidation.warning && (
                  <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>{senderValidation.warning}</span>
                  </div>
                )}
                {!senderIdsLoaded && senderIdsError && (
                  <p className="text-[11px] text-[#74796D] mt-1.5">{senderIdsError}</p>
                )}
                {senderIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {senderIds.map(s => (
                      <button
                        key={s.senderId}
                        type="button"
                        onClick={() => {
                          setSenderIdTouched(true);
                          setSenderId(s.senderId);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-mono border transition-colors ${
                          senderId.toLowerCase() === s.senderId.toLowerCase()
                            ? 'bg-[#3F5135] text-white border-[#3F5135]'
                            : 'bg-[#F8F5EB] text-[#292D25] border-[#E9E2D0] hover:bg-[#DCE4D3]/50'
                        }`}
                      >
                        {s.senderId} ({s.status})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="channel-select" className="block text-xs font-semibold text-[#292D25] mb-1.5">
                  Delivery Route
                </label>
                <select
                  id="channel-select"
                  value={channel}
                  onChange={e => {
                    setChannelTouched(true);
                    setChannel(e.target.value === 'dnd' ? 'dnd' : 'generic');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
                >
                  <option value="generic">Generic Route (Standard Broadcasts)</option>
                  <option value="dnd">DND Route (Urgent Alerts / Bypasses DND)</option>
                </select>
              </div>
            </div>
          </div>

          {/* 2. Audience Selector */}
          <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-6 space-y-5">
            <h3 className="text-base font-bold text-[#292D25] border-b border-[#E9E2D0] pb-3">
              2. Select Recipients
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => setAudienceMode('departments')}
                className={`p-3.5 rounded-xl border text-left transition-colors flex items-start gap-3 ${
                  audienceMode === 'departments'
                    ? 'border-[#3F5135] bg-[#DCE4D3]/35'
                    : 'border-[#E9E2D0] hover:bg-[#F8F5EB]'
                }`}
              >
                <FolderKanban className="w-5 h-5 text-[#3F5135] mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-[#292D25]">Departments</p>
                  <p className="text-xs text-[#74796D]">{activeGroups.length} units / All</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAudienceMode('directory')}
                className={`p-3.5 rounded-xl border text-left transition-colors flex items-start gap-3 ${
                  audienceMode === 'directory'
                    ? 'border-[#3F5135] bg-[#DCE4D3]/35'
                    : 'border-[#E9E2D0] hover:bg-[#F8F5EB]'
                }`}
              >
                <Users className="w-5 h-5 text-[#3F5135] mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-[#292D25]">Select Members</p>
                  <p className="text-xs text-[#74796D]">{activeContacts.length} active</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setAudienceMode('manual')}
                className={`p-3.5 rounded-xl border text-left transition-colors flex items-start gap-3 ${
                  audienceMode === 'manual'
                    ? 'border-[#3F5135] bg-[#DCE4D3]/35'
                    : 'border-[#E9E2D0] hover:bg-[#F8F5EB]'
                }`}
              >
                <Smartphone className="w-5 h-5 text-[#3F5135] mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-bold text-[#292D25]">Manual Entry</p>
                  <p className="text-xs text-[#74796D]">Paste phone numbers</p>
                </div>
              </button>
            </div>

            {audienceMode === 'departments' && (
              <div className="space-y-3">
                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0] cursor-pointer text-sm font-semibold text-[#292D25]">
                  <input
                    type="checkbox"
                    checked={includeAllDirectory}
                    onChange={e => {
                      setIncludeAllDirectory(e.target.checked);
                      if (e.target.checked) setSelectedDepartments([]);
                    }}
                    className="w-4 h-4 rounded border-[#E9E2D0] text-[#3F5135] focus:ring-[#3F5135]"
                  />
                  <span>All Active Church Directory Contacts ({activeContacts.length})</span>
                </label>

                {activeGroups.length === 0 ? (
                  <p className="text-xs text-[#74796D]">
                    No departments created yet. Select All Directory Contacts above or create departments under Church Directory.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeGroups.map(g => {
                      const checked = selectedDepartments.includes(g.name);
                      const memberCount = activeContacts.filter(
                        c => c.departments.includes(g.name) || c.group === g.name
                      ).length;
                      return (
                        <label
                          key={g.id}
                          className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer text-xs transition-colors ${
                            checked
                              ? 'bg-[#3F5135] text-white border-[#3F5135]'
                              : 'bg-[#FFFDF6] text-[#292D25] border-[#E9E2D0] hover:bg-[#F8F5EB]'
                          }`}
                        >
                          <span className="flex items-center gap-2 font-semibold">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleDepartment(g.name)}
                              className="w-4 h-4 rounded border-[#E9E2D0] text-[#3F5135]"
                            />
                            {g.name}
                          </span>
                          <span className={`tabular-nums ${checked ? 'text-[#DCE4D3]' : 'text-[#74796D]'}`}>
                            {memberCount}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {audienceMode === 'directory' && (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#74796D]" />
                    <input
                      type="text"
                      aria-label="Filter contacts to select"
                      value={directorySearch}
                      onChange={e => setDirectorySearch(e.target.value)}
                      placeholder="Search members by name, phone, or department..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-xs text-[#292D25] outline-none focus:border-[#3F5135]"
                    />
                  </div>
                  <select
                    aria-label="Filter contacts by category"
                    value={directoryCategory}
                    onChange={e => setDirectoryCategory(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] text-xs text-[#292D25]"
                  >
                    <option value="all">All Categories</option>
                    {['Member', 'Worker', 'Minister', 'Choir', 'Youth', 'First Timer', 'Visitor', 'Elder'].map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={selectAllVisibleContacts}
                    className="px-3 py-2 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] hover:bg-[#DCE4D3]/50 text-xs font-semibold text-[#3F5135] whitespace-nowrap"
                  >
                    Select Visible
                  </button>
                </div>

                <div className="max-h-56 overflow-y-auto rounded-xl border border-[#E9E2D0] divide-y divide-[#E9E2D0] bg-[#FFFDF6]">
                  {visiblePickerContacts.length === 0 ? (
                    <p className="p-4 text-xs text-center text-[#74796D]">
                      No directory contacts match this filter.
                    </p>
                  ) : (
                    visiblePickerContacts.map(c => {
                      const optedOut =
                        c.communicationPreference === 'opted_out' || c.status === 'unsubscribed';
                      const checked = selectedContactIds.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className={`flex items-center justify-between px-3.5 py-2.5 text-xs ${
                            optedOut ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-[#F8F5EB]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <input
                              type="checkbox"
                              disabled={optedOut}
                              checked={checked}
                              onChange={() => toggleContactId(c.id)}
                              className="w-4 h-4 rounded border-[#E9E2D0] text-[#3F5135]"
                            />
                            <div className="truncate">
                              <span className="font-semibold text-[#292D25]">{c.name}</span>
                              {c.departments.length > 0 && (
                                <span className="text-[#74796D] ml-2">({c.departments.join(', ')})</span>
                              )}
                            </div>
                          </div>
                          <span className="font-mono text-[#74796D] shrink-0 ml-2">
                            {optedOut ? 'Opted Out' : c.phone}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {audienceMode === 'manual' && (
              <div className="space-y-2">
                <label htmlFor="manual-numbers-input" className="block text-xs font-semibold text-[#292D25]">
                  Phone Numbers (comma, semicolon, or newline separated)
                </label>
                <textarea
                  id="manual-numbers-input"
                  rows={3}
                  value={manualNumbers}
                  onChange={e => setManualNumbers(e.target.value)}
                  placeholder="+2348012345678, 08098765432"
                  className="w-full p-3.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm font-mono text-[#292D25] resize-none"
                />
              </div>
            )}

            {(recipientResolution.optedOutExcluded > 0 ||
              recipientResolution.duplicatesRemoved > 0 ||
              recipientResolution.invalidNumbers.length > 0) && (
              <div className="p-3.5 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0] text-xs space-y-1">
                {recipientResolution.optedOutExcluded > 0 && (
                  <p className="text-amber-800 font-medium">
                    Excluded {recipientResolution.optedOutExcluded} opted-out contact(s) per communication preferences.
                  </p>
                )}
                {recipientResolution.duplicatesRemoved > 0 && (
                  <p className="text-[#536B43] font-medium">
                    Deduplicated {recipientResolution.duplicatesRemoved} duplicate phone number(s).
                  </p>
                )}
                {recipientResolution.invalidNumbers.length > 0 && (
                  <p className="text-red-700 font-medium">
                    Excluded {recipientResolution.invalidNumbers.length} invalid number(s).
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Delivery Timing Options */}
          <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-6 space-y-5">
            <div className="border-b border-[#E9E2D0] pb-3">
              <h3 className="text-base font-bold text-[#292D25]">3. Delivery Timing</h3>
              <p className="text-xs text-[#74796D] mt-0.5">Choose whether to dispatch immediately or schedule for a future date and time.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label
                className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                  deliveryMode === 'immediate'
                    ? 'bg-[#3F5135]/10 border-[#3F5135]'
                    : 'bg-[#F8F5EB]/60 border-[#E9E2D0] hover:bg-[#F8F5EB]'
                }`}
              >
                <input
                  type="radio"
                  name="deliveryMode"
                  value="immediate"
                  checked={deliveryMode === 'immediate'}
                  onChange={() => setDeliveryMode('immediate')}
                  className="mt-0.5 text-[#3F5135] focus:ring-[#3F5135]"
                />
                <div>
                  <p className="text-sm font-bold text-[#292D25]">Send Immediately</p>
                  <p className="text-xs text-[#74796D] mt-0.5">Submit announcement to Termii gateway right away.</p>
                </div>
              </label>

              <label
                className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors ${
                  deliveryMode === 'scheduled'
                    ? 'bg-[#3F5135]/10 border-[#3F5135]'
                    : 'bg-[#F8F5EB]/60 border-[#E9E2D0] hover:bg-[#F8F5EB]'
                }`}
              >
                <input
                  type="radio"
                  name="deliveryMode"
                  value="scheduled"
                  checked={deliveryMode === 'scheduled'}
                  onChange={() => setDeliveryMode('scheduled')}
                  className="mt-0.5 text-[#3F5135] focus:ring-[#3F5135]"
                />
                <div>
                  <p className="text-sm font-bold text-[#292D25]">Schedule for Later</p>
                  <p className="text-xs text-[#74796D] mt-0.5">Automated background execution at a future date and time.</p>
                </div>
              </label>
            </div>

            {deliveryMode === 'scheduled' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#E9E2D0]">
                <div>
                  <label className="block text-xs font-semibold text-[#292D25] mb-1.5">Scheduled Date</label>
                  <input
                    type="date"
                    value={scheduledDate}
                    onChange={e => setScheduledDate(e.target.value)}
                    className="w-full p-3 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25] focus:border-[#3F5135] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#292D25] mb-1.5">Scheduled Time</label>
                  <input
                    type="time"
                    value={scheduledTime}
                    onChange={e => setScheduledTime(e.target.value)}
                    className="w-full p-3 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25] focus:border-[#3F5135] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#292D25] mb-1.5">Time Zone</label>
                  <select
                    value={timezone}
                    onChange={e => setTimezone(e.target.value)}
                    className="w-full p-3 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25] focus:border-[#3F5135] outline-none font-medium"
                  >
                    <option value="Africa/Lagos">Africa/Lagos (GMT+1)</option>
                    <option value="UTC">UTC</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* 4. Message Body */}
          <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E9E2D0] pb-3">
              <label htmlFor="sms-message-input" className="text-base font-bold text-[#292D25]">
                4. Message Content
              </label>
              <div className="text-xs font-semibold text-[#536B43] tabular-nums">
                {smsMetrics.charCount} chars · {smsMetrics.segments} segment(s) · {smsMetrics.encoding}
              </div>
            </div>

            <textarea
              id="sms-message-input"
              rows={5}
              required
              value={message}
              onChange={e => setMessage(e.target.value)}
              placeholder="Write your announcement clearly for congregation members..."
              className="w-full p-4 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25] resize-none"
            />
            <p className="text-xs text-[#74796D]">
              {smsMetrics.encoding === 'Unicode'
                ? `Unicode detected (${smsMetrics.perSegmentLimit} chars per segment). Avoid unnecessary emojis to conserve SMS segments.`
                : `Standard GSM-7 encoding (${smsMetrics.perSegmentLimit} chars per segment).`}
            </p>
          </div>
        </div>

        {/* Summary Panel */}
        <div>
          <div className="bg-[#292D25] text-white rounded-2xl p-6 space-y-5 border border-[#3F5135] sticky top-28">
            <h3 className="text-base font-bold border-b border-[#3F5135] pb-3 flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#DCE4D3]" /> Dispatch Summary
            </h3>

            <div className="space-y-3 text-sm tabular-nums">
              <div className="flex justify-between py-1.5 border-b border-[#3F5135]/60">
                <span className="text-[#DCE4D3]/75">Sender ID</span>
                <span className="font-mono font-semibold text-[#DCE4D3]">{senderId || '—'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#3F5135]/60">
                <span className="text-[#DCE4D3]/75">Route</span>
                <span className="uppercase text-xs font-semibold text-[#DCE4D3]">{channel}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#3F5135]/60">
                <span className="text-[#DCE4D3]/75">Eligible Recipients</span>
                <span className="font-bold text-white">{recipientCount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b border-[#3F5135]/60">
                <span className="text-[#DCE4D3]/75">Segments per Message</span>
                <span className="font-bold text-white">{smsMetrics.segments}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-[#DCE4D3]/75">Total SMS Segments</span>
                <span className="font-bold text-[#DCE4D3]">{totalSegments.toLocaleString()}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-[#DCE4D3]/75 uppercase tracking-wider">
                Message Preview
              </p>
              <div className="p-3.5 rounded-xl bg-[#1e221b] border border-[#3F5135] text-xs text-[#DCE4D3] leading-relaxed whitespace-pre-wrap">
                {message || 'Your SMS announcement preview will appear here...'}
              </div>
            </div>

            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm transition-colors border border-[#879779]/30"
            >
              Review &amp; Confirm Dispatch <Send className="w-4 h-4 text-[#DCE4D3]" />
            </button>
          </div>
        </div>
      </form>

      {/* Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 bg-[#292D25]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FFFDF6] rounded-2xl max-w-md w-full p-6 sm:p-8 space-y-5 shadow-2xl border border-[#E9E2D0]">
            <h3 className="text-xl font-bold text-[#292D25]">Confirm SMS Announcement Dispatch</h3>
            <p className="text-sm text-[#74796D] leading-relaxed">
              Submit <strong className="text-[#292D25]">"{campaignName}"</strong> to{' '}
              <strong className="text-[#292D25]">{recipientCount.toLocaleString()}</strong> eligible recipient(s) using Sender ID{' '}
              <strong className="font-mono text-[#3F5135]">{senderId}</strong> via Termii (<strong className="uppercase">{channel}</strong> route)? Real Termii gateway units will be used.
            </p>
            <div className="p-3.5 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0] flex items-center justify-between text-xs tabular-nums">
              <span className="text-[#74796D] font-medium">Total SMS Segments</span>
              <span className="font-bold text-[#3F5135] text-sm">{totalSegments.toLocaleString()}</span>
            </div>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                disabled={isSending}
                onClick={() => setShowConfirmModal(false)}
                className="flex-1 py-2.5 rounded-xl border border-[#E9E2D0] text-[#292D25] font-semibold text-sm hover:bg-[#F8F5EB] disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSending}
                onClick={handleConfirmSend}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm disabled:opacity-50"
              >
                {isSending ? 'Submitting...' : 'Confirm & Send'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
