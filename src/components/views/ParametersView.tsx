'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronRight, Download, Eye, FolderOpen, Plus, Send, Trash2, Upload } from 'lucide-react';
import { apiFetch, API_BASE, downloadAuthenticatedBlob } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { t } from '@/lib/i18n';
import { SUPPORTED_FIELD_TYPES } from '@/lib/complianceValidator.mjs';

const FIELD_TYPE_LABELS: Record<string, string> = {
  PHOTO: 'PHOTO — Camera Photo',
  DOCUMENT: 'DOCUMENT — File / Scan',
  YES_NO: 'YES_NO — Yes / No',
  NUMBER: 'NUMBER — Numeric Value',
  TEXT: 'TEXT — Short Text',
  TEXTAREA: 'TEXTAREA — Long Text / Remarks',
  DATE: 'DATE — Calendar Date',
  TIME: 'TIME — Time (HH:MM)',
  DATETIME: 'DATETIME — Date & Time',
  DROPDOWN: 'DROPDOWN — Single Select List',
  RADIO: 'RADIO — Single Choice Buttons',
  MULTISELECT: 'MULTISELECT — Multi Select',
  CHECKLIST: 'CHECKLIST — Mandatory Checklist',
  EMAIL: 'EMAIL — Email Address',
  PHONE: 'PHONE — Phone Number',
  URL: 'URL — Web Link (http/https)',
  CURRENCY: 'CURRENCY — Amount (₹)',
  PERCENTAGE: 'PERCENTAGE — 0–100%',
  RATING: 'RATING — 1–5 Scale',
};

const OPTION_FIELD_TYPES = new Set(['DROPDOWN', 'RADIO', 'MULTISELECT', 'CHECKLIST']);

export function ParametersView() {
  const { activeRole, lang } = usePortal();
  const [parameters, setParameters] = useState<any[]>([]);
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null);
  const [showBuilder, setShowBuilder] = useState(false);

  // Builder state
  const [code, setCode] = useState('BR-INF-002');
  const [category, setCategory] = useState('Safety & Premises');
  const [title, setTitle] = useState('');
  const [rbiRef, setRbiRef] = useState('');
  const [guidance, setGuidance] = useState('');
  const [isCritical, setIsCritical] = useState(true);
  const [weight, setWeight] = useState(15);
  const [refreshDays, setRefreshDays] = useState(90);
  const [requireReverify, setRequireReverify] = useState(true);
  const [fieldsSchema, setFieldsSchema] = useState<any[]>([
    { key: 'evidence_photo', label: 'Inspection Photo', type: 'PHOTO', required: true, options: [] },
  ]);
  const [combinator, setCombinator] = useState<'all' | 'any' | 'not'>('all');
  const [rules, setRules] = useState<Array<{ field: string; operator: string; value: string }>>([]);
  const [previewResult, setPreviewResult] = useState<any>(null);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const loadParams = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ parameters: any[] }>('/api/parameters');
      setParameters(res.parameters || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadParams();
  }, [loadParams, activeRole]);

  const canEdit = ['HO_SUPERVISOR', 'SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole);

  const parsedRuleTree = {
    combinator,
    rules: rules.map((r) => ({
      field: r.field,
      operator: r.operator,
      value: r.value === 'true' ? true : r.value === 'false' ? false : r.value,
    })),
  };

  const handlePreviewBranches = async () => {
    const res = await apiFetch<any>('/api/parameters/preview-applicability', {
      method: 'POST',
      body: JSON.stringify({ applicabilityRules: parsedRuleTree }),
    });
    setPreviewResult(res);
  };

  const handleCreateDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');
    try {
      const res = await apiFetch<any>('/api/parameters', {
        method: 'POST',
        body: JSON.stringify({
          code,
          category,
          title,
          rbiCircularRef: rbiRef,
          guidanceText: guidance,
          isCritical,
          weight: Number(weight),
          refreshPeriodDays: Number(refreshDays),
          requireReverifyOnActivate: requireReverify,
          fieldsSchema: fieldsSchema.map((f) => ({
            ...f,
            options:
              typeof f.optionsText === 'string'
                ? f.optionsText
                  .split(',')
                  .map((s: string) => s.trim())
                  .filter(Boolean)
                : f.options || [],
          })),
          applicabilityRules: parsedRuleTree,
        }),
      });
      setFeedback(`Draft created for ${res.parameter.code} (v1 DRAFT).`);
      setShowBuilder(false);
      await loadParams();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSubmitVersion = async (versionId: string) => {
    setError('');
    setFeedback('');
    try {
      await apiFetch(`/api/parameters/versions/${versionId}/submit`, { method: 'POST' });
      setFeedback('Draft submitted to HO Approver queue!');
      await loadParams();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleImportXlsx = async (file: File) => {
    setError('');
    setFeedback('');
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await apiFetch<any>('/api/parameters/import.xlsx', {
        method: 'POST',
        body: form,
      });
      setFeedback(res.message);
      await loadParams();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const token = typeof window !== 'undefined' ? localStorage.getItem('bcp_token') || '' : '';

  return (
    <div className="space-y-5">
      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold">
          {error}
        </div>
      )}

      {/* Action Bar */}
      <div className="premium-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">
            {t(lang, 'rbiParameterMasterTitle')} ({parameters.length} {lang === 'hi' ? 'कुल' : 'Total'} —{' '}
            {parameters.filter((p) => Boolean(p.active_version)).length} {lang === 'hi' ? 'सक्रिय' : 'Active'}
            {parameters.filter((p) => !p.active_version).length > 0
              ? `, ${parameters.filter((p) => !p.active_version).length} ${lang === 'hi' ? 'लंबित/ड्राफ़्ट' : 'Pending/Draft'}`
              : ''}
            )
          </h2>
          <p className="text-xs text-slate-500">
            Versioned Draft → Pending Approval → Active (1 active per parameter) • Spreadsheet import creates drafts only
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadAuthenticatedBlob('/api/parameters/export.xlsx', 'parameter-master.xlsx')
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> {t(lang, 'exportXlsxBtn')}
          </button>

          {canEdit && (
            <>
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> {t(lang, 'importXlsxBtn')}
                <input
                  type="file"
                  accept=".xlsx"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportXlsx(f);
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => setShowBuilder(!showBuilder)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" /> {t(lang, 'newParamDraftBtn')}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Field & Applicability Rule Builder */}
      {showBuilder && canEdit && (
        <form onSubmit={handleCreateDraft} className="premium-card p-6 space-y-5 border-blue-200">
          <h3 className="text-base font-extrabold text-slate-900">
            Parameter & Applicability Rule Builder
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Parameter Code</label>
              <input
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 mono-code"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Category</label>
              <input
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Parameter Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Vault Biometric Emergency Override Check"
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-bold text-slate-700 mb-1">Circular / Policy Reference</label>
              <input
                value={rbiRef}
                onChange={(e) => setRbiRef(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Weight</label>
              <input
                type="number"
                value={weight}
                onChange={(e) => setWeight(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Refresh (Days)</label>
              <input
                type="number"
                value={refreshDays}
                onChange={(e) => setRefreshDays(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-xs">
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={isCritical}
                onChange={(e) => setIsCritical(e.target.checked)}
              />
              Critical Item (caps grade on gap)
            </label>
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={requireReverify}
                onChange={(e) => setRequireReverify(e.target.checked)}
              />
              Branches must re-verify on approval (creates refresh requests)
            </label>
          </div>

          {/* Dynamic Multi-Type Field Builder */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-800 uppercase">
                {SUPPORTED_FIELD_TYPES.length}-Type Field Builder ({fieldsSchema.length}{' '}
                {fieldsSchema.length === 1 ? 'field' : 'fields'})
              </span>
              <button
                type="button"
                onClick={() =>
                  setFieldsSchema((prev) => [
                    ...prev,
                    {
                      key: `field_${prev.length + 1}`,
                      label: 'New Field',
                      type: 'TEXT',
                      captureMode: 'RECURRING',
                      prefillSource: '',
                      required: true,
                      optionsText: '',
                    },
                  ])
                }
                className="px-3 py-1 rounded-lg bg-white border border-slate-300 text-xs font-bold text-blue-700"
              >
                + Add Field
              </button>
            </div>
            {fieldsSchema.map((f, idx) => {
              const usesOptions = OPTION_FIELD_TYPES.has(f.type);
              return (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs p-2 rounded-lg bg-white border border-slate-200">
                  <input
                    value={f.key}
                    onChange={(e) => {
                      const next = [...fieldsSchema];
                      next[idx].key = e.target.value;
                      setFieldsSchema(next);
                    }}
                    placeholder="key"
                    className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 mono-code bg-white"
                  />
                  <input
                    value={f.label}
                    onChange={(e) => {
                      const next = [...fieldsSchema];
                      next[idx].label = e.target.value;
                      setFieldsSchema(next);
                    }}
                    placeholder="Label"
                    className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                  />
                  <select
                    value={f.type}
                    onChange={(e) => {
                      const next = [...fieldsSchema];
                      next[idx].type = e.target.value;
                      setFieldsSchema(next);
                    }}
                    className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                  >
                    {SUPPORTED_FIELD_TYPES.map((ft) => (
                      <option key={ft} value={ft}>
                        {FIELD_TYPE_LABELS[ft] || ft}
                      </option>
                    ))}
                  </select>
                  <select
                    value={f.captureMode || 'RECURRING'}
                    onChange={(e) => {
                      const next = [...fieldsSchema];
                      next[idx].captureMode = e.target.value;
                      setFieldsSchema(next);
                    }}
                    className="sm:col-span-2 px-2 py-1.5 rounded-lg border border-slate-200 bg-white font-semibold"
                    title="Capture frequency mode"
                  >
                    <option value="RECURRING">Recurring (Periodic)</option>
                    <option value="ONE_TIME">One-Time (Locks on RO Accept)</option>
                  </select>
                  <select
                    value={f.prefillSource || ''}
                    onChange={(e) => {
                      const next = [...fieldsSchema];
                      next[idx].prefillSource = e.target.value;
                      setFieldsSchema(next);
                    }}
                    className="sm:col-span-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-white"
                    title="Optional Branch Master prefill source"
                  >
                    <option value="">No Prefill</option>
                    <option value="region.name">Prefill: RO Name</option>
                    <option value="branch.name">Prefill: Branch Name</option>
                    <option value="branch.code">Prefill: SOL ID</option>
                    <option value="branch.address">Prefill: Address</option>
                    <option value="branch.attributes.ifsc">Prefill: IFSC Code</option>
                    <option value="branch.attributes.micr">Prefill: MICR Code</option>
                    <option value="branch.attributes.licenceNumber">Prefill: Banking Licence No.</option>
                    <option value="branch.attributes.licenceDate">Prefill: Licence Date</option>
                    <option value="branch.attributes.gstin">Prefill: Bank GSTIN</option>
                  </select>
                  <input
                    value={f.optionsText || ''}
                    disabled={!usesOptions}
                    onChange={(e) => {
                      const next = [...fieldsSchema];
                      next[idx].optionsText = e.target.value;
                      setFieldsSchema(next);
                    }}
                    placeholder={
                      usesOptions
                        ? 'Options (comma-sep)'
                        : 'No options'
                    }
                    className="sm:col-span-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-white disabled:bg-slate-100 disabled:text-slate-400"
                  />
                  <label className="sm:col-span-1 inline-flex items-center justify-center gap-1 font-semibold text-slate-700 cursor-pointer" title="Required field">
                    <input
                      type="checkbox"
                      checked={f.required !== false}
                      onChange={(e) => {
                        const next = [...fieldsSchema];
                        next[idx].required = e.target.checked;
                        setFieldsSchema(next);
                      }}
                    />
                    <span className="text-[11px]">Req</span>
                  </label>
                  <button
                    type="button"
                    aria-label="Remove field"
                    onClick={() => setFieldsSchema((p) => p.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg justify-self-end"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Applicability Rule Builder + Live Preview */}
          <div className="p-4 rounded-xl bg-blue-50/40 border border-blue-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-blue-900">
                <span>Applicability Rule Combinator:</span>
                <select
                  value={combinator}
                  onChange={(e) => setCombinator(e.target.value as any)}
                  className="px-2 py-1 rounded-lg border border-blue-300 bg-white"
                >
                  <option value="all">ALL (AND)</option>
                  <option value="any">ANY (OR)</option>
                  <option value="not">NOT</option>
                </select>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setRules((p) => [
                      ...p,
                      { field: 'attributes.hasLocker', operator: 'eq', value: 'true' },
                    ])
                  }
                  className="px-3 py-1 rounded-lg bg-white border border-blue-300 text-xs font-bold text-blue-800"
                >
                  + Add Rule
                </button>
                <button
                  type="button"
                  onClick={handlePreviewBranches}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-blue-700 text-white text-xs font-bold"
                >
                  <Eye className="w-3.5 h-3.5" /> Live Matching Branches Preview
                </button>
              </div>
            </div>

            {rules.map((r, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs">
                <select
                  value={r.field}
                  onChange={(e) => {
                    const next = [...rules];
                    next[idx].field = e.target.value;
                    setRules(next);
                  }}
                  className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="category">Branch Category (METRO/URBAN/RURAL)</option>
                  <option value="attributes.hasLocker">attributes.hasLocker</option>
                  <option value="attributes.hasCurrencyChest">attributes.hasCurrencyChest</option>
                  <option value="attributes.hasAtm">attributes.hasAtm</option>
                  <option value="attributes.staffCount">attributes.staffCount</option>
                  <option value="regionCode">Region Code</option>
                  <option value="state">State</option>
                </select>
                <select
                  value={r.operator}
                  onChange={(e) => {
                    const next = [...rules];
                    next[idx].operator = e.target.value;
                    setRules(next);
                  }}
                  className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="eq">equals (eq)</option>
                  <option value="neq">not equals (neq)</option>
                  <option value="in">in list (in)</option>
                  <option value="gte">greater/equal (gte)</option>
                  <option value="lte">less/equal (lte)</option>
                </select>
                <input
                  value={r.value}
                  onChange={(e) => {
                    const next = [...rules];
                    next[idx].value = e.target.value;
                    setRules(next);
                  }}
                  placeholder="true / METRO / RO-WEST"
                  className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                />
                <button
                  type="button"
                  onClick={() => setRules((p) => p.filter((_, i) => i !== idx))}
                  className="sm:col-span-1 p-1.5 text-rose-600 justify-self-end"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}

            {previewResult && (
              <div className="p-3 rounded-lg bg-white border border-blue-200 text-xs">
                <strong>
                  Matches {previewResult.matchingCount} of {previewResult.totalActiveBranches} active branches:
                </strong>{' '}
                {previewResult.matchingBranches.map((b: any) => `${b.code} (${b.name})`).join(', ')}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowBuilder(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-blue-700 text-white text-xs font-bold"
            >
              Save Draft Version
            </button>
          </div>
        </form>
      )}

      {/* Category Cards Grid -> Clicked Category's Parameter Cards */}
      {!loading && parameters.length > 0 && (() => {
        const categoriesMap = new Map<string, { name: string; nameHi?: string; items: any[] }>();
        for (const p of parameters) {
          const cat = p.category || 'General';
          if (!categoriesMap.has(cat)) {
            categoriesMap.set(cat, { name: cat, nameHi: p.category_hi, items: [] });
          }
          categoriesMap.get(cat)!.items.push(p);
        }
        const categoryGroups = Array.from(categoriesMap.values());
        const selectedGroup = categoryGroups.find((g) => g.name === expandedCategory) || null;

        const handleSelectCat = (name: string | null) => {
          setExpandedCategory(name);
          if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }
        };

        return (
          <div className="space-y-5">
            {!selectedGroup ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {categoryGroups.map((g) => {
                  const activeCount = g.items.filter((p) => p.active_version).length;
                  const totalFields = g.items.reduce((sum, p) => {
                    const v = p.active_version || p.versions?.[0];
                    return sum + (Array.isArray(v?.fields_schema) ? v.fields_schema.length : 0);
                  }, 0);

                  return (
                    <button
                      key={g.name}
                      type="button"
                      onClick={() => handleSelectCat(g.name)}
                      className="premium-card p-5 text-left transition-all cursor-pointer flex flex-col justify-between gap-3.5 hover:border-blue-400 hover:shadow-md bg-white group"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 group-hover:bg-blue-700 group-hover:text-white transition flex items-center justify-center shrink-0">
                            <FolderOpen className="w-5 h-5" />
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-800 text-[11px] font-extrabold">
                            {g.items.length} {lang === 'hi' ? 'पैरामीटर' : 'Params'}
                          </span>
                        </div>
                        <h3 className="text-sm font-extrabold text-slate-900 group-hover:text-blue-800 transition">
                          {lang === 'hi' && g.nameHi ? g.nameHi : g.name}
                        </h3>
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                            {activeCount} Active
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                            {totalFields} Fields
                          </span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-blue-700">
                        <span>
                          {lang === 'hi' ? 'पैरामीटर देखने के लिए क्लिक करें' : 'Open category parameters'}
                        </span>
                        <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <section className="space-y-4">
                <div className="premium-card p-4 bg-blue-50/80 border-blue-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleSelectCat(null)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-xs font-extrabold text-slate-800 shadow-2xs"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        {lang === 'hi' ? 'सभी श्रेणियां' : 'All Categories'}
                      </button>
                      <ChevronRight className="w-4 h-4 text-slate-400" />
                      <span className="px-2.5 py-1 rounded-lg bg-blue-700 text-white text-xs font-extrabold">
                        {lang === 'hi' && selectedGroup.nameHi ? selectedGroup.nameHi : selectedGroup.name}
                      </span>
                      <span className="text-xs font-bold text-slate-700">
                        ({selectedGroup.items.length} {lang === 'hi' ? 'पैरामीटर कार्ड' : 'parameter card(s)'})
                      </span>
                    </div>
                  </div>

                  {categoryGroups.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-blue-200/70">
                      {categoryGroups.map((g) => (
                        <button
                          key={g.name}
                          type="button"
                          onClick={() => handleSelectCat(g.name)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${g.name === selectedGroup.name
                            ? 'bg-blue-700 text-white'
                            : 'bg-white/90 text-slate-700 border border-blue-200 hover:bg-blue-100/60'
                            }`}
                        >
                          {lang === 'hi' && g.nameHi ? g.nameHi : g.name} ({g.items.length})
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {selectedGroup.items.map((p) => {
                    const activeOrLatest = p.active_version || p.versions?.[0];
                    const schemaFields: any[] = Array.isArray(activeOrLatest?.fields_schema)
                      ? activeOrLatest.fields_schema
                      : [];
                    return (
                      <div key={p.id} className="premium-card p-5 space-y-3 bg-white">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="mono-code text-xs font-bold text-blue-800">{p.code}</span>
                              <span className="text-[11px] font-semibold text-slate-600">
                                {lang === 'hi' && p.category_hi ? p.category_hi : p.category}
                              </span>
                            </div>
                            <h3 className="text-sm font-extrabold text-slate-900 mt-1">
                              {lang === 'hi' && activeOrLatest?.title_hi
                                ? activeOrLatest.title_hi
                                : activeOrLatest?.title}
                            </h3>
                            {schemaFields.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {schemaFields.map((f: any) => (
                                  <span
                                    key={f.key}
                                    className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium"
                                  >
                                    {lang === 'hi' && f.labelHi ? f.labelHi : f.label} ({f.type})
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          {(p.versions || []).map((v: any) => (
                            <div
                              key={v.id}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                            >
                              <div>
                                <span className="mono-code font-bold">v{v.version_number}</span>{' '}
                                <span
                                  className={`ml-1.5 px-2 py-0.5 rounded text-[10px] font-bold ${v.status === 'ACTIVE'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : v.status === 'PENDING_APPROVAL'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-200 text-slate-700'
                                    }`}
                                >
                                  {v.status}
                                </span>
                                <span className="ml-2 text-slate-600">
                                  {v.fields_schema?.length || 0} fields
                                </span>
                              </div>
                              {v.status === 'DRAFT' && canEdit && (
                                <button
                                  type="button"
                                  onClick={() => handleSubmitVersion(v.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-700 text-white text-[11px] font-bold"
                                >
                                  <Send className="w-3 h-3" /> {t(lang, 'submitForApprovalBtn')}
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        );
      })()}
      {loading && parameters.length === 0 && (
        <div className="premium-card p-8 text-center text-xs text-slate-600 animate-pulse">
          {t(lang, 'loadingData')}
        </div>
      )}
    </div>
  );
}
