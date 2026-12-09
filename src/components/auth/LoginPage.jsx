import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { env, resolveFrontendLink } from '../../config/env';
// WebP re-encode of login_hero_banner.png (same 538x682 artwork with transparency): 48 KB instead of 563 KB.
import heroBanner from '../../assets/login_hero_banner.webp';
import api, { authStore } from '../../services/api';
import { analyzeAndSyncAllPlacesFromSessionStorage } from '../../services/sessionOrchestrator';
import { businessProfileService } from '../../utils/businessProfile';
import { getBackendEnvUsersList } from '../../utils/envUsers';
import TaxzillaLoader from '../loading/TaxzillaLoader';
// The login page always shows the official Taxzilla logo: Super Admin branding applies inside the portal only.
import taxzillaLogo from "../../assets/Taxzilla_logo.jpg";
import { clearLastActivity } from '../../hooks/useIdleTimeout';
import { consumeSignedOutReason } from '../../utils/idleSession';

export default function LoginPage({ onLoginSuccess }) {
  const navigate = useNavigate();
  const location = useLocation();
  // Why the previous session ended (e.g. the 24-hour idle timeout); shown once.
  const [signedOutReason] = useState(() => consumeSignedOutReason());
  // No session is active on the sign-in page, so the next sign-in starts a new idle period.
  useEffect(() => {
    clearLastActivity();
  }, []);
  const redirectNotice = location.state?.notice || signedOutReason;

  // Form mode: 'login' | 'signup' | 'forgot'
  const [mode, setMode] = useState('login');

  // Dynamic Platform Brand Name & Logo retrieved from backend
  const [platformName, setPlatformName] = useState(() => {
    try {
      const saved = localStorage.getItem('taxzilla_platform_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.name || parsed.platformName) {
          return parsed.name || parsed.platformName;
        }
      }
    } catch {}
    return 'Taxzilla Accounts Solutions';
  });

  useEffect(() => {
    const handleBrandingSync = (e) => {
      const data = e?.detail;
      if (data?.name || data?.platformName) {
        setPlatformName(data.name || data.platformName);
      }
    };
    window.addEventListener('taxzilla_branding_updated', handleBrandingSync);
    return () => window.removeEventListener('taxzilla_branding_updated', handleBrandingSync);
  }, []);

  // Input states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('Signing in...');
  const [errorMsg, setErrorMsg] = useState('');
  const [successToast, setSuccessToast] = useState('');
  const [maintenanceStatus, setMaintenanceStatus] = useState(null);
  const [legalUrls, setLegalUrls] = useState({ termsUrl: '/terms', privacyUrl: '/privacy' });

  // Retrieve platform status and branding dynamically from backend
  useEffect(() => {
    let mounted = true;
    api.public
      .getPlatformStatus()
      .then((res) => {
        if (!mounted || !res) return;
        if (res.maintenanceMode) {
          setMaintenanceStatus(res);
        }
        if (res.platformName) {
          setPlatformName(res.platformName);
        }
        if (res.termsUrl || res.privacyUrl) {
          setLegalUrls({
            termsUrl: res.termsUrl || '/terms',
            privacyUrl: res.privacyUrl || '/privacy',
          });
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Forgot password email
  const [resetEmail, setResetEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [generatedResetReq, setGeneratedResetReq] = useState(null);
  const [copiedResetLink, setCopiedResetLink] = useState(false);

  const finalizeLogin = async (authRes, cleanEmail) => {
    if (authRes.user?.status === 'INACTIVE' || authRes.user?.status === 'SUSPENDED') {
      throw new Error('Your account is currently suspended. Please contact your administrator.');
    }

    // Direct resolution: authRes returns rich profile (organization, firms, menuKeys)
    const profile = authRes;
    const backendUser = profile?.user || {};

    // Retrieve businesses from backend & set active business context
    let activeBiz = profile?.activeFirm || null;
    let accessibleFirms = profile?.firms || [];

    if (!activeBiz && accessibleFirms && accessibleFirms.length > 0) {
      activeBiz = accessibleFirms[0];
    }

    if (activeBiz?.id) {
      authStore.setBusinessId(activeBiz.id);
      if (typeof api?.setActiveFirmId === 'function') {
        api.setActiveFirmId(activeBiz.id);
      }
      businessProfileService.setProfile({
        id: activeBiz.id,
        businessName: activeBiz.name,
        name: activeBiz.name,
        gstin: activeBiz.gstin,
        phoneNumber: activeBiz.phone,
        phone: activeBiz.phone,
        stateName: activeBiz.stateName,
        businessAddress: activeBiz.address,
      }, cleanEmail);
    } else {
      authStore.setBusinessId(null);
      if (typeof api?.setActiveFirmId === 'function') {
        api.setActiveFirmId(null);
      }
    }

    // Authoritative roles and account types resolved purely from backend data
    const accountType = backendUser?.accountType || 'USER';
    const isOwner = accountType === 'OWNER' || backendUser?.role === 'ROLE_OWNER';
    const isSuper = !isOwner && (accountType === 'SUPER_ADMIN' || backendUser?.role === 'ROLE_SUPER_ADMIN');
    const isRoleAdmin = !isOwner && !isSuper && (accountType === 'ADMIN' || backendUser?.role === 'ROLE_ADMIN' || backendUser?.roleId === 'ROLE_ADMIN');

    const role = backendUser?.role || (isOwner ? 'ROLE_OWNER' : (isSuper ? 'ROLE_SUPER_ADMIN' : (isRoleAdmin ? 'ROLE_ADMIN' : 'ROLE_USER')));
    const roleId = backendUser?.roleId || role;
    const roleName = backendUser?.roleName || (isOwner ? 'Owner' : (isSuper ? 'Super Admin' : (isRoleAdmin ? 'Admin' : 'User')));

    const resolvedOrg = profile?.organization || null;
    const rawMenuKeys = profile?.menuKeys || backendUser?.menuKeys || [];
    const resolvedMenuKeys = Array.isArray(rawMenuKeys)
      ? rawMenuKeys
      : (rawMenuKeys instanceof Set ? Array.from(rawMenuKeys) : []);

    const userData = {
      ...backendUser,
      id: backendUser?.id,
      email: backendUser?.email || cleanEmail,
      name: backendUser?.name || cleanEmail.split('@')[0],
      businessName: activeBiz?.name || backendUser?.businessName || resolvedOrg?.name || '',
      role,
      roleId,
      roleName,
      accountType,
      allowedPages: backendUser?.allowedPages || (isOwner || isSuper || isRoleAdmin ? ['*'] : []),
      firmIds: backendUser?.firmIds || (accessibleFirms.length > 0 ? accessibleFirms.map((f) => f.id) : (activeBiz?.id ? [activeBiz.id] : [])),
      organization: resolvedOrg,
      organizationId: backendUser?.organizationId || resolvedOrg?.id || null,
      activeFirm: activeBiz,
      firms: accessibleFirms,
      menuKeys: resolvedMenuKeys,
      loginTime: new Date().toISOString(),
    };

    authStore.setUser(userData);
    analyzeAndSyncAllPlacesFromSessionStorage().catch(() => {});
    window.dispatchEvent(new CustomEvent('taxzilla_auth_changed', { detail: userData }));

    setSuccessToast('Signed in successfully!');
    if (onLoginSuccess) {
      onLoginSuccess(userData);
    }
    setIsLoading(false);
  };

  const performLogin = async (targetEmail, targetPassword) => {
    setIsLoading(true);
    setLoadingMsg('Verifying credentials & authenticating...');
    setErrorMsg('');

    const cleanEmail = targetEmail.trim().toLowerCase();

    // Developer accounts configured in environment use the TOTP-enforced developer login portal
    const configuredDeveloperEmail = env.developerEmail.toLowerCase();
    if (configuredDeveloperEmail && cleanEmail === configuredDeveloperEmail) {
      setIsLoading(false);
      navigate('/developer/login', { state: { email: cleanEmail } });
      return;
    }

    try {
      // Clear any stale firm IDs from prior user sessions
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('taxzilla_active_firm_id');
        sessionStorage.removeItem('taxzilla_active_business_id');
      }
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('taxzilla_active_firm_id');
        localStorage.removeItem('taxzilla_active_business_id');
      }
      authStore.setBusinessId(null);

      // Exactly one POST /auth/login with credentials
      const authRes = await api.auth.login({
        email: cleanEmail,
        password: targetPassword,
      });

      if (!authRes?.accessToken) {
        throw new Error('Authentication failed: No valid access token received from database.');
      }

      await finalizeLogin(authRes, cleanEmail);
    } catch (err) {
      setIsLoading(false);
      setErrorMsg(err?.message || 'Login failed. Please check your credentials.');
    }
  };

  const handleStandardSubmit = (e) => {
    e.preventDefault();
    if (!email.trim()) {
      setErrorMsg('Please enter your email address');
      return;
    }
    if (!password) {
      setErrorMsg('Please enter your password');
      return;
    }
    performLogin(email, password);
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!resetEmail.trim()) {
      setErrorMsg('Please enter your registered email address.');
      return;
    }
    setIsLoading(true);
    setLoadingMsg('Submitting password reset request...');
    try {
      await api.auth.forgotPassword(resetEmail.trim());
      setIsLoading(false);
      setResetSent(true);
    } catch (err) {
      setIsLoading(false);
      setResetSent(true); // Always indicate instructions dispatched
    }
  };

  return (
    <div className="min-h-screen w-screen bg-[#f4f6fb] flex items-center justify-center p-3 sm:p-5 lg:p-8 font-sans selection:bg-[#753c8d] selection:text-white select-none">
      {/* Full-page loading overlay when logging in / authenticating */}
      {isLoading && <TaxzillaLoader message={loadingMsg} fullScreen={true} />}

      {/* Floating Success Toast */}
      {successToast && (
        <div className="fixed top-5 right-5 z-50 flex items-center gap-2.5 bg-slate-900 text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-2xl shadow-xl shadow-slate-900/20 border border-slate-700 animate-in fade-in slide-in-from-top-4 duration-200">
          <div className="w-5 h-5 rounded-full bg-[#85c041] text-white flex items-center justify-center shrink-0">
            <Check className="w-3 h-3 stroke-[3]" />
          </div>
          <span>{successToast}</span>
        </div>
      )}

      {/* Main Container Card matching exact design */}
      <div className="relative w-full max-w-[1140px] bg-white rounded-[28px] sm:rounded-[36px] shadow-[0_20px_60px_rgba(112,46,134,0.10)] border border-slate-100 flex flex-col lg:flex-row overflow-hidden min-h-[620px] lg:min-h-[660px]">

        {/* ============================================================ */}
        {/* LEFT COLUMN: AUTH FORM & BRAND                               */}
        {/* ============================================================ */}
        <div className="relative w-full lg:w-[48%] xl:w-[46%] p-6 sm:p-10 lg:p-12 xl:p-14 flex flex-col justify-between z-10 bg-white">
          {/* Top-Left Brand Logo & Admin Portal Link */}
          <div className="relative z-10 mb-6 lg:mb-8 flex items-center justify-between">
            <img src={taxzillaLogo} alt="Taxzilla" className="h-9 sm:h-10 w-auto object-contain rounded-md" data-testid="login-default-logo" />
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-purple-50 text-[#753c8d] font-semibold text-xs border border-purple-200">
              <ShieldCheck className="w-3.5 h-3.5 text-[#753c8d]" />
              <span>Portal Sign In</span>
            </div>
          </div>

          {/* Center Form Section */}
          <div className="relative z-10 w-full max-w-[390px] mx-auto lg:mx-0 flex-1 flex flex-col justify-center my-auto">

            {/* -------------------------------------------------------- */}
            {/* MODE 1: LOGIN                                            */}
            {/* -------------------------------------------------------- */}
            {mode === 'login' && (
              <div>
                {/* Headline: "Welcome Back" */}
                <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-extrabold text-slate-900 tracking-tight leading-tight">
                  Welcome <span className="text-[#753c8d]">Back</span>
                </h1>

                {/* Subtitle */}
                <p className="text-slate-400 text-xs sm:text-[13px] font-normal mt-1 mb-6 leading-relaxed">
                  Enter your email and password to access your account.
                </p>

                {/* Maintenance Mode Notice */}
                {maintenanceStatus?.maintenanceMode && (
                  <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5 font-medium leading-relaxed">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                    <div>
                      <span className="font-bold block">Platform Maintenance Active</span>
                      <span>{maintenanceStatus.message || 'System maintenance in progress. Non-Super Admin logins are paused.'}</span>
                    </div>
                  </div>
                )}

                {/* Administrative Notice */}
                {redirectNotice && (
                  <div className="mb-4 p-3 rounded-xl bg-purple-50 border border-purple-200 text-[#753c8d] text-xs flex items-center gap-2 font-medium">
                    <ShieldCheck className="w-4 h-4 shrink-0 text-[#753c8d]" />
                    <span>{redirectNotice}</span>
                  </div>
                )}

                {/* Error Banner */}
                {errorMsg && (
                  <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200/80 text-red-600 text-xs space-y-2">
                    <div className="flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorMsg}</span>
                    </div>
                    {errorMsg.toLowerCase().includes('suspended') && (
                      <button
                        type="button"
                        onClick={() => navigate('/suspended-support', { state: { email } })}
                        className="w-full py-2 px-3 rounded-lg bg-[#753C8D] hover:bg-[#602e75] text-white font-bold text-xs transition cursor-pointer"
                      >
                        Raise Support Query / Appeal
                      </button>
                    )}
                  </div>
                )}

                {/* Login Form */}
                <form onSubmit={handleStandardSubmit} className="space-y-4" autoComplete="off">
                  <style>{`
                    input:-webkit-autofill,
                    input:-webkit-autofill:hover, 
                    input:-webkit-autofill:focus,
                    input:-webkit-autofill:active {
                      -webkit-box-shadow: 0 0 0 1000px white inset !important;
                      box-shadow: 0 0 0 1000px white inset !important;
                      -webkit-text-fill-color: #1e293b !important;
                      transition: background-color 5000s ease-in-out 0s;
                    }
                  `}</style>

                  {/* Email Input */}
                  <div>
                    <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Email
                    </label>
                    <div className="relative flex items-center">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                      <input
                        id="login-email"
                        name="email"
                        type="email"
                        inputMode="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="alice@example.com"
                        autoComplete="username"
                        autoCorrect="off"
                        autoCapitalize="off"
                        spellCheck="false"
                        disabled={isLoading}
                        className="w-full pl-10 pr-3.5 py-2.5 sm:py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#753c8d] focus:ring-2 focus:ring-[#753c8d]/10 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 transition-all bg-white hover:border-slate-300 disabled:bg-slate-50 disabled:cursor-not-allowed"
                        required
                      />
                    </div>
                  </div>

                  {/* Password Input */}
                  <div>
                    <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Password
                    </label>
                    <div className="relative flex items-center">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                      <input
                        id="login-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••••"
                        autoComplete="current-password"
                        disabled={isLoading}
                        className="w-full pl-10 pr-10 py-2.5 sm:py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#753c8d] focus:ring-2 focus:ring-[#753c8d]/10 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 tracking-wide transition-all bg-white hover:border-slate-300 disabled:bg-slate-50 disabled:cursor-not-allowed"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3.5 text-slate-400 hover:text-slate-600 transition p-0.5 cursor-pointer"
                        tabIndex={-1}
                      >
                        {showPassword ? (
                          <Eye className="w-4 h-4" />
                        ) : (
                          <EyeOff className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Forgot Password Row */}
                  <div className="flex items-center justify-between pt-0.5 pb-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setErrorMsg('');
                      }}
                      className="text-[#753c8d] hover:text-[#542567] font-medium hover:underline transition cursor-pointer"
                    >
                      Forgot Your Password?
                    </button>
                  </div>

                  {/* Submit Button: "Log In  →" */}
                  <button
                    id="btn-login"
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-3 px-4 rounded-xl bg-[#753c8d] hover:bg-[#632d78] disabled:opacity-60 active:scale-[0.99] text-white font-semibold text-xs sm:text-sm shadow-md shadow-[#753c8d]/25 hover:shadow-lg hover:shadow-[#753c8d]/35 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>{isLoading ? 'Signing in...' : 'Log In'}</span>
                    <ArrowRight className="w-4 h-4 stroke-[2.2]" />
                  </button>

                  {/* Backend Users Quick Fill from Environment */}
                  {/* <div className="pt-3 border-t border-slate-100 mt-3 space-y-2">
                    <div className="w-full">
                      {getBackendEnvUsersList().map((u) => (
                        <button
                          key={u.key}
                          type="button"
                          onClick={() => {
                            setEmail(u.email);
                            setPassword(u.password);
                            setErrorMsg('');
                          }}
                          className={`w-full py-2.5 px-3 rounded-xl border text-center transition cursor-pointer text-xs font-semibold shadow-2xs flex items-center justify-between ${u.color}`}
                          title={`${u.role}: ${u.email} (${u.description})`}
                        >
                          <div className="font-extrabold text-xs">{u.role} Quick Fill</div>
                          <div className="text-[11px] opacity-75 font-mono">{u.email}</div>
                        </button>
                      ))}
                    </div>
                    <div className="pt-1 text-center">
                      <button
                        type="button"
                        onClick={() => navigate('/developer/login')}
                        className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-600 transition font-medium cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Platform Developer? Sign in via Developer Portal →</span>
                      </button>
                    </div>
                  </div> */}
                </form>
              </div>
            )}

            {/* -------------------------------------------------------- */}
            {/* MODE 2: FORGOT PASSWORD                                  */}
            {/* -------------------------------------------------------- */}
            {mode === 'forgot' && (
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg('');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-600 mb-3 transition cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to login</span>
                </button>

                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
                  Reset <span className="text-[#753c8d]">Password</span>
                </h1>

                <p className="text-slate-400 text-xs sm:text-[13px] font-normal mt-1 mb-6 leading-relaxed">
                  Enter your registered email address to receive an instant password recovery link directly in your inbox.
                </p>

                {resetSent ? (
                  <div className="p-5 rounded-2xl bg-purple-50/70 border border-purple-200/80 text-center space-y-3">
                    <div className="w-12 h-12 rounded-full bg-[#753c8d] text-white flex items-center justify-center mx-auto shadow-md">
                      <Mail className="w-6 h-6 stroke-[2.2]" />
                    </div>
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900">Password Reset Email Sent!</h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        A secure password reset link has been sent directly to{' '}
                        <span className="font-bold text-[#753c8d]">{resetEmail}</span>.
                      </p>
                    </div>

                    <div className="p-3.5 bg-white rounded-xl border border-purple-100 text-[11px] text-slate-600 text-left space-y-2">
                      <div className="flex items-center gap-1.5 font-bold text-purple-900 text-xs">
                        <Clock className="w-3.5 h-3.5 text-[#753c8d]" />
                        <span>Instant Reset Link (Valid for 24 Hours)</span>
                      </div>
                      <p className="text-slate-500 text-[11px] leading-relaxed">
                        Check your inbox (and spam folder) for the reset message. No administrator approval is required; you can reset your password immediately using the link.
                      </p>
                    </div>

                    {generatedResetReq?.token && (
                      <div className="space-y-2 pt-1">
                        <button
                          type="button"
                          onClick={() => navigate(`/reset-password?token=${generatedResetReq.token}`)}
                          className="w-full py-2.5 px-4 rounded-xl bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs shadow-md transition flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <span>Open Password Reset Page</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            const resetHref = resolveFrontendLink(generatedResetReq.resetUrl, `/reset-password?token=${generatedResetReq.token}`);
                            if (navigator.clipboard && resetHref) {
                              navigator.clipboard.writeText(resetHref);
                              setCopiedResetLink(true);
                              setTimeout(() => setCopiedResetLink(false), 2500);
                            }
                          }}
                          className="w-full py-2 px-3 rounded-xl bg-white hover:bg-slate-50 border border-purple-200 text-[#753c8d] font-bold text-xs transition cursor-pointer"
                        >
                          {copiedResetLink ? '✓ Reset Link Copied!' : 'Copy Reset Link'}
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setResetSent(false);
                        setGeneratedResetReq(null);
                      }}
                      className="mt-1 text-slate-500 hover:text-slate-800 font-semibold text-xs transition cursor-pointer block mx-auto"
                    >
                      Return to Sign In
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleResetPassword} className="space-y-4">
                    {errorMsg && (
                      <div className="p-3 rounded-xl bg-red-50 border border-red-200/80 text-red-600 text-xs flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{errorMsg}</span>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Registered Email
                      </label>
                      <div className="relative flex items-center">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
                        <input
                          type="email"
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder="bob@example.com"
                          className="w-full pl-10 pr-3.5 py-2.5 sm:py-3 rounded-xl border border-slate-200 focus:outline-none focus:border-[#753c8d] focus:ring-2 focus:ring-[#753c8d]/10 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 transition-all bg-white"
                          required
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="w-full py-3 px-4 rounded-xl bg-[#753c8d] hover:bg-[#632d78] active:scale-[0.99] text-white font-semibold text-xs sm:text-sm shadow-md shadow-[#753c8d]/25 transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <span>Send Password Reset Email</span>
                      <ArrowRight className="w-4 h-4 stroke-[2.2]" />
                    </button>
                  </form>
                )}
              </div>
            )}


          </div>

          {/* Bottom Space / Legal */}
          <div className="relative z-10 pt-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>© {new Date().getFullYear()} {platformName}. All rights reserved.</span>
            <div className="flex items-center gap-3">
              <a href={legalUrls.termsUrl} target="_blank" rel="noreferrer" className="hover:text-purple-700 hover:underline">
                Terms of Service
              </a>
              <span>•</span>
              <a href={legalUrls.privacyUrl} target="_blank" rel="noreferrer" className="hover:text-purple-700 hover:underline">
                Privacy Policy
              </a>
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* RIGHT COLUMN: PURPLE HERO CARD WITH 3D MASCOT BANNER        */}
        {/* ============================================================ */}
        <div className="relative hidden lg:block w-full lg:w-[52%] xl:w-[54%] p-3 sm:p-4 lg:p-4 flex items-stretch justify-center bg-white">
          <div className="relative w-full h-full min-h-[380px] sm:min-h-[460px] lg:min-h-[580px] rounded-[24px] sm:rounded-[32px] overflow-hidden shadow-xl shadow-[#753c8d]/15 bg-[#542567] flex items-center justify-center">

            {/* The exact Hero Graphic Banner extracted from the image */}
            <img
              src={heroBanner}
              alt="Simplify Accounting, Grow Your Business. Manage invoices, customers, inventory, reports and more with Taxzilla. All in one place. Your Business Partner!"
              className="w-full h-full object-cover object-center select-none pointer-events-none transition-transform duration-700 hover:scale-[1.01]"
            />

            {/* Subtle interactive hover highlight layer */}
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/5 to-transparent opacity-0 hover:opacity-100 transition-opacity duration-500" />
          </div>
        </div>

      </div>
    </div>
  );
}
