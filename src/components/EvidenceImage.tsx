'use client';

import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

/**
 * Resilient evidence photo renderer with automatic retry on transient cold-start
 * or network errors and a manual retry action for reviewers.
 */
export function EvidenceImage({
  src,
  alt,
  className = '',
  retryLabel = 'Retry Photo',
  failedLabel = 'Photo unavailable — tap to retry',
}: {
  src: string;
  alt: string;
  className?: string;
  retryLabel?: string;
  failedLabel?: string;
}) {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setAttempt(0);
    setLoaded(false);
    setFailed(false);
  }, [src]);

  const effectiveSrc = attempt === 0 ? src : `${src}${src.includes('?') ? '&' : '?'}retry=${attempt}`;

  const handleError = () => {
    if (attempt < 2) {
      const nextAttempt = attempt + 1;
      setTimeout(() => {
        setAttempt(nextAttempt);
      }, 700 * nextAttempt);
    } else {
      setFailed(true);
      setLoaded(true);
    }
  };

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-slate-100 text-slate-700 p-4 text-xs border border-slate-200 rounded-lg ${className}`}
      >
        <span className="font-semibold text-center">{failedLabel}</span>
        <span
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            setFailed(false);
            setLoaded(false);
            setAttempt((a) => a + 1);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              setFailed(false);
              setLoaded(false);
              setAttempt((a) => a + 1);
            }
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-blue-700 font-bold cursor-pointer hover:bg-blue-50"
        >
          <RefreshCw className="w-3 h-3" /> {retryLabel}
        </span>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full">
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-slate-100 animate-pulse rounded-lg"
        />
      )}
      <img
        src={effectiveSrc}
        alt={alt}
        onLoad={() => {
          setLoaded(true);
          setFailed(false);
        }}
        onError={handleError}
        className={className}
      />
    </div>
  );
}
