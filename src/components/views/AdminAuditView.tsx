'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  Pencil,
  Play,
  Plus,
  ShieldCheck,
  Smartphone,
  Upload,
  UserX,
  X,
} from 'lucide-react';
import { apiFetch, API_BASE, downloadAuthenticatedBlob } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { localizeMessage, t } from '@/lib/i18n';
import { SeatsManagementPanel } from '@/components/views/SeatsManagementPanel';

function formatAuditDetails(log: any): string {
  const p = log?.payload && typeof log.payload === 'object' ? log.payload : {};
  const parts: string[] = [];
  if (log.action === 'SEAT_TRANSFERRED') {
    const person = [p.personName, p.personEmpCode ? `(${p.personEmpCode})` : ''].filter(Boolean).join(' ');
    const fromSeat =
      Array.isArray(p.fromSeatCodes) && p.fromSeatCodes.length > 0
        ? p.fromSeatCodes.join(', ')
        : Array.isArray(log.resolved_from_seat_codes) && log.resolved_from_seat_codes.length > 0
          ? log.resolved_from_seat_codes.join(', ')
          : p.fromSeatCode || 'UNSEATED';
    if (person) parts.push(person);
    if (p.toSeatCode) parts.push(`${fromSeat} → ${p.toSeatCode}`);
    if (p.reason) parts.push(`Reason: ${p.reason}`);
    return parts.join(' • ') || log.entity_id || '—';
  }
  if (log.action === 'SEAT_VACATED') {
    if (p.seatCode) parts.push(`Seat: ${p.seatCode}`);
    if (p.reason) parts.push(`Reason: ${p.reason}`);
    return parts.join(' • ') || log.entity_id || '—';
  }
  if (log.action === 'MOBILE_NUMBER_CHANGED') {
    if (p.oldPhone || p.newPhone) parts.push(`${p.oldPhone || '—'} → ${p.newPhone || '—'}`);
    if (p.reason) parts.push(`Reason: ${p.reason}`);
    return parts.join(' • ') || log.entity_id || '—';
  }
  if (p.recordCode) parts.push(p.recordCode);
  if (log.branch_code && !p.recordCode) parts.push(`Branch: ${log.branch_code}`);
  if (p.fieldKey) parts.push(`Field: ${p.fieldKey}`);
  if (p.decision || p.decisionType || p.action) parts.push(String(p.decision || p.decisionType || p.action));
  if (p.reasonCode) parts.push(String(p.reasonCode));
  if (p.seatCode && log.action !== 'SEAT_VACATED') parts.push(`Seat: ${p.seatCode}`);
  if (p.comment) parts.push(`Comment: ${p.comment}`);
  else if (p.reason) parts.push(`Reason: ${p.reason}`);
  if (p.email && parts.length === 0) parts.push(String(p.email));
  return parts.join(' • ') || (Object.keys(p).length > 0 ? Object.entries(p).slice(0, 3).map(([k, v]) => `${k}: ${String(v)}`).join(' • ') : log.entity_id || '—');
}

export function AdminAuditView() {
  const { lang, activeRole } = usePortal();
  const [subTab, setSubTab] = useState<
    'AUDIT' | 'SEATS' | 'USERS' | 'BRANCHES' | 'DEVICES' | 'SETTINGS' | 'EXIT_EXPORTS'
  >(activeRole === 'RO_CHECKER' ? 'SEATS' : 'AUDIT');
  const [logs, setLogs] = useState<any[]>([]);
  const [chainStatus, setChainStatus] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [regions, setRegions] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [devices, setDevices] = useState<any[]>([]);
  const [activeSettings, setActiveSettings] = useState<any>(null);
  const [exitExports, setExitExports] = useState<any[]>([]);
  const [exitReason, setExitReason] = useState('');
  const [settingsJson, setSettingsJson] = useState('');
  const [settingsSummary, setSettingsSummary] = useState('');
  const [csvResult, setCsvResult] = useState<any>(null);
  const [editingRegion, setEditingRegion] = useState<any | null>(null);
  const [editingBranch, setEditingBranch] = useState<any | null>(null);
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [savingMaster, setSavingMaster] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [selectedAuditLog, setSelectedAuditLog] = useState<any | null>(null);

  const loadData = useCallback(async () => {
    if (activeRole === 'RO_CHECKER') {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [logsRes, verifyRes, usersRes, regRes, brRes, devRes, setRes, eeRes] = await Promise.all([
        apiFetch<any>('/api/admin/audit/logs'),
        apiFetch<any>('/api/admin/audit/verify'),
        apiFetch<any>('/api/admin/users'),
        apiFetch<any>('/api/admin/regions'),
        apiFetch<any>('/api/admin/branches'),
        apiFetch<any>('/api/auth/devices'),
        apiFetch<any>('/api/admin/settings'),
        apiFetch<any>('/api/admin/exit-exports').catch(() => ({ exitExports: [] })),
      ]);
      setLogs(logsRes.logs || []);
      setChainStatus(verifyRes);
      setUsers(usersRes.users || []);
      setRegions(regRes.regions || []);
      setBranches(brRes.branches || []);
      setDevices(devRes.devices || []);
      setActiveSettings(setRes.active);
      setExitExports(eeRes.exitExports || []);
      if (!settingsJson) {
        setSettingsJson(
          JSON.stringify(
            setRes.active?.settings || {
              geofenceRadiusMeters: 250,
              roSlaDays: 3,
              otpExpiryMinutes: 10,
              refreshDaysDefault: 90,
            },
            null,
            2
          )
        );
      }
    } catch (e: any) {
      setErr(e.message || 'Failed to load admin & audit data.');
    } finally {
      setLoading(false);
    }
  }, [settingsJson, activeRole]);

  useEffect(() => {
    if (activeRole === 'RO_CHECKER') {
      setSubTab('SEATS');
    } else if (subTab === 'AUDIT') {
      loadData();
    }
  }, [activeRole, subTab, loadData]);

  useEffect(() => {
    loadData();
  }, [loadData, activeRole]);

  const isAdmin = ['SYSTEM_ADMIN', 'SUPER_ADMIN'].includes(activeRole);
  const canManageMaster = ['SYSTEM_ADMIN', 'SUPER_ADMIN', 'HO_SUPERVISOR'].includes(activeRole);
  const token = typeof window !== 'undefined' ? localStorage.getItem('bcp_token') || '' : '';

  const handleVerifyChain = async () => {
    setErr('');
    setMsg('');
    setVerifying(true);
    try {
      const res = await apiFetch<any>('/api/admin/audit/verify');
      setChainStatus(res);
      if (res.valid) {
        setMsg(`Hash chain verified intact (${res.totalEntries} immutable audit entries)!`);
      } else {
        setErr(
          `Audit hash chain mismatch at entry #${res.brokenAtId}: ${
            res.reason || 'Recorded entry hash does not match recomputed payload hash.'
          }`
        );
      }
    } catch (e: any) {
      setErr(e.message || 'Hash chain verification failed');
    } finally {
      setVerifying(false);
    }
  };

  const handleRunJobs = async () => {
    const res = await apiFetch<any>('/api/admin/jobs/run', { method: 'POST' });
    setMsg(`Housekeeping completed: ${JSON.stringify(res.summary)}`);
    await loadData();
  };

  const handleToggleUser = async (u: any) => {
    const res = await apiFetch<any>(`/api/admin/users/${u.id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !u.is_active }),
    });
    setMsg(
      `User ${u.employee_code} ${!u.is_active ? 'enabled' : 'disabled'} (revoked ${
        res.revokedSessions
      } active session(s) immediately).`
    );
    await loadData();
  };

  const handleSaveRegion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRegion) return;
    setErr('');
    setMsg('');
    setSavingMaster(true);
    try {
      const payload = {
        code: editingRegion.code.trim().toUpperCase(),
        name: editingRegion.name.trim(),
        nameHi: (editingRegion.nameHi || '').trim(),
        state: (editingRegion.state || '').trim(),
      };
      if (editingRegion.id) {
        await apiFetch(`/api/admin/regions/${editingRegion.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setMsg(
          lang === 'hi'
            ? `क्षेत्रीय कार्यालय (RO) ${payload.code} अपडेट हो गया।`
            : `Regional Office (RO) ${payload.code} updated.`
        );
      } else {
        await apiFetch('/api/admin/regions', {
          method: 'POST',
          headers: { 'Idempotency-Key': `reg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` },
          body: JSON.stringify(payload),
        });
        setMsg(
          lang === 'hi'
            ? `नया क्षेत्रीय कार्यालय (RO) ${payload.code} बन गया।`
            : `Regional Office (RO) ${payload.code} created.`
        );
      }
      setEditingRegion(null);
      await loadData();
    } catch (error: any) {
      setErr(error.message || 'Failed to save Regional Office');
    } finally {
      setSavingMaster(false);
    }
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBranch) return;
    setErr('');
    setMsg('');
    setSavingMaster(true);
    try {
      const lat = Number(editingBranch.latitude);
      const lng = Number(editingBranch.longitude);
      if (Number.isNaN(lat) || Number.isNaN(lng)) {
        throw new Error('Valid latitude and longitude are required.');
      }
      const nextAttributes: Record<string, any> = {
        ...(editingBranch._rawAttributes || {}),
        hasCurrencyChest: Boolean(editingBranch.hasCurrencyChest),
        hasLocker: Boolean(editingBranch.hasLockers),
        hasLockers: Boolean(editingBranch.hasLockers),
        hasAtm: Boolean(editingBranch.hasOnSiteAtm),
        hasOnSiteAtm: Boolean(editingBranch.hasOnSiteAtm),
      };
      const optAttrPairs: Array<[string, string | undefined]> = [
        ['ifsc', editingBranch.ifsc],
        ['micr', editingBranch.micr],
        ['licenceNumber', editingBranch.licenceNumber],
        ['licenceDate', editingBranch.licenceDate],
        ['gstin', editingBranch.gstin],
      ];
      for (const [k, raw] of optAttrPairs) {
        const trimmed = (raw || '').trim();
        if (trimmed) nextAttributes[k] = trimmed;
        else delete nextAttributes[k];
      }
      const payload = {
        code: editingBranch.code.trim().toUpperCase(),
        name: editingBranch.name.trim(),
        nameHi: (editingBranch.nameHi || '').trim(),
        regionId: editingBranch.regionId,
        address: (editingBranch.address || '').trim(),
        city: (editingBranch.city || '').trim(),
        state: (editingBranch.state || '').trim(),
        pincode: (editingBranch.pincode || '').trim(),
        latitude: lat,
        longitude: lng,
        category: editingBranch.category || 'URBAN',
        attributes: nextAttributes,
        ...(editingBranch.id ? { isActive: Boolean(editingBranch.isActive) } : {}),
      };
      if (editingBranch.id) {
        const res = await apiFetch<any>(`/api/admin/branches/${editingBranch.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setMsg(
          lang === 'hi'
            ? `शाखा ${payload.code} अपडेट हो गई (${res.sync?.createdCount || 0} नए रिकॉर्ड सिंक)।`
            : `Branch ${payload.code} updated (${res.sync?.createdCount || 0} new records synced).`
        );
      } else {
        const res = await apiFetch<any>('/api/admin/branches', {
          method: 'POST',
          headers: { 'Idempotency-Key': `br-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` },
          body: JSON.stringify(payload),
        });
        setMsg(
          lang === 'hi'
            ? `नई शाखा ${payload.code} बन गई (${res.sync?.createdCount || 0} रिकॉर्ड सिंक)।`
            : `Branch ${payload.code} created (${res.sync?.createdCount || 0} records synced).`
        );
      }
      setEditingBranch(null);
      await loadData();
    } catch (error: any) {
      setErr(error.message || 'Failed to save branch');
    } finally {
      setSavingMaster(false);
    }
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setErr('');
    setMsg('');
    setSavingMaster(true);
    try {
      await apiFetch(`/api/admin/users/${editingUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          employeeCode: editingUser.employeeCode.trim().toUpperCase(),
          fullName: editingUser.fullName.trim(),
          fullNameHi: (editingUser.fullNameHi || '').trim(),
          email: editingUser.email.trim().toLowerCase(),
          phone: (editingUser.phone || '').trim(),
        }),
      });
      setMsg(
        lang === 'hi'
          ? `यूज़र ${editingUser.employeeCode.toUpperCase()} अपडेट हो गया।`
          : `User ${editingUser.employeeCode.toUpperCase()} updated.`
      );
      setEditingUser(null);
      await loadData();
    } catch (error: any) {
      setErr(error.message || 'Failed to update user');
    } finally {
      setSavingMaster(false);
    }
  };

  const handleUsersCsvUpload = async (file: File) => {
    setErr('');
    const form = new FormData();
    form.append('file', file);
    const res = await apiFetch<any>('/api/admin/users/import.csv', {
      method: 'POST',
      body: form,
    });
    setCsvResult(res);
    setMsg(`Users CSV processed: ${res.appliedCount} applied, ${res.errorCount} errors.`);
    await loadData();
  };

  const handleBranchesCsvUpload = async (file: File) => {
    setErr('');
    const form = new FormData();
    form.append('file', file);
    const res = await apiFetch<any>('/api/admin/branches/import.csv', {
      method: 'POST',
      body: form,
    });
    setMsg(`Branches CSV processed: ${res.appliedCount} applied & registers auto-synced.`);
    await loadData();
  };

  const handleSubmitSettingsDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    try {
      const parsed = JSON.parse(settingsJson);
      await apiFetch('/api/admin/settings/draft', {
        method: 'POST',
        body: JSON.stringify({
          settings: parsed,
          changeSummary: settingsSummary || 'Proposed settings update',
          submitForApproval: true,
        }),
      });
      setMsg('Settings draft submitted for HO Approver maker-checker approval.');
      setSettingsSummary('');
      await loadData();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <div className="space-y-5">
      {msg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {msg}
        </div>
      )}
      {err && (
        <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold">
          {localizeMessage(err, lang)}
        </div>
      )}

      {/* Sub Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(activeRole === 'RO_CHECKER'
          ? ([['SEATS', lang === 'hi' ? 'सीटें, अधिकारी व ट्रांसफर' : 'Seats, Persons & Transfer']] as const)
          : ([
              ['AUDIT', t(lang, 'auditTabLabel')],
              ['SEATS', lang === 'hi' ? 'सीटें, अधिकारी व ट्रांसफर' : 'Seats, Persons & Transfer'],
              ['USERS', t(lang, 'usersTabLabel')],
              ['BRANCHES', t(lang, 'branchesTabLabel')],
              ['DEVICES', t(lang, 'devicesTabLabel')],
              ['SETTINGS', t(lang, 'settingsTabLabel')],
              ['EXIT_EXPORTS', t(lang, 'exitExportsTabLabel')],
            ] as const)
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition ${
              subTab === id
                ? 'bg-blue-700 text-white border-blue-700'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {subTab === 'SEATS' && <SeatsManagementPanel />}

      {subTab === 'AUDIT' && (
        <div className="space-y-4">
          <div className="premium-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  chainStatus?.valid ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}
              >
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div
                  className={`text-sm font-extrabold ${
                    chainStatus && !chainStatus.valid ? 'text-rose-800' : 'text-slate-900'
                  }`}
                >
                  {loading && !chainStatus
                    ? 'Loading Audit Hash Chain...'
                    : chainStatus?.valid
                      ? t(lang, 'chainValid')
                      : chainStatus
                        ? `Chain Mismatch at Entry #${chainStatus.brokenAtId}`
                        : 'Hash Chain Verification Pending'}
                </div>
                <div className="text-xs text-slate-500 mono-code">
                  Entries: {chainStatus?.totalEntries ?? 0} • Tip Hash:{' '}
                  {chainStatus?.lastHash ? `${chainStatus.lastHash.slice(0, 22)}...` : '—'}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={verifying}
                onClick={handleVerifyChain}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> {verifying ? t(lang, 'verifying') : t(lang, 'verifyChain')}
              </button>
              <button
                type="button"
                onClick={handleRunJobs}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
              >
                <Play className="w-3.5 h-3.5" /> {t(lang, 'runJobsBtn')}
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadAuthenticatedBlob('/api/reports/exports/audit-logs.xlsx', 'audit-trail.xlsx')
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-blue-200 bg-blue-50 text-xs font-bold text-blue-800 hover:bg-blue-100"
              >
                <Download className="w-3.5 h-3.5" /> Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => downloadAuthenticatedBlob('/api/admin/audit/export.csv', 'audit-trail.csv')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
              >
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={() => downloadAuthenticatedBlob('/api/admin/audit/export.syslog', 'audit-trail.syslog')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
              >
                <Download className="w-3.5 h-3.5" /> Syslog (SIEM)
              </button>
            </div>
          </div>

          <div className="premium-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 bg-slate-50/50">
                    <th className="py-3 px-4">#</th>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Actor</th>
                    <th className="py-3 px-4">Action & Entity</th>
                    <th className="py-3 px-4">Details (Person / Seats / Reason)</th>
                    <th className="py-3 px-4">Entry SHA-256 Hash</th>
                    <th className="py-3 px-4 text-right">View</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.slice(0, 60).map((l) => (
                    <tr
                      key={l.id}
                      onClick={() => setSelectedAuditLog(l)}
                      className="hover:bg-slate-50/80 cursor-pointer"
                    >
                      <td className="py-2.5 px-4 mono-code text-slate-600">{l.id}</td>
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                        {new Date(l.created_at).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="font-semibold text-slate-800">{l.actor_name || 'SYSTEM'}</span>
                        <span className="text-slate-600 ml-1">({l.actor_role || 'JOB'})</span>
                        {l.actor_seat_code && (
                          <span className="ml-1.5 mono-code text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 font-bold">
                            {l.actor_seat_code}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span className="mono-code font-bold text-blue-800">{l.action}</span>{' '}
                        <span className="text-slate-500">{l.entity_type}</span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 max-w-md">
                        <div className="line-clamp-2 leading-snug">{formatAuditDetails(l)}</div>
                      </td>
                      <td className="py-2.5 px-4 mono-code text-[11px] text-slate-600 whitespace-nowrap">
                        {l.entry_hash.slice(0, 18)}...
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAuditLog(l);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-blue-50 text-blue-800 font-bold text-[11px]"
                        >
                          <Eye className="w-3 h-3" /> Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {selectedAuditLog && (
            <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full p-5 space-y-4 text-xs">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div>
                    <div className="mono-code text-[11px] font-bold text-blue-800">
                      Audit Entry #{selectedAuditLog.id} • {selectedAuditLog.action}
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                      {new Date(selectedAuditLog.created_at).toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedAuditLog(null)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600"
                    aria-label="Close audit detail"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded-xl p-3 border border-slate-200">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">Actor</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {selectedAuditLog.actor_name || 'SYSTEM'} ({selectedAuditLog.actor_code || 'JOB'})
                    </div>
                    <div className="text-slate-600">{selectedAuditLog.actor_role || '—'}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">Seat & Branch Scope</div>
                    <div className="mono-code font-bold text-blue-800 mt-0.5">
                      {selectedAuditLog.actor_seat_code || 'No Seat'}
                    </div>
                    <div className="text-slate-600">
                      {selectedAuditLog.branch_code ? `Branch: ${selectedAuditLog.branch_code}` : 'Bank / Region Level'}
                    </div>
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Summary</div>
                  <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 font-semibold text-slate-800">
                    {formatAuditDetails(selectedAuditLog)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500 mb-1">Immutable Payload</div>
                  <pre className="p-3 rounded-xl bg-slate-900 text-slate-100 text-[11px] overflow-x-auto max-h-48">
                    {JSON.stringify(selectedAuditLog.payload || {}, null, 2)}
                  </pre>
                </div>
                <div className="text-[11px] mono-code text-slate-600 space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-200 break-all">
                  <div><strong>Entity:</strong> {selectedAuditLog.entity_type} / {selectedAuditLog.entity_id || '—'}</div>
                  <div><strong>Prev Hash:</strong> {selectedAuditLog.prev_hash || 'GENESIS'}</div>
                  <div><strong>Entry Hash:</strong> {selectedAuditLog.entry_hash}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'USERS' && (
        <div className="space-y-4">
          {isAdmin && (
            <div className="premium-card p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-slate-900">
                  CSV Bulk User Upload (Valid rows applied; downloadable error CSV for invalid rows)
                </div>
                <div className="text-[11px] text-slate-500">
                  Columns: employee_code,full_name,email,phone,role,scope_type,scope_code,valid_from,valid_to
                </div>
              </div>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-bold cursor-pointer">
                <Upload className="w-3.5 h-3.5" /> Upload Users CSV
                <input
                  type="file"
                  accept=".csv"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUsersCsvUpload(f);
                  }}
                />
              </label>
            </div>
          )}

          {csvResult?.errorCsv && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between text-xs">
              <span>{csvResult.errorCount} CSV row(s) had errors.</span>
              <a
                download="user-import-errors.csv"
                href={`data:text/csv;charset=utf-8,${encodeURIComponent(csvResult.errorCsv)}`}
                className="px-3 py-1 rounded-lg bg-amber-800 text-white font-bold"
              >
                Download Error CSV
              </a>
            </div>
          )}

          {editingUser && isAdmin && (
            <form onSubmit={handleSaveUser} className="premium-card p-5 space-y-3 border-blue-200 bg-blue-50/40">
              <div className="flex items-center justify-between">
                <div className="text-xs font-extrabold text-slate-900">
                  {lang === 'hi' ? 'यूज़र विवरण बदलें' : 'Edit User Details'}
                </div>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="text-slate-500 hover:text-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Employee Code</label>
                  <input
                    required
                    value={editingUser.employeeCode}
                    onChange={(e) => setEditingUser({ ...editingUser, employeeCode: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Full Name (EN)</label>
                  <input
                    required
                    value={editingUser.fullName}
                    onChange={(e) => setEditingUser({ ...editingUser, fullName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Full Name (HI)</label>
                  <input
                    value={editingUser.fullNameHi}
                    onChange={(e) => setEditingUser({ ...editingUser, fullNameHi: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={editingUser.email}
                    onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Phone</label>
                  <input
                    value={editingUser.phone}
                    onChange={(e) => setEditingUser({ ...editingUser, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMaster}
                  className="px-4 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold disabled:opacity-60"
                >
                  {savingMaster ? 'Saving...' : 'Save User'}
                </button>
              </div>
            </form>
          )}

          <div className="premium-card overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Employee</th>
                  <th className="py-3 px-4">Roles & Scopes</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions & Session Security</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">
                        {u.employee_code} — {lang === 'hi' && u.full_name_hi ? u.full_name_hi : u.full_name}
                      </div>
                      <div className="text-slate-500">
                        {u.email}
                        {u.phone ? ` • ${u.phone}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 space-y-1">
                      {(u.roles || []).map((r: any) => (
                        <div key={r.id} className="inline-block mr-1.5 px-2 py-0.5 rounded bg-blue-50 text-blue-800 font-semibold">
                          {r.role} ({r.branchCode || r.regionCode || 'BANK'})
                        </div>
                      ))}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                          u.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {u.is_active ? 'ACTIVE' : 'DISABLED'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {isAdmin && (
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setEditingUser({
                                id: u.id,
                                employeeCode: u.employee_code,
                                fullName: u.full_name,
                                fullNameHi: u.full_name_hi || '',
                                email: u.email,
                                phone: u.phone || '',
                              })
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 text-xs font-bold hover:bg-blue-100"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleUser(u)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold hover:bg-rose-50"
                          >
                            <UserX className="w-3.5 h-3.5" />
                            {u.is_active ? 'Disable' : 'Enable'}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'BRANCHES' && (
        <div className="space-y-4">
          {canManageMaster && (
            <div className="premium-card p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold text-slate-900">
                  {lang === 'hi'
                    ? 'क्षेत्रीय कार्यालय (RO), शाखाएं और CSV इम्पोर्ट'
                    : 'Regional Offices (ROs), Branches & CSV Import'}
                </div>
                <div className="text-[11px] text-slate-500">
                  CSV: code,name,region_code,address,city,state,pincode,latitude,longitude,category,has_locker,has_currency_chest,has_atm
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRegion({ code: '', name: '', nameHi: '', state: '' })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add RO / Region
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setEditingBranch({
                      code: '',
                      name: '',
                      nameHi: '',
                      regionId: regions[0]?.id || '',
                      address: '',
                      city: '',
                      state: '',
                      pincode: '',
                      latitude: '19.0760',
                      longitude: '72.8777',
                      category: 'URBAN',
                      hasCurrencyChest: false,
                      hasLockers: false,
                      hasOnSiteAtm: true,
                      ifsc: '',
                      micr: '',
                      licenceNumber: '',
                      licenceDate: '',
                      gstin: '',
                      isActive: true,
                      _rawAttributes: {},
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Branch
                </button>
                {isAdmin && (
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" /> Import CSV
                    <input
                      type="file"
                      accept=".csv"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleBranchesCsvUpload(f);
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
          )}

          {editingRegion && canManageMaster && (
            <form onSubmit={handleSaveRegion} className="premium-card p-5 space-y-3 border-blue-200 bg-blue-50/40">
              <div className="flex items-center justify-between">
                <div className="text-xs font-extrabold text-slate-900">
                  {editingRegion.id ? `Edit Regional Office (${editingRegion.code})` : 'Create Regional Office (RO)'}
                </div>
                <button
                  type="button"
                  onClick={() => setEditingRegion(null)}
                  className="text-slate-500 hover:text-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">RO Code *</label>
                  <input
                    required
                    value={editingRegion.code}
                    onChange={(e) => setEditingRegion({ ...editingRegion, code: e.target.value })}
                    placeholder="RO-WEST"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white uppercase"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">RO Name (English) *</label>
                  <input
                    required
                    value={editingRegion.name}
                    onChange={(e) => setEditingRegion({ ...editingRegion, name: e.target.value })}
                    placeholder="Mumbai West Regional Office"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">RO Name (Hindi)</label>
                  <input
                    value={editingRegion.nameHi}
                    onChange={(e) => setEditingRegion({ ...editingRegion, nameHi: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">State</label>
                  <input
                    value={editingRegion.state}
                    onChange={(e) => setEditingRegion({ ...editingRegion, state: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRegion(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMaster}
                  className="px-4 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold disabled:opacity-60"
                >
                  {savingMaster ? 'Saving...' : 'Save RO'}
                </button>
              </div>
            </form>
          )}

          {editingBranch && canManageMaster && (
            <form onSubmit={handleSaveBranch} className="premium-card p-5 space-y-3 border-emerald-200 bg-emerald-50/30">
              <div className="flex items-center justify-between">
                <div className="text-xs font-extrabold text-slate-900">
                  {editingBranch.id ? `Edit Branch (${editingBranch.code})` : 'Create Branch'}
                </div>
                <button
                  type="button"
                  onClick={() => setEditingBranch(null)}
                  className="text-slate-500 hover:text-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Branch Code *</label>
                  <input
                    required
                    value={editingBranch.code}
                    onChange={(e) => setEditingBranch({ ...editingBranch, code: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white uppercase"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Branch Name (English) *</label>
                  <input
                    required
                    value={editingBranch.name}
                    onChange={(e) => setEditingBranch({ ...editingBranch, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Branch Name (Hindi)</label>
                  <input
                    value={editingBranch.nameHi}
                    onChange={(e) => setEditingBranch({ ...editingBranch, nameHi: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Regional Office (RO) *</label>
                  <select
                    required
                    value={editingBranch.regionId}
                    onChange={(e) => setEditingBranch({ ...editingBranch, regionId: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="">Select RO</option>
                    {regions.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code} — {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Category</label>
                  <select
                    value={editingBranch.category}
                    onChange={(e) => setEditingBranch({ ...editingBranch, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="METRO">METRO</option>
                    <option value="URBAN">URBAN</option>
                    <option value="SEMI_URBAN">SEMI_URBAN</option>
                    <option value="RURAL">RURAL</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">City</label>
                  <input
                    value={editingBranch.city}
                    onChange={(e) => setEditingBranch({ ...editingBranch, city: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">State</label>
                  <input
                    value={editingBranch.state}
                    onChange={(e) => setEditingBranch({ ...editingBranch, state: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Pincode</label>
                  <input
                    value={editingBranch.pincode}
                    onChange={(e) => setEditingBranch({ ...editingBranch, pincode: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Address</label>
                  <input
                    value={editingBranch.address}
                    onChange={(e) => setEditingBranch({ ...editingBranch, address: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Latitude *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={editingBranch.latitude}
                    onChange={(e) => setEditingBranch({ ...editingBranch, latitude: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Longitude *</label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={editingBranch.longitude}
                    onChange={(e) => setEditingBranch({ ...editingBranch, longitude: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">IFSC Code</label>
                  <input
                    value={editingBranch.ifsc || ''}
                    onChange={(e) => setEditingBranch({ ...editingBranch, ifsc: e.target.value.toUpperCase() })}
                    placeholder="DTRK0007101"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white uppercase"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">MICR Code</label>
                  <input
                    value={editingBranch.micr || ''}
                    onChange={(e) => setEditingBranch({ ...editingBranch, micr: e.target.value })}
                    placeholder="462099101"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Banking Licence No.</label>
                  <input
                    value={editingBranch.licenceNumber || ''}
                    onChange={(e) => setEditingBranch({ ...editingBranch, licenceNumber: e.target.value })}
                    placeholder="RBI-LIC-..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Licence Issue Date</label>
                  <input
                    type="date"
                    value={editingBranch.licenceDate || ''}
                    onChange={(e) => setEditingBranch({ ...editingBranch, licenceDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Bank GSTIN</label>
                  <input
                    value={editingBranch.gstin || ''}
                    onChange={(e) => setEditingBranch({ ...editingBranch, gstin: e.target.value.toUpperCase() })}
                    placeholder="23AABCD..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white uppercase"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-5 pt-1 text-xs font-semibold text-slate-800">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingBranch.hasCurrencyChest)}
                    onChange={(e) => setEditingBranch({ ...editingBranch, hasCurrencyChest: e.target.checked })}
                  />
                  Currency Chest
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingBranch.hasLockers)}
                    onChange={(e) => setEditingBranch({ ...editingBranch, hasLockers: e.target.checked })}
                  />
                  Safe Deposit Lockers
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingBranch.hasOnSiteAtm)}
                    onChange={(e) => setEditingBranch({ ...editingBranch, hasOnSiteAtm: e.target.checked })}
                  />
                  On-Site ATM
                </label>
                {editingBranch.id && (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(editingBranch.isActive)}
                      onChange={(e) => setEditingBranch({ ...editingBranch, isActive: e.target.checked })}
                    />
                    Active Branch
                  </label>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBranch(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMaster}
                  className="px-4 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold disabled:opacity-60"
                >
                  {savingMaster ? 'Saving...' : 'Save Branch'}
                </button>
              </div>
            </form>
          )}

          {/* Regional Offices (ROs) Table */}
          <div className="premium-card overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                {lang === 'hi' ? 'क्षेत्रीय कार्यालय (Regional Offices / ROs)' : 'Regional Offices (ROs)'} ({regions.length})
              </span>
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 bg-slate-50">
                  <th className="py-2.5 px-4">RO Code</th>
                  <th className="py-2.5 px-4">RO Name</th>
                  <th className="py-2.5 px-4">State</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {regions.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 px-4 mono-code font-bold text-blue-800">{r.code}</td>
                    <td className="py-2.5 px-4 font-bold text-slate-900">
                      {lang === 'hi' && r.name_hi ? r.name_hi : r.name}
                      {r.name_hi && <div className="text-[11px] font-normal text-slate-500">{r.name_hi}</div>}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">{r.state || '—'}</td>
                    <td className="py-2.5 px-4 text-right">
                      {canManageMaster && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingRegion({
                              id: r.id,
                              code: r.code,
                              name: r.name,
                              nameHi: r.name_hi || '',
                              state: r.state || '',
                            })
                          }
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 text-xs font-bold hover:bg-blue-100"
                        >
                          <Pencil className="w-3 h-3" /> Edit RO
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {regions.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-slate-500">
                      No Regional Offices defined yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="premium-card overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50/70">
              <span className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                {lang === 'hi' ? 'शाखाएं (Branches)' : 'Branches'} ({branches.length})
              </span>
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Code & Name</th>
                  <th className="py-3 px-4">Region</th>
                  <th className="py-3 px-4">Coordinates</th>
                  <th className="py-3 px-4">Attributes</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {branches.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">
                        {b.code} — {lang === 'hi' && b.name_hi ? b.name_hi : b.name}
                      </div>
                      <div className="text-slate-500">{b.address || b.city || '—'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="mono-code text-[11px] font-bold text-slate-700">{b.region_code}</span>{' '}
                      <span>{b.region_name}</span>
                    </td>
                    <td className="py-3 px-4 mono-code">
                      {Number(b.latitude).toFixed(4)}, {Number(b.longitude).toFixed(4)}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 font-bold text-[10px]">
                          {b.category}
                        </span>
                        {b.attributes?.hasCurrencyChest && (
                          <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 font-semibold text-[10px]">
                            Currency Chest
                          </span>
                        )}
                        {(b.attributes?.hasLockers ?? b.attributes?.hasLocker) && (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold text-[10px]">
                            Lockers
                          </span>
                        )}
                        {(b.attributes?.hasOnSiteAtm ?? b.attributes?.hasAtm) && (
                          <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-800 border border-teal-200 font-semibold text-[10px]">
                            On-Site ATM
                          </span>
                        )}
                        {Object.entries(b.attributes || {})
                          .filter(
                            ([k, v]) =>
                              ![
                                'hasCurrencyChest',
                                'hasLockers',
                                'hasLocker',
                                'hasOnSiteAtm',
                                'hasAtm',
                              ].includes(k) &&
                              v !== false &&
                              v !== null &&
                              v !== undefined
                          )
                          .map(([k, v]) => (
                            <span
                              key={k}
                              className="px-2 py-0.5 rounded-full bg-slate-50 text-slate-600 border border-slate-200 text-[10px]"
                            >
                              {k}: {String(v)}
                            </span>
                          ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      {canManageMaster && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingBranch({
                              id: b.id,
                              code: b.code,
                              name: b.name,
                              nameHi: b.name_hi || '',
                              regionId: b.region_id,
                              address: b.address || '',
                              city: b.city || '',
                              state: b.state || '',
                              pincode: b.pincode || '',
                              latitude: String(b.latitude ?? ''),
                              longitude: String(b.longitude ?? ''),
                              category: b.category || 'URBAN',
                              hasCurrencyChest: Boolean(b.attributes?.hasCurrencyChest),
                              hasLockers: Boolean(b.attributes?.hasLockers ?? b.attributes?.hasLocker),
                              hasOnSiteAtm: Boolean(b.attributes?.hasOnSiteAtm ?? b.attributes?.hasAtm),
                              ifsc: b.attributes?.ifsc || '',
                              micr: b.attributes?.micr || '',
                              licenceNumber: b.attributes?.licenceNumber || '',
                              licenceDate: b.attributes?.licenceDate || '',
                              gstin: b.attributes?.gstin || '',
                              isActive: b.is_active !== false,
                              _rawAttributes: b.attributes || {},
                            })
                          }
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 text-xs font-bold hover:bg-blue-100"
                        >
                          <Pencil className="w-3 h-3" /> Edit Branch
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'DEVICES' && (
        <div className="premium-card overflow-hidden">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 bg-slate-50">
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Device & Fingerprint</th>
                <th className="py-3 px-4">Trust Status</th>
                <th className="py-3 px-4 text-right">Revoke</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {devices.map((d) => (
                <tr key={d.id}>
                  <td className="py-3 px-4 font-bold text-slate-900">
                    {d.employee_code} — {d.full_name}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-slate-400" /> {d.device_name} ({d.platform})
                    </div>
                    <div className="mono-code text-[11px] text-slate-500">{d.device_fingerprint}</div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                        d.is_revoked
                          ? 'bg-rose-100 text-rose-800'
                          : d.is_trusted
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {d.is_revoked ? 'REVOKED' : d.is_trusted ? 'TRUSTED' : 'UNVERIFIED'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {!d.is_revoked && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/auth/devices/${d.id}/revoke`, { method: 'POST' });
                          setMsg('Device revoked & sessions invalidated immediately.');
                          await loadData();
                        }}
                        className="px-3 py-1 rounded-lg border border-rose-200 text-rose-700 font-bold"
                      >
                        Revoke Device
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'SETTINGS' && (
        <form onSubmit={handleSubmitSettingsDraft} className="premium-card p-6 space-y-4">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              System Configuration (Active v{activeSettings?.version_number || 1}) — Maker-Checker Governed
            </h3>
            <p className="text-xs text-slate-500">
              Submitting changes creates a PENDING_APPROVAL version requiring HO Approver sign-off.
            </p>
            <label htmlFor="settings-json-editor" className="block text-xs font-bold text-slate-700 mt-1">
              Settings JSON Draft
            </label>
          </div>
          <textarea
            id="settings-json-editor"
            rows={12}
            value={settingsJson}
            onChange={(e) => setSettingsJson(e.target.value)}
            className="w-full p-3.5 rounded-xl border border-slate-200 mono-code text-xs bg-slate-50"
          />
          {isAdmin && (
            <div className="flex flex-wrap gap-3">
              <input
                aria-label="Settings change summary for HO Approver"
                type="text"
                value={settingsSummary}
                onChange={(e) => setSettingsSummary(e.target.value)}
                placeholder="Change summary for HO Approver..."
                className="flex-1 min-w-[240px] px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-blue-700 text-white text-xs font-bold"
              >
                Submit Settings Draft for Approval
              </button>
            </div>
          )}
        </form>
      )}

      {subTab === 'EXIT_EXPORTS' && (
        <div className="space-y-4">
          <div className="premium-card p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900">
              Bank Exit Export (Dual Authorization: DB Snapshot + Evidence Hashes + Audit Trail + Manifest)
            </h3>
            <div className="flex flex-wrap gap-3">
              <input
                type="text"
                value={exitReason}
                onChange={(e) => setExitReason(e.target.value)}
                placeholder="Exit export justification (e.g., audit inspection / archival handover)..."
                className="flex-1 min-w-[240px] px-3.5 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  setErr('');
                  try {
                    await apiFetch('/api/admin/exit-exports', {
                      method: 'POST',
                      body: JSON.stringify({ reason: exitReason || 'Full regulatory archive export' }),
                    });
                    setExitReason('');
                    setMsg('Exit export requested; awaiting second HO Approver authorization.');
                    await loadData();
                  } catch (e: any) {
                    setErr(e.message);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-bold"
              >
                Request Exit Export
              </button>
            </div>
          </div>

          <div className="premium-card overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Requester / Approver</th>
                  <th className="py-3 px-4">Status / Manifest</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {exitExports.map((ee) => (
                  <tr key={ee.id}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{ee.reason}</td>
                    <td className="py-3 px-4 text-slate-600">
                      Req: {ee.requested_by_name}
                      {ee.approved_by_name && ` • App: ${ee.approved_by_name}`}
                    </td>
                    <td className="py-3 px-4 mono-code text-[11px]">
                      <div>{ee.status}</div>
                      {ee.manifest_sha256 && <div>SHA256: {ee.manifest_sha256.slice(0, 18)}...</div>}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2">
                      {ee.status === 'PENDING_APPROVAL' && activeRole === 'HO_APPROVER' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/admin/exit-exports/${ee.id}/approve`, {
                              method: 'POST',
                              body: JSON.stringify({
                                decision: 'APPROVE',
                                comment: 'Dual-authorized exit bundle approved',
                              }),
                            });
                            setMsg('Exit export approved & manifest generated.');
                            await loadData();
                          }}
                          className="px-3 py-1 rounded-lg bg-emerald-700 text-white font-bold"
                        >
                          Approve & Build Package
                        </button>
                      )}
                      {ee.download_token && (
                        <a
                          href={`${API_BASE}/api/admin/exit-exports/download/${ee.download_token}`}
                          className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-slate-900 text-white font-bold"
                        >
                          <Download className="w-3.5 h-3.5" /> Download Package
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
