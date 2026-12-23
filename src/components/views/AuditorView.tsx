'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  Download,
  Lock,
  MapPin,
  Play,
  PlusCircle,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { apiFetch, downloadAuthenticatedBlob, uploadEvidenceResumable } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { COVERAGE_STATUS_LABELS, SEVERITY_LABELS, t } from '@/lib/i18n';
import { CameraCaptureModal, CapturedPhotoPayload } from '@/components/CameraCaptureModal';
import { getOfflineCache, setOfflineCache } from '@/lib/offlineStore';

const SHOW_DEV_OTP =
  process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_SHOW_DEV_OTP === 'true';

export function AuditorView() {
  const { user, activeRole, lang, isOnline } = usePortal();
  const [coverage, setCoverage] = useState<any[]>([]);
  const [auditors, setAuditors] = useState<any[]>([]);
  const [observations, setObservations] = useState<any[]>([]);
  const [visits, setVisits] = useState<any[]>([]);
  const [offlinePack, setOfflinePack] = useState<any>(null);

  // Assignment form
  const [assignBranchIds, setAssignBranchIds] = useState<string[]>([]);
  const [assignAuditorId, setAssignAuditorId] = useState('');
  const [validFrom, setValidFrom] = useState(new Date().toISOString().slice(0, 10));
  const [validTo, setValidTo] = useState(
    new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10)
  );

  // Visit & Observation state
  const [obsTitle, setObsTitle] = useState('');
  const [obsDesc, setObsDesc] = useState('');
  const [obsSeverity, setObsSeverity] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'SERIOUS'>('MEDIUM');
  const [obsRecordId, setObsRecordId] = useState('');
  const [obsEvidenceIds, setObsEvidenceIds] = useState<string[]>([]);
  const [cameraVisit, setCameraVisit] = useState<any>(null);

  // Close visit OTP modal
  const [closingVisit, setClosingVisit] = useState<any>(null);
  const [closeChallengeId, setCloseChallengeId] = useState('');
  const [closeOtp, setCloseOtp] = useState('');
  const [closeOtpHint, setCloseOtpHint] = useState('');
  const [closingSummary, setClosingSummary] = useState('');

  // HO decision & post-freeze clarification state
  const [hoComment, setHoComment] = useState<Record<string, string>>({});
  const [clarNote, setClarNote] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      if (!isOnline) {
        const pack = await getOfflineCache<any>('auditor_offline_pack');
        if (pack?.value) setOfflinePack(pack.value);
        return;
      }
      const [covRes, obsRes] = await Promise.all([
        apiFetch<any>('/api/auditor/coverage'),
        apiFetch<any>('/api/auditor/observations'),
      ]);
      setCoverage(covRes.coverage || []);
      setAuditors(covRes.auditors || []);
      if (covRes.auditors?.length > 0 && !assignAuditorId) {
        setAssignAuditorId(covRes.auditors[0].id);
      }
      setObservations(obsRes.observations || []);
      setVisits(obsRes.visits || []);
    } catch (e: any) {
      setErr(e.message || 'Failed to load audit coverage & observations.');
    } finally {
      setLoading(false);
    }
  }, [assignAuditorId, isOnline]);

  useEffect(() => {
    loadAll();
  }, [loadAll, activeRole]);

  useEffect(() => {
    if (!closingVisit) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setClosingVisit(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closingVisit]);

  const canAssign = ['HO_SUPERVISOR', 'SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole);
  const isAuditor = ['AUDITOR', 'SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole);
  const isHoSup = ['HO_SUPERVISOR', 'SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole);

  const openVisit = visits.find((v) => v.status === 'IN_PROGRESS') || null;

  const handleBulkAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/auditor/assignments', {
        method: 'POST',
        body: JSON.stringify({
          branchIds: assignBranchIds,
          auditorUserId: assignAuditorId,
          validFrom,
          validTo,
        }),
      });
      setMsg(`Assigned auditor to ${assignBranchIds.length} branch(es).`);
      setAssignBranchIds([]);
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleDownloadOfflinePack = async (branchId: string) => {
    setErr('');
    const pack = await apiFetch<any>(`/api/auditor/branches/${branchId}/offline-pack`);
    await setOfflineCache('auditor_offline_pack', pack);
    setOfflinePack(pack);
    setMsg(`Offline audit pack saved for ${pack.branch.code} (${pack.records.length} records).`);
  };

  const handleStartVisit = async (branch: any, simulateOutside = false) => {
    setErr('');
    setMsg('');
    try {
      const lat = simulateOutside ? branch.latitude + 0.05 : branch.latitude;
      const lng = simulateOutside ? branch.longitude + 0.05 : branch.longitude;
      const res = await apiFetch<any>('/api/auditor/visits/start', {
        method: 'POST',
        body: JSON.stringify({ branchId: branch.branch_id, latitude: lat, longitude: lng }),
      });
      setMsg(
        `Audit visit started inside branch geofence (${res.visit.start_distance_m}m from branch).`
      );
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleObsPhoto = async (payload: CapturedPhotoPayload) => {
    if (!cameraVisit) return;
    const uploaded = await uploadEvidenceResumable({
      blob: payload.blob,
      fileName: payload.fileName,
      branchId: cameraVisit.branch_id,
      latitude: payload.latitude,
      longitude: payload.longitude,
      gpsAccuracyM: payload.gpsAccuracyM,
      capturedAt: payload.capturedAt,
      deviceInfo: payload.deviceInfo,
      stampData: payload.stampData,
    });
    setObsEvidenceIds((p) => [...p, uploaded.evidence.id]);
    setMsg('Stamped auditor evidence photo attached!');
  };

  const handleCreateObservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openVisit) return;
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/auditor/observations', {
        method: 'POST',
        body: JSON.stringify({
          visitId: openVisit.id,
          recordId: obsRecordId || null,
          severity: obsSeverity,
          title: obsTitle,
          description: obsDesc,
          evidenceIds: obsEvidenceIds,
        }),
      });
      setMsg(
        obsSeverity === 'SERIOUS'
          ? 'SERIOUS observation logged — immediate alert raised to HO & RO!'
          : 'Auditor observation logged to separate Auditor tab.'
      );
      setObsTitle('');
      setObsDesc('');
      setObsEvidenceIds([]);
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleRequestCloseOtp = async (visit: any) => {
    setErr('');
    const res = await apiFetch<any>(`/api/auditor/visits/${visit.id}/close-otp`, {
      method: 'POST',
    });
    setClosingVisit(visit);
    setCloseChallengeId(res.challengeId);
    const hint = res.devOtpHint || '';
    setCloseOtpHint(hint);
    setCloseOtp(hint);
  };

  const handleConfirmClose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingVisit) return;
    setErr('');
    try {
      const res = await apiFetch<any>(`/api/auditor/visits/${closingVisit.id}/close`, {
        method: 'POST',
        body: JSON.stringify({
          challengeId: closeChallengeId,
          otp: closeOtp,
          closingSummary,
        }),
      });
      setMsg(
        `Visit closed & ${res.frozenCount} observation(s) permanently frozen!`
      );
      setClosingVisit(null);
      setClosingSummary('');
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleHoDecision = async (obsId: string, decision: string) => {
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<any>(`/api/auditor/observations/${obsId}/ho-decide`, {
        method: 'POST',
        body: JSON.stringify({
          decision,
          comment: hoComment[obsId] || `HO marked ${decision}`,
        }),
      });
      setMsg(
        `Observation marked ${decision}.${res.recordUpdated ? ' Linked compliance record updated automatically.' : ''
        }`
      );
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
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold">
          {err}
        </div>
      )}

      {/* Offline Pack Preview (available even offline!) */}
      {offlinePack && (
        <div className="premium-card p-5 border-indigo-200 bg-indigo-50/30 space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-extrabold text-indigo-950">
              Cached Offline Visit Pack: {offlinePack.branch.code} — {offlinePack.branch.name}
            </div>
            <span className="text-[11px] text-indigo-700 font-semibold">
              {offlinePack.records.length} records cached locally
            </span>
          </div>
        </div>
      )}

      {/* Active Open Visit & Add Observation Workspace */}
      {isAuditor && (
        <div
          className={`premium-card p-6 space-y-4 ${openVisit ? 'border-orange-300 bg-orange-50/30' : 'border-slate-200 bg-slate-50/50'
            }`}
        >
          {openVisit ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-orange-200 pb-3">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-900 text-[11px] font-bold">
                  {t(lang, 'activeVisitBadge')}
                </span>
                <h2 className="text-base font-extrabold text-slate-900 mt-1">
                  {openVisit.branch_code} — {openVisit.branch_name}
                </h2>
                <p className="text-xs text-slate-600">
                  Started inside geofence ({openVisit.start_distance_m}m) at{' '}
                  {new Date(openVisit.started_at).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleRequestCloseOtp(openVisit)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                <Lock className="w-3.5 h-3.5" /> {t(lang, 'closeVisitOtpBtn')}
              </button>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 flex items-start gap-3">
              <MapPin className="w-5 h-5 text-amber-800 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-950">
                <div className="font-extrabold">{t(lang, 'addObsSectionTitle')}</div>
                <p className="mt-0.5 leading-relaxed">{t(lang, 'noActiveVisitHint')}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleCreateObservation} className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
            <div className="md:col-span-4">
              <label htmlFor="obs-title-input" className="block font-bold text-slate-700 mb-1">
                {t(lang, 'obsTitleLabel')}
              </label>
              <input
                id="obs-title-input"
                required
                disabled={!openVisit}
                value={obsTitle}
                onChange={(e) => setObsTitle(e.target.value)}
                placeholder="e.g., Cash vault dual key log discrepancy"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>
            <div className="md:col-span-3">
              <label htmlFor="obs-severity-select" className="block font-bold text-slate-700 mb-1">
                {t(lang, 'obsSeverityLabel')}
              </label>
              <select
                id="obs-severity-select"
                disabled={!openVisit}
                value={obsSeverity}
                onChange={(e) => setObsSeverity(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-bold disabled:bg-slate-100 disabled:text-slate-500"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="SERIOUS">SERIOUS (Immediate Alert)</option>
              </select>
            </div>
            <div className="md:col-span-5 flex items-end gap-2">
              <button
                type="button"
                disabled={!openVisit}
                onClick={() => openVisit && setCameraVisit(openVisit)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 font-bold disabled:opacity-50"
              >
                <Camera className="w-3.5 h-3.5" /> Stamped Photo ({obsEvidenceIds.length})
              </button>
              <button
                type="submit"
                disabled={!openVisit}
                title={!openVisit ? t(lang, 'noActiveVisitHint') : undefined}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-orange-700 hover:bg-orange-800 text-white font-bold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <PlusCircle className="w-3.5 h-3.5" /> {t(lang, 'logObsBtn')}
              </button>
            </div>
            <div className="md:col-span-12">
              <label htmlFor="obs-desc-input" className="block font-bold text-slate-700 mb-1">
                {t(lang, 'obsDescLabel')}
              </label>
              <textarea
                id="obs-desc-input"
                required
                disabled={!openVisit}
                rows={2}
                value={obsDesc}
                onChange={(e) => setObsDesc(e.target.value)}
                placeholder="Detailed physical inspection finding..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>
          </form>
        </div>
      )}

      {/* Bulk Auditor Assignment (HO Supervisor / Admin) */}
      {canAssign && (
        <form onSubmit={handleBulkAssign} className="premium-card p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-blue-700" />
            Auditor Assignment (One Active Per Branch • Reassignment Blocked While Visit Open)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <select
              aria-label="Select auditor to assign"
              value={assignAuditorId}
              onChange={(e) => setAssignAuditorId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white font-semibold"
            >
              {auditors.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.employee_code} — {a.full_name}
                </option>
              ))}
            </select>
            <input
              aria-label="Assignment valid from"
              type="date"
              value={validFrom}
              onChange={(e) => setValidFrom(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200"
            />
            <input
              aria-label="Assignment valid to"
              type="date"
              value={validTo}
              onChange={(e) => setValidTo(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200"
            />
            <button
              type="submit"
              disabled={assignBranchIds.length === 0}
              className="px-4 py-2 rounded-xl bg-blue-700 text-white font-bold disabled:opacity-40"
            >
              Assign to Selected ({assignBranchIds.length})
            </button>
          </div>
        </form>
      )}

      {/* Branch Coverage Matrix */}
      <div className="premium-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-slate-900">{t(lang, 'auditorCoverageTitle')}</h2>
          <button
            type="button"
            onClick={() =>
              downloadAuthenticatedBlob(
                '/api/reports/exports/auditor-observations.xlsx',
                'auditor-observations.xlsx'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> Export Observations (.xlsx)
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 bg-slate-50/40">
                {canAssign && <th className="py-3 px-4">Select</th>}
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4">Coverage Status</th>
                <th className="py-3 px-4">Assigned Auditor & Validity</th>
                <th className="py-3 px-4 text-right">Visit / Offline Pack</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && coverage.length === 0 ? (
                <tr>
                  <td colSpan={canAssign ? 5 : 4} className="py-8 text-center text-xs font-semibold text-slate-700">
                    {t(lang, 'loadingData')}
                  </td>
                </tr>
              ) : coverage.map((c) => (
                <tr key={c.branch_id} className="hover:bg-slate-50">
                  {canAssign && (
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        aria-label={`Select branch ${c.branch_code}`}
                        checked={assignBranchIds.includes(c.branch_id)}
                        onChange={() =>
                          setAssignBranchIds((p) =>
                            p.includes(c.branch_id)
                              ? p.filter((x) => x !== c.branch_id)
                              : [...p, c.branch_id]
                          )
                        }
                      />
                    </td>
                  )}
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900">
                      {c.branch_code} — {c.branch_name}
                    </div>
                    <div className="text-slate-600">{c.region_name}</div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2.5 py-1 rounded-full font-bold text-[10px] ${c.coverageStatus === 'VISITED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : c.coverageStatus === 'VISIT_IN_PROGRESS'
                          ? 'bg-orange-100 text-orange-800'
                          : c.coverageStatus === 'OVERDUE'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                    >
                      {lang === 'hi'
                        ? COVERAGE_STATUS_LABELS[c.coverageStatus]?.hi || c.coverageStatus
                        : COVERAGE_STATUS_LABELS[c.coverageStatus]?.en || c.coverageStatus}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    {c.auditor_name ? (
                      <div>
                        <div className="font-semibold text-slate-800">{c.auditor_name}</div>
                        <div className="text-slate-600">
                          {String(c.valid_from).slice(0, 10)} → {String(c.valid_to).slice(0, 10)}
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-600">Unassigned</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right space-x-2">
                    {isAuditor && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleDownloadOfflinePack(c.branch_id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-700"
                        >
                          <Download className="w-3.5 h-3.5" /> {t(lang, 'offlinePackBtn')}
                        </button>
                        {!openVisit && c.auditor_user_id === user?.id && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartVisit(c, false)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-700 text-white font-bold"
                            >
                              <Play className="w-3 h-3" /> {t(lang, 'startGeofencedVisitBtn')}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleStartVisit(c, true)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 font-semibold"
                              title="Test geofence block outside branch"
                            >
                              <MapPin className="w-3 h-3" /> {t(lang, 'testRemoteBlockBtn')}
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Auditor Observations & HO Decision Desk */}
      <div className="premium-card p-5 space-y-4">
        <h2 className="text-sm font-extrabold text-slate-900">
          {t(lang, 'auditorObsTabTitle')}
        </h2>
        <div className="space-y-3">
          {observations.map((obs) => (
            <div key={obs.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${obs.severity === 'SERIOUS'
                      ? 'bg-rose-700 text-white'
                      : obs.severity === 'HIGH'
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-slate-200 text-slate-800'
                      }`}
                  >
                    {obs.severity === 'SERIOUS' && <ShieldAlert className="w-3 h-3 inline mr-1" />}
                    {lang === 'hi'
                      ? SEVERITY_LABELS[obs.severity]?.hi || obs.severity
                      : SEVERITY_LABELS[obs.severity]?.en || obs.severity}
                  </span>
                  <span className="font-bold text-slate-900">
                    {obs.branch_code} • {obs.title}
                  </span>
                  {obs.record_code && (
                    <span className="mono-code text-blue-700 font-semibold">({obs.record_code})</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-semibold">
                    {obs.is_frozen ? 'Frozen' : 'Open'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 font-bold">
                    HO: {obs.ho_decision}
                  </span>
                </div>
              </div>
              <p className="text-slate-700">{obs.description}</p>
              {obs.ho_decision_comment && (
                <div className="text-slate-600">
                  <strong>HO Decision Note:</strong> {obs.ho_decision_comment}
                </div>
              )}

              {/* Post-freeze linked clarifications (append-only) */}
              {Array.isArray(obs.clarifications) && obs.clarifications.length > 0 && (
                <div className="pl-3 border-l-2 border-blue-200 space-y-1 pt-1">
                  <div className="text-[11px] font-bold text-blue-900">
                    Post-Freeze Clarifications ({obs.clarifications.length})
                  </div>
                  {obs.clarifications.map((c: any) => (
                    <div key={c.id} className="text-[11px] text-slate-700">
                      <strong>{c.author_name}</strong> ({c.author_role}): {c.note}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  value={clarNote[obs.id] || ''}
                  onChange={(e) => setClarNote((p) => ({ ...p, [obs.id]: e.target.value }))}
                  placeholder="Append post-freeze clarification note..."
                  className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!clarNote[obs.id]) return;
                    await apiFetch(`/api/auditor/observations/${obs.id}/clarifications`, {
                      method: 'POST',
                      body: JSON.stringify({ note: clarNote[obs.id] }),
                    });
                    setClarNote((p) => ({ ...p, [obs.id]: '' }));
                    setMsg('Appended post-freeze clarification note.');
                    await loadAll();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-bold"
                >
                  Add Clarification
                </button>
              </div>

              {isHoSup && obs.ho_decision === 'PENDING' && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                  <input
                    type="text"
                    value={hoComment[obs.id] || ''}
                    onChange={(e) => setHoComment((p) => ({ ...p, [obs.id]: e.target.value }))}
                    placeholder="HO decision note..."
                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                  />
                  {(['NOTED', 'FORWARDED_TO_BRANCH', 'REFERRED_TO_RO', 'CLOSED'] as const).map(
                    (dec) => (
                      <button
                        key={dec}
                        type="button"
                        onClick={() => handleHoDecision(obs.id, dec)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-blue-50 font-bold text-slate-800"
                      >
                        {dec.replaceAll('_', ' ')}
                      </button>
                    )
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Close Visit OTP Modal */}
      {closingVisit && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="close-visit-modal-title"
        >
          <form
            onSubmit={handleConfirmClose}
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4"
          >
            <h3 id="close-visit-modal-title" className="text-base font-extrabold text-slate-900">
              {t(lang, 'closeVisitOtpBtn')}
            </h3>
            {closeOtpHint ? (
              <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-xs mono-code font-bold text-blue-900">
                Dev Mode Visit Close OTP: {closeOtpHint}
              </div>
            ) : (
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                {lang === 'hi'
                  ? 'कृपया अपने अलर्ट ड्रॉअर / पंजीकृत SMS व ईमेल पर प्राप्त 6-अंकीय OTP दर्ज करें।'
                  : 'Enter the 6-digit OTP delivered to your Alerts drawer / registered SMS & Email.'}
              </div>
            )}
            <div>
              <label htmlFor="close-visit-otp-input" className="block text-xs font-bold text-slate-700 mb-1">
                OTP Code
              </label>
              <input
                id="close-visit-otp-input"
                required
                value={closeOtp}
                onChange={(e) => setCloseOtp(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 mono-code font-bold"
              />
            </div>
            <div>
              <label htmlFor="close-visit-summary-input" className="block text-xs font-bold text-slate-700 mb-1">
                Closing Audit Summary
              </label>
              <textarea
                id="close-visit-summary-input"
                required
                rows={3}
                value={closingSummary}
                onChange={(e) => setClosingSummary(e.target.value)}
                placeholder="Overall branch physical audit summary..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setClosingVisit(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold"
              >
                {t(lang, 'confirmCancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                Verify OTP & Freeze Visit
              </button>
            </div>
          </form>
        </div>
      )}

      {cameraVisit && (
        <CameraCaptureModal
          open={Boolean(cameraVisit)}
          onClose={() => setCameraVisit(null)}
          onCapture={handleObsPhoto}
          branchCode={cameraVisit.branch_code || 'BRANCH'}
          branchLat={18.9256}
          branchLng={72.8242}
          recordCode={`AUDIT-${cameraVisit.id.slice(0, 6)}`}
          userId={user?.employeeCode || 'AUDITOR'}
        />
      )}
    </div>
  );
}
