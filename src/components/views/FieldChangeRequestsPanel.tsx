'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, ExternalLink, KeyRound, LockOpen, ShieldAlert, XCircle } from 'lucide-react';
import { apiFetch, API_BASE, downloadAuthenticatedBlob } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';

export function FieldChangeRequestsPanel() {
  const { activeRole, user } = usePortal();
  const [requests, setRequests] = useState<any[]>([]);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadRequests = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<any>('/api/field-change-requests');
      setRequests(res.requests || []);
    } catch (e: any) {
      setErr(e.message || 'Failed to load One-Time Field Change Requests');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests, activeRole]);

  const handleRoRecommend = async (reqId: string, action: 'RECOMMEND_APPROVE' | 'RECOMMEND_REJECT') => {
    setErr('');
    setMsg('');
    const comment = (comments[reqId] || '').trim();
    if (comment.length < 4) {
      setErr('Mandatory RO comment (min 4 characters) is required.');
      return;
    }
    try {
      await apiFetch(`/api/field-change-requests/${reqId}/ro-recommend`, {
        method: 'POST',
        body: JSON.stringify({ action, comment }),
      });
      setMsg(`RO recommendation (${action}) recorded and forwarded to HO Approver.`);
      await loadRequests();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleHoDecide = async (reqId: string, decision: 'APPROVED' | 'REJECTED') => {
    setErr('');
    setMsg('');
    const comment = (comments[reqId] || '').trim();
    if (comment.length < 4) {
      setErr('Mandatory HO approval/rejection comment (min 4 characters) is required.');
      return;
    }
    try {
      await apiFetch(`/api/field-change-requests/${reqId}/ho-decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, comment }),
      });
      setMsg(
        decision === 'APPROVED'
          ? 'Change Request APPROVED — Field is unlocked for 1 branch submission & RO re-verification.'
          : 'Change Request rejected.'
      );
      await loadRequests();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const canRoRecommend = ['RO_CHECKER', 'SYSTEM_ADMIN'].includes(activeRole);
  const canHoApprove = ['HO_APPROVER', 'SYSTEM_ADMIN'].includes(activeRole);

  return (
    <div className="premium-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <LockOpen className="w-4 h-4 text-blue-700" />
            One-Time Field Change Requests ({requests.length})
          </h3>
          <p className="text-xs text-slate-500">
            Two-officer dual control: Branch Requests → RO Recommends → HO Approves (Unlocks 1 submission)
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            downloadAuthenticatedBlob('/api/reports/exports/field-change-requests.xlsx', 'field-change-requests.xlsx')
          }
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800"
        >
          <Download className="w-3.5 h-3.5" /> Download Excel (.xlsx)
        </button>
      </div>

      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
          {msg}
        </div>
      )}
      {err && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold">
          {err}
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center text-xs text-slate-500">Loading change requests...</div>
      ) : requests.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-500">
          No One-Time Field Change Requests in queue.
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((r) => {
            const isOwnRequest = r.requested_by === user?.id;
            const isOwnRecommend = r.ro_recommended_by === user?.id;
            return (
              <div key={r.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="mono-code font-bold text-blue-800">{r.record_code}</span>
                    <span className="ml-2 font-bold text-slate-900">
                      {r.branch_code} • {r.branch_name} ({r.region_name})
                    </span>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Field: <span className="mono-code font-bold">{r.field_key}</span> • Parameter: {r.parameter_title}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold border ${
                      r.status === 'UNLOCKED'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : r.status === 'PENDING_HO_APPROVAL'
                          ? 'bg-blue-50 text-blue-800 border-blue-200'
                          : r.status === 'PENDING_RO_RECOMMENDATION'
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : r.status === 'CONSUMED'
                              ? 'bg-slate-200 text-slate-800 border-slate-300'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                    <div className="text-[10px] font-bold uppercase text-slate-500">Current Locked Value</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {r.current_value !== null && r.current_value !== undefined
                        ? String(r.current_value)
                        : '—'}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-blue-50/40 border border-blue-200">
                    <div className="text-[10px] font-bold uppercase text-blue-700">Proposed New Value</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {r.proposed_value !== null && r.proposed_value !== undefined
                        ? String(r.proposed_value)
                        : '—'}
                    </div>
                  </div>
                </div>

                <div className="text-[11px] text-slate-700 flex flex-wrap items-center gap-2">
                  <span>
                    <strong>Reason:</strong> {r.reason} —{' '}
                    <span className="text-slate-500">
                      Requested by {r.requested_by_name}
                      {r.requested_by_seat_code ? ` (${r.requested_by_seat_code})` : ''}
                    </span>
                  </span>
                  {r.supporting_evidence_signed_url && (
                    <a
                      href={`${API_BASE}${r.supporting_evidence_signed_url}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 font-bold hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" /> {r.supporting_file_name || 'Supporting Doc'}
                    </a>
                  )}
                </div>

                {r.ro_comment && (
                  <div className="text-[11px] text-indigo-800 bg-indigo-50 px-2.5 py-1.5 rounded-lg">
                    <strong>RO Recommendation ({r.ro_recommended_action}):</strong> {r.ro_comment} —{' '}
                    {r.ro_recommended_by_name}
                  </div>
                )}

                {r.ho_comment && (
                  <div className="text-[11px] text-slate-800 bg-slate-100 px-2.5 py-1.5 rounded-lg">
                    <strong>HO Decision ({r.ho_decision}):</strong> {r.ho_comment} — {r.ho_decided_by_name}
                  </div>
                )}

                {r.status === 'PENDING_RO_RECOMMENDATION' && canRoRecommend && (
                  <div className="space-y-2 pt-1">
                    {isOwnRequest ? (
                      <div className="text-rose-700 font-bold flex items-center gap-1">
                        <ShieldAlert className="w-3.5 h-3.5" /> Self-recommendation blocked (Person ID guard)
                      </div>
                    ) : (
                      <>
                        <input
                          value={comments[r.id] || ''}
                          onChange={(e) => setComments((c) => ({ ...c, [r.id]: e.target.value }))}
                          placeholder="Mandatory RO verification comment..."
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleRoRecommend(r.id, 'RECOMMEND_APPROVE')}
                            className="px-3 py-1.5 rounded-xl bg-blue-700 text-white font-bold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Recommend Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRoRecommend(r.id, 'RECOMMEND_REJECT')}
                            className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 font-bold inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Recommend Reject
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}

                {r.status === 'PENDING_HO_APPROVAL' && canHoApprove && (
                  <div className="space-y-2 pt-1">
                    {isOwnRequest || isOwnRecommend ? (
                      <div className="text-rose-700 font-bold flex items-center gap-1">
                        <ShieldAlert className="w-3.5 h-3.5" /> Self-approval blocked — requires a distinct HO Approver
                      </div>
                    ) : (
                      <>
                        <input
                          value={comments[r.id] || ''}
                          onChange={(e) => setComments((c) => ({ ...c, [r.id]: e.target.value }))}
                          placeholder="Mandatory HO decision justification..."
                          className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleHoDecide(r.id, 'APPROVED')}
                            className="px-3 py-1.5 rounded-xl bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                          >
                            <KeyRound className="w-3.5 h-3.5" /> Approve & Unlock (1 Submission)
                          </button>
                          <button
                            type="button"
                            onClick={() => handleHoDecide(r.id, 'REJECTED')}
                            className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 font-bold inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
