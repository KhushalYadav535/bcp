'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, uploadEvidenceResumable } from '@/lib/api';
import { Lang } from '@/lib/i18n';
import {
  getOfflineQueue,
  OfflineQueueItem,
  removeOfflineQueueItem,
  saveOfflineQueueItem,
} from '@/lib/offlineStore';

export interface UserRoleInfo {
  id?: string;
  seat_id?: string;
  seat_code?: string;
  seat_title?: string;
  seat_title_hi?: string;
  holding_id?: string;
  role: string;
  scope_type: 'PLATFORM' | 'BANK' | 'REGION' | 'BRANCH';
  scope_branch_id?: string | null;
  scope_region_id?: string | null;
  branch_code?: string | null;
  branch_name?: string | null;
  region_code?: string | null;
  region_name?: string | null;
  valid_from: string;
  valid_to?: string | null;
}

export interface TenantInfo {
  id: string;
  code: string;
  name: string;
  name_hi?: string;
  status: 'ACTIVE' | 'SUSPENDED';
  contact_email?: string;
  notes?: string;
  regions_count?: number;
  branches_count?: number;
  users_count?: number;
  parameters_count?: number;
  records_count?: number;
  evidence_count?: number;
  settings_count?: number;
  audit_logs_count?: number;
  created_at?: string;
}

export interface AuthUser {
  id: string;
  employeeCode: string;
  fullName: string;
  fullNameHi: string;
  email: string;
  phone: string;
  preferredLanguage?: Lang;
  tenantId?: string | null;
  isSuperAdmin?: boolean;
}

interface PortalContextType {
  user: AuthUser | null;
  roles: UserRoleInfo[];
  activeRole: string;
  activeSeatId: string;
  activeSeat: UserRoleInfo | null;
  activeTenant: TenantInfo | null;
  tenants: TenantInfo[];
  auditorBranches: Array<{ id: string; code: string; name: string }>;
  token: string | null;
  lang: Lang;
  isOnline: boolean;
  simulatedOffline: boolean;
  setSimulatedOffline: (v: boolean) => void;
  offlineQueue: OfflineQueueItem[];
  notifications: any[];
  unreadCount: number;
  loadingAuth: boolean;
  loggingOut: boolean;
  setSession: (payload: {
    token: string;
    user: AuthUser;
    roles: UserRoleInfo[];
    activeRole: string;
    activeSeatId?: string;
    activeTenant?: TenantInfo | null;
    auditorBranches?: Array<{ id: string; code: string; name: string }>;
  }) => void;
  switchRole: (role: string) => void;
  switchSeat: (seatId: string) => Promise<void>;
  setActiveTenant: (tenant: TenantInfo | null) => void;
  refreshTenants: () => Promise<TenantInfo[]>;
  setLang: (lang: Lang) => void;
  logout: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  refreshOfflineQueue: () => Promise<void>;
  syncOfflineQueue: (forceResolveIds?: string[]) => Promise<{ synced: number; conflicts: number }>;
}

const PortalContext = createContext<PortalContextType | null>(null);

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [roles, setRoles] = useState<UserRoleInfo[]>([]);
  const [activeRole, setActiveRole] = useState<string>('');
  const [activeSeatId, setActiveSeatId] = useState<string>('');
  const [activeTenant, setActiveTenantState] = useState<TenantInfo | null>(null);
  const [tenants, setTenants] = useState<TenantInfo[]>([]);
  const [auditorBranches, setAuditorBranches] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [token, setToken] = useState<string | null>(null);
  const [lang, setLangState] = useState<Lang>('en');
  const [networkOnline, setNetworkOnline] = useState<boolean>(true);
  const [simulatedOffline, setSimulatedOffline] = useState<boolean>(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueueItem[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loadingAuth, setLoadingAuth] = useState<boolean>(true);
  const [loggingOut, setLoggingOut] = useState<boolean>(false);

  const isOnline = networkOnline && !simulatedOffline;

  const refreshOfflineQueue = useCallback(async () => {
    const items = await getOfflineQueue();
    setOfflineQueue(items);
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!localStorage.getItem('bcp_token') || !isOnline) return;
    try {
      const res = await apiFetch<{ notifications: any[]; unreadCount: number }>(
        '/api/admin/notifications'
      );
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore when offline or expired
    }
  }, [isOnline]);

  const markNotificationRead = useCallback(
    async (id: string) => {
      await apiFetch(`/api/admin/notifications/${id}/read`, { method: 'POST' });
      await refreshNotifications();
    },
    [refreshNotifications]
  );

  const markAllNotificationsRead = useCallback(async () => {
    await apiFetch('/api/admin/notifications/read-all', { method: 'POST' });
    await refreshNotifications();
  }, [refreshNotifications]);

  const refreshTenants = useCallback(async () => {
    if (!localStorage.getItem('bcp_token')) return [];
    try {
      const res = await apiFetch<{ tenants: TenantInfo[] }>('/api/super-admin/tenants');
      setTenants(res.tenants || []);
      return res.tenants || [];
    } catch {
      return [];
    }
  }, []);

  const setActiveTenant = useCallback((tenant: TenantInfo | null) => {
    if (tenant) {
      localStorage.setItem('bcp_active_tenant_id', tenant.id);
      setActiveTenantState(tenant);
    } else {
      localStorage.removeItem('bcp_active_tenant_id');
      setActiveTenantState(null);
    }
  }, []);

  const loadSession = useCallback(async () => {
    const savedToken = localStorage.getItem('bcp_token');
    const savedRole = localStorage.getItem('bcp_active_role') || '';
    const savedLang = (localStorage.getItem('bcp_lang') as Lang) || 'en';
    setLangState(savedLang);
    if (typeof document !== 'undefined') document.documentElement.lang = savedLang;

    if (!savedToken) {
      setLoadingAuth(false);
      return;
    }

    setToken(savedToken);
    if (savedRole) setActiveRole(savedRole);
    const savedSeatId = localStorage.getItem('bcp_active_seat_id');
    if (savedSeatId) setActiveSeatId(savedSeatId);

    try {
      const me = await apiFetch<{
        user: AuthUser;
        roles: UserRoleInfo[];
        activeRole: string;
        activeSeatId?: string;
        activeTenant?: TenantInfo | null;
        auditorBranches?: Array<{ id: string; code: string; name: string }>;
      }>('/api/auth/me');
      setUser(me.user);
      setRoles(me.roles);
      setAuditorBranches(me.auditorBranches || []);
      const matchedSeat =
        (savedSeatId && me.roles.find((r) => (r.seat_id || r.id) === savedSeatId)) ||
        (savedRole && me.roles.find((r) => r.role === savedRole)) ||
        me.roles.find((r) => (r.seat_id || r.id) === me.activeSeatId) ||
        me.roles[0];
      const effectiveRole = matchedSeat?.role || me.activeRole;
      const effectiveSeatId = matchedSeat?.seat_id || matchedSeat?.id || me.activeSeatId || '';
      setActiveRole(effectiveRole);
      setActiveSeatId(effectiveSeatId);
      localStorage.setItem('bcp_active_role', effectiveRole);
      if (effectiveSeatId) localStorage.setItem('bcp_active_seat_id', effectiveSeatId);

      if (effectiveRole === 'SUPER_ADMIN') {
        const list = await refreshTenants();
        const savedTenantId = localStorage.getItem('bcp_active_tenant_id');
        const matched = savedTenantId ? list.find((t) => t.id === savedTenantId) || null : null;
        if (!matched) localStorage.removeItem('bcp_active_tenant_id');
        setActiveTenantState(matched);
      } else {
        localStorage.removeItem('bcp_active_tenant_id');
        setActiveTenantState(me.activeTenant || null);
      }
    } catch {
      localStorage.removeItem('bcp_token');
      localStorage.removeItem('bcp_active_role');
      localStorage.removeItem('bcp_active_seat_id');
      localStorage.removeItem('bcp_active_tenant_id');
      setToken(null);
      setUser(null);
      setActiveSeatId('');
      setActiveTenantState(null);
      setTenants([]);
      setAuditorBranches([]);
    } finally {
      setLoadingAuth(false);
    }
  }, [refreshTenants]);

  useEffect(() => {
    setNetworkOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const onUp = () => setNetworkOnline(true);
    const onDown = () => setNetworkOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);

    loadSession();
    refreshOfflineQueue();

    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, [loadSession, refreshOfflineQueue]);

  useEffect(() => {
    if (user && isOnline) {
      refreshNotifications();
    }
  }, [user, isOnline, activeRole, refreshNotifications]);

  const setSession = useCallback(
    (payload: {
      token: string;
      user: AuthUser;
      roles: UserRoleInfo[];
      activeRole: string;
      activeSeatId?: string;
      activeTenant?: TenantInfo | null;
      auditorBranches?: Array<{ id: string; code: string; name: string }>;
    }) => {
      const defaultSeatId =
        payload.activeSeatId || payload.roles?.[0]?.seat_id || payload.roles?.[0]?.id || '';
      localStorage.setItem('bcp_token', payload.token);
      localStorage.setItem('bcp_active_role', payload.activeRole);
      if (defaultSeatId) localStorage.setItem('bcp_active_seat_id', defaultSeatId);
      else localStorage.removeItem('bcp_active_seat_id');
      localStorage.removeItem('bcp_active_tenant_id');
      setNotifications([]);
      setUnreadCount(0);
      setToken(payload.token);
      setUser(payload.user);
      setRoles(payload.roles);
      setAuditorBranches(payload.auditorBranches || []);
      setActiveRole(payload.activeRole);
      setActiveSeatId(defaultSeatId);
      setActiveTenantState(payload.activeTenant || null);
      if (payload.activeRole === 'SUPER_ADMIN') {
        refreshTenants();
      } else {
        setTenants([]);
      }
      if (payload.user.preferredLanguage) {
        setLangState(payload.user.preferredLanguage);
        localStorage.setItem('bcp_lang', payload.user.preferredLanguage);
      }
    },
    [refreshTenants]
  );

  const switchSeat = useCallback(
    async (seatId: string) => {
      const target = roles.find((r) => (r.seat_id || r.id) === seatId);
      if (!target) return;
      try {
        await apiFetch('/api/auth/switch-seat', {
          method: 'POST',
          body: JSON.stringify({ seatId }),
        });
      } catch {
        // Fallback smoothly if header-based switch
      }
      localStorage.setItem('bcp_active_seat_id', seatId);
      localStorage.setItem('bcp_active_role', target.role);
      setActiveSeatId(seatId);
      setActiveRole(target.role);
    },
    [roles]
  );

  const switchRole = useCallback(
    (role: string) => {
      const matched = roles.find((r) => r.role === role);
      const nextSeatId = matched?.seat_id || matched?.id || '';
      localStorage.setItem('bcp_active_role', role);
      if (nextSeatId) localStorage.setItem('bcp_active_seat_id', nextSeatId);
      setActiveRole(role);
      if (nextSeatId) setActiveSeatId(nextSeatId);
      if (nextSeatId && localStorage.getItem('bcp_token')) {
        apiFetch('/api/auth/switch-seat', {
          method: 'POST',
          body: JSON.stringify({ seatId: nextSeatId }),
        }).catch(() => {});
      }
    },
    [roles]
  );

  const setLang = useCallback((nextLang: Lang) => {
    setLangState(nextLang);
    localStorage.setItem('bcp_lang', nextLang);
    if (typeof document !== 'undefined') document.documentElement.lang = nextLang;
    if (localStorage.getItem('bcp_token')) {
      apiFetch('/api/auth/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ preferredLanguage: nextLang }),
      }).catch(() => {});
    }
  }, []);

  const logout = useCallback(async () => {
    setLoggingOut(true);
    try {
      if (localStorage.getItem('bcp_token')) {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore
    } finally {
      localStorage.removeItem('bcp_token');
      localStorage.removeItem('bcp_active_role');
      localStorage.removeItem('bcp_active_seat_id');
      localStorage.removeItem('bcp_active_tenant_id');
      setToken(null);
      setUser(null);
      setRoles([]);
      setActiveRole('');
      setActiveSeatId('');
      setActiveTenantState(null);
      setTenants([]);
      setNotifications([]);
      setUnreadCount(0);
      setLoggingOut(false);
    }
  }, []);

  const syncOfflineQueue = useCallback(
    async (forceResolveIds: string[] = []) => {
      if (!isOnline) return { synced: 0, conflicts: 0 };
      const items = await getOfflineQueue();
      let synced = 0;
      let conflicts = 0;

      for (const item of items) {
        try {
          const nextFields = { ...item.fieldResponses };
          const evidenceIds: string[] = [];

          // Upload any offline-captured photos first via resumable upload
          if (item.pendingPhotos && item.pendingPhotos.length > 0) {
            for (const p of item.pendingPhotos) {
              const resp = await fetch(p.dataUrl);
              const blob = await resp.blob();
              const uploaded = await uploadEvidenceResumable({
                blob,
                fileName: p.fileName,
                branchId: item.branchId,
                recordId: item.recordId,
                latitude: p.latitude,
                longitude: p.longitude,
                gpsAccuracyM: p.gpsAccuracyM,
                capturedAt: p.capturedAt,
                deviceInfo: p.deviceInfo,
                stampData: p.stampData,
              });
              evidenceIds.push(uploaded.evidence.id);
              nextFields[p.fieldKey] = uploaded.evidence.id;
            }
          }

          await apiFetch(`/api/registers/${item.recordId}/submit`, {
            method: 'POST',
            body: JSON.stringify({
              responseType: item.responseType,
              fieldResponses: nextFields,
              evidenceIds,
              naReason: item.naReason,
              actionPlan: item.actionPlan,
              targetDate: item.targetDate,
              expectedVersionLock: item.expectedVersionLock,
              forceResolveConflict: forceResolveIds.includes(item.localQueueId),
              submissionSource: 'OFFLINE_SYNC',
              clientCapturedAt: item.clientCapturedAt,
              captureLatitude: item.captureLatitude,
              captureLongitude: item.captureLongitude,
              captureAccuracyM: item.captureAccuracyM,
            }),
          });

          await removeOfflineQueueItem(item.localQueueId);
          synced += 1;
        } catch (err: any) {
          if (err?.code === 'SYNC_CONFLICT_NEEDS_REVIEW' || err?.status === 409) {
            conflicts += 1;
            await saveOfflineQueueItem({
              ...item,
              status: 'NEEDS_REVIEW',
              conflictDetails: err.details,
              errorMessage: err.message,
            });
          } else {
            await saveOfflineQueueItem({
              ...item,
              status: 'FAILED',
              errorMessage: err.message,
            });
          }
        }
      }
      await refreshOfflineQueue();
      return { synced, conflicts };
    },
    [isOnline, refreshOfflineQueue]
  );

  // Auto-sync when connectivity returns!
  useEffect(() => {
    if (isOnline && user && offlineQueue.some((q) => q.status === 'QUEUED')) {
      syncOfflineQueue();
    }
  }, [isOnline, user, offlineQueue, syncOfflineQueue]);

  const activeSeat =
    roles.find((r) => (r.seat_id || r.id) === activeSeatId) ||
    roles.find((r) => r.role === activeRole) ||
    roles[0] ||
    null;

  return (
    <PortalContext.Provider
      value={{
        user,
        roles,
        activeRole,
        activeSeatId,
        activeSeat,
        activeTenant,
        tenants,
        auditorBranches,
        token,
        lang,
        isOnline,
        simulatedOffline,
        setSimulatedOffline,
        offlineQueue,
        notifications,
        unreadCount,
        loadingAuth,
        loggingOut,
        setSession,
        switchRole,
        switchSeat,
        setActiveTenant,
        refreshTenants,
        setLang,
        logout,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        refreshOfflineQueue,
        syncOfflineQueue,
      }}
    >
      {children}
    </PortalContext.Provider>
  );
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used inside PortalProvider');
  return ctx;
}
