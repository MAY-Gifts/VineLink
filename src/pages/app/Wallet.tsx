import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Wallet as WalletIcon,
  Landmark,
  Copy,
  Check,
  RefreshCw,
  Send,
  Download,
  Search,
  CheckCircle2,
  AlertCircle,
  Clock,
  XCircle,
  ArrowUpRight,
  History,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  OFFICIAL_RECHARGE_ACCOUNT,
  WalletHistoryStatusFilter,
  buildTermiiHistoryCsv,
  filterTermiiHistory,
} from '../../utils/wallet';

export const Wallet: React.FC = () => {
  const {
    smsBalance,
    balanceCurrency,
    balanceLoading,
    balanceError,
    retryBalance,
    termiiHistory,
    historyLoading,
    historyError,
    refreshHistory,
    logRechargeNotice,
    auditLogs,
  } = useApp();

  const [copiedField, setCopiedField] = useState<'accountNumber' | 'accountName' | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<WalletHistoryStatusFilter>('all');

  // Optional bank transfer notice form for church financial accountability
  const [transferAmount, setTransferAmount] = useState('');
  const [transferRef, setTransferRef] = useState('');
  const [transferNotes, setTransferNotes] = useState('');
  const [loggingTransfer, setLoggingTransfer] = useState(false);
  const [transferFeedback, setTransferFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const currency = balanceCurrency || 'NGN';

  const handleCopy = async (field: 'accountNumber' | 'accountName', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(prev => (prev === field ? null : prev)), 2200);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  const handleRefreshAll = async () => {
    await Promise.all([retryBalance(), refreshHistory()]);
  };

  const filteredHistory = useMemo(
    () => filterTermiiHistory(termiiHistory, { search: searchTerm, statusFilter }),
    [termiiHistory, searchTerm, statusFilter]
  );

  const historyStats = useMemo(() => {
    let totalSpent = 0;
    let delivered = 0;
    let failed = 0;
    for (const item of termiiHistory) {
      totalSpent += Number.isFinite(item.amount) ? item.amount : 0;
      if (item.normalizedStatus === 'delivered') delivered += 1;
      else if (item.normalizedStatus === 'failed' || item.normalizedStatus === 'rejected') failed += 1;
    }
    return {
      totalCount: termiiHistory.length,
      totalSpent,
      delivered,
      failed,
    };
  }, [termiiHistory]);

  const rechargeNotices = useMemo(
    () => auditLogs.filter(log => log.action === 'wallet_recharge_transfer_logged').slice(0, 5),
    [auditLogs]
  );

  const handleExportCsv = () => {
    if (filteredHistory.length === 0) return;
    const csv = buildTermiiHistoryCsv(filteredHistory, currency);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.setAttribute('download', `vinelink-termii-history-${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleLogTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setTransferFeedback(null);
    const numericAmount = Number(transferAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setTransferFeedback({ type: 'error', text: 'Enter the transfer amount in Naira.' });
      return;
    }

    setLoggingTransfer(true);
    const res = await logRechargeNotice({
      amount: numericAmount,
      reference: transferRef,
      notes: transferNotes,
    });
    setLoggingTransfer(false);

    if (!res.success) {
      setTransferFeedback({ type: 'error', text: res.error || 'Unable to log transfer notice.' });
      return;
    }

    setTransferFeedback({
      type: 'success',
      text: 'Transfer note logged and live Termii wallet balance refreshed. Bank transfers usually reflect within 1–5 minutes.',
    });
    setTransferAmount('');
    setTransferRef('');
    setTransferNotes('');
  };

  const renderStatusBadge = (
    status: string,
    normalizedStatus: 'delivered' | 'failed' | 'rejected' | 'pending' | 'unknown'
  ) => {
    if (normalizedStatus === 'delivered') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
          <CheckCircle2 className="w-3.5 h-3.5" /> {status || 'Delivered'}
        </span>
      );
    }
    if (normalizedStatus === 'failed' || normalizedStatus === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-semibold">
          <XCircle className="w-3.5 h-3.5" /> {status || 'Failed'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold">
        <Clock className="w-3.5 h-3.5" /> {status || 'Pending'}
      </span>
    );
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#292D25]">SMS Wallet &amp; Transaction History</h2>
          <p className="text-sm text-[#74796D]">
            Monitor your live Termii credit balance, recharge via official Wema Bank transfer, and review gateway transaction records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={balanceLoading || historyLoading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFFDF6] hover:bg-[#F8F5EB] border border-[#E9E2D0] text-sm font-semibold text-[#292D25] transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-4 h-4 text-[#3F5135] ${(balanceLoading || historyLoading) ? 'animate-spin' : ''}`} />
            Refresh Wallet
          </button>
          <Link
            to="/app/send"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            <Send className="w-4 h-4" /> Compose SMS
          </Link>
        </div>
      </div>

      {/* Top Grid: Balance Overview + Official Bank Recharge Due Process */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Live Balance & Termii Usage Summary */}
        <div className="lg:col-span-5 space-y-6">
          <div className="p-6 sm:p-8 rounded-2xl bg-[#3F5135] text-white border border-[#536B43] space-y-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-widest text-[#DCE4D3]/85 flex items-center gap-2">
                <WalletIcon className="w-4 h-4 text-[#DCE4D3] shrink-0" /> Available SMS Credit
              </span>
              <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[#536B43] text-[#DCE4D3] whitespace-nowrap shrink-0">
                {balanceLoading ? 'Checking...' : smsBalance !== null ? 'Termii Connected' : 'Check Gateway'}
              </span>
            </div>

            <div className="space-y-1 tabular-nums">
              {smsBalance !== null ? (
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-extrabold tracking-tight text-white">
                    {smsBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                  <span className="text-sm font-semibold text-[#DCE4D3]">{currency}</span>
                </div>
              ) : (
                <p className="text-base font-semibold text-[#DCE4D3]">
                  {balanceError || 'Balance unavailable'}
                </p>
              )}
              <p className="text-xs text-[#DCE4D3]/75">
                Live wallet balance retrieved directly from Termii SMS gateway.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-[#536B43]">
              <div className="p-3 rounded-xl bg-[#292D25]/45 border border-[#536B43]/60">
                <p className="text-[11px] font-medium text-[#DCE4D3]/75">Records</p>
                <p className="text-lg font-bold text-white tabular-nums mt-0.5">
                  {historyStats.totalCount.toLocaleString()}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#292D25]/45 border border-[#536B43]/60">
                <p className="text-[11px] font-medium text-[#DCE4D3]/75">Delivered</p>
                <p className="text-lg font-bold text-emerald-300 tabular-nums mt-0.5">
                  {historyStats.delivered.toLocaleString()}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#292D25]/45 border border-[#536B43]/60">
                <p className="text-[11px] font-medium text-[#DCE4D3]/75">Total Billed</p>
                <p className="text-lg font-bold text-white tabular-nums mt-0.5">
                  {historyStats.totalSpent.toLocaleString()}
                </p>
              </div>
            </div>
          </div>

          {/* Optional Transfer Confirmation Log */}
          <div className="p-6 rounded-2xl bg-[#FFFDF6] border border-[#E9E2D0] space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#292D25]">Log Bank Transfer &amp; Verify</h3>
              <p className="text-xs text-[#74796D] mt-0.5">
                Record a completed transfer reference for church audit accountability and refresh your live Termii balance.
              </p>
            </div>

            {transferFeedback && (
              <div
                className={`p-3.5 rounded-xl text-xs flex items-start gap-2.5 border ${
                  transferFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {transferFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                )}
                <span>{transferFeedback.text}</span>
              </div>
            )}

            <form onSubmit={handleLogTransfer} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="wallet-transfer-amount" className="block text-xs font-semibold text-[#292D25] mb-1">
                    Amount Sent ({currency})
                  </label>
                  <input
                    id="wallet-transfer-amount"
                    type="number"
                    min="100"
                    step="any"
                    required
                    value={transferAmount}
                    onChange={e => setTransferAmount(e.target.value)}
                    placeholder="e.g. 10000"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25] focus:border-[#3F5135] outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="wallet-transfer-ref" className="block text-xs font-semibold text-[#292D25] mb-1">
                    Bank Reference (Optional)
                  </label>
                  <input
                    id="wallet-transfer-ref"
                    type="text"
                    value={transferRef}
                    onChange={e => setTransferRef(e.target.value)}
                    placeholder="e.g. NIP-902184"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25] focus:border-[#3F5135] outline-none"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="wallet-transfer-notes" className="block text-xs font-semibold text-[#292D25] mb-1">
                  Remarks (Optional)
                </label>
                <input
                  id="wallet-transfer-notes"
                  type="text"
                  value={transferNotes}
                  onChange={e => setTransferNotes(e.target.value)}
                  placeholder="e.g. Monthly assembly SMS top-up"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25] focus:border-[#3F5135] outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loggingTransfer}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white text-sm font-semibold transition-colors disabled:opacity-50"
              >
                {loggingTransfer ? 'Checking & Logging...' : 'Log Transfer & Check Balance'}
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>

        {/* Right: Official Wallet Recharge Due Process */}
        <div className="lg:col-span-7 p-6 sm:p-8 rounded-2xl bg-[#FFFDF6] border border-[#E9E2D0] space-y-6 flex flex-col justify-between">
          <div className="space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-[#E9E2D0] pb-4">
              <div className="space-y-1">
                <h3 className="text-lg font-bold text-[#292D25] flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-[#3F5135]" /> Recharge Wallet via Bank Transfer
                </h3>
                <p className="text-xs text-[#74796D]">
                  Transfer funds directly to RCCG True Vine Assembly&apos;s designated Termii settlement account below.
                </p>
              </div>
              <span className="text-xs font-semibold px-3 py-1 rounded-lg bg-[#DCE4D3]/70 text-[#3F5135] shrink-0">
                Official Account
              </span>
            </div>

            {/* Dedicated Bank Transfer Details Card */}
            <div className="p-5 sm:p-6 rounded-2xl bg-[#F8F5EB] border border-[#E9E2D0] space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#FFFDF6] border border-[#E9E2D0]">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#74796D]">
                    Bank Name
                  </p>
                  <p className="text-base font-bold text-[#292D25] mt-1">
                    {OFFICIAL_RECHARGE_ACCOUNT.bankName}
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-[#FFFDF6] border border-[#E9E2D0] flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#74796D]">
                      Account Number
                    </p>
                    <p className="text-lg font-extrabold font-mono text-[#292D25] tracking-wider mt-0.5 tabular-nums">
                      {OFFICIAL_RECHARGE_ACCOUNT.accountNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Copy account number"
                    onClick={() => handleCopy('accountNumber', OFFICIAL_RECHARGE_ACCOUNT.accountNumber)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3F5135] hover:bg-[#536B43] text-white text-xs font-semibold transition-colors shrink-0"
                  >
                    {copiedField === 'accountNumber' ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#FFFDF6] border border-[#E9E2D0] flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#74796D]">
                    Account Name
                  </p>
                  <p className="text-base font-bold text-[#292D25] mt-0.5">
                    {OFFICIAL_RECHARGE_ACCOUNT.accountName}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Copy account name"
                  onClick={() => handleCopy('accountName', OFFICIAL_RECHARGE_ACCOUNT.accountName)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E9E2D0] hover:bg-[#F8F5EB] text-[#292D25] text-xs font-semibold transition-colors shrink-0"
                >
                  {copiedField === 'accountName' ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#74796D]" /> Copy
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Step-by-step Due Process */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#292D25]">
                Wallet Top-Up Due Process
              </h4>
              <ol className="space-y-2.5 text-sm text-[#292D25]">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#3F5135] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span className="text-[#74796D]">
                    Send the approved church SMS budget via bank transfer to <strong className="text-[#292D25]">Wema Bank</strong> account <strong className="font-mono text-[#292D25]">6831631042</strong> (<strong className="text-[#292D25]">MFY / Termii Inc-OGH</strong>).
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#3F5135] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span className="text-[#74796D]">
                    Confirm the beneficiary name shows <strong className="text-[#292D25]">MFY / Termii Inc-OGH</strong> in your banking app before completing the transfer.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-full bg-[#3F5135] text-white text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span className="text-[#74796D]">
                    Once transferred, Termii credits the gateway automatically. Log the transfer reference on the left or click <strong className="text-[#292D25]">Refresh Wallet</strong> to view the updated balance.
                  </span>
                </li>
              </ol>
            </div>
          </div>

          {rechargeNotices.length > 0 ? (
            <div className="pt-4 border-t border-[#E9E2D0] space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#74796D] flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" /> Recent Logged Transfer Notices
              </p>
              <div className="space-y-1.5">
                {rechargeNotices.map(log => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between text-xs px-3 py-2 rounded-lg bg-[#F8F5EB] border border-[#E9E2D0]"
                  >
                    <span className="text-[#292D25] font-medium truncate pr-2">
                      {log.description || 'Logged Wema Bank wallet transfer'}
                    </span>
                    <span className="text-[#74796D] shrink-0 tabular-nums">{log.createdAt}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="pt-4 border-t border-[#E9E2D0] text-xs text-[#74796D] leading-relaxed">
              Settlements via Wema Bank virtual account <span className="font-mono font-semibold text-[#292D25]">6831631042</span> reflect automatically in your Termii SMS balance once cleared.
            </div>
          )}
        </div>
      </div>

      {/* Termii Transaction History Table */}
      <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] overflow-hidden">
        <div className="p-6 border-b border-[#E9E2D0] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-[#292D25]">Termii Gateway Transaction History</h3>
            <p className="text-xs text-[#74796D]">
              Live SMS dispatch charges, recipients, and delivery statuses pulled directly from Termii.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#74796D] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search transaction history"
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                placeholder="Search phone, sender, message..."
                className="pl-9 pr-3.5 py-2 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-xs text-[#292D25] focus:border-[#3F5135] outline-none w-56"
              />
            </div>

            <select
              aria-label="Filter transactions by status"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as WalletHistoryStatusFilter)}
              className="px-3 py-2 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-xs font-semibold text-[#292D25] focus:border-[#3F5135] outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="delivered">Delivered</option>
              <option value="pending">Pending / Sent</option>
              <option value="failed">Failed / Rejected</option>
            </select>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredHistory.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E9E2D0] hover:bg-[#F8F5EB] text-xs font-semibold text-[#292D25] transition-colors disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-[#3F5135]" /> Export CSV
            </button>
          </div>
        </div>

        {historyError && (
          <div className="m-6 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Unable to load Termii history</p>
              <p className="text-xs mt-0.5">{historyError}</p>
            </div>
          </div>
        )}

        {historyLoading ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-8 h-8 border-4 border-[#3F5135] border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm text-[#74796D]">Fetching transaction records from Termii...</p>
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-sm font-semibold text-[#292D25]">No gateway transactions found</p>
            <p className="text-xs text-[#74796D]">
              {termiiHistory.length === 0
                ? 'Sent SMS charges and delivery records from Termii will appear here once messages are dispatched.'
                : 'No records match your current search or status filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E9E2D0] bg-[#F8F5EB]/70 text-[11px] font-bold uppercase tracking-wider text-[#74796D]">
                  <th className="py-3.5 px-5">Date &amp; Time</th>
                  <th className="py-3.5 px-5">Sender</th>
                  <th className="py-3.5 px-5">Recipient</th>
                  <th className="py-3.5 px-5">Message</th>
                  <th className="py-3.5 px-5">Route</th>
                  <th className="py-3.5 px-5 text-right">Charge ({currency})</th>
                  <th className="py-3.5 px-5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E2D0] text-sm">
                {filteredHistory.map(tx => (
                  <tr key={tx.id} className="hover:bg-[#F8F5EB]/50 transition-colors">
                    <td className="py-3.5 px-5 text-xs text-[#74796D] whitespace-nowrap tabular-nums">
                      {tx.createdAt || '—'}
                    </td>
                    <td className="py-3.5 px-5 text-xs font-mono font-semibold text-[#292D25] whitespace-nowrap">
                      {tx.sender || '—'}
                    </td>
                    <td className="py-3.5 px-5 text-xs font-mono text-[#292D25] whitespace-nowrap tabular-nums">
                      {tx.receiver || '—'}
                    </td>
                    <td className="py-3.5 px-5 text-xs text-[#292D25] max-w-xs truncate" title={tx.message}>
                      {tx.message || '—'}
                    </td>
                    <td className="py-3.5 px-5 text-xs text-[#74796D] uppercase whitespace-nowrap">
                      {tx.channel || 'generic'}
                    </td>
                    <td className="py-3.5 px-5 text-xs font-semibold text-[#292D25] text-right whitespace-nowrap tabular-nums">
                      -{tx.amount.toFixed(2)}
                    </td>
                    <td className="py-3.5 px-5 whitespace-nowrap">
                      {renderStatusBadge(tx.status, tx.normalizedStatus)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
