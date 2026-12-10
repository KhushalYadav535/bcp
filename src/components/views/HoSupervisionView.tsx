'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertOctagon, Clock, RefreshCw, Send, ShieldAlert } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { StatusBadge } from '@/components/StatusBadge';
import { usePortal } from '@/context/PortalContext';
import { localizeMessage, t } from '@/lib/i18n';

export function HoSupervisionView() {
  const { lang, activeRole } = usePortal();
  const [alerts, setAlerts] = useState<{ repeatReturns3x90d: any[]; roSlaBreaches: any[] }>({
    repeatReturns3x90d: [],
    roSlaBreaches: [],
  });
  const [records, setRecords] = useState<any[]>([]);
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

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [al, reg, br, rg, pm] = await Promise.all([
        apiFetch<any>('/api/review/ho/alerts'),
        apiFetch<any>('/api/registers'),
        apiFetch<any>('/api/admin/branches'),
        apiFetch<any>('/api/admin/regions'),
        apiFetch<any>('/api/parameters'),
      ]);
      setAlerts(al);
      setRecords(reg.records || []);
      setBranches(br.branches || []);
      setRegions(rg.regions || []);
      setParameters(pm.parameters || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setAlerts({ repeatReturns3x90d: [], roSlaBreaches: [] });
    setRecords([]);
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

      {loading && records.length === 0 ? (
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
                <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 text-xs font-bold">
                  {alerts.repeatReturns3x90d.length}
                </span>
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
                        parameters.map((p) => (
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

          {/* Bank-wide Register Browser */}
          <div className="premium-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">{t(lang, 'bankRegisterBrowserTitle')}</h2>
              <span className="text-xs text-slate-600">{records.length} {lang === 'hi' ? 'रिकॉर्ड' : 'records shown'}</span>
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
                  {records.slice(0, 40).map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 mono-code font-bold text-blue-800">{r.record_code}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{r.branch_name}</div>
                        <div className="text-slate-600">{r.region_name}</div>
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-800">{r.parameter_title}</td>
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
                  ))}
                </tbody>
              </table>
            </div>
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
