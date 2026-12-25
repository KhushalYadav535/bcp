'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronRight,
  Clock,
  Download,
  FolderOpen,
  Landmark,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { apiFetch, downloadAuthenticatedBlob } from '@/lib/api';
import { StatusBadge } from '@/components/StatusBadge';
import { usePortal } from '@/context/PortalContext';
import { STATUS_LABELS, localizeMessage, t } from '@/lib/i18n';

function computeRegisterStats(items: any[]) {
  const total = items.length;
  const notCapCnt = items.filter((i) => i.lifecycle_status === 'NOT_CAPTURED').length;
  const pendingRoCnt = items.filter((i) =>
    ['PENDING_RO_CHECK', 'REFERRED_TO_RO'].includes(i.lifecycle_status)
  ).length;
  const acceptedCnt = items.filter((i) =>
    ['ACCEPTED', 'ACCEPTED_WITH_OBSERVATION'].includes(i.lifecycle_status)
  ).length;
  const returnedCnt = items.filter((i) => i.lifecycle_status === 'RETURNED_TO_BRANCH').length;
  const pct = total > 0 ? Math.round((acceptedCnt / total) * 100) : 0;
  return { total, notCapCnt, pendingRoCnt, acceptedCnt, returnedCnt, pct };
}

export function HoSupervisionView() {
  const { lang, activeRole } = usePortal();
  const [alerts, setAlerts] = useState<{ repeatReturns3x90d: any[]; roSlaBreaches: any[] }>({
    repeatReturns3x90d: [],
    roSlaBreaches: [],
  });
  const [records, setRecords] = useState<any[]>([]);
  const [totalRecordsCount, setTotalRecordsCount] = useState<number>(0);
  const [pageInfo, setPageInfo] = useState<{ limit: number; hasMore: boolean } | null>(null);
  const [hierRegions, setHierRegions] = useState<any[]>([]);
  const [hierBranches, setHierBranches] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [regions, setRegions] = useState<any[]>([]);
  const [parameters, setParameters] = useState<any[]>([]);

  // Bulk refresh state
  const [bulkScopeType, setBulkScopeType] = useState<'BANK' | 'REGION' | 'BRANCH' | 'PARAMETER'>('REGION');
  const [bulkScopeId, setBulkScopeId] = useState('');
  const [bulkNote, setBulkNote] = useState('');

  // Single supervision modal state
  const [targetRec, setTargetRec] = useState<any>(null);
  const [supAction, setSupAction] = useState<'HO_REFER_TO_RO' | 'HO_RETURN_TO_BRANCH' | 'HO_REQUEST_REFRESH' | 'WITHDRAW'>('HO_REFER_TO_RO');
  const [supNote, setSupNote] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  // Bank-wide Register Browser card drill-down state
  const [browserViewMode, setBrowserViewMode] = useState<'CARDS' | 'TABLE'>('CARDS');
  const [browserSearch, setBrowserSearch] = useState('');
  const [browserStatus, setBrowserStatus] = useState('');
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const browserTopRef = useRef<HTMLDivElement | null>(null);
  const browserSeqRef = useRef(0);

  const scrollBrowserIntoView = () => {
    browserTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const loadBrowserData = useCallback(async () => {
    const seq = ++browserSeqRef.current;
    try {
      if (browserViewMode === 'CARDS' && !selectedBranchId) {
        const params = new URLSearchParams();
        if (selectedRegionId) params.set('regionId', selectedRegionId);
        if (browserStatus) params.set('status', browserStatus);
        if (browserSearch) params.set('search', browserSearch);
        const hRes = await apiFetch<any>(`/api/registers/hierarchy?${params.toString()}`);
        if (seq !== browserSeqRef.current) return;
        setHierRegions(hRes.regions || []);
        setHierBranches(hRes.branches || []);
        setTotalRecordsCount(hRes.summary?.total ?? 0);
        setRecords([]);
        setPageInfo(null);
        return;
      }

      const params = new URLSearchParams();
      if (selectedBranchId) params.set('branchId', selectedBranchId);
      else if (selectedRegionId) params.set('regionId', selectedRegionId);
      if (browserStatus) params.set('status', browserStatus);
      if (browserSearch) params.set('search', browserSearch);
      const reg = await apiFetch<any>(`/api/registers?${params.toString()}`);
      if (seq !== browserSeqRef.current) return;
      setRecords(reg.records || []);
      setTotalRecordsCount(reg.summary?.total ?? (reg.records || []).length);
      setPageInfo(reg.pageInfo || null);
    } catch (e: any) {
      if (seq === browserSeqRef.current) {
        setErr(e?.message || 'Failed to load Bank-wide Register Browser.');
      }
    }
  }, [browserSearch, browserStatus, browserViewMode, selectedBranchId, selectedRegionId]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [al, br, rg, pm] = await Promise.all([
        apiFetch<any>('/api/review/ho/alerts'),
        apiFetch<any>('/api/admin/branches'),
        apiFetch<any>('/api/admin/regions'),
        apiFetch<any>('/api/parameters'),
      ]);
      setAlerts(al);
      setBranches(br.branches || []);
      setRegions(rg.regions || []);
      setParameters(pm.parameters || []);
      await loadBrowserData();
    } finally {
      setLoading(false);
    }
  }, [loadBrowserData]);

  useEffect(() => {
    setAlerts({ repeatReturns3x90d: [], roSlaBreaches: [] });
    setRecords([]);
    setHierRegions([]);
    setHierBranches([]);
    setSelectedRegionId(null);
    setSelectedBranchId(null);
    setSelectedCategory(null);
    setBrowserSearch('');
    setBrowserStatus('');
  }, [activeRole]);

  useEffect(() => {
    loadAll();
  }, [loadAll, activeRole]);

  useEffect(() => {
    if (!targetRec) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTargetRec(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [targetRec]);

  const isSupervisor = ['HO_SUPERVISOR', 'SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole);

  const handleBulkRefresh = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<any>('/api/review/ho/bulk-refresh', {
        method: 'POST',
        body: JSON.stringify({
          scopeType: bulkScopeType,
          scopeId: bulkScopeType === 'BANK' ? null : bulkScopeId || null,
          note: bulkNote,
        }),
      });
      setMsg(
        `Bulk refresh requested across ${res.affectedRecords} record(s) in ${res.affectedBranches} branch(es).`
      );
      setBulkNote('');
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleSingleSupervise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetRec) return;
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<any>(`/api/review/ho/${targetRec.id}/supervise`, {
        method: 'POST',
        body: JSON.stringify({ action: supAction, note: supNote }),
      });
      setMsg(`HO supervisory action applied (${targetRec.record_code} → ${res.resultingStatus})`);
      setTargetRec(null);
      setSupNote('');
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {msg}
        </div>
      )}
      {err && (
        <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold">
          {localizeMessage(err, lang)}
        </div>
      )}

      {loading && hierRegions.length === 0 && records.length === 0 ? (
        <div className="premium-card p-8 text-center text-xs font-semibold text-slate-700">
          {t(lang, 'loadingData')}
        </div>
      ) : (
        <>
          {/* Alerts Grid: 3x in 90d & RO SLA Monitoring */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="premium-card p-5 space-y-3 border-rose-200">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-rose-900 flex items-center gap-2">
                  <AlertOctagon className="w-4 h-4 text-rose-600" />
                  {t(lang, 'repeatReturnAlertsTitle')} ({alerts.repeatReturns3x90d.length})
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadAuthenticatedBlob('/api/reports/exports/ho-alerts.xlsx', 'ho-alerts.xlsx')
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-800 text-[11px] font-bold"
                  >
                    <Download className="w-3 h-3" /> .xlsx
                  </button>
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-xs font-bold">
                    {alerts.repeatReturns3x90d.length}
                  </span>
                </div>
              </div>
              {alerts.repeatReturns3x90d.length === 0 ? (
                <div className="text-xs text-slate-600 py-4">{t(lang, 'noRepeatReturns')}</div>
              ) : (
                <div className="space-y-2">
                  {alerts.repeatReturns3x90d.map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-xl bg-rose-50/70 border border-rose-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-900">
                          <span className="mono-code text-rose-800">{r.record_code}</span> — {r.parameter_title}
                        </div>
                        <div className="text-slate-600">
                          {r.branch_name} • Returned <strong>{r.return_count_90d} times</strong> in 90 days
                        </div>
                      </div>
                      {isSupervisor && (
                        <button
                          type="button"
                          onClick={() => setTargetRec(r)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-800 font-bold"
                        >
                          {t(lang, 'interveneBtn')}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="premium-card p-5 space-y-3 border-amber-200">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-amber-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-700" />
                  {t(lang, 'roSlaTitle')} ({alerts.roSlaBreaches.length})
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-xs font-bold">
                  {alerts.roSlaBreaches.length}
                </span>
              </div>
              {alerts.roSlaBreaches.length === 0 ? (
                <div className="text-xs text-slate-600 py-4">{t(lang, 'withinSlaMsg')}</div>
              ) : (
                <div className="space-y-2">
                  {alerts.roSlaBreaches.map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-900">
                          <span className="mono-code text-amber-900">{r.record_code}</span> — {r.region_name}
                        </div>
                        <div className="text-slate-600">
                          Pending RO review for <strong>{r.pending_days} days</strong>
                        </div>
                      </div>
                      {isSupervisor && (
                        <button
                          type="button"
                          onClick={() => setTargetRec(r)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold"
                        >
                          {t(lang, 'superviseBtn')}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Bulk Refresh Request Launcher */}
          {isSupervisor && (
            <form onSubmit={handleBulkRefresh} className="premium-card p-5 space-y-4">
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-blue-700" />
                {t(lang, 'bulkRefreshTitle')}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-3">
                  <label htmlFor="bulk-scope-type" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    {t(lang, 'scopeTypeLabel')}
                  </label>
                  <select
                    id="bulk-scope-type"
                    value={bulkScopeType}
                    onChange={(e) => {
                      setBulkScopeType(e.target.value as any);
                      setBulkScopeId('');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
                  >
                    <option value="REGION">Region</option>
                    <option value="BRANCH">Single Branch</option>
                    <option value="PARAMETER">Parameter Bank-Wide</option>
                    <option value="BANK">Entire Bank</option>
                  </select>
                </div>
                {bulkScopeType !== 'BANK' && (
                  <div className="md:col-span-3">
                    <label htmlFor="bulk-scope-target" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                      Target {bulkScopeType}
                    </label>
                    <select
                      id="bulk-scope-target"
                      value={bulkScopeId}
                      onChange={(e) => setBulkScopeId(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
                    >
                      <option value="">Select target...</option>
                      {bulkScopeType === 'REGION' &&
                        regions.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.code} — {r.name}
                          </option>
                        ))}
                      {bulkScopeType === 'BRANCH' &&
                        branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.code} — {b.name}
                          </option>
                        ))}
                      {bulkScopeType === 'PARAMETER' &&
                        parameters
                          .filter((p) => Boolean(p.active_version || p.active_version_id))
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.code} — {p.active_version?.title || p.category}
                            </option>
                          ))}
                    </select>
                  </div>
                )}
                <div className={bulkScopeType === 'BANK' ? 'md:col-span-7' : 'md:col-span-4'}>
                  <label htmlFor="bulk-refresh-note" className="block text-[11px] font-bold uppercase text-slate-600 mb-1">
                    {t(lang, 'mandatoryNoteLabel')}
                  </label>
                  <input
                    id="bulk-refresh-note"
                    type="text"
                    value={bulkNote}
                    onChange={(e) => setBulkNote(e.target.value)}
                    placeholder="Reason for requesting fresh verification..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <div className="md:col-span-2 flex items-end">
                  <button
                    type="submit"
                    className="w-full py-2 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold"
                  >
                    {t(lang, 'triggerRefreshBtn')}
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Bank-wide Register Browser (In-Place Card Drill-Down: RO → Branch → Category → Items) */}
          <div ref={browserTopRef} className="space-y-4 scroll-mt-4">
            <div className="premium-card p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">{t(lang, 'bankRegisterBrowserTitle')}</h2>
                <p className="text-xs text-slate-600">
                  {lang === 'hi'
                    ? 'RO कार्ड → शाखा कार्ड → श्रेणी कार्ड → पैरामीटर आइटम कार्ड चुनें और हस्तक्षेप/सुपरविजन करें।'
                    : 'Click RO card → Branch card → Category card → Parameter card to supervise.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[180px]">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    aria-label={lang === 'hi' ? 'रिकॉर्ड खोजें' : 'Search records'}
                    type="text"
                    value={browserSearch}
                    onChange={(e) => setBrowserSearch(e.target.value)}
                    placeholder={lang === 'hi' ? 'कोड / शाखा / पैरामीटर खोजें...' : 'Search code / branch / item...'}
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs"
                  />
                </div>
                <select
                  aria-label={lang === 'hi' ? 'स्थिति फ़िल्टर' : 'Filter by status'}
                  value={browserStatus}
                  onChange={(e) => setBrowserStatus(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
                >
                  <option value="">{lang === 'hi' ? 'सभी स्थितियां' : 'All Statuses'}</option>
                  {([
                    'NOT_CAPTURED',
                    'PENDING_RO_CHECK',
                    'REFERRED_TO_RO',
                    'RETURNED_TO_BRANCH',
                    'ACCEPTED',
                    'ACCEPTED_WITH_OBSERVATION',
                    'WITHDRAWN',
                  ] as const).map((code) => (
                    <option key={code} value={code}>
                      {STATUS_LABELS[code]?.[lang] || code}
                    </option>
                  ))}
                </select>
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setBrowserViewMode('CARDS')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                      browserViewMode === 'CARDS'
                        ? 'bg-white text-blue-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    {lang === 'hi' ? 'कार्ड्स' : 'Cards'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBrowserViewMode('TABLE')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                      browserViewMode === 'TABLE'
                        ? 'bg-white text-blue-800 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    {lang === 'hi' ? 'सूची' : 'Table'}
                  </button>
                </div>
                <span className="text-xs font-semibold text-slate-600">
                  {totalRecordsCount} {lang === 'hi' ? 'रिकॉर्ड' : 'records'}
                </span>
              </div>
            </div>

            {(() => {
              const renderStatusChips = (stats: {
                notCapCnt: number;
                pendingRoCnt: number;
                acceptedCnt: number;
                returnedCnt: number;
              }) => (
                <div className="flex flex-wrap gap-1.5">
                  {stats.returnedCnt > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                      {stats.returnedCnt} Returned
                    </span>
                  )}
                  {stats.pendingRoCnt > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                      {stats.pendingRoCnt} Pending RO
                    </span>
                  )}
                  {stats.acceptedCnt > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                      {stats.acceptedCnt} Accepted
                    </span>
                  )}
                  {stats.notCapCnt > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">
                      {stats.notCapCnt} Not Captured
                    </span>
                  )}
                </div>
              );

              if (browserViewMode === 'TABLE') {
                const qLower = browserSearch.trim().toLowerCase();
                const tableRows = records.filter((r) => {
                  if (selectedCategory && (r.category || 'General') !== selectedCategory) return false;
                  if (browserStatus && r.lifecycle_status !== browserStatus) return false;
                  if (
                    qLower &&
                    !`${r.record_code} ${r.branch_code} ${r.branch_name} ${r.branch_name_hi || ''} ${r.region_code || ''} ${r.region_name || ''} ${r.parameter_code} ${r.parameter_title} ${r.parameter_title_hi || ''} ${r.category || ''}`
                      .toLowerCase()
                      .includes(qLower)
                  ) {
                    return false;
                  }
                  return true;
                });
                return (
                  <div className="premium-card overflow-hidden">
                    <div className="px-5 py-2.5 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                      <span>
                        {tableRows.length} {lang === 'hi' ? 'रिकॉर्ड प्रदर्शित' : 'record(s) displayed'}
                        {pageInfo?.hasMore
                          ? ` (${lang === 'hi' ? 'कुल' : 'of'} ${totalRecordsCount} — ${lang === 'hi' ? 'RO/शाखा या खोज फ़िल्टर उपयोग करें' : 'filter by RO/Branch or search to narrow down'})`
                          : ''}
                      </span>
                      {(selectedRegionId || selectedBranchId || selectedCategory) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRegionId(null);
                            setSelectedBranchId(null);
                            setSelectedCategory(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 font-bold text-blue-800 hover:bg-blue-100"
                        >
                          {lang === 'hi' ? 'फ़िल्टर हटाएं (सभी दिखाएं)' : 'Clear drill-down filter'}
                        </button>
                      )}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-600 bg-slate-50/40">
                            <th className="py-3 px-4">{t(lang, 'recordCodeBranchCol')}</th>
                            <th className="py-3 px-4">{t(lang, 'branchCol')}</th>
                            <th className="py-3 px-4">{t(lang, 'parameterCol')}</th>
                            <th className="py-3 px-4">{t(lang, 'statusCol')}</th>
                            <th className="py-3 px-4 text-right">{t(lang, 'actionCol')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {tableRows.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-8 text-center text-slate-600">
                                {t(lang, 'noRecordsMatchMsg')}
                              </td>
                            </tr>
                          ) : (
                            tableRows.map((r) => (
                              <tr key={r.id} className="hover:bg-slate-50">
                                <td className="py-3 px-4 mono-code font-bold text-blue-800">{r.record_code}</td>
                                <td className="py-3 px-4">
                                  <div className="font-semibold text-slate-900">
                                    {lang === 'hi' && r.branch_name_hi ? r.branch_name_hi : r.branch_name}
                                  </div>
                                  <div className="text-slate-600">{r.region_name}</div>
                                </td>
                                <td className="py-3 px-4 font-medium text-slate-800">
                                  {lang === 'hi' && r.parameter_title_hi ? r.parameter_title_hi : r.parameter_title}
                                </td>
                                <td className="py-3 px-4">
                                  <StatusBadge status={r.lifecycle_status} lang={lang} />
                                </td>
                                <td className="py-3 px-4 text-right">
                                  {isSupervisor && (
                                    <button
                                      type="button"
                                      onClick={() => setTargetRec(r)}
                                      className="px-3 py-1 rounded-lg border border-slate-200 hover:bg-blue-50 text-blue-700 font-bold"
                                    >
                                      {t(lang, 'superviseBtn')}
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              }

              const activeRoGroup = hierRegions.find((g) => g.id === selectedRegionId) || null;
              const selectRegion = (rid: string | null) => {
                setSelectedRegionId(rid);
                setSelectedBranchId(null);
                setSelectedCategory(null);
                scrollBrowserIntoView();
              };
              const selectBranch = (bid: string | null) => {
                setSelectedBranchId(bid);
                setSelectedCategory(null);
                scrollBrowserIntoView();
              };
              const selectCategory = (cat: string | null) => {
                setSelectedCategory(cat);
                scrollBrowserIntoView();
              };

              // Level 1: Server-aggregated RO Cards (all 21 MPGB ROs)
              if (!activeRoGroup && !selectedBranchId) {
                const q = browserSearch.trim().toLowerCase();
                const visibleRos = q
                  ? hierRegions.filter((ro) =>
                      `${ro.code} ${ro.name} ${ro.name_hi || ''}`.toLowerCase().includes(q)
                    )
                  : hierRegions;
                if (visibleRos.length === 0) {
                  return (
                    <div className="premium-card p-10 text-center text-sm text-slate-600">
                      {t(lang, 'noRecordsMatchMsg')}
                    </div>
                  );
                }
                return (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {visibleRos.map((ro) => {
                      const pct = ro.total > 0 ? Math.round((ro.acceptedCnt / ro.total) * 100) : 0;
                      return (
                        <button
                          key={ro.id}
                          type="button"
                          onClick={() => selectRegion(ro.id)}
                          className="premium-card p-5 text-left transition-all cursor-pointer flex flex-col justify-between gap-4 hover:border-blue-400 hover:shadow-md bg-white group"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 group-hover:bg-indigo-700 group-hover:text-white transition flex items-center justify-center shrink-0">
                                <Landmark className="w-5 h-5" />
                              </div>
                              <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-800 text-[11px] font-extrabold">
                                {ro.branchCount} {ro.branchCount === 1 ? 'Branch' : 'Branches'}
                              </span>
                            </div>
                            <div>
                              <div className="mono-code text-[11px] font-bold text-indigo-700">{ro.code}</div>
                              <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-blue-800 transition leading-snug mt-0.5">
                                {lang === 'hi' && ro.name_hi ? ro.name_hi : ro.name}
                              </h3>
                              <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                <div className="h-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                            {renderStatusChips(ro)}
                          </div>
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-700">
                            <span>
                              {lang === 'hi' ? 'शाखाएं देखें' : `View ${ro.branchCount} branch(es)`} ({ro.total})
                            </span>
                            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              }

              // Level 2: Server-aggregated Branch Cards under selected RO
              if (!selectedBranchId) {
                const visibleBranches = activeRoGroup
                  ? hierBranches.filter((br) => br.region_id === activeRoGroup.id)
                  : hierBranches;
                return (
                  <div className="space-y-4">
                    <div className="premium-card p-4 bg-indigo-50/70 border-indigo-200 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => selectRegion(null)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-extrabold text-slate-800 shadow-2xs"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          {lang === 'hi' ? 'सभी RO' : 'All ROs'}
                        </button>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                        <span className="px-2.5 py-1 rounded-lg bg-indigo-700 text-white text-xs font-extrabold">
                          {activeRoGroup?.code} • {activeRoGroup?.name}
                        </span>
                        <span className="text-xs font-bold text-slate-700">
                          {lang === 'hi' ? `शाखा चुनें (${visibleBranches.length})` : `Select Branch (${visibleBranches.length})`}
                        </span>
                      </div>
                      {hierRegions.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-indigo-200/70 max-h-24 overflow-y-auto">
                          {hierRegions.map((ro) => (
                            <button
                              key={ro.id}
                              type="button"
                              onClick={() => selectRegion(ro.id)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                                ro.id === activeRoGroup?.id
                                  ? 'bg-indigo-700 text-white'
                                  : 'bg-white/90 text-slate-700 border border-indigo-200 hover:bg-indigo-100/60'
                              }`}
                            >
                              {ro.code.replace(/^RO-/, '')} ({ro.branchCount})
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {loading && visibleBranches.length === 0 ? (
                      <div className="premium-card p-10 text-center text-xs font-semibold text-slate-700">
                        {t(lang, 'loadingData')}
                      </div>
                    ) : visibleBranches.length === 0 ? (
                      <div className="premium-card p-10 text-center text-sm text-slate-600">
                        {t(lang, 'noRecordsMatchMsg')}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {visibleBranches.map((br) => {
                          const pct = br.total > 0 ? Math.round((br.acceptedCnt / br.total) * 100) : 0;
                          return (
                            <button
                              key={br.id}
                              type="button"
                              onClick={() => selectBranch(br.id)}
                              className="premium-card p-5 text-left transition-all cursor-pointer flex flex-col justify-between gap-4 hover:border-blue-400 hover:shadow-md bg-white group"
                            >
                              <div className="space-y-3">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 group-hover:bg-teal-700 group-hover:text-white transition flex items-center justify-center shrink-0">
                                    <Building2 className="w-5 h-5" />
                                  </div>
                                  <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-800 text-[11px] font-extrabold">
                                    {br.total} {lang === 'hi' ? 'मद' : 'Items'}
                                  </span>
                                </div>
                                <div>
                                  <div className="mono-code text-[11px] font-bold text-teal-700">
                                    {br.code} {br.ifsc ? `• ${br.ifsc}` : activeRoGroup ? `• ${activeRoGroup.code}` : ''}
                                  </div>
                                  <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-blue-800 transition leading-snug mt-0.5">
                                    {lang === 'hi' && br.name_hi ? br.name_hi : br.name}
                                  </h3>
                                  {br.city && (
                                    <div className="text-[11px] text-slate-500 mt-0.5">{br.city}</div>
                                  )}
                                  <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                    <div className="h-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
                                  </div>
                                </div>
                                {renderStatusChips(br)}
                              </div>
                              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-700">
                                <span>{lang === 'hi' ? 'श्रेणियां खोलें' : 'Open branch categories'}</span>
                                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              // Level 3 & 4: Branch records loaded (~40 items)
              const activeBranchGroup =
                hierBranches.find((b) => b.id === selectedBranchId) || {
                  id: selectedBranchId,
                  code: records[0]?.branch_code || '',
                  name: records[0]?.branch_name || '',
                  name_hi: records[0]?.branch_name_hi || '',
                };

              const catMap = new Map<string, { name: string; nameHi?: string; items: any[] }>();
              for (const rec of records) {
                const cat = rec.category || 'General';
                if (!catMap.has(cat)) {
                  catMap.set(cat, { name: cat, nameHi: rec.category_hi, items: [] });
                }
                catMap.get(cat)!.items.push(rec);
              }
              const catGroups = Array.from(catMap.values());
              const activeCatGroup = catGroups.find((c) => c.name === selectedCategory) || null;

              const breadcrumb = (
                <div className="premium-card p-4 bg-blue-50/80 border-blue-200 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => selectRegion(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-extrabold text-slate-800 shadow-2xs"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      {lang === 'hi' ? 'सभी RO' : 'All ROs'}
                    </button>
                    {activeRoGroup && (
                      <>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                        <button
                          type="button"
                          onClick={() => selectBranch(null)}
                          className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold"
                        >
                          {activeRoGroup.code} • {activeRoGroup.name}
                        </button>
                      </>
                    )}
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                    <button
                      type="button"
                      onClick={() => selectCategory(null)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${
                        activeCatGroup
                          ? 'bg-white hover:bg-teal-50 border border-teal-200 text-teal-800'
                          : 'bg-teal-700 text-white'
                      }`}
                    >
                      {activeBranchGroup.code} •{' '}
                      {lang === 'hi' && activeBranchGroup.name_hi ? activeBranchGroup.name_hi : activeBranchGroup.name}
                    </button>
                    {activeCatGroup && (
                      <>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                        <span className="px-2.5 py-1 rounded-lg bg-blue-700 text-white text-xs font-extrabold">
                          {lang === 'hi' && activeCatGroup.nameHi ? activeCatGroup.nameHi : activeCatGroup.name}
                        </span>
                      </>
                    )}
                  </div>
                  {activeCatGroup && catGroups.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-blue-200/70">
                      {catGroups.map((c) => (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => selectCategory(c.name)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                            c.name === activeCatGroup.name
                              ? 'bg-blue-700 text-white'
                              : 'bg-white/90 text-slate-700 border border-blue-200 hover:bg-blue-100/60'
                          }`}
                        >
                          {lang === 'hi' && c.nameHi ? c.nameHi : c.name} ({c.items.length})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );

              // Level 3: Category Cards
              if (!activeCatGroup) {
                return (
                  <div className="space-y-4">
                    {breadcrumb}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {catGroups.map((grp) => {
                        const stats = computeRegisterStats(grp.items);
                        return (
                          <button
                            key={grp.name}
                            type="button"
                            onClick={() => selectCategory(grp.name)}
                            className="premium-card p-5 text-left transition-all cursor-pointer flex flex-col justify-between gap-4 hover:border-blue-400 hover:shadow-md bg-white group"
                          >
                            <div className="space-y-3">
                              <div className="flex items-start justify-between gap-2">
                                <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 group-hover:bg-blue-700 group-hover:text-white transition flex items-center justify-center shrink-0">
                                  <FolderOpen className="w-5 h-5" />
                                </div>
                                <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-800 text-[11px] font-extrabold">
                                  {stats.total} {lang === 'hi' ? 'मद' : stats.total === 1 ? 'Item' : 'Items'}
                                </span>
                              </div>
                              <div>
                                <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-blue-800 transition leading-snug">
                                  {lang === 'hi' && grp.nameHi ? grp.nameHi : grp.name}
                                </h3>
                                <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                  <div className="h-full bg-emerald-600 transition-all" style={{ width: `${stats.pct}%` }} />
                                </div>
                              </div>
                              {renderStatusChips(stats)}
                            </div>
                            <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-700">
                              <span>{lang === 'hi' ? 'पैरामीटर कार्ड खोलें' : 'Open category cards'}</span>
                              <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              // Level 4: Parameter Item Cards
              return (
                <div className="space-y-4">
                  {breadcrumb}
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {activeCatGroup.items.map((r) => (
                      <div
                        key={r.id}
                        className="premium-card p-5 bg-white hover:border-blue-400 hover:shadow-md transition-all flex flex-col justify-between gap-3.5"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <span className="mono-code text-xs font-bold text-blue-800">{r.record_code}</span>
                            <StatusBadge status={r.lifecycle_status} lang={lang} />
                          </div>
                          <h4 className="text-sm font-extrabold text-slate-900 leading-snug">
                            {lang === 'hi' && r.parameter_title_hi ? r.parameter_title_hi : r.parameter_title}
                          </h4>
                          <div className="flex items-center gap-1.5 text-xs text-slate-600">
                            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">
                              {r.branch_code} • {lang === 'hi' && r.branch_name_hi ? r.branch_name_hi : r.branch_name}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="mono-code px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                              v{r.latest_version_number || 0} ({r.latest_response_type || '—'})
                            </span>
                            {r.is_critical && (
                              <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[10px]">
                                CRITICAL
                              </span>
                            )}
                            {r.ro_sla_breached && (
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 font-bold text-[10px]">
                                {t(lang, 'slaBreached')}
                              </span>
                            )}
                            {r.return_count_90d >= 3 && (
                              <span className="px-2 py-0.5 rounded bg-rose-700 text-white font-bold text-[10px]">
                                {r.return_count_90d}x Returns (90d)
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs">
                          <span className="text-slate-500 font-medium">{activeRoGroup.code}</span>
                          {isSupervisor ? (
                            <button
                              type="button"
                              onClick={() => setTargetRec(r)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-700 hover:text-white border border-blue-200 text-blue-800 font-bold transition"
                            >
                              {t(lang, 'superviseBtn')} <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <span className="font-semibold text-slate-600">{lang === 'hi' ? 'केवल पढ़ें' : 'Read-only'}</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Single Record Supervision Modal */}
          {targetRec && (
            <div
              className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="ho-supervise-title"
            >
              <form
                onSubmit={handleSingleSupervise}
                className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4"
              >
                <div id="ho-supervise-title" className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <ShieldAlert className="w-4 h-4 text-blue-700" />
                  {t(lang, 'superviseBtn')} {targetRec.record_code}
                </div>
                <div>
                  <label htmlFor="ho-sup-action" className="block text-xs font-bold text-slate-700 mb-1">
                    {t(lang, 'actionCol')}
                  </label>
                  <select
                    id="ho-sup-action"
                    value={supAction}
                    onChange={(e) => setSupAction(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
                  >
                    <option value="HO_REFER_TO_RO">Refer to RO (Priority Re-check)</option>
                    <option value="HO_RETURN_TO_BRANCH">Return Directly to Branch</option>
                    <option value="HO_REQUEST_REFRESH">Request Immediate Refresh</option>
                    <option value="WITHDRAW">Withdraw Current Cycle</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ho-sup-note" className="block text-xs font-bold text-slate-700 mb-1">
                    {t(lang, 'mandatoryNoteLabel')}
                  </label>
                  <textarea
                    id="ho-sup-note"
                    rows={3}
                    value={supNote}
                    onChange={(e) => setSupNote(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    placeholder="Explain supervisory reason (recorded in immutable history)..."
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setTargetRec(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
                  >
                    {t(lang, 'confirmCancel')}
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-bold"
                  >
                    <Send className="w-3.5 h-3.5" /> {t(lang, 'applyActionBtn')}
                  </button>
                </div>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
}
