import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Megaphone,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  X,
  Send,
  CalendarDays,
  Users,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Campaign, CampaignRecipient } from '../../types';
import {
  computeAccurateDeliveryMetrics,
  resolveCampaignStatusLabel,
  resolveRecipientStatusLabel,
} from '../../utils/programmes';

export const Campaigns: React.FC = () => {
  const { campaigns, programmes, fetchCampaignRecipients } = useApp();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [recipients, setRecipients] = useState<CampaignRecipient[]>([]);
  const [recipientsLoading, setRecipientsLoading] = useState(false);
  const [showStatusGuide, setShowStatusGuide] = useState(false);

  const programmeById = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of programmes) map.set(p.id, p.title);
    return map;
  }, [programmes]);

  const filteredCampaigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return campaigns.filter(c => {
      const matchesSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.senderId.toLowerCase().includes(q) ||
        (c.createdByName && c.createdByName.toLowerCase().includes(q));
      const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [campaigns, searchQuery, statusFilter]);

  const openCampaignDetails = async (cmp: Campaign) => {
    setSelectedCampaign(cmp);
    setRecipients([]);
    setRecipientsLoading(true);
    const list = await fetchCampaignRecipients(cmp.id);
    setRecipients(list);
    setRecipientsLoading(false);
  };

  const renderStatusText = (status: Campaign['status']) => {
    const label = resolveCampaignStatusLabel(status);
    if (status === 'delivered' || status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3F5135]">
          <CheckCircle2 className="w-3.5 h-3.5" /> {label}
        </span>
      );
    }
    if (status === 'failed' || status === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
          <AlertCircle className="w-3.5 h-3.5" /> {label}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800">
        <Clock className="w-3.5 h-3.5" /> {label}
      </span>
    );
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#292D25]">Campaign History</h2>
          <p className="text-sm text-[#74796D]">
            Review church SMS campaigns, Termii provider references, and per-recipient delivery outcomes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowStatusGuide(prev => !prev)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FFFDF6] hover:bg-[#F8F5EB] border border-[#E9E2D0] text-[#292D25] font-semibold text-xs transition-colors"
          >
            <Info className="w-4 h-4 text-[#3F5135]" />
            {showStatusGuide ? 'Hide Delivery Status Guide' : 'Delivery Status Guide'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/app/send')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm shadow-sm transition-colors whitespace-nowrap"
          >
            <Send className="w-4 h-4 text-[#DCE4D3]" /> Compose SMS
          </button>
        </div>
      </div>

      {showStatusGuide && (
        <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#292D25]">Understanding SMS Delivery Statuses</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs text-[#74796D]">
            <div className="p-3 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
              <p className="font-bold text-[#292D25]">Queued / Submitted</p>
              <p className="mt-1">VineLink saved the message and handed it to Termii. Submission does not mean the handset has received it yet.</p>
            </div>
            <div className="p-3 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
              <p className="font-bold text-amber-800">Pending delivery confirmation</p>
              <p className="mt-1">Termii accepted the SMS and is waiting for the recipient&apos;s mobile carrier to return a Delivery Report (DLR).</p>
            </div>
            <div className="p-3 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
              <p className="font-bold text-[#3F5135]">Delivered</p>
              <p className="mt-1">The mobile carrier confirmed via Termii DLR webhook that the SMS reached the recipient&apos;s device.</p>
            </div>
            <div className="p-3 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
              <p className="font-bold text-red-700">Failed / Rejected</p>
              <p className="mt-1">The provider or carrier could not deliver or rejected the request (e.g. unapproved Sender ID, DND block, or invalid number).</p>
            </div>
            <div className="p-3 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
              <p className="font-bold text-[#292D25]">Partially Delivered</p>
              <p className="mt-1">Some recipients have confirmed delivery while others are still pending confirmation or failed.</p>
            </div>
            <div className="p-3 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
              <p className="font-bold text-[#292D25]">Unknown</p>
              <p className="mt-1">The carrier returned a non-standard delivery status that could not be classified yet.</p>
            </div>
          </div>
        </div>
      )}

      {campaigns.length === 0 ? (
        <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-14 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#3F5135]/10 text-[#3F5135] flex items-center justify-center mx-auto">
            <Megaphone className="w-7 h-7" />
          </div>
          <h3 className="text-xl font-bold text-[#292D25]">No campaigns yet</h3>
          <p className="text-sm text-[#74796D] max-w-md mx-auto">
            Sent church announcements and programme reminders will appear here with accurate provider status records.
          </p>
          <button
            type="button"
            onClick={() => navigate('/app/send')}
            className="px-6 py-2.5 rounded-xl bg-[#3F5135] text-white font-semibold text-sm hover:bg-[#536B43] transition-colors"
          >
            Compose First Announcement
          </button>
        </div>
      ) : (
        <>
          <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="relative w-full sm:w-96">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#74796D]" />
              <input
                type="text"
                aria-label="Search campaigns, sender IDs, or administrators"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search campaign, Sender ID, or admin..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
              />
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <label htmlFor="campaign-status-filter" className="flex items-center gap-1.5 text-xs font-semibold text-[#74796D]">
                <Filter className="w-4 h-4" /> Status:
              </label>
              <select
                id="campaign-status-filter"
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] focus:border-[#3F5135] outline-none text-sm text-[#292D25]"
              >
                <option value="all">All Statuses</option>
                <option value="queued">Queued</option>
                <option value="submitted">Submitted (Pending DLR)</option>
                <option value="partially_delivered">Partially Delivered</option>
                <option value="delivered">Delivered</option>
                <option value="failed">Failed</option>
                <option value="rejected">Rejected</option>
                <option value="unknown">Unknown</option>
                <option value="draft">Draft</option>
              </select>
            </div>
          </div>

          <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E9E2D0] bg-[#F8F5EB]/70 text-xs font-semibold text-[#74796D] uppercase tracking-wider">
                    <th className="py-3.5 px-5">Campaign</th>
                    <th className="py-3.5 px-5">Sender / Route</th>
                    <th className="py-3.5 px-5">Recipients</th>
                    <th className="py-3.5 px-5">Delivery Outcome</th>
                    <th className="py-3.5 px-5">Status</th>
                    <th className="py-3.5 px-5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E2D0] text-sm">
                  {filteredCampaigns.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-[#74796D]">
                        No campaigns match your filters.
                      </td>
                    </tr>
                  ) : (
                    filteredCampaigns.map(cmp => {
                      const progTitle = cmp.programmeId ? programmeById.get(cmp.programmeId) : null;
                      const metrics = computeAccurateDeliveryMetrics({
                        recipientCount: cmp.recipientCount,
                        deliveredCount: cmp.deliveredCount,
                        failedCount: cmp.failedCount,
                        rejectedCount: cmp.rejectedCount,
                        status: cmp.status,
                      });
                      return (
                        <tr key={cmp.id} className="hover:bg-[#F8F5EB]/55 transition-colors">
                          <td className="py-3.5 px-5">
                            <p className="font-semibold text-[#292D25]">{cmp.name}</p>
                            <p className="text-xs text-[#74796D] tabular-nums">
                              {cmp.createdAt}
                              {cmp.createdByName ? ` · ${cmp.createdByName}` : ''}
                            </p>
                            {progTitle && (
                              <p className="text-[11px] text-[#536B43] inline-flex items-center gap-1 mt-0.5">
                                <CalendarDays className="w-3 h-3" /> {progTitle}
                              </p>
                            )}
                            {cmp.failureReason && (
                              <p className="text-[11px] text-red-700 mt-0.5 truncate max-w-xs">
                                {cmp.failureReason}
                              </p>
                            )}
                          </td>
                          <td className="py-3.5 px-5 font-mono text-xs text-[#74796D]">
                            {cmp.senderId}
                            {cmp.channel && (
                              <span className="block text-[10px] uppercase text-[#879779]">
                                {cmp.channel}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-5 text-[#292D25] tabular-nums">
                            {cmp.recipientCount.toLocaleString()}
                          </td>
                          <td className="py-3.5 px-5 text-xs tabular-nums">
                            {metrics.deliveryRate !== null ? (
                              <div>
                                <span className="font-bold text-[#3F5135]">{metrics.deliveryRate}%</span>
                                <span className="block text-[11px] text-[#74796D]">
                                  {cmp.deliveredCount} del · {metrics.negativeCount} fail/rej · {metrics.pendingCount} pending
                                </span>
                              </div>
                            ) : (
                              <span className="font-semibold text-amber-800">
                                {cmp.status === 'rejected' || cmp.status === 'failed'
                                  ? 'Not Delivered'
                                  : 'Pending delivery confirmation'}
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-5">{renderStatusText(cmp.status)}</td>
                          <td className="py-3.5 px-5 text-right">
                            <button
                              type="button"
                              onClick={() => openCampaignDetails(cmp)}
                              className="px-3 py-1.5 rounded-lg bg-[#F8F5EB] hover:bg-[#3F5135] hover:text-white border border-[#E9E2D0] text-[#292D25] text-xs font-semibold transition-colors"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Campaign Details & Recipient Status Modal */}
      {selectedCampaign && (() => {
        const modalMetrics = computeAccurateDeliveryMetrics({
          recipientCount: selectedCampaign.recipientCount,
          deliveredCount: selectedCampaign.deliveredCount,
          failedCount: selectedCampaign.failedCount,
          rejectedCount: selectedCampaign.rejectedCount,
          status: selectedCampaign.status,
        });
        return (
          <div className="fixed inset-0 z-50 bg-[#292D25]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-[#FFFDF6] rounded-2xl max-w-2xl w-full p-6 sm:p-8 space-y-6 shadow-2xl relative border border-[#E9E2D0] my-8">
              <button
                type="button"
                aria-label="Close campaign details"
                onClick={() => setSelectedCampaign(null)}
                className="absolute right-5 top-5 p-2 rounded-lg text-[#74796D] hover:bg-[#F8F5EB]"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="space-y-1 pr-8">
                <p className="text-xs font-semibold text-[#536B43] uppercase tracking-wider">
                  Campaign Accountability Record
                </p>
                <h3 className="text-xl font-bold text-[#292D25]">{selectedCampaign.name}</h3>
                <p className="text-xs text-[#74796D] font-mono">
                  Created: {selectedCampaign.createdAt}
                  {selectedCampaign.createdByName ? ` · By ${selectedCampaign.createdByName}` : ''}
                </p>
                {selectedCampaign.statusUpdatedAt && (
                  <p className="text-xs text-[#74796D] font-mono">
                    Last Status Update: {selectedCampaign.statusUpdatedAt.replace('T', ' ').slice(0, 19)} UTC
                  </p>
                )}
                {selectedCampaign.providerMessageId && (
                  <p className="text-xs text-[#536B43] font-mono">
                    Termii Reference: {selectedCampaign.providerMessageId}
                  </p>
                )}
              </div>

              {selectedCampaign.failureReason && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Provider / Delivery Note</p>
                    <p>{selectedCampaign.failureReason}</p>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 tabular-nums">
                <div className="p-3.5 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
                  <p className="text-[11px] text-[#74796D] font-medium">Submitted</p>
                  <p className="text-xl font-bold text-[#292D25] mt-1">
                    {selectedCampaign.recipientCount.toLocaleString()}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
                  <p className="text-[11px] text-[#74796D] font-medium">Delivered</p>
                  <p className="text-xl font-bold text-[#3F5135] mt-1">
                    {selectedCampaign.deliveredCount.toLocaleString()}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
                  <p className="text-[11px] text-[#74796D] font-medium">Failed</p>
                  <p className="text-xl font-bold text-red-700 mt-1">
                    {selectedCampaign.failedCount.toLocaleString()}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
                  <p className="text-[11px] text-[#74796D] font-medium">Rejected</p>
                  <p className="text-xl font-bold text-red-700 mt-1">
                    {(selectedCampaign.rejectedCount || 0).toLocaleString()}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
                  <p className="text-[11px] text-[#74796D] font-medium">Pending DLR</p>
                  <p className="text-xl font-bold text-amber-800 mt-1">
                    {modalMetrics.pendingCount.toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#74796D] px-1">
                <span>
                  Campaign Status: <strong className="text-[#292D25]">{resolveCampaignStatusLabel(selectedCampaign.status)}</strong>
                </span>
                {selectedCampaign.deliveredAt && (
                  <span className="font-mono">Delivered at: {selectedCampaign.deliveredAt.replace('T', ' ').slice(0, 19)}</span>
                )}
                {selectedCampaign.failedAt && (
                  <span className="font-mono text-red-700">Failed at: {selectedCampaign.failedAt.replace('T', ' ').slice(0, 19)}</span>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#74796D] uppercase tracking-wider">
                  Message Content
                </p>
                <div className="p-4 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0] text-sm text-[#292D25] leading-relaxed whitespace-pre-wrap">
                  {selectedCampaign.message}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#74796D] uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-[#3F5135]" /> Individual Recipient Statuses
                </p>
                {recipientsLoading ? (
                  <p className="text-xs text-[#74796D] py-4">Loading recipient delivery records...</p>
                ) : recipients.length === 0 ? (
                  <p className="text-xs text-[#74796D] p-3.5 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0]">
                    No per-recipient breakdown rows stored for this campaign yet (or campaign predates per-recipient logging).
                  </p>
                ) : (
                  <div className="max-h-56 overflow-y-auto rounded-xl border border-[#E9E2D0] divide-y divide-[#E9E2D0] bg-[#FFFDF6] text-xs">
                    {recipients.map(r => (
                      <div key={r.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#292D25] truncate">
                            {r.recipientName || r.phone}
                          </p>
                          <p className="font-mono text-[11px] text-[#74796D]">
                            {r.phone}
                            {r.providerMessageId ? ` · Ref: ${r.providerMessageId}` : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`font-semibold ${
                              r.deliveryStatus === 'delivered'
                                ? 'text-[#3F5135]'
                                : r.deliveryStatus === 'failed' || r.deliveryStatus === 'rejected'
                                  ? 'text-red-700'
                                  : 'text-amber-800'
                            }`}
                          >
                            {resolveRecipientStatusLabel(r.deliveryStatus)}
                          </span>
                          {(r.failureReason || r.statusDetail) && (
                            <p className="text-[10px] text-[#74796D] max-w-52 truncate">
                              {r.failureReason || r.statusDetail}
                            </p>
                          )}
                          {(r.dlrReceivedAt || r.deliveredAt || r.failedAt || r.rejectedAt) && (
                            <p className="text-[10px] font-mono text-[#74796D]">
                              {(r.deliveredAt || r.failedAt || r.rejectedAt || r.dlrReceivedAt || '').replace('T', ' ').slice(0, 16)}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSelectedCampaign(null)}
                  className="px-6 py-2.5 rounded-xl bg-[#3F5135] text-white font-semibold text-sm hover:bg-[#536B43]"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
