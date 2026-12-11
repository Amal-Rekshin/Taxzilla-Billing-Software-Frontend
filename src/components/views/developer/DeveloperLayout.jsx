import {
  Activity,
  Bell,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Database,
  Eye,
  FileWarning,
  Flag,
  GitFork,
  Grid,
  HardDrive,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Mail,
  Menu,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  Shield,
  ShieldCheck,
  Siren,
  Sliders,
  Terminal,
  Users,
  X
} from 'lucide-react';
import { Suspense, useEffect, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import PageErrorBoundary from '../../common/PageErrorBoundary';
import TaxzillaLoader from '../../loading/TaxzillaLoader';
import useSchedulerPendingCount from '../scheduler/useSchedulerPendingCount';
import { useAuth } from '../../../context/AuthContext';
import api, { authStore } from '../../../services/api';

const NAV_GROUPS = [
  {
    group: 'Overview',
    items: [{ to: '/developer/dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    group: 'Developer tools',
    items: [{ to: '/developer/api-explorer', label: 'API Explorer', icon: Terminal }],
  },
  {
    group: 'Accounts',
    items: [
      { to: '/developer/owners', label: 'Owners', icon: Users },
      { to: '/developer/account-tree', label: 'Account Tree', icon: GitFork },
    ],
  },
  {
    group: 'Access control',
    items: [
      { to: '/developer/sidebar-access', label: 'Sidebar Access Control', icon: Sliders },
      { to: '/developer/permission-matrix', label: 'Permission Matrix', icon: Grid },
      { to: '/developer/templates', label: 'Permission Templates', icon: Shield },
      { to: '/developer/invoice-templates', label: 'Invoice Templates Preview', icon: Palette },
    ],
  },
  {
    group: 'Monitor',
    items: [
      { to: '/developer/health', label: 'Health', icon: Activity },
      { to: '/developer/logs', label: 'Logs & Errors', icon: FileWarning },
      { to: '/developer/alerts', label: 'Alerts', icon: Bell },
      { to: '/developer/support', label: 'Global Support', icon: LifeBuoy },
      { to: '/developer/help', label: 'Runbooks & Docs', icon: BookOpen },
    ],
  },
  {
    group: 'System Management',
    items: [
      { to: '/developer/jobs', label: 'Background Jobs', icon: Clock, badge: 'scheduler' },
      { to: '/developer/email-management', label: 'Email Management', icon: Mail },
    ],
  },
  {
    group: 'Data',
    items: [
      { to: '/developer/tenants', label: 'Tenants', icon: Building2 },
      { to: '/developer/backups', label: 'Backups', icon: HardDrive },
      { to: '/developer/integrity', label: 'Integrity Checker', icon: CheckCircle2 },
      { to: '/developer/data-explorer', label: 'Data Explorer', icon: Database },
    ],
  },
  {
    group: 'Product config',
    items: [
      { to: '/developer/plans', label: 'Plans & Pricing', icon: CreditCard },
      { to: '/developer/flags', label: 'Feature Flags', icon: Flag },
      { to: '/developer/controls', label: 'Emergency Controls', icon: Siren },
    ],
  },
  {
    group: 'Security',
    items: [{ to: '/developer/ip-allowlist', label: 'IP Allowlist', icon: ShieldCheck }],
  },
  {
    group: 'Settings',
    items: [{ to: '/developer/settings/print', label: 'Print Settings', icon: Printer }],
  },
];

function readViewAsSession() {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem('taxzilla_dev_view_as_session');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.expiresAt) return parsed;
    if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
      sessionStorage.removeItem('taxzilla_dev_view_as_session');
      sessionStorage.removeItem('taxzilla_dev_view_as_token');
      return null;
    }
    return parsed;
  } catch  {
    return null;
  }
}

function formatRemaining(expiresAt) {
  if (!expiresAt) return '30:00';
  const diff = Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
  const mins = Math.floor(diff / 60);
  const secs = diff % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function DeveloperLayout() {
  const auth = useAuth();
  const schedulerPending = useSchedulerPendingCount('developer');
  const location = useLocation();

  // Sidebar collapse state with localStorage persistence
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      return localStorage.getItem('taxzilla_dev_sidebar_collapsed') === 'true';
    } catch  {
      return false;
    }
  });

  // Mobile drawer state
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('taxzilla_dev_sidebar_collapsed', String(next));
      } catch  {}
      return next;
    });
  };

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const isDeveloper = Boolean(
    auth?.isDeveloper ||
    authStore.isDeveloper?.() ||
    authStore.getAccountType?.() === 'DEVELOPER' ||
    authStore.getUser()?.accountType === 'DEVELOPER' ||
    authStore.getUser()?.role === 'ROLE_DEVELOPER' ||
    authStore.getUser()?.role === 'DEVELOPER'
  );
  const isAuthenticated = Boolean(auth?.isAuthenticated || authStore.getToken());
  const [viewAsSession, setViewAsSession] = useState(() => readViewAsSession());
  const [countdown, setCountdown] = useState(() =>
    viewAsSession?.expiresAt ? formatRemaining(viewAsSession.expiresAt) : ''
  );
  const [activeControls, setActiveControls] = useState([]);

  useEffect(() => {
    if (!isAuthenticated || !isDeveloper) return undefined;
    let mounted = true;
    const loadControls = async () => {
      try {
        const ctrl = await api.dev?.controls?.get?.();
        if (!mounted || !ctrl) return;
        const active = [];
        if (ctrl.maintenanceMode) active.push('Maintenance Mode');
        if (ctrl.readOnlyMode) active.push('Global Read-Only');
        if (ctrl.jobsPaused) active.push('Jobs Paused');
        if (ctrl.notificationsPaused) active.push('Notifications Paused');
        setActiveControls(active);
      } catch  {}
    };
    loadControls();
    const poll = setInterval(loadControls, 30000);
    window.addEventListener('taxzilla-controls-changed', loadControls);
    return () => {
      mounted = false;
      clearInterval(poll);
      window.removeEventListener('taxzilla-controls-changed', loadControls);
    };
  }, [isAuthenticated, isDeveloper]);

  useEffect(() => {
    const syncSession = () => {
      const next = readViewAsSession();
      setViewAsSession(next);
      setCountdown(next?.expiresAt ? formatRemaining(next.expiresAt) : '');
    };
    window.addEventListener('taxzilla-view-as-changed', syncSession);
    window.addEventListener('storage', syncSession);
    return () => {
      window.removeEventListener('taxzilla-view-as-changed', syncSession);
      window.removeEventListener('storage', syncSession);
    };
  }, []);

  useEffect(() => {
    if (!viewAsSession?.expiresAt) return undefined;
    setCountdown(formatRemaining(viewAsSession.expiresAt));
    const timer = setInterval(() => {
      const rem = formatRemaining(viewAsSession.expiresAt);
      setCountdown(rem);
      if (rem === '00:00') {
        sessionStorage.removeItem('taxzilla_dev_view_as_session');
        sessionStorage.removeItem('taxzilla_dev_view_as_token');
        setViewAsSession(null);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [viewAsSession]);

  const handleEndViewAs = () => {
    try {
      sessionStorage.removeItem('taxzilla_dev_view_as_session');
      sessionStorage.removeItem('taxzilla_dev_view_as_token');
      window.dispatchEvent(new Event('taxzilla-view-as-changed'));
    } catch  {}
    setViewAsSession(null);
  };

  if (auth?.isLoading && authStore.getToken() && !isDeveloper) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-3 border-[#753C8D] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-400">Loading Developer Portal...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !isDeveloper) {
    return <Navigate to="/developer/login" replace />;
  }

  const handleLogout = () => {
    if (typeof auth?.requestLogout === 'function') {
      auth.requestLogout();
    } else {
      window.dispatchEvent(new CustomEvent('taxzilla_request_logout'));
    }
  };

  return (
    <div className="h-screen w-full bg-slate-950 text-slate-100 flex overflow-hidden relative">
      {/* Mobile Drawer Backdrop Overlay */}
      {mobileOpen && (
        <div
          role="button"
          tabIndex={0}
          aria-label="Close sidebar overlay"
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-40 lg:hidden animate-in fade-in duration-200"
          onClick={() => setMobileOpen(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' || e.key === 'Enter') setMobileOpen(false);
          }}
        />
      )}

      {/* Dark Console Sidebar */}
      <aside
        className={`bg-slate-900 border-r border-slate-800 flex flex-col shrink-0 h-full transition-all duration-300 ease-in-out z-50 lg:z-30 fixed lg:static inset-y-0 left-0 ${
          mobileOpen ? 'translate-x-0 shadow-2xl w-64' : '-translate-x-full lg:translate-x-0'
        } ${isCollapsed ? 'lg:w-20' : 'lg:w-64 w-64'}`}
      >
        <div
        onClick={toggleCollapse}
          className={`p-4 border-b border-slate-800 flex items-center ${
            isCollapsed ? 'lg:flex-col lg:justify-center lg:p-3 lg:gap-2 justify-between' : 'justify-between'
          }`}
        >
          <div className={`flex items-center gap-3 min-w-0 ${isCollapsed ? 'lg:justify-center' : ''}`}>
            <button
              type="button"
              // onClick={isCollapsed ? toggleCollapse : undefined}
              className={`w-9 h-9 rounded-xl bg-[#753C8D]/20 border border-[#753C8D]/40 text-[#85C041] flex items-center justify-center shrink-0 ${
                isCollapsed ? 'lg:cursor-pointer lg:hover:bg-[#753C8D]/30 transition' : ''
              }`}
              title={isCollapsed ? 'Expand sidebar' : 'Developer Portal'}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Developer Portal'}
            >
              <Terminal className="w-5 h-5" />
            </button>
            {(!isCollapsed || mobileOpen) && (
              <div className="min-w-0">
                <div className="text-sm font-black tracking-tight text-white truncate">Developer Portal</div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#85C041]">
                  Level 1 · Technical Mode
                </div>
              </div>
            )}
          </div>

          {/* Desktop collapse toggle button */}
          {/* <button
            type="button"
            onClick={toggleCollapse}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button> */}

          {/* Mobile close button */}
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
            title="Close sidebar"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav aria-label="Developer portal navigation" className="flex-1 p-3 space-y-4 overflow-y-auto">
          {NAV_GROUPS.filter((g) => g.items.length > 0).map((section) => (
            <div key={section.group}>
              {(!isCollapsed || mobileOpen) ? (
                <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {section.group}
                </div>
              ) : (
                <div className="my-2 border-t border-slate-800" />
              )}
              <div className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      title={isCollapsed && !mobileOpen ? item.label : undefined}
                      className={({ isActive }) =>
                        `relative flex items-center ${
                          isCollapsed && !mobileOpen ? 'justify-center px-2 py-2.5' : 'gap-2.5 px-3 py-2'
                        } rounded-xl text-xs font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#753C8D] ${
                          isActive
                            ? 'bg-[#753C8D] text-white shadow-sm font-bold'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {(!isCollapsed || mobileOpen) && <span className="truncate">{item.label}</span>}
                      {item.badge === 'scheduler' && schedulerPending > 0 ? (
                        <span
                          aria-label={`${schedulerPending} pending approvals`}
                          className={`${isCollapsed && !mobileOpen ? 'absolute translate-x-3 -translate-y-3' : 'ml-auto'} min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center`}
                        >
                          {schedulerPending}
                        </span>
                      ) : null}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-800">
          <button
            type="button"
            onClick={handleLogout}
            title="Sign Out"
            aria-label="Sign Out"
            className={`w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition ${
              isCollapsed && !mobileOpen ? 'px-2' : 'px-3'
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {(!isCollapsed || mobileOpen) ? (
              <span>Sign Out</span>
            ) : (
              <span className="sr-only">Sign Out</span>
            )}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Sleek Dark Console Header */}
        <header className="h-14 bg-slate-900 border-b border-slate-800 px-4 sm:px-6 flex items-center justify-between shrink-0 sticky top-0 z-20">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="lg:hidden p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              title="Open Navigation Menu"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={toggleCollapse}
              className="hidden lg:flex p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {isCollapsed ? <PanelLeftOpen className="w-5 h-5" /> : <PanelLeftClose className="w-5 h-5" />}
            </button>

            <span className="px-2.5 py-1 rounded-lg bg-emerald-950/60 border border-emerald-500/30 text-emerald-400 text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5 text-emerald-400" />
              Technical Console
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            </span>
          </div>
        </header>

        {activeControls.length > 0 && (
          <div
            role="alert"
            data-testid="dev-emergency-warning-banner"
            className="bg-rose-900/95 border-b border-rose-500/60 px-6 py-2 text-xs text-rose-100 flex items-center justify-between gap-4 font-semibold"
          >
            <div className="flex items-center gap-2.5">
              <Siren className="w-4 h-4 text-rose-300 shrink-0" />
              <span>
                Emergency Control Active: {activeControls.join(' · ')}
              </span>
            </div>
            {location.pathname !== '/developer/controls' && (
              <NavLink
                to="/developer/controls"
                className="px-2.5 py-1 rounded-lg bg-black/40 hover:bg-black/60 text-rose-200 border border-rose-400/40 text-[11px] font-bold transition inline-flex items-center gap-1"
              >
                Manage Controls →
              </NavLink>
            )}
          </div>
        )}
        {viewAsSession && (
          <div
            role="status"
            data-testid="view-as-banner"
            className="bg-indigo-900/90 border-b border-indigo-400/50 px-6 py-2.5 text-xs text-indigo-100 flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-2.5">
              <Eye className="w-4 h-4 text-indigo-300 shrink-0" />
              <span className="font-semibold">
                Viewing as {viewAsSession.targetAdminName || viewAsSession.targetAdminEmail || 'Admin'} (read-only)
              </span>
              {countdown && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-950/70 border border-indigo-400/30 font-mono text-[11px]">
                  {countdown}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleEndViewAs}
              className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer"
            >
              End
            </button>
          </div>
        )}
        <main className="flex-1 flex flex-col p-6 overflow-y-auto overflow-x-hidden min-w-0 min-h-0">
          <PageErrorBoundary homePath="/developer">
            <Suspense
              fallback={
                <div className="flex-1 w-full h-full min-h-[300px] flex items-center justify-center p-6">
                  <TaxzillaLoader message="Loading view..." fullScreen={false} />
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </PageErrorBoundary>
        </main>
      </div>
    </div>
  );
}
