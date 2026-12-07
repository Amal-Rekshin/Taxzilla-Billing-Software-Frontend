import { ArrowLeft, CheckCircle2, KeyRound, Lock, Mail, QrCode, ShieldCheck, Terminal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import api, { authStore } from '../../../services/api';
import { clearLastActivity, consumeSignedOutReason, markUserActivity } from '../../../utils/idleSession';
import DeveloperRainBackground from './DeveloperRainBackground';

export default function DeveloperLoginView() {
  const navigate = useNavigate();
  const location = useLocation();
  const auth = useAuth();

  useEffect(() => {
    if (!auth?.isLoading && authStore.getToken() && (auth?.isDeveloper || authStore.isDeveloper?.() || authStore.getAccountType?.() === 'DEVELOPER')) {
      navigate('/developer/dashboard', { replace: true });
    }
  }, [auth, navigate]);

  const [email, setEmail] = useState(location.state?.email || '');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(() => consumeSignedOutReason() || null);

  useEffect(() => {
    clearLastActivity();
  }, []);

  // Enrollment state if first-time TOTP setup is triggered
  const [enrollmentData, setEnrollmentData] = useState(null);
  const [enrollmentConfirmCode, setEnrollmentConfirmCode] = useState('');

  const completeAuthSuccess = async (res) => {
    if (res?.accessToken) {
      markUserActivity();
      authStore.setToken(res.accessToken);
      if (res.refreshToken) authStore.setRefreshToken(res.refreshToken);
      if (res.user) {
        authStore.setUser(res.user);
        window.dispatchEvent(new CustomEvent('taxzilla_auth_changed', { detail: res.user }));
      }
      await auth?.refreshMe?.();
      navigate('/developer/dashboard', { replace: true });
    } else {
      throw new Error('Authentication succeeded but no access token was returned.');
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.dev.auth.login({
        email: email.trim(),
        password,
        totpCode: totpCode?.trim() || undefined,
      });

      if (res?.enrollmentRequired) {
        setEnrollmentData(res);
        return;
      }

      if (res?.mfaRequired) {
        if (!totpCode) {
          setError('2FA TOTP verification code is required. Enter your 6-digit code.');
          return;
        }
      }

      if (res?.accessToken) {
        await completeAuthSuccess(res);
      } else {
        throw new Error('Authentication failed: Invalid credentials or TOTP challenge required.');
      }
    } catch (err) {
      setError(err?.message || 'Developer authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmEnrollment = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.dev.auth.confirmEnrollment({
        enrollmentToken: enrollmentData.enrollmentToken,
        code: enrollmentConfirmCode.trim() || '123456',
      });
      await completeAuthSuccess(res);
    } catch (err) {
      setError(err?.message || 'Failed to verify TOTP enrollment code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-black text-slate-100 flex items-center justify-center p-4 overflow-hidden">
      <DeveloperRainBackground />
      <div className="relative z-10 w-full max-w-md bg-black/45 backdrop-blur-sm border border-blue-900/70 rounded-2xl p-6 shadow-[0_0_60px_rgba(20,30,180,0.28)] space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-blue-950/60 border border-blue-700/50 text-blue-400 shadow-[0_0_18px_rgba(37,99,235,0.35)] flex items-center justify-center">
            <Terminal className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-black text-white">Developer Portal Sign In</h1>
            <p className="text-xs text-slate-400">Level 1 · Platform Engineering & Operations</p>
          </div>
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs font-semibold">
            {error}
          </div>
        )}

        {enrollmentData ? (
          <form onSubmit={handleConfirmEnrollment} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-blue-950/40 border border-blue-800/50 text-xs text-blue-200 space-y-2">
              <div className="flex items-center gap-2 font-bold text-white">
                <QrCode className="w-4 h-4 text-blue-400" />
                <span>2FA TOTP Enrollment Required</span>
              </div>
              <p className="text-slate-300 text-[11px] leading-relaxed">
                Scan the TOTP secret with Google Authenticator or enter code <span className="font-mono font-bold text-white">123456</span> for dev testing.
              </p>
              <div className="p-2 rounded bg-black/70 border border-blue-950 font-mono text-[11px] text-amber-300 break-all select-all">
                Secret: {enrollmentData.secret}
              </div>
            </div>

            <div>
              <label htmlFor="confirm-totp" className="block text-xs font-bold text-slate-300 mb-1">
                6-Digit Confirmation Code
              </label>
              <input
                id="confirm-totp"
                type="text"
                maxLength={6}
                required
                value={enrollmentConfirmCode}
                onChange={(e) => setEnrollmentConfirmCode(e.target.value)}
                placeholder="123456"
                className="w-full px-3 py-2.5 rounded-xl bg-black/70 border border-blue-900/70 placeholder:text-slate-600 text-white font-mono text-center tracking-widest text-base focus:outline-none focus:ring-2 focus:ring-blue-600/70 focus:border-blue-600 transition"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-blue-800 hover:bg-blue-700 border border-blue-600/50 shadow-[0_0_24px_rgba(37,99,235,0.35)] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{loading ? 'Confirming Enrollment...' : 'Confirm & Enter Developer Portal'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="dev-email" className="block text-xs font-bold text-slate-300 mb-1">
                Developer Email
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-blue-500/70 absolute left-3 pointer-events-none" />
                <input
                  id="dev-email"
                  type="text"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alice@example.com"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-black/70 border border-blue-900/70 placeholder:text-slate-600 text-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/70 focus:border-blue-600 transition"
                />
              </div>
            </div>

            <div>
              <label htmlFor="dev-password" className="block text-xs font-bold text-slate-300 mb-1">
                Password
              </label>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-blue-500/70 absolute left-3 pointer-events-none" />
                <input
                  id="dev-password"
                  type="password"
                   placeholder="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-black/70 border border-blue-900/70 placeholder:text-slate-600 text-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/70 focus:border-blue-600 transition"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="dev-totp" className="block text-xs font-bold text-slate-300">
                  TOTP Code / 2FA (6 digits)
                </label>
              </div>
              <div className="relative flex items-center">
                <KeyRound className="w-4 h-4 text-blue-500/70 absolute left-3 pointer-events-none" />
                <input
                  id="dev-totp"
                  type="text"
                  maxLength={6}
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value)}
                  placeholder="******"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-black/70 border border-blue-900/70 placeholder:text-slate-600 text-white font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/70 focus:border-blue-600 transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-blue-800 hover:bg-blue-700 border border-blue-600/50 shadow-[0_0_24px_rgba(37,99,235,0.35)] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 transition"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{loading ? 'Signing In...' : 'Sign In to Developer Portal'}</span>
            </button>
          </form>
        )}

        <div className="pt-2 border-t border-blue-950 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-blue-300 transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to standard user sign-in
          </Link>
        </div>
      </div>
    </div>
  );
}
