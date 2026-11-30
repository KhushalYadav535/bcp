'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ShieldAlert, Sliders, XCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';

export function ApprovalsView() {
  const { user, activeRole } = usePortal();
  const [pendingParams, setPendingParams] = useState<any[]>([]);
  const [settingsVersions, setSettingsVersions] = useState<any[]>([]);
  const [activeSettings, setActiveSettings] = useState<any>(null);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  const loadApprovals = useCallback(async () => {
    const [pRes, sRes] = await Promise.all([
      apiFetch<{ pendingParameters: any[] }>('/api/parameters/pending-approvals'),
      apiFetch<{ active: any; versions: any[] }>('/api/admin/settings'),
    ]);
    setPendingParams(pRes.pendingParameters || []);
    setActiveSettings(sRes.active);
    setSettingsVersions((sRes.versions || []).filter((v) => v.status === 'PENDING_APPROVAL'));
  }, []);

  useEffect(() => {
    loadApprovals();
  }, [loadApprovals]);

  const canApprove = ['HO_APPROVER', 'SYSTEM_ADMIN'].includes(activeRole);

  const decideParameter = async (versionId: string, decision: 'APPROVE' | 'REJECT') => {
    setError('');
    setFeedback('');
    try {
      const res = await apiFetch<any>(`/api/parameters/versions/${versionId}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          comment: comments[versionId] || `${decision} by HO Approver`,
        }),
      });
      setFeedback(
        `Parameter ${decision}D! ${
          res.syncSummary ? `Register auto-synced: ${res.syncSummary.createdCount} records created.` : ''
        }`
      );
      await loadApprovals();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const decideSettings = async (versionId: string, decision: 'APPROVE' | 'REJECT') => {
    setError('');
    setFeedback('');
    try {
      await apiFetch(`/api/admin/settings/${versionId}/decide`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          comment: comments[versionId] || `${decision} by HO Approver`,
        }),
      });
      setFeedback(`System settings v${versionId.slice(0, 6)} ${decision}D.`);
      await loadApprovals();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold">
          {error}
        </div>
      )}

      {/* Pending Parameter Approvals */}
      <div className="space-y-4">
        <h2 className="text-sm font-extrabold text-slate-900">
          Pending RBI Parameter Approvals ({pendingParams.length})
        </h2>

        {pendingParams.length === 0 ? (
          <div className="premium-card p-8 text-center text-xs text-slate-400">
            No pending parameter versions awaiting approval.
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
                      Proposed Draft (v{pv.version_number})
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
                    <pre className="p-2.5 rounded-lg bg-white border border-slate-200 mono-code text-[11px] overflow-x-auto">
                      {JSON.stringify(pv.applicability_rules, null, 2)}
                    </pre>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                    <div className="font-extrabold text-slate-700 uppercase">
                      Currently Active {pv.active_version ? `(v${pv.active_version.version_number})` : '(None — New Parameter)'}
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
                        <pre className="p-2.5 rounded-lg bg-white border border-slate-200 mono-code text-[11px] overflow-x-auto">
                          {JSON.stringify(pv.active_version.applicability_rules, null, 2)}
                        </pre>
                      </>
                    ) : (
                      <div className="text-slate-400 py-6">
                        Brand new RBI parameter — approving will activate v1 and auto-sync branch registers.
                      </div>
                    )}
                  </div>
                </div>

                {canApprove && (
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <input
                      type="text"
                      value={comments[pv.id] || ''}
                      onChange={(e) => setComments((p) => ({ ...p, [pv.id]: e.target.value }))}
                      placeholder="Mandatory approval / rejection comment..."
                      className="flex-1 min-w-[240px] px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                    />
                    <button
                      type="button"
                      disabled={selfAuthored}
                      onClick={() => decideParameter(pv.id, 'REJECT')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 text-xs font-bold disabled:opacity-40"
                    >
                      <XCircle className="w-4 h-4" /> Reject
                    </button>
                    <button
                      type="button"
                      disabled={selfAuthored}
                      onClick={() => decideParameter(pv.id, 'APPROVE')}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-40"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Approve & Activate
                    </button>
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
          Pending System Settings Approvals ({settingsVersions.length})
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
                      const oldV = JSON.stringify(activeObj[k]);
                      const newV = JSON.stringify(draftObj[k]);
                      const changed = oldV !== newV;
                      return (
                        <tr key={k} className={changed ? 'bg-amber-50/60' : ''}>
                          <td className="py-2 px-4 mono-code font-semibold text-slate-800">{k}</td>
                          <td className="py-2 px-4 mono-code text-slate-600">{oldV}</td>
                          <td className="py-2 px-4 mono-code font-bold text-blue-900">
                            {newV} {changed && <span className="ml-1 text-amber-700">(Changed)</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {canApprove && (
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    value={comments[sv.id] || ''}
                    onChange={(e) => setComments((p) => ({ ...p, [sv.id]: e.target.value }))}
                    placeholder="Mandatory approval / rejection comment..."
                    className="flex-1 min-w-[240px] px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
                  />
                  <button
                    type="button"
                    disabled={selfAuthored}
                    onClick={() => decideSettings(sv.id, 'REJECT')}
                    className="px-4 py-2 rounded-xl border border-rose-300 bg-rose-50 text-rose-800 text-xs font-bold disabled:opacity-40"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={selfAuthored}
                    onClick={() => decideSettings(sv.id, 'APPROVE')}
                    className="px-5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-40"
                  >
                    Approve & Activate Settings
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
