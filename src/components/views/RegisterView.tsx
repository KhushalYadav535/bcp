'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Download, Filter, Info, RefreshCw, Search, ShieldAlert, WifiOff } from 'lucide-react';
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
  const [groupByCategory, setGroupByCategory] = useState(true);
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

            <button
              type="button"
              onClick={() => setGroupByCategory((v) => !v)}
              className={`px-3 py-2 rounded-xl border text-xs font-bold transition ${
                groupByCategory
                  ? 'bg-blue-50 border-blue-300 text-blue-900'
                  : 'bg-white border-slate-200 text-slate-700'
              }`}
            >
              {lang === 'hi' ? 'श्रेणी अनुसार समूह' : 'Group by Category'}
            </button>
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
                ? 'नीचे दी गई सूची शून्य स्थिति (Not Captured) से शुरू होती है। किसी भी पैरामीटर की पंक्ति या दाईं ओर बने "कैप्चर व सबमिट करें" बटन पर क्लिक करके फ़ॉर्म खोलें, सभी फ़ील्ड और फ़ोटो साक्ष्य भरें, तथा RO सत्यापन के लिए सबमिट करें।'
                : 'Rows show "Not Captured" until filled. Click any parameter row below or the "Capture & Submit" button on the right to open the form, upload/capture photo evidence, and submit to the RO for verification.'}
            </span>
          </div>
        </div>
      )}

      {/* Register Table */}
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

                if (!groupByCategory) {
                  return visibleRecords.map(renderRecordRow);
                }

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
                  const notCapCnt = grp.items.filter((i) => i.lifecycle_status === 'NOT_CAPTURED').length;
                  const pendingRoCnt = grp.items.filter((i) => ['PENDING_RO_CHECK', 'REFERRED_TO_RO'].includes(i.lifecycle_status)).length;
                  const acceptedCnt = grp.items.filter((i) => ['ACCEPTED', 'ACCEPTED_WITH_OBSERVATION'].includes(i.lifecycle_status)).length;
                  const returnedCnt = grp.items.filter((i) => i.lifecycle_status === 'RETURNED_TO_BRANCH').length;

                  return (
                    <React.Fragment key={grp.name}>
                      <tr
                        onClick={() => setExpandedCategory((prev) => (prev === grp.name ? null : grp.name))}
                        className={`border-y border-slate-200 cursor-pointer transition ${
                          isExpanded ? 'bg-blue-50/90' : 'bg-slate-50/90 hover:bg-blue-50/50'
                        }`}
                      >
                        <td colSpan={6} className="py-3 px-5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2.5">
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
                                <span className="px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700 text-[10px] font-semibold">
                                  {notCapCnt} Not Captured
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] font-semibold text-blue-700">
                              {isExpanded
                                ? lang === 'hi'
                                  ? 'बंद करने के लिए क्लिक करें'
                                  : 'Click to collapse'
                                : lang === 'hi'
                                  ? 'खोलने के लिए क्लिक करें'
                                  : 'Click to expand'}
                            </span>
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
