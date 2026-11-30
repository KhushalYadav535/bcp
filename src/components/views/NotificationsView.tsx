'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, Clock, Mail, MessageSquare } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';

export function NotificationsView() {
  const { lang, refreshNotifications } = usePortal();
  const [notifications, setNotifications] = useState<any[]>([]);
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [dailyDigest, setDailyDigest] = useState(false);
  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('07:00');
  const [msg, setMsg] = useState('');

  const loadAll = useCallback(async () => {
    const [nRes, meRes] = await Promise.all([
      apiFetch<any>('/api/admin/notifications'),
      apiFetch<any>('/api/auth/me'),
    ]);
    setNotifications(nRes.notifications || []);
    setDeliveries(nRes.deliveries || []);
    setDailyDigest(Boolean(meRes.user?.daily_digest));
    if (meRes.user?.quiet_hours_start) setQuietStart(meRes.user.quiet_hours_start);
    if (meRes.user?.quiet_hours_end) setQuietEnd(meRes.user.quiet_hours_end);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/auth/preferences', {
      method: 'PATCH',
      body: JSON.stringify({
        dailyDigest,
        quietHoursStart: quietStart,
        quietHoursEnd: quietEnd,
      }),
    });
    setMsg('Notification digest & quiet hours preferences saved.');
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/api/admin/notifications/read-all', { method: 'POST' });
    await refreshNotifications();
    await loadAll();
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {msg}
        </div>
      )}

      {/* Daily Digest & Quiet Hours Preferences */}
      <form onSubmit={handleSavePrefs} className="premium-card p-5 space-y-4">
        <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
          <Clock className="w-4 h-4 text-blue-700" />
          Digest & Quiet Hours Preferences
        </h2>
        <div className="flex flex-wrap items-center gap-6 text-xs">
          <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={dailyDigest}
              onChange={(e) => setDailyDigest(e.target.checked)}
            />
            Bundle non-urgent alerts into a Daily Digest Email
          </label>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-600">Quiet Hours:</span>
            <input
              type="time"
              value={quietStart}
              onChange={(e) => setQuietStart(e.target.value)}
              className="px-2.5 py-1 rounded-lg border border-slate-200"
            />
            <span>to</span>
            <input
              type="time"
              value={quietEnd}
              onChange={(e) => setQuietEnd(e.target.value)}
              className="px-2.5 py-1 rounded-lg border border-slate-200"
            />
          </div>
          <button
            type="submit"
            className="ml-auto px-4 py-2 rounded-xl bg-blue-700 text-white font-bold"
          >
            Save Preferences
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 premium-card p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-700" />
              In-App Workflow Alerts ({notifications.length})
            </h3>
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark all read
            </button>
          </div>
          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {notifications.map((n) => (
              <div key={n.id} className="py-3 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    {lang === 'hi' && n.title_hi ? n.title_hi : n.title}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                      n.severity === 'CRITICAL'
                        ? 'bg-rose-100 text-rose-800'
                        : n.severity === 'URGENT'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {n.severity}
                  </span>
                </div>
                <p className="text-slate-600">
                  {lang === 'hi' && n.message_hi ? n.message_hi : n.message}
                </p>
                <div className="text-[11px] text-slate-400">
                  {new Date(n.created_at).toLocaleString()} • {n.event_type}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 premium-card p-5 space-y-3">
          <h3 className="text-sm font-extrabold text-slate-900">
            SMS / Email / Digest Dispatch Log ({deliveries.length})
          </h3>
          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto text-xs">
            {deliveries.map((d) => (
              <div key={d.id} className="py-2.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                    {d.channel === 'EMAIL' ? (
                      <Mail className="w-3.5 h-3.5 text-blue-600" />
                    ) : d.channel === 'SMS' ? (
                      <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Bell className="w-3.5 h-3.5 text-slate-500" />
                    )}
                    {d.channel} → {d.recipient}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-[10px]">
                    {d.status}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">{d.title}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
