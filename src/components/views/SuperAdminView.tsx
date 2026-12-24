'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Download,
  Layers,
  PauseCircle,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserPlus,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { apiFetch, downloadAuthenticatedBlob } from '@/lib/api';
import { TenantInfo, usePortal } from '@/context/PortalContext';
import { localizeMessage, t } from '@/lib/i18n';
import { NavTab } from '@/components/AppShell';

export function SuperAdminView({ onNavigate }: { onNavigate: (tab: NavTab) => void }) {
  const { lang, activeTenant, setActiveTenant, refreshTenants } = usePortal();
  const [tenants, setTenants] = useState<TenantInfo[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [chainStatus, setChainStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Create Empty Tenant modal/panel state
  const [showCreate, setShowCreate] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [nameHi, setNameHi] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);

  // Edit Tenant modal state
  const [editingTenant, setEditingTenant] = useState<TenantInfo | null>(null);
  const [savingTenant, setSavingTenant] = useState(false);

  // Provision Admin modal state (optional & strictly manual)
  const [adminTargetTenant, setAdminTargetTenant] = useState<TenantInfo | null>(null);
  const [empCode, setEmpCode] = useState('EMP-ADMIN');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [list, logsRes, verifyRes] = await Promise.all([
        refreshTenants(),
        apiFetch<any>('/api/super-admin/audit/logs'),
        apiFetch<any>('/api/super-admin/audit/verify'),
      ]);
      setTenants(list);
      setAuditLogs(logsRes.logs || []);
      setChainStatus(verifyRes);
    } catch (e: any) {
      setErr(e.message || 'Failed to load platform tenants');
    } finally {
      setLoading(false);
    }
  }, [refreshTenants]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    setCreating(true);
    try {
      const res = await apiFetch<{ tenant: TenantInfo }>('/api/super-admin/tenants', {
        method: 'POST',
        body: JSON.stringify({ code, name, nameHi, contactEmail, notes }),
      });
      setMsg(
        lang === 'hi'
          ? `नया खाली टेनेंट ${res.tenant.code} बनाया गया (0 शाखाएं, 0 उपयोगकर्ता, 0 रिकॉर्ड)।`
          : `Created empty tenant ${res.tenant.code} — 0 branches, 0 users, 0 parameters, 0 compliance records.`
      );
      setCode('');
      setName('');
      setNameHi('');
      setContactEmail('');
      setNotes('');
      setShowCreate(false);
      await loadData();
    } catch (e: any) {
      setErr(e.message || 'Failed to create tenant');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (tenant: TenantInfo) => {
    setErr('');
    setMsg('');
    const nextStatus = tenant.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    try {
      await apiFetch(`/api/super-admin/tenants/${tenant.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      if (activeTenant?.id === tenant.id) {
        setActiveTenant({ ...tenant, status: nextStatus });
      }
      setMsg(`Tenant ${tenant.code} marked ${nextStatus}.`);
      await loadData();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleSaveTenantEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTenant) return;
    setErr('');
    setMsg('');
    setSavingTenant(true);
    try {
      const res = await apiFetch<{ tenant: TenantInfo }>(
        `/api/super-admin/tenants/${editingTenant.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name: editingTenant.name,
            nameHi: editingTenant.name_hi || '',
            contactEmail: editingTenant.contact_email || '',
            notes: editingTenant.notes || '',
          }),
        }
      );
      if (activeTenant?.id === editingTenant.id) {
        setActiveTenant({ ...activeTenant, ...res.tenant });
      }
      setMsg(`Tenant ${res.tenant.code} updated.`);
      setEditingTenant(null);
      await loadData();
    } catch (e: any) {
      setErr(e.message || 'Failed to update tenant');
    } finally {
      setSavingTenant(false);
    }
  };

  const handleDeleteEmpty = async (tenant: TenantInfo) => {
    setErr('');
    setMsg('');
    try {
      await apiFetch(`/api/super-admin/tenants/${tenant.id}`, { method: 'DELETE' });
      if (activeTenant?.id === tenant.id) {
        setActiveTenant(null);
      }
      setMsg(`Deleted empty tenant ${tenant.code}.`);
      await loadData();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleProvisionAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminTargetTenant) return;
    setErr('');
    setMsg('');
    setCreatingAdmin(true);
    try {
      await apiFetch(`/api/super-admin/tenants/${adminTargetTenant.id}/admins`, {
        method: 'POST',
        body: JSON.stringify({
          employeeCode: empCode,
          fullName: adminName,
          email: adminEmail,
          phone: adminPhone,
          role: 'SYSTEM_ADMIN',
        }),
      });
      setMsg(
        `Provisioned System Admin (${adminEmail}) inside tenant ${adminTargetTenant.code}.`
      );
      setAdminTargetTenant(null);
      setAdminName('');
      setAdminEmail('');
      setAdminPhone('');
      await loadData();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setCreatingAdmin(false);
    }
  };

  const handleOpenWorkspace = (tenant: TenantInfo) => {
    setActiveTenant(tenant);
    onNavigate('dashboard');
  };

  return (
    <div className="space-y-6">
      {/* Header Hero */}
      <div className="premium-card p-6 bg-gradient-to-br from-white via-white to-indigo-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-indigo-100 text-indigo-800 text-[11px] font-bold">
            <Layers className="w-3.5 h-3.5" /> Multi-Tenant Platform Registry
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">{t(lang, 'superAdminTitle')}</h2>
          <p className="text-xs text-slate-600 max-w-2xl">{t(lang, 'superAdminSub')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadAuthenticatedBlob('/api/reports/exports/tenants.xlsx', 'platform-tenants.xlsx')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> Excel (.xlsx)
          </button>
          <button
            type="button"
            onClick={loadData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {t(lang, 'refreshBtn')}
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            {t(lang, 'createEmptyTenantBtn')}
          </button>
        </div>
      </div>

      {msg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {msg}
        </div>
      )}
      {err && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold"
        >
          {localizeMessage(err, lang)}
        </div>
      )}

      {/* Create Empty Tenant Form */}
      {showCreate && (
        <form
          onSubmit={handleCreateTenant}
          className="premium-card p-6 border-2 border-blue-200 bg-blue-50/20 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                {t(lang, 'createTenantModalTitle')}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {lang === 'hi'
                  ? 'बनाने पर कोई शाखा, उपयोगकर्ता, नियम या रिकॉर्ड स्वतः नहीं जुड़ेगा — टेनेंट पूरी तरह खाली रहेगा।'
                  : 'Creates only the tenant record. Zero regions, branches, users, parameters, or compliance records will be seeded inside it.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800"
            >
              {t(lang, 'confirmCancel')}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label htmlFor="tenant-code" className="block text-xs font-bold text-slate-700 mb-1">
                {t(lang, 'tenantCodeLabel')} *
              </label>
              <input
                id="tenant-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. BANK02"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm mono-code uppercase"
              />
            </div>
            <div>
              <label htmlFor="tenant-name" className="block text-xs font-bold text-slate-700 mb-1">
                {t(lang, 'tenantNameLabel')} *
              </label>
              <input
                id="tenant-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Bharat Co-op Bank"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
              />
            </div>
            <div>
              <label htmlFor="tenant-name-hi" className="block text-xs font-bold text-slate-700 mb-1">
                {t(lang, 'tenantNameHiLabel')}
              </label>
              <input
                id="tenant-name-hi"
                value={nameHi}
                onChange={(e) => setNameHi(e.target.value)}
                placeholder="भारत को-ऑप बैंक"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
              />
            </div>
            <div>
              <label htmlFor="tenant-email" className="block text-xs font-bold text-slate-700 mb-1">
                {t(lang, 'tenantEmailLabel')}
              </label>
              <input
                id="tenant-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="compliance@bank02.in"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="tenant-notes" className="block text-xs font-bold text-slate-700 mb-1">
                {t(lang, 'tenantNotesLabel')}
              </label>
              <input
                id="tenant-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Onboarding batch / UAT empty workspace"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
            >
              {t(lang, 'confirmCancel')}
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold disabled:opacity-60"
            >
              {creating ? t(lang, 'executing') : t(lang, 'createEmptyTenantBtn')}
            </button>
          </div>
        </form>
      )}

      {/* Optional Edit Tenant Modal */}
      {editingTenant && (
        <form
          onSubmit={handleSaveTenantEdit}
          className="premium-card p-6 border-2 border-blue-200 bg-blue-50/20 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">
              Edit Tenant — {editingTenant.code}
            </h3>
            <button
              type="button"
              onClick={() => setEditingTenant(null)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800"
            >
              {t(lang, 'confirmCancel')}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              required
              value={editingTenant.name}
              onChange={(e) => setEditingTenant({ ...editingTenant, name: e.target.value })}
              placeholder="Tenant / Bank Name"
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            />
            <input
              value={editingTenant.name_hi || ''}
              onChange={(e) => setEditingTenant({ ...editingTenant, name_hi: e.target.value })}
              placeholder="Hindi Name"
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            />
            <input
              type="email"
              value={editingTenant.contact_email || ''}
              onChange={(e) => setEditingTenant({ ...editingTenant, contact_email: e.target.value })}
              placeholder="Contact Email"
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            />
            <input
              value={editingTenant.notes || ''}
              onChange={(e) => setEditingTenant({ ...editingTenant, notes: e.target.value })}
              placeholder="Notes"
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingTenant}
              className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-bold disabled:opacity-60"
            >
              {savingTenant ? t(lang, 'executing') : 'Save Tenant Name'}
            </button>
          </div>
        </form>
      )}

      {/* Optional Provision Admin Modal */}
      {adminTargetTenant && (
        <form
          onSubmit={handleProvisionAdmin}
          className="premium-card p-6 border-2 border-indigo-200 bg-indigo-50/30 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">
              Provision Tenant Admin inside {adminTargetTenant.code} ({adminTargetTenant.name})
            </h3>
            <button
              type="button"
              onClick={() => setAdminTargetTenant(null)}
              className="text-xs font-bold text-slate-500 hover:text-slate-800"
            >
              {t(lang, 'confirmCancel')}
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              required
              value={empCode}
              onChange={(e) => setEmpCode(e.target.value)}
              placeholder="Employee Code (e.g. EMP-ADM1)"
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs mono-code"
            />
            <input
              required
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              placeholder="Full Name"
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            />
            <input
              required
              type="email"
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              placeholder="Admin Email"
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            />
            <input
              value={adminPhone}
              onChange={(e) => setAdminPhone(e.target.value)}
              placeholder="Phone (optional)"
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={creatingAdmin}
              className="px-4 py-2 rounded-xl bg-indigo-700 text-white text-xs font-bold disabled:opacity-60"
            >
              {creatingAdmin ? t(lang, 'executing') : 'Create Tenant Admin'}
            </button>
          </div>
        </form>
      )}

      {/* Tenants Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {tenants.map((tenant) => {
          const totalItems =
            (tenant.regions_count ?? 0) +
            (tenant.branches_count ?? 0) +
            (tenant.users_count ?? 0) +
            (tenant.parameters_count ?? 0) +
            (tenant.records_count ?? 0) +
            (tenant.settings_count ?? 0) +
            (tenant.audit_logs_count ?? 0);
          const isEmpty = totalItems === 0;
          const isCurrent = activeTenant?.id === tenant.id;
          const isDefault = tenant.id === '00000000-0000-4000-8000-000000000001';

          return (
            <div
              key={tenant.id}
              className={`premium-card p-5 space-y-4 transition ${
                isCurrent ? 'ring-2 ring-blue-600 border-blue-300' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-slate-100 text-blue-800 flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mono-code text-xs font-extrabold px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                        {tenant.code}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          tenant.status === 'ACTIVE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {tenant.status}
                      </span>
                      {isEmpty && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          {lang === 'hi' ? 'खाली (0 डेटा)' : 'EMPTY (0 DATA)'}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 mt-1">
                      {lang === 'hi' && tenant.name_hi ? tenant.name_hi : tenant.name}
                    </h3>
                    {tenant.contact_email && (
                      <div className="text-[11px] text-slate-500">{tenant.contact_email}</div>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center bg-slate-50 rounded-xl p-3 border border-slate-100">
                <div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {tenant.branches_count ?? 0}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500">Branches</div>
                </div>
                <div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {tenant.users_count ?? 0}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500">Users</div>
                </div>
                <div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {tenant.parameters_count ?? 0}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500">Parameters</div>
                </div>
                <div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {tenant.records_count ?? 0}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500">Records</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleOpenWorkspace(tenant)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold"
                >
                  {t(lang, 'openTenantWorkspaceBtn')}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingTenant({ ...tenant })}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdminTargetTenant(tenant)}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {t(lang, 'provisionAdminBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(tenant)}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-amber-50"
                  >
                    {tenant.status === 'ACTIVE' ? (
                      <>
                        <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
                        {t(lang, 'suspendTenantBtn')}
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        {t(lang, 'activateTenantBtn')}
                      </>
                    )}
                  </button>
                  {isEmpty && !isDefault && (
                    <button
                      type="button"
                      onClick={() => handleDeleteEmpty(tenant)}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {t(lang, 'deleteEmptyTenantBtn')}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Platform Audit Chain Section */}
      <div className="premium-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-emerald-700" />
            <div>
              <div className="text-sm font-extrabold text-slate-900">
                {t(lang, 'platformAuditTitle')}
              </div>
              <div className="text-xs text-slate-500 mono-code">
                {chainStatus?.valid ? 'Platform Chain Verified Intact' : 'Check Needed'} • Entries:{' '}
                {chainStatus?.totalEntries ?? 0}
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 bg-slate-50/50">
                <th className="py-2.5 px-3">#</th>
                <th className="py-2.5 px-3">Time</th>
                <th className="py-2.5 px-3">Action</th>
                <th className="py-2.5 px-3">Entity</th>
                <th className="py-2.5 px-3">Hash</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.slice(0, 15).map((l) => (
                <tr key={l.id}>
                  <td className="py-2 px-3 mono-code text-slate-600">{l.id}</td>
                  <td className="py-2 px-3 text-slate-600">
                    {new Date(l.created_at).toLocaleString()}
                  </td>
                  <td className="py-2 px-3 mono-code font-bold text-indigo-800">{l.action}</td>
                  <td className="py-2 px-3 text-slate-600">
                    {l.entity_type} {l.entity_id ? `(${String(l.entity_id).slice(0, 8)})` : ''}
                  </td>
                  <td className="py-2 px-3 mono-code text-[11px] text-slate-500">
                    {l.entry_hash?.slice(0, 20)}...
                  </td>
                </tr>
              ))}
              {auditLogs.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    No platform events logged yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
