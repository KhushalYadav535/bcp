'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, ShieldAlert, Sliders, XCircle } from 'lucide-react';
import { apiFetch, downloadAuthenticatedBlob } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { localizeMessage, t } from '@/lib/i18n';
import { FieldChangeRequestsPanel } from '@/components/views/FieldChangeRequestsPanel';

export function ApprovalsView() {
  const { user, activeRole, lang } = usePortal();
  const [pendingParams, setPendingParams] = useState<any[]>([]);
  const [settingsVersions, setSettingsVersions] = useState<any[]>([]);
  const [activeSettings, setActiveSettings] = useState<any>(null);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    type: 'PARAM' | 'SETTINGS';
    id: string;
    decision: 'APPROVE' | 'REJECT';
    title: string;
    subtitle: string;
    impactText: string;
    comment: string;
  } | null>(null);

  useEffect(() => {
    if (!pendingConfirm) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && decidingId !== pendingConfirm.id) {
        setPendingConfirm(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pendingConfirm, decidingId]);

  const loadApprovals = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, sRes] = await Promise.all([
        apiFetch<{ pendingParameters: any[] }>('/api/parameters/pending-approvals'),
        apiFetch<{ active: any; versions: any[] }>('/api/admin/settings'),
      ]);
      setPendingParams(pRes.pendingParameters || []);
      setActiveSettings(sRes.active);
      setSettingsVersions((sRes.versions || []).filter((v) => v.status === 'PENDING_APPROVAL'));
    } catch (err: any) {
      setError(err.message || 'Failed to load pending approvals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadApprovals();
  }, [loadApprovals]);

  const canApprove = ['HO_APPROVER', 'SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole);

  const requestDecision = (
    type: 'PARAM' | 'SETTINGS',
    id: string,
    decision: 'APPROVE' | 'REJECT',
    title: string,
    subtitle: string,
    impactText: string
  ) => {
    setError('');
    setFeedback('');
    const trimmed = (comments[id] || '').trim();
    if (trimmed.length < 3) {
      setError(
        'Mandatory approval/rejection comment is required (minimum 3 characters) before confirming.'
      );
      return;
    }
    setPendingConfirm({ type, id, decision, title, subtitle, impactText, comment: trimmed });
  };

  const executeConfirmedDecision = async () => {
    if (!pendingConfirm) return;
    const { type, id, decision, title, comment } = pendingConfirm;
    setError('');
    setFeedback('');
    setDecidingId(id);
    try {
      if (type === 'PARAM') {
        const res = await apiFetch<any>(`/api/parameters/versions/${id}/decide`, {
          method: 'POST',
          body: JSON.stringify({ decision, comment }),
        });
        setPendingParams((prev) => prev.filter((p) => p.id !== id));
        setFeedback(
          decision === 'APPROVE'
            ? `${title} APPROVED & ACTIVATED! ${
                res.syncSummary ? `${res.syncSummary.createdCount} register records provisioned.` : ''
              }`
            : `${title} REJECTED with recorded audit reason.`
        );
      } else {
        await apiFetch(`/api/admin/settings/${id}/decide`, {
          method: 'POST',
          body: JSON.stringify({ decision, comment }),
        });
        setSettingsVersions((prev) => prev.filter((s) => s.id !== id));
        setFeedback(`${title} ${decision === 'APPROVE' ? 'APPROVED & ACTIVATED' : 'REJECTED'}.`);
      }
      setComments((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      setPendingConfirm(null);
      await loadApprovals();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setDecidingId(null);
    }
  };

  const formatSettingValue = (val: any): string => {
    if (val === undefined) return '—';
    if (val === null) return 'None';
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
      return String(val);
    }
    if (Array.isArray(val)) {
      return val.map((item) => formatSettingValue(item)).join(', ') || 'Empty list';
    }
    return Object.entries(val)
      .map(([k, v]) => `${k}: ${formatSettingValue(v)}`)
      .join('\n');
  };

  const formatRuleSummary = (ruleNode: any): string => {
    if (!ruleNode || !Array.isArray(ruleNode.rules) || ruleNode.rules.length === 0) {
      return lang === 'hi' ? 'सभी सक्रिय शाखाओं पर लागू' : 'Applies to ALL active branches';
    }
    const comb = String(ruleNode.combinator || 'all').toUpperCase();
    const parts = ruleNode.rules.map(
      (r: any) => `${String(r.field || '').replace('attributes.', '')} ${r.operator} ${String(r.value)}`
    );
    return `Match ${comb}: ${parts.join(' • ')}`;
  };

  return (
    <div className="space-y-6">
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

      {/* Pending Parameter Approvals */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-slate-900">
            {t(lang, 'pendingParamApprovals')} ({pendingParams.length})
          </h2>
          <button
            type="button"
            onClick={() => downloadAuthenticatedBlob('/api/reports/exports/approvals.xlsx', 'approvals.xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800"
          >
            <Download className="w-3.5 h-3.5" /> Download Excel (.xlsx)
          </button>
        </div>

        {loading ? (
          <div className="premium-card p-8 text-center text-xs font-semibold text-slate-700">
            {t(lang, 'loadingData')}
          </div>
        ) : pendingParams.length === 0 ? (
          <div className="premium-card p-8 text-center text-xs text-slate-600">
            {t(lang, 'noPendingParams')}
          </div>
        ) : (
          pendingParams.map((pv) => {
            const selfAuthored = pv.submitted_by === user?.id || pv.created_by === user?.id;
            return (
              <div key={pv.id} className="premium-card p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="mono-code text-xs font-bold px-2.5 py-0.5 rounded bg-violet-100 text-violet-900">
                        {pv.parameter_code} v{pv.version_number}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] font-bold">
                        PENDING APPROVAL
                      </span>
                    </div>
                    <h3 className="text-base font-extrabold text-slate-900 mt-1">{pv.title}</h3>
                    <p className="text-xs text-slate-500">
                      Submitted by <strong>{pv.submitted_by_name}</strong> • Category: {pv.category}
                    </p>
                  </div>
                </div>

                {selfAuthored && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    Self-approval blocked (maker-checker): You authored or submitted this draft.
                  </div>
                )}

                {/* Draft vs Active Comparison */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="rounded-xl border border-blue-200 bg-blue-50/30 p-4 space-y-2">
                    <div className="font-extrabold text-blue-900 uppercase">
                      {t(lang, 'proposedDraft')} (v{pv.version_number})
                    </div>
                    <div>
                      <strong>Critical:</strong> {pv.is_critical ? 'YES' : 'NO'} •{' '}
                      <strong>Weight:</strong> {pv.weight} • <strong>Refresh:</strong>{' '}
                      {pv.refresh_period_days}d
                    </div>
                    <div>
                      <strong>Re-verify on Activate:</strong>{' '}
                      {pv.require_reverify_on_activate ? 'YES' : 'NO'}
                    </div>
                    <div>
                      <strong>Fields ({pv.fields_schema?.length || 0}):</strong>{' '}
                      {(pv.fields_schema || []).map((f: any) => `${f.label} [${f.type}]`).join(', ')}
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-800">
                      <strong>Applicability:</strong> {formatRuleSummary(pv.applicability_rules)}
                      {typeof pv.applicable_branch_count === 'number' && (
                        <div className="mt-1 text-[11px] font-bold text-blue-800">
                          Impacts {pv.applicable_branch_count} branch(es):{' '}
                          {(pv.applicable_branch_codes || []).join(', ') || 'None'}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                    <div className="font-extrabold text-slate-700 uppercase">
                      {t(lang, 'currentlyActive')} {pv.active_version ? `(v${pv.active_version.version_number})` : '(None — New Parameter)'}
                    </div>
                    {pv.active_version ? (
                      <>
                        <div>
                          <strong>Critical:</strong> {pv.active_version.is_critical ? 'YES' : 'NO'} •{' '}
                          <strong>Weight:</strong> {pv.active_version.weight} •{' '}
                          <strong>Refresh:</strong> {pv.active_version.refresh_period_days}d
                        </div>
                        <div>
                          <strong>Fields ({pv.active_version.fields_schema?.length || 0}):</strong>{' '}
                          {(pv.active_version.fields_schema || [])
                            .map((f: any) => `${f.label} [${f.type}]`)
                            .join(', ')}
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs text-slate-700">
                          <strong>Applicability:</strong> {formatRuleSummary(pv.active_version.applicability_rules)}
                        </div>
                      </>
                    ) : (
                      <div className="text-slate-600 py-6">
                        Brand new compliance parameter — approving activates v1 and auto-syncs across {pv.applicable_branch_count ?? 'applicable'} branch(es).
                      </div>
                    )}
                  </div>
                </div>

                {canApprove && (
                  <div className="space-y-2 pt-2">
                    <label
                      htmlFor={`param-comment-${pv.id}`}
                      className="block text-[11px] font-bold text-slate-600"
                    >
                      {t(lang, 'approvalCommentLabel')} <span className="text-rose-600">*</span> ({t(lang, 'approvalCommentHint')})
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        id={`param-comment-${pv.id}`}
                        type="text"
                        required
                        aria-required="true"
                        value={comments[pv.id] || ''}
                        onChange={(e) => setComments((p) => ({ ...p, [pv.id]: e.target.value }))}
                        placeholder={t(lang, 'approvalCommentPlaceholder')}
                        className="flex-1 min-w-[240px] px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:border-blue-600 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={selfAuthored || decidingId === pv.id}
                        onClick={() =>
                          requestDecision(
                            'PARAM',
                            pv.id,
                            'REJECT',
                            `${pv.parameter_code} v${pv.version_number}`,
                            pv.title,
                            `Rejecting leaves ${pv.active_version ? `v${pv.active_version.version_number} ACTIVE` : 'no active version'} and creates 0 new register records.`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 text-xs font-bold disabled:opacity-40"
                      >
                        <XCircle className="w-4 h-4" /> {t(lang, 'rejectBtn')}
                      </button>
                      <button
                        type="button"
                        disabled={selfAuthored || decidingId === pv.id}
                        onClick={() =>
                          requestDecision(
                            'PARAM',
                            pv.id,
                            'APPROVE',
                            `${pv.parameter_code} v${pv.version_number}`,
                            pv.title,
                            `Activating ${pv.parameter_code} v${pv.version_number} is irreversible in the UI: it supersedes prior versions and provisions/syncs ${pv.applicable_branch_count ?? 'applicable'} branch register record(s) (${(pv.applicable_branch_codes || []).join(', ') || 'all matching branches'}).`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-40"
                      >
                        <CheckCircle2 className="w-4 h-4" /> {t(lang, 'approveActivateBtn')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Pending System Settings Approvals (Draft vs Active Diff) */}
      <div className="space-y-4">
        <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
          <Sliders className="w-4 h-4 text-blue-700" />
          {t(lang, 'pendingSettingsApprovals')} ({settingsVersions.length})
        </h2>

        {settingsVersions.map((sv) => {
          const selfAuthored = sv.submitted_by === user?.id || sv.created_by === user?.id;
          const activeObj = activeSettings?.settings || {};
          const draftObj = sv.settings || {};
          const keys = Array.from(new Set([...Object.keys(activeObj), ...Object.keys(draftObj)]));

          return (
            <div key={sv.id} className="premium-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="mono-code text-xs font-bold px-2.5 py-0.5 rounded bg-blue-100 text-blue-900">
                    Settings v{sv.version_number}
                  </span>
                  <div className="text-sm font-bold text-slate-900 mt-1">{sv.change_summary}</div>
                  <div className="text-xs text-slate-500">Submitted by {sv.submitted_by_name}</div>
                </div>
              </div>

              {selfAuthored && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold">
                  Self-approval blocked (maker-checker): creator/submitter cannot approve.
                </div>
              )}

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-500">
                      <th className="py-2.5 px-4">Setting Key</th>
                      <th className="py-2.5 px-4">Currently Active (v{activeSettings?.version_number})</th>
                      <th className="py-2.5 px-4">Proposed Draft (v{sv.version_number})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {keys.map((k) => {
                      const oldV = formatSettingValue(activeObj[k]);
                      const newV = formatSettingValue(draftObj[k]);
                      const changed = JSON.stringify(activeObj[k]) !== JSON.stringify(draftObj[k]);
                      return (
                        <tr key={k} className={changed ? 'bg-amber-50/60' : ''}>
                          <td className="py-2.5 px-4 mono-code font-semibold text-slate-800 align-top whitespace-nowrap">
                            {k}
                          </td>
                          <td className="py-2.5 px-4 mono-code text-slate-600 align-top max-w-xs">
                            <pre className="whitespace-pre-wrap break-words font-mono text-[11px]">{oldV}</pre>
                          </td>
                          <td className="py-2.5 px-4 mono-code font-bold text-blue-900 align-top max-w-xs">
                            <pre className="whitespace-pre-wrap break-words font-mono text-[11px]">{newV}</pre>
                            {changed && (
                              <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px]">
                                Changed
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {canApprove && (
                <div className="space-y-2">
                  <label
                    htmlFor={`settings-comment-${sv.id}`}
                    className="block text-[11px] font-bold text-slate-600"
                  >
                    Approval / Rejection Comment <span className="text-rose-600">*</span> (min 3 characters)
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <input
                      id={`settings-comment-${sv.id}`}
                      type="text"
                      required
                      aria-required="true"
                      value={comments[sv.id] || ''}
                      onChange={(e) => setComments((p) => ({ ...p, [sv.id]: e.target.value }))}
                      placeholder="Mandatory approval / rejection comment..."
                      className="flex-1 min-w-[240px] px-3.5 py-2 rounded-xl border border-slate-200 text-xs focus:border-blue-600 focus:outline-none"
                    />
                      <button
                        type="button"
                        disabled={selfAuthored || decidingId === sv.id}
                        onClick={() =>
                          requestDecision(
                            'SETTINGS',
                            sv.id,
                            'REJECT',
                            `System Settings v${sv.version_number}`,
                            sv.change_summary || 'System governance settings update',
                            `Rejecting keeps System Settings v${activeSettings?.version_number || 1} ACTIVE with zero threshold changes.`
                          )
                        }
                        className="px-4 py-2 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 text-xs font-bold disabled:opacity-40"
                      >
                        {t(lang, 'rejectBtn')}
                      </button>
                      <button
                        type="button"
                        disabled={selfAuthored || decidingId === sv.id}
                        onClick={() => {
                          const changedCount = keys.filter(
                            (k) => JSON.stringify(activeObj[k]) !== JSON.stringify(draftObj[k])
                          ).length;
                          requestDecision(
                            'SETTINGS',
                            sv.id,
                            'APPROVE',
                            `System Settings v${sv.version_number}`,
                            sv.change_summary || 'System governance settings update',
                            `Activating System Settings v${sv.version_number} immediately updates ${changedCount} bank-wide configuration setting(s) and supersedes v${activeSettings?.version_number || 1}.`
                          );
                        }}
                        className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-40"
                      >
                        {t(lang, 'approveActivateSettingsBtn')}
                      </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Explicit Confirmation Modal */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="approval-confirm-title"
        >
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  pendingConfirm.decision === 'APPROVE'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {pendingConfirm.decision === 'APPROVE' ? (
                  <CheckCircle2 className="w-5 h-5" />
                ) : (
                  <XCircle className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 id="approval-confirm-title" className="text-base font-extrabold text-slate-900">
                  {pendingConfirm.decision === 'APPROVE'
                    ? t(lang, 'confirmActivationTitle')
                    : t(lang, 'confirmRejectionTitle')}
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  <strong>{pendingConfirm.title}</strong> — {pendingConfirm.subtitle}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 leading-relaxed">
              {pendingConfirm.impactText}
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div className="text-[11px] font-bold uppercase text-slate-600">
                {t(lang, 'recordedCommentLabel')}
              </div>
              <div className="font-semibold text-slate-900 mt-0.5">{pendingConfirm.comment}</div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={decidingId === pendingConfirm.id}
                onClick={() => setPendingConfirm(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {t(lang, 'confirmCancel')}
              </button>
              <button
                type="button"
                disabled={decidingId === pendingConfirm.id}
                onClick={executeConfirmedDecision}
                className={`px-5 py-2 rounded-xl text-white text-xs font-bold disabled:opacity-50 ${
                  pendingConfirm.decision === 'APPROVE'
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-rose-700 hover:bg-rose-800'
                }`}
              >
                {decidingId === pendingConfirm.id
                  ? t(lang, 'executing')
                  : pendingConfirm.decision === 'APPROVE'
                    ? t(lang, 'confirmApproveBtn')
                    : t(lang, 'confirmRejectBtn')}
              </button>
            </div>
          </div>
        </div>
      )}

      <FieldChangeRequestsPanel />
    </div>
  );
}
