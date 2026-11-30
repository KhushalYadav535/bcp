'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  Camera,
  CheckCircle2,
  HardDrive,
  Layers,
  ShieldAlert,
} from 'lucide-react';
import { apiFetch, API_BASE } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { t } from '@/lib/i18n';
import { GradeBadge, StatusBadge } from '@/components/StatusBadge';
import { ScoreGauge, TrendLineChart } from '@/components/ScoreCharts';
import { EvidenceLightbox } from '@/components/EvidenceLightbox';
import { NavTab } from '@/components/AppShell';

export function DashboardView({ onNavigate }: { onNavigate: (tab: NavTab) => void }) {
  const { lang, activeRole, isOnline } = usePortal();
  const [asOfDate, setAsOfDate] = useState<string>('');
  const [scoringData, setScoringData] = useState<any>(null);
  const [summary, setSummary] = useState<any>(null);
  const [storageUsage, setStorageUsage] = useState<any>(null);
  const [drillBranch, setDrillBranch] = useState<any>(null);
  const [selectedEvidence, setSelectedEvidence] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    if (!isOnline) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const qs = asOfDate ? `?asOf=${encodeURIComponent(new Date(`${asOfDate}T23:59:59Z`).toISOString())}` : '';
      const [sc, reg] = await Promise.all([
        apiFetch<any>(`/api/scoring/dashboard${qs}`),
        apiFetch<any>('/api/registers'),
      ]);
      setScoringData(sc);
      setSummary(reg.summary);

      if (sc.branches?.length > 0) {
        const usage = await apiFetch<any>(`/api/evidence/usage/${sc.branches[0].id}`);
        setStorageUsage(usage);
      }
    } catch {
      // handled cleanly
    } finally {
      setLoading(false);
    }
  }, [asOfDate, isOnline]);

  useEffect(() => {
    loadData();
  }, [loadData, activeRole]);

  const openBranchDrillDown = async (branchId: string) => {
    const qs = asOfDate ? `?asOf=${encodeURIComponent(new Date(`${asOfDate}T23:59:59Z`).toISOString())}` : '';
    const res = await apiFetch<any>(`/api/scoring/branches/${branchId}${qs}`);
    setDrillBranch(res);
  };

  if (loading && !scoringData) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 animate-pulse">
        {[1, 2, 3].map((i) => (
          <div key={i} className="premium-card h-36 bg-white/60" />
        ))}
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
            cappedByCriticalGap={scoringData?.branches?.some((b: any) => b.cappedByCriticalGap)}
            configVersion={scoringData?.scoringConfigVersion ?? 1}
          />

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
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
              </button>
              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    ['RO_CHECKER', 'HO_SUPERVISOR', 'SYSTEM_ADMIN'].includes(activeRole)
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
                    ['HO_SUPERVISOR', 'HO_VIEWER', 'SYSTEM_ADMIN'].includes(activeRole)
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
            <span>Total Perpetual Records</span>
            <Layers className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 mt-2">{summary?.total ?? 0}</div>
          <div className="text-xs text-slate-500 mt-1">Never closed, never deleted</div>
        </div>
        <div className="premium-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Accepted / Compliant</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-2">
            {(summary?.accepted ?? 0) + (summary?.accepted_with_observation ?? 0)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {summary?.accepted_with_observation ?? 0} with observation
          </div>
        </div>
        <div className="premium-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Due for Refresh / Returned</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold text-amber-700 mt-2">
            {(summary?.due_for_refresh ?? 0) + (summary?.returned_to_branch ?? 0)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {summary?.repeat_returns_3x ?? 0} repeat-returned (3x/90d)
          </div>
        </div>
        <div className="premium-card p-4">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Branch Evidence Storage</span>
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
                Compliance Score Trajectory (Point-in-Time Reconstructed)
              </h2>
              <p className="text-xs text-slate-500">
                Mean branch score calculated from immutable accepted decision history
              </p>
            </div>
            <span className="mono-code text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700">
              v{scoringData?.scoringConfigVersion ?? 1}
            </span>
          </div>
          <TrendLineChart data={scoringData?.trends || []} />
        </div>

        <div className="lg:col-span-5 premium-card p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Category Compliance Ranking</h2>
          <div className="space-y-3 pt-1">
            {(scoringData?.categoryRanking || []).map((cat: any) => (
              <div key={cat.category} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">{cat.category}</span>
                  <span className="mono-code font-bold text-slate-900">
                    {cat.meanScore.toFixed(1)}%{' '}
                    <span className="text-slate-400 font-normal">
                      ({cat.acceptedCount}/{cat.totalCount})
                    </span>
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      cat.meanScore >= 85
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

      {/* Region Summary + Branch Scoreboard with HO Viewer Photo Drill-down */}
      <div className="premium-card overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Branch Scoreboard & Management Photo Drill-Down
            </h2>
            <p className="text-xs text-slate-500">
              Click any branch to drill down from score to accepted records and actual stamped evidence photos.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(scoringData?.regions || []).map((r: any) => (
              <span
                key={r.regionId}
                className="px-3 py-1 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700"
              >
                {r.regionCode}: <strong className="text-blue-800">{r.meanScore.toFixed(1)}%</strong>
              </span>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 bg-slate-50/40">
                <th className="py-3 px-5">Branch</th>
                <th className="py-3 px-4">Region / Category</th>
                <th className="py-3 px-4">Score</th>
                <th className="py-3 px-4">Grade</th>
                <th className="py-3 px-4">Accepted Coverage</th>
                <th className="py-3 px-4">Critical Gaps</th>
                <th className="py-3 px-5 text-right">Drill-Down</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(scoringData?.branches || []).map((b: any) => (
                <tr key={b.id} className="hover:bg-blue-50/30 transition">
                  <td className="py-3.5 px-5">
                    <div className="font-bold text-slate-900">{lang === 'hi' && b.name_hi ? b.name_hi : b.name}</div>
                    <div className="text-xs mono-code text-slate-500">{b.code}</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600">
                    <div className="font-semibold text-slate-800">{b.region_name}</div>
                    <div>{b.category}</div>
                  </td>
                  <td className="py-3.5 px-4 font-extrabold text-slate-900 mono-code">
                    {b.score.toFixed(1)}%
                  </td>
                  <td className="py-3.5 px-4">
                    <GradeBadge grade={b.grade} capped={b.cappedByCriticalGap} />
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-700 font-medium">
                    {b.acceptedCount} / {b.totalApplicable} accepted
                  </td>
                  <td className="py-3.5 px-4">
                    {b.criticalGapCount > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                        <ShieldAlert className="w-3.5 h-3.5" /> {b.criticalGapCount} gap(s)
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-emerald-700">Zero critical gaps</span>
                    )}
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => openBranchDrillDown(b.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-blue-700"
                    >
                      Inspect Photos <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Drill-down Panel */}
      {drillBranch && (
        <div className="premium-card p-6 space-y-4 border-blue-200">
          <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                Drill-Down: {drillBranch.branch.code} — {drillBranch.branch.name}
              </h3>
              <p className="text-xs text-slate-500">
                Score: <strong>{drillBranch.score.score}%</strong> (Grade {drillBranch.score.grade}) •
                Scoring Config v{drillBranch.score.scoringConfigVersion}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDrillBranch(null)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
            >
              Close Drill-Down
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {drillBranch.drillDownRecords.map((rec: any) => {
              const token = typeof window !== 'undefined' ? localStorage.getItem('bcp_token') : '';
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
                        {rec.parameter_title}
                      </div>
                    </div>
                    <StatusBadge status={rec.lifecycle_status} lang={lang} />
                  </div>

                  {firstPhoto ? (
                    <button
                      type="button"
                      onClick={() => setSelectedEvidence(firstPhoto)}
                      className="block w-full rounded-lg overflow-hidden border border-slate-200 bg-white group relative"
                    >
                      <img
                        src={`${API_BASE}/api/evidence/${firstPhoto.id}/file?token=${encodeURIComponent(
                          token || ''
                        )}`}
                        alt={rec.record_code}
                        className="w-full h-36 object-cover group-hover:scale-[1.02] transition"
                      />
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-900/80 text-white text-[10px] font-semibold flex items-center gap-1">
                        <Camera className="w-3 h-3" /> Forensics
                      </span>
                    </button>
                  ) : (
                    <div className="h-36 rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-400">
                      No captured evidence photo yet
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <EvidenceLightbox evidence={selectedEvidence} onClose={() => setSelectedEvidence(null)} />
    </div>
  );
}
