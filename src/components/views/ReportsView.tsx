'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Download, FileSpreadsheet, FileText, Mail, RefreshCw } from 'lucide-react';
import { apiFetch, API_BASE } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { t } from '@/lib/i18n';
import { CompliancePositionPanel } from '@/components/views/CompliancePositionPanel';

export function ReportsView() {
  const { lang, activeRole } = usePortal();
  const [reportTab, setReportTab] = useState<'POSITION' | 'ARCHIVE'>('POSITION');
  const [jobs, setJobs] = useState<any[]>([]);
  const [schedules, setSchedules] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [reportType, setReportType] = useState<
    'BRANCH_STATEMENT' | 'AUDITOR_OBSERVATIONS' | 'SCORE_TRENDS' | 'RO_QUALITY'
  >('BRANCH_STATEMENT');
  const [format, setFormat] = useState<'PDF' | 'XLSX'>('PDF');
  const [branchId, setBranchId] = useState('');
  const [asOf, setAsOf] = useState('');
  const [processImmediately, setProcessImmediately] = useState(true);

  const [schedName, setSchedName] = useState('');
  const [schedEmail, setSchedEmail] = useState('meenakshi.iyer@demobank.in');
  const [schedFreq, setSchedFreq] = useState<'DAILY' | 'WEEKLY' | 'MONTHLY'>('WEEKLY');
  const [msg, setMsg] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [repRes, brRes] = await Promise.all([
        apiFetch<any>('/api/admin/reports'),
        apiFetch<any>('/api/admin/branches'),
      ]);
      setJobs(repRes.jobs || []);
      setSchedules(repRes.schedules || []);
      setBranches(brRes.branches || []);
      if (brRes.branches?.length > 0 && !branchId) {
        setBranchId(brRes.branches[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    loadAll();
  }, [loadAll, activeRole]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    const res = await apiFetch<{ job: any }>('/api/admin/reports', {
      method: 'POST',
      body: JSON.stringify({
        reportType,
        format,
        params: {
          branchId: reportType === 'BRANCH_STATEMENT' ? branchId : undefined,
          asOf: asOf ? new Date(`${asOf}T23:59:59Z`).toISOString() : undefined,
        },
        processImmediately,
      }),
    });
    setMsg(`Report job ${res.job.status} (${res.job.report_type} • ${res.job.format})`);
    await loadAll();
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/reports/schedules', {
      method: 'POST',
      body: JSON.stringify({
        name: schedName || `${reportType} (${schedFreq})`,
        reportType,
        format,
        frequency: schedFreq,
        recipientEmails: [schedEmail],
        params: { branchId },
      }),
    });
    setSchedName('');
    setMsg('Scheduled recurring email report created.');
    await loadAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setReportTab('POSITION')}
          className={`px-4 py-2 rounded-xl text-xs font-bold border transition ${
            reportTab === 'POSITION'
              ? 'bg-blue-700 text-white border-blue-700'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          {lang === 'hi' ? 'अनुपालन स्थिति ड्रिल-डाउन रिपोर्ट' : 'Compliance Position Drill-Down Report'}
        </button>
        <button
          type="button"
          onClick={() => setReportTab('ARCHIVE')}
          className={`px-4 py-2 rounded-xl text-xs font-bold border transition ${
            reportTab === 'ARCHIVE'
              ? 'bg-blue-700 text-white border-blue-700'
              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          {lang === 'hi' ? 'स्टेटमेंट, पीडीएफ व अनुसूचित रिपोर्ट' : 'Statements, PDFs & Scheduled Exports'}
        </button>
      </div>

      {reportTab === 'POSITION' ? (
        <CompliancePositionPanel />
      ) : (
        <div className="space-y-6">
      {msg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {msg}
        </div>
      )}

      {/* Generator Card */}
      <form onSubmit={handleGenerate} className="premium-card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              {t(lang, 'reportsTitle')}
            </h2>
            <p className="text-xs text-slate-600">
              {t(lang, 'reportsSub')}
            </p>
          </div>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700"
          >
            <RefreshCw className="w-3.5 h-3.5" /> {t(lang, 'refreshBtn')}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
          <div className="sm:col-span-2">
            <label htmlFor="report-type-select" className="block font-bold text-slate-700 mb-1">
              {t(lang, 'reportTypeLabel')}
            </label>
            <select
              id="report-type-select"
              value={reportType}
              onChange={(e) => setReportType(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
            >
              <option value="BRANCH_STATEMENT">Branch Compliance Statement (As-On Date)</option>
              <option value="AUDITOR_OBSERVATIONS">Auditor Observation Report</option>
              <option value="SCORE_TRENDS">Score Trends & Category Ranking</option>
              <option value="RO_QUALITY">RO Quality Indicators</option>
            </select>
          </div>

          <div>
            <label htmlFor="report-format-select" className="block font-bold text-slate-700 mb-1">
              {t(lang, 'formatLabel')}
            </label>
            <select
              id="report-format-select"
              value={format}
              onChange={(e) => setFormat(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
            >
              <option value="PDF">PDF Document</option>
              <option value="XLSX">Excel Spreadsheet (.xlsx)</option>
            </select>
          </div>

          {reportType === 'BRANCH_STATEMENT' ? (
            <div>
              <label htmlFor="report-branch-select" className="block font-bold text-slate-700 mb-1">
                {t(lang, 'branchCol')}
              </label>
              <select
                id="report-branch-select"
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div />
          )}

          <div>
            <label htmlFor="report-asof-input" className="block font-bold text-slate-700 mb-1">
              {t(lang, 'asOfFilterLabel')}
            </label>
            <input
              id="report-asof-input"
              type="date"
              value={asOf}
              onChange={(e) => setAsOf(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={processImmediately}
              onChange={(e) => setProcessImmediately(e.target.checked)}
            />
            {lang === 'hi'
              ? 'तुरंत प्रोसेस करें (अन्यथा बैकग्राउंड वर्कर कतार में रहेगा)'
              : 'Process immediately (uncheck to test async background worker queue)'}
          </label>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold"
          >
            {format === 'PDF' ? <FileText className="w-4 h-4" /> : <FileSpreadsheet className="w-4 h-4" />}
            {t(lang, 'generateReportBtn')} ({format})
          </button>
        </div>
      </form>

      {/* Report Jobs Table */}
      <div className="premium-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
          <h3 className="text-sm font-extrabold text-slate-900">{t(lang, 'generatedJobsTitle')}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-600 bg-slate-50/40">
                <th className="py-3 px-4">{t(lang, 'reportTypeLabel')}</th>
                <th className="py-3 px-4">{t(lang, 'statusCol')}</th>
                <th className="py-3 px-4">Score Config & Hash</th>
                <th className="py-3 px-4">Link Expiry</th>
                <th className="py-3 px-4 text-right">{t(lang, 'downloadBtn')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && jobs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-600 animate-pulse">
                    {t(lang, 'loadingData')}
                  </td>
                </tr>
              ) : jobs.map((j) => (
                <tr key={j.id}>
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">
                      {j.report_type} ({j.format})
                    </div>
                    <div className="text-slate-500">
                      {new Date(j.created_at).toLocaleString()}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${j.status === 'COMPLETED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : j.status === 'FAILED'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                        }`}
                    >
                      {j.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 mono-code text-[11px] text-slate-600">
                    <div>Config v{j.score_config_version || '—'}</div>
                    <div className="truncate max-w-[200px]">
                      {j.document_hash ? `SHA256: ${j.document_hash.slice(0, 18)}...` : 'Pending'}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-500">
                    {j.download_expires_at
                      ? new Date(j.download_expires_at).toLocaleString()
                      : '—'}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {j.download_token && (
                      <a
                        href={`${API_BASE}/api/admin/reports/download/${j.download_token}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
                      >
                        <Download className="w-3.5 h-3.5" /> Download
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Scheduled Email Reports */}
      <form onSubmit={handleCreateSchedule} className="premium-card p-5 space-y-4">
        <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
          <Mail className="w-4 h-4 text-blue-700" />
          {t(lang, 'scheduledReportsTitle')} ({schedules.length})
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <input
            aria-label="Schedule name"
            value={schedName}
            onChange={(e) => setSchedName(e.target.value)}
            placeholder="Schedule name (e.g., Weekly Executive Pack)"
            className="px-3 py-2 rounded-xl border border-slate-200"
          />
          <input
            aria-label="Schedule recipient email"
            type="email"
            value={schedEmail}
            onChange={(e) => setSchedEmail(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200"
          />
          <select
            aria-label="Schedule frequency"
            value={schedFreq}
            onChange={(e) => setSchedFreq(e.target.value as any)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
          >
            <option value="DAILY">DAILY</option>
            <option value="WEEKLY">WEEKLY</option>
            <option value="MONTHLY">MONTHLY</option>
          </select>
          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold flex items-center justify-center gap-1.5"
          >
            <Calendar className="w-3.5 h-3.5" /> {t(lang, 'addScheduleBtn')}
          </button>
        </div>
        {schedules.length > 0 && (
          <div className="divide-y divide-slate-100 text-xs">
            {schedules.map((s) => (
              <div key={s.id} className="py-2 flex items-center justify-between">
                <span>
                  <strong>{s.name}</strong> • {s.report_type} ({s.format}) • {s.frequency}
                </span>
                <span className="text-slate-500">
                  Recipients: {(s.recipient_emails || []).join(', ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </form>
        </div>
      )}
    </div>
  );
}
