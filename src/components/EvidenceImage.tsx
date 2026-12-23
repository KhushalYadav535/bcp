'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiFetch, API_BASE } from '@/lib/api';

interface EvidenceImageProps {
  evidenceId?: string;
  signedUrl?: string | null;
  src?: string;
  alt: string;
  className?: string;
  retryLabel?: string;
  failedLabel?: string;
}

export function EvidenceImage({
  evidenceId,
  signedUrl: initialSignedUrl,
  src,
  alt,
  className,
  retryLabel = 'Retry Photo',
  failedLabel = 'Photo unavailable',
}: EvidenceImageProps) {
  const cleanInitial = initialSignedUrl
    ? `${API_BASE}${initialSignedUrl}`
    : src && src.includes('?sig=')
      ? src
      : null;

  const [resolvedUrl, setResolvedUrl] = useState<string | null>(cleanInitial);
  const [failed, setFailed] = useState(false);

  const loadSigned = useCallback(async () => {
    setFailed(false);
    if (initialSignedUrl) {
      setResolvedUrl(`${API_BASE}${initialSignedUrl}`);
      return;
    }
    if (src && src.includes('?sig=')) {
      setResolvedUrl(src);
      return;
    }
    const extractedId =
      evidenceId || (src ? src.match(/\/api\/evidence\/([^/?]+)/)?.[1] : undefined);
    if (!extractedId) {
      setFailed(true);
      return;
    }
    setResolvedUrl(null);
    try {
      const res = await apiFetch<{ signedUrl: string }>(`/api/evidence/${extractedId}/signed-url`);
      if (res?.signedUrl) {
        setResolvedUrl(`${API_BASE}${res.signedUrl}`);
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    }
  }, [evidenceId, initialSignedUrl, src]);

  useEffect(() => {
    loadSigned();
  }, [loadSigned]);

  if (failed) {
    return (
      <div
        className={`${className || ''} flex flex-col items-center justify-center gap-1 bg-slate-100 text-[11px] text-slate-600 p-2`}
      >
        <span>{failedLabel}</span>
        <span
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            loadSigned();
          }}
          className="px-2 py-0.5 rounded bg-white border border-slate-300 text-[10px] font-semibold text-blue-700 hover:bg-blue-50"
        >
          {retryLabel}
        </span>
      </div>
    );
  }

  if (!resolvedUrl) {
    return (
      <div className={`${className || ''} flex items-center justify-center bg-slate-100 text-[11px] text-slate-500`}>
        ...
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={resolvedUrl}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
