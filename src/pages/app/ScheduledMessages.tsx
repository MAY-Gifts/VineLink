import React, { useState } from 'react';
import {
  Clock,
  Calendar,
  Search,
  Filter,
  AlertCircle,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Send,
  Ban,
  Eye,
  ChevronRight,
  ShieldAlert,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ScheduledMessage, ScheduledMessageStatus } from '../../types';

export const ScheduledMessages: React.FC = () => {
  const { scheduledMessages, cancelScheduledMessage, retryScheduledMessage, refreshData } = useApp();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedMessage, setSelectedMessage] = useState<ScheduledMessage | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const filteredMessages = scheduledMessages.filter(msg => {
    const matchesSearch =
      msg.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      msg.messageBody.toLowerCase().includes(searchTerm.toLowerCase()) ||
      msg.senderId.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || msg.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const stats = {
    total: scheduledMessages.length,
    scheduled: scheduledMessages.filter(m => m.status === 'scheduled').length,
    processing: scheduledMessages.filter(m => m.status === 'processing').length,
    sent: scheduledMessages.filter(m => m.status === 'sent').length,
    partiallySent: scheduledMessages.filter(m => m.status === 'partially_sent').length,
    failed: scheduledMessages.filter(m => m.status === 'failed').length,
    cancelled: scheduledMessages.filter(m => m.status === 'cancelled').length,
  };

  const handleCancel = async (id: string) => {
    if (!window.confirm('Are you sure you want to cancel this scheduled message?')) return;
    setActionLoading(id);
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await cancelScheduledMessage(id);
    setActionLoading(null);
    if (res.success) {
      setSuccessMsg('Scheduled message successfully cancelled.');
      refreshData();
    } else {
      setErrorMsg(res.error || 'Failed to cancel scheduled message.');
    }
  };

  const handleRetry = async (id: string) => {
    setActionLoading(id);
    setErrorMsg(null);
    setSuccessMsg(null);
    const res = await retryScheduledMessage(id);
    setActionLoading(null);
    if (res.success) {
      setSuccessMsg('Message reset and rescheduled successfully.');
      refreshData();
    } else {
      setErrorMsg(res.error || 'Failed to retry scheduled message.');
    }
  };

  const getStatusBadge = (status: ScheduledMessageStatus) => {
    switch (status) {
      case 'scheduled':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3.5 h-3.5" /> Scheduled
          </span>
        );
      case 'processing':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Processing
          </span>
        );
      case 'sent':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#DCE4D3]/75 text-[#3F5135] border border-[#536B43]/30">
            <CheckCircle2 className="w-3.5 h-3.5" /> Sent
          </span>
        );
      case 'partially_sent':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-300">
            <AlertCircle className="w-3.5 h-3.5" /> Partially Sent
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
            <XCircle className="w-3.5 h-3.5" /> Failed
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-stone-100 text-stone-600 border border-stone-300">
            <Ban className="w-3.5 h-3.5" /> Cancelled
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-stone-100 text-stone-700 border border-stone-200">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#292D25] tracking-tight">Scheduled Messages</h1>
          <p className="text-sm text-[#74796D] mt-1">
            Manage future SMS campaigns scheduled for automatic background delivery in RCCG True Vine Assembly.
          </p>
        </div>
        <button
          onClick={() => refreshData()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFFDF6] hover:bg-[#E9E2D0]/60 text-[#292D25] text-sm font-semibold border border-[#E9E2D0] transition-colors self-start sm:self-auto"
        >
          <RefreshCw className="w-4 h-4 text-[#74796D]" /> Refresh List
        </button>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4">
        {[
          { label: 'Total Scheduled', count: stats.total, color: 'bg-stone-900 text-white' },
          { label: 'Pending', count: stats.scheduled, color: 'bg-amber-50 text-amber-800 border-amber-200' },
          { label: 'Processing', count: stats.processing, color: 'bg-blue-50 text-blue-800 border-blue-200' },
          { label: 'Sent', count: stats.sent, color: 'bg-[#3F5135] text-white' },
          { label: 'Partial', count: stats.partiallySent, color: 'bg-amber-100 text-amber-900 border-amber-300' },
          { label: 'Failed', count: stats.failed, color: 'bg-red-50 text-red-800 border-red-200' },
          { label: 'Cancelled', count: stats.cancelled, color: 'bg-stone-100 text-stone-700 border-stone-300' },
        ].map((s, idx) => (
          <div key={idx} className={`p-4 rounded-2xl border ${s.color} shadow-2xs space-y-1`}>
            <p className="text-xs font-medium uppercase tracking-wider opacity-80">{s.label}</p>
            <p className="text-2xl font-bold">{s.count}</p>
          </div>
        ))}
      </div>

      {/* Filters & Search */}
      <div className="bg-[#FFFDF6] border border-[#E9E2D0] rounded-2xl p-5 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#74796D]" />
          <input
            type="text"
            placeholder="Search scheduled messages..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0] text-sm text-[#292D25] focus:outline-none focus:border-[#3F5135]"
          />
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <Filter className="w-4 h-4 text-[#74796D] shrink-0" />
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value)}
            aria-label="Filter scheduled messages by status"
            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0] text-sm font-medium text-[#292D25] focus:outline-none focus:border-[#3F5135]"
          >
            <option value="all">All Statuses</option>
            <option value="scheduled">Scheduled (Pending)</option>
            <option value="processing">Processing</option>
            <option value="sent">Sent</option>
            <option value="partially_sent">Partially Sent</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Messages Table */}
      <div className="bg-[#FFFDF6] border border-[#E9E2D0] rounded-2xl shadow-2xs overflow-hidden">
        {filteredMessages.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#E9E2D0]/60 text-[#3F5135] flex items-center justify-center mx-auto">
              <Clock className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-[#292D25]">No scheduled messages found</h3>
            <p className="text-sm text-[#74796D] max-w-sm mx-auto">
              {scheduledMessages.length === 0
                ? 'You have not scheduled any future SMS campaigns yet. Choose "Schedule for Later" when composing a message.'
                : 'No scheduled messages match your current search or status filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E9E2D0] bg-[#F8F5EB]/60 text-xs font-semibold text-[#74796D] uppercase tracking-wider">
                  <th className="py-3.5 px-6">Title &amp; Preview</th>
                  <th className="py-3.5 px-4">Recipients</th>
                  <th className="py-3.5 px-4">Scheduled For</th>
                  <th className="py-3.5 px-4">Sender ID</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E2D0]/70 text-sm text-[#292D25]">
                {filteredMessages.map(msg => (
                  <tr key={msg.id} className="hover:bg-[#F8F5EB]/40 transition-colors">
                    <td className="py-4 px-6 max-w-xs">
                      <p className="font-bold text-[#292D25] truncate">{msg.title}</p>
                      <p className="text-xs text-[#74796D] truncate mt-0.5">{msg.messageBody}</p>
                    </td>
                    <td className="py-4 px-4 font-medium whitespace-nowrap">{msg.recipientCount} contacts</td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <div className="text-xs font-semibold text-[#292D25]">
                        {new Date(msg.scheduledAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </div>
                      <div className="text-[11px] text-[#74796D]">
                        {new Date(msg.scheduledAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ({msg.timezone})
                      </div>
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className="font-mono text-xs px-2 py-1 rounded bg-[#E9E2D0]/50 text-[#3F5135] font-semibold">
                        {msg.senderId}
                      </span>
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">{getStatusBadge(msg.status)}</td>
                    <td className="py-4 px-6 text-right whitespace-nowrap space-x-2">
                      <button
                        onClick={() => setSelectedMessage(msg)}
                        title="View details"
                        className="p-2 rounded-lg bg-[#F8F5EB] hover:bg-[#E9E2D0] text-[#292D25] transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {msg.status === 'scheduled' && (
                        <button
                          onClick={() => handleCancel(msg.id)}
                          disabled={actionLoading === msg.id}
                          title="Cancel schedule"
                          className="p-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 transition-colors disabled:opacity-50"
                        >
                          <Ban className="w-4 h-4" />
                        </button>
                      )}
                      {(msg.status === 'failed' || msg.status === 'partially_sent') && (
                        <button
                          onClick={() => handleRetry(msg.id)}
                          disabled={actionLoading === msg.id}
                          title="Retry failed message"
                          className="p-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-600 transition-colors disabled:opacity-50"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Details Modal */}
      {selectedMessage && (
        <div className="fixed inset-0 z-50 bg-[#292D25]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FFFDF6] border border-[#E9E2D0] rounded-2xl max-w-xl w-full p-6 sm:p-8 space-y-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-[#E9E2D0]">
              <div>
                <h3 className="text-xl font-bold text-[#292D25]">{selectedMessage.title}</h3>
                <p className="text-xs text-[#74796D]">Scheduled Message Details &amp; Recipients</p>
              </div>
              <button
                onClick={() => setSelectedMessage(null)}
                className="p-2 rounded-lg hover:bg-[#E9E2D0]/50 text-[#292D25]"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-4 bg-[#F8F5EB] p-4 rounded-xl border border-[#E9E2D0]">
                <div>
                  <p className="text-xs text-[#74796D] font-medium uppercase">Status</p>
                  <div className="mt-1">{getStatusBadge(selectedMessage.status)}</div>
                </div>
                <div>
                  <p className="text-xs text-[#74796D] font-medium uppercase">Scheduled For</p>
                  <p className="font-semibold text-[#292D25] mt-1">
                    {new Date(selectedMessage.scheduledAt).toLocaleString()} ({selectedMessage.timezone})
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#74796D] font-medium uppercase">Sender ID</p>
                  <p className="font-mono font-semibold text-[#292D25] mt-1">{selectedMessage.senderId}</p>
                </div>
                <div>
                  <p className="text-xs text-[#74796D] font-medium uppercase">Recipients Count</p>
                  <p className="font-semibold text-[#292D25] mt-1">{selectedMessage.recipientCount} contacts</p>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#74796D] uppercase mb-1.5">Message Content</p>
                <div className="p-4 rounded-xl bg-[#F8F5EB] border border-[#E9E2D0] text-[#292D25] whitespace-pre-wrap leading-relaxed">
                  {selectedMessage.messageBody}
                </div>
              </div>

              {selectedMessage.lastError && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 space-y-1">
                  <p className="text-xs font-bold uppercase">Execution Error</p>
                  <p className="text-xs">{selectedMessage.lastError}</p>
                </div>
              )}

              {selectedMessage.recipients && selectedMessage.recipients.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-[#74796D] uppercase mb-2">Recipients List</p>
                  <div className="max-h-48 overflow-y-auto border border-[#E9E2D0] rounded-xl divide-y divide-[#E9E2D0]">
                    {selectedMessage.recipients.map((rec, idx) => (
                      <div key={idx} className="p-3 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-semibold text-[#292D25]">{rec.recipientName || 'Member Contact'}</p>
                          <p className="text-[#74796D] font-mono">{rec.phone}</p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            rec.status === 'delivered' || rec.status === 'submitted'
                              ? 'bg-emerald-50 text-emerald-700'
                              : rec.status === 'failed'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {rec.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-[#E9E2D0] flex justify-end">
              <button
                onClick={() => setSelectedMessage(null)}
                className="px-5 py-2.5 rounded-xl bg-[#3F5135] text-white text-sm font-semibold hover:bg-[#536B43] transition-colors"
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
