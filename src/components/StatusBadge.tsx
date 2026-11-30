'use client';

import React from 'react';
import { Lang, STATUS_LABELS } from '@/lib/i18n';

const TONE_CLASSES: Record<string, string> = {
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  teal: 'bg-teal-50 text-teal-800 border-teal-200',
  rose: 'bg-rose-50 text-rose-800 border-rose-200',
  indigo: 'bg-indigo-50 text-indigo-800 border-indigo-200',
};

export function StatusBadge({ status, lang = 'en' }: { status: string; lang?: Lang }) {
  const info = STATUS_LABELS[status] || { en: status, hi: status, tone: 'slate' };
  const cls = TONE_CLASSES[info.tone] || TONE_CLASSES.slate;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${cls}`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          info.tone === 'emerald'
            ? 'bg-emerald-500'
            : info.tone === 'amber'
              ? 'bg-amber-500'
              : info.tone === 'rose'
                ? 'bg-rose-500'
                : info.tone === 'indigo'
                  ? 'bg-indigo-500'
                  : info.tone === 'teal'
                    ? 'bg-teal-500'
                    : 'bg-slate-400'
        }`}
      />
      {lang === 'hi' ? info.hi : info.en}
    </span>
  );
}

export function GradeBadge({
  grade,
  capped,
  lang = 'en',
}: {
  grade: string;
  capped?: boolean;
  lang?: Lang;
}) {
  const map: Record<string, string> = {
    A: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    B: 'bg-blue-50 text-blue-800 border-blue-200',
    C: 'bg-amber-50 text-amber-800 border-amber-200',
    D: 'bg-rose-50 text-rose-800 border-rose-200',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs font-bold border ${
        map[grade] || map.D
      }`}
    >
      {lang === 'hi' ? `ग्रेड ${grade}` : `Grade ${grade}`}
      {capped && (
        <span className="text-[10px] font-semibold uppercase tracking-wide">
          {lang === 'hi' ? '(सीमित)' : '(Capped)'}
        </span>
      )}
    </span>
  );
}
