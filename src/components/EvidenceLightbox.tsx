'use client';

import React, { useEffect, useState } from 'react';
import { X, ShieldAlert, ShieldCheck, MapPin, Hash, Camera, Clock } from 'lucide-react';
import { apiFetch, API_BASE } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { t } from '@/lib/i18n';
import { EvidenceImage } from '@/components/EvidenceImage';

export function EvidenceLightbox({
  evidence,
  onClose,
}: {
  evidence: any | null;
  onClose: () => void;
}) {
  const { lang } = usePortal();

  const [resolvedUrl, setResolvedUrl] = useState<string | null>(
    evidence?.signedUrl ? `${API_BASE}${evidence.signedUrl}` : null
  );

  useEffect(() => {
    if (!evidence) return;
    let active = true;
    if (evidence.signedUrl) {
      setResolvedUrl(`${API_BASE}${evidence.signedUrl}`);
    } else {
      setResolvedUrl(null);
      apiFetch<{ signedUrl: string }>(`/api/evidence/${evidence.id}/signed-url`)
        .then((r) => {
          if (active && r?.signedUrl) setResolvedUrl(`${API_BASE}${r.signedUrl}`);
        })
        .catch(() => {});
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [evidence, onClose]);

  if (!evidence) return null;

  const flags = Array.isArray(evidence.flags) ? evidence.flags : [];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Evidence Forensic Viewer"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-5xl w-full max-h-[92vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Camera className="w-4 h-4 text-blue-700" />
              Evidence Forensic Inspector — {evidence.file_name}
            </h3>
            <p className="text-xs text-slate-500 mono-code mt-0.5">
              SHA-256: {evidence.sha256_hash}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 transition"
            aria-label="Close evidence viewer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 overflow-y-auto">
          <div className="lg:col-span-7 bg-slate-100 flex items-center justify-center p-4 min-h-[340px]">
            {evidence.mime_type?.startsWith('image/') ? (
              <EvidenceImage
                evidenceId={evidence.id}
                signedUrl={evidence.signedUrl}
                alt={evidence.file_name}
                retryLabel={t(lang, 'retryPhoto')}
                failedLabel={t(lang, 'photoUnavailable')}
                className="max-h-[68vh] w-auto mx-auto rounded-xl border border-slate-200 shadow-md object-contain bg-white"
              />
            ) : (
              <div className="text-center p-8 bg-white rounded-xl border border-slate-200">
                <p className="font-semibold text-slate-800">{evidence.file_name}</p>
                {resolvedUrl && (
                  <a
                    href={resolvedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold"
                  >
                    Open Document
                  </a>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-5 p-5 space-y-4 border-t lg:border-t-0 lg:border-l border-slate-200">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                Automated Forensics Checks
              </div>
              {flags.length === 0 ? (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  All 7 integrity, geofence & duplicate checks passed
                </div>
              ) : (
                <div className="space-y-2">
                  {flags.map((f: any, idx: number) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs"
                    >
                      <div className="font-bold flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                        {f.code} ({f.severity})
                      </div>
                      <div className="mt-1 text-rose-800">{f.message}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2.5 text-xs border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" /> Distance from Branch
                </span>
                <span className="font-semibold text-slate-900 mono-code">
                  {evidence.distance_from_branch_m !== null && evidence.distance_from_branch_m !== undefined
                    ? `${evidence.distance_from_branch_m} m`
                    : 'N/A'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Coordinates</span>
                <span className="font-medium text-slate-800 mono-code">
                  {evidence.latitude ? `${Number(evidence.latitude).toFixed(5)}, ${Number(evidence.longitude).toFixed(5)}` : 'None'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">GPS Accuracy</span>
                <span className="font-medium text-slate-800 mono-code">
                  {evidence.gps_accuracy_m ? `±${evidence.gps_accuracy_m} m` : 'N/A'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" /> Captured At
                </span>
                <span className="font-medium text-slate-800">
                  {evidence.captured_at ? new Date(evidence.captured_at).toLocaleString() : 'N/A'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Resolution & Size</span>
                <span className="font-medium text-slate-800 mono-code">
                  {evidence.width || '?'}×{evidence.height || '?'} •{' '}
                  {Math.round((evidence.file_size || 0) / 1024)} KB
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 flex items-center gap-1.5">
                  <Hash className="w-3.5 h-3.5" /> Perceptual dHash
                </span>
                <span className="font-medium text-slate-800 mono-code">
                  {evidence.perceptual_hash || 'N/A'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
