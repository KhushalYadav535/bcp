'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  Download,
  History,
  KeyRound,
  Plus,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  Upload,
  UserCheck,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, downloadAuthenticatedBlob } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';

export function SeatsManagementPanel() {
  const { activeRole, user } = usePortal();
  const [seats, setSeats] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [persons, setPersons] = useState<any[]>([]);
  const [vacantOnly, setVacantOnly] = useState(false);
  const [roleFilter, setRoleFilter] = useState('');
  const [search, setSearch] = useState('');

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(true);

  // One-screen transfer state
  const [showTransfer, setShowTransfer] = useState(false);
  const [transferPersonId, setTransferPersonId] = useState('');
  const [transferToSeatId, setTransferToSeatId] = useState('');
  const todayStr = new Date().toISOString().slice(0, 10);
  const [transferReason, setTransferReason] = useState('Routine staff transfer / rotation');
  const [transferValidFrom, setTransferValidFrom] = useState(todayStr);
  const [transferValidTo, setTransferValidTo] = useState('');
  const [vacateExisting, setVacateExisting] = useState(true);
  const [keepExistingSeats, setKeepExistingSeats] = useState(false);

  // Create person state
  const [showNewPerson, setShowNewPerson] = useState(false);
  const [npEmpCode, setNpEmpCode] = useState('');
  const [npName, setNpName] = useState('');
  const [npEmail, setNpEmail] = useState('');
  const [npPhone, setNpPhone] = useState('');
  const [npAllowMulti, setNpAllowMulti] = useState(false);
  const [npSeatId, setNpSeatId] = useState('');

  // CSV Person Upload
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState(
    'employee_code,full_name,email,phone,seat_code\nEMP-NEW01,Ravi Kumar,ravi.kumar@demobank.in,+91-9826990001,'
  );

  // Seat History drawer
  const [historyData, setHistoryData] = useState<{ seat: any; history: any[] } | null>(null);

  // Mobile Number Change w/ Dev OTP modal
  const [mobileModalPerson, setMobileModalPerson] = useState<any>(null);
  const [newPhoneInput, setNewPhoneInput] = useState('');
  const [mobChallengeId, setMobChallengeId] = useState('');
  const [mobOtpInput, setMobOtpInput] = useState('');
  const [mobDevHint, setMobDevHint] = useState('');
  const [mobReason, setMobReason] = useState('New SIM / Official mobile update');

  const canProvisionAll = ['SYSTEM_ADMIN', 'HO_SUPERVISOR', 'SUPER_ADMIN'].includes(activeRole);
  const canTransfer = ['SYSTEM_ADMIN', 'HO_SUPERVISOR', 'RO_CHECKER', 'SUPER_ADMIN'].includes(activeRole);
  const canManageSeatRow = (seat: any) =>
    canProvisionAll ||
    (activeRole === 'RO_CHECKER' && seat?.role === 'BRANCH_USER' && seat?.scope_type === 'BRANCH');
  const canTransferPerson = (p: any) =>
    canProvisionAll ||
    (canTransfer &&
      ((p.active_seats || []).length === 0 ||
        (p.active_seats || []).some((as: any) => as.role === 'BRANCH_USER')));

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: '200' });
      if (vacantOnly) qs.set('vacantOnly', 'true');
      if (roleFilter) qs.set('role', roleFilter);
      if (search.trim()) qs.set('q', search.trim());

      const [sRes, pRes] = await Promise.all([
        apiFetch<any>(`/api/seats?${qs.toString()}`),
        apiFetch<any>(`/api/seats/persons`),
      ]);
      setSeats(sRes.seats || []);
      setStats(sRes.stats || null);
      setPersons(pRes.persons || []);
    } catch (e: any) {
      setErr(e.message || 'Failed to load seats roster');
    } finally {
      setLoading(false);
    }
  }, [vacantOnly, roleFilter, search]);

  useEffect(() => {
    loadAll();
  }, [loadAll, activeRole]);

  const handleBulkGenerate = async () => {
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<any>('/api/seats/bulk-generate', { method: 'POST' });
      setMsg(`Auto-provisioned ${res.createdCount} functional seat(s) across Bank / RO / Branches.`);
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const validFromIso =
        transferValidFrom && transferValidFrom !== todayStr
          ? new Date(`${transferValidFrom}T00:00:00Z`).toISOString()
          : null;
      const validToIso = transferValidTo ? new Date(`${transferValidTo}T23:59:59Z`).toISOString() : null;
      const res = await apiFetch<any>('/api/seats/transfer', {
        method: 'POST',
        body: JSON.stringify({
          personId: transferPersonId,
          toSeatId: transferToSeatId,
          vacateTargetIfOccupied: vacateExisting,
          keepExistingSeats,
          validFrom: validFromIso,
          validTo: validToIso,
          reason: transferReason,
        }),
      });
      await loadAll();
      setMsg(
        `Transfer completed cleanly. Revoked active sessions & flagged offline wipe for ${res.revokedUserIds?.length || 1} person(s).`
      );
      setShowTransfer(false);
      setTransferValidFrom(todayStr);
      setTransferValidTo('');
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleVacateSeat = async (seat: any) => {
    setErr('');
    setMsg('');
    try {
      await apiFetch(`/api/seats/${seat.id}/vacate`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Marked vacant by supervisor' }),
      });
      setMsg(`Seat ${seat.seat_code} marked VACANT. Previous holder sessions revoked.`);
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleCreatePerson = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      await apiFetch('/api/seats/persons', {
        method: 'POST',
        body: JSON.stringify({
          employeeCode: npEmpCode,
          fullName: npName,
          email: npEmail,
          phone: npPhone,
          allowMultiSeat: npAllowMulti,
          seatId: npSeatId || undefined,
        }),
      });
      setMsg(`Person ${npEmpCode} created${npSeatId ? ' & assigned to seat' : ''}.`);
      setShowNewPerson(false);
      setNpEmpCode('');
      setNpName('');
      setNpEmail('');
      setNpPhone('');
      setNpSeatId('');
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const handleCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch<any>('/api/seats/persons/import-csv', {
        method: 'POST',
        body: JSON.stringify({ csvText }),
      });
      setMsg(
        `CSV Import: Created ${res.createdCount} person(s), Assigned ${res.assignedCount} seat(s), Errors: ${res.errorCount}.`
      );
      setShowCsvModal(false);
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const openHistory = async (seatId: string) => {
    try {
      const res = await apiFetch<any>(`/api/seats/${seatId}/history`);
      setHistoryData(res);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const requestMobileOtp = async () => {
    if (!mobileModalPerson) return;
    if (mobReason.trim().length < 3) {
      setErr('Mandatory reason (at least 3 characters) is required for mobile number change.');
      return;
    }
    setErr('');
    try {
      const res = await apiFetch<any>('/api/auth/mobile-change/request', {
        method: 'POST',
        body: JSON.stringify({
          targetUserId: mobileModalPerson.id,
          newPhone: newPhoneInput,
          reason: mobReason.trim(),
        }),
      });
      setMobChallengeId(res.challengeId);
      setMobDevHint(res.devOtpHint || '');
      if (res.devOtpHint) setMobOtpInput(res.devOtpHint);
    } catch (e: any) {
      setErr(e.message);
    }
  };

  const confirmMobileOtp = async () => {
    setErr('');
    try {
      await apiFetch('/api/auth/mobile-change/confirm', {
        method: 'POST',
        body: JSON.stringify({ challengeId: mobChallengeId, otp: mobOtpInput }),
      });
      setMsg(`Mobile number updated for ${mobileModalPerson?.full_name} & logged in audit trail.`);
      setMobileModalPerson(null);
      setMobChallengeId('');
      setMobOtpInput('');
      setMobDevHint('');
      await loadAll();
    } catch (e: any) {
      setErr(e.message);
    }
  };

  return (
    <div className="space-y-5">
      {msg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
          {msg}
        </div>
      )}
      {err && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-semibold">
          {err}
        </div>
      )}

      {activeRole === 'RO_CHECKER' && (
        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-semibold">
          RO Regional Scope: Transfer & Vacate actions are limited strictly to Branch Officer (`BRANCH_USER`) seats within your region. RO & Auditor seats remain read-only.
        </div>
      )}

      {/* KPIs + Vacancy Alert Banner */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="premium-card p-4">
            <div className="text-[11px] font-bold uppercase text-slate-500">Total Functional Seats</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              {stats.total_seats?.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="premium-card p-4">
            <div className="text-[11px] font-bold uppercase text-emerald-600">Occupied Seats</div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1">
              {stats.occupied_seats?.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="premium-card p-4">
            <div className="text-[11px] font-bold uppercase text-amber-600">Vacant Seats</div>
            <div className="text-2xl font-extrabold text-amber-700 mt-1">
              {stats.vacant_seats?.toLocaleString('en-IN')}
            </div>
          </div>
          <div className="premium-card p-4">
            <div className="text-[11px] font-bold uppercase text-rose-600">Vacant Branch Officer Seats</div>
            <div className="text-2xl font-extrabold text-rose-700 mt-1">
              {stats.vacant_branch_seats?.toLocaleString('en-IN')}
            </div>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="premium-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search seat code, branch, or officer..."
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white w-60"
          />
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white"
          >
            <option value="">All Roles</option>
            <option value="BRANCH_USER">BRANCH_USER</option>
            <option value="RO_CHECKER">RO_CHECKER</option>
            <option value="AUDITOR">AUDITOR</option>
            <option value="HO_SUPERVISOR">HO_SUPERVISOR</option>
            <option value="HO_APPROVER">HO_APPROVER</option>
            <option value="HO_VIEWER">HO_VIEWER</option>
            <option value="SYSTEM_ADMIN">SYSTEM_ADMIN</option>
          </select>
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white cursor-pointer font-semibold">
            <input
              type="checkbox"
              checked={vacantOnly}
              onChange={(e) => setVacantOnly(e.target.checked)}
            />
            Vacant Only
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => downloadAuthenticatedBlob('/api/reports/exports/seats.xlsx', 'seats-roster.xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-bold text-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> Export Seats (.xlsx)
          </button>
          {canTransfer && (
            <button
              type="button"
              onClick={() => setShowTransfer(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" /> One-Screen Transfer
            </button>
          )}
          {canProvisionAll && (
            <>
              <button
                type="button"
                onClick={handleBulkGenerate}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 font-bold"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Auto-Provision Seats
              </button>
              <button
                type="button"
                onClick={() => setShowNewPerson(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
              >
                <Plus className="w-3.5 h-3.5" /> New Person
              </button>
              <button
                type="button"
                onClick={() => setShowCsvModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-bold text-slate-700"
              >
                <Upload className="w-3.5 h-3.5" /> CSV Upload Persons
              </button>
            </>
          )}
        </div>
      </div>

      {/* Seats Master Table */}
      <div className="premium-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase text-slate-600">
                <th className="py-3 px-4">Seat Code & Title</th>
                <th className="py-3 px-4">Role / Scope</th>
                <th className="py-3 px-4">Current Occupant</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">Loading seats...</td>
                </tr>
              ) : seats.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">No seats match filters.</td>
                </tr>
              ) : (
                seats.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="mono-code font-bold text-blue-800">{s.seat_code}</div>
                      <div className="text-slate-700 font-semibold">{s.title}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-bold text-[10px]">
                        {s.role}
                      </span>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {s.branch_code ? `${s.branch_code} • ${s.branch_name}` : s.region_name || 'Bank-Wide'}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      {s.holder_name ? (
                        <div>
                          <div className="font-bold text-slate-900">
                            {s.holder_name} ({s.holder_emp_code})
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {s.holder_phone || s.holder_email}
                          </div>
                        </div>
                      ) : (
                        <span className="text-amber-700 font-bold">VACANT — No Active Holder</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4">
                      {s.active_holding_id ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                          OCCUPIED
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                          VACANT
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openHistory(s.id)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold inline-flex items-center gap-1"
                      >
                        <History className="w-3 h-3" /> History
                      </button>
                      {canTransfer && canManageSeatRow(s) && s.active_holding_id && (
                        <button
                          type="button"
                          onClick={() => handleVacateSeat(s)}
                          className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 font-semibold inline-flex items-center gap-1"
                        >
                          <UserMinus className="w-3 h-3" /> Vacate
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Persons Directory (for Mobile Update w/ Dev OTP) */}
      <div className="premium-card p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-700" />
            Persons Directory ({persons.length})
          </h3>
          <span className="text-[11px] text-slate-500">
            Mobile numbers unique per active tenant • Changes require OTP & audit
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {persons.map((p) => (
            <div key={p.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">{p.full_name}</span>
                <span className="mono-code text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                  {p.employee_code}
                </span>
              </div>
              <div className="text-[11px] text-slate-600">
                {p.email} • <strong>{p.phone || 'No mobile'}</strong>
              </div>
              <div className="flex flex-wrap gap-1">
                {(p.active_seats || []).length === 0 ? (
                  <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-bold">
                    Unseated / Relieved
                  </span>
                ) : (
                  (p.active_seats || []).map((as: any) => (
                    <span key={as.holdingId} className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 text-[10px] font-bold">
                      {as.seatCode}
                    </span>
                  ))
                )}
              </div>
              <div className="flex gap-2 pt-1">
                {canProvisionAll && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileModalPerson(p);
                      setNewPhoneInput(p.phone || '');
                      setMobReason('New SIM / Official mobile update');
                      setMobChallengeId('');
                      setMobOtpInput('');
                      setMobDevHint('');
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Smartphone className="w-3 h-3" /> Change Mobile (OTP)
                  </button>
                )}
                {canTransfer && canTransferPerson(p) && (
                  <button
                    type="button"
                    onClick={() => {
                      setTransferPersonId(p.id);
                      setShowTransfer(true);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-blue-700 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <ArrowRightLeft className="w-3 h-3" /> Transfer
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* One-Screen Transfer Modal */}
      {showTransfer && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleTransferSubmit} className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <ArrowRightLeft className="w-4 h-4 text-blue-700" /> One-Screen Officer Transfer
              </h3>
              <button type="button" onClick={() => setShowTransfer(false)} className="p-1 rounded hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
              Transferring immediately closes previous seat holding, revokes active JWT sessions, and marks mobile SQLite cache for wipe upon sync/login.
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Select Person</label>
                <select
                  required
                  value={transferPersonId}
                  onChange={(e) => setTransferPersonId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                >
                  <option value="">-- Choose Person --</option>
                  {(activeRole === 'RO_CHECKER'
                    ? persons.filter(
                        (p) =>
                          (p.active_seats || []).length === 0 ||
                          (p.active_seats || []).some((as: any) => as.role === 'BRANCH_USER')
                      )
                    : persons
                  ).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.employee_code}) — {(p.active_seats || [])[0]?.seatCode || 'UNSEATED'}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Target Seat</label>
                <select
                  required
                  value={transferToSeatId}
                  onChange={(e) => setTransferToSeatId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                >
                  <option value="">-- Choose Target Seat --</option>
                  {seats.filter(canManageSeatRow).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.seat_code} ({s.role}) {s.holder_name ? `[Occupied by ${s.holder_name}]` : '[VACANT]'}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Effective Date (From)</label>
                  <input
                    type="date"
                    required
                    value={transferValidFrom}
                    onChange={(e) => setTransferValidFrom(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Today = active immediately; future date schedules activation while revoking old seat now.
                  </p>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">End Date (Optional • Temporary Relief)</label>
                  <input
                    type="date"
                    min={transferValidFrom || todayStr}
                    value={transferValidTo}
                    onChange={(e) => setTransferValidTo(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Transfer Reason / Office Order</label>
                <input
                  required
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input type="checkbox" checked={vacateExisting} onChange={(e) => setVacateExisting(e.target.checked)} />
                Relieve existing occupant on target seat automatically (if occupied)
              </label>
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                <input type="checkbox" checked={keepExistingSeats} onChange={(e) => setKeepExistingSeats(e.target.checked)} />
                Keep person's current seat as well (requires Multi-Seat permission)
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowTransfer(false)} className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold">
                Execute Transfer & Revoke Old Sessions
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Person Modal */}
      {showNewPerson && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleCreatePerson} className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <h3 className="text-sm font-extrabold text-slate-900">Onboard New Person (Unique Active Mobile)</h3>
            <input required value={npEmpCode} onChange={(e) => setNpEmpCode(e.target.value)} placeholder="Employee Code (e.g. EMP-BR7005)" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
            <input required value={npName} onChange={(e) => setNpName(e.target.value)} placeholder="Full Name" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
            <input required type="email" value={npEmail} onChange={(e) => setNpEmail(e.target.value)} placeholder="Official Email" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
            <input required value={npPhone} onChange={(e) => setNpPhone(e.target.value)} placeholder="Unique 10-digit Mobile (+91-...)" className="w-full px-3 py-2 rounded-xl border border-slate-200" />
            <select value={npSeatId} onChange={(e) => setNpSeatId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200">
              <option value="">(Optional) Assign to Vacant Seat...</option>
              {seats.filter((s) => !s.active_holding_id).map((s) => (
                <option key={s.id} value={s.id}>{s.seat_code} — {s.title}</option>
              ))}
            </select>
            <label className="flex items-center gap-2 font-semibold">
              <input type="checkbox" checked={npAllowMulti} onChange={(e) => setNpAllowMulti(e.target.checked)} />
              Allow Dual/Multi-Seat (e.g., Relief Officer / Audit + Branch)
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewPerson(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold">Save Person</button>
            </div>
          </form>
        </div>
      )}

      {/* CSV Upload Persons Modal */}
      {showCsvModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleCsvImport} className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full p-5 space-y-3 text-xs">
            <h3 className="text-sm font-extrabold text-slate-900">Bulk CSV Upload Persons</h3>
            <textarea value={csvText} onChange={(e) => setCsvText(e.target.value)} rows={6} className="w-full px-3 py-2 rounded-xl border border-slate-200 mono-code" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowCsvModal(false)} className="px-4 py-2 rounded-xl border border-slate-200">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-blue-700 text-white font-bold">Import Persons CSV</button>
            </div>
          </form>
        </div>
      )}

      {/* Seat Holding History Modal */}
      {historyData && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-xl w-full p-5 space-y-3 text-xs max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                Immutable Seat History — {historyData.seat?.seat_code}
              </h3>
              <button type="button" onClick={() => setHistoryData(null)} className="p-1 rounded hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            {(historyData.history || []).map((h) => (
              <div key={h.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1">
                <div className="flex justify-between font-bold text-slate-900">
                  <span>{h.full_name} ({h.employee_code})</span>
                  <span className={h.is_active ? 'text-emerald-700' : 'text-slate-500'}>
                    {h.is_active ? 'ACTIVE' : 'CLOSED'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600">
                  From: {new Date(h.valid_from).toLocaleString()} • To: {h.valid_to ? new Date(h.valid_to).toLocaleString() : 'Present'}
                </div>
                <div className="text-[11px] text-slate-500">Reason: {h.reason}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mobile Change w/ Dev OTP Modal */}
      {mobileModalPerson && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">
                Verify Mobile Change — {mobileModalPerson.full_name}
              </h3>
              <button type="button" onClick={() => setMobileModalPerson(null)} className="p-1 rounded hover:bg-slate-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">New Mobile Number</label>
              <input
                value={newPhoneInput}
                onChange={(e) => setNewPhoneInput(e.target.value)}
                placeholder="New mobile number (+91-...)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Reason for Change *</label>
              <input
                required
                minLength={3}
                disabled={Boolean(mobChallengeId)}
                value={mobReason}
                onChange={(e) => setMobReason(e.target.value)}
                placeholder="e.g. New SIM issued / Lost device / HR update"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-50"
              />
            </div>
            {!mobChallengeId ? (
              <button
                type="button"
                disabled={mobReason.trim().length < 3 || newPhoneInput.trim().length < 8}
                onClick={requestMobileOtp}
                className="w-full py-2.5 rounded-xl bg-blue-700 text-white font-bold disabled:opacity-40"
              >
                Send Verification OTP
              </button>
            ) : (
              <div className="space-y-2">
                {mobDevHint && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-bold">
                    Dev OTP: <span className="mono-code">{mobDevHint}</span>
                  </div>
                )}
                <input
                  value={mobOtpInput}
                  onChange={(e) => setMobOtpInput(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 mono-code"
                />
                <button type="button" onClick={confirmMobileOtp} className="w-full py-2.5 rounded-xl bg-emerald-700 text-white font-bold">
                  Confirm & Update Mobile
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
