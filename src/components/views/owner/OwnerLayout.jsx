import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarClock,
  ChevronDown,
  CreditCard,
  Crown,
  FileSearch,
  Grid,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Printer,
  Receipt,
  Settings,
  Shield,
  Sliders,
  Terminal,
  TicketPercent,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { Suspense, useEffect, useRef, useState } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import PageErrorBoundary from '../../common/PageErrorBoundary';
import TaxzillaLoader from '../../loading/TaxzillaLoader';
import useSchedulerPendingCount from '../scheduler/useSchedulerPendingCount';
import { useAuth } from '../../../context/AuthContext';
import { authStore } from '../../../services/api';
import OwnerNotificationBell from './OwnerNotificationBell';

const OWNER_NAV_GROUPS = [
  {
    group: 'Overview',
    items: [{ to: '/owner/dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    group: 'Super Admins',
    items: [
      { to: '/owner/super-admins', label: 'All Super Admins', icon: Users },
      { to: '/owner/admin-ownership', label: 'Admin Ownership', icon: Building2 },
      { to: '/owner/super-admin-activity', label: 'Super Admin Activity', icon: Activity },
    ],
  },
  {
    group: 'Access control',
    items: [
      { to: '/owner/sidebar-access', label: 'Sidebar Access Control', icon: Sliders },
      { to: '/owner/templates', label: 'Permission Templates', icon: Shield },
      { to: '/owner/invoice-templates', label: 'Invoice Templates Preview', icon: Palette },
      { to: '/owner/permission-matrix', label: 'Permission Matrix', icon: Grid },
      { to: '/owner/menu-catalog', label: 'Menu Catalog', icon: Sliders },
    ],
  },
  {
    group: 'Platform business',
    items: [
      { to: '/owner/plans', label: 'Plans & Pricing', icon: CreditCard },
      { to: '/owner/coupons', label: 'Coupons', icon: TicketPercent },
      { to: '/owner/billing', label: 'Billing & Payments', icon: Receipt },
      { to: '/owner/payment-gateway', label: 'Payment Gateway', icon: CreditCard },
      { to: '/owner/analytics', label: 'Analytics', icon: BarChart3 },
      { to: '/owner/communication', label: 'Communication Center', icon: Megaphone },
      { to: '/owner/support', label: 'Support & Help', icon: LifeBuoy },
      { to: '/owner/help', label: 'Runbooks & Docs', icon: BookOpen },
    ],
  },
  {
    group: 'Oversight',
    items: [
      { to: '/owner/audit', label: 'Audit Trail', icon: FileSearch },
      { to: '/owner/api-explorer', label: 'API Explorer', icon: Terminal },
      { to: '/owner/developer-activity', label: 'Developer Activity', icon: Terminal },
      { to: '/owner/notifications', label: 'Notifications', icon: Bell },
    ],
  },
  {
    group: 'System Management',
    items: [
      { to: '/owner/scheduled-jobs', label: 'Scheduled Jobs', icon: CalendarClock, badge: 'scheduler' },
      { to: '/owner/email-management', label: 'Email Management', icon: Mail },
    ],
  },
  {
    group: 'Settings',
    items: [
      { to: '/owner/settings', label: 'Platform Settings', icon: Settings },
    ],
  },
];

export default function OwnerLayout() {
  const auth = useAuth();
  const schedulerPending = useSchedulerPendingCount('owner');
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  // Sidebar collapsed state with localStorage persistence
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      return localStorage.getItem('taxzilla_owner_sidebar_collapsed') === 'true';
    } catch  {
      return false;
    }
  });

  // Mobile drawer open state
  const [mobileOpen, setMobileOpen] = useState(false);

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('taxzilla_owner_sidebar_collapsed', String(next));
      } catch  {}
      return next;
    });
  };

  const isOwner = Boolean(
    auth?.isOwner ||
    authStore.isOwner?.() ||
    authStore.getAccountType?.() === 'OWNER' ||
    authStore.getUser()?.accountType === 'OWNER' ||
    authStore.getUser()?.role === 'ROLE_OWNER' ||
    authStore.getUser()?.role === 'OWNER'
  );

  const isDeveloper = Boolean(
    auth?.isDeveloper ||
    authStore.isDeveloper?.() ||
    authStore.getAccountType?.() === 'DEVELOPER' ||
    authStore.getUser()?.accountType === 'DEVELOPER' ||
    authStore.getUser()?.role === 'ROLE_DEVELOPER' ||
    authStore.getUser()?.role === 'DEVELOPER'
  );

  const isOwnerOrDev = isOwner || isDeveloper;
  const isAuthenticated = Boolean(auth?.isAuthenticated || authStore.getToken());

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
    setMobileOpen(false);
  }, [location.pathname]);

  if (auth?.isLoading && authStore.getToken() && !isOwnerOrDev) {
    return (
      <div className="h-full w-full min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-3 border-[#753C8D] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-500">Loading Owner Panel...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !isOwnerOrDev) {
    if (authStore.isSuperAdmin?.() || authStore.getAccountType?.() === 'SUPER_ADMIN' || authStore.getUser()?.accountType === 'SUPER_ADMIN') {
      return <Navigate to="/super-admin/dashboard" replace />;
    }
    return <Navigate to="/login" replace />;
  }

  const handleLogout = () => {
    setMenuOpen(false);
    if (typeof auth?.requestLogout === 'function') {
      auth.requestLogout();
    } else {
      window.dispatchEvent(new CustomEvent('taxzilla_request_logout'));
    }
  };

  const userDisplayName = auth?.user?.name || authStore.getUser()?.name || 'Platform Owner';
  const userDisplayEmail = auth?.user?.email || authStore.getUser()?.email || 'bob@example.com';
  const initial = userDisplayName.charAt(0).toUpperCase();

  return (
    <div className="h-screen w-full bg-slate-50 text-slate-900 flex overflow-hidden relative">
      {/* Mobile Drawer Backdrop Overlay */}
      {mobileOpen && (
        <div
          role="button"
          tabIndex={0}
          aria-label="Close sidebar overlay"
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-40 lg:hidden animate-in fade-in duration-200"
          onClick={() => setMobileOpen(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' || e.key === 'Enter') setMobileOpen(false);
          }}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`bg-white border-r border-slate-200 flex flex-col shrink-0 h-screen transition-all duration-300 ease-in-out z-50 lg:z-30 fixed lg:static inset-y-0 left-0 ${
          mobileOpen ? 'translate-x-0 shadow-2xl w-64' : '-translate-x-full lg:translate-x-0'
        } ${isCollapsed ? 'lg:w-20' : 'lg:w-64 w-64'}`}
      >
        <div
          className={`p-4 border-b border-slate-200 flex items-center ${
            isCollapsed ? 'lg:flex-col lg:justify-center lg:p-3 lg:gap-2 justify-between' : 'justify-between'
          }`}
        >
          <div className={`flex items-center gap-3 min-w-0 ${isCollapsed ? 'lg:justify-center' : ''}`}>
            <button
              type="button"
              onClick={isCollapsed ? toggleCollapse : undefined}
              className={`w-9 h-9 rounded-xl bg-[#753C8D]/10 border border-[#753C8D]/20 text-[#753C8D] flex items-center justify-center font-bold shrink-0 ${
                isCollapsed ? 'lg:cursor-pointer lg:hover:bg-[#753C8D]/20 transition' : ''
              }`}
              title={isCollapsed ? 'Expand sidebar' : 'Owner Panel'}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Owner Panel'}
            >
              <Crown className="w-5 h-5" />
            </button>
            {(!isCollapsed || mobileOpen) && (
              <div className="flex flex-col min-w-0">
                <span className="text-sm font-black tracking-tight text-slate-900 truncate">Owner Panel</span>
                <span className="text-[10px] font-bold text-[#85C041] uppercase tracking-wider">Taxzilla Core</span>
              </div>
            )}
          </div>

          {/* Desktop collapse toggle button */}
          <button
            type="button"
            onClick={toggleCollapse}
            className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {isCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>

          {/* Mobile close drawer button */}
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            title="Close sidebar"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav aria-label="Owner panel navigation" className="flex-1 p-3 space-y-4 overflow-y-auto">
          {OWNER_NAV_GROUPS.filter((g) => g.items.length > 0).map((section) => (
            <div key={section.group}>
              {(!isCollapsed || mobileOpen) ? (
                <div className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {section.group}
                </div>
              ) : (
                <div className="my-2 border-t border-slate-100" />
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
                        } rounded-xl text-xs font-semibold transition ${
                          isActive
                            ? 'bg-[#753C8D] text-white shadow-xs font-bold'
                            : 'text-slate-600 hover:bg-purple-50 hover:text-[#753C8D]'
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

        <div className="p-3 border-t border-slate-200">
          <button
            type="button"
            onClick={handleLogout}
            title="Sign Out"
            aria-label="Sign Out"
            className={`w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition ${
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

      {/* Main Container */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between shrink-0 sticky top-0 z-20">
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Mobile menu drawer toggle button */}
            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
              title="Open Navigation Menu"
              aria-label="Open Navigation Menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Desktop collapse/expand toggle button */}
            <button
              type="button"
              onClick={toggleCollapse}
              className="hidden lg:flex p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
              title={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {isCollapsed ? <PanelLeftOpen className="w-5 h-5" /> : <PanelLeftClose className="w-5 h-5" />}
            </button>

            <span className="px-2.5 py-1 rounded-lg bg-purple-50 border border-purple-200 text-[#753C8D] text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5">
              <Crown className="w-3.5 h-3.5 text-[#753C8D]" />
              Platform Owner Console
              <span className="w-1.5 h-1.5 rounded-full bg-[#85C041]" />
            </span>
          </div>

          <div className="flex items-center gap-3">
            {/* Notification Bell (Step 9) */}
            <OwnerNotificationBell />

            {/* Account Menu */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-xl hover:bg-slate-100 border border-slate-200 cursor-pointer transition"
                aria-haspopup="true"
                aria-expanded={menuOpen}
              >
                <div className="w-8 h-8 rounded-lg bg-[#753C8D]/10 text-[#753C8D] font-black text-xs flex items-center justify-center border border-[#753C8D]/20">
                  {initial}
                </div>
                <div className="text-left hidden sm:block">
                  <div className="text-xs font-bold text-slate-900 leading-tight">{userDisplayName}</div>
                  <div className="text-[10px] text-slate-500 font-medium leading-tight">Owner</div>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-white rounded-2xl border border-slate-200 shadow-lg py-2 z-50 animate-in fade-in slide-in-from-top-1">
                  <div className="px-4 py-2 border-b border-slate-100">
                    <p className="text-xs font-bold text-slate-900 truncate">{userDisplayName}</p>
                    <p className="text-[11px] text-slate-500 truncate">{userDisplayEmail}</p>
                  </div>

                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        navigate('/owner/account');
                      }}
                      className="w-full text-left px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2 cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4 text-slate-400" />
                      My Account & Security
                    </button>
                  </div>

                  <div className="pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full text-left px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Content Body */}
        <main className="flex-1 flex flex-col p-6 overflow-y-auto overflow-x-hidden min-w-0 min-h-0">
          <PageErrorBoundary homePath="/owner">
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
