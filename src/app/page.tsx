'use client';

import React, { useState } from 'react';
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

export default function HomePage() {
  const { user, loadingAuth } = usePortal();
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');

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

  return (
    <AppShell activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'dashboard' && <DashboardView onNavigate={setActiveTab} />}
      {activeTab === 'register' && <RegisterView />}
      {activeTab === 'ro_queue' && <RoQueueView />}
      {activeTab === 'ho_supervision' && <HoSupervisionView />}
      {activeTab === 'approvals' && <ApprovalsView />}
      {activeTab === 'parameters' && <ParametersView />}
      {activeTab === 'auditor' && <AuditorView />}
      {activeTab === 'reports' && <ReportsView />}
      {activeTab === 'admin' && <AdminAuditView />}
      {activeTab === 'notifications' && <NotificationsView />}
    </AppShell>
  );
}
