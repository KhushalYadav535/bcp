'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Filter,
  Layers,
  X,
} from 'lucide-react';
import { apiFetch, downloadAuthenticatedBlob } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { StatusBadge } from '@/components/StatusBadge';
import { STATUS_LABELS } from '@/lib/i18n';
import { EvidenceImage } from '@/components/EvidenceImage';
import { EvidenceLightbox } from '@/components/EvidenceLightbox';
import { RecordCaptureDrawer } from '@/components/views/RecordCaptureDrawer';

type HierarchyMode =
  | 'PARAMETER_RO_BRANCH'
  | 'RO_BRANCH_PARAMETER'
  | 'BRANCH_PARAMETER'
  | 'CATEGORY_PARAMETER_RO_BRANCH';

const HIERARCHY_OPTIONS: Array<{ value: HierarchyMode; label: string; labelHi: string }> = [
  {
    value: 'PARAMETER_RO_BRANCH',
    label: 'Parameter → RO → Branch',
    labelHi: 'पैरामीटर → क्षेत्रीय कार्यालय → शाखा',
  },
  {
    value: 'RO_BRANCH_PARAMETER',
    label: 'RO → Branch → Parameter',
    labelHi: 'क्षेत्रीय कार्यालय → शाखा → पैरामीटर',
  },
  {
    value: 'BRANCH_PARAMETER',
    label: 'Branch → Parameter',
    labelHi: 'शाखा → पैरामीटर',
  },
  {
    value: 'CATEGORY_PARAMETER_RO_BRANCH',
    label: 'Category → Parameter → RO → Branch',
    labelHi: 'श्रेणी → पैरामीटर → क्षेत्रीय कार्यालय → शाखा',
  },
];

export function CompliancePositionPanel() {
  const { lang, activeRole } = usePortal();
  const [hierarchy, setHierarchy] = useState<HierarchyMode>('PARAMETER_RO_BRANCH');
  const [filters, setFilters] = useState({
    asOfDate: '',
    regionId: '',
    branchId: '',
    category: '',
    parameterIds: [] as string[],
    status: '',
    onlyPending: false,
    isCritical: '',
    branchCategory: '',
    search: '',
  });
  const [showParamPicker, setShowParamPicker] = useState(false);
  const [regions, setRegions] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [parameters, setParameters] = useState<any[]>([]);

  const [rootData, setRootData] = useState<any>(null);
  const [expandedNodes, setExpandedNodes] = useState<Record<string, any>>({});
  const [sortBy, setSortBy] = useState<string>('code');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const [drillModal, setDrillModal] = useState<{
    title: string;
    records: any[];
    totalMatched: number;
    loading: boolean;
  } | null>(null);
  const [inspectRecordId, setInspectRecordId] = useState<string | null>(null);
  const [lightboxEv, setLightboxEv] = useState<any>(null);

  const [exportMsg, setExportMsg] = useState('');
  const [exportErr, setExportErr] = useState('');
  const [exportingMode, setExportingMode] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadMasterOptions = useCallback(async () => {
    const [regRes, brRes, paramRes] = await Promise.allSettled([
      apiFetch<any>('/api/admin/regions'),
      apiFetch<any>('/api/admin/branches'),
      apiFetch<any>('/api/parameters'),
    ]);
    if (regRes.status === 'fulfilled') setRegions(regRes.value.regions || []);
    if (brRes.status === 'fulfilled') setBranches(brRes.value.branches || []);
    if (paramRes.status === 'fulfilled') setParameters(paramRes.value.parameters || []);
  }, []);

  useEffect(() => {
    loadMasterOptions();
  }, [loadMasterOptions, activeRole]);

  const buildFilterQueryString = useCallback(
    (extra: Record<string, string | null | undefined> = {}) => {
      const qs = new URLSearchParams();
      qs.set('hierarchy', hierarchy);
      if (filters.asOfDate) qs.set('asOfDate', filters.asOfDate);
      if (filters.regionId) qs.set('regionId', filters.regionId);
      if (filters.branchId) qs.set('branchId', filters.branchId);
      if (filters.category) qs.set('category', filters.category);
      if (filters.parameterIds.length > 0) {
        qs.set('parameterIds', filters.parameterIds.join(','));
      }
      if (filters.status) qs.set('status', filters.status);
      if (filters.onlyPending) qs.set('onlyPending', 'true');
      if (filters.isCritical !== '') qs.set('isCritical', filters.isCritical);
      if (filters.branchCategory) qs.set('branchCategory', filters.branchCategory);
      if (filters.search) qs.set('search', filters.search);
      Object.entries(extra).forEach(([k, v]) => {
        if (v !== '' && v !== undefined && v !== null) qs.set(k, String(v));
      });
      return qs.toString();
    },
    [hierarchy, filters]
  );

  const loadRoot = useCallback(async () => {
    setLoading(true);
    setExpandedNodes({});
    try {
      const res = await apiFetch<any>(
        `/api/reports/compliance-position?${buildFilterQueryString()}`
      );
      setRootData(res);
    } catch (e: any) {
      setExportErr(e.message || 'Failed to load Compliance Position report');
    } finally {
      setLoading(false);
    }
  }, [buildFilterQueryString]);

  useEffect(() => {
    loadRoot();
  }, [loadRoot]);

  const toggleExpandNode = async (
    node: any,
    parentParams: {
      parentCategory?: string;
      parentParameterId?: string;
      parentRegionId?: string;
      parentBranchId?: string;
    }
  ) => {
    const cacheKey = `${node.nodeType}:${node.key}:${JSON.stringify(parentParams)}`;
    if (expandedNodes[cacheKey]) {
      setExpandedNodes((prev) => {
        const next = { ...prev };
        delete next[cacheKey];
        return next;
      });
      return;
    }
    try {
      const res = await apiFetch<any>(
        `/api/reports/compliance-position?${buildFilterQueryString(parentParams)}`
      );
      setExpandedNodes((prev) => ({ ...prev, [cacheKey]: { parentParams, data: res } }));
    } catch (e: any) {
      setExportErr(e.message || 'Failed to drill into node');
    }
  };

  const openCountDrilldown = async (
    title: string,
    parentParams: Record<string, string | undefined>,
    metricBucket?: string
  ) => {
    setDrillModal({ title, records: [], totalMatched: 0, loading: true });
    try {
      const qs = buildFilterQueryString({
        ...parentParams,
        metricBucket: metricBucket || undefined,
        limit: '200',
      });
      const res = await apiFetch<any>(`/api/reports/compliance-position/records?${qs}`);
      setDrillModal({
        title,
        records: res.records || [],
        totalMatched: res.totalMatched || 0,
        loading: false,
      });
    } catch (e: any) {
      setDrillModal(null);
      setExportErr(e.message || 'Failed to load drill-down records');
    }
  };

  const handleDownloadExcel = async (mode: 'single' | 'multi' | 'detailed_records') => {
    setExportMsg('');
    setExportErr('');
    setExportingMode(mode);
    try {
      const qs = buildFilterQueryString({ mode });
      const res = await downloadAuthenticatedBlob(
        `/api/reports/compliance-position/export.xlsx?${qs}`,
        `compliance-position-${mode}.xlsx`
      );
      if (res.queued) {
        setExportMsg(res.message || 'Large export queued in background; notification will arrive shortly.');
      } else {
        setExportMsg(`Downloaded ${res.filename}`);
      }
    } catch (e: any) {
      setExportErr(e.message || 'Excel export failed');
    } finally {
      setExportingMode(null);
    }
  };

  const sortedRows = React.useMemo(() => {
    const rows = [...(rootData?.rows || [])];
    rows.sort((a, b) => {
      let va: any;
      let vb: any;
      if (sortBy === 'label') {
        va = String(a.label || '');
        vb = String(b.label || '');
      } else if (sortBy === 'code') {
        va = String(a.code || a.label || '');
        vb = String(b.code || b.label || '');
      } else {
        va = Number(a.metrics?.[sortBy] ?? 0);
        vb = Number(b.metrics?.[sortBy] ?? 0);
      }
      const cmp = typeof va === 'number' ? va - vb : va.localeCompare(vb);
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return rows;
  }, [rootData, sortBy, sortDir]);

  const toggleSort = (col: string) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir(col === 'code' || col === 'label' ? 'asc' : 'desc');
    }
  };

  const activeParameters = parameters.filter((p) => Boolean(p.active_version || p.active_version_id));
  const categoryOptionsMap = new Map<string, { value: string; labelHi: string }>();
  for (const p of activeParameters) {
    if (p.category && !categoryOptionsMap.has(p.category)) {
      categoryOptionsMap.set(p.category, {
        value: p.category,
        labelHi: p.category_hi || p.category,
      });
    }
  }
  const categoryOptions = Array.from(categoryOptionsMap.values()).sort((a, b) =>
    a.value.localeCompare(b.value)
  );
  const visibleBranchOptions = filters.regionId
    ? branches.filter((b) => b.region_id === filters.regionId)
    : branches;
  const gt = rootData?.totals || {
    total: 0,
    applicable: 0,
    compliant: 0,
    accepted: 0,
    acceptedWithObs: 0,
    nonCompliant: 0,
    notApplicable: 0,
    pendingRo: 0,
    returned: 0,
    notCaptured: 0,
    dueRefresh: 0,
    pctCompliant: 0,
  };

  const renderMetricCell = (
    value: number,
    bucket: string | undefined,
    parentParams: Record<string, string | undefined>,
    rowLabel: string,
    accentClass = 'text-slate-800'
  ) => (
    <td className="py-2.5 px-3 text-right tabular-nums">
      {value > 0 ? (
        <button
          type="button"
          onClick={() => openCountDrilldown(`${rowLabel} — ${bucket || 'All'}`, parentParams, bucket)}
          className={`font-semibold underline decoration-dotted hover:decoration-solid cursor-pointer ${accentClass}`}
          title="Click to inspect matching branch records and photos"
        >
          {value.toLocaleString('en-IN')}
        </button>
      ) : (
        <span className="text-slate-400">0</span>
      )}
    </td>
  );

  const renderHierarchyChildren = (
    node: any,
    parentParams: Record<string, string | undefined>,
    depth: number
  ): React.ReactNode => {
    const cacheKey = `${node.nodeType}:${node.key}:${JSON.stringify(parentParams)}`;
    const childBundle = expandedNodes[cacheKey];
    if (!childBundle) return null;
    const childRows = childBundle.data?.rows || [];
    const padLeft = Math.min(depth * 20 + 16, 72);

    return childRows.map((ch: any) => {
      const nextParents = { ...parentParams };
      if (ch.nodeType === 'CATEGORY') nextParents.parentCategory = ch.key;
      if (ch.nodeType === 'PARAMETER') nextParents.parentParameterId = ch.key;
      if (ch.nodeType === 'RO') nextParents.parentRegionId = ch.key;
      if (ch.nodeType === 'BRANCH') nextParents.parentBranchId = ch.key;
      const chExpanded = Boolean(
        expandedNodes[`${ch.nodeType}:${ch.key}:${JSON.stringify(nextParents)}`]
      );

      return (
        <React.Fragment key={`${ch.nodeType}-${ch.key}`}>
          <tr className="bg-slate-50/70 hover:bg-blue-50/40 border-b border-slate-100 text-xs">
            <td className="py-2 px-3" style={{ paddingLeft: `${padLeft}px` }}>
              <div className="flex items-center gap-2">
                {ch.canExpand ? (
                  <button
                    type="button"
                    onClick={() => toggleExpandNode(ch, nextParents)}
                    className="p-0.5 rounded hover:bg-slate-200 text-slate-600"
                    aria-label="Expand node"
                  >
                    {chExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5" />
                    )}
                  </button>
                ) : (
                  <span className="w-4 inline-block" />
                )}
                {ch.nodeType === 'RECORD' ? (
                  <button
                    type="button"
                    onClick={() => setInspectRecordId(ch.recordId)}
                    className="text-left hover:underline text-blue-800 font-semibold flex items-center gap-1.5"
                  >
                    <span className="mono-code text-[11px] font-bold">{ch.recordCode}</span>
                    <span>{ch.label}</span>
                    <StatusBadge status={ch.lifecycleStatus} lang={lang} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleExpandNode(ch, nextParents)}
                    className="text-left font-semibold text-slate-800 hover:text-blue-700"
                  >
                    {ch.code && <span className="mono-code text-[11px] text-slate-500 mr-1.5">{ch.code}</span>}
                    {lang === 'hi' && ch.labelHi ? ch.labelHi : ch.label}
                  </button>
                )}
              </div>
            </td>
            {renderMetricCell(ch.metrics.total, undefined, nextParents, ch.label)}
            {renderMetricCell(ch.metrics.applicable, 'applicable', nextParents, ch.label)}
            {renderMetricCell(ch.metrics.accepted ?? ch.metrics.compliant, 'accepted', nextParents, ch.label, 'text-emerald-700')}
            {renderMetricCell(ch.metrics.acceptedWithObs ?? 0, 'acceptedWithObs', nextParents, ch.label, 'text-teal-700')}
            {renderMetricCell(ch.metrics.nonCompliant, 'nonCompliant', nextParents, ch.label, 'text-rose-700')}
            {renderMetricCell(ch.metrics.notApplicable, 'notApplicable', nextParents, ch.label, 'text-slate-600')}
            {renderMetricCell(ch.metrics.pendingRo, 'pendingRo', nextParents, ch.label, 'text-amber-700')}
            {renderMetricCell(ch.metrics.returned, 'returned', nextParents, ch.label, 'text-orange-700')}
            {renderMetricCell(ch.metrics.notCaptured, 'notCaptured', nextParents, ch.label, 'text-slate-600')}
            {renderMetricCell(ch.metrics.dueRefresh || 0, 'dueRefresh', nextParents, ch.label, 'text-amber-700')}
            <td className="py-2 px-3 text-right font-bold tabular-nums">
              <span
                className={
                  ch.metrics.pctCompliant >= 90
                    ? 'text-emerald-700'
                    : ch.metrics.pctCompliant >= 60
                      ? 'text-blue-700'
                      : 'text-rose-700'
                }
              >
                {ch.metrics.pctCompliant.toFixed(1)}%
              </span>
            </td>
          </tr>
          {ch.canExpand && renderHierarchyChildren(ch, nextParents, depth + 1)}
        </React.Fragment>
      );
    });
  };

  return (
    <div className="space-y-5">
      {/* Header + Controls */}
      <div className="premium-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Layers className="w-5 h-5 text-blue-700" />
              {lang === 'hi'
                ? 'अनुपालन स्थिति ड्रिल-डाउन रिपोर्ट'
                : 'Compliance Position Drill-Down Report'}
            </h2>
            <p className="text-xs text-slate-600">
              {lang === 'hi'
                ? 'पदानुक्रम क्रम बदलें, किसी भी संख्या पर क्लिक करके शाखा रिकॉर्ड व प्रमाण फोटो देखें, और Excel डाउनलोड करें।'
                : 'Switch hierarchy order anytime, click any metric count to open branch records & evidence photos, or download Section-5 Excel.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!!exportingMode}
              onClick={() => handleDownloadExcel('single')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              {exportingMode === 'single' ? 'Exporting...' : 'Excel (Current View)'}
            </button>
            <button
              type="button"
              disabled={!!exportingMode}
              onClick={() => handleDownloadExcel('multi')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {exportingMode === 'multi' ? 'Building...' : 'Multi-Sheet Workbook (.xlsx)'}
            </button>
            <button
              type="button"
              disabled={!!exportingMode}
              onClick={() => handleDownloadExcel('detailed_records')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 text-xs font-bold disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> All Records (.xlsx)
            </button>
          </div>
        </div>

        {exportMsg && (
          <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
            {exportMsg}
          </div>
        )}
        {exportErr && (
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold">
            {exportErr}
          </div>
        )}

        {/* Hierarchy Mode & 7 Filters */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 pt-1 text-xs">
          <div className="md:col-span-4">
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
              {lang === 'hi' ? 'पदानुक्रम क्रम (Hierarchy Order)' : 'Hierarchy Order'}
            </label>
            <select
              value={hierarchy}
              onChange={(e) => setHierarchy(e.target.value as HierarchyMode)}
              className="w-full px-3 py-2 rounded-xl border border-blue-200 bg-blue-50/40 font-bold text-slate-900"
            >
              {HIERARCHY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {lang === 'hi' ? opt.labelHi : opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
              {lang === 'hi' ? 'दिनांक तक (As-On Date)' : 'As-On Date'}
            </label>
            <input
              type="date"
              value={filters.asOfDate}
              onChange={(e) => setFilters((f) => ({ ...f, asOfDate: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white"
            />
          </div>

          {regions.length > 0 && activeRole !== 'BRANCH_USER' && (
            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                {lang === 'hi' ? 'क्षेत्रीय कार्यालय (RO)' : 'Regional Office (RO)'}
              </label>
              <select
                value={filters.regionId}
                onChange={(e) => setFilters((f) => ({ ...f, regionId: e.target.value, branchId: '' }))}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white"
              >
                <option value="">{lang === 'hi' ? 'सभी RO' : 'All Scoped ROs'}</option>
                {regions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {visibleBranchOptions.length > 0 && activeRole !== 'BRANCH_USER' && (
            <div className="md:col-span-2">
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                {lang === 'hi' ? 'शाखा (Branch)' : 'Branch'}
              </label>
              <select
                aria-label="Branch Filter"
                value={filters.branchId}
                onChange={(e) => setFilters((f) => ({ ...f, branchId: e.target.value }))}
                className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white"
              >
                <option value="">{lang === 'hi' ? 'सभी शाखाएं' : 'All Branches'}</option>
                {visibleBranchOptions.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} • {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
              {lang === 'hi' ? 'श्रेणी (Category)' : 'Category'}
            </label>
            <select
              value={filters.category}
              onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white"
            >
              <option value="">{lang === 'hi' ? 'सभी श्रेणियां' : 'All Categories'}</option>
              {categoryOptions.map((c) => (
                <option key={c.value} value={c.value}>
                  {lang === 'hi' ? c.labelHi : c.value}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
              {lang === 'hi' ? 'महत्व (Criticality)' : 'Criticality'}
            </label>
            <select
              value={filters.isCritical}
              onChange={(e) => setFilters((f) => ({ ...f, isCritical: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white"
            >
              <option value="">{lang === 'hi' ? 'सभी पैरामीटर' : 'All Parameters'}</option>
              <option value="true">{lang === 'hi' ? 'केवल Critical' : 'Critical Only'}</option>
              <option value="false">{lang === 'hi' ? 'केवल Non-Critical' : 'Non-Critical Only'}</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs items-center">
          <div className="sm:col-span-4 relative">
            <button
              type="button"
              onClick={() => setShowParamPicker((v) => !v)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-left flex items-center justify-between font-medium text-slate-800"
            >
              <span className="truncate">
                {filters.parameterIds.length === 0
                  ? activeParameters.length > 0
                    ? lang === 'hi'
                      ? `सभी ${activeParameters.length} सक्रिय पैरामीटर (Multi-Select)`
                      : `All ${activeParameters.length} Active Parameters (Multi-Select)`
                    : lang === 'hi'
                      ? 'सभी सक्रिय पैरामीटर (Multi-Select)'
                      : 'All Active Parameters (Multi-Select)'
                  : `${filters.parameterIds.length} Parameter(s) Selected`}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            </button>
            {showParamPicker && (
              <div className="absolute left-0 top-10 z-30 w-full max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-xl p-2 space-y-1">
                <div className="flex items-center justify-between px-2 py-1 border-b border-slate-100 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, parameterIds: [] }))}
                    className="font-bold text-blue-700 hover:underline"
                  >
                    {lang === 'hi' ? 'सभी साफ़ करें' : 'Clear All'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowParamPicker(false)}
                    className="font-bold text-slate-600"
                  >
                    {lang === 'hi' ? 'बंद करें' : 'Done'}
                  </button>
                </div>
                {activeParameters.map((p) => {
                  const checked = filters.parameterIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className="flex items-center gap-2 px-2 py-1 rounded hover:bg-slate-50 cursor-pointer text-[11px]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setFilters((f) => ({
                            ...f,
                            parameterIds: e.target.checked
                              ? [...f.parameterIds, p.id]
                              : f.parameterIds.filter((id) => id !== p.id),
                          }))
                        }
                      />
                      <span className="mono-code font-bold text-slate-700">{p.code}</span>
                      <span className="truncate text-slate-700">
                        {lang === 'hi' && p.active_version?.title_hi
                          ? p.active_version.title_hi
                          : p.active_version?.title || (lang === 'hi' && p.category_hi ? p.category_hi : p.category)}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>
          <div className="sm:col-span-2">
            <select
              aria-label="Status Filter"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white"
            >
              <option value="">{lang === 'hi' ? 'सभी स्थितियां' : 'All Statuses'}</option>
              {([
                'NOT_CAPTURED',
                'PENDING_RO_CHECK',
                'RETURNED_TO_BRANCH',
                'REFERRED_TO_RO',
                'ACCEPTED',
                'ACCEPTED_WITH_OBSERVATION',
              ] as const).map((code) => (
                <option key={code} value={code}>
                  {STATUS_LABELS[code]?.[lang] || code}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <select
              aria-label="Branch Tier"
              value={filters.branchCategory}
              onChange={(e) => setFilters((f) => ({ ...f, branchCategory: e.target.value }))}
              className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white"
            >
              <option value="">{lang === 'hi' ? 'सभी शाखा श्रेणियां' : 'All Branch Tiers'}</option>
              <option value="METRO">METRO</option>
              <option value="URBAN">URBAN</option>
              <option value="SEMI_URBAN">SEMI_URBAN</option>
              <option value="RURAL">RURAL</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <input
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
              placeholder={lang === 'hi' ? 'SOL / पैरामीटर खोजें...' : 'Search SOL / Param...'}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
            />
          </div>
          <div className="sm:col-span-2 flex gap-1.5">
            <button
              type="button"
              onClick={() => setFilters((f) => ({ ...f, onlyPending: !f.onlyPending }))}
              className={`flex-1 px-2.5 py-2 rounded-xl border font-bold text-[11px] transition ${
                filters.onlyPending
                  ? 'bg-amber-600 border-amber-700 text-white'
                  : 'bg-amber-50 border-amber-200 text-amber-900 hover:bg-amber-100'
              }`}
              title="Not Captured + Returned + Pending RO"
            >
              {lang === 'hi' ? 'केवल लंबित' : 'Only Pending'}
            </button>
            <button
              type="button"
              onClick={() =>
                setFilters({
                  asOfDate: '',
                  regionId: '',
                  branchId: '',
                  category: '',
                  parameterIds: [],
                  status: '',
                  onlyPending: false,
                  isCritical: '',
                  branchCategory: '',
                  search: '',
                })
              }
              className="px-2.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 font-semibold text-slate-700 flex items-center justify-center gap-1"
            >
              <Filter className="w-3.5 h-3.5" /> Reset
            </button>
          </div>
        </div>
      </div>

      {/* Tree Table */}
      <div className="premium-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-900 text-white text-[11px] uppercase">
                <th className="py-3 px-3 min-w-[260px]">
                  <button type="button" onClick={() => toggleSort('code')} className="inline-flex items-center gap-1 font-bold">
                    {rootData?.level || 'Node'} Hierarchy <ArrowDownUp className="w-3 h-3" />
                  </button>
                </th>
                {[
                  { key: 'total', label: lang === 'hi' ? 'कुल' : 'Total' },
                  { key: 'applicable', label: lang === 'hi' ? 'लागू' : 'Applicable' },
                  { key: 'accepted', label: lang === 'hi' ? 'स्वीकृत' : 'Accepted' },
                  { key: 'acceptedWithObs', label: lang === 'hi' ? 'टिप्पणी सहित' : 'Accepted w/ Obs' },
                  { key: 'nonCompliant', label: lang === 'hi' ? 'गैर-अनुपालित' : 'Non-Compliant' },
                  { key: 'notApplicable', label: lang === 'hi' ? 'लागू नहीं' : 'Not Applicable' },
                  { key: 'pendingRo', label: lang === 'hi' ? 'RO लंबित' : 'Pending RO' },
                  { key: 'returned', label: lang === 'hi' ? 'वापस' : 'Returned' },
                  { key: 'notCaptured', label: lang === 'hi' ? 'बाकी' : 'Not Captured' },
                  { key: 'dueRefresh', label: lang === 'hi' ? 'नवीनीकरण' : 'Due / Overdue' },
                  { key: 'pctCompliant', label: lang === 'hi' ? '% अनुपालन' : '% Compliant' },
                ].map((col) => (
                  <th key={col.key} className="py-3 px-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort(col.key)}
                      className="inline-flex items-center gap-1 font-bold"
                    >
                      {col.label}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-slate-500 animate-pulse">
                    Computing Compliance Position across records...
                  </td>
                </tr>
              ) : sortedRows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-slate-500">
                    No matching compliance records found for these filters.
                  </td>
                </tr>
              ) : (
                sortedRows.map((row: any) => {
                  const pParams: Record<string, string | undefined> = {};
                  if (row.nodeType === 'CATEGORY') pParams.parentCategory = row.key;
                  if (row.nodeType === 'PARAMETER') pParams.parentParameterId = row.key;
                  if (row.nodeType === 'RO') pParams.parentRegionId = row.key;
                  if (row.nodeType === 'BRANCH') pParams.parentBranchId = row.key;
                  if (row.nodeType === 'PARAMETER_RECORD') pParams.parentParameterId = row.parameterId;

                  const isExpanded = Boolean(
                    expandedNodes[`${row.nodeType}:${row.key}:${JSON.stringify(pParams)}`]
                  );

                  return (
                    <React.Fragment key={`${row.nodeType}-${row.key}`}>
                      <tr className="hover:bg-blue-50/30 transition">
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          <div className="flex items-center gap-2">
                            {row.canExpand ? (
                              <button
                                type="button"
                                onClick={() => toggleExpandNode(row, pParams)}
                                className="p-0.5 rounded hover:bg-slate-200 text-slate-600"
                                aria-label="Expand row"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-4 h-4 text-blue-700" />
                                ) : (
                                  <ChevronRight className="w-4 h-4" />
                                )}
                              </button>
                            ) : (
                              <span className="w-4 inline-block" />
                            )}
                            {row.nodeType === 'RECORD' ? (
                              <button
                                type="button"
                                onClick={() => setInspectRecordId(row.recordId)}
                                className="text-left text-blue-800 hover:underline flex items-center gap-1.5"
                              >
                                <span className="mono-code text-[11px]">{row.recordCode}</span>
                                <span>{row.label}</span>
                                <StatusBadge status={row.lifecycleStatus} lang={lang} />
                                {typeof row.daysPending === 'number' && row.daysPending > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                    {row.daysPending}d pending
                                  </span>
                                )}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => toggleExpandNode(row, pParams)}
                                className="text-left hover:text-blue-700 flex items-center gap-1.5"
                              >
                                {row.code && (
                                  <span className="mono-code text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                                    {row.code}
                                  </span>
                                )}
                                <span>{lang === 'hi' && row.labelHi ? row.labelHi : row.label}</span>
                                {row.isCritical && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[9px] font-bold">
                                    CRITICAL
                                  </span>
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                        {renderMetricCell(row.metrics.total, undefined, pParams, row.label)}
                        {renderMetricCell(row.metrics.applicable, 'applicable', pParams, row.label)}
                        {renderMetricCell(row.metrics.accepted ?? row.metrics.compliant, 'accepted', pParams, row.label, 'text-emerald-700')}
                        {renderMetricCell(row.metrics.acceptedWithObs ?? 0, 'acceptedWithObs', pParams, row.label, 'text-teal-700')}
                        {renderMetricCell(row.metrics.nonCompliant, 'nonCompliant', pParams, row.label, 'text-rose-700')}
                        {renderMetricCell(row.metrics.notApplicable, 'notApplicable', pParams, row.label, 'text-slate-600')}
                        {renderMetricCell(row.metrics.pendingRo, 'pendingRo', pParams, row.label, 'text-amber-700')}
                        {renderMetricCell(row.metrics.returned, 'returned', pParams, row.label, 'text-orange-700')}
                        {renderMetricCell(row.metrics.notCaptured, 'notCaptured', pParams, row.label, 'text-slate-600')}
                        {renderMetricCell(row.metrics.dueRefresh || 0, 'dueRefresh', pParams, row.label, 'text-amber-700')}
                        <td className="py-2.5 px-3 text-right font-extrabold tabular-nums">
                          <span
                            className={
                              row.metrics.pctCompliant >= 90
                                ? 'text-emerald-700'
                                : row.metrics.pctCompliant >= 60
                                  ? 'text-blue-700'
                                  : 'text-rose-700'
                            }
                          >
                            {row.metrics.pctCompliant.toFixed(1)}%
                          </span>
                        </td>
                      </tr>
                      {row.canExpand && renderHierarchyChildren(row, pParams, 1)}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
            {rootData && (
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 font-extrabold text-xs text-slate-900">
                  <td className="py-3 px-3">TOTAL ({sortedRows.length} rows)</td>
                  <td className="py-3 px-3 text-right tabular-nums">{gt.total.toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3 text-right tabular-nums">{gt.applicable.toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3 text-right tabular-nums text-emerald-800">{(gt.accepted ?? gt.compliant).toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3 text-right tabular-nums text-teal-800">{(gt.acceptedWithObs ?? 0).toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3 text-right tabular-nums text-rose-800">{gt.nonCompliant.toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3 text-right tabular-nums">{gt.notApplicable.toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3 text-right tabular-nums text-amber-800">{gt.pendingRo.toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3 text-right tabular-nums text-orange-800">{gt.returned.toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3 text-right tabular-nums">{gt.notCaptured.toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3 text-right tabular-nums text-amber-800">{(gt.dueRefresh || 0).toLocaleString('en-IN')}</td>
                  <td className="py-3 px-3 text-right tabular-nums text-blue-800">
                    {gt.pctCompliant.toFixed(1)}%
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Drill-down Records & Photos Modal (PD-28) */}
      {drillModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">{drillModal.title}</h3>
                <p className="text-xs text-slate-500">
                  Showing {drillModal.records.length} of {drillModal.totalMatched} matching record(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrillModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-3">
              {drillModal.loading ? (
                <div className="py-12 text-center text-xs text-slate-500 animate-pulse">
                  Loading matching records and evidence photos...
                </div>
              ) : drillModal.records.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  No records match this bucket.
                </div>
              ) : (
                drillModal.records.map((rec) => (
                  <div
                    key={rec.record_id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="mono-code text-xs font-bold text-blue-700">
                          {rec.record_code}
                        </span>
                        <StatusBadge status={rec.effective_status} lang={lang} />
                        {rec.effective_response_type && (
                          <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-800 text-[10px] font-bold">
                            {rec.effective_response_type}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-slate-900">
                        {rec.branch_code} • {rec.branch_name} ({rec.region_name})
                      </div>
                      <div className="text-xs text-slate-600">
                        {rec.parameter_code} — {rec.parameter_title}
                        {typeof rec.days_pending === 'number' && rec.days_pending > 0 && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                            {rec.days_pending} day(s) pending
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      {(rec.evidence || []).map((ev: any) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => setLightboxEv(ev)}
                          className="w-16 h-16 rounded-lg overflow-hidden border border-slate-300 bg-white relative group"
                          title={ev.file_name}
                        >
                          <EvidenceImage
                            evidenceId={ev.id}
                            signedUrl={ev.signedUrl}
                            alt={ev.file_name}
                            className="w-16 h-16 object-cover"
                          />
                          {ev.has_flags && (
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 absolute top-1 right-1 bg-white rounded-full p-0.5" />
                          )}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setInspectRecordId(rec.record_id)}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold"
                      >
                        <ExternalLink className="w-3.5 h-3.5" /> Open Record
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <EvidenceLightbox evidence={lightboxEv} onClose={() => setLightboxEv(null)} />
      {inspectRecordId && (
        <RecordCaptureDrawer
          recordId={inspectRecordId}
          onClose={() => setInspectRecordId(null)}
          onUpdated={loadRoot}
        />
      )}
    </div>
  );
}
