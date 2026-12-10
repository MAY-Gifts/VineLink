import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Download,
  FileText,
  Users,
  Megaphone,
  CalendarDays,
  History,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useAuth } from '../../context/AuthContext';
import {
  buildReportCsvContent,
  buildReportDataset,
  generateVineLinkPdfReport,
  ReportType,
} from '../../utils/pdfReports';

export const Reports: React.FC = () => {
  const { isSuperAdmin } = useAuth();
  const {
    contacts,
    campaigns,
    programmes,
    auditLogs,
    churchSettings,
    reportingPreferences,
    logAuditEvent,
  } = useApp();
  const navigate = useNavigate();

  const [reportType, setReportType] = useState<ReportType>('delivery');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [selectedCampaignId, setSelectedCampaignId] = useState('all');

  const reportTabs = useMemo(() => {
    const base: Array<{ id: ReportType; label: string; icon: React.ComponentType<{ className?: string }> }> = [
      { id: 'delivery', label: 'SMS Delivery', icon: BarChart3 },
      { id: 'campaigns', label: 'Campaign Activity', icon: Megaphone },
      { id: 'contacts', label: 'Contact Directory', icon: Users },
      { id: 'programmes', label: 'Programmes', icon: CalendarDays },
    ];
    if (isSuperAdmin) {
      base.push({ id: 'audit', label: 'Administrative Activity', icon: History });
    }
    return base;
  }, [isSuperAdmin]);

  const effectiveType: ReportType =
    reportType === 'audit' && !isSuperAdmin ? 'delivery' : reportType;

  const dataset = useMemo(
    () =>
      buildReportDataset({
        type: effectiveType,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        selectedCampaignId,
        isSuperAdmin,
        contacts,
        campaigns,
        programmes,
        auditLogs,
      }),
    [
      effectiveType,
      fromDate,
      toDate,
      selectedCampaignId,
      isSuperAdmin,
      contacts,
      campaigns,
      programmes,
      auditLogs,
    ]
  );

  const applyDefaultPeriodPreset = () => {
    const days = reportingPreferences?.defaultPeriodDays || 30;
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - days);
    setFromDate(start.toISOString().slice(0, 10));
    setToDate(end.toISOString().slice(0, 10));
  };

  const clearPeriodFilters = () => {
    setFromDate('');
    setToDate('');
    setSelectedCampaignId('all');
  };

  const handleExportCsv = async () => {
    if (dataset.rows.length === 0) return;
    const csvContent = buildReportCsvContent(dataset);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `${dataset.filePrefix}-${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    await logAuditEvent(
      'report_exported',
      'report',
      effectiveType,
      {
        format: 'csv',
        report_title: dataset.title,
        period: dataset.periodLabel,
        record_count: dataset.rows.length,
      },
      `Exported ${dataset.title} (CSV, ${dataset.rows.length} rows)`
    );
  };

  const handleExportPdf = async () => {
    generateVineLinkPdfReport(dataset, {
      churchName: churchSettings?.churchName || 'RCCG True Vine Assembly',
      includeChurchHeader: reportingPreferences?.includeChurchHeader !== false,
    });

    await logAuditEvent(
      'report_exported',
      'report',
      effectiveType,
      {
        format: 'pdf',
        report_title: dataset.title,
        period: dataset.periodLabel,
        record_count: dataset.rows.length,
      },
      `Exported ${dataset.title} (PDF, ${dataset.rows.length} rows)`
    );
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[#292D25]">Church Reports &amp; Exports</h2>
          <p className="text-sm text-[#74796D]">
            Generate formatted PDF and CSV reports for RCCG True Vine Assembly leadership and records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={dataset.rows.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFFDF6] hover:bg-[#F8F5EB] border border-[#E9E2D0] text-[#292D25] font-semibold text-sm transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#3F5135]" /> Export CSV
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3F5135] hover:bg-[#536B43] text-white font-semibold text-sm shadow-sm transition-colors whitespace-nowrap"
          >
            <FileText className="w-4 h-4 text-[#DCE4D3]" /> Export PDF
          </button>
        </div>
      </div>

      {/* Report Type Selector */}
      <div className="flex flex-wrap gap-2">
        {reportTabs.map(tab => {
          const Icon = tab.icon;
          const active = effectiveType === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setReportType(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                active
                  ? 'bg-[#3F5135] text-white border-[#3F5135]'
                  : 'bg-[#FFFDF6] text-[#292D25] border-[#E9E2D0] hover:bg-[#F8F5EB]'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="report-from-date" className="block text-xs font-semibold text-[#292D25] mb-1">
              From Date
            </label>
            <input
              id="report-from-date"
              type="date"
              value={fromDate}
              onChange={e => setFromDate(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25]"
            />
          </div>
          <div>
            <label htmlFor="report-to-date" className="block text-xs font-semibold text-[#292D25] mb-1">
              To Date
            </label>
            <input
              id="report-to-date"
              type="date"
              value={toDate}
              onChange={e => setToDate(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] text-sm text-[#292D25]"
            />
          </div>
          {(effectiveType === 'delivery' || effectiveType === 'campaigns') ? (
            <div>
              <label htmlFor="report-campaign-select" className="block text-xs font-semibold text-[#292D25] mb-1">
                Campaign Filter
              </label>
              <select
                id="report-campaign-select"
                value={selectedCampaignId}
                onChange={e => setSelectedCampaignId(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] text-sm text-[#292D25]"
              >
                <option value="all">All Campaigns ({campaigns.length})</option>
                {campaigns.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={applyDefaultPeriodPreset}
                className="px-3.5 py-2 rounded-xl border border-[#E9E2D0] bg-[#F8F5EB] hover:bg-[#DCE4D3]/50 text-xs font-semibold text-[#3F5135]"
              >
                Last {reportingPreferences?.defaultPeriodDays || 30} Days
              </button>
              <button
                type="button"
                onClick={clearPeriodFilters}
                className="px-3.5 py-2 rounded-xl border border-[#E9E2D0] bg-[#FFFDF6] hover:bg-[#F8F5EB] text-xs font-semibold text-[#74796D]"
              >
                All Dates
              </button>
            </div>
          )}
        </div>

        {(effectiveType === 'delivery' || effectiveType === 'campaigns') && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={applyDefaultPeriodPreset}
              className="px-3 py-1.5 rounded-lg border border-[#E9E2D0] bg-[#F8F5EB] hover:bg-[#DCE4D3]/50 text-xs font-semibold text-[#3F5135]"
            >
              Preset: Last {reportingPreferences?.defaultPeriodDays || 30} Days
            </button>
            <button
              type="button"
              onClick={clearPeriodFilters}
              className="px-3 py-1.5 rounded-lg border border-[#E9E2D0] bg-[#FFFDF6] hover:bg-[#F8F5EB] text-xs font-semibold text-[#74796D]"
            >
              Show All Dates
            </button>
          </div>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
        {dataset.summaryMetrics.map(metric => (
          <div key={metric.label} className="p-5 rounded-2xl bg-[#FFFDF6] border border-[#E9E2D0] space-y-1.5">
            <span className="text-xs font-semibold text-[#74796D] uppercase tracking-wider">
              {metric.label}
            </span>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-[#292D25]">
              {metric.value}
            </h3>
          </div>
        ))}
      </div>

      {/* Breakdown Table */}
      <div className="bg-[#FFFDF6] rounded-2xl border border-[#E9E2D0] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-[#292D25]">{dataset.title}</h3>
            <p className="text-xs text-[#74796D]">
              Period: {dataset.periodLabel} · {dataset.rows.length} record(s)
            </p>
          </div>
        </div>

        {dataset.rows.length === 0 ? (
          <div className="py-12 text-center space-y-3 bg-[#F8F5EB]/60 rounded-xl border border-[#E9E2D0]">
            <BarChart3 className="w-8 h-8 text-[#3F5135] mx-auto" />
            <h4 className="text-base font-bold text-[#292D25]">No records in this reporting period</h4>
            <p className="text-xs text-[#74796D] max-w-sm mx-auto">
              Adjust your date filters or add church records to populate this report.
            </p>
            {effectiveType === 'delivery' && (
              <button
                type="button"
                onClick={() => navigate('/app/send')}
                className="px-5 py-2.5 rounded-xl bg-[#3F5135] text-white font-semibold text-xs hover:bg-[#536B43]"
              >
                Compose SMS
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E9E2D0] text-xs font-semibold text-[#74796D] uppercase">
                  {dataset.headers.map(h => (
                    <th key={h} className="pb-3 pr-4 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E2D0] text-sm tabular-nums">
                {dataset.rows.map((row, rowIdx) => (
                  <tr key={rowIdx} className="hover:bg-[#F8F5EB]/50">
                    {row.map((cell, cellIdx) => (
                      <td
                        key={cellIdx}
                        className={`py-3.5 pr-4 ${
                          cellIdx === 0 ? 'font-semibold text-[#292D25]' : 'text-xs text-[#292D25]'
                        }`}
                      >
                        {cell}
                      </td>
                    ))}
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
