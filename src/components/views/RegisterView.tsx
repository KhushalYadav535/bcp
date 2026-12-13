'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronDown,
  ChevronRight,
  Download,
  Filter,
  FolderOpen,
  Info,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { apiFetch, API_BASE } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { t } from '@/lib/i18n';
import { StatusBadge } from '@/components/StatusBadge';
import { RecordCaptureDrawer } from '@/components/views/RecordCaptureDrawer';
import { getOfflineCache, removeOfflineQueueItem, setOfflineCache } from '@/lib/offlineStore';

export function RegisterView() {
  const { lang, activeRole, isOnline, offlineQueue, syncOfflineQueue, refreshOfflineQueue } =
    usePortal();
  const [records, setRecords] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [viewMode, setViewMode] = useState<'CARDS' | 'TABLE'>('CARDS');
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [statementLoading, setStatementLoading] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadRegister = useCallback(async () => {
    const cacheKey = `register:${activeRole}`;
    setLoading(true);
    try {
      if (!isOnline) {
        const cached = await getOfflineCache<any>(cacheKey);
        if (cached?.value) {
          setRecords(cached.value.records || []);
          setSummary(cached.value.summary || null);
        }
        return;
      }

      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (actorFilter) params.set('actor', actorFilter);
      if (search) params.set('search', search);

      const res = await apiFetch<any>(`/api/registers?${params.toString()}`);
      setRecords(res.records || []);
      setSummary(res.summary || null);
      if (!statusFilter && !actorFilter && !search) {
        await setOfflineCache(cacheKey, res);
      }
    } finally {
      setLoading(false);
    }
  }, [activeRole, actorFilter, isOnline, search, statusFilter]);

  useEffect(() => {
    setRecords([]);
    setSummary(null);
    loadRegister();
  }, [loadRegister, activeRole]);

  const handleDownloadStatement = async () => {
    const firstBranchId = records[0]?.branch_id;
    if (!firstBranchId) return;
    setStatementLoading(true);
    try {
      const res = await apiFetch<{ job: any }>('/api/admin/reports', {
        method: 'POST',
        body: JSON.stringify({
          reportType: 'BRANCH_STATEMENT',
          format: 'PDF',
          params: { branchId: firstBranchId, asOf: new Date().toISOString() },
          processImmediately: true,
        }),
      });
      if (res.job?.download_token) {
        window.open(`${API_BASE}/api/admin/reports/download/${res.job.download_token}`, '_blank');
      }
    } finally {
      setStatementLoading(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Offline Sync & Conflict Needs Review Panel */}
      {offlineQueue.length > 0 && (
        <div className="premium-card p-4 border-amber-300 bg-amber-50/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-extrabold text-amber-950 flex items-center gap-2">
              <WifiOff className="w-4 h-4 text-amber-700" />
              Offline Queue ({offlineQueue.length} item{offlineQueue.length > 1 ? 's' : ''})
            </div>
            <button
              type="button"
              disabled={!isOnline}
              onClick={async () => {
                await syncOfflineQueue();
                await loadRegister();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-800 text-white text-xs font-bold disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Sync All Now
            </button>
          </div>
          <div className="space-y-2">
            {offlineQueue.map((q) => (
              <div
                key={q.localQueueId}
                className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-xl p-3 border border-amber-200 text-xs"
              >
                <div>
                  <span className="mono-code font-bold text-slate-900">{q.recordCode}</span>{' '}
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold ml-1">
                    {q.status}
                  </span>
                  {q.errorMessage && (
                    <span className="text-rose-700 ml-2 font-medium">{q.errorMessage}</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {q.status === 'NEEDS_REVIEW' && isOnline && (
                    <button
                      type="button"
                      onClick={async () => {
                        await syncOfflineQueue([q.localQueueId]);
                        await loadRegister();
                      }}
                      className="px-3 py-1 rounded-lg bg-blue-700 text-white font-bold"
                    >
                      Force Submit Over Conflict
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await removeOfflineQueueItem(q.localQueueId);
                      await refreshOfflineQueue();
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600"
                  >
                    Discard
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="premium-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[230px] flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              aria-label={t(lang, 'registerSearchPlaceholder')}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t(lang, 'registerSearchPlaceholder')}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs font-medium"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => {
                const val = e.target.value;
                setCategoryFilter(val);
                setExpandedCategory(val || null);
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
            >
              <option value="">{lang === 'hi' ? 'सभी श्रेणियां' : 'All Categories'}</option>
              {Array.from(new Set(records.map((r) => r.category).filter(Boolean))).map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by lifecycle status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
            >
              <option value="">{lang === 'hi' ? 'सभी स्थितियां' : 'All Lifecycle Statuses'}</option>
              <option value="NOT_CAPTURED">Not Captured</option>
              <option value="PENDING_RO_CHECK">Pending RO Check</option>
              <option value="ACCEPTED">Accepted</option>
              <option value="ACCEPTED_WITH_OBSERVATION">Accepted w/ Observation</option>
              <option value="RETURNED_TO_BRANCH">Returned to Branch</option>
              <option value="REFERRED_TO_RO">Referred to RO</option>
              <option value="WITHDRAWN">Withdrawn</option>
            </select>

            <select
              aria-label="Filter by who needs to act"
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
            >
              <option value="">{lang === 'hi' ? 'किसे कार्रवाई करनी है (सभी)' : 'Who Needs to Act (All)'}</option>
              <option value="BRANCH">Branch Action Needed ({summary?.action_branch ?? 0})</option>
              <option value="RO">RO Check Pending ({summary?.action_ro ?? 0})</option>
              <option value="HO">HO Escalations ({summary?.action_ho ?? 0})</option>
            </select>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('CARDS')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  viewMode === 'CARDS'
                    ? 'bg-white text-blue-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                {lang === 'hi' ? 'कार्ड्स' : 'Cards'}
              </button>
              <button
                type="button"
                onClick={() => setViewMode('TABLE')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  viewMode === 'TABLE'
                    ? 'bg-white text-blue-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                {lang === 'hi' ? 'सूची' : 'Table'}
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={!isOnline || statementLoading || records.length === 0}
          onClick={handleDownloadStatement}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          {statementLoading ? (lang === 'hi' ? 'PDF बन रहा है...' : 'Generating PDF...') : t(lang, 'branchStatementPdfBtn')}
        </button>
      </div>

      {/* Helpful Onboarding Banner for Branch Users */}
      {['BRANCH_USER', 'SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole) && (
        <div className="px-4 py-3 rounded-xl bg-blue-50/90 border border-blue-200 text-xs text-blue-950 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
          <div>
            <span className="font-extrabold">
              {lang === 'hi' ? 'डेटा और फ़ोटो कैसे भरें:' : 'How to fill compliance data:'}{' '}
            </span>
            <span>
              {lang === 'hi'
                ? 'पहले किसी श्रेणी (Category) कार्ड पर क्लिक करें, फिर खुलने वाले आइटम कार्ड पर क्लिक करके फ़ॉर्म भरें व सबमिट करें।'
                : 'Click a Category card below to view its compliance items as cards, then click any item card to open the form, capture details/photos, and submit to the RO.'}
            </span>
          </div>
        </div>
      )}

      {/* CARDS VIEW: Category Cards Grid -> Selected Category's Item Cards */}
      {viewMode === 'CARDS' ? (
        loading && records.length === 0 ? (
          <div className="premium-card p-10 text-center text-xs font-semibold text-slate-700">
            {t(lang, 'loadingData')}
          </div>
        ) : (() => {
          const visibleRecords = categoryFilter
            ? records.filter((r) => r.category === categoryFilter)
            : records;

          if (visibleRecords.length === 0) {
            return (
              <div className="premium-card p-10 text-center text-sm text-slate-600">
                {t(lang, 'noRecordsMatchMsg')}
              </div>
            );
          }

          const catGroupsMap = new Map<string, { name: string; nameHi?: string; items: any[] }>();
          for (const rec of visibleRecords) {
            const cat = rec.category || 'General';
            if (!catGroupsMap.has(cat)) {
              catGroupsMap.set(cat, { name: cat, nameHi: rec.category_hi, items: [] });
            }
            catGroupsMap.get(cat)!.items.push(rec);
          }
          const categoryGroups = Array.from(catGroupsMap.values());
          const selectedGroup = categoryGroups.find((g) => g.name === expandedCategory) || null;
          const canCapture = ['BRANCH_USER', 'SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole);

          const handleSelectCategory = (name: string | null) => {
            setExpandedCategory(name);
            if (!name) setCategoryFilter('');
            if (typeof window !== 'undefined') {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          };

          return (
            <div className="space-y-5">
              {!selectedGroup ? (
                /* Step 1: Category Cards Grid */
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {categoryGroups.map((grp) => {
                    const notCapCnt = grp.items.filter((i) => i.lifecycle_status === 'NOT_CAPTURED').length;
                    const pendingRoCnt = grp.items.filter((i) =>
                      ['PENDING_RO_CHECK', 'REFERRED_TO_RO'].includes(i.lifecycle_status)
                    ).length;
                    const acceptedCnt = grp.items.filter((i) =>
                      ['ACCEPTED', 'ACCEPTED_WITH_OBSERVATION'].includes(i.lifecycle_status)
                    ).length;
                    const returnedCnt = grp.items.filter((i) => i.lifecycle_status === 'RETURNED_TO_BRANCH').length;
                    const pct = grp.items.length > 0 ? Math.round((acceptedCnt / grp.items.length) * 100) : 0;

                    return (
                      <button
                        key={grp.name}
                        type="button"
                        onClick={() => handleSelectCategory(grp.name)}
                        className="premium-card p-5 text-left transition-all cursor-pointer flex flex-col justify-between gap-4 hover:border-blue-400 hover:shadow-md bg-white group"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 group-hover:bg-blue-700 group-hover:text-white transition flex items-center justify-center shrink-0">
                              <FolderOpen className="w-5 h-5" />
                            </div>
                            <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-800 text-[11px] font-extrabold">
                              {grp.items.length} {lang === 'hi' ? 'मद' : grp.items.length === 1 ? 'Item' : 'Items'}
                            </span>
                          </div>

                          <div>
                            <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-blue-800 transition leading-snug">
                              {lang === 'hi' && grp.nameHi ? grp.nameHi : grp.name}
                            </h3>
                            <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className="h-full bg-emerald-600 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {returnedCnt > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 text-[10px] font-bold">
                                {returnedCnt} Returned
                              </span>
                            )}
                            {pendingRoCnt > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                                {pendingRoCnt} Pending RO
                              </span>
                            )}
                            {acceptedCnt > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                {acceptedCnt} Accepted
                              </span>
                            )}
                            {notCapCnt > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">
                                {notCapCnt} Not Captured
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-700">
                          <span>
                            {lang === 'hi' ? 'आइटम देखने के लिए क्लिक करें' : 'Open category cards'}
                          </span>
                          <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                /* Step 2: In-Place Drill-Down -> Breadcrumb + Item Cards Right in Front of Eyes */
                <section className="space-y-4">
                  <div className="premium-card p-4 bg-blue-50/80 border-blue-200 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleSelectCategory(null)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-extrabold text-slate-800 shadow-2xs"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          {lang === 'hi' ? 'सभी श्रेणियां' : 'All Categories'}
                        </button>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                        <span className="px-2.5 py-1 rounded-lg bg-blue-700 text-white text-xs font-extrabold">
                          {lang === 'hi' && selectedGroup.nameHi ? selectedGroup.nameHi : selectedGroup.name}
                        </span>
                        <span className="text-xs font-bold text-slate-700">
                          ({selectedGroup.items.length}{' '}
                          {lang === 'hi' ? 'आइटम — फ़ॉर्म खोलने के लिए कार्ड पर क्लिक करें' : 'items — click any card to open form'})
                        </span>
                      </div>
                    </div>

                    {categoryGroups.length > 1 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-blue-200/70">
                        {categoryGroups.map((g) => {
                          const active = g.name === selectedGroup.name;
                          return (
                            <button
                              key={g.name}
                              type="button"
                              onClick={() => handleSelectCategory(g.name)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                                active
                                  ? 'bg-blue-700 text-white'
                                  : 'bg-white/90 text-slate-700 border border-blue-200 hover:bg-blue-100/60'
                              }`}
                            >
                              {lang === 'hi' && g.nameHi ? g.nameHi : g.name} ({g.items.length})
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {selectedGroup.items.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRecordId(r.id)}
                        className="premium-card p-5 text-left bg-white hover:border-blue-400 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between gap-3.5"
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

                          {r.lifecycle_status === 'RETURNED_TO_BRANCH' && r.last_decision_comment && (
                            <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-800 line-clamp-2">
                              <strong>RO:</strong> {r.last_decision_comment}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="mono-code px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                              v{r.latest_version_number || 0} ({r.latest_response_type || '—'})
                            </span>
                            {r.is_critical && (
                              <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[10px]">
                                CRITICAL
                              </span>
                            )}
                            {r.due_for_refresh && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                                {t(lang, 'dueForRefresh')}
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
                            {r.latest_flag_count > 0 && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700">
                                <ShieldAlert className="w-3 h-3" /> {r.latest_flag_count} flag(s)
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs font-bold">
                          <span className={canCapture ? 'text-blue-700' : 'text-slate-700'}>
                            {canCapture ? t(lang, 'captureEvidence') : t(lang, 'openRecord')}
                          </span>
                          <ArrowRight className={`w-4 h-4 ${canCapture ? 'text-blue-700' : 'text-slate-500'}`} />
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>
          );
        })()
      ) : (
        /* TABLE VIEW (Fallback / Optional List Mode) */
        <div className="premium-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-600 bg-slate-50/50">
                  <th className="py-3 px-5">{t(lang, 'recordCodeBranchCol')}</th>
                  <th className="py-3 px-4">{t(lang, 'parameterCol')}</th>
                  <th className="py-3 px-4">{t(lang, 'statusCol')}</th>
                  <th className="py-3 px-4">{t(lang, 'versionFlagsCol')}</th>
                  <th className="py-3 px-4">{t(lang, 'refreshSlaCol')}</th>
                  <th className="py-3 px-5 text-right">{t(lang, 'actionCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && records.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-xs font-semibold text-slate-700">
                      {t(lang, 'loadingData')}
                    </td>
                  </tr>
                ) : (() => {
                  const visibleRecords = categoryFilter
                    ? records.filter((r) => r.category === categoryFilter)
                    : records;

                  if (visibleRecords.length === 0) {
                    return (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-sm text-slate-600">
                          {t(lang, 'noRecordsMatchMsg')}
                        </td>
                      </tr>
                    );
                  }

                  const renderRecordRow = (r: any) => (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedRecordId(r.id)}
                      className="hover:bg-blue-50/40 transition cursor-pointer"
                    >
                      <td className="py-3.5 px-5">
                        <div className="mono-code text-xs font-bold text-blue-800 hover:underline">{r.record_code}</div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {r.branch_code} • {lang === 'hi' && r.branch_name_hi ? r.branch_name_hi : r.branch_name}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="text-xs font-bold text-slate-900 hover:text-blue-800">
                          {lang === 'hi' && r.parameter_title_hi ? r.parameter_title_hi : r.parameter_title}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                          <span>{lang === 'hi' && r.category_hi ? r.category_hi : r.category}</span>
                          {r.is_critical && (
                            <span className="px-1.5 py-0.2 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold">
                              CRITICAL
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusBadge status={r.lifecycle_status} lang={lang} />
                        {r.lifecycle_status === 'RETURNED_TO_BRANCH' && r.last_decision_comment && (
                          <div className="text-[11px] text-rose-700 mt-1 line-clamp-1 max-w-[220px]">
                            RO: {r.last_decision_comment}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <div className="mono-code font-semibold text-slate-800">
                          v{r.latest_version_number || 0} ({r.latest_response_type || '—'})
                        </div>
                        {r.latest_flag_count > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 mt-0.5">
                            <ShieldAlert className="w-3 h-3" /> {r.latest_flag_count} evidence flag(s)
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs space-y-1">
                        {r.due_for_refresh && (
                          <span className="inline-block px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                            {t(lang, 'dueForRefresh')}
                          </span>
                        )}
                        {r.ro_sla_breached && (
                          <span className="inline-block px-2 py-0.5 rounded bg-rose-100 text-rose-900 font-bold text-[10px] ml-1">
                            {t(lang, 'slaBreached')}
                          </span>
                        )}
                        {r.return_count_90d >= 3 && (
                          <span className="inline-block px-2 py-0.5 rounded bg-rose-700 text-white font-bold text-[10px] ml-1">
                            {r.return_count_90d}x Returns (90d)
                          </span>
                        )}
                        {!r.due_for_refresh && !r.ro_sla_breached && r.return_count_90d < 3 && (
                          <span className="text-slate-600">{lang === 'hi' ? 'सही स्थिति' : 'On track'}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRecordId(r.id);
                          }}
                          className={
                            ['BRANCH_USER', 'SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole)
                              ? 'px-3.5 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold shadow-sm'
                              : 'px-3.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold'
                          }
                        >
                          {['BRANCH_USER', 'SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole)
                            ? t(lang, 'captureEvidence')
                            : t(lang, 'openRecord')}
                        </button>
                      </td>
                    </tr>
                  );

                  const catGroups = new Map<string, { name: string; nameHi?: string; items: any[] }>();
                  for (const rec of visibleRecords) {
                    const cat = rec.category || 'General';
                    if (!catGroups.has(cat)) {
                      catGroups.set(cat, { name: cat, nameHi: rec.category_hi, items: [] });
                    }
                    catGroups.get(cat)!.items.push(rec);
                  }

                  return Array.from(catGroups.values()).map((grp) => {
                    const isExpanded = expandedCategory === grp.name;
                    return (
                      <React.Fragment key={grp.name}>
                        <tr
                          onClick={() => setExpandedCategory((prev) => (prev === grp.name ? null : grp.name))}
                          className={`border-y border-slate-200 cursor-pointer transition ${
                            isExpanded ? 'bg-blue-50/90' : 'bg-slate-50/90 hover:bg-blue-50/50'
                          }`}
                        >
                          <td colSpan={6} className="py-3 px-5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5">
                                {isExpanded ? (
                                  <ChevronDown className="w-4 h-4 text-blue-800 shrink-0" />
                                ) : (
                                  <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                                )}
                                <span className="text-xs font-extrabold text-blue-950">
                                  {lang === 'hi' && grp.nameHi ? grp.nameHi : grp.name}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-700 text-[10px] font-bold">
                                  {grp.items.length}
                                </span>
                              </div>
                            </div>
                          </td>
                        </tr>
                        {isExpanded && grp.items.map(renderRecordRow)}
                      </React.Fragment>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedRecordId && (
        <RecordCaptureDrawer
          recordId={selectedRecordId}
          onClose={() => setSelectedRecordId(null)}
          onUpdated={loadRegister}
        />
      )}
    </div>
  );
}
