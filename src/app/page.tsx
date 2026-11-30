'use client';

import React, { useEffect, useState } from 'react';
import { usePortal } from '@/context/PortalContext';
import { AuthScreen } from '@/components/AuthScreen';
import { AppShell, NavTab } from '@/components/AppShell';
import { DashboardView } from '@/components/views/DashboardView';
import { RegisterView } from '@/components/views/RegisterView';
import { RoQueueView } from '@/components/views/RoQueueView';
import { HoSupervisionView } from '@/components/views/HoSupervisionView';
import { ApprovalsView } from '@/components/views/ApprovalsView';
import { ParametersView } from '@/components/views/ParametersView';
import { AuditorView } from '@/components/views/AuditorView';
import { ReportsView } from '@/components/views/ReportsView';
import { AdminAuditView } from '@/components/views/AdminAuditView';
import { NotificationsView } from '@/components/views/NotificationsView';

const TAB_ALLOWED_ROLES: Partial<Record<NavTab, string[]>> = {
  ro_queue: ['RO_CHECKER', 'HO_SUPERVISOR', 'SYSTEM_ADMIN'],
  ho_supervision: ['HO_SUPERVISOR', 'HO_VIEWER', 'SYSTEM_ADMIN'],
  approvals: ['HO_APPROVER', 'HO_SUPERVISOR', 'SYSTEM_ADMIN'],
  parameters: ['HO_SUPERVISOR', 'HO_APPROVER', 'HO_VIEWER', 'SYSTEM_ADMIN'],
  auditor: ['AUDITOR', 'HO_SUPERVISOR', 'HO_VIEWER', 'BRANCH_USER', 'RO_CHECKER', 'SYSTEM_ADMIN'],
  admin: ['SYSTEM_ADMIN', 'HO_SUPERVISOR', 'HO_APPROVER', 'HO_VIEWER'],
};

export default function HomePage() {
  const { user, activeRole, loadingAuth } = usePortal();
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');

  useEffect(() => {
    setActiveTab('dashboard');
  }, [user?.id, activeRole]);

  if (loadingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9FC]">
        <div className="premium-card px-8 py-6 text-sm font-bold text-slate-700 animate-pulse">
          Initializing Branch Compliance Portal...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const allowedRolesForTab = TAB_ALLOWED_ROLES[activeTab];
  const effectiveTab: NavTab =
    allowedRolesForTab && !allowedRolesForTab.includes(activeRole) ? 'dashboard' : activeTab;

  return (
    <AppShell activeTab={effectiveTab} onSelectTab={setActiveTab}>
      {effectiveTab === 'dashboard' && <DashboardView onNavigate={setActiveTab} />}
      {effectiveTab === 'register' && <RegisterView />}
      {effectiveTab === 'ro_queue' && <RoQueueView />}
      {effectiveTab === 'ho_supervision' && <HoSupervisionView />}
      {effectiveTab === 'approvals' && <ApprovalsView />}
      {effectiveTab === 'parameters' && <ParametersView />}
      {effectiveTab === 'auditor' && <AuditorView />}
      {effectiveTab === 'reports' && <ReportsView />}
      {effectiveTab === 'admin' && <AdminAuditView />}
      {effectiveTab === 'notifications' && <NotificationsView />}
    </AppShell>
  );
}
