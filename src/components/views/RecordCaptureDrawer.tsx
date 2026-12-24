'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  History,
  Info,
  KeyRound,
  Lock,
  LockOpen,
  Send,
  ShieldAlert,
  UserCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { apiFetch, API_BASE, uploadEvidenceResumable } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { localizeMessage, t } from '@/lib/i18n';
import { StatusBadge } from '@/components/StatusBadge';
import { CameraCaptureModal, CapturedPhotoPayload } from '@/components/CameraCaptureModal';
import { EvidenceLightbox } from '@/components/EvidenceLightbox';
import { saveOfflineQueueItem } from '@/lib/offlineStore';
import { validateComplianceDraft } from '@/lib/complianceValidator.mjs';

function buildPrefillNonEvidenceResponses(latestVersion: any, fieldsSchema: any[]) {
  if (!latestVersion) return {};
  const evidenceKeys = new Set(
    (fieldsSchema || [])
      .filter((f) => f.type === 'PHOTO' || f.type === 'DOCUMENT')
      .map((f) => f.key)
  );
  const src = latestVersion.field_responses || {};
  const clean: Record<string, any> = {};
  for (const [k, v] of Object.entries(src)) {
    if (!evidenceKeys.has(k)) {
      clean[k] = v;
    }
  }
  return clean;
}

export function RecordCaptureDrawer({
  recordId,
  onClose,
  onUpdated,
}: {
  recordId: string;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const { user, activeRole, lang, isOnline, refreshOfflineQueue } = usePortal();
  const [detail, setDetail] = useState<any>(null);
  const [tab, setTab] = useState<'CAPTURE' | 'HISTORY' | 'AUDITOR'>('CAPTURE');
  const [responseType, setResponseType] = useState<'COMPLIANT' | 'NOT_APPLICABLE' | 'NON_COMPLIANT'>('COMPLIANT');
  const [naReason, setNaReason] = useState('');
  const [actionPlan, setActionPlan] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [fieldResponses, setFieldResponses] = useState<Record<string, any>>({});
  const [pendingPhotos, setPendingPhotos] = useState<Record<string, CapturedPhotoPayload>>({});
  const [uploadedEvidenceIds, setUploadedEvidenceIds] = useState<string[]>([]);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadingCount, setUploadingCount] = useState<number>(0);
  const [cameraFieldKey, setCameraFieldKey] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<any[]>([]);
  const [conflictInfo, setConflictInfo] = useState<any>(null);
  const [lightboxEv, setLightboxEv] = useState<any>(null);
  const [changeReqField, setChangeReqField] = useState<any>(null);
  const [changeReqProposed, setChangeReqProposed] = useState('');
  const [changeReqCategory, setChangeReqCategory] = useState('Branch renamed');
  const [changeReqReason, setChangeReqReason] = useState('');
  const [changeReqDocFile, setChangeReqDocFile] = useState<File | null>(null);
  const [changeReqSubmitting, setChangeReqSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await apiFetch<any>(`/api/registers/${recordId}`);
        setDetail(res);
        const prefill = res.prefilledValues || {};
        if (res.draft && res.draft.status !== 'SUBMITTED') {
          if (res.draft.response_type) setResponseType(res.draft.response_type);
          if (res.draft.na_reason) setNaReason(res.draft.na_reason);
          if (res.draft.action_plan) setActionPlan(res.draft.action_plan);
          if (res.draft.target_date) setTargetDate(String(res.draft.target_date).slice(0, 10));
          setFieldResponses({ ...prefill, ...(res.draft.field_responses || {}) });
          if (res.draft.status === 'NEEDS_REVIEW') setConflictInfo(res.draft.conflict_details);
        } else if (res.versions && res.versions.length > 0) {
          // SDD 5.3: "Update this item" pre-fills non-evidence values from latest version, NEVER copying evidence
          const latest = res.versions[0];
          if (latest.response_type) setResponseType(latest.response_type);
          if (latest.na_reason) setNaReason(latest.na_reason);
          if (latest.action_plan) setActionPlan(latest.action_plan);
          if (latest.target_date) setTargetDate(String(latest.target_date).slice(0, 10));
          setFieldResponses({
            ...prefill,
            ...buildPrefillNonEvidenceResponses(latest, res.record?.fields_schema || []),
            ...(res.lockedFields || {}),
          });
        } else {
          setFieldResponses({ ...prefill, ...(res.lockedFields || {}) });
        }
      } catch (err: any) {
        setErrorMsg(err.message);
      }
    }
    load();
  }, [recordId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !cameraFieldKey && !lightboxEv) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cameraFieldKey, lightboxEv, onClose]);

  const clearFieldError = (fieldKey: string) => {
    setValidationErrors((prev) => prev.filter((e) => e.field !== fieldKey));
  };

  if (!detail) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end" role="dialog" aria-modal="true" aria-label={t(lang, 'loadingData')}>
        <div className="w-full max-w-3xl bg-white h-full p-8 flex items-center justify-center text-sm text-slate-600">
          {errorMsg ? localizeMessage(errorMsg, lang) : t(lang, 'loadingData')}
        </div>
      </div>
    );
  }

  const rec = detail.record;
  const fieldsSchema: any[] = Array.isArray(rec.fields_schema) ? rec.fields_schema : [];
  const canBranchCapture = ['BRANCH_USER', 'SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole);
  const lastReturn = (detail.decisions || []).find((d: any) =>
    ['RETURN', 'HO_RETURN_TO_BRANCH'].includes(d.decision_type)
  );

  const handlePhotoCaptured = async (fieldKey: string, payload: CapturedPhotoPayload) => {
    setErrorMsg('');
    setPendingPhotos((prev) => ({ ...prev, [fieldKey]: payload }));
    if (isOnline) {
      setUploadingCount((c) => c + 1);
      setUploadProgress(10);
      try {
        const uploaded = await uploadEvidenceResumable({
          blob: payload.blob,
          fileName: payload.fileName,
          branchId: rec.branch_id,
          recordId: rec.id,
          latitude: payload.latitude,
          longitude: payload.longitude,
          gpsAccuracyM: payload.gpsAccuracyM,
          capturedAt: payload.capturedAt,
          deviceInfo: payload.deviceInfo,
          stampData: payload.stampData,
          onProgress: (pct) => setUploadProgress(pct),
        });
        setFieldResponses((prev) => ({ ...prev, [fieldKey]: uploaded.evidence.id }));
        setUploadedEvidenceIds((prev) => [...prev, uploaded.evidence.id]);
        setValidationErrors((prev) => prev.filter((e) => e.field !== fieldKey));
        setStatusMsg(
          `Photo uploaded (${uploaded.evidence.distance_from_branch_m ?? '?'}m from branch, SHA-256 verified)`
        );
      } catch (err: any) {
        setErrorMsg(`Upload error: ${err.message}`);
      } finally {
        setUploadingCount((c) => Math.max(0, c - 1));
        setTimeout(() => setUploadProgress(0), 800);
      }
    } else {
      // Offline mode: hold dataUrl in fieldResponses marker and pendingPhotos
      setFieldResponses((prev) => ({ ...prev, [fieldKey]: `OFFLINE_PENDING:${fieldKey}` }));
      setValidationErrors((prev) => prev.filter((e) => e.field !== fieldKey));
      setStatusMsg('Captured offline! Stamp embedded; will upload automatically when online.');
    }
  };

  const handleDocUpload = async (fieldKey: string, file: File) => {
    setErrorMsg('');
    if (!isOnline) {
      setErrorMsg('Document file selection requires online connection or photo capture');
      return;
    }
    setUploadingCount((c) => c + 1);
    setUploadProgress(25);
    try {
      const uploaded = await uploadEvidenceResumable({
        blob: file,
        fileName: file.name,
        branchId: rec.branch_id,
        recordId: rec.id,
        capturedAt: new Date().toISOString(),
        onProgress: (pct) => setUploadProgress(pct),
      });
      setFieldResponses((prev) => ({ ...prev, [fieldKey]: uploaded.evidence.id }));
      setUploadedEvidenceIds((prev) => [...prev, uploaded.evidence.id]);
      setValidationErrors((prev) => prev.filter((e) => e.field !== fieldKey));
      setStatusMsg(`Document uploaded (${file.name}, SHA-256 verified).`);
    } catch (err: any) {
      setErrorMsg(`Upload error: ${err.message}`);
    } finally {
      setUploadingCount((c) => Math.max(0, c - 1));
      setTimeout(() => setUploadProgress(0), 800);
    }
  };

  const handleValidate = async () => {
    setErrorMsg('');
    setStatusMsg('');
    // Run identical shared RULE-12 validator locally on web before calling server
    const localErrors = validateComplianceDraft({
      responseType,
      naReason,
      actionPlan,
      targetDate,
      fieldResponses,
      fieldsSchema,
    });
    if (!isOnline) {
      setValidationErrors(localErrors);
      if (localErrors.length === 0) {
        setStatusMsg('Offline shared validation passed.');
      }
      return localErrors.length === 0;
    }
    const res = await apiFetch<{ valid: boolean; errors: any[] }>(
      `/api/registers/${rec.id}/validate`,
      {
        method: 'POST',
        body: JSON.stringify({
          responseType,
          naReason,
          actionPlan,
          targetDate,
          fieldResponses,
        }),
      }
    );
    setValidationErrors(res.errors);
    if (res.valid) setStatusMsg('Draft validated cleanly — ready to submit.');
    return res.valid;
  };

  const handleSaveDraft = async () => {
    setErrorMsg('');
    setStatusMsg('');
    const res = await apiFetch<any>(`/api/registers/${rec.id}/draft`, {
      method: 'PUT',
      headers: {
        'If-Match': `"${rec.version_lock}"`,
      },
      body: JSON.stringify({
        baseVersionLock: rec.version_lock,
        responseType,
        naReason,
        actionPlan,
        targetDate,
        fieldResponses,
      }),
    });
    setValidationErrors(res.validationErrors || []);
    setStatusMsg('Draft saved.');
  };

  const handleRequestOneTimeChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!changeReqField) return;
    const finalReason = changeReqCategory
      ? changeReqReason.trim()
        ? `${changeReqCategory}: ${changeReqReason.trim()}`
        : changeReqCategory
      : changeReqReason.trim();
    if (finalReason.length < 5) {
      setErrorMsg('Change justification must be at least 5 characters.');
      return;
    }
    setErrorMsg('');
    setStatusMsg('');
    setChangeReqSubmitting(true);
    try {
      let supportingEvidenceId: string | undefined;
      if (changeReqDocFile) {
        const bytes = new Uint8Array(await changeReqDocFile.arrayBuffer());
        let binary = '';
        for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
        const fileBase64 = btoa(binary);
        const upRes = await apiFetch<any>('/api/evidence/upload', {
          method: 'POST',
          body: JSON.stringify({
            branchId: rec.branch_id,
            recordId: rec.id,
            fileName: changeReqDocFile.name,
            mimeType: changeReqDocFile.type || 'application/pdf',
            fileBase64,
          }),
        });
        supportingEvidenceId = upRes.evidence?.id;
      }

      await apiFetch(`/api/registers/${rec.id}/field-change-requests`, {
        method: 'POST',
        body: JSON.stringify({
          fieldKey: changeReqField.key,
          proposedValue: changeReqProposed,
          reason: finalReason,
          supportingEvidenceId: supportingEvidenceId || null,
        }),
      });
      setStatusMsg(
        `Change request submitted for "${changeReqField.label}" (sent to RO Checker → HO Approver).`
      );
      setChangeReqField(null);
      setChangeReqProposed('');
      setChangeReqReason('');
      setChangeReqDocFile(null);
      const refreshed = await apiFetch<any>(`/api/registers/${rec.id}`);
      setDetail(refreshed);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setChangeReqSubmitting(false);
    }
  };

  const handleSubmit = async (forceResolve = false) => {
    setErrorMsg('');
    setStatusMsg('');
    setSubmitting(true);
    try {
      if (!isOnline) {
        const offlinePhotos = Object.entries(pendingPhotos).map(([fieldKey, p]) => ({
          fieldKey,
          fileName: p.fileName,
          dataUrl: p.dataUrl,
          latitude: p.latitude,
          longitude: p.longitude,
          gpsAccuracyM: p.gpsAccuracyM,
          capturedAt: p.capturedAt,
          deviceInfo: p.deviceInfo,
          stampData: p.stampData,
        }));
        await saveOfflineQueueItem({
          localQueueId: `${rec.id}-${Date.now()}`,
          recordId: rec.id,
          recordCode: rec.record_code,
          branchId: rec.branch_id,
          responseType,
          naReason,
          actionPlan,
          targetDate,
          fieldResponses,
          expectedVersionLock: rec.version_lock,
          clientCapturedAt: new Date().toISOString(),
          captureLatitude: offlinePhotos[0]?.latitude ?? rec.branch_latitude,
          captureLongitude: offlinePhotos[0]?.longitude ?? rec.branch_longitude,
          captureAccuracyM: offlinePhotos[0]?.gpsAccuracyM ?? 15,
          pendingPhotos: offlinePhotos,
          status: 'QUEUED',
          createdAt: new Date().toISOString(),
        });
        await refreshOfflineQueue();
        setStatusMsg('Saved to IndexedDB Offline Sync Queue! Will auto-submit on reconnect.');
        onUpdated();
        return;
      }

      const valid = await handleValidate();
      if (!valid) {
        setErrorMsg('Please fix highlighted missing fields before submitting.');
        return;
      }

      await apiFetch(`/api/registers/${rec.id}/submit`, {
        method: 'POST',
        headers: {
          'If-Match': `"${rec.version_lock}"`,
        },
        body: JSON.stringify({
          responseType,
          naReason: responseType === 'NOT_APPLICABLE' ? naReason : null,
          actionPlan: responseType === 'NON_COMPLIANT' ? actionPlan : null,
          targetDate: responseType === 'NON_COMPLIANT' ? targetDate : null,
          fieldResponses,
          evidenceIds: uploadedEvidenceIds,
          expectedVersionLock: rec.version_lock,
          forceResolveConflict: forceResolve,
          submissionSource: 'WEB',
          clientCapturedAt: new Date().toISOString(),
          captureLatitude: rec.branch_latitude,
          captureLongitude: rec.branch_longitude,
          captureAccuracyM: 12,
        }),
      });
      setValidationErrors([]);
      setErrorMsg('');
      setStatusMsg('New compliance version submitted for RO verification!');
      const refreshed = await apiFetch<any>(`/api/registers/${rec.id}`);
      setDetail(refreshed);
      setConflictInfo(null);
      onUpdated();
    } catch (err: any) {
      if (err.code === 'RECORD_CHANGED' || err.code === 'SYNC_CONFLICT_NEEDS_REVIEW') {
        setConflictInfo(err.details?.conflictDetails);
      }
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Record ${rec.record_code}`}
    >
      <div className="w-full max-w-3xl bg-white h-full shadow-2xl flex flex-col border-l border-slate-200">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/80 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="mono-code text-xs font-bold px-2.5 py-0.5 rounded-lg bg-blue-100 text-blue-900">
                {rec.record_code}
              </span>
              <StatusBadge status={rec.lifecycle_status} lang={lang} />
              {rec.due_for_refresh && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
                  {t(lang, 'dueForRefresh')}
                </span>
              )}
            </div>
            <h2 className="text-lg font-extrabold text-slate-900 mt-1.5">
              {lang === 'hi' && rec.title_hi ? rec.title_hi : rec.title}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {rec.branch_code} ({rec.branch_name}) • {rec.rbi_circular_ref}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-600 hover:bg-slate-200/70"
            aria-label="Close record drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-navigation Tabs (Capture | Version History | Separate Auditor Observations Tab) */}
        <div className="px-6 pt-3 border-b border-slate-200 flex gap-2 bg-white">
          <button
            type="button"
            onClick={() => setTab('CAPTURE')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition ${tab === 'CAPTURE'
              ? 'border-blue-700 text-blue-800'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            {t(lang, 'tabCapture')}
          </button>
          <button
            type="button"
            onClick={() => setTab('HISTORY')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 flex items-center gap-1.5 transition ${tab === 'HISTORY'
              ? 'border-blue-700 text-blue-800'
              : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
          >
            <History className="w-3.5 h-3.5" />
            {t(lang, 'tabHistory')} ({detail.versions?.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setTab('AUDITOR')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 flex items-center gap-1.5 transition ${tab === 'AUDITOR'
              ? 'border-orange-600 text-orange-800'
              : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
          >
            <UserCheck className="w-3.5 h-3.5" />
            Auditor Observations ({detail.auditorObservations?.length || 0})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {tab === 'CAPTURE' && (
            <>
              {/* Returned Alert Banner */}
              {rec.lifecycle_status === 'RETURNED_TO_BRANCH' && lastReturn && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 space-y-1">
                  <div className="text-xs font-extrabold uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-rose-600" />
                    Returned by Checker ({lastReturn.reason_code || 'CORRECTION_NEEDED'})
                  </div>
                  <div className="text-sm font-medium">{lastReturn.comment}</div>
                </div>
              )}

              {/* Conflict Needs Review Banner */}
              {conflictInfo && (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 space-y-2">
                  <div className="text-xs font-extrabold uppercase flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-700" />
                    Conflict Detected — Draft Marked &quot;Needs Review&quot;
                  </div>
                  <p className="text-xs">
                    The server record advanced while your draft was offline (expected lock{' '}
                    {conflictInfo.expectedVersionLock}, server lock {conflictInfo.serverVersionLock}).
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSubmit(true)}
                    className="px-3 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-bold"
                  >
                    Resolve Conflict & Submit New Version
                  </button>
                </div>
              )}

              {/* Guidance + Sample Photo */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                <div className="sm:col-span-7 space-y-1.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-blue-800 flex items-center gap-1.5">
                    <Info className="w-3.5 h-3.5" /> Item Guidance Before Capture
                  </div>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    {lang === 'hi' && rec.guidance_text_hi ? rec.guidance_text_hi : rec.guidance_text}
                  </p>
                </div>
                {rec.sample_photo_url && (
                  <div className="sm:col-span-5">
                    <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">
                      Sample Reference Photo
                    </div>
                    <img
                      src={`${API_BASE}${rec.sample_photo_url}`}
                      alt="Sample Guidance"
                      className="w-full h-28 object-cover rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                )}
              </div>

              {statusMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" /> {localizeMessage(statusMsg, lang)}
                </div>
              )}
              {errorMsg && (
                <div role="alert" className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold">
                  {localizeMessage(errorMsg, lang)}
                </div>
              )}
              {validationErrors.length > 0 && (
                <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-1">
                  <div className="text-xs font-bold text-rose-900">
                    {lang === 'hi' ? 'अधूरे / अमान्य फ़ील्ड:' : 'Missing / Invalid Fields:'}
                  </div>
                  <ul className="list-disc pl-5 text-xs text-rose-800 space-y-0.5">
                    {validationErrors.map((e, i) => (
                      <li key={i}>{localizeMessage(e.message, lang)}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* PD-11: Compliance Response Type Selector (Compliant / Not Applicable / Non-Compliant) */}
              <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
                <div className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  {lang === 'hi' ? 'अनुपालन प्रतिक्रिया प्रकार (Compliance Response Type)' : 'Compliance Response Type'}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['COMPLIANT', 'Compliant', 'अनुपालित'],
                      ['NOT_APPLICABLE', 'Not Applicable', 'लागू नहीं'],
                      ['NON_COMPLIANT', 'Non-Compliant', 'गैर-अनुपालित'],
                    ] as const
                  ).map(([valOpt, enLabel, hiLabel]) => (
                    <button
                      key={valOpt}
                      type="button"
                      disabled={!canBranchCapture}
                      onClick={() => {
                        setResponseType(valOpt);
                        clearFieldError('naReason');
                        clearFieldError('actionPlan');
                        clearFieldError('targetDate');
                      }}
                      className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition ${
                        responseType === valOpt
                          ? valOpt === 'COMPLIANT'
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                            : valOpt === 'NOT_APPLICABLE'
                              ? 'bg-slate-100 border-slate-500 text-slate-900'
                              : 'bg-rose-50 border-rose-500 text-rose-900'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      } disabled:opacity-60`}
                    >
                      {lang === 'hi' ? hiLabel : enLabel}
                    </button>
                  ))}
                </div>

                {responseType === 'NOT_APPLICABLE' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {lang === 'hi' ? 'लागू न होने का कारण *' : 'Not Applicable Reason (Mandatory) *'}
                    </label>
                    <textarea
                      rows={2}
                      disabled={!canBranchCapture}
                      value={naReason}
                      onChange={(e) => {
                        setNaReason(e.target.value);
                        clearFieldError('naReason');
                      }}
                      placeholder="Explain clearly why this compliance parameter does not apply to this branch..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs disabled:bg-slate-50"
                    />
                  </div>
                )}

                {responseType === 'NON_COMPLIANT' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-rose-800 mb-1">
                        {lang === 'hi' ? 'सुधारात्मक कार्य योजना *' : 'Remediation Action Plan (Mandatory) *'}
                      </label>
                      <input
                        disabled={!canBranchCapture}
                        value={actionPlan}
                        onChange={(e) => {
                          setActionPlan(e.target.value);
                          clearFieldError('actionPlan');
                        }}
                        placeholder="Corrective action & vendor/work order details..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs disabled:bg-slate-50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-rose-800 mb-1">
                        {lang === 'hi' ? 'लक्ष्य तिथि *' : 'Target Date *'}
                      </label>
                      <input
                        type="date"
                        disabled={!canBranchCapture}
                        value={targetDate}
                        onChange={(e) => {
                          setTargetDate(e.target.value);
                          clearFieldError('targetDate');
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs disabled:bg-slate-50"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Dynamic Parameter Fields (all 19 types + ONE_TIME prefill/lock/CR) */}
              <div className="space-y-4">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  {t(lang, 'fieldsHeader')}
                </div>
                  {fieldsSchema.map((f) => {
                    const val = fieldResponses[f.key];
                    const hasError = validationErrors.some((e) => e.field === f.key);
                    const inputId = `field-${f.key}`;
                    const isOneTime = (f.captureMode || 'RECURRING') === 'ONE_TIME';
                    const isLockedByAccept =
                      isOneTime && detail?.lockedFields && detail.lockedFields[f.key] !== undefined;
                    const isMasterPrefill =
                      isOneTime && Boolean(f.prefillSource) && Boolean(detail?.prefilledValues?.[f.key]);
                    const isUnlockedByCr =
                      Array.isArray(detail?.unlockedFieldKeys) && detail.unlockedFieldKeys.includes(f.key);
                    const fieldEditable =
                      canBranchCapture && (!(isLockedByAccept || isMasterPrefill) || isUnlockedByCr);

                    return (
                      <div
                        key={f.key}
                        className={`p-4 rounded-xl border ${hasError ? 'border-rose-300 bg-rose-50/30' : isOneTime ? 'border-indigo-200 bg-indigo-50/15' : 'border-slate-200 bg-white'
                          } space-y-2`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label htmlFor={inputId} className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                            {lang === 'hi' && f.labelHi ? f.labelHi : f.label}{' '}
                            {f.required && <span className="text-rose-600">*</span>}
                          </label>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isOneTime && (
                              <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">
                                ONE-TIME
                              </span>
                            )}
                            {isLockedByAccept && !isUnlockedByCr && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold">
                                <Lock className="w-3 h-3" /> Locked (Requires Approval to Change)
                              </span>
                            )}
                            {isMasterPrefill && !isLockedByAccept && !isUnlockedByCr && (
                              <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold">
                                Master Prefill
                              </span>
                            )}
                            {isUnlockedByCr && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                <LockOpen className="w-3 h-3" /> Unlocked (1 Submission)
                              </span>
                            )}
                            {(isLockedByAccept || isMasterPrefill) && !isUnlockedByCr && canBranchCapture && (
                              <button
                                type="button"
                                onClick={() => {
                                  setChangeReqField(f);
                                  setChangeReqProposed(val !== undefined && val !== null ? String(val) : '');
                                  setChangeReqReason('');
                                }}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[10px] font-bold"
                              >
                                <KeyRound className="w-3 h-3" /> Request Change
                              </button>
                            )}
                            <span className="mono-code text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              {f.type}
                            </span>
                          </div>
                        </div>

                        {changeReqField?.key === f.key && (
                          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-2 text-xs">
                            <div className="font-bold text-amber-950">
                              Request Change to "{f.label}" (Requires RO Recommendation + HO Approval)
                            </div>
                            <input
                              value={changeReqProposed}
                              onChange={(e) => setChangeReqProposed(e.target.value)}
                              placeholder="Proposed new value..."
                              className="w-full px-3 py-1.5 rounded-lg border border-amber-300 bg-white"
                            />
                            <select
                              aria-label="Reason Category"
                              value={changeReqCategory}
                              onChange={(e) => setChangeReqCategory(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg border border-amber-300 bg-white font-semibold"
                            >
                              <option value="Branch renamed">Branch renamed</option>
                              <option value="Branch relocated">Branch relocated</option>
                              <option value="Merger or code change">Merger or code change</option>
                              <option value="Data entry error">Data entry error</option>
                              <option value="Other">Other</option>
                            </select>
                            <input
                              value={changeReqReason}
                              onChange={(e) => setChangeReqReason(e.target.value)}
                              placeholder="Additional justification details (optional if category covers it)..."
                              className="w-full px-3 py-1.5 rounded-lg border border-amber-300 bg-white"
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <label className="text-[11px] font-bold text-amber-900 cursor-pointer px-2.5 py-1 rounded-lg border border-amber-300 bg-white hover:bg-amber-100">
                                {changeReqDocFile
                                  ? `✓ ${changeReqDocFile.name}`
                                  : 'Attach Supporting Document (Optional)'}
                                <input
                                  type="file"
                                  accept=".pdf,image/*"
                                  className="hidden"
                                  onChange={(e) => setChangeReqDocFile(e.target.files?.[0] || null)}
                                />
                              </label>
                            </div>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={changeReqSubmitting}
                                onClick={handleRequestOneTimeChange}
                                className="px-3 py-1.5 rounded-lg bg-amber-700 text-white font-bold disabled:opacity-50"
                              >
                                {changeReqSubmitting ? 'Sending...' : 'Submit Change Request'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setChangeReqField(null)}
                                className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white font-semibold"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}

                        {f.type === 'PHOTO' && (
                          <div className="space-y-2">
                            <button
                              type="button"
                              disabled={!canBranchCapture}
                              onClick={() => setCameraFieldKey(f.key)}
                              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold disabled:opacity-50"
                            >
                              <Camera className="w-4 h-4" />
                              Open In-App Camera (No Gallery)
                            </button>
                            {uploadProgress > 0 && (
                              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-blue-600 transition-all"
                                  style={{ width: `${uploadProgress}%` }}
                                />
                              </div>
                            )}
                            {pendingPhotos[f.key] && (
                              <img
                                src={pendingPhotos[f.key].dataUrl}
                                alt="Captured Stamped Evidence"
                                className="w-56 h-36 object-cover rounded-lg border border-slate-200"
                              />
                            )}
                            {val && !pendingPhotos[f.key] && (
                              <div className="text-xs text-emerald-700 font-semibold">
                                Evidence Attached ({String(val).slice(0, 8)}...)
                              </div>
                            )}
                          </div>
                        )}

                        {f.type === 'DOCUMENT' && (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-3">
                              <label
                                htmlFor={inputId}
                                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold ${!canBranchCapture || uploadingCount > 0
                                  ? 'opacity-50 cursor-not-allowed'
                                  : 'cursor-pointer'
                                  }`}
                              >
                                <FileText className="w-4 h-4 text-slate-700" />
                                {t(lang, 'docUploadLabel')}
                                <input
                                  id={inputId}
                                  type="file"
                                  disabled={!canBranchCapture || uploadingCount > 0}
                                  accept=".pdf,.png,.jpg,.jpeg"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) handleDocUpload(f.key, file);
                                  }}
                                />
                              </label>
                              {val && (
                                <span className="text-xs font-semibold text-emerald-700">
                                  Attached ({String(val).slice(0, 8)}...)
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {f.type === 'YES_NO' && (
                          <div className="flex gap-2">
                            {['YES', 'NO'].map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                disabled={!canBranchCapture}
                                onClick={() => {
                                  setFieldResponses((prev) => ({ ...prev, [f.key]: opt }));
                                  clearFieldError(f.key);
                                }}
                                className={`px-4 py-1.5 rounded-lg border text-xs font-bold ${val === opt
                                  ? 'bg-blue-700 text-white border-blue-700'
                                  : 'bg-white text-slate-700 border-slate-200'
                                  }`}
                              >
                                {opt}
                              </button>
                            ))}
                          </div>
                        )}

                        {(f.type === 'TEXT' ||
                          f.type === 'NUMBER' ||
                          f.type === 'DATE' ||
                          f.type === 'TIME' ||
                          f.type === 'DATETIME' ||
                          f.type === 'EMAIL' ||
                          f.type === 'PHONE' ||
                          f.type === 'URL') && (
                          <input
                            id={inputId}
                            type={
                              f.type === 'NUMBER'
                                ? 'number'
                                : f.type === 'DATE'
                                  ? 'date'
                                  : f.type === 'TIME'
                                    ? 'time'
                                    : f.type === 'DATETIME'
                                      ? 'datetime-local'
                                      : f.type === 'EMAIL'
                                        ? 'email'
                                        : f.type === 'PHONE'
                                          ? 'tel'
                                          : f.type === 'URL'
                                            ? 'url'
                                            : 'text'
                            }
                            placeholder={
                              f.type === 'EMAIL'
                                ? 'name@example.com'
                                : f.type === 'PHONE'
                                  ? '+91 98765 43210'
                                  : f.type === 'URL'
                                    ? 'https://example.com'
                                    : undefined
                            }
                            disabled={!fieldEditable}
                            value={val ?? ''}
                            onChange={(e) => {
                              setFieldResponses((prev) => ({ ...prev, [f.key]: e.target.value }));
                              clearFieldError(f.key);
                            }}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm disabled:bg-slate-50 disabled:text-slate-500"
                          />
                        )}

                        {f.type === 'TEXTAREA' && (
                          <textarea
                            id={inputId}
                            rows={3}
                            disabled={!canBranchCapture}
                            value={val ?? ''}
                            onChange={(e) => {
                              setFieldResponses((prev) => ({ ...prev, [f.key]: e.target.value }));
                              clearFieldError(f.key);
                            }}
                            placeholder={lang === 'hi' ? 'विस्तृत विवरण दर्ज करें...' : 'Enter detailed remarks...'}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm disabled:bg-slate-50 disabled:text-slate-500"
                          />
                        )}

                        {f.type === 'DROPDOWN' && (
                          <select
                            id={inputId}
                            disabled={!canBranchCapture}
                            value={val ?? ''}
                            onChange={(e) => {
                              setFieldResponses((prev) => ({ ...prev, [f.key]: e.target.value }));
                              clearFieldError(f.key);
                            }}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm disabled:bg-slate-50 disabled:text-slate-500"
                          >
                            <option value="">{lang === 'hi' ? 'विकल्प चुनें...' : 'Select an option...'}</option>
                            {(f.options || []).map((opt: string) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        )}

                        {f.type === 'RADIO' && (
                          <div className="flex flex-wrap gap-2">
                            {(f.options || []).map((opt: string) => {
                              const selected = val === opt;
                              return (
                                <label
                                  key={opt}
                                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                                    selected
                                      ? 'bg-blue-50 border-blue-500 text-blue-800'
                                      : 'bg-white border-slate-200 text-slate-700'
                                  } ${canBranchCapture ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'}`}
                                >
                                  <input
                                    type="radio"
                                    name={`radio-${f.key}`}
                                    disabled={!canBranchCapture}
                                    checked={selected}
                                    onChange={() => {
                                      setFieldResponses((prev) => ({ ...prev, [f.key]: opt }));
                                      clearFieldError(f.key);
                                    }}
                                  />
                                  {opt}
                                </label>
                              );
                            })}
                          </div>
                        )}

                        {f.type === 'CURRENCY' && (
                          <div className="flex items-center rounded-lg border border-slate-200 overflow-hidden bg-white">
                            <span className="px-3 py-2 bg-slate-50 border-r border-slate-200 text-xs font-bold text-slate-700">
                              ₹
                            </span>
                            <input
                              id={inputId}
                              type="number"
                              min="0"
                              step="0.01"
                              disabled={!canBranchCapture}
                              value={val ?? ''}
                              onChange={(e) => {
                                setFieldResponses((prev) => ({ ...prev, [f.key]: e.target.value }));
                                clearFieldError(f.key);
                              }}
                              placeholder="0.00"
                              className="w-full px-3 py-2 text-sm focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
                            />
                          </div>
                        )}

                        {f.type === 'PERCENTAGE' && (
                          <div className="flex items-center rounded-lg border border-slate-200 overflow-hidden bg-white">
                            <input
                              id={inputId}
                              type="number"
                              min="0"
                              max="100"
                              step="0.1"
                              disabled={!canBranchCapture}
                              value={val ?? ''}
                              onChange={(e) => {
                                setFieldResponses((prev) => ({ ...prev, [f.key]: e.target.value }));
                                clearFieldError(f.key);
                              }}
                              placeholder="0–100"
                              className="w-full px-3 py-2 text-sm focus:outline-none disabled:bg-slate-50 disabled:text-slate-500"
                            />
                            <span className="px-3 py-2 bg-slate-50 border-l border-slate-200 text-xs font-bold text-slate-700">
                              %
                            </span>
                          </div>
                        )}

                        {f.type === 'RATING' && (
                          <div className="flex items-center gap-2">
                            {[1, 2, 3, 4, 5].map((star) => {
                              const current = Number(val || 0);
                              const active = current >= star;
                              return (
                                <button
                                  key={star}
                                  type="button"
                                  disabled={!canBranchCapture}
                                  aria-pressed={current === star}
                                  onClick={() => {
                                    setFieldResponses((prev) => ({ ...prev, [f.key]: star }));
                                    clearFieldError(f.key);
                                  }}
                                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition disabled:opacity-60 disabled:cursor-not-allowed ${
                                    active
                                      ? 'bg-amber-100 border-amber-400 text-amber-900'
                                      : 'bg-white border-slate-200 text-slate-600'
                                  }`}
                                >
                                  ★ {star}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {f.type === 'MULTISELECT' && (
                          <div className="flex flex-wrap gap-2">
                            {(f.options || []).map((opt: string) => {
                              const arr: string[] = Array.isArray(val) ? val : [];
                              const checked = arr.includes(opt);
                              return (
                                <button
                                  key={opt}
                                  type="button"
                                  disabled={!canBranchCapture}
                                  onClick={() => {
                                    const next = checked
                                      ? arr.filter((x) => x !== opt)
                                      : [...arr, opt];
                                    setFieldResponses((prev) => ({ ...prev, [f.key]: next }));
                                  }}
                                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold disabled:opacity-60 disabled:cursor-not-allowed ${checked
                                    ? 'bg-blue-50 border-blue-500 text-blue-800'
                                    : 'bg-white border-slate-200 text-slate-600'
                                    }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {f.type === 'CHECKLIST' && (
                          <div className="space-y-1.5">
                            {(f.options || []).map((opt: string) => {
                              const obj = val && typeof val === 'object' ? val : {};
                              return (
                                <label
                                  key={opt}
                                  className={`flex items-center gap-2 text-xs text-slate-700 ${
                                    canBranchCapture ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    disabled={!canBranchCapture}
                                    checked={Boolean(obj[opt])}
                                    onChange={(e) =>
                                      setFieldResponses((prev) => ({
                                        ...prev,
                                        [f.key]: { ...obj, [opt]: e.target.checked },
                                      }))
                                    }
                                    className="rounded border-slate-300"
                                  />
                                  {opt}
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
            </>
          )}

          {tab === 'HISTORY' && (
            <div className="space-y-5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Immutable Capture Versions (Append-Only)
                </h3>
                <div className="space-y-3">
                  {(detail.versions || []).map((v: any) => {
                    const vEv = (detail.evidence || []).filter(
                      (e: any) => e.record_version_id === v.id
                    );
                    return (
                      <div key={v.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="mono-code text-xs font-bold text-slate-900">
                            Version v{v.version_number} • {v.response_type}
                          </span>
                          <span className="text-xs text-slate-500 flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {new Date(v.submitted_at).toLocaleString()}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600">
                          Submitted by{' '}
                          <strong>
                            {v.submitted_by_name}
                            {v.submitted_by_code ? ` (${v.submitted_by_code})` : ''}
                          </strong>
                          {v.submitted_by_seat_code && (
                            <span className="ml-1.5 mono-code text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 font-bold">
                              {v.submitted_by_seat_code}
                            </span>
                          )}{' '}
                          • ({v.submission_source})
                        </div>
                        {vEv.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {vEv.map((ev: any) => (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={() => setLightboxEv(ev)}
                                className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-blue-700 hover:bg-blue-50 flex items-center gap-1.5"
                              >
                                <Camera className="w-3.5 h-3.5" />
                                View Evidence ({ev.flags?.length || 0} flags)
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {(detail.changeRequests || []).length > 0 && (
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                    One-Time Field Change Requests (PD-42)
                  </h3>
                  <div className="space-y-2.5">
                    {detail.changeRequests.map((cr: any) => (
                      <div key={cr.id} className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 text-xs space-y-1">
                        <div className="flex items-center justify-between font-bold text-slate-900">
                          <span className="mono-code">{cr.field_key}</span>
                          <span className="px-2 py-0.5 rounded bg-white border border-amber-300 text-[10px]">
                            {cr.status}
                          </span>
                        </div>
                        <div className="font-semibold text-slate-900">
                          {String(cr.current_value ?? '—')} → {String(cr.proposed_value ?? '—')}
                        </div>
                        <div className="text-slate-700">
                          <strong>Reason:</strong> {cr.reason} • By {cr.requested_by_name}
                        </div>
                        {cr.ro_comment && (
                          <div className="text-indigo-800">
                            <strong>RO ({cr.ro_recommended_by_name}):</strong> {cr.ro_comment}
                          </div>
                        )}
                        {cr.ho_comment && (
                          <div className="text-emerald-800">
                            <strong>HO ({cr.ho_decided_by_name}):</strong> {cr.ho_comment}
                          </div>
                        )}
                        {cr.supporting_evidence_signed_url && (
                          <a
                            href={`${API_BASE}${cr.supporting_evidence_signed_url}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block text-blue-700 font-bold hover:underline"
                          >
                            View Supporting Doc ({cr.supporting_file_name || 'Attachment'})
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Verification & Supervisory Decisions
                </h3>
                <div className="space-y-2.5">
                  {(detail.decisions || []).map((d: any) => (
                    <div key={d.id} className="p-3.5 rounded-xl border border-slate-200 bg-white text-xs space-y-1">
                      <div className="flex items-center justify-between font-bold text-slate-900">
                        <span>
                          {d.decision_type} → {d.resulting_status}
                        </span>
                        <span className="text-slate-500 font-normal">
                          {new Date(d.decided_at).toLocaleString()}
                        </span>
                      </div>
                      <div className="text-slate-600">
                        By {d.actor_name}
                        {d.actor_code ? ` (${d.actor_code})` : ''} • {d.actor_role}
                        {d.actor_seat_code && (
                          <span className="ml-1.5 mono-code text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 font-bold">
                            {d.actor_seat_code}
                          </span>
                        )}{' '}
                        {d.reason_code ? `• ${d.reason_code}` : ''}
                      </div>
                      {d.comment && <div className="text-slate-800 pt-0.5">{d.comment}</div>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'AUDITOR' && (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-orange-50 border border-orange-200 text-xs text-orange-900 font-medium">
                Auditor observations live in this isolated tab and never mutate a branch compliance record directly.
              </div>
              {(detail.auditorObservations || []).length === 0 ? (
                <div className="text-center py-10 text-sm text-slate-400">
                  No auditor observations logged against this record.
                </div>
              ) : (
                detail.auditorObservations.map((obs: any) => (
                  <div key={obs.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${obs.severity === 'SERIOUS'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                          }`}
                      >
                        {obs.severity}
                      </span>
                      <span className="text-xs font-semibold text-slate-500">
                        {obs.is_frozen ? 'Frozen (Visit Closed)' : 'Open Visit'} • HO: {obs.ho_decision}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">{obs.title}</div>
                    <div className="text-xs text-slate-600">{obs.description}</div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        {tab === 'CAPTURE' && canBranchCapture && (
          <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {isOnline && (
                <>
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    {t(lang, 'draftSaved')}
                  </button>
                  <button
                    type="button"
                    onClick={handleValidate}
                    className="px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 text-xs font-bold text-blue-800 hover:bg-blue-100"
                  >
                    {t(lang, 'validateDraft')}
                  </button>
                </>
              )}
            </div>
            <button
              type="button"
              disabled={submitting || uploadingCount > 0}
              onClick={() => handleSubmit(false)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold shadow-sm disabled:opacity-60"
            >
              {!isOnline ? <WifiOff className="w-4 h-4" /> : <Send className="w-4 h-4" />}
              {uploadingCount > 0
                ? 'Uploading evidence...'
                : submitting
                  ? 'Submitting...'
                  : !isOnline
                    ? 'Queue Offline Submission'
                    : t(lang, 'submitVersion')}
            </button>
          </div>
        )}
      </div>

      <CameraCaptureModal
        open={Boolean(cameraFieldKey)}
        onClose={() => setCameraFieldKey(null)}
        onCapture={(payload) => {
          if (cameraFieldKey) handlePhotoCaptured(cameraFieldKey, payload);
        }}
        branchCode={rec.branch_code}
        branchLat={rec.branch_latitude}
        branchLng={rec.branch_longitude}
        recordCode={rec.record_code}
        userId={user?.employeeCode || 'USER'}
      />

      <EvidenceLightbox evidence={lightboxEv} onClose={() => setLightboxEv(null)} />
    </div>
  );
}
