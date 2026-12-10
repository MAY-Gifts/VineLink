import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  Send,
  CheckCircle2,
  XCircle,
  CalendarDays,
  UserPlus,
  Upload,
  Plus,
  ArrowRight,
  AlertCircle,
  Megaphone,
  History,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import {
  formatProgrammeDateReadable,
  partitionProgrammes,
  resolveCampaignStatusLabel,
} from '../../utils/programmes';

export const DashboardOverview: React.FC = () => {
  const { user } = useAuth();
  const {
    contacts,
    groups,
    programmes,
    campaigns,
    auditLogs,
    dataLoading,
    dataError,
  } = useApp();
  const navigate = useNavigate();

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const todayIso = useMemo(() => new Date().toISOString().split('T')[0], []);

  const activeContactsCount = useMemo(
    () => contacts.filter(c => !c.isArchived).length,
    [contacts]
  );

  const submittedCampaigns = useMemo(
    () => campaigns.filter(c => c.status !== 'draft'),
    [campaigns]
  );

  const totalSubmitted = useMemo(
    () => submittedCampaigns.reduce((acc, c) => acc + (c.submittedCount ?? c.recipientCount), 0),
    [submittedCampaigns]
  );

  const totalDelivered = useMemo(
    () => submittedCampaigns.reduce((acc, c) => acc + c.deliveredCount, 0),
    [submittedCampaigns]
  );

  const totalFailed = useMemo(
    () => submittedCampaigns.reduce((acc, c) => acc + c.failedCount, 0),
    [submittedCampaigns]
  );

  const upcomingProgrammes = useMemo(
    () => partitionProgrammes(programmes.filter(p => p.status === 'scheduled'), todayIso).upcoming,
    [programmes, todayIso]
  );

  const formatAuditAction = (action: string) =>
    action
      .split('_')
      .map(w => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 p-6 sm:p-8 rounded-2xl bg-[#3F5135] text-white border border-[#536B43]">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-[#DCE4D3] uppercase tracking-widest">
            VineLink · RCCG True Vine Assembly
          </p>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            {getGreeting()}, {user?.fullName || 'Administrator'}
          </h2>
          <p className="text-sm text-[#DCE4D3]/90 max-w-xl">
            Church directory, upcoming services and programmes, and verified SMS announcement records in one private workspace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => navigate('/app/send')}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#FFFDF6] hover:bg-[#F8F5EB] text-[#292D25] font-semibold text-sm transition-colors whitespace-nowrap"
          >
            <Send className="w-4 h-4 text-[#3F5135]" /> Compose SMS
          </button>
        </div>
      </div>

      {dataError && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <span>Unable to load workspace records: {dataError}</span>
        </div>
      )}

      {/* 5 Core KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="p-5 rounded-2xl bg-[#FFFDF6] border border-[#E9E2D0] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#74796D] uppercase tracking-wider">Total Contacts</span>
            <Users className="w-4 h-4 text-[#3F5135]" />
          </div>
          <p className="text-3xl font-extrabold text-[#292D25] tabular-nums">
            {dataLoading ? '—' : activeContactsCount.toLocaleString()}
          </p>
          <p className="text-xs text-[#74796D]">
            Across {groups.filter(g => !g.isArchived).length} active department(s)
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-[#FFFDF6] border border-[#E9E2D0] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#74796D] uppercase tracking-wider">SMS Submitted</span>
            <Send className="w-4 h-4 text-[#3F5135]" />
          </div>
          <p className="text-3xl font-extrabold text-[#292D25] tabular-nums">
            {dataLoading ? '—' : totalSubmitted.toLocaleString()}
          </p>
          <p className="text-xs text-[#74796D]">
            {submittedCampaigns.length} campaign(s) dispatched
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-[#FFFDF6] border border-[#E9E2D0] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#74796D] uppercase tracking-wider">Delivered</span>
            <CheckCircle2 className="w-4 h-4 text-[#536B43]" />
          </div>
          <p className="text-3xl font-extrabold text-[#3F5135] tabular-nums">
            {dataLoading ? '—' : totalDelivered.toLocaleString()}
          </p>
          <p className="text-xs text-[#74796D]">Confirmed by delivery reports</p>
        </div>

        <div className="p-5 rounded-2xl bg-[#FFFDF6] border border-[#E9E2D0] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#74796D] uppercase tracking-wider">Failed</span>
            <XCircle className="w-4 h-4 text-red-700" />
          </div>
          <p className="text-3xl font-extrabold text-red-700 tabular-nums">
            {dataLoading ? '—' : totalFailed.toLocaleString()}
          </p>
          <p className="text-xs text-[#74796D]">Rejected or unreachable numbers</p>
        </div>

        <div className="p-5 rounded-2xl bg-[#FFFDF6] border border-[#E9E2D0] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#74796D] uppercase tracking-wider">Programmes</span>
            <CalendarDays className="w-4 h-4 text-[#3F5135]" />
          </div>
          <p className="text-3xl font-extrabold text-[#292D25] tabular-nums">
            {dataLoading ? '—' : upcomingProgrammes.length}
          </p>
          <p className="text-xs text-[#74796D]">Upcoming scheduled events</p>
        </div>
      </div>

      {/* Quick Actions Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => navigate('/app/contacts')}
          className="flex items-center justify-between p-4 rounded-2xl bg-[#FFFDF6] hover:bg-[#DCE4D3]/35 border border-[#E9E2D0] text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#3F5135] text-[#DCE4D3] flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#292D25]">Add Contact</p>
              <p className="text-xs text-[#74796D]">Church directory record</p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#74796D]" />
        </button>

        <button
          type="button"
          onClick={() => navigate('/app/contacts')}
          className="flex items-center justify-between p-4 rounded-2xl bg-[#FFFDF6] hover:bg-[#DCE4D3]/35 border border-[#E9E2D0] text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#3F5135] text-[#DCE4D3] flex items-center justify-center shrink-0">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#292D25]">Import Contacts</p>
              <p className="text-xs text-[#74796D]">Guided CSV import</p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#74796D]" />
        </button>

        <button
          type="button"
          onClick={() => navigate('/app/send')}
          className="flex items-center justify-between p-4 rounded-2xl bg-[#FFFDF6] hover:bg-[#DCE4D3]/35 border border-[#E9E2D0] text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#3F5135] text-[#DCE4D3] flex items-center justify-center shrink-0">
              <Send className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#292D25]">Compose SMS</p>
              <p className="text-xs text-[#74796D]">Send church announcement</p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#74796D]" />
        </button>

        <button
          type="button"
          onClick={() => navigate('/app/programmes')}
          className="flex items-center justify-between p-4 rounded-2xl bg-[#FFFDF6] hover:bg-[#DCE4D3]/35 border border-[#E9E2D0] text-left transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#3F5135] text-[#DCE4D3] flex items-center justify-center shrink-0">
              <Plus className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#292D25]">Create Programme</p>
              <p className="text-xs text-[#74796D]">Schedule service or event</p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-[#74796D]" />
        </button>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Recent Campaigns (2 cols) */}
        <div className="lg:col-span-2 space-y-8">
          <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#292D25]">Recent Campaigns</h3>
                <p className="text-xs text-[#74796D]">Latest church announcements and delivery report status</p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/app/campaigns')}
                className="text-xs font-semibold text-[#3F5135] hover:underline inline-flex items-center gap-1"
              >
                View all <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {dataLoading ? (
              <div className="py-10 text-center text-sm text-[#74796D]">Loading campaigns...</div>
            ) : campaigns.length === 0 ? (
              <div className="py-10 text-center space-y-3 bg-[#F8F5EB]/60 rounded-xl border border-[#E9E2D0]">
                <Megaphone className="w-7 h-7 text-[#3F5135] mx-auto" />
                <p className="text-sm font-semibold text-[#292D25]">No communication activity yet.</p>
                <p className="text-xs text-[#74796D] max-w-sm mx-auto">
                  Dispatched SMS campaigns will appear here with recipient counts and delivery report statuses.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E9E2D0] text-xs font-semibold text-[#74796D] uppercase">
                      <th className="pb-3">Campaign</th>
                      <th className="pb-3">Sender ID</th>
                      <th className="pb-3">Recipients</th>
                      <th className="pb-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9E2D0] text-sm">
                    {campaigns.slice(0, 5).map(cmp => (
                      <tr key={cmp.id} className="hover:bg-[#F8F5EB]/50">
                        <td className="py-3.5 pr-4">
                          <p className="font-semibold text-[#292D25]">{cmp.name}</p>
                          <p className="text-xs text-[#74796D] tabular-nums">{cmp.createdAt}</p>
                        </td>
                        <td className="py-3.5 pr-4 font-mono text-xs text-[#74796D]">{cmp.senderId}</td>
                        <td className="py-3.5 pr-4 text-[#292D25] tabular-nums">
                          {cmp.recipientCount.toLocaleString()}
                        </td>
                        <td className="py-3.5 text-xs font-semibold">
                          <span
                            className={
                              cmp.status === 'delivered' || cmp.status === 'completed'
                                ? 'text-[#3F5135]'
                                : cmp.status === 'failed'
                                  ? 'text-red-700'
                                  : 'text-amber-800'
                            }
                          >
                            {resolveCampaignStatusLabel(cmp.status)}
                            {cmp.deliveryRate !== null ? ` (${cmp.deliveryRate}%)` : ''}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Upcoming Programmes */}
          <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#292D25]">Upcoming Programmes</h3>
                <p className="text-xs text-[#74796D]">Next scheduled RCCG True Vine Assembly services and events</p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/app/programmes')}
                className="text-xs font-semibold text-[#3F5135] hover:underline inline-flex items-center gap-1"
              >
                Open Calendar <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {upcomingProgrammes.length === 0 ? (
              <div className="py-8 text-center text-xs text-[#74796D] bg-[#F8F5EB]/60 rounded-xl border border-[#E9E2D0]">
                No upcoming programmes scheduled yet. Add upcoming Sunday or midweek services in Programmes &amp; Events.
              </div>
            ) : (
              <div className="divide-y divide-[#E9E2D0]">
                {upcomingProgrammes.slice(0, 4).map(prog => (
                  <div key={prog.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-[#292D25]">{prog.title}</p>
                      <p className="text-xs text-[#74796D] tabular-nums">
                        {formatProgrammeDateReadable(prog.eventDate)}
                        {prog.startTime ? ` · ${prog.startTime}` : ''}
                        {prog.venue ? ` · ${prog.venue}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/app/send', { state: { programme: prog } })}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F8F5EB] hover:bg-[#3F5135] hover:text-white border border-[#E9E2D0] text-xs font-semibold text-[#3F5135] transition-colors whitespace-nowrap self-start sm:self-center"
                    >
                      <Send className="w-3.5 h-3.5" /> Prepare Announcement
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Recent Activity (1 col) */}
        <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-6 space-y-5 h-fit">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-[#292D25] flex items-center gap-2">
              <History className="w-4 h-4 text-[#3F5135]" /> Recent Activity
            </h3>
            <button
              type="button"
              onClick={() => navigate('/app/administration')}
              className="text-xs font-semibold text-[#3F5135] hover:underline"
            >
              Audit Logs
            </button>
          </div>

          {dataLoading ? (
            <div className="py-8 text-center text-xs text-[#74796D]">Loading activity...</div>
          ) : auditLogs.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#74796D] bg-[#F8F5EB]/60 rounded-xl border border-[#E9E2D0]">
              No communication activity yet.
            </div>
          ) : (
            <div className="divide-y divide-[#E9E2D0]">
              {auditLogs.slice(0, 7).map(log => (
                <div key={log.id} className="py-3 space-y-0.5">
                  <p className="text-xs font-semibold text-[#292D25]">
                    {formatAuditAction(log.action)}
                  </p>
                  <p className="text-[11px] text-[#74796D] truncate">
                    {log.actorName || log.actorEmail} · {log.entityType}
                  </p>
                  <p className="text-[11px] text-[#879779] tabular-nums">{log.createdAt}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
