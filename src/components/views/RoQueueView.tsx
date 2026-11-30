'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  MessageSquarePlus,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiFetch, API_BASE } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { localizeMessage, RESPONSE_TYPE_LABELS, t } from '@/lib/i18n';
import { StatusBadge } from '@/components/StatusBadge';
import { EvidenceLightbox } from '@/components/EvidenceLightbox';
import { EvidenceImage } from '@/components/EvidenceImage';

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
    loadQueue();
  }, [loadQueue, activeRole]);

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
        `Decision recorded: ${res.resultingStatus}${
          res.repeatAlertTriggered ? ' (3x in 90d alert dispatched to HO!)' : ''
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Queue List */}
        <div className="lg:col-span-4 premium-card overflow-hidden flex flex-col max-h-[78vh]">
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                {t(lang, 'checkingQueueTitle')} ({queue.length})
              </h2>
              <p className="text-[11px] text-slate-600">{t(lang, 'hoReferredFirstHint')}</p>
            </div>
            <button
              type="button"
              disabled={checkedIds.length === 0}
              onClick={handleBulkAccept}
              className="px-3 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold disabled:opacity-40"
            >
              {t(lang, 'bulkAcceptClean')} ({checkedIds.length})
            </button>
          </div>

          <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
            {loading && queue.length === 0 ? (
              <div className="p-6 text-xs font-semibold text-slate-700 text-center">
                {t(lang, 'loadingQueue')}
              </div>
            ) : queue.length === 0 ? (
              <div className="p-8 text-xs text-slate-600 text-center">
                {t(lang, 'queueEmptyMsg')}
              </div>
            ) : (
              queue.map((q) => {
                const flagged = (q.latest_evidence || []).some((e: any) => e.has_flags);
                const selfSub = q.latest_version?.submitted_by === user?.id;
                const active = q.id === current?.id;
                return (
                  <div
                    key={q.id}
                    className={`p-3.5 flex items-start gap-2.5 cursor-pointer transition ${
                      active ? 'bg-blue-50/80 border-l-4 border-blue-700' : 'hover:bg-slate-50'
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
                      <div className="flex items-center gap-2 flex-wrap text-[11px] text-slate-700">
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
              })
            )}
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
                              src={`${API_BASE}/api/evidence/${ev.id}/file?token=${encodeURIComponent(
                                token
                              )}`}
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
                              src={`${API_BASE}/api/evidence/${ev.id}/file?token=${encodeURIComponent(
                                token
                              )}`}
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
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                      decisionMode === 'ACCEPT'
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
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                      decisionMode === 'ACCEPT_WITH_OBSERVATION'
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
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                      decisionMode === 'RETURN'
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
                    placeholder={t(lang, 'enterRoNotesPlaceholder')}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>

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
