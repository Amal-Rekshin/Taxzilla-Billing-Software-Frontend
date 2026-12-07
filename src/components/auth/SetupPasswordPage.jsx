import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, Lock } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import logo from '../../assets/Taxzilla_logo.jpg';
import api, { authStore } from '../../services/api';
import { isAdminEmail } from '../../utils/envUsers';

export default function SetupPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isTokenInvalid, setIsTokenInvalid] = useState(false);
  const [isCheckingToken, setIsCheckingToken] = useState(false);
  const [success, setSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [legalUrls, setLegalUrls] = useState({ termsUrl: '/terms', privacyUrl: '/privacy' });

  useEffect(() => {
    api.public?.getPlatformStatus?.().then((res) => {
      if (res?.termsUrl || res?.privacyUrl) {
        setLegalUrls({
          termsUrl: res.termsUrl || '/terms',
          privacyUrl: res.privacyUrl || '/privacy',
        });
      }
    }).catch(() => {});
  }, []);

  // Check token on initial load
  useEffect(() => {
    if (!token) {
      setError('Invalid or missing setup token. Please check your invitation link.');
      setIsTokenInvalid(true);
      return;
    }

    let isMounted = true;
    setIsCheckingToken(true);
    api.auth.verifySetupToken(token)
      .then((res) => {
        if (!isMounted) return;
        if (res && res.valid === false) {
          setError(res.reason || 'This setup link is invalid, expired, or has already been used.');
          setIsTokenInvalid(true);
        }
      })
      .catch(() => {
        // Fallback: don't block user if verify endpoint is unreachable
      })
      .finally(() => {
        if (isMounted) setIsCheckingToken(false);
      });

    return () => {
      isMounted = false;
    };
  }, [token]);

  // Password validation: min 10 chars, uppercase, lowercase, number, special char
  const hasMinLength = password.length >= 10;
  const hasUpper = /[A-Z]/.test(password);
  const hasLower = /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSpecial = /[@$!%*?&]/.test(password);
  const isMatch = password && password === confirmPassword;
  const isValid = hasMinLength && hasUpper && hasLower && hasDigit && hasSpecial && isMatch;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!token) {
      setError('Invalid or missing setup token. Please check your invitation link.');
      setIsTokenInvalid(true);
      return;
    }
    if (!isValid) {
      setError('Please satisfy all password complexity criteria.');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const res = await api.auth.setup({ token, password });
      setSuccess(true);
      window.dispatchEvent(new CustomEvent('taxzilla_auth_changed'));
      setTimeout(() => {
        const user = res?.user || authStore.getUser();
        if (user?.accountType === 'DEVELOPER' || user?.role === 'ROLE_DEVELOPER' || user?.role === 'DEVELOPER') {
          navigate('/developer/dashboard', { replace: true });
        } else if (user?.accountType === 'OWNER' || user?.role === 'ROLE_OWNER' || user?.role === 'OWNER') {
          navigate('/owner/dashboard', { replace: true });
        } else if (user?.accountType === 'SUPER_ADMIN' || user?.role === 'ROLE_SUPER_ADMIN' || user?.role === 'SUPER_ADMIN') {
          navigate('/super-admin/dashboard', { replace: true });
        } else if (
          user?.accountType === 'ADMIN' ||
          user?.role === 'ROLE_ADMIN' ||
          user?.roleId === 'ROLE_ADMIN' ||
          user?.role === 'Admin' ||
          isAdminEmail(user?.email)
        ) {
          navigate('/admin-console', { replace: true });
        } else {
          navigate('/home', { replace: true });
        }
      }, 1500);
    } catch (err) {
      const rawMsg = err?.message || '';
      if (
        rawMsg.includes('INVALID CREDENTIAL') ||
        rawMsg.includes('token') ||
        rawMsg.includes('expired') ||
        rawMsg.includes('used')
      ) {
        setError('This invitation or setup link is invalid, has expired, or has already been used. If your account is already active, please log in.');
        setIsTokenInvalid(true);
      } else {
        setError(rawMsg || 'Failed to complete setup. Please check your invitation link or try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <img className="mx-auto h-16 w-auto rounded-xl shadow-sm" src={logo} alt="Taxzilla Accounts Solutions" />
        <h2 className="mt-4 text-2xl font-extrabold text-slate-900 tracking-tight">Set Up Your Account</h2>
        <p className="mt-1 text-xs text-slate-500">Create a secure password to activate your account</p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-white py-8 px-6 shadow-xl rounded-2xl border border-slate-200">
          {success ? (
            <div className="text-center space-y-4 py-4">
              <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto border border-emerald-100">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Setup Completed!</h3>
              <p className="text-xs text-slate-500">Your account is activated. Redirecting you to your workspace...</p>
            </div>
          ) : isTokenInvalid ? (
            <div className="space-y-4 text-center py-2">
              <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto border border-amber-200">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Link Expired or Already Used</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {error || 'This invitation or setup link is invalid, has expired, or has already been used to activate an account.'}
              </p>
              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="w-full py-2.5 px-4 bg-[#753c8d] text-white text-xs font-semibold rounded-xl hover:bg-[#633277] transition flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <span>Go to Sign In</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/forgot-password')}
                  className="w-full py-2 px-4 bg-slate-100 text-slate-700 text-xs font-medium rounded-xl hover:bg-slate-200 transition cursor-pointer"
                >
                  Forgot Password / Request Reset
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {error && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">New Password</label>
                <div className="mt-1 relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="block w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-blue-500 focus:border-blue-500 outline-none"
                    placeholder="Enter new password"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">Confirm Password</label>
                <div className="mt-1 relative rounded-xl shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="block w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-blue-500 focus:border-blue-500 outline-none"
                    placeholder="Re-enter password"
                    required
                  />
                </div>
              </div>

              {/* Password complexity checklist */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs space-y-1.5">
                <span className="font-semibold text-slate-600 block mb-1">Password Requirements:</span>
                <div className={`flex items-center gap-2 ${hasMinLength ? 'text-emerald-700 font-medium' : 'text-slate-500'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${hasMinLength ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  At least 10 characters long
                </div>
                <div className={`flex items-center gap-2 ${hasUpper ? 'text-emerald-700 font-medium' : 'text-slate-500'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${hasUpper ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  At least 1 uppercase letter (A-Z)
                </div>
                <div className={`flex items-center gap-2 ${hasLower ? 'text-emerald-700 font-medium' : 'text-slate-500'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${hasLower ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  At least 1 lowercase letter (a-z)
                </div>
                <div className={`flex items-center gap-2 ${hasDigit ? 'text-emerald-700 font-medium' : 'text-slate-500'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${hasDigit ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  At least 1 number (0-9)
                </div>
                <div className={`flex items-center gap-2 ${hasSpecial ? 'text-emerald-700 font-medium' : 'text-slate-500'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${hasSpecial ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  At least 1 special character (@$!%*?&)
                </div>
                <div className={`flex items-center gap-2 ${isMatch ? 'text-emerald-700 font-medium' : 'text-slate-500'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${isMatch ? 'bg-emerald-500' : 'bg-slate-300'}`} />
                  Passwords match
                </div>
              </div>

              <button
                type="submit"
                disabled={!isValid || isLoading || isCheckingToken}
                className="w-full flex justify-center py-2.5 px-4 border border-transparent rounded-xl shadow-sm text-xs font-semibold text-white bg-[#753C8D] hover:bg-[#633377] focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-purple-500 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
              >
                {isLoading ? 'Activating Account...' : 'Set Password & Activate'}
              </button>

              <p className="text-center text-[11px] text-slate-400 mt-3">
                By activating your account, you agree to our{' '}
                <a href={legalUrls.termsUrl} target="_blank" rel="noreferrer" className="text-[#753C8D] hover:underline font-semibold">Terms of Service</a>
                {' '}and{' '}
                <a href={legalUrls.privacyUrl} target="_blank" rel="noreferrer" className="text-[#753C8D] hover:underline font-semibold">Privacy Policy</a>.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
