'use client';

import React, { useState } from 'react';
import {
  LayoutDashboard,
  ClipboardList,
  CheckSquare,
  Building2,
  ShieldCheck,
  Sliders,
  UserCheck,
  FileBarChart,
  Users,
  Bell,
  Wifi,
  WifiOff,
  RefreshCw,
  LogOut,
  Globe,
  Menu,
  X,
  Layers,
} from 'lucide-react';
import { usePortal } from '@/context/PortalContext';
import { ROLE_LABELS, t } from '@/lib/i18n';

export type NavTab =
  | 'tenants'
  | 'dashboard'
  | 'register'
  | 'ro_queue'
  | 'ho_supervision'
  | 'approvals'
  | 'parameters'
  | 'auditor'
  | 'reports'
  | 'admin'
  | 'notifications';

export function AppShell({
  activeTab,
  onSelectTab,
  children,
}: {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  children: React.ReactNode;
}) {
  const {
    user,
    roles,
    activeRole,
    activeSeat,
    activeSeatId,
    activeTenant,
    tenants,
    auditorBranches,
    setActiveTenant,
    switchRole,
    switchSeat,
    lang,
    setLang,
    isOnline,
    simulatedOffline,
    setSimulatedOffline,
    offlineQueue,
    syncOfflineQueue,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    logout,
    loggingOut,
  } = usePortal();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifDrawer, setNotifDrawer] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const isSuperAdminWithTenant = activeRole === 'SUPER_ADMIN' && Boolean(activeTenant);

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    rolesAllowed?: string[];
  }> = [
    {
      id: 'tenants',
      label: t(lang, 'navTenants'),
      icon: Layers,
      rolesAllowed: ['SUPER_ADMIN'],
    },
    {
      id: 'dashboard',
      label: t(lang, 'navDashboard'),
      icon: LayoutDashboard,
      rolesAllowed: isSuperAdminWithTenant ? undefined : ['BRANCH_USER', 'RO_CHECKER', 'HO_SUPERVISOR', 'HO_APPROVER', 'HO_VIEWER', 'AUDITOR', 'SYSTEM_ADMIN'],
    },
    {
      id: 'register',
      label: t(lang, 'navRegister'),
      icon: ClipboardList,
      rolesAllowed: isSuperAdminWithTenant ? undefined : ['BRANCH_USER', 'RO_CHECKER', 'HO_SUPERVISOR', 'HO_APPROVER', 'HO_VIEWER', 'AUDITOR', 'SYSTEM_ADMIN'],
    },
    {
      id: 'ro_queue',
      label: t(lang, 'navRoQueue'),
      icon: CheckSquare,
      rolesAllowed: isSuperAdminWithTenant ? ['RO_CHECKER', 'SYSTEM_ADMIN', 'SUPER_ADMIN'] : ['RO_CHECKER', 'SYSTEM_ADMIN'],
    },
    {
      id: 'ho_supervision',
      label: t(lang, 'navHoSupervision'),
      icon: Building2,
      rolesAllowed: isSuperAdminWithTenant ? ['HO_SUPERVISOR', 'HO_VIEWER', 'SYSTEM_ADMIN', 'SUPER_ADMIN'] : ['HO_SUPERVISOR', 'HO_VIEWER', 'SYSTEM_ADMIN'],
    },
    {
      id: 'approvals',
      label: t(lang, 'navApprovals'),
      icon: ShieldCheck,
      rolesAllowed: isSuperAdminWithTenant ? ['HO_APPROVER', 'SYSTEM_ADMIN', 'SUPER_ADMIN'] : ['HO_APPROVER', 'SYSTEM_ADMIN'],
    },
    {
      id: 'parameters',
      label: t(lang, 'navParameters'),
      icon: Sliders,
      rolesAllowed: isSuperAdminWithTenant ? ['HO_SUPERVISOR', 'HO_APPROVER', 'HO_VIEWER', 'SYSTEM_ADMIN', 'SUPER_ADMIN'] : ['HO_SUPERVISOR', 'HO_APPROVER', 'HO_VIEWER', 'SYSTEM_ADMIN'],
    },
    {
      id: 'auditor',
      label: t(lang, 'navAuditor'),
      icon: UserCheck,
      rolesAllowed: isSuperAdminWithTenant ? ['AUDITOR', 'HO_SUPERVISOR', 'HO_VIEWER', 'BRANCH_USER', 'RO_CHECKER', 'SYSTEM_ADMIN', 'SUPER_ADMIN'] : ['AUDITOR', 'HO_SUPERVISOR', 'HO_VIEWER', 'BRANCH_USER', 'RO_CHECKER', 'SYSTEM_ADMIN'],
    },
    {
      id: 'reports',
      label: t(lang, 'navReports'),
      icon: FileBarChart,
      rolesAllowed: isSuperAdminWithTenant ? undefined : ['BRANCH_USER', 'RO_CHECKER', 'HO_SUPERVISOR', 'HO_APPROVER', 'HO_VIEWER', 'AUDITOR', 'SYSTEM_ADMIN'],
    },
    {
      id: 'admin',
      label:
        activeRole === 'RO_CHECKER'
          ? lang === 'hi'
            ? 'सीट व ट्रांसफर'
            : 'Seats & Transfers'
          : t(lang, 'navAdmin'),
      icon: Users,
      rolesAllowed: isSuperAdminWithTenant
        ? ['SYSTEM_ADMIN', 'HO_SUPERVISOR', 'HO_APPROVER', 'HO_VIEWER', 'RO_CHECKER', 'SUPER_ADMIN']
        : ['SYSTEM_ADMIN', 'HO_SUPERVISOR', 'HO_APPROVER', 'HO_VIEWER', 'RO_CHECKER'],
    },
    { id: 'notifications', label: t(lang, 'navNotifications'), icon: Bell },
  ];

  const visibleNav = navItems.filter(
    (item) => !item.rolesAllowed || item.rolesAllowed.includes(activeRole)
  );

  const handleSyncClick = async () => {
    setSyncing(true);
    try {
      await syncOfflineQueue();
    } finally {
      setSyncing(false);
    }
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsRead();
  };

  const activeAssignments = roles.filter((r) => r.role === activeRole);
  const activeScope = activeAssignments[0];
  const uniqueRolesForSelect = Array.from(
    roles.reduce((map, r) => {
      const list = map.get(r.role) || [];
      list.push(r);
      map.set(r.role, list);
      return map;
    }, new Map<string, typeof roles>())
  );
  const scopeSummaryText = (() => {
    if (activeAssignments.length === 0) return '';
    if (activeRole === 'AUDITOR' && auditorBranches.length > 0) {
      return auditorBranches.map((b) => `${b.code} (${b.name})`).join(', ');
    }
    const branchNames = Array.from(
      new Set(activeAssignments.map((a) => a.branch_name).filter(Boolean))
    );
    if (branchNames.length > 0) return branchNames.join(', ');
    const regionNames = Array.from(
      new Set(activeAssignments.map((a) => a.region_name).filter(Boolean))
    );
    if (regionNames.length > 0) return regionNames.join(', ');
    return activeScope?.scope_type === 'PLATFORM'
      ? t(lang, 'allTenantsPlatform')
      : t(lang, 'bankWideScope');
  })();

  return (
    <div className="min-h-screen flex bg-[#F7F9FC] text-slate-900">
      {/* Left Navigation Sidebar */}
      <aside
        aria-label="Primary Navigation"
        className={`fixed inset-y-0 left-0 z-40 w-68 bg-white border-r border-slate-200 flex flex-col transition-transform lg:translate-x-0 lg:static ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-800 to-indigo-700 text-white flex items-center justify-center shadow-sm">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-slate-900 leading-tight">
                {t(lang, 'portalTitle')}
              </div>
              <div className="text-[11px] font-medium text-slate-500">Branch Governance</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1 rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Close navigation menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Active Seat & Role Switcher */}
        <div className="p-4 border-b border-slate-100 bg-slate-50/70 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {lang === 'hi' ? 'सक्रिय सीट व भूमिका' : 'Active Seat & Role'}
            </span>
            {activeSeat?.seat_code && (
              <span className="mono-code text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">
                {activeSeat.seat_code}
              </span>
            )}
          </div>
          <select
            aria-label="Active Seat & Role Switcher"
            value={activeSeatId || activeRole}
            onChange={(e) => {
              const chosenId = e.target.value;
              const bySeat = roles.find((r) => (r.seat_id || r.id) === chosenId);
              if (bySeat) {
                switchSeat(chosenId);
                onSelectTab(bySeat.role === 'SUPER_ADMIN' ? 'tenants' : 'dashboard');
              } else {
                switchRole(chosenId);
                onSelectTab(chosenId === 'SUPER_ADMIN' ? 'tenants' : 'dashboard');
              }
            }}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800"
          >
            {roles.map((r) => {
              const seatVal = r.seat_id || r.id || r.role;
              const scopeTag =
                r.branch_code || r.region_code || (r.scope_type === 'PLATFORM' ? 'PLATFORM' : 'BANK');
              const roleTitle = lang === 'hi' ? ROLE_LABELS[r.role]?.hi : ROLE_LABELS[r.role]?.en;
              return (
                <option key={seatVal} value={seatVal}>
                  {roleTitle || r.role} • {r.seat_code || scopeTag}
                </option>
              );
            })}
          </select>

          {activeRole === 'SUPER_ADMIN' ? (
            <div className="space-y-1 pt-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {t(lang, 'activeTenantLabel')}
              </div>
              <select
                aria-label="Active Tenant Switcher"
                value={activeTenant?.id || ''}
                onChange={(e) => {
                  const chosen = tenants.find((tn) => tn.id === e.target.value) || null;
                  setActiveTenant(chosen);
                  onSelectTab(chosen ? 'dashboard' : 'tenants');
                }}
                className="w-full px-3 py-2 rounded-xl border border-indigo-200 bg-white text-xs font-bold text-indigo-900"
              >
                <option value="">{t(lang, 'allTenantsPlatform')}</option>
                {tenants.map((tn) => (
                  <option key={tn.id} value={tn.id}>
                    {tn.code} — {lang === 'hi' && tn.name_hi ? tn.name_hi : tn.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            activeTenant && (
              <div className="text-[11px] text-slate-600 flex items-center justify-between pt-0.5">
                <span>
                  Tenant: <strong className="text-slate-900 mono-code">{activeTenant.code}</strong>
                </span>
              </div>
            )
          )}

          {activeScope && (
            <div className="text-[11px] text-slate-600 flex items-center justify-between">
              <span>
                {t(lang, 'scopeLabel')}:{' '}
                <strong className="text-slate-800">{scopeSummaryText}</strong>
              </span>
            </div>
          )}
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition ${
                  active
                    ? 'bg-blue-50 text-blue-800 border border-blue-200/80 shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-700' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
                {item.id === 'notifications' && unreadCount > 0 && (
                  <span className="ml-auto px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 bg-white space-y-2">
          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">
                {lang === 'hi' && user?.fullNameHi ? user.fullNameHi : user?.fullName}
              </div>
              <div className="text-[11px] mono-code text-slate-500 truncate">{user?.employeeCode}</div>
            </div>
            <button
              type="button"
              disabled={loggingOut}
              onClick={logout}
              className="p-2 rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition disabled:opacity-50"
              title={loggingOut ? 'Signing out...' : t(lang, 'signOut')}
              aria-label={t(lang, 'signOut')}
            >
              {loggingOut ? (
                <RefreshCw className="w-4 h-4 animate-spin text-rose-700" />
              ) : (
                <LogOut className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Command Header */}
        <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-slate-200 px-4 sm:px-7 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <div className="text-sm font-bold text-slate-900">
                {visibleNav.find((n) => n.id === activeTab)?.label}
              </div>
              <div className="text-[11px] text-slate-500 hidden sm:block">
                {t(lang, 'portalSubtitle')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap justify-end">
            {/* Offline Mode Simulator / Status Pill */}
            <button
              type="button"
              onClick={() => setSimulatedOffline(!simulatedOffline)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                isOnline
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
              }`}
              title="Toggle simulated offline mode to test IndexedDB queue"
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span>{isOnline ? t(lang, 'online') : t(lang, 'offline')}</span>
            </button>

            {/* Offline Queue Sync Pill */}
            {offlineQueue.length > 0 && (
              <button
                type="button"
                disabled={!isOnline || syncing}
                onClick={handleSyncClick}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {t(lang, 'pendingSync')}: {offlineQueue.length}
              </button>
            )}

            {/* Language Switcher EN / HI */}
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
              aria-label={`${lang === 'en' ? 'EN | हिंदी' : 'हिंदी | EN'} — Switch language`}
            >
              <Globe className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
              {lang === 'en' ? 'EN | हिंदी' : 'हिंदी | EN'}
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifDrawer(!notifDrawer)}
                className="relative p-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                <span className="sr-only">
                  {t(lang, 'recentAlerts')} ({unreadCount} {t(lang, 'unreadLabel')})
                </span>
                {unreadCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-700 text-white text-[10px] font-bold flex items-center justify-center"
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifDrawer && (
                <div
                  role="region"
                  aria-label={t(lang, 'recentAlerts')}
                  className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl border border-slate-200 shadow-xl p-4 z-50"
                >
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-900">
                      {t(lang, 'recentAlerts')} ({unreadCount} {t(lang, 'unreadLabel')} • {notifications.length} {t(lang, 'totalLabel')})
                    </span>
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-xs font-semibold text-blue-700 hover:underline"
                    >
                      {t(lang, 'markAllRead')}
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 mt-1">
                    {notifications.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-600">{t(lang, 'noAlerts')}</div>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <div key={n.id} className="py-2.5 text-xs space-y-1">
                          <div className="font-bold text-slate-900 flex items-center justify-between gap-2">
                            <span>{lang === 'hi' && n.title_hi ? n.title_hi : n.title}</span>
                            {!n.is_read && (
                              <button
                                type="button"
                                onClick={() => markNotificationRead(n.id)}
                                className="text-[10px] font-bold text-blue-700 hover:underline shrink-0"
                              >
                                {t(lang, 'markRead')}
                              </button>
                            )}
                          </div>
                          <div className="text-slate-600">
                            {lang === 'hi' && n.message_hi ? n.message_hi : n.message}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main id="main-content" className="flex-1 p-4 sm:p-7 max-w-[1440px] w-full mx-auto">
          {activeRole === 'SUPER_ADMIN' && activeTenant && activeTab !== 'tenants' && (
            <div className="mb-4 px-4 py-2.5 rounded-xl bg-indigo-50 border border-indigo-200 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-indigo-950 flex items-center gap-2">
                <Layers className="w-4 h-4 text-indigo-700" />
                <span>
                  {t(lang, 'activeTenantLabel')}:{' '}
                  <span className="mono-code bg-white px-2 py-0.5 rounded border border-indigo-200">
                    {activeTenant.code}
                  </span>{' '}
                  — {lang === 'hi' && activeTenant.name_hi ? activeTenant.name_hi : activeTenant.name}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveTenant(null);
                  onSelectTab('tenants');
                }}
                className="text-xs font-bold text-indigo-700 hover:underline"
              >
                {t(lang, 'backToTenantsHub')}
              </button>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
