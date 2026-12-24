'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCheck, Clock, Download, Mail, MessageSquare } from 'lucide-react';
import { apiFetch, downloadAuthenticatedBlob } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { SEVERITY_LABELS, t } from '@/lib/i18n';

export function NotificationsView() {
  const {
    lang,
    activeRole,
    notifications,
    unreadCount,
    refreshNotifications,
    markNotificationRead,
    markAllNotificationsRead,
  } = usePortal();
  const [deliveries, setDeliveries] = useState<any[]>([]);
  const [dailyDigest, setDailyDigest] = useState(false);
  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('07:00');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [nRes, meRes] = await Promise.all([
        apiFetch<any>('/api/admin/notifications'),
        apiFetch<any>('/api/auth/me'),
        refreshNotifications(),
      ]);
      setDeliveries(nRes.deliveries || []);
      setDailyDigest(Boolean(meRes.user?.daily_digest));
      if (meRes.user?.quiet_hours_start) setQuietStart(meRes.user.quiet_hours_start);
      if (meRes.user?.quiet_hours_end) setQuietEnd(meRes.user.quiet_hours_end);
    } finally {
      setLoading(false);
    }
  }, [refreshNotifications]);

  useEffect(() => {
    loadAll();
  }, [loadAll, activeRole]);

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
    setMsg(
      lang === 'hi'
        ? 'दैनिक सारांश और शांत समय प्राथमिकताएं सहेजी गईं।'
        : 'Notification digest & quiet hours preferences saved.'
    );
  };

  const handleMarkAllRead = async () => {
    await markAllNotificationsRead();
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
          {t(lang, 'notificationsPrefsTitle')}
        </h2>
        <div className="flex flex-wrap items-center gap-6 text-xs">
          <label className="inline-flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={dailyDigest}
              onChange={(e) => setDailyDigest(e.target.checked)}
            />
            {t(lang, 'dailyDigestLabel')}
          </label>
          <div className="flex items-center gap-2">
            <label htmlFor="quiet-start" className="font-semibold text-slate-700">
              {t(lang, 'quietHoursLabel')}:
            </label>
            <input
              id="quiet-start"
              aria-label="Quiet hours start"
              type="time"
              value={quietStart}
              onChange={(e) => setQuietStart(e.target.value)}
              className="px-2.5 py-1 rounded-lg border border-slate-200"
            />
            <span>{lang === 'hi' ? 'से' : 'to'}</span>
            <input
              aria-label="Quiet hours end"
              type="time"
              value={quietEnd}
              onChange={(e) => setQuietEnd(e.target.value)}
              className="px-2.5 py-1 rounded-lg border border-slate-200"
            />
          </div>
          <button
            type="submit"
            className="ml-auto px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold"
          >
            {t(lang, 'savePreferencesBtn')}
          </button>
        </div>
      </form>

      {loading ? (
        <div className="premium-card p-8 text-center text-xs font-semibold text-slate-700">
          {t(lang, 'loadingData')}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 premium-card p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Bell className="w-4 h-4 text-blue-700" />
                {t(lang, 'inAppAlertsTitle')} ({unreadCount} {t(lang, 'unreadLabel')} • {notifications.length} {t(lang, 'totalLabel')})
              </h2>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    downloadAuthenticatedBlob('/api/reports/exports/notifications.xlsx', 'notifications.xlsx')
                  }
                  className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 hover:text-blue-700 border border-slate-200 px-2.5 py-1 rounded-lg bg-white"
                >
                  <Download className="w-3.5 h-3.5" /> Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 hover:underline"
                >
                  <CheckCheck className="w-3.5 h-3.5" /> {t(lang, 'markAllRead')}
                </button>
              </div>
            </div>
            <div
              tabIndex={0}
              role="region"
              aria-label={t(lang, 'inAppAlertsTitle')}
              className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto focus:outline-none"
            >
              {notifications.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-600">{t(lang, 'noAlerts')}</div>
              ) : (
                notifications.map((n) => {
                  const sevLabel =
                    lang === 'hi'
                      ? SEVERITY_LABELS[n.severity]?.hi || n.severity
                      : SEVERITY_LABELS[n.severity]?.en || n.severity;
                  return (
                    <div key={n.id} className="py-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          {lang === 'hi' && n.title_hi ? n.title_hi : n.title}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          {!n.is_read && (
                            <button
                              type="button"
                              onClick={() => markNotificationRead(n.id)}
                              className="text-[11px] font-bold text-blue-700 hover:underline"
                            >
                              {t(lang, 'markRead')}
                            </button>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[10px] ${n.severity === 'CRITICAL'
                              ? 'bg-rose-100 text-rose-800'
                              : n.severity === 'URGENT'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                              }`}
                          >
                            {sevLabel}
                          </span>
                        </div>
                      </div>
                      <p className="text-slate-600">
                        {lang === 'hi' && n.message_hi ? n.message_hi : n.message}
                      </p>
                      <div className="text-[11px] text-slate-500">
                        {new Date(n.created_at).toLocaleString()} • {n.event_type}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="lg:col-span-5 premium-card p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-slate-900">
              {t(lang, 'dispatchLogTitle')} ({deliveries.length})
            </h2>
            <div
              tabIndex={0}
              role="region"
              aria-label={t(lang, 'dispatchLogTitle')}
              className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto text-xs focus:outline-none"
            >
              {deliveries.map((d) => (
                <div key={d.id} className="py-2.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                      {d.channel === 'EMAIL' ? (
                        <Mail className="w-3.5 h-3.5 text-blue-600" />
                      ) : d.channel === 'SMS' ? (
                        <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />
                      ) : (
                        <Bell className="w-3.5 h-3.5 text-slate-600" />
                      )}
                      {d.channel} → {d.recipient}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-[10px] text-slate-700">
                      {d.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">{d.title}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
