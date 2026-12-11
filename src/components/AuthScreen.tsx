'use client';

import React, { useState } from 'react';
import { ShieldCheck, KeyRound, Smartphone, ArrowRight, Globe, Building2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { usePortal } from '@/context/PortalContext';
import { localizeMessage, t } from '@/lib/i18n';

const SHOW_DEV_OTP =
  process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_SHOW_DEV_OTP === 'true';

const DEMO_PERSONAS = [
  {
    emp: 'EMP-SUPER',
    email: 'super.admin@bcp-platform.in',
    name: 'Vikramaditya Sen',
    role: 'Super Admin • All Tenants (Platform)',
    badge: 'Manage & Create Empty Tenants',
    color: 'border-purple-200 hover:border-purple-400 bg-purple-50/40',
  },
  {
    emp: 'EMP-BR001',
    email: 'aarav.mehta@demobank.in',
    name: 'Aarav Mehta',
    role: 'Branch User • BR001 (Bairagarh Chichli)',
    badge: 'Branch Capture + Offline',
    color: 'border-blue-200 hover:border-blue-400 bg-blue-50/40',
  },
  {
    emp: 'EMP-BR007',
    email: 'rohan.tiwari@demobank.in',
    name: 'Rohan Tiwari',
    role: 'Branch User • BR007 (Shahpura Branch)',
    badge: 'Branch Capture + Offline',
    color: 'border-blue-200 hover:border-blue-400 bg-blue-50/40',
  },
  {
    emp: 'EMP-BR008',
    email: 'kavita.joshi@demobank.in',
    name: 'Kavita Joshi',
    role: 'Branch User • BR008 (Lalghati Branch)',
    badge: 'Branch Capture + Offline',
    color: 'border-cyan-200 hover:border-cyan-400 bg-cyan-50/40',
  },
  {
    emp: 'EMP-RO01',
    email: 'sunita.kulkarni@demobank.in',
    name: 'Sunita Kulkarni',
    role: 'RO Checker • RO-BHOPAL (RO Bhopal)',
    badge: 'Side-by-Side Check + Bulk Accept',
    color: 'border-amber-200 hover:border-amber-400 bg-amber-50/40',
  },
  {
    emp: 'EMP-RO02',
    email: 'rajesh.sharma@demobank.in',
    name: 'Rajesh Sharma',
    role: 'Multi-Role: RO-NORTH + BR004',
    badge: 'Multi-Role Scope Switch',
    color: 'border-indigo-200 hover:border-indigo-400 bg-indigo-50/40',
  },
  {
    emp: 'EMP-HOSUP',
    email: 'ananya.deshmukh@demobank.in',
    name: 'Ananya Deshmukh',
    role: 'HO Supervisor • Bank-Wide',
    badge: 'Supervision + SLA + Rules',
    color: 'border-emerald-200 hover:border-emerald-400 bg-emerald-50/40',
  },
  {
    emp: 'EMP-HOAPP',
    email: 'rajiv.kapoor@demobank.in',
    name: 'Dr. Rajiv Kapoor',
    role: 'HO Approver • Maker-Checker',
    badge: 'Parameters & Settings Diff',
    color: 'border-violet-200 hover:border-violet-400 bg-violet-50/40',
  },
  {
    emp: 'EMP-HOVIEW',
    email: 'meenakshi.iyer@demobank.in',
    name: 'Meenakshi Iyer',
    role: 'HO Viewer • Management',
    badge: 'Score Drill-down to Photo',
    color: 'border-teal-200 hover:border-teal-400 bg-teal-50/40',
  },
  {
    emp: 'EMP-AUD01',
    email: 'karthik.auditor@demobank.in',
    name: 'Karthik Subramanian',
    role: 'Internal Auditor • BR001/BR002 (RO Bhopal)',
    badge: 'Geofenced Visits + Offline Pack',
    color: 'border-orange-200 hover:border-orange-400 bg-orange-50/40',
  },
  {
    emp: 'EMP-ADMIN',
    email: 'neha.admin@demobank.in',
    name: 'Neha Verma',
    role: 'System Admin • Bank-Wide',
    badge: 'Users CSV + Hash Chain Verify',
    color: 'border-slate-300 hover:border-slate-500 bg-slate-50',
  },
];

export function AuthScreen() {
  const { setSession, lang, setLang } = usePortal();
  const [mode, setMode] = useState<'SSO' | 'OTP'>('SSO');
  const [ssoProtocol, setSsoProtocol] = useState<'SSO_OIDC' | 'SSO_SAML'>('SSO_OIDC');
  const [identifier, setIdentifier] = useState('');
  const [deviceFp, setDeviceFp] = useState('web-portal-trusted-device');
  const [challengeId, setChallengeId] = useState<string>('');
  const [challengePurpose, setChallengePurpose] = useState<'LOGIN' | 'MFA' | 'DEVICE_BIND'>('LOGIN');
  const [otp, setOtp] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [signingPersona, setSigningPersona] = useState('');

  async function handleSsoSignIn(targetId = identifier, skipMfa = false, empCode = '') {
    const cleanId = targetId.trim();
    if (!cleanId) {
      setError('Enter your Employee Code or Bank Email, or click a demo role card on the right.');
      return;
    }
    setError('');
    setLoading(true);
    setSigningPersona(empCode);
    try {
      const res = await apiFetch<any>('/api/auth/sso/login', {
        method: 'POST',
        body: JSON.stringify({
          protocol: ssoProtocol,
          identifier: cleanId,
          skipMfaForDemo: skipMfa,
          deviceFingerprint: deviceFp,
          deviceName: 'Corporate Browser',
          platform: 'WEB',
        }),
      });
      if (res.status === 'AUTHENTICATED') {
        setSession(res);
      } else if (res.status === 'MFA_REQUIRED' || res.status === 'DEVICE_BIND_REQUIRED') {
        setChallengeId(res.challengeId);
        setChallengePurpose(res.status === 'MFA_REQUIRED' ? 'MFA' : 'DEVICE_BIND');
        const hint = SHOW_DEV_OTP ? res.devOtpHint || '' : '';
        setDevOtpHint(hint);
        setOtp(hint);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
      setSigningPersona('');
    }
  }

  async function handleRequestOtp() {
    const cleanId = identifier.trim();
    if (!cleanId) {
      setError('Enter your Employee Code or Bank Email first to request a login OTP.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<any>('/api/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ identifier: cleanId }),
      });
      setChallengeId(res.challengeId);
      setChallengePurpose('LOGIN');
      const hint = SHOW_DEV_OTP ? res.devOtpHint || '' : '';
      setDevOtpHint(hint);
      setOtp(hint);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyChallenge(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint =
        challengePurpose === 'LOGIN' ? '/api/auth/otp/verify' : '/api/auth/mfa/verify';
      const res = await apiFetch<any>(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          challengeId,
          otp,
          deviceFingerprint: deviceFp,
          deviceName: 'Corporate Browser',
          platform: 'WEB',
        }),
      });
      if (res.status === 'AUTHENTICATED') {
        setSession(res);
      } else if (res.status === 'MFA_REQUIRED' || res.status === 'DEVICE_BIND_REQUIRED') {
        setChallengeId(res.challengeId);
        setChallengePurpose(res.status === 'MFA_REQUIRED' ? 'MFA' : 'DEVICE_BIND');
        const hint = SHOW_DEV_OTP ? res.devOtpHint || '' : '';
        setDevOtpHint(hint);
        setOtp(hint);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main id="main-content" className="min-h-screen flex flex-col justify-center py-10 px-4 sm:px-8">
      <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Executive Brand & Auth Card */}
        <div className="lg:col-span-5 premium-card p-7 space-y-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-800 to-indigo-700 text-white flex items-center justify-center shadow-md">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                  {t(lang, 'portalTitle')}
                </h1>
                <p className="text-xs text-slate-600 font-medium">
                  {t(lang, 'authSubtitle')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Globe className="w-3.5 h-3.5 text-blue-700" />
              {lang === 'en' ? 'हिंदी' : 'English'}
            </button>
          </div>

          {/* Auth Method Tabs */}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setMode('SSO');
                setChallengeId('');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition ${
                mode === 'SSO' ? 'bg-white text-blue-800 shadow-sm' : 'text-slate-700'
              }`}
            >
              {t(lang, 'ssoTab')}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('OTP');
                setChallengeId('');
              }}
              className={`py-2 rounded-lg text-xs font-bold transition ${
                mode === 'OTP' ? 'bg-white text-blue-800 shadow-sm' : 'text-slate-700'
              }`}
            >
              {t(lang, 'otpTab')}
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium"
            >
              {localizeMessage(error, lang)}
            </div>
          )}

          {!challengeId ? (
            <div className="space-y-4">
              {mode === 'SSO' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Enterprise SSO Protocol
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['SSO_OIDC', 'SSO_SAML'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setSsoProtocol(p)}
                        className={`px-3 py-2 rounded-xl border text-xs font-semibold ${
                          ssoProtocol === p
                            ? 'border-blue-600 bg-blue-50 text-blue-800'
                            : 'border-slate-200 text-slate-600'
                        }`}
                      >
                        {p === 'SSO_OIDC' ? 'OIDC IdP' : 'SAML 2.0'}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="login-identifier"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  {t(lang, 'empEmailLabel')}
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 bg-white focus:border-blue-600 focus:outline-none"
                  placeholder={t(lang, 'empEmailPlaceholder')}
                />
              </div>

              <div>
                <label
                  htmlFor="device-fp"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  {t(lang, 'deviceFpLabel')}
                </label>
                <div className="flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-slate-500 shrink-0" />
                  <input
                    id="device-fp"
                    type="text"
                    value={deviceFp}
                    onChange={(e) => setDeviceFp(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs mono-code text-slate-700"
                  />
                </div>
                <p className="text-[11px] text-slate-600 mt-1">
                  {lang === 'hi'
                    ? 'नए डिवाइस OTP बाइंडिंग का परीक्षण करने के लिए फ़िंगरप्रिंट बदलें।'
                    : 'Change fingerprint to test OTP-verified new device binding.'}
                </p>
              </div>

              {mode === 'SSO' ? (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleSsoSignIn(identifier, false)}
                  className="w-full py-2.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
                >
                  {loading && !signingPersona
                    ? t(lang, 'connectingIdp')
                    : `${t(lang, 'signInVia')} ${ssoProtocol === 'SSO_OIDC' ? 'OIDC' : 'SAML'}`}
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleRequestOtp}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
                >
                  <KeyRound className="w-4 h-4" />
                  {t(lang, 'sendLoginOtp')}
                </button>
              )}
            </div>
          ) : (
            <form onSubmit={handleVerifyChallenge} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 space-y-1">
                <div className="font-bold">
                  {challengePurpose === 'MFA'
                    ? 'Multi-Factor Authentication (MFA) Required'
                    : challengePurpose === 'DEVICE_BIND'
                      ? 'New Device Binding Verification'
                      : 'Verify One-Time Password'}
                </div>
                <div>Enter the 6-digit OTP issued for your identity.</div>
                {SHOW_DEV_OTP && devOtpHint && (
                  <div className="mono-code font-bold text-blue-800 pt-1">
                    Dev Mode OTP Hint: {devOtpHint}
                  </div>
                )}
              </div>

              <div>
                <label htmlFor="otp-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  6-Digit OTP Code
                </label>
                <input
                  id="otp-input"
                  type="text"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-base mono-code tracking-widest text-center font-bold"
                  placeholder="000000"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setChallengeId('')}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold"
                >
                  Verify & Enter Portal
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Right: Quick Role Personas */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                <Building2 className="w-5 h-5 text-blue-700" />
                {t(lang, 'quickRoleAccessTitle')}
              </h2>
              <p className="text-xs text-slate-600">
                {t(lang, 'quickRoleAccessSub')}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {DEMO_PERSONAS.map((p) => {
              const isSigning = loading && signingPersona === p.emp;
              return (
                <button
                  key={p.emp}
                  type="button"
                  disabled={loading}
                  onClick={() => handleSsoSignIn(p.email, true, p.emp)}
                  className={`text-left p-4 rounded-2xl border transition premium-card-hover bg-white disabled:opacity-60 ${p.color}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="mono-code text-[11px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                      {p.emp}
                    </span>
                    <span className="text-[11px] font-semibold text-blue-800">
                      {isSigning ? t(lang, 'signingIn') : p.badge}
                    </span>
                  </div>
                  <div className="mt-2 font-bold text-slate-900 text-sm">{p.name}</div>
                  <div className="text-xs text-slate-700 mt-0.5">{p.role}</div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </main>
  );
}
