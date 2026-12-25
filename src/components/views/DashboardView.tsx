'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronRight,
  Download,
  FolderOpen,
  HardDrive,
  Landmark,
  Layers,
  LayoutGrid,
  List,
  ShieldAlert,
} from 'lucide-react';
import { apiFetch, API_BASE, downloadAuthenticatedBlob } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { t } from '@/lib/i18n';
import { GradeBadge, StatusBadge } from '@/components/StatusBadge';
import { ScoreGauge, TrendLineChart } from '@/components/ScoreCharts';
import { EvidenceLightbox } from '@/components/EvidenceLightbox';
import { EvidenceImage } from '@/components/EvidenceImage';
import { NavTab } from '@/components/AppShell';

export function DashboardView({ onNavigate }: { onNavigate: (tab: NavTab) => void }) {
  const { lang, activeRole, isOnline } = usePortal();
  const [asOfDate, setAsOfDate] = useState<string>('');
  const [scoringData, setScoringData] = useState<any>(null);
  const [summary, setSummary] = useState<any>(null);
  const [storageUsage, setStorageUsage] = useState<any>(null);
  const [drillBranch, setDrillBranch] = useState<any>(null);
  const [selectedEvidence, setSelectedEvidence] = useState<any>(null);
  const [scoreboardMode, setScoreboardMode] = useState<'CARDS' | 'TABLE'>('CARDS');
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [drillCategory, setDrillCategory] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestSeqRef = useRef(0);
  const scoreboardRef = useRef<HTMLDivElement | null>(null);

  const scrollScoreboardIntoView = () => {
    scoreboardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const loadData = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    if (!isOnline) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const qs = asOfDate ? `?asOf=${encodeURIComponent(new Date(`${asOfDate}T23:59:59Z`).toISOString())}` : '';
      const [sc, reg] = await Promise.all([
        apiFetch<any>(`/api/scoring/dashboard${qs}`),
        apiFetch<any>('/api/registers?limit=1'),
      ]);
      if (requestSeqRef.current !== seq) return;
      setScoringData(sc);
      setSummary(reg.summary);

      if (sc.branches?.length > 0) {
        const usage = await apiFetch<any>(`/api/evidence/usage/${sc.branches[0].id}`);
        if (requestSeqRef.current === seq) {
          setStorageUsage(usage);
        }
      } else {
        setStorageUsage(null);
      }
    } catch {
      // handled cleanly
    } finally {
      if (requestSeqRef.current === seq) {
        setLoading(false);
      }
    }
  }, [asOfDate, isOnline]);

  useEffect(() => {
    setScoringData(null);
    setSummary(null);
    setStorageUsage(null);
    setDrillBranch(null);
    setSelectedRegionId(null);
    setDrillCategory(null);
    setLoading(true);
    loadData();
  }, [loadData, activeRole]);

  const openBranchDrillDown = async (branchId: string) => {
    const qs = asOfDate ? `?asOf=${encodeURIComponent(new Date(`${asOfDate}T23:59:59Z`).toISOString())}` : '';
    const res = await apiFetch<any>(`/api/scoring/branches/${branchId}${qs}`);
    setDrillCategory(null);
    setDrillBranch(res);
    scrollScoreboardIntoView();
  };

  if (loading && !scoringData) {
    return (
      <div className="space-y-5">
        <div className="premium-card p-6 flex items-center justify-between gap-4 border-blue-200 bg-blue-50/40">
          <div className="text-sm font-bold text-blue-950">
            {t(lang, 'loadingRoleDashboard')} ({activeRole})
          </div>
          <span className="text-xs text-blue-700 animate-pulse font-semibold">
            Fetching live database metrics
          </span>
        </div>
        <div className="premium-card h-40 bg-white/70 animate-pulse" />
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="premium-card h-28 bg-white/70" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Hero Strip: Point-in-time date selector & live bank score */}
      <div className="premium-card p-6 bg-gradient-to-br from-white via-white to-blue-50/40">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <ScoreGauge
            score={scoringData?.bankScore ?? 0}
            grade={scoringData?.bankGrade ?? 'D'}
            rawGrade={scoringData?.bankRawGrade}
            cappedByCriticalGap={scoringData?.bankCappedByCriticalGap ?? false}
            configVersion={scoringData?.scoringConfigVersion ?? 1}
            lang={lang}
          />

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {activeRole === 'BRANCH_USER' && (
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="px-4 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-extrabold shadow-sm flex items-center justify-center gap-2 transition cursor-pointer shrink-0"
              >
                <ArrowUpRight className="w-4 h-4" />
                {lang === 'hi' ? 'अनुपालन डेटा भरें' : 'Fill Compliance Data'}
              </button>
            )}
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
              <label
                htmlFor="point-in-time-date"
                className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5"
              >
                <Calendar className="w-3.5 h-3.5 text-blue-700" />
                {t(lang, 'scoreAsOf')}
              </label>
              <div className="flex items-center gap-2 mt-1">
                <input
                  id="point-in-time-date"
                  type="date"
                  value={asOfDate}
                  onChange={(e) => setAsOfDate(e.target.value)}
                  className="text-xs font-semibold text-slate-900 bg-transparent focus:outline-none"
                />
                {asOfDate && (
                  <button
                    type="button"
                    onClick={() => setAsOfDate('')}
                    className="text-[11px] text-blue-700 font-bold hover:underline"
                  >
                    Live
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-left hover:bg-amber-100/70 transition"
              >
                <div className="text-[10px] font-bold uppercase text-amber-800">
                  {t(lang, 'branchAction')}
                </div>
                <div className="text-xl font-extrabold text-amber-950 mt-0.5">
                  {summary?.action_branch ?? 0}
                </div>
                <div className="text-[10px] font-semibold text-amber-900/90 mt-0.5">
                  {lang === 'hi' ? 'वापस' : 'Returned'}: {summary?.returned_to_branch ?? 0} •{' '}
                  {lang === 'hi' ? 'बाकी' : 'Not Captured'}: {summary?.not_captured ?? 0}
                </div>
              </button>
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    ['RO_CHECKER', 'HO_SUPERVISOR', 'SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole)
                      ? 'ro_queue'
                      : 'register'
                  )
                }
                className="px-4 py-2.5 rounded-xl bg-blue-50 border border-blue-200 text-left hover:bg-blue-100/70 transition"
              >
                <div className="text-[10px] font-bold uppercase text-blue-800">
                  {t(lang, 'roAction')}
                </div>
                <div className="text-xl font-extrabold text-blue-950 mt-0.5">
                  {summary?.action_ro ?? 0}
                </div>
              </button>
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    ['HO_SUPERVISOR', 'HO_VIEWER', 'SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole)
                      ? 'ho_supervision'
                      : 'register'
                  )
                }
                className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-left hover:bg-rose-100/70 transition"
              >
                <div className="text-[10px] font-bold uppercase text-rose-800">
                  {t(lang, 'hoAction')}
                </div>
                <div className="text-xl font-extrabold text-rose-950 mt-0.5">
                  {summary?.action_ho ?? 0}
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bento KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="premium-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{t(lang, 'totalPerpetualRecords')}</span>
            <Layers className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-2">{summary?.total ?? 0}</div>
          <div className="text-xs text-slate-600 mt-1">{t(lang, 'neverClosedNeverDeleted')}</div>
        </div>
        <div className="premium-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>{t(lang, 'acceptedCompliant')}</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-2">
            {(summary?.accepted ?? 0) + (summary?.accepted_with_observation ?? 0)}
          </div>
          <div className="text-xs text-slate-600 mt-1">
            {summary?.accepted_with_observation ?? 0} {t(lang, 'withObservation')}
          </div>
        </div>
        <div className="premium-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
            <span>{t(lang, 'dueForRefreshReturned')}</span>
            <AlertTriangle className="w-4 h-4 text-amber-700" />
          </div>
          <div className="text-2xl font-extrabold text-amber-700 mt-2">
            {(summary?.due_for_refresh ?? 0) + (summary?.returned_to_branch ?? 0)}
          </div>
          <div className="text-xs text-slate-600 mt-1">
            {summary?.repeat_returns_3x ?? 0} {t(lang, 'repeatReturnedLabel')}
          </div>
        </div>
        <div className="premium-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>{t(lang, 'branchEvidenceStorage')}</span>
            <HardDrive className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-2">
            {storageUsage ? `${storageUsage.usedMb} MB` : '0 MB'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {storageUsage
              ? `${storageUsage.usagePct}% of ${storageUsage.quotaMb} MB • Hot ${storageUsage.tiers?.HOT ?? 0} / Infreq ${storageUsage.tiers?.INFREQUENT ?? 0} / Arch ${storageUsage.tiers?.ARCHIVE ?? 0}`
              : 'Annual quota metered'}
          </div>
        </div>
      </div>

      {/* Trends & Category Ranking */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 premium-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-700" />
                {t(lang, 'scoreTrajectoryTitle')}
              </h2>
              <p className="text-xs text-slate-600">
                {t(lang, 'scoreTrajectorySub')}
              </p>
            </div>
            <span className="mono-code text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
              v{scoringData?.scoringConfigVersion ?? 1}
            </span>
          </div>
          <TrendLineChart data={scoringData?.trends || []} />
        </div>

        <div className="lg:col-span-5 premium-card p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">{t(lang, 'categoryRankingTitle')}</h2>
          <div className="space-y-3 pt-1">
            {(scoringData?.categoryRanking || []).map((cat: any) => (
              <div key={cat.category} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">{cat.category}</span>
                  <span className="mono-code font-bold text-slate-900">
                    {cat.meanScore.toFixed(1)}% score{' '}
                    <span className="text-slate-500 font-normal">
                      • {cat.acceptedCount}/{cat.totalCount} accepted
                    </span>
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${cat.meanScore >= 85
                      ? 'bg-emerald-500'
                      : cat.meanScore >= 65
                        ? 'bg-blue-600'
                        : 'bg-amber-500'
                      }`}
                    style={{ width: `${Math.min(100, cat.meanScore)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Region Summary + Branch Scoreboard with In-Place Card Drill-down */}
      <div ref={scoreboardRef} className="space-y-4 scroll-mt-4">
        <div className="premium-card overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {t(lang, 'branchScoreboardTitle')}
              </h2>
              <p className="text-xs text-slate-600">
                {t(lang, 'branchScoreboardSub')}
              </p>
            </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadAuthenticatedBlob('/api/reports/exports/scoreboard.xlsx', 'scoreboard.xlsx')
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
                >
                  <Download className="w-3.5 h-3.5" /> Excel (.xlsx)
                </button>
                <div className="flex flex-wrap gap-1.5">
                {(scoringData?.regions || []).map((r: any) => (
                  <span
                    key={r.regionId}
                    className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700"
                  >
                    {r.regionCode}: <strong className="text-blue-800">{r.meanScore.toFixed(1)}%</strong>
                  </span>
                ))}
              </div>
              {!drillBranch && (
                <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setScoreboardMode('CARDS')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                      scoreboardMode === 'CARDS'
                        ? 'bg-blue-700 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    {lang === 'hi' ? 'कार्ड्स' : 'Cards'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setScoreboardMode('TABLE')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                      scoreboardMode === 'TABLE'
                        ? 'bg-blue-700 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    {lang === 'hi' ? 'सूची' : 'Table'}
                  </button>
                </div>
              )}
              </div>
          </div>

          {drillBranch ? (() => {
            const catMap = new Map<string, any[]>();
            for (const rec of drillBranch.drillDownRecords || []) {
              const cat = rec.category || 'General';
              if (!catMap.has(cat)) catMap.set(cat, []);
              catMap.get(cat)!.push(rec);
            }
            const catGroups = Array.from(catMap.entries()).map(([name, items]) => ({ name, items }));
            const activeCat = catGroups.find((c) => c.name === drillCategory) || null;
            const token = typeof window !== 'undefined' ? localStorage.getItem('bcp_token') : '';

            return (
              <div className="p-5 space-y-4">
                <div className="p-4 rounded-xl bg-blue-50/80 border border-blue-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setDrillBranch(null);
                        setDrillCategory(null);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 font-extrabold text-slate-800"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      {lang === 'hi' ? 'सभी शाखाएं' : 'Back to Branches'}
                    </button>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                    <button
                      type="button"
                      onClick={() => setDrillCategory(null)}
                      className={`px-2.5 py-1 rounded-lg font-extrabold ${
                        activeCat
                          ? 'bg-white border border-teal-200 text-teal-800 hover:bg-teal-50'
                          : 'bg-teal-700 text-white'
                      }`}
                    >
                      {drillBranch.branch.code} — {drillBranch.branch.name}
                    </button>
                    {activeCat && (
                      <>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                        <span className="px-2.5 py-1 rounded-lg bg-blue-700 text-white font-extrabold">
                          {activeCat.name}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="text-xs text-slate-700">
                    {t(lang, 'scoreCol')}: <strong>{drillBranch.score.score}%</strong> (Grade {drillBranch.score.grade}) •{' '}
                    {t(lang, 'scoringVersion')} v{drillBranch.score.scoringConfigVersion}
                  </div>
                </div>

                {!activeCat ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {catGroups.map((grp) => {
                      const acceptedCnt = grp.items.filter((i) =>
                        ['ACCEPTED', 'ACCEPTED_WITH_OBSERVATION'].includes(i.lifecycle_status)
                      ).length;
                      const photoCnt = grp.items.filter((i) =>
                        (i.evidence || []).some((e: any) => e.mime_type?.startsWith('image/'))
                      ).length;
                      return (
                        <button
                          key={grp.name}
                          type="button"
                          onClick={() => {
                            setDrillCategory(grp.name);
                            scrollScoreboardIntoView();
                          }}
                          className="p-5 rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:shadow-md text-left transition flex flex-col justify-between gap-3 group"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 group-hover:bg-blue-700 group-hover:text-white transition flex items-center justify-center shrink-0">
                              <FolderOpen className="w-5 h-5" />
                            </div>
                            <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-extrabold text-slate-800">
                              {grp.items.length} {lang === 'hi' ? 'मद' : 'Items'}
                            </span>
                          </div>
                          <div>
                            <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-blue-800">
                              {grp.name}
                            </h3>
                            <div className="flex flex-wrap gap-1.5 mt-2 text-[10px] font-bold">
                              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                {acceptedCnt} Accepted
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                                {photoCnt} Photos
                              </span>
                            </div>
                          </div>
                          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-700">
                            <span>{lang === 'hi' ? 'फ़ोटो कार्ड खोलें' : 'Inspect category'}</span>
                            <ArrowRight className="w-4 h-4" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {catGroups.length > 1 && (
                      <div className="flex flex-wrap gap-1.5">
                        {catGroups.map((grp) => (
                          <button
                            key={grp.name}
                            type="button"
                            onClick={() => setDrillCategory(grp.name)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                              grp.name === activeCat.name
                                ? 'bg-blue-700 text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            {grp.name} ({grp.items.length})
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {activeCat.items.map((rec: any) => {
                        const firstPhoto = (rec.evidence || []).find((e: any) =>
                          e.mime_type?.startsWith('image/')
                        );
                        return (
                          <div
                            key={rec.record_id}
                            className="rounded-xl border border-slate-200 p-4 bg-slate-50/50 space-y-3"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-[11px] mono-code font-bold text-blue-700">
                                  {rec.record_code}
                                </div>
                                <div className="text-xs font-bold text-slate-900 mt-0.5">
                                  {lang === 'hi' && rec.parameter_title_hi
                                    ? rec.parameter_title_hi
                                    : rec.parameter_title}
                                </div>
                              </div>
                              <StatusBadge status={rec.lifecycle_status} lang={lang} />
                            </div>
                            {firstPhoto ? (
                              <button
                                type="button"
                                onClick={() => setSelectedEvidence(firstPhoto)}
                                className="block w-full h-36 rounded-lg overflow-hidden border border-slate-200 bg-white group relative"
                              >
                                <EvidenceImage
                                  evidenceId={firstPhoto.id}
                                  signedUrl={firstPhoto.signedUrl}
                                  alt={rec.record_code}
                                  retryLabel={t(lang, 'retryPhoto')}
                                  failedLabel={t(lang, 'photoUnavailable')}
                                  className="w-full h-36 object-cover group-hover:scale-[1.02] transition"
                                />
                                <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-900/80 text-white text-[10px] font-semibold flex items-center gap-1">
                                  <Camera className="w-3 h-3" /> Forensics
                                </span>
                              </button>
                            ) : (
                              <div className="h-36 rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-600">
                                {t(lang, 'noCapturedEvidenceYet')}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })() : scoreboardMode === 'TABLE' ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-600 bg-slate-50/40">
                    <th className="py-3 px-5">{t(lang, 'branchCol')}</th>
                    <th className="py-3 px-4">{t(lang, 'regionCatCol')}</th>
                    <th className="py-3 px-4">{t(lang, 'scoreCol')}</th>
                    <th className="py-3 px-4">{t(lang, 'gradeCol')}</th>
                    <th className="py-3 px-4">{t(lang, 'acceptedCoverageCol')}</th>
                    <th className="py-3 px-4">{t(lang, 'criticalGapsCol')}</th>
                    <th className="py-3 px-5 text-right">{t(lang, 'drillDownCol')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(scoringData?.branches || []).map((b: any) => (
                    <tr key={b.id} className="hover:bg-blue-50/30 transition">
                      <td className="py-3.5 px-5">
                        <div className="font-bold text-slate-900">{lang === 'hi' && b.name_hi ? b.name_hi : b.name}</div>
                        <div className="text-xs mono-code text-slate-600">{b.code}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        <div className="font-semibold text-slate-800">{b.region_name}</div>
                        <div>{b.category}</div>
                      </td>
                      <td className="py-3.5 px-4 font-extrabold text-slate-900 mono-code">
                        {b.score.toFixed(1)}%
                      </td>
                      <td className="py-3.5 px-4">
                        <GradeBadge grade={b.grade} capped={b.cappedByCriticalGap} lang={lang} />
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 font-medium">
                        {b.acceptedCount} / {b.totalApplicable} {lang === 'hi' ? 'स्वीकृत' : 'accepted'}
                      </td>
                      <td className="py-3.5 px-4">
                        {b.criticalGapCount > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                            <ShieldAlert className="w-3.5 h-3.5" /> {b.criticalGapCount} {lang === 'hi' ? 'अंतर' : 'gap(s)'}
                          </span>
                        ) : (
                          <span className="text-xs font-semibold text-emerald-700">{t(lang, 'zeroCriticalGaps')}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => openBranchDrillDown(b.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-blue-700"
                        >
                          {t(lang, 'inspectPhotos')} <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (() => {
            const isHoRole = [
              'HO_SUPERVISOR',
              'HO_APPROVER',
              'HO_VIEWER',
              'SYSTEM_ADMIN',
              'SUPER_ADMIN',
            ].includes(activeRole);
            const regionList: any[] = scoringData?.regions || [];
            const branchList: any[] = scoringData?.branches || [];
            const needsRegionStep = isHoRole && regionList.length > 0 && !selectedRegionId;
            const visibleBranches =
              isHoRole && selectedRegionId
                ? branchList.filter((b) => b.region_id === selectedRegionId)
                : branchList;
            const activeRegion = regionList.find((r) => r.regionId === selectedRegionId) || null;

            if (needsRegionStep) {
              return (
                <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {regionList.map((r) => (
                    <button
                      key={r.regionId}
                      type="button"
                      onClick={() => {
                        setSelectedRegionId(r.regionId);
                        scrollScoreboardIntoView();
                      }}
                      className="p-5 rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:shadow-md text-left transition flex flex-col justify-between gap-4 group"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 group-hover:bg-indigo-700 group-hover:text-white transition flex items-center justify-center shrink-0">
                            <Landmark className="w-5 h-5" />
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-extrabold text-slate-800">
                            {r.branchCount} {r.branchCount === 1 ? 'Branch' : 'Branches'}
                          </span>
                        </div>
                        <div>
                          <div className="mono-code text-[11px] font-bold text-indigo-700">{r.regionCode}</div>
                          <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-blue-800 mt-0.5">
                            {r.regionName}
                          </h3>
                          <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full bg-emerald-600 transition-all"
                              style={{ width: `${Math.min(100, r.meanScore || 0)}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-extrabold mono-code text-slate-900">
                            {(r.meanScore || 0).toFixed(1)}% avg
                          </span>
                          {r.criticalGapBranches > 0 ? (
                            <span className="text-rose-700 font-bold">
                              {r.criticalGapBranches} w/ critical gap
                            </span>
                          ) : (
                            <span className="text-emerald-700 font-semibold">{t(lang, 'zeroCriticalGaps')}</span>
                          )}
                        </div>
                      </div>
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-700">
                        <span>{lang === 'hi' ? 'शाखाएं देखें' : 'View branches'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </div>
                    </button>
                  ))}
                </div>
              );
            }

            return (
              <div className="p-5 space-y-4">
                {isHoRole && activeRegion && (
                  <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setSelectedRegionId(null)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-300 font-extrabold text-slate-800 hover:bg-slate-100"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      {lang === 'hi' ? 'सभी RO' : 'All ROs'}
                    </button>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-700 text-white font-extrabold">
                      {activeRegion.regionCode} • {activeRegion.regionName}
                    </span>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {visibleBranches.map((b: any) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => openBranchDrillDown(b.id)}
                      className="p-5 rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:shadow-md text-left transition flex flex-col justify-between gap-3.5 group"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-teal-700 group-hover:bg-teal-700 group-hover:text-white transition flex items-center justify-center shrink-0">
                            <Building2 className="w-5 h-5" />
                          </div>
                          <GradeBadge grade={b.grade} capped={b.cappedByCriticalGap} lang={lang} />
                        </div>
                        <div>
                          <div className="mono-code text-[11px] font-bold text-teal-700">
                            {b.code} • {b.region_code}
                          </div>
                          <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-blue-800 mt-0.5 leading-snug">
                            {lang === 'hi' && b.name_hi ? b.name_hi : b.name}
                          </h3>
                          <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full bg-emerald-600 transition-all"
                              style={{ width: `${Math.min(100, b.score || 0)}%` }}
                            />
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-extrabold mono-code text-slate-900">{b.score.toFixed(1)}%</span>
                          <span className="text-slate-600 font-medium">
                            {b.acceptedCount}/{b.totalApplicable} {lang === 'hi' ? 'स्वीकृत' : 'accepted'}
                          </span>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-700">
                        <span>{t(lang, 'inspectPhotos')}</span>
                        <ArrowRight className="w-4 h-4" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      <EvidenceLightbox evidence={selectedEvidence} onClose={() => setSelectedEvidence(null)} />
    </div>
  );
}
