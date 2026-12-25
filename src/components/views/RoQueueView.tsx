'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronRight,
  Download,
  Eye,
  FolderOpen,
  LayoutGrid,
  List,
  MessageSquarePlus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiFetch, API_BASE, downloadAuthenticatedBlob } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { localizeMessage, RESPONSE_TYPE_LABELS, t } from '@/lib/i18n';
import { StatusBadge } from '@/components/StatusBadge';
import { EvidenceLightbox } from '@/components/EvidenceLightbox';
import { EvidenceImage } from '@/components/EvidenceImage';
import { FieldChangeRequestsPanel } from '@/components/views/FieldChangeRequestsPanel';

const RETURN_REASONS = [
  'BLURRY_IMAGE',
  'MISSING_TIMESTAMP',
  'OUTSIDE_GEOFENCE',
  'INCOMPLETE_CHECKLIST',
  'MISMATCHED_DOCUMENT',
  'OBSERVATION_UNRESOLVED',
];

export function RoQueueView() {
  const { user, lang, activeRole } = usePortal();
  const [queue, setQueue] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [queueMode, setQueueMode] = useState<'CARDS' | 'LIST'>('CARDS');
  const [showChangeReqs, setShowChangeReqs] = useState(false);
  const [vacantSeatsCount, setVacantSeatsCount] = useState(0);
  const [vacantSeatsList, setVacantSeatsList] = useState<any[]>([]);
  const [showVacantDetails, setShowVacantDetails] = useState(false);
  const [selectedBranchId, setSelectedBranchId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [decisionMode, setDecisionMode] = useState<'ACCEPT' | 'ACCEPT_WITH_OBSERVATION' | 'RETURN'>('ACCEPT');
  const [reasonCode, setReasonCode] = useState(RETURN_REASONS[0]);
  const [comment, setComment] = useState('');
  const [lightboxEv, setLightboxEv] = useState<any>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ queue: any[] }>('/api/review/ro-queue');
      setQueue(res.queue || []);
      apiFetch<{ vacantCount: number; vacantSeats?: any[] }>('/api/seats/vacancy-alerts')
        .then((v) => {
          setVacantSeatsCount(v.vacantCount || 0);
          setVacantSeatsList(v.vacantSeats || []);
        })
        .catch(() => { });
      if (res.queue?.length > 0) {
        setSelectedId((prev) =>
          prev && res.queue.some((q) => q.id === prev) ? prev : res.queue[0].id
        );
      } else {
        setSelectedId(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setQueue([]);
    setSelectedId(null);
    setCheckedIds([]);
    setSelectedBranchId(null);
    setSelectedCategory(null);
    loadQueue();
  }, [loadQueue, activeRole]);

  useEffect(() => {
    if (selectedBranchId && !queue.some((q) => q.branch_id === selectedBranchId)) {
      setSelectedBranchId(null);
      setSelectedCategory(null);
      return;
    }
    if (
      selectedBranchId &&
      selectedCategory &&
      !queue.some((q) => q.branch_id === selectedBranchId && (q.category || 'General') === selectedCategory)
    ) {
      setSelectedCategory(null);
    }
  }, [queue, selectedBranchId, selectedCategory]);

  const current = queue.find((q) => q.id === selectedId) || null;
  const isSelfSubmitted = current?.latest_version?.submitted_by === user?.id;

  const toggleBulk = (id: string) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkAccept = async () => {
    setError('');
    setFeedback('');
    const unflaggedIds = queue
      .filter((q) => {
        if (!checkedIds.includes(q.id)) return false;
        const hasFlag = (q.latest_evidence || []).some((e: any) => e.has_flags);
        const selfSub = q.latest_version?.submitted_by === user?.id;
        return !hasFlag && !selfSub;
      })
      .map((q) => q.id);

    if (unflaggedIds.length === 0) {
      setError('Select at least one unflagged record not submitted by yourself.');
      return;
    }

    const res = await apiFetch<{ results: any[] }>('/api/review/ro/bulk-accept', {
      method: 'POST',
      body: JSON.stringify({ recordIds: unflaggedIds }),
    });
    const okCount = res.results.filter((r) => r.success).length;
    setFeedback(`Bulk accepted ${okCount} unflagged record(s).`);
    setCheckedIds([]);
    await loadQueue();
  };

  const handleDecide = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!current) return;
    setError('');
    setFeedback('');
    if (decisionMode !== 'ACCEPT' && comment.trim().length < 3) {
      setError(
        lang === 'hi'
          ? 'वापस भेजने या टिप्पणी के साथ स्वीकार करने के लिए कम से कम 3 अक्षर का कमेंट अनिवार्य है।'
          : 'Mandatory comment (min 3 characters) is required when returning or accepting with observation.'
      );
      return;
    }
    try {
      const res = await apiFetch<any>(`/api/review/ro/${current.id}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          decisionType: decisionMode,
          reasonCode: decisionMode === 'RETURN' ? reasonCode : undefined,
          comment,
        }),
      });
      setFeedback(
        `Decision recorded: ${res.resultingStatus}${res.repeatAlertTriggered ? ' (3x in 90d alert dispatched to HO!)' : ''
        }`
      );
      setComment('');
      await loadQueue();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const token = typeof window !== 'undefined' ? localStorage.getItem('bcp_token') || '' : '';

  return (
    <div className="space-y-5">
      {vacantSeatsCount > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 font-semibold">
            <span>
              {lang === 'hi'
                ? `चेतावनी: इस क्षेत्रीय कार्यालय में ${vacantSeatsCount} सीट(सीटें) रिक्त हैं।`
                : `Seat Vacancy Alert: ${vacantSeatsCount} operational seat(s) in your scope currently have no active holder assigned.`}
            </span>
            {vacantSeatsList.length > 0 && (
              <button
                type="button"
                onClick={() => setShowVacantDetails((v) => !v)}
                className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[11px] font-bold"
              >
                {showVacantDetails
                  ? lang === 'hi'
                    ? 'सूची छिपाएँ'
                    : 'Hide Vacant List'
                  : lang === 'hi'
                    ? 'रिक्त सीटें देखें'
                    : 'View Vacant Branches'}
              </button>
            )}
          </div>
          {showVacantDetails && vacantSeatsList.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-amber-200/80">
              {vacantSeatsList.slice(0, 24).map((vs: any) => (
                <span
                  key={vs.id}
                  className="mono-code text-[11px] px-2 py-0.5 rounded bg-white border border-amber-200 text-amber-900"
                >
                  {vs.seat_code} {vs.branch_name ? `(${vs.branch_name})` : ''}
                </span>
              ))}
              {vacantSeatsList.length > 24 && (
                <span className="text-[11px] font-semibold text-amber-800 px-1 py-0.5">
                  +{vacantSeatsList.length - 24} more (open Seats & Transfers tab)
                </span>
              )}
            </div>
          )}
        </div>
      )}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {feedback}
        </div>
      )}
      {error && (
        <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold">
          {localizeMessage(error, lang)}
        </div>
      )}

      {showChangeReqs && <FieldChangeRequestsPanel />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Queue Panel (Card Drill-Down: Branch → Category → Items, with All List toggle) */}
        <div className="lg:col-span-4 premium-card overflow-hidden flex flex-col max-h-[78vh]">
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-2.5">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                {t(lang, 'checkingQueueTitle')} ({queue.length})
              </h2>
              <p className="text-[11px] text-slate-600">{t(lang, 'hoReferredFirstHint')}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowChangeReqs((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold whitespace-nowrap ${showChangeReqs
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                  }`}
              >
                Change Requests
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadAuthenticatedBlob('/api/reports/exports/ro-queue.xlsx', 'ro-queue.xlsx')
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold whitespace-nowrap"
                title="Download RO Queue Excel (.xlsx)"
              >
                <Download className="w-3 h-3" /> .xlsx
              </button>
              <button
                type="button"
                disabled={checkedIds.length === 0}
                onClick={handleBulkAccept}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold disabled:opacity-40 whitespace-nowrap"
              >
                {t(lang, 'bulkAcceptClean')} ({checkedIds.length})
              </button>
            </div>
            {queue.length > 0 && (
              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setQueueMode('CARDS')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${queueMode === 'CARDS'
                    ? 'bg-blue-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  <LayoutGrid className="w-3 h-3" />
                  {lang === 'hi' ? 'कार्ड्स' : 'Branch Cards'}
                </button>
                <button
                  type="button"
                  onClick={() => setQueueMode('LIST')}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${queueMode === 'LIST'
                    ? 'bg-blue-700 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  <List className="w-3 h-3" />
                  {lang === 'hi' ? 'सभी सूची' : 'All Items'}
                </button>
              </div>
            )}
          </div>

          <div className="overflow-y-auto flex-1">
            {loading && queue.length === 0 ? (
              <div className="p-6 text-xs text-slate-600 text-center animate-pulse">
                {t(lang, 'loadingQueue')}
              </div>
            ) : queue.length === 0 ? (
              <div className="p-8 text-xs text-slate-600 text-center">
                {t(lang, 'queueEmptyMsg')}
              </div>
            ) : queueMode === 'LIST' ? (
              <div className="divide-y divide-slate-100">
                {queue.map((q) => {
                  const flagged = (q.latest_evidence || []).some((e: any) => e.has_flags);
                  const selfSub = q.latest_version?.submitted_by === user?.id;
                  const active = q.id === current?.id;
                  return (
                    <div
                      key={q.id}
                      className={`p-3.5 flex items-start gap-2.5 cursor-pointer transition ${active ? 'bg-blue-50/80 border-l-4 border-blue-700' : 'hover:bg-slate-50'
                        }`}
                      onClick={() => setSelectedId(q.id)}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Select ${q.record_code} for bulk accept`}
                        disabled={flagged || selfSub}
                        checked={checkedIds.includes(q.id)}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleBulk(q.id)}
                        className="mt-1 rounded border-slate-300 disabled:opacity-30"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="mono-code text-xs font-bold text-blue-800">
                            {q.record_code}
                          </span>
                          {q.lifecycle_status === 'REFERRED_TO_RO' && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                              HO REFERRED
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {q.parameter_title}
                        </div>
                        <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-500">
                          <span>{q.branch_code}</span>
                          {flagged && (
                            <span className="text-rose-700 font-bold flex items-center gap-0.5">
                              <ShieldAlert className="w-3 h-3" /> Flagged
                            </span>
                          )}
                          {q.ro_sla_breached && (
                            <span className="text-amber-700 font-bold">SLA Breached</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (() => {
              const branchMap = new Map<
                string,
                { id: string; code: string; name: string; regionCode?: string; items: any[] }
              >();
              for (const q of queue) {
                const bid = q.branch_id || q.branch_code;
                if (!branchMap.has(bid)) {
                  branchMap.set(bid, {
                    id: bid,
                    code: q.branch_code,
                    name: q.branch_name,
                    regionCode: q.region_code,
                    items: [],
                  });
                }
                branchMap.get(bid)!.items.push(q);
              }
              const branches = Array.from(branchMap.values()).sort((a, b) => a.code.localeCompare(b.code));
              const activeBranch = branches.find((b) => b.id === selectedBranchId) || null;

              const summarize = (items: any[]) => ({
                total: items.length,
                flagged: items.filter((i) => (i.latest_evidence || []).some((e: any) => e.has_flags)).length,
                referred: items.filter((i) => i.lifecycle_status === 'REFERRED_TO_RO').length,
                sla: items.filter((i) => i.ro_sla_breached).length,
              });

              // Level 1: Branch Cards
              if (!activeBranch) {
                return (
                  <div className="p-3 space-y-2.5">
                    <div className="px-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                      {lang === 'hi' ? 'शाखा चुनें' : 'Select Branch'} ({branches.length})
                    </div>
                    {branches.map((br) => {
                      const s = summarize(br.items);
                      return (
                        <button
                          key={br.id}
                          type="button"
                          onClick={() => {
                            setSelectedBranchId(br.id);
                            setSelectedCategory(null);
                          }}
                          className="w-full p-3.5 rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:shadow-sm text-left transition space-y-2 group"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-teal-50 border border-teal-200 text-teal-700 group-hover:bg-teal-700 group-hover:text-white transition flex items-center justify-center shrink-0">
                                <Building2 className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="mono-code text-[10px] font-bold text-teal-700">
                                  {br.code} {br.regionCode ? `• ${br.regionCode}` : ''}
                                </div>
                                <div className="text-xs font-extrabold text-slate-900 truncate">
                                  {br.name}
                                </div>
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold shrink-0">
                              {s.total}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                            <div className="flex flex-wrap gap-1">
                              {s.referred > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold">
                                  {s.referred} HO Ref
                                </span>
                              )}
                              {s.flagged > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">
                                  {s.flagged} Flagged
                                </span>
                              )}
                              {s.sla > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
                                  {s.sla} SLA
                                </span>
                              )}
                            </div>
                            <span className="inline-flex items-center gap-0.5 font-bold text-blue-700">
                              {lang === 'hi' ? 'खोलें' : 'Open'} <ArrowRight className="w-3 h-3" />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              }

              const catMap = new Map<string, any[]>();
              for (const q of activeBranch.items) {
                const cat = q.category || 'General';
                if (!catMap.has(cat)) catMap.set(cat, []);
                catMap.get(cat)!.push(q);
              }
              const categories = Array.from(catMap.entries()).map(([name, items]) => ({ name, items }));
              const activeCat = categories.find((c) => c.name === selectedCategory) || null;

              const queueBreadcrumb = (
                <div className="p-2.5 rounded-xl bg-blue-50/80 border border-blue-200 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBranchId(null);
                        setSelectedCategory(null);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-300 font-bold text-slate-800 hover:bg-slate-100"
                    >
                      <ArrowLeft className="w-3 h-3" />
                      {lang === 'hi' ? 'सभी शाखाएं' : 'Branches'}
                    </button>
                    <ChevronRight className="w-3 h-3 text-slate-400" />
                    <button
                      type="button"
                      onClick={() => setSelectedCategory(null)}
                      className={`px-2 py-1 rounded-lg font-bold ${activeCat
                        ? 'bg-white border border-teal-200 text-teal-800 hover:bg-teal-50'
                        : 'bg-teal-700 text-white'
                        }`}
                    >
                      {activeBranch.code}
                    </button>
                    {activeCat && (
                      <>
                        <ChevronRight className="w-3 h-3 text-slate-400" />
                        <span className="px-2 py-1 rounded-lg bg-blue-700 text-white font-bold truncate max-w-[140px]">
                          {activeCat.name}
                        </span>
                      </>
                    )}
                  </div>
                  {!activeCat && branches.length > 1 && (
                    <div className="flex flex-wrap gap-1 pt-1 border-t border-blue-200/70">
                      {branches.map((br) => (
                        <button
                          key={br.id}
                          type="button"
                          onClick={() => {
                            setSelectedBranchId(br.id);
                            setSelectedCategory(null);
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${br.id === activeBranch.id
                            ? 'bg-teal-700 text-white'
                            : 'bg-white border border-blue-200 text-slate-700'
                            }`}
                        >
                          {br.code} ({br.items.length})
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );

              // Level 2: Category Cards under selected Branch
              if (!activeCat) {
                return (
                  <div className="p-3 space-y-2.5">
                    {queueBreadcrumb}
                    {categories.map((cat) => {
                      const s = summarize(cat.items);
                      return (
                        <button
                          key={cat.name}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(cat.name);
                            if (cat.items.length > 0 && !cat.items.some((i) => i.id === selectedId)) {
                              setSelectedId(cat.items[0].id);
                            }
                          }}
                          className="w-full p-3.5 rounded-xl border border-slate-200 bg-white hover:border-blue-400 hover:shadow-sm text-left transition space-y-2 group"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200 text-blue-700 group-hover:bg-blue-700 group-hover:text-white transition flex items-center justify-center shrink-0">
                                <FolderOpen className="w-4 h-4" />
                              </div>
                              <div className="text-xs font-extrabold text-slate-900 leading-snug">
                                {cat.name}
                              </div>
                            </div>
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-800 text-[10px] font-extrabold shrink-0">
                              {s.total}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                            <div className="flex flex-wrap gap-1">
                              {s.referred > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold">
                                  {s.referred} HO Ref
                                </span>
                              )}
                              {s.flagged > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold">
                                  {s.flagged} Flagged
                                </span>
                              )}
                            </div>
                            <span className="inline-flex items-center gap-0.5 font-bold text-blue-700">
                              {lang === 'hi' ? 'मद देखें' : 'View items'} <ArrowRight className="w-3 h-3" />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              }

              // Level 3: Pending Item Cards
              return (
                <div className="p-3 space-y-2.5">
                  {queueBreadcrumb}
                  {activeCat.items.map((q) => {
                    const flagged = (q.latest_evidence || []).some((e: any) => e.has_flags);
                    const selfSub = q.latest_version?.submitted_by === user?.id;
                    const active = q.id === current?.id;
                    return (
                      <div
                        key={q.id}
                        onClick={() => setSelectedId(q.id)}
                        className={`p-3.5 rounded-xl border transition cursor-pointer flex items-start gap-2.5 ${active
                          ? 'bg-blue-50/90 border-blue-500 shadow-xs'
                          : 'bg-white border-slate-200 hover:border-blue-300'
                          }`}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Select ${q.record_code} for bulk accept`}
                          disabled={flagged || selfSub}
                          checked={checkedIds.includes(q.id)}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => toggleBulk(q.id)}
                          className="mt-0.5 rounded border-slate-300 disabled:opacity-30"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="mono-code text-[11px] font-bold text-blue-800">
                              {q.record_code}
                            </span>
                            {q.lifecycle_status === 'REFERRED_TO_RO' && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                                HO REFERRED
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-extrabold text-slate-900 leading-snug">
                            {q.parameter_title}
                          </div>
                          <div className="flex items-center gap-2 flex-wrap text-[10px] text-slate-600">
                            <span>v{q.latest_version?.version_number || 1}</span>
                            {flagged && (
                              <span className="text-rose-700 font-bold flex items-center gap-0.5">
                                <ShieldAlert className="w-3 h-3" /> Flagged
                              </span>
                            )}
                            {q.ro_sla_breached && (
                              <span className="text-amber-700 font-bold">SLA Breached</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        </div>

        {/* Right Side-by-Side Comparison & Decision Panel */}
        <div className="lg:col-span-8 space-y-5">
          {current ? (
            <div className="premium-card p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="mono-code text-xs font-bold px-2.5 py-0.5 rounded bg-blue-100 text-blue-900">
                      {current.record_code}
                    </span>
                    <StatusBadge status={current.lifecycle_status} lang={lang} />
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 mt-1.5">
                    {current.parameter_title}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {current.branch_name} ({current.region_name}) • Submitted by{' '}
                    <strong>{current.latest_version?.submitted_by_name}</strong>
                  </p>
                </div>
              </div>

              {isSelfSubmitted && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                  {t(lang, 'selfCheckBlocked')} — Decision controls disabled to enforce Maker-Checker.
                </div>
              )}

              {/* Side-by-Side Comparison */}
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  {t(lang, 'sideBySide')}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Latest Capture */}
                  <div className="rounded-2xl border-2 border-blue-200 bg-blue-50/20 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-blue-900 uppercase">
                        {t(lang, 'latestCapture')} (v{current.latest_version?.version_number})
                      </span>
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 text-[11px] font-bold">
                        {current.latest_version?.response_type}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600">
                      {current.latest_version?.submitted_at
                        ? new Date(current.latest_version.submitted_at).toLocaleString()
                        : ''}
                    </div>
                    {(current.latest_evidence || []).map((ev: any) => (
                      <div key={ev.id} className="space-y-2">
                        {ev.mime_type?.startsWith('image/') && (
                          <button
                            type="button"
                            onClick={() => setLightboxEv(ev)}
                            className="w-full h-44 rounded-xl overflow-hidden border border-slate-200 bg-white relative group block"
                          >
                            <EvidenceImage
                              evidenceId={ev.id}
                              signedUrl={ev.signedUrl}
                              alt={ev.file_name}
                              retryLabel={t(lang, 'retryPhoto')}
                              failedLabel={t(lang, 'photoUnavailable')}
                              className="w-full h-44 object-cover"
                            />
                            <span className="absolute bottom-2 right-2 px-2 py-1 rounded bg-slate-900/80 text-white text-[10px] font-bold flex items-center gap-1">
                              <Eye className="w-3 h-3" /> {t(lang, 'fullForensicView')}
                            </span>
                          </button>
                        )}
                        {ev.flags?.length > 0 ? (
                          <div className="space-y-1">
                            {ev.flags.map((f: any, idx: number) => (
                              <div
                                key={idx}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold"
                              >
                                <strong>{f.code}:</strong> {f.message}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5" /> {t(lang, 'zeroForensicFlags')} (
                            {ev.distance_from_branch_m ?? '?'}m)
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Last Accepted */}
                  <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-slate-700 uppercase">
                        {t(lang, 'lastAccepted')}
                      </span>
                      {current.last_accepted_version && (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 text-[11px] font-bold">
                          v{current.last_accepted_version.version_number}
                        </span>
                      )}
                    </div>
                    {current.last_accepted_version ? (
                      <>
                        <div className="text-xs text-slate-600">
                          {new Date(current.last_accepted_version.submitted_at).toLocaleString()} •{' '}
                          {lang === 'hi'
                            ? RESPONSE_TYPE_LABELS[current.last_accepted_version.response_type]?.hi ||
                            current.last_accepted_version.response_type
                            : current.last_accepted_version.response_type}
                        </div>
                        {(current.last_accepted_evidence || []).map((ev: any) => (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={() => setLightboxEv(ev)}
                            className="w-full h-44 rounded-xl overflow-hidden border border-slate-200 bg-white block"
                          >
                            <EvidenceImage
                              evidenceId={ev.id}
                              signedUrl={ev.signedUrl}
                              alt={ev.file_name}
                              retryLabel={t(lang, 'retryPhoto')}
                              failedLabel={t(lang, 'photoUnavailable')}
                              className="w-full h-44 object-cover"
                            />
                          </button>
                        ))}
                      </>
                    ) : (
                      <div className="h-44 rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-600">
                        {t(lang, 'noPrevAccepted')}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Decision Controls */}
              <form onSubmit={handleDecide} className="pt-2 border-t border-slate-200 space-y-4">
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    disabled={isSelfSubmitted}
                    onClick={() => setDecisionMode('ACCEPT')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${decisionMode === 'ACCEPT'
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                      : 'bg-white border-slate-200 text-slate-700'
                      }`}
                  >
                    <CheckCircle2 className="w-4 h-4" /> {t(lang, 'acceptBtn')}
                  </button>
                  <button
                    type="button"
                    disabled={isSelfSubmitted}
                    onClick={() => setDecisionMode('ACCEPT_WITH_OBSERVATION')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${decisionMode === 'ACCEPT_WITH_OBSERVATION'
                      ? 'bg-teal-50 border-teal-500 text-teal-900'
                      : 'bg-white border-slate-200 text-slate-700'
                      }`}
                  >
                    <MessageSquarePlus className="w-4 h-4" /> {t(lang, 'acceptObsBtn')}
                  </button>
                  <button
                    type="button"
                    disabled={isSelfSubmitted}
                    onClick={() => setDecisionMode('RETURN')}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${decisionMode === 'RETURN'
                      ? 'bg-rose-50 border-rose-500 text-rose-900'
                      : 'bg-white border-slate-200 text-slate-700'
                      }`}
                  >
                    <RotateCcw className="w-4 h-4" /> {t(lang, 'returnBranchBtn')}
                  </button>
                </div>

                {decisionMode === 'RETURN' && (
                  <div>
                    <label htmlFor="ro-return-reason" className="block text-xs font-bold text-slate-700 mb-1">
                      {t(lang, 'returnReasonLabel')}
                    </label>
                    <select
                      id="ro-return-reason"
                      value={reasonCode}
                      onChange={(e) => setReasonCode(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
                    >
                      {RETURN_REASONS.map((rc) => (
                        <option key={rc} value={rc}>
                          {rc}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label htmlFor="ro-decision-comment" className="block text-xs font-bold text-slate-700 mb-1">
                    {t(lang, 'verificationCommentLabel')}{' '}
                    {decisionMode !== 'ACCEPT' ? t(lang, 'mandatorySuffix') : t(lang, 'optionalSuffix')}
                  </label>
                  <textarea
                    id="ro-decision-comment"
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    aria-invalid={Boolean(error && decisionMode !== 'ACCEPT' && comment.trim().length < 3)}
                    placeholder={t(lang, 'enterRoNotesPlaceholder')}
                    className={`w-full px-3.5 py-2 rounded-xl border text-sm ${
                      error && decisionMode !== 'ACCEPT' && comment.trim().length < 3
                        ? 'border-rose-500 bg-rose-50/40'
                        : 'border-slate-200'
                    }`}
                  />
                </div>

                {error && (
                  <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold">
                    {localizeMessage(error, lang)}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSelfSubmitted}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold disabled:opacity-40"
                  >
                    <Sparkles className="w-4 h-4" /> {t(lang, 'recordRoDecision')}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="premium-card p-12 text-center text-sm text-slate-600">
              {t(lang, 'selectSubmissionHint')}
            </div>
          )}
        </div>
      </div>

      <EvidenceLightbox evidence={lightboxEv} onClose={() => setLightboxEv(null)} />
    </div>
  );
}
