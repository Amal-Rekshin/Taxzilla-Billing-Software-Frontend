import { ArrowLeft, FileText, Lock, Menu, Printer, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import brandLogo from '../../../assets/login_brand_logo.png';
import { authStore } from '../../../services/api';

export default function LegalHeader({ activeDoc = 'terms' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const token = authStore.getToken();
  const user = authStore.getUser();
  const isAuthed = Boolean(token && user);

  const getDashboardPath = () => {
    if (!isAuthed) return '/login';
    const accType = user?.accountType || user?.role || '';
    if (accType === 'DEVELOPER' || user?.role === 'ROLE_DEVELOPER') return '/developer/dashboard';
    if (accType === 'OWNER' || user?.role === 'ROLE_OWNER') return '/owner/dashboard';
    if (accType === 'SUPER_ADMIN' || user?.role === 'ROLE_SUPER_ADMIN' || user?.roleName === 'SUPER_ADMIN') return '/super-admin/dashboard';
    if (accType === 'ADMIN' || user?.roleId === 'ROLE_ADMIN' || user?.role === 'Admin') return '/admin-console';
    return '/home';
  };

  const handleBack = () => {
    navigate(getDashboardPath());
  };

  const isTerms = activeDoc === 'terms' || location.pathname.includes('terms');
  const isPrivacy = activeDoc === 'privacy' || location.pathname.includes('privacy');

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-xs transition-all">
      <div className="mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 sm:h-20">
          {/* Left: Brand Logo & Title */}
          <div className="flex items-center gap-4">
            <Link to={isAuthed ? getDashboardPath() : '/login'} className="flex items-center gap-3 group focus:outline-hidden">
              <img
                src={brandLogo}
                alt="Taxzilla Logo"
                className="h-8 sm:h-10 w-auto object-contain transition-transform group-hover:scale-102"
              />
            </Link>
            <div className="hidden md:flex items-center gap-2 pl-3 border-l border-slate-200">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Legal & Compliance
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                Official Draft
              </span>
            </div>
          </div>

          {/* Center: Legal Navigation Tabs */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-100/80 p-1 rounded-xl border border-slate-200/60">
            <Link
              to="/terms-of-service"
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                isTerms
                  ? 'bg-white text-[#753C8D] shadow-xs border border-purple-100'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
              }`}
            >
              <FileText className={`w-3.5 h-3.5 ${isTerms ? 'text-[#753C8D]' : 'text-slate-400'}`} />
              <span>Terms of Service</span>
            </Link>

            <Link
              to="/privacy-policy"
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                isPrivacy
                  ? 'bg-white text-[#753C8D] shadow-xs border border-purple-100'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
              }`}
            >
              <Lock className={`w-3.5 h-3.5 ${isPrivacy ? 'text-[#753C8D]' : 'text-slate-400'}`} />
              <span>Privacy Policy</span>
            </Link>
          </nav>

          {/* Right: Actions */}
          <div className="hidden sm:flex items-center gap-3">
            <button
              type="button"
              onClick={() => window.print()}
              title="Print or save as PDF"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200/80 transition cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Print Document</span>
            </button>

            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold text-white bg-[#753C8D] hover:bg-[#632D78] active:scale-98 shadow-xs shadow-purple-900/10 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isAuthed ? 'Back to App' : 'Back to Login'}</span>
            </button>
          </div>

          {/* Mobile menu trigger */}
          <div className="flex sm:hidden items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 border border-slate-200"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile dropdown */}
        {mobileMenuOpen && (
          <div className="sm:hidden border-t border-slate-200 py-3 space-y-2">
            <div className="flex flex-col gap-1 pb-2 border-b border-slate-200/70">
              <Link
                to="/terms-of-service"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold ${
                  isTerms ? 'bg-purple-50 text-[#753C8D]' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Terms of Service</span>
              </Link>
              <Link
                to="/privacy-policy"
                onClick={() => setMobileMenuOpen(false)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold ${
                  isPrivacy ? 'bg-purple-50 text-[#753C8D]' : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Lock className="w-4 h-4" />
                <span>Privacy Policy</span>
              </Link>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  window.print();
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleBack();
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white bg-[#753C8D] hover:bg-[#632D78] transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{isAuthed ? 'Dashboard' : 'Login'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
