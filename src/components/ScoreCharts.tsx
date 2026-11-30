'use client';

import React from 'react';
import { Lang, t } from '@/lib/i18n';

export function ScoreGauge({
  score,
  grade,
  rawGrade,
  cappedByCriticalGap,
  configVersion,
  lang = 'en',
}: {
  score: number;
  grade: string;
  rawGrade?: string;
  cappedByCriticalGap?: boolean;
  configVersion?: number;
  lang?: Lang;
}) {
  const clamped = Math.max(0, Math.min(100, score));
  const r = 56;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ - (clamped / 100) * circ;

  const strokeColor =
    grade === 'A'
      ? '#059669'
      : grade === 'B'
        ? '#2563EB'
        : grade === 'C'
          ? '#D97706'
          : '#E11D48';

  return (
    <div className="flex items-center gap-5">
      <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 140 140" className="w-32 h-32 -rotate-90" aria-hidden="true">
          <circle
            cx="70"
            cy="70"
            r={r}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="11"
          />
          <circle
            cx="70"
            cy="70"
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth="11"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-extrabold text-slate-900 tracking-tight">
            {clamped.toFixed(1)}%
          </span>
          <span
            className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-100 text-slate-700 mt-0.5"
          >
            {lang === 'hi' ? `ग्रेड ${grade}` : `Grade ${grade}`}
          </span>
        </div>
      </div>
      <div className="space-y-1.5 text-sm">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-600">
          {t(lang, 'acceptedComplianceIndex')}
        </div>
        <div className="text-slate-700 font-medium">
          {t(lang, 'scoringVersion')} <span className="mono-code text-blue-700 font-semibold">v{configVersion || 1}</span>
        </div>
        {cappedByCriticalGap && (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
            {rawGrade && rawGrade !== grade
              ? `${t(lang, 'criticalCapNote')} (${rawGrade} → ${grade})`
              : t(lang, 'criticalCapNote')}
          </div>
        )}
      </div>
    </div>
  );
}

export function TrendLineChart({
  data,
}: {
  data: Array<{ date: string; bankScore: number }>;
}) {
  if (!data || data.length === 0) {
    return <div className="text-sm text-slate-400 py-8 text-center">No trend data available</div>;
  }

  const width = 560;
  const height = 180;
  const padX = 36;
  const padY = 22;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const pts = data.map((d, i) => {
    const x = padX + (data.length === 1 ? usableW / 2 : (i / (data.length - 1)) * usableW);
    const y = padY + usableH - (Math.max(0, Math.min(100, d.bankScore)) / 100) * usableH;
    return { x, y, ...d };
  });

  const polyline = pts.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPath = `M ${pts[0].x},${padY + usableH} L ${pts
    .map((p) => `${p.x},${p.y}`)
    .join(' L ')} L ${pts[pts.length - 1].x},${padY + usableH} Z`;

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-44"
        role="img"
        aria-label="Compliance score historical trend chart"
      >
        <defs>
          <linearGradient id="scoreArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {[0, 25, 50, 75, 100].map((v) => {
          const y = padY + usableH - (v / 100) * usableH;
          return (
            <g key={v}>
              <line
                x1={padX}
                y1={y}
                x2={width - padX}
                y2={y}
                stroke="#E2E8F0"
                strokeDasharray="4 4"
              />
              <text x="4" y={y + 4} fontSize="10" fill="#64748B">
                {v}%
              </text>
            </g>
          );
        })}
        <path d={areaPath} fill="url(#scoreArea)" />
        <polyline
          fill="none"
          stroke="#1D4ED8"
          strokeWidth="2.8"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={polyline}
        />
        {pts.map((p) => (
          <g key={p.date}>
            <circle cx={p.x} cy={p.y} r="4.5" fill="#FFFFFF" stroke="#1D4ED8" strokeWidth="2.5" />
            <text x={p.x} y={height - 4} textAnchor="middle" fontSize="9.5" fill="#64748B">
              {p.date.slice(5)}
            </text>
            <text x={p.x} y={p.y - 10} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0F172A">
              {p.bankScore.toFixed(0)}%
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
