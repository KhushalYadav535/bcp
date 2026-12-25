'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  Landmark,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { apiFetch, API_BASE, downloadAuthenticatedBlob } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { STATUS_LABELS, t } from '@/lib/i18n';
import { StatusBadge } from '@/components/StatusBadge';
import { RecordCaptureDrawer } from '@/components/views/RecordCaptureDrawer';
import { getOfflineCache, removeOfflineQueueItem, setOfflineCache } from '@/lib/offlineStore';

function computeStatusStats(items: any[]) {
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

export function RegisterView() {
  const { lang, activeRole, isOnline, offlineQueue, syncOfflineQueue, refreshOfflineQueue } =
    usePortal();
  const [records, setRecords] = useState<any[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [pageInfo, setPageInfo] = useState<{ limit: number; hasMore: boolean } | null>(null);
  const [hierRegions, setHierRegions] = useState<any[]>([]);
  const [hierBranches, setHierBranches] = useState<any[]>([]);
  const [hierCategories, setHierCategories] = useState<Array<{ value: string; labelHi: string }>>([]);
  const [allCategories, setAllCategories] = useState<Array<{ value: string; labelHi: string }>>([]);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [actorFilter, setActorFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [viewMode, setViewMode] = useState<'CARDS' | 'TABLE'>('CARDS');
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const [collapsedTableCats, setCollapsedTableCats] = useState<Record<string, boolean>>({});
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [statementLoading, setStatementLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const reqSeqRef = useRef(0);

  const isHoRole = [
    'HO_SUPERVISOR',
    'HO_APPROVER',
    'HO_VIEWER',
    'SYSTEM_ADMIN',
    'SUPER_ADMIN',
  ].includes(activeRole);
  const isRoOrAuditor = ['RO_CHECKER', 'AUDITOR'].includes(activeRole);
  const useHierarchyMode = isHoRole || isRoOrAuditor;

  const loadRegister = useCallback(async () => {
    const seq = ++reqSeqRef.current;
    const cacheKey = `register:${activeRole}`;
    setLoading(true);
    setLoadError('');
    try {
      if (!isOnline) {
        const cached = await getOfflineCache<any>(cacheKey);
        if (seq !== reqSeqRef.current) return;
        if (cached?.value) {
          const cachedRecs = cached.value.records || [];
          setRecords(cachedRecs);
          setSummary(cached.value.summary || null);
          const catMap = new Map<string, { value: string; labelHi: string }>();
          for (const r of cachedRecs) {
            if (r.category && !catMap.has(r.category)) {
              catMap.set(r.category, { value: r.category, labelHi: r.category_hi || r.category });
            }
          }
          if (catMap.size > 0) {
            setAllCategories((prev) => {
              const m = new Map(prev.map((c) => [c.value, c]));
              catMap.forEach((v, k) => m.set(k, v));
              return Array.from(m.values()).sort((a, b) => a.value.localeCompare(b.value));
            });
          }
        }
        return;
      }

      if (useHierarchyMode && viewMode === 'CARDS' && !selectedBranchId) {
        const params = new URLSearchParams();
        if (selectedRegionId) params.set('regionId', selectedRegionId);
        if (statusFilter) params.set('status', statusFilter);
        if (actorFilter) params.set('actor', actorFilter);
        if (categoryFilter) params.set('category', categoryFilter);
        if (search) params.set('search', search);
        const hRes = await apiFetch<any>(`/api/registers/hierarchy?${params.toString()}`);
        if (seq !== reqSeqRef.current) return;
        const catOpts: Array<{ value: string; labelHi: string }> =
          Array.isArray(hRes.categoryOptions) && hRes.categoryOptions.length > 0
            ? hRes.categoryOptions
            : (hRes.categories || []).filter(Boolean).map((c: string) => ({ value: c, labelHi: c }));
        setHierRegions(hRes.regions || []);
        setHierBranches(hRes.branches || []);
        setHierCategories(catOpts);
        if (catOpts.length > 0) {
          setAllCategories((prev) => {
            const m = new Map(prev.map((c) => [c.value, c]));
            catOpts.forEach((opt) => m.set(opt.value, opt));
            return Array.from(m.values()).sort((a, b) => a.value.localeCompare(b.value));
          });
        }
        setSummary(hRes.summary || null);
        setRecords([]);
        setPageInfo(null);
        return;
      }

      const params = new URLSearchParams();
      if (selectedBranchId) params.set('branchId', selectedBranchId);
      else if (selectedRegionId) params.set('regionId', selectedRegionId);
      if (statusFilter) params.set('status', statusFilter);
      if (actorFilter) params.set('actor', actorFilter);
      if (categoryFilter) params.set('category', categoryFilter);
      if (search) params.set('search', search);

      const res = await apiFetch<any>(`/api/registers?${params.toString()}`);
      if (seq !== reqSeqRef.current) return;
      const loadedRecs = res.records || [];
      setRecords(loadedRecs);
      setSummary(res.summary || null);
      setPageInfo(res.pageInfo || null);
      const catOpts: Array<{ value: string; labelHi: string }> =
        Array.isArray(res.categoryOptions) && res.categoryOptions.length > 0
          ? res.categoryOptions
          : (() => {
              const m = new Map<string, { value: string; labelHi: string }>();
              for (const r of loadedRecs) {
                if (r.category && !m.has(r.category)) {
                  m.set(r.category, { value: r.category, labelHi: r.category_hi || r.category });
                }
              }
              return Array.from(m.values());
            })();
      if (catOpts.length > 0) {
        setAllCategories((prev) => {
          const m = new Map(prev.map((c) => [c.value, c]));
          catOpts.forEach((opt) => m.set(opt.value, opt));
          return Array.from(m.values()).sort((a, b) => a.value.localeCompare(b.value));
        });
      }
      if (!statusFilter && !actorFilter && !search && !selectedBranchId && !selectedRegionId) {
        await setOfflineCache(cacheKey, res);
      }
    } catch (e: any) {
      if (seq === reqSeqRef.current) {
        setLoadError(e?.message || 'Failed to load compliance register.');
      }
    } finally {
      if (seq === reqSeqRef.current) {
        setLoading(false);
      }
    }
  }, [
    activeRole,
    actorFilter,
    categoryFilter,
    isOnline,
    search,
    selectedBranchId,
    selectedRegionId,
    statusFilter,
    useHierarchyMode,
    viewMode,
  ]);

  useEffect(() => {
    setSelectedRegionId(null);
    setSelectedBranchId(null);
    setExpandedCategory(null);
    setCategoryFilter('');
    setHierRegions([]);
    setHierBranches([]);
    setHierCategories([]);
    setAllCategories([]);
    setLoadError('');
    setPageInfo(null);
  }, [activeRole]);

  useEffect(() => {
    loadRegister();
  }, [loadRegister, activeRole]);

  const handleDownloadStatement = async () => {
    const targetBranchId =
      selectedBranchId ||
      hierBranches[0]?.id ||
      records.find((r) => !selectedRegionId || r.region_id === selectedRegionId)?.branch_id ||
      records[0]?.branch_id;
    if (!targetBranchId) return;
    setStatementLoading(true);
    try {
      const res = await apiFetch<{ job: any }>('/api/admin/reports', {
        method: 'POST',
        body: JSON.stringify({
          reportType: 'BRANCH_STATEMENT',
          format: 'PDF',
          params: { branchId: targetBranchId, asOf: new Date().toISOString() },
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
              {(allCategories.length > 0
                ? allCategories
                : hierCategories.length > 0
                  ? hierCategories
                  : (() => {
                      const m = new Map<string, { value: string; labelHi: string }>();
                      for (const r of records) {
                        if (r.category && !m.has(r.category)) {
                          m.set(r.category, { value: r.category, labelHi: r.category_hi || r.category });
                        }
                      }
                      return Array.from(m.values());
                    })()
              ).map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {lang === 'hi' ? cat.labelHi : cat.value}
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
              {([
                'NOT_CAPTURED',
                'PENDING_RO_CHECK',
                'ACCEPTED',
                'ACCEPTED_WITH_OBSERVATION',
                'RETURNED_TO_BRANCH',
                'REFERRED_TO_RO',
                'WITHDRAWN',
              ] as const).map((code) => (
                <option key={code} value={code}>
                  {STATUS_LABELS[code]?.[lang] || code}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by who needs to act"
              value={actorFilter}
              onChange={(e) => setActorFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
            >
              <option value="">{lang === 'hi' ? 'किसे कार्रवाई करनी है (सभी)' : 'Who Needs to Act (All)'}</option>
              <option value="BRANCH">
                {lang === 'hi'
                  ? `शाखा कार्रवाई (${summary ? summary.action_branch ?? 0 : '…'}: वापस ${summary?.returned_to_branch ?? 0}, बाकी ${summary?.not_captured ?? 0})`
                  : `Branch Action Needed (${summary ? summary.action_branch ?? 0 : '…'}: Returned ${summary?.returned_to_branch ?? 0}, Not Captured ${summary?.not_captured ?? 0})`}
              </option>
              <option value="RO">
                {lang === 'hi'
                  ? `RO जांच लंबित (${summary ? summary.action_ro ?? 0 : '…'})`
                  : `RO Check Pending (${summary ? summary.action_ro ?? 0 : '…'})`}
              </option>
              <option value="HO">
                {lang === 'hi'
                  ? `HO एस्केलेशन (${summary ? summary.action_ho ?? 0 : '…'})`
                  : `HO Escalations (${summary ? summary.action_ho ?? 0 : '…'})`}
              </option>
            </select>

            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('CARDS')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${viewMode === 'CARDS'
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
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${viewMode === 'TABLE'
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

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!isOnline}
            onClick={async () => {
              const p = new URLSearchParams();
              if (selectedRegionId) p.set('regionId', selectedRegionId);
              if (selectedBranchId) p.set('branchId', selectedBranchId);
              if (categoryFilter) p.set('category', categoryFilter);
              if (statusFilter) p.set('status', statusFilter);
              const res = await downloadAuthenticatedBlob(
                `/api/reports/exports/register.xlsx?${p.toString()}`,
                'compliance-register.xlsx'
              );
              if (res.queued && typeof window !== 'undefined') {
                window.alert(res.message || 'Large export queued — notification will provide your 24h link.');
              }
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" /> Excel (.xlsx)
          </button>
          <button
            type="button"
            disabled={!isOnline || statementLoading || (!selectedBranchId && hierBranches.length === 0 && records.length === 0)}
            onClick={handleDownloadStatement}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {statementLoading ? (lang === 'hi' ? 'PDF बन रहा है...' : 'Generating PDF...') : t(lang, 'branchStatementPdfBtn')}
          </button>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold">
          {loadError}
        </div>
      )}

      {/* Helpful Role-Aware Navigation Hint Banner */}
      <div className="px-4 py-3 rounded-xl bg-blue-50/90 border border-blue-200 text-xs text-blue-950 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
        <div>
          <span className="font-extrabold">
            {lang === 'hi' ? 'नेविगेशन गाइड:' : 'How to browse:'}{' '}
          </span>
          <span>
            {['HO_SUPERVISOR', 'HO_APPROVER', 'HO_VIEWER', 'SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole)
              ? lang === 'hi'
                ? 'पहले किसी RO कार्ड पर क्लिक करें → फिर शाखा (Branch) कार्ड चुनें → श्रेणी (Category) कार्ड चुनें → और फिर किसी भी पैरामीटर कार्ड पर क्लिक करके विवरण/फ़ॉर्म खोलें।'
                : 'Click an RO card → select a Branch card under that RO → select a Category card → click any parameter card to open details or the compliance form.'
              : ['RO_CHECKER', 'AUDITOR'].includes(activeRole)
                ? lang === 'hi'
                  ? 'पहले किसी शाखा (Branch) कार्ड पर क्लिक करें → फिर श्रेणी (Category) कार्ड चुनें → और किसी भी पैरामीटर कार्ड पर क्लिक करके विवरण देखें।'
                  : 'Click a Branch card under your scope → select a Category card → click any parameter card to view details.'
                : lang === 'hi'
                  ? 'पहले किसी श्रेणी (Category) कार्ड पर क्लिक करें, फिर खुलने वाले आइटम कार्ड पर क्लिक करके फ़ॉर्म भरें व सबमिट करें।'
                  : 'Click a Category card below to view its compliance items as cards, then click any item card to open the form, capture details/photos, and submit to the RO.'}
          </span>
        </div>
      </div>

      {/* CARDS VIEW: Server-Aggregated Hierarchy (HO: RO -> Branch -> Category -> Items | RO/Auditor: Branch -> Category -> Items | Branch: Category -> Items) */}
      {viewMode === 'CARDS' ? (
        loading && hierRegions.length === 0 && hierBranches.length === 0 && records.length === 0 ? (
          <div className="premium-card p-10 text-center text-xs font-semibold text-slate-700">
            {t(lang, 'loadingData')}
          </div>
        ) : (() => {
          const canCapture = ['BRANCH_USER', 'SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole);

          const scrollToTop = () => {
            if (typeof window !== 'undefined') {
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          };

          const handleSelectRegion = (regionId: string | null) => {
            setSelectedRegionId(regionId);
            setSelectedBranchId(null);
            setExpandedCategory(null);
            scrollToTop();
          };

          const handleSelectBranch = (branchId: string | null) => {
            setSelectedBranchId(branchId);
            setExpandedCategory(null);
            scrollToTop();
          };

          const handleSelectCategory = (name: string | null) => {
            setExpandedCategory(name);
            scrollToTop();
          };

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

          // Level 1 (HO/Admin): Server-aggregated RO Cards (all MPGB ROs / Datatrack ROs)
          const activeRoGroup = isHoRole ? hierRegions.find((g) => g.id === selectedRegionId) || null : null;
          if (isHoRole && !selectedBranchId && !activeRoGroup) {
            const q = search.trim().toLowerCase();
            const visibleRos = q
              ? hierRegions.filter(
                  (ro) =>
                    `${ro.code} ${ro.name} ${ro.name_hi || ''}`.toLowerCase().includes(q) ||
                    hierBranches.some((b) => b.region_id === ro.id)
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
              <div className="space-y-4">
                <div className="flex items-center justify-between px-1">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    {lang === 'hi' ? 'क्षेत्रीय कार्यालय चुनें (Regional Offices)' : 'Select Regional Office (RO)'}{' '}
                    ({visibleRos.length})
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {visibleRos.map((ro) => {
                    const pct = ro.total > 0 ? Math.round((ro.acceptedCnt / ro.total) * 100) : 0;
                    return (
                      <button
                        key={ro.id}
                        type="button"
                        onClick={() => handleSelectRegion(ro.id)}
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
                            {lang === 'hi' ? 'शाखाएं देखने के लिए क्लिक करें' : `View ${ro.branchCount} branch(es)`} ({ro.total})
                          </span>
                          <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          }

          // Level 2 (HO after RO selected, OR RO_CHECKER / AUDITOR): Server-aggregated Branch Cards
          if (useHierarchyMode && !selectedBranchId) {
            const qBranch = search.trim().toLowerCase();
            const visibleBranches = hierBranches.filter((br) => {
              if (activeRoGroup && br.region_id !== activeRoGroup.id) return false;
              if (
                qBranch &&
                !`${br.code} ${br.name} ${br.name_hi || ''} ${br.city || ''} ${br.ifsc || ''} ${br.region_code || ''}`
                  .toLowerCase()
                  .includes(qBranch)
              ) {
                return false;
              }
              return true;
            });
            return (
              <section className="space-y-4">
                <div className="premium-card p-4 bg-indigo-50/70 border-indigo-200 space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    {isHoRole && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSelectRegion(null)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-extrabold text-slate-800 shadow-2xs"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          {lang === 'hi' ? 'सभी RO' : 'All ROs'}
                        </button>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                        <span className="px-2.5 py-1 rounded-lg bg-indigo-700 text-white text-xs font-extrabold">
                          {activeRoGroup?.code} • {activeRoGroup?.name}
                        </span>
                      </>
                    )}
                    <span className="text-xs font-bold text-slate-700">
                      {lang === 'hi'
                        ? `शाखा चुनें (${visibleBranches.length})`
                        : `Select Branch (${visibleBranches.length})`}
                    </span>
                  </div>

                  {isHoRole && hierRegions.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-indigo-200/70 max-h-24 overflow-y-auto">
                      {hierRegions.map((ro) => (
                        <button
                          key={ro.id}
                          type="button"
                          onClick={() => handleSelectRegion(ro.id)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${ro.id === activeRoGroup?.id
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
                          onClick={() => handleSelectBranch(br.id)}
                          className="premium-card p-5 text-left transition-all cursor-pointer flex flex-col justify-between gap-4 hover:border-blue-400 hover:shadow-md bg-white group"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 group-hover:bg-teal-700 group-hover:text-white transition flex items-center justify-center shrink-0">
                                <Building2 className="w-5 h-5" />
                              </div>
                              <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-800 text-[11px] font-extrabold">
                                {br.total} {lang === 'hi' ? 'पैरामीटर' : 'Items'}
                              </span>
                            </div>
                            <div>
                              <div className="mono-code text-[11px] font-bold text-teal-700">
                                {br.code} {br.ifsc ? `• ${br.ifsc}` : br.region_code ? `• ${br.region_code}` : ''}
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
                            <span>
                              {lang === 'hi' ? 'श्रेणियां देखने के लिए क्लिक करें' : 'Open branch categories'}
                            </span>
                            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          }

          // Level 3 & 4 (Branch selected OR Branch User): group loaded records (~40 per branch)
          if (loading && records.length === 0) {
            return (
              <div className="premium-card p-10 text-center text-xs font-semibold text-slate-700">
                {t(lang, 'loadingData')}
              </div>
            );
          }

          const qLower = search.trim().toLowerCase();
          const baseRecords = records.filter((r) => {
            if (categoryFilter && r.category !== categoryFilter) return false;
            if (
              qLower &&
              !`${r.record_code} ${r.branch_code} ${r.branch_name} ${r.parameter_code} ${r.parameter_title} ${r.category}`
                .toLowerCase()
                .includes(qLower)
            ) {
              return false;
            }
            return true;
          });

          if (baseRecords.length === 0) {
            return (
              <div className="space-y-4">
                {useHierarchyMode && (
                  <button
                    type="button"
                    onClick={() => handleSelectBranch(null)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-extrabold text-slate-800"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    {lang === 'hi' ? 'सभी शाखाएं' : 'Back to Branches'}
                  </button>
                )}
                <div className="premium-card p-10 text-center text-sm text-slate-600">
                  {t(lang, 'noRecordsMatchMsg')}
                </div>
              </div>
            );
          }

          const activeBranchMeta =
            hierBranches.find((b) => b.id === selectedBranchId) || {
              id: baseRecords[0].branch_id,
              code: baseRecords[0].branch_code,
              name: baseRecords[0].branch_name,
              name_hi: baseRecords[0].branch_name_hi,
            };

          const catGroupsMap = new Map<string, { name: string; nameHi?: string; items: any[] }>();
          for (const rec of baseRecords) {
            const cat = rec.category || 'General';
            if (!catGroupsMap.has(cat)) {
              catGroupsMap.set(cat, { name: cat, nameHi: rec.category_hi, items: [] });
            }
            catGroupsMap.get(cat)!.items.push(rec);
          }
          const categoryGroups = Array.from(catGroupsMap.values());
          const selectedCatGroup = categoryGroups.find((g) => g.name === expandedCategory) || null;
          const needsBranchStep = useHierarchyMode;

          const renderBreadcrumbBar = () => {
            const showBar = isHoRole || needsBranchStep || Boolean(selectedCatGroup);
            if (!showBar) return null;
            return (
              <div className="premium-card p-4 bg-blue-50/80 border-blue-200 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  {isHoRole && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleSelectRegion(null)}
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
                            onClick={() => handleSelectBranch(null)}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold"
                          >
                            {activeRoGroup.code} • {activeRoGroup.name}
                          </button>
                        </>
                      )}
                    </>
                  )}
                  {!isHoRole && needsBranchStep && (
                    <button
                      type="button"
                      onClick={() => handleSelectBranch(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-extrabold text-slate-800 shadow-2xs"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      {lang === 'hi' ? 'सभी शाखाएं' : 'All Branches'}
                    </button>
                  )}
                  {needsBranchStep && (
                    <>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                      <button
                        type="button"
                        onClick={() => handleSelectCategory(null)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-extrabold ${selectedCatGroup
                          ? 'bg-white hover:bg-teal-50 border border-teal-200 text-teal-800'
                          : 'bg-teal-700 text-white'
                          }`}
                      >
                        {activeBranchMeta.code} •{' '}
                        {lang === 'hi' && activeBranchMeta.name_hi
                          ? activeBranchMeta.name_hi
                          : activeBranchMeta.name}
                      </button>
                    </>
                  )}
                  {!needsBranchStep && selectedCatGroup && (
                    <button
                      type="button"
                      onClick={() => handleSelectCategory(null)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-extrabold text-slate-800 shadow-2xs"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      {lang === 'hi' ? 'सभी श्रेणियां' : 'All Categories'}
                    </button>
                  )}
                  {selectedCatGroup && (
                    <>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                      <span className="px-2.5 py-1 rounded-lg bg-blue-700 text-white text-xs font-extrabold">
                        {lang === 'hi' && selectedCatGroup.nameHi ? selectedCatGroup.nameHi : selectedCatGroup.name}
                      </span>
                      <span className="text-xs font-bold text-slate-700">
                        ({selectedCatGroup.items.length}{' '}
                        {lang === 'hi' ? 'आइटम — फ़ॉर्म खोलने के लिए कार्ड पर क्लिक करें' : 'items — click any card to open form'})
                      </span>
                    </>
                  )}
                </div>

                {selectedCatGroup && categoryGroups.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-blue-200/70">
                    {categoryGroups.map((g) => (
                      <button
                        key={g.name}
                        type="button"
                        onClick={() => handleSelectCategory(g.name)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${g.name === selectedCatGroup.name
                          ? 'bg-blue-700 text-white'
                          : 'bg-white/90 text-slate-700 border border-blue-200 hover:bg-blue-100/60'
                          }`}
                      >
                        {lang === 'hi' && g.nameHi ? g.nameHi : g.name} ({g.items.length})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          };

          // Level 3: Category Cards Grid (for selected Branch, or single-branch user)
          if (!selectedCatGroup) {
            return (
              <div className="space-y-5">
                {renderBreadcrumbBar()}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {categoryGroups.map((grp) => {
                    const stats = computeStatusStats(grp.items);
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
                          <span>
                            {lang === 'hi' ? 'आइटम देखने के लिए क्लिक करें' : 'Open category cards'}
                          </span>
                          <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          }

          // Level 4: Parameter Item Cards Grid
          return (
            <section className="space-y-4">
              {renderBreadcrumbBar()}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {selectedCatGroup.items.map((r) => (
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
          );
        })()
      ) : (
        /* TABLE VIEW (Fallback / Optional List Mode) */
        <div className="premium-card overflow-hidden">
          {loading && (
            <div className="px-5 py-2 bg-blue-50 border-b border-blue-200 text-xs font-semibold text-blue-900">
              {t(lang, 'loadingData')}
            </div>
          )}
          {pageInfo?.hasMore && (
            <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs font-semibold text-amber-950">
              {lang === 'hi'
                ? `प्रथम ${records.length} रिकॉर्ड दिखाए जा रहे हैं — अधिक संकीर्ण करने के लिए RO/शाखा या खोज फ़िल्टर उपयोग करें।`
                : `Showing first ${records.length} matching records (${summary?.total ?? 'many'} total) — select an RO/Branch or search to narrow down.`}
            </div>
          )}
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
                  const qLower = search.trim().toLowerCase();
                  const visibleRecords = records.filter((r) => {
                    if (selectedRegionId && (r.region_id || r.region_code || 'UNKNOWN') !== selectedRegionId) return false;
                    if (selectedBranchId && r.branch_id !== selectedBranchId) return false;
                    if (categoryFilter && r.category !== categoryFilter) return false;
                    if (statusFilter && r.lifecycle_status !== statusFilter) return false;
                    if (actorFilter === 'BRANCH' && !(['NOT_CAPTURED', 'RETURNED_TO_BRANCH'].includes(r.lifecycle_status) || r.due_for_refresh)) return false;
                    if (actorFilter === 'RO' && !['PENDING_RO_CHECK', 'REFERRED_TO_RO'].includes(r.lifecycle_status)) return false;
                    if (actorFilter === 'HO' && !(r.return_count_90d >= 3 || r.ro_sla_breached)) return false;
                    if (
                      qLower &&
                      !`${r.record_code} ${r.branch_code} ${r.branch_name} ${r.branch_name_hi || ''} ${r.region_code || ''} ${r.region_name || ''} ${r.parameter_code} ${r.parameter_title} ${r.parameter_title_hi || ''} ${r.category || ''} ${r.category_hi || ''}`
                        .toLowerCase()
                        .includes(qLower)
                    ) {
                      return false;
                    }
                    return true;
                  });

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
                    const isExpanded = !collapsedTableCats[grp.name];
                    return (
                      <React.Fragment key={grp.name}>
                        <tr
                          onClick={() =>
                            setCollapsedTableCats((prev) => ({
                              ...prev,
                              [grp.name]: !prev[grp.name],
                            }))
                          }
                          className={`border-y border-slate-200 cursor-pointer transition ${isExpanded ? 'bg-blue-50/90' : 'bg-slate-50/90 hover:bg-blue-50/50'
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
