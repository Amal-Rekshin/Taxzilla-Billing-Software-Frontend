import { createElement, lazy, Profiler, Suspense, useEffect, useRef, useState } from 'react';
import { env } from './config/env';
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { DocumentNumberNotice } from './components/common/DocumentNumberHint';
import DocumentHydrationGate from './components/common/DocumentHydrationGate';
import FreshDocumentRoute from './components/common/FreshDocumentRoute';
import UnsavedWorkGuard from './components/common/UnsavedWorkGuard';
import { confirmLosingWork } from './utils/unsavedForms';
import Sidebar from './components/Sidebar';
import TopHeader from './components/TopHeader';
import LoginPage from './components/auth/LoginPage';
import { RequirePermission, RequireRole } from './components/auth/PermissionGuards';
import BroadcastAnnouncementBanner from './components/common/BroadcastAnnouncementBanner';
import SignOutConfirmModal from './components/common/SignOutConfirmModal';
import SystemStatusBanner from './components/common/SystemStatusBanner';
import BackendConnectionIndicator from './components/common/BackendConnectionIndicator';
import TrialStatusBanner from './components/subscription/TrialStatusBanner';
import TrialExpiredBanner from './components/subscription/TrialExpiredBanner';
import ReadOnlyModeBanner from './components/subscription/ReadOnlyModeBanner';
import SubscriptionAccessGuard from './components/subscription/SubscriptionAccessGuard';
import ReadOnlyPageGuard from './components/subscription/ReadOnlyPageGuard';
import LiveExpiryCountdown from './components/common/LiveExpiryCountdown';
import { isSubDayExpiry, parseExpiryTargetMs } from './utils/expiryCountdown';
import { useAuth } from './context/AuthContext';
import { isAdminEmail } from './utils/envUsers';
import {
  broadcastCrossTabLogout,
  clearLastActivity,
  CROSS_TAB_LOGOUT_EVENT_KEY,
  formatIdleExpirationMessage,
  getConfiguredTimeoutMinutes,
  isIdleExpiredNow,
} from './utils/idleSession';
import { recordLoginAndResolveHome } from './utils/postLogin';
import { useFinancialYear } from './utils/financialYearStore';
import { prefetchRoute, registerRoutePrefetch } from './utils/routePrefetch';

// A loaded view renders directly (no Suspense fallback: React keeps a shown fallback for >= 300 ms); `preload` loads it
// early, e.g. the view of the URL the app opens on.
const lazyWithRetry = (factory) => {
  let loaded = null;
  let pending = null;
  const load = () => (pending ||= factory().then((m) => { loaded = m; return m; }, (e) => { pending = null; throw e; }));
  const Lazy = lazy(async () => {
    try {
      return await load();
    } catch (err) {
      const isDynamicImportError =
        err?.message?.includes('Importing a module script failed') ||
        err?.message?.includes('Outdated Optimize Dep') ||
        err?.message?.includes('dynamically imported module') ||
        err?.message?.includes('Loading chunk') ||
        err?.name === 'ChunkLoadError';
      if (isDynamicImportError && typeof window !== 'undefined') {
        const retryKey = `taxzilla_reload_${window.location.pathname}`;
        if (!sessionStorage.getItem(retryKey)) {
          sessionStorage.setItem(retryKey, '1');
          window.location.reload();
          return new Promise(() => { });
        }
        sessionStorage.removeItem(retryKey);
      }
      throw err;
    }
  });
  // Already loading (preloaded): wait with a state update instead of suspending, so the page shows as soon as it is
  // ready. Not started (or failed): React.lazy as before (retry/reload and error boundaries unchanged).
  const View = (props) => {
    const [state, setState] = useState(() => (loaded ? 'ready' : pending ? 'waiting' : 'lazy'));
    useEffect(() => {
      if (state !== 'waiting' || loaded) return undefined;
      let live = true;
      pending.then(() => live && setState('ready'), () => live && setState('lazy'));
      return () => { live = false; };
    }, [state]);
    if (loaded) return createElement(loaded.default, props);
    return state === 'waiting' ? createElement(ViewLoadingFallback) : createElement(Lazy, props);
  };
  View.preload = load;
  return View;
};

// Lazy load secondary views & creation screens
const DashboardPage = lazyWithRetry(() => import('./features/dashboard/components/DashboardPage'));
const CreateSaleInvoiceFull = lazyWithRetry(() => import('./components/views/sales/CreateSaleInvoiceFull'));
const CreateProformaInvoiceFull = lazyWithRetry(() => import('./components/views/sales/CreateProformaInvoiceFull'));
const CreateCreditNoteFull = lazyWithRetry(() => import('./components/views/sales/CreateCreditNoteFull'));
const CreateDeliveryChallanFull = lazyWithRetry(() => import('./components/views/sales/CreateDeliveryChallanFull'));
const CreateEstimateFull = lazyWithRetry(() => import('./components/views/sales/CreateEstimateFull'));
const CreateSaleOrderFull = lazyWithRetry(() => import('./components/views/sales/CreateSaleOrderFull'));
const CreatePurchaseBillFull = lazyWithRetry(() => import('./components/views/purchases/CreatePurchaseBillFull'));
const CreatePurchaseOrderFull = lazyWithRetry(() => import('./components/views/purchases/CreatePurchaseOrderFull'));
const CreatePaymentOutModal = lazyWithRetry(() => import('./components/views/purchases/CreatePaymentOutModal'));
const AddExpenseFullPage = lazyWithRetry(() => import('./components/views/reports/AddExpenseFullPage'));

const SalesGraphView = lazyWithRetry(() => import('./components/views/sales/SalesGraphView'));
const PartiesSubView = lazyWithRetry(() => import('./components/views/PartiesSubView'));
const ItemsView = lazyWithRetry(() => import('./components/views/ItemsView'));
const SaleSubView = lazyWithRetry(() => import('./components/views/SaleSubView'));
const PurchaseSubView = lazyWithRetry(() => import('./components/views/PurchaseSubView'));
const CashBankSubView = lazyWithRetry(() => import('./components/views/CashBankSubView'));
const AccountingSubView = lazyWithRetry(() => import('./components/views/AccountingSubView'));
const ReportsView = lazyWithRetry(() => import('./components/views/ReportsView'));
const SyncSubView = lazyWithRetry(() => import('./components/views/SyncSubView'));
const UtilitiesSubView = lazyWithRetry(() => import('./components/views/UtilitiesSubView'));

// Item 12: hovering a menu entry starts loading that section (same modules as the lazy views above, so same chunks).
registerRoutePrefetch(['home'], DashboardPage.preload);
registerRoutePrefetch(['parties', 'party-details', 'loyalty-points', 'taxzilla-network', 'whatsapp-connect'], PartiesSubView.preload);
registerRoutePrefetch(['items', 'item-categories', 'item-units', 'godown-management'], ItemsView.preload);
registerRoutePrefetch(['sale', 'sale-invoices', 'estimate-quotation', 'proforma-invoice', 'payment-in', 'sale-order', 'delivery-challan', 'sale-return', 'job-work-out', 'taxzilla-pos'], SaleSubView.preload);
registerRoutePrefetch(['purchase', 'payment-out', 'expenses', 'purchase-order', 'purchase-return'], PurchaseSubView.preload);
registerRoutePrefetch(['cashBank', 'cash-in-hand', 'cheques', 'loan-accounts'], CashBankSubView.preload);
registerRoutePrefetch(['accounting', 'chart-of-accounts', 'journal-entries', 'account-statements'], AccountingSubView.preload);
registerRoutePrefetch(['reports'], ReportsView.preload);
// The view of the URL the app opens on loads with the app code, not after the shell has rendered.
if (typeof window !== 'undefined') prefetchRoute(window.location.pathname);
const ImportItemsView = lazyWithRetry(() => import('./components/views/utilities/ImportItemsView'));
const ImportPartiesView = lazyWithRetry(() => import('./components/views/utilities/ImportPartiesView'));
const SettingsView = lazyWithRetry(() => import('./components/views/SettingsView'));
const InvoiceTemplateGallery = lazyWithRetry(() => import('./templates/gallery/InvoiceTemplateGallery'));
const InvoiceTemplateDesigner = lazyWithRetry(() => import('./templates/designer/InvoiceTemplateDesigner'));
const BillingView = lazyWithRetry(() => import('./components/views/admin/BillingView'));
const EditProfileView = lazyWithRetry(() => import('./components/views/settings/EditProfileView'));
const AdminConsoleView = lazyWithRetry(() => import('./components/views/admin-console/AdminConsoleView'));
const SetupPasswordPage = lazyWithRetry(() => import('./components/auth/SetupPasswordPage'));
const ForgotPasswordPage = lazyWithRetry(() => import('./components/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazyWithRetry(() => import('./components/auth/ResetPasswordPage'));
const SignOutPage = lazyWithRetry(() => import('./components/auth/SignOutPage'));
const SuperAdminLayout = lazyWithRetry(() => import('./components/views/superadmin/SuperAdminLayout'));
const AdminListView = lazyWithRetry(() => import('./components/views/superadmin/AdminListView'));
const PlansSubscriptionsView = lazyWithRetry(() => import('./components/views/superadmin/PlansSubscriptionsView'));
const PlatformPaymentsView = lazyWithRetry(() => import('./components/views/superadmin/PlatformPaymentsView'));
const PlatformBillingView = lazyWithRetry(() => import('./components/views/superadmin/PlatformBillingView'));
const GlobalUsersView = lazyWithRetry(() => import('./components/views/superadmin/GlobalUsersView'));
const GlobalAuditLogsView = lazyWithRetry(() => import('./components/views/superadmin/GlobalAuditLogsView'));
const SuperAdminDashboardView = lazyWithRetry(() => import('./components/views/superadmin/SuperAdminDashboardView'));
const SuperAdminAccountView = lazyWithRetry(() => import('./components/views/superadmin/SuperAdminAccountView'));
const SuperAdminPaymentGatewayView = lazyWithRetry(() => import('./components/views/superadmin/SuperAdminPaymentGatewayView'));
const OwnerPlatformPaymentGatewayView = lazyWithRetry(() => import('./components/views/owner/OwnerPlatformPaymentGatewayView'));
const CommunicationCenterView = lazyWithRetry(() => import('./components/views/superadmin/CommunicationCenterView'));
const MaintenancePageView = lazyWithRetry(() => import('./components/common/MaintenancePageView'));
const UserReportsView = lazyWithRetry(() => import('./components/views/support/UserReportsView'));
const AdminReportsView = lazyWithRetry(() => import('./components/views/admin-console/AdminReportsView'));
const CustomerSupportView = lazyWithRetry(() => import('./components/views/superadmin/CustomerSupportView'));
const SupportCenter = lazyWithRetry(() => import('./features/support/SupportCenter'));
const SupportDeskRoute = lazyWithRetry(() => import('./features/support/SupportDeskRoute'));
const SuspendedSupportPortalView = lazyWithRetry(() => import('./components/views/support/SuspendedSupportPortalView'));
const PlatformAnalyticsView = lazyWithRetry(() => import('./components/views/superadmin/PlatformAnalyticsView'));
const HelpDocumentationView = lazyWithRetry(() => import('./components/views/superadmin/HelpDocumentationView'));
const RoleHierarchyGovernanceView = lazyWithRetry(() => import('./components/views/superadmin/RoleHierarchyGovernanceView'));
const DeveloperLayout = lazyWithRetry(() => import('./components/views/developer/DeveloperLayout'));
const DeveloperLoginView = lazyWithRetry(() => import('./components/views/developer/DeveloperLoginView'));
const DeveloperDashboardView = lazyWithRetry(() => import('./components/views/developer/DeveloperDashboardView'));
const DeveloperOwnersView = lazyWithRetry(() => import('./components/views/developer/DeveloperOwnersView'));
const DeveloperAccountTreeView = lazyWithRetry(() => import('./components/views/developer/DeveloperAccountTreeView'));
const DeveloperIpAllowlistView = lazyWithRetry(() => import('./components/views/developer/DeveloperIpAllowlistView'));
const DeveloperHealthView = lazyWithRetry(() => import('./components/views/developer/DeveloperHealthView'));
const DeveloperLogsView = lazyWithRetry(() => import('./components/views/developer/DeveloperLogsView'));
const DeveloperJobsView = lazyWithRetry(() => import('./components/views/developer/DeveloperJobsView'));
const DeveloperAlertsView = lazyWithRetry(() => import('./components/views/developer/DeveloperAlertsView'));
const DeveloperTenantsView = lazyWithRetry(() => import('./components/views/developer/DeveloperTenantsView'));
const DeveloperBackupsView = lazyWithRetry(() => import('./components/views/developer/DeveloperBackupsView'));
const DeveloperIntegrityView = lazyWithRetry(() => import('./components/views/developer/DeveloperIntegrityView'));
const DeveloperDataExplorerView = lazyWithRetry(() => import('./components/views/developer/DeveloperDataExplorerView'));
const DeveloperFeatureFlagsView = lazyWithRetry(() => import('./components/views/developer/DeveloperFeatureFlagsView'));
const DeveloperEmergencyControlsView = lazyWithRetry(() => import('./components/views/developer/DeveloperEmergencyControlsView'));
const DeveloperEmailManagementView = lazyWithRetry(() => import('./components/views/developer/DeveloperEmailManagementView'));
const DeveloperSettingsView = lazyWithRetry(() => import('./components/views/developer/DeveloperSettingsView'));
const ApiExplorerView = lazyWithRetry(() => import('./components/views/developer/api-explorer/ApiExplorerView'));
const OwnerLayout = lazyWithRetry(() => import('./components/views/owner/OwnerLayout'));
const OwnerDashboardView = lazyWithRetry(() => import('./components/views/owner/OwnerDashboardView'));
const OwnerEmailManagementView = lazyWithRetry(() => import('./components/views/owner/OwnerEmailManagementView'));
const OwnerSuperAdminsView = lazyWithRetry(() => import('./components/views/owner/OwnerSuperAdminsView'));
const OwnerPermissionTemplatesView = lazyWithRetry(() => import('./components/views/owner/OwnerPermissionTemplatesView'));
const OwnerPermissionMatrixView = lazyWithRetry(() => import('./components/views/owner/OwnerPermissionMatrixView'));
const OwnerAdminReassignmentView = lazyWithRetry(() => import('./components/views/owner/OwnerAdminReassignmentView'));
const OwnerAnalyticsView = lazyWithRetry(() => import('./components/views/owner/OwnerAnalyticsView'));
const OwnerPlansView = lazyWithRetry(() => import('./components/views/owner/OwnerPlansView'));
const OwnerCouponsView = lazyWithRetry(() => import('./components/views/owner/OwnerCouponsView'));
const OwnerAuditTrailView = lazyWithRetry(() => import('./components/views/owner/OwnerAuditTrailView'));
const OwnerDeveloperActivityView = lazyWithRetry(() => import('./components/views/owner/OwnerDeveloperActivityView'));
const OwnerAdminOwnershipView = lazyWithRetry(() => import('./components/views/owner/OwnerAdminOwnershipView'));
const OwnerSuperAdminActivityView = lazyWithRetry(() => import('./components/views/owner/OwnerSuperAdminActivityView'));
const OwnerNotificationsView = lazyWithRetry(() => import('./components/views/owner/OwnerNotificationsView'));
const OwnerAccountSecurityView = lazyWithRetry(() => import('./components/views/owner/OwnerAccountSecurityView'));
const OwnerMenuCatalogView = lazyWithRetry(() => import('./components/views/owner/OwnerMenuCatalogView'));
const SidebarAccessControlView = lazyWithRetry(() => import('./components/views/owner/SidebarAccessControlView'));
const OwnerSettingsView = lazyWithRetry(() => import('./components/views/owner/OwnerSettingsView'));
const OwnerInvoiceTemplatesPreview = lazyWithRetry(() => import('./components/views/owner/OwnerInvoiceTemplatesPreview'));
const OwnerScheduledJobsView = lazyWithRetry(() => import('./components/views/owner/OwnerScheduledJobsView'));
const TermsOfServiceView = lazyWithRetry(() => import('./components/views/legal/TermsOfServiceView'));
const PrivacyPolicyView = lazyWithRetry(() => import('./components/views/legal/PrivacyPolicyView'));

import { AlertTriangle, ArrowRight, Lock, ShieldAlert } from 'lucide-react';
import ErrorBoundary from './components/common/ErrorBoundary';
import ErrorPageView from './components/common/ErrorPageView';
import TaxzillaLoader from './components/loading/TaxzillaLoader';
import { PreviewProvider } from './context/PreviewContext';
import { api, authStore, isJwtExpired } from './services/api';
import { analyzeAndSyncAllPlacesFromSessionStorage } from './services/sessionOrchestrator';
import salesStorage from './utils/salesStorage';
import settingsStorage from './utils/settingsStorage';
import { applyAppZoom, getAppZoom } from './utils/zoomUtils';
import { isPerfMonitorEnabled, onRouteProfilerRender, recordRouteNavigation } from './utils/perfMonitor';

// Accessible in-page loading fallback for lazy-loaded route views
const ViewLoadingFallback = () => (
  <div className="flex-1 w-full h-full min-h-[350px] flex items-center justify-center p-6 bg-slate-50/50">
    <TaxzillaLoader message="Loading View..." fullScreen={false} />
  </div>
);

// Route wrapper that guards Admin-only modules
function AdminRouteWrapper({ onNavigateToRoute }) {
  const auth = useAuth();

  const isDev = Boolean(
    auth?.isDeveloper ||
    authStore.isDeveloper?.() ||
    authStore.getAccountType?.() === 'DEVELOPER' ||
    authStore.getUser()?.accountType === 'DEVELOPER'
  );
  if (isDev) {
    return <Navigate to="/developer/dashboard" replace />;
  }

  const isOwner = Boolean(
    auth?.isOwner ||
    authStore.isOwner?.() ||
    authStore.getAccountType?.() === 'OWNER' ||
    authStore.getUser()?.accountType === 'OWNER'
  );
  if (isOwner) {
    return <Navigate to="/owner/dashboard" replace />;
  }

  const isSuper = !isDev && !isOwner && Boolean(
    auth?.accountType === 'SUPER_ADMIN' ||
    authStore.getAccountType?.() === 'SUPER_ADMIN' ||
    authStore.getUser()?.accountType === 'SUPER_ADMIN' ||
    auth?.isSuperAdmin ||
    authStore.isSuperAdmin?.()
  );
  if (isSuper) {
    return <Navigate to="/super-admin/dashboard" replace />;
  }

  const storedUser = authStore.getUser();
  const activeUser = auth?.user || storedUser;
  const isAdmin = Boolean(
    activeUser?.accountType === 'ADMIN' ||
    activeUser?.role === 'ROLE_ADMIN' ||
    activeUser?.role === 'ADMIN' ||
    activeUser?.roleName === 'ADMIN' ||
    activeUser?.roleName === 'ROLE_ADMIN' ||
    isAdminEmail(activeUser?.email) ||
    storedUser?.accountType === 'ADMIN' ||
    storedUser?.role === 'ROLE_ADMIN' ||
    storedUser?.role === 'ADMIN' ||
    isAdminEmail(storedUser?.email)
  );

  // If the account does not have admin role, do not show admin panel - redirect to home
  if (!isAdmin) {
    return <Navigate to="/home" replace />;
  }

  return <AdminConsoleView onNavigateToRoute={onNavigateToRoute} />;
}

// Redirects authenticated users to their dedicated landing page based on hierarchical role level
function RoleBasedRedirect() {
  const auth = useAuth();
  const location = useLocation();

  if (!authStore.isAuthenticated()) {
    return <Navigate to="/login" replace />;
  }

  if (auth?.isLoading && authStore.getToken()) {
    return <TaxzillaLoader message="Redirecting to your workspace..." fullScreen={false} />;
  }

  const isDev = Boolean(
    auth?.isDeveloper ||
    authStore.isDeveloper?.() ||
    authStore.getAccountType?.() === 'DEVELOPER' ||
    authStore.getUser()?.accountType === 'DEVELOPER' ||
    authStore.getUser()?.role === 'ROLE_DEVELOPER' ||
    authStore.getUser()?.role === 'DEVELOPER'
  );
  if (isDev) {
    if (location.pathname === '/developer/dashboard') return null;
    return <Navigate to="/developer/dashboard" replace />;
  }

  const isOwner = Boolean(
    auth?.isOwner ||
    authStore.isOwner?.() ||
    authStore.getAccountType?.() === 'OWNER' ||
    authStore.getUser()?.accountType === 'OWNER' ||
    authStore.getUser()?.role === 'ROLE_OWNER' ||
    authStore.getUser()?.role === 'OWNER'
  );
  if (isOwner) {
    if (location.pathname === '/owner/dashboard') return null;
    return <Navigate to="/owner/dashboard" replace />;
  }


  const isSuper = !isDev && !isOwner && Boolean(
    auth?.accountType === 'SUPER_ADMIN' ||
    authStore.getAccountType?.() === 'SUPER_ADMIN' ||
    authStore.getUser()?.accountType === 'SUPER_ADMIN' ||
    auth?.isSuperAdmin ||
    authStore.isSuperAdmin?.()
  );
  if (isSuper) {
    if (location.pathname === '/super-admin/dashboard') return null;
    return <Navigate to="/super-admin/dashboard" replace />;
  }

  const storedUser = authStore.getUser();
  const activeUser = auth?.user || storedUser;
  const _isAdmin = Boolean(
    activeUser?.accountType === 'ADMIN' ||
    activeUser?.role === 'ROLE_ADMIN' ||
    activeUser?.role === 'ADMIN' ||
    activeUser?.roleName === 'ADMIN' ||
    activeUser?.roleName === 'ROLE_ADMIN' ||
    isAdminEmail(activeUser?.email) ||
    storedUser?.accountType === 'ADMIN' ||
    storedUser?.role === 'ROLE_ADMIN' ||
    storedUser?.role === 'ADMIN' ||
    isAdminEmail(storedUser?.email)
  );
  // if (isAdmin) {
  //   if (location.pathname === '/admin-console') return null;
  //   return <Navigate to="/admin-console" replace />;
  // }

  if (location.pathname === '/home') return null;
  return <Navigate to="/home" replace />;
}

// Wrapper that checks if the active user has authority for a given page module
export function PageAuthorityGuard({ pageId, pageTitle, permission, children }) {
  const navigate = useNavigate();
  const auth = useAuth();

  const _isDev = Boolean(auth?.isDeveloper || authStore.isDeveloper?.());
  const _isOwner = Boolean(auth?.isOwner || authStore.isOwner?.());
  const isSuperAdmin = Boolean(authStore.getToken() && (auth?.isSuperAdmin || authStore.isSuperAdmin?.()));

  // `permission` (e.g. "sales.create") is the User's per-firm permission the page needs in the active firm.
  const allowed = (a) => a.hasMenuAccess(pageId) && (!permission || a.hasFirmPermission?.(permission) !== false);
  const hasAccess = auth ? allowed(auth) : true;

  // If user is currently viewing a restricted/revoked module, redirect to Home with notification
  useEffect(() => {
    if (pageId !== 'home' && auth && !isSuperAdmin && !allowed(auth)) {
      window.dispatchEvent(
        new CustomEvent('taxzilla_authority_revoked', {
          detail: { message: `Your access to the ${pageTitle || pageId} page has been updated.` },
        })
      );
      const timer = setTimeout(() => {
        navigate('/home', { replace: true });
      }, 900);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth, isSuperAdmin, navigate, pageId, pageTitle, permission]);

  // Early returns only after every hook, so the hook order never changes when the role/auth state changes.
  if (isSuperAdmin || pageId === 'home') {
    return children;
  }

  if (!hasAccess) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 bg-slate-50 min-h-[500px]">
        <div className="max-w-md w-full bg-white rounded-2xl border border-amber-200 p-8 text-center shadow-lg space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-100 shadow-sm">
            <Lock className="w-8 h-8 stroke-[2.2]" />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-900">Access Restricted</h2>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">
              Your account does not have authority to access the <span className="font-bold text-slate-800">{pageTitle || pageId}</span> module. This feature is disabled for your organization space.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => navigate('/home')}
              className="px-5 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs shadow-sm transition cursor-pointer"
            >
              Return to Home Dashboard
            </button>
          </div>
        </div>
      </div>
    );
  }

  return children;
}

// Reports workspace: /reports = Reports home, /reports/:reportId = that report's own page.
// Per-category access and export permission are applied inside the workspace (features/reports).
function ReportsRouteWrapper({ onNavigateToCreateSale, onNavigateToCreatePurchase }) {
  const { reportId } = useParams();

  return (
    <PageAuthorityGuard pageId="reports" pageTitle="Reports">
      <ReportsView
        initialReportId={reportId || null}
        onNavigateToCreateSale={onNavigateToCreateSale}
        onNavigateToCreatePurchase={onNavigateToCreatePurchase}
      />
    </PageAuthorityGuard>
  );
}

function PartiesRouteWrapper({ subRoute, onNavigateToCreateSale, onNavigateToCreatePurchase, navigateToReport }) {
  const navigate = useNavigate();
  const pageId = subRoute && subRoute !== 'parties' ? `parties.${subRoute}` : 'parties';
  return (
    <PageAuthorityGuard pageId={pageId} pageTitle="Parties & Customers">
      <PartiesSubView
        subRoute={subRoute}
        onNavigateToImportParties={() => navigate('/import-parties')}
        onNavigateToCreateSale={onNavigateToCreateSale}
        onNavigateToCreatePurchase={onNavigateToCreatePurchase}
        onNavigateToReport={navigateToReport}
        onNavigateToSettings={(tab) => {
          if (tab) {
            try {
              sessionStorage.setItem('taxzilla_active_settings_tab', String(tab).toUpperCase());
            } catch { }
          }
          navigate('/settings');
        }}
      />
    </PageAuthorityGuard>
  );
}

const ITEM_TAB_ROUTES = { PRODUCTS: '/items', SERVICES: '/items', CATEGORY: '/item-categories', UNITS: '/item-units' };

function ItemsRouteWrapper({ activeSubRoute, onNavigateToCreateSale, onNavigateToCreatePurchase }) {
  const pageId = activeSubRoute === 'godown-management' ? 'items.godown-management' : 'items.item-details';
  const navigate = useNavigate();
  const location = useLocation();
  // Services share the /items route; the selected tab rides in history state so refresh and Back/Forward keep it.
  const effectiveSubRoute = activeSubRoute === 'items' && location.state?.itemsTab === 'SERVICES' ? 'item-services' : activeSubRoute;
  return (
    <PageAuthorityGuard pageId={pageId} pageTitle="Items & Inventory">
      <ItemsView
        activeSubRoute={effectiveSubRoute}
        onTabNavigate={(tab) => {
          const path = ITEM_TAB_ROUTES[tab] || '/items';
          navigate(path, { state: { itemsTab: tab } });
        }}
        onNavigateToCreateSale={onNavigateToCreateSale}
        onNavigateToCreatePurchase={onNavigateToCreatePurchase}
      />
    </PageAuthorityGuard>
  );
}

function SaleRouteWrapper({
  subRoute,
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  onNavigateToCreateEstimate,
  onNavigateToCreateProforma,
  onNavigateToCreateCreditNote,
  onNavigateToCreateDeliveryChallan,
  onNavigateToCreateSaleOrder,
  transactions,
}) {
  const navigate = useNavigate();
  const pageId = subRoute ? `sale.${subRoute}` : 'sale';
  return (
    <PageAuthorityGuard pageId={pageId} pageTitle="Sales & Invoicing">
      <SaleSubView
        subRoute={subRoute}
        onNavigateToCreateSale={onNavigateToCreateSale}
        onNavigateToCreatePurchase={onNavigateToCreatePurchase}
        onNavigateToCreateEstimate={onNavigateToCreateEstimate}
        onNavigateToCreateProforma={onNavigateToCreateProforma}
        onNavigateToCreateCreditNote={onNavigateToCreateCreditNote}
        onNavigateToCreateDeliveryChallan={onNavigateToCreateDeliveryChallan}
        onNavigateToCreateSaleOrder={onNavigateToCreateSaleOrder}
        onNavigateToSettings={(tab) => {
          if (tab) {
            try {
              sessionStorage.setItem('taxzilla_active_settings_tab', String(tab).toUpperCase());
            } catch { }
          }
          navigate('/settings');
        }}
        transactions={transactions}
      />
    </PageAuthorityGuard>
  );
}

function PurchaseRouteWrapper({
  subRoute,
  onNavigateToCreatePurchase,
  onNavigateToCreatePO,
  onNavigateToCreateCreditNote,
  onNavigateToCreateDebitNote,
  onNavigateToCreatePaymentOut,
  onNavigateToAddExpense,
}) {
  const pageId = subRoute ? `purchase.${subRoute}` : 'purchase';
  return (
    <PageAuthorityGuard pageId={pageId} pageTitle="Purchases & Expenses">
      <PurchaseSubView
        subRoute={subRoute}
        onNavigateToCreatePurchase={onNavigateToCreatePurchase}
        onNavigateToCreatePO={onNavigateToCreatePO}
        onNavigateToCreateCreditNote={onNavigateToCreateCreditNote}
        onNavigateToCreateDebitNote={onNavigateToCreateDebitNote}
        onNavigateToCreatePaymentOut={onNavigateToCreatePaymentOut}
        onNavigateToAddExpense={onNavigateToAddExpense}
      />
    </PageAuthorityGuard>
  );
}

function CashBankRouteWrapper({ subRoute, onNavigateToCreateSale, onNavigateToCreatePurchase }) {
  const navigate = useNavigate();
  const pageId = subRoute ? `cashBank.${subRoute}` : 'cashBank';
  return (
    <PageAuthorityGuard pageId={pageId} pageTitle="Cash & Banking">
      <CashBankSubView
        subRoute={subRoute}
        onNavigateToRoute={(r) => navigate(r.startsWith('/') ? r : `/${r}`)}
        onNavigateToPos={() => navigate('/taxzilla-pos')}
        onNavigateToCreateSale={onNavigateToCreateSale}
        onNavigateToCreatePurchase={onNavigateToCreatePurchase}
        onNavigateToSettings={(tab) => {
          if (tab) {
            try {
              sessionStorage.setItem('taxzilla_active_settings_tab', String(tab).toUpperCase());
            } catch { }
          }
          navigate('/settings');
        }}
      />
    </PageAuthorityGuard>
  );
}

function AccountingRouteWrapper({ subRoute, onNavigateToCreateSale }) {
  const pageId = subRoute ? `accounting.${subRoute}` : 'accounting';
  return (
    <PageAuthorityGuard pageId={pageId} pageTitle="Accounting & Ledger">
      <AccountingSubView
        subRoute={subRoute}
        onNavigateToCreateSale={onNavigateToCreateSale}
      />
    </PageAuthorityGuard>
  );
}

function SyncRouteWrapper({ subRoute, onNavigateToSale }) {
  const pageId = subRoute ? `sync.${subRoute}` : 'sync';
  return (
    <PageAuthorityGuard pageId={pageId} pageTitle="Sync, Share & Backup">
      <SyncSubView
        subRoute={subRoute}
        onNavigateToSale={onNavigateToSale}
      />
    </PageAuthorityGuard>
  );
}

function UtilitiesRouteWrapper({ subRoute, onNavigateToCreateSale, onNavigateToCreatePurchase }) {
  const navigate = useNavigate();
  const pageId = subRoute ? `utilities.${subRoute}` : 'utilities';
  return (
    <PageAuthorityGuard pageId={pageId} pageTitle="Utilities & Tools">
      <UtilitiesSubView
        subRoute={subRoute}
        onNavigateBack={() => navigate('/parties')}
        onNavigateToCreateSale={onNavigateToCreateSale}
        onNavigateToCreatePurchase={onNavigateToCreatePurchase}
      />
    </PageAuthorityGuard>
  );
}


export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const auth = useAuth();
  const routeNavStartRef = useRef(typeof performance !== 'undefined' ? performance.now() : 0);
  const lastTrackedPathRef = useRef(location.pathname);

  if (lastTrackedPathRef.current !== location.pathname) {
    lastTrackedPathRef.current = location.pathname;
    routeNavStartRef.current = typeof performance !== 'undefined' ? performance.now() : 0;
  }

  useEffect(() => {
    if (!isPerfMonitorEnabled()) return undefined;
    const start = routeNavStartRef.current;
    const path = location.pathname;
    const rafId = requestAnimationFrame(() => {
      recordRouteNavigation(path, (typeof performance !== 'undefined' ? performance.now() : 0) - start);
    });
    return () => cancelAnimationFrame(rafId);
  }, [location.pathname]);

  // Organization and user status checks for banners and blockers
  const orgStatus = auth?.organization?.status;
  const userStatus = auth?.user?.status;
  const isSuspended = orgStatus === 'SUSPENDED' || userStatus === 'SUSPENDED';
  const isExpired = orgStatus === 'EXPIRED';

  let daysLeft = null;
  if (auth?.organization?.validUntil) {
    try {
      const parts = String(auth.organization.validUntil).split('-');
      if (parts.length === 3) {
        const expiryDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const diffTime = expiryDate.getTime() - today.getTime();
        daysLeft = Math.round(diffTime / (1000 * 60 * 60 * 24));
      }
    } catch { }
  }
  const expiryTarget =
    auth?.subscriptionAccess?.currentPeriodEnd ||
    auth?.subscriptionAccess?.expiresAt ||
    auth?.trialEndsAt ||
    auth?.organization?.validUntil;
  const expiryTargetMs = parseExpiryTargetMs(expiryTarget, daysLeft);
  const isEffectivelyExpired = Boolean(
    isExpired ||
      auth?.isPlanExpired ||
      auth?.isReadOnlyMode ||
      auth?.isTrialExpired ||
      String(auth?.user?.subscriptionStatus || '').toUpperCase() === 'EXPIRED' ||
      String(auth?.subscriptionAccess?.status || '').toUpperCase().includes('EXPIRED') ||
      auth?.subscriptionAccess?.isExpired ||
      (expiryTargetMs !== null && expiryTargetMs <= Date.now())
  );
  const effectiveDaysLeft =
    daysLeft ??
    (typeof auth?.subscriptionAccess?.daysRemaining === 'number'
      ? auth.subscriptionAccess.daysRemaining
      : expiryTargetMs !== null
        ? Math.max(0, Math.floor((expiryTargetMs - Date.now()) / 86_400_000))
        : null);
  const isExpiringSoon =
    !isEffectivelyExpired && effectiveDaysLeft !== null && effectiveDaysLeft <= 7 && effectiveDaysLeft >= 0;

  // F3: Authentication backed strictly by in-memory token and /auth/me
  const [isAuthenticated, setIsAuthenticated] = useState(() => authStore.isAuthenticated());
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isInitializing, setIsInitializing] = useState(() => {
    if (env.isTestMode) {
      return false;
    }
    return true;
  });

  // F3: On page mount, renew access token once with POST /auth/refresh via httpOnly cookie
  useEffect(() => {
    let isMounted = true;
    const restoreSession = async () => {
      if (isIdleExpiredNow()) {
        const msg = formatIdleExpirationMessage(getConfiguredTimeoutMinutes());
        broadcastCrossTabLogout(msg);
        clearLastActivity();
        authStore.clear(true, 'IDLE_TIMEOUT');
        if (isMounted) {
          setIsAuthenticated(false);
        }
        return;
      }

      // If already authenticated in memory (e.g. from active login), keep session
      // AuthContext.loadMe() will handle the full /auth/me fetch — no need to duplicate here
      if (authStore.isAuthenticated() && !isJwtExpired(authStore.getToken())) {
        if (isMounted) {
          setIsAuthenticated(true);
        }
        return;
      }

      try {
        const token = await api.auth.refresh();
        if (token) {
          // Token refreshed — AuthContext will call /auth/me via its own loadMe()
          // Just mark as authenticated so the UI unblocks immediately
          if (isMounted) {
            setIsAuthenticated(true);
          }
          return;
        }
      } catch  {
        // Not authenticated
      }
      // A temporary renewal failure keeps the session; only a session that cannot be renewed goes to the login page.
      if (!authStore.hasSession()) authStore.clear(true, 'NO_RENEWABLE_SESSION');
      if (isMounted) setIsAuthenticated(authStore.isAuthenticated());
    };

    restoreSession().finally(() => {
      if (isMounted) setIsInitializing(false);
    });

    return () => {
      isMounted = false;
    };
  }, []);

  // Clear any legacy terminal lock keys on application load
  useEffect(() => {
    try {
      sessionStorage.removeItem('taxzilla_terminal_locked');
      sessionStorage.removeItem('taxzilla_terminal_lock_reason');
      sessionStorage.removeItem('taxzilla_terminal_locked_at');
    } catch { }
  }, []);

  const [editingPaymentOutData, setEditingPaymentOutData] = useState(null);
  const [editingExpenseData, setEditingExpenseData] = useState(null);

  const [saleTransactions, setSaleTransactions] = useState(() => salesStorage.getSaleInvoices());

  // Dynamic Page Authority notification notice
  const [authorityNotice, setAuthorityNotice] = useState(null);

  const {
    selectedFinancialYear,
    isHistoricalReadOnly,
    returnToActiveFinancialYear,
  } = useFinancialYear();

  useEffect(() => {
    const handleRevoked = (e) => {
      const msg = e?.detail?.message || 'Your access to this page has been updated by the Admin.';
      setAuthorityNotice(msg);
      setTimeout(() => setAuthorityNotice(null), 5000);
    };
    window.addEventListener('taxzilla_authority_revoked', handleRevoked);
    return () => window.removeEventListener('taxzilla_authority_revoked', handleRevoked);
  }, []);

  // Read-Only Mode and Subscription Expiry notification listener
  useEffect(() => {
    const handleReadOnlyAlert = (e) => {
      const msg = e?.detail?.message || 'Your subscription has expired. Renew your plan to perform this action.';
      setAuthorityNotice(msg);
      setTimeout(() => setAuthorityNotice(null), 5000);
    };
    window.addEventListener('taxzilla:show_read_only_alert', handleReadOnlyAlert);
    window.addEventListener('taxzilla:subscription_expired', handleReadOnlyAlert);
    return () => {
      window.removeEventListener('taxzilla:show_read_only_alert', handleReadOnlyAlert);
      window.removeEventListener('taxzilla:subscription_expired', handleReadOnlyAlert);
    };
  }, []);

  // Dynamic Real-Time Authority Synchronization (F10: on window focus and every 60s, paused while hidden)
  useEffect(() => {
    if (!isAuthenticated) return;

    // 1. Cross-tab storage synchronization listener
    const handleStorage = (e) => {
      if (e?.key === 'taxzilla_authority_sync' && e?.newValue) {
        try {
          const syncData = JSON.parse(e.newValue);
          const active = authStore.getUser();
          if (active && (syncData.email?.toLowerCase() === active.email?.toLowerCase() || syncData.userId === active.id)) {
            active.allowedPages = syncData.allowedPages;
            if (authStore?.setUser) authStore.setUser(active);
            window.dispatchEvent(new CustomEvent('taxzilla_authority_updated', { detail: syncData }));

            // Check if current active page was revoked
            if (!authStore.isAdmin() && !authStore.canAccessPage(location.pathname)) {
              window.dispatchEvent(
                new CustomEvent('taxzilla_authority_revoked', {
                  detail: { message: 'Your access to this page has been updated by the Admin.' },
                })
              );
              navigate('/home', { replace: true });
            }
          }
        } catch { }
      }
    };

    // 2. F10: Backend poll every 60s and on window focus, paused while hidden
    const revalidateAuthority = async () => {
      try {
        if (typeof document !== 'undefined' && document.hidden) return;
        const active = authStore.getUser();
        if (!active || authStore.isAdmin() || !authStore.getToken()) return;

        // AuthContext already refreshes /auth/me every 60 s; reuse that response when it is recent instead of
        // sending a second request per tab. /auth/me returns { user, menuKeys, ... }: allowedPages is on user.
        const meResponse = await api.auth.getMe({ maxAgeMs: 55_000 });
        const freshUser = meResponse?.user ?? meResponse;
        if (freshUser && Array.isArray(freshUser.allowedPages)) {
          const currentPages = Array.isArray(active.allowedPages) ? active.allowedPages : [];
          const freshPages = freshUser.allowedPages;
          const isSame =
            currentPages.length === freshPages.length && currentPages.every((p) => freshPages.includes(p));

          if (!isSame) {
            const updated = {
              ...active,
              allowedPages: freshPages,
            };
            if (authStore.setUser) authStore.setUser(updated);
            window.dispatchEvent(new CustomEvent('taxzilla_authority_updated', { detail: { allowedPages: freshPages } }));

            if (!authStore.canAccessPage(location.pathname)) {
              window.dispatchEvent(
                new CustomEvent('taxzilla_authority_revoked', {
                  detail: { message: 'Your access to this page has been updated by the Admin.' },
                })
              );
              navigate('/home', { replace: true });
            }
          }
        }
      } catch  {
        // Silently ignore background poll errors
      }
    };

    const handleFocusOrVisible = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      revalidateAuthority();
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);
    const interval = setInterval(handleFocusOrVisible, 60000);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
      clearInterval(interval);
    };
  }, [isAuthenticated, location.pathname, navigate]);

  const handleRequestLogout = async () => {
    if (!(await confirmLosingWork('logout'))) return;
    setShowSignOutConfirm(true);
  };

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await api.auth.logout();
    } catch { }
    authStore.clear();
    try {
      sessionStorage.removeItem('taxzilla_last_page');
      sessionStorage.removeItem('taxzilla_auth');
      sessionStorage.removeItem('taxzilla_auth_user');
      sessionStorage.removeItem('taxzilla_user');
      sessionStorage.removeItem('taxzilla_just_logged_in');
      sessionStorage.removeItem('taxzilla_just_logged_in_owner');
      sessionStorage.removeItem('taxzilla_just_logged_in_developer');
      sessionStorage.removeItem('taxzilla_just_logged_in_superadmin');
      sessionStorage.removeItem('taxzilla_just_logged_in_admin');
      sessionStorage.removeItem('taxzilla_menu_keys');
      sessionStorage.removeItem('taxzilla_firms');
      sessionStorage.removeItem('taxzilla_active_firm');
      localStorage.removeItem('taxzilla_last_page');
    } catch { }
    setShowSignOutConfirm(false);
    setIsLoggingOut(false);
    setIsAuthenticated(false);
    if (auth?.logout) {
      try {
        await auth.logout();
      } catch { }
    }
    navigate('/login', { replace: true });
  };

  const handleLogout = handleRequestLogout;

  // Helper to ensure data passed into router state is safe for HTML5 history structuredClone
  const sanitizeForRouterState = (data) => {
    if (!data || typeof data !== 'object') return null;
    // Reject DOM events / React SyntheticEvents / elements
    if (
      'nativeEvent' in data ||
      'target' in data ||
      'currentTarget' in data ||
      'preventDefault' in data ||
      (typeof Event !== 'undefined' && data instanceof Event) ||
      Boolean(data.$$typeof)
    ) {
      return null;
    }
    try {
      return JSON.parse(JSON.stringify(data));
    } catch {
      return null;
    }
  };

  const handleNavigateToCreateSale = (saleData = null) => {
    const safeData = sanitizeForRouterState(saleData);
    const bType = settingsStorage.getSetting('billingType', 'Full Sale');
    if (bType === 'Lite Sale' && !saleData) {
      navigate('/pos', { state: safeData ? { editData: safeData } : undefined });
    } else {
      navigate('/create-sale', { state: safeData ? { editData: safeData } : undefined });
    }
  };

  const handleNavigateToCreateSaleOrder = (saleOrder = null) => {
    const safeData = sanitizeForRouterState(saleOrder);
    navigate('/create-sale-order', { state: safeData ? { editData: safeData } : undefined });
  };

  const handleNavigateToCreateEstimate = (est = null) => {
    const safeData = sanitizeForRouterState(est);
    navigate('/create-estimate', { state: safeData ? { editData: safeData } : undefined });
  };

  const handleNavigateToCreateProforma = (proforma = null) => {
    const safeData = sanitizeForRouterState(proforma);
    navigate('/create-proforma', { state: safeData ? { editData: safeData } : undefined });
  };

  const handleNavigateToCreateCreditNote = (creditNote = null) => {
    const safeData = sanitizeForRouterState(creditNote);
    navigate('/create-credit-note', { state: safeData ? { editData: safeData } : undefined });
  };

  const handleNavigateToCreateDebitNote = (debitNote = null) => {
    const safeData = sanitizeForRouterState(debitNote);
    navigate('/create-debit-note', { state: safeData ? { editData: safeData } : undefined });
  };

  const handleNavigateToCreateDeliveryChallan = (challan = null) => {
    const safeData = sanitizeForRouterState(challan);
    navigate('/create-delivery-challan', { state: safeData ? { editData: safeData } : undefined });
  };

  const handleNavigateToCreatePurchase = (purchaseData = null) => {
    const safeData = sanitizeForRouterState(purchaseData);
    if (safeData) {
      salesStorage.setActiveEditPurchase(safeData);
    } else {
      salesStorage.clearActiveEditPurchase();
    }
    navigate('/create-purchase', { state: safeData ? { editData: safeData } : undefined });
  };

  const handleNavigateToCreatePurchaseOrder = (poData = null) => {
    const safeData = sanitizeForRouterState(poData);
    if (safeData) {
      salesStorage.setActiveEditPurchaseOrder(safeData);
    } else {
      salesStorage.clearActiveEditPurchaseOrder();
    }
    navigate('/create-purchase-order', { state: safeData ? { editData: safeData } : undefined });
  };

  const handleNavigateToCreatePaymentOut = (paymentData = null) => {
    const safeData = sanitizeForRouterState(paymentData);
    setEditingPaymentOutData(safeData);
    navigate('/create-payment-out', { state: safeData ? { editData: safeData } : undefined });
  };

  const handleNavigateToAddExpense = (expenseData = null) => {
    const safeData = sanitizeForRouterState(expenseData);
    setEditingExpenseData(safeData);
    navigate('/create-expense', { state: safeData ? { editData: safeData } : undefined });
  };

  const handleSaveSaleInvoice = (saleObj, stayOnCreate = false) => {
    setSaleTransactions(salesStorage.getSaleInvoices());
    if (!stayOnCreate) {
      navigate('/sale-invoices');
    }
  };

  const navigateToReport = (reportId = 'sale') => {
    navigate(`/reports/${reportId}`);
  };

  useEffect(() => {
    // Zoom is a personal preference of the signed-in user in the active firm (server-backed).
    const savedZoom = settingsStorage.getUserPref('zoomLevel', null) || getAppZoom();
    applyAppZoom(savedZoom);

    // Ensure zero localStorage persistence for business transactions and parties
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const legacyKeys = [
          'taxzilla_parties_cache',
          'taxzilla_sales_challans_cache',
          'taxzilla_sales_invoices_cache',
          'taxzilla_sales_estimates_cache',
          'taxzilla_sales_proformas_cache',
          'taxzilla_sales_orders_cache',
          'taxzilla_sales_returns_cache',
        ];
        legacyKeys.forEach((key) => window.localStorage.removeItem(key));
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (k && k.startsWith('taxzilla_') && k.endsWith('_cache')) {
            window.localStorage.removeItem(k);
          }
        }
      }
    } catch { }

    const handleSalesUpdate = () => {
      setSaleTransactions(salesStorage.getSaleInvoices());
    };
    window.addEventListener(salesStorage.EVENT_NAME, handleSalesUpdate);

    // Global listener for taxzilla_navigate events across components
    const handleGlobalNavigate = (e) => {
      if (e.detail) {
        if (typeof e.detail === 'string') {
          const target = e.detail.startsWith('/') ? e.detail : `/${e.detail}`;
          navigate(target);
        } else if (e.detail.route) {
          const target = e.detail.route.startsWith('/') ? e.detail.route : `/${e.detail.route}`;
          const safeData = sanitizeForRouterState(e.detail.data);
          navigate(target, { state: safeData ? { editData: safeData } : undefined });
        }
      }
    };

    window.addEventListener('taxzilla_navigate', handleGlobalNavigate);

    const handleLogoutEvent = () => {
      setShowSignOutConfirm(true);
    };
    window.addEventListener('taxzilla_logout', handleLogoutEvent);
    window.addEventListener('taxzilla_request_logout', handleLogoutEvent);

    const handleAuthChange = (e) => {
      try {
        if (e?.type === 'storage' && e?.key === CROSS_TAB_LOGOUT_EVENT_KEY) {
          authStore.clear(true, 'SIGNED_OUT_IN_ANOTHER_TAB');
          setIsAuthenticated(false);
          navigate('/login', { replace: true });
          return;
        }
        setIsAuthenticated(authStore.isAuthenticated());
      } catch {
        setIsAuthenticated(false);
      }
    };
    window.addEventListener('taxzilla_auth_changed', handleAuthChange);
    window.addEventListener('storage', handleAuthChange);
    window.addEventListener('taxzilla:session_ended', handleAuthChange);

    return () => {
      window.removeEventListener(salesStorage.EVENT_NAME, handleSalesUpdate);
      window.removeEventListener('taxzilla_navigate', handleGlobalNavigate);
      window.removeEventListener('taxzilla_logout', handleLogoutEvent);
      window.removeEventListener('taxzilla_request_logout', handleLogoutEvent);
      window.removeEventListener('taxzilla_auth_changed', handleAuthChange);
      window.removeEventListener('storage', handleAuthChange);
      window.removeEventListener('taxzilla:session_ended', handleAuthChange);
    };
  }, [navigate]);

  // When authentication finishes, automatically analyze sessionStorage and hydrate/sync all places
  useEffect(() => {
    if (!isAuthenticated || !authStore.getToken()) return;
    analyzeAndSyncAllPlacesFromSessionStorage().catch(() => { });
  }, [isAuthenticated]);

  const hasCheckedReloadRef = useRef(false);

  // Store the current page in sessionStorage when authenticated
  useEffect(() => {
    if (isAuthenticated && authStore.getToken()) {
      const p = location.pathname;
      if (p !== '/login' && p !== '/logout' && p !== '/signout') {
        try {
          sessionStorage.setItem('taxzilla_last_page', p);
        } catch { }
      }
    }
  }, [isAuthenticated, location.pathname]);

  // On initial load after authentication, redirect to the stored page if it differs
  useEffect(() => {
    if (isAuthenticated && authStore.getToken()) {
      try {
        const last = sessionStorage.getItem('taxzilla_last_page');
        if (
          last &&
          last !== location.pathname &&
          last !== '/login' &&
          last !== '/logout' &&
          last !== '/signout' &&
          location.pathname !== '/' &&
          location.pathname !== '/login'
        ) {
          navigate(last, { replace: true });
        }
      } catch { }
    }
  }, [isAuthenticated]);
  useEffect(() => {
    if (isAuthenticated && authStore.getToken()) {
      const isDev = Boolean(
        auth?.isDeveloper ||
        authStore.isDeveloper?.() ||
        authStore.getAccountType?.() === 'DEVELOPER' ||
        authStore.getUser()?.accountType === 'DEVELOPER' ||
        authStore.getUser()?.role === 'ROLE_DEVELOPER' ||
        authStore.getUser()?.role === 'DEVELOPER'
      );
      const isOwner = Boolean(
        auth?.isOwner ||
        authStore.isOwner?.() ||
        authStore.getAccountType?.() === 'OWNER' ||
        authStore.getUser()?.accountType === 'OWNER' ||
        authStore.getUser()?.role === 'ROLE_OWNER' ||
        authStore.getUser()?.role === 'OWNER'
      );
      const isSuper = !isDev && !isOwner && Boolean(
        auth?.accountType === 'SUPER_ADMIN' ||
        authStore.getAccountType?.() === 'SUPER_ADMIN' ||
        authStore.getUser()?.accountType === 'SUPER_ADMIN' ||
        auth?.isSuperAdmin ||
        authStore.isSuperAdmin?.()
      );
      const storedUser = authStore.getUser();
      const activeUser = auth?.user || storedUser;
      const isAdmin = !isDev && !isOwner && !isSuper && Boolean(
        activeUser?.accountType === 'ADMIN' ||
        activeUser?.role === 'ROLE_ADMIN' ||
        activeUser?.role === 'ADMIN' ||
        activeUser?.roleName === 'ADMIN' ||
        activeUser?.roleName === 'ROLE_ADMIN' ||
        isAdminEmail(activeUser?.email) ||
        storedUser?.accountType === 'ADMIN' ||
        storedUser?.role === 'ROLE_ADMIN' ||
        storedUser?.role === 'ADMIN' ||
        isAdminEmail(storedUser?.email)
      );

      const justLoggedInDev = sessionStorage.getItem('taxzilla_just_logged_in_developer');
      if (justLoggedInDev === 'true') {
        sessionStorage.removeItem('taxzilla_just_logged_in_developer');
        navigate('/developer/dashboard', { replace: true });
        return;
      }

      const justLoggedInOwner = sessionStorage.getItem('taxzilla_just_logged_in_owner');
      if (justLoggedInOwner === 'true') {
        sessionStorage.removeItem('taxzilla_just_logged_in_owner');
        navigate('/owner/dashboard', { replace: true });
        return;
      }

      const justLoggedInSuperAdmin = sessionStorage.getItem('taxzilla_just_logged_in_superadmin');
      if (justLoggedInSuperAdmin === 'true') {
        sessionStorage.removeItem('taxzilla_just_logged_in_superadmin');
        navigate('/super-admin/dashboard', { replace: true });
        return;
      }

      const justLoggedInAdmin = sessionStorage.getItem('taxzilla_just_logged_in_admin');
      if (justLoggedInAdmin === 'true') {
        sessionStorage.removeItem('taxzilla_just_logged_in_admin');
        navigate('/admin-console', { replace: true });
        return;
      }
      const justLoggedIn = sessionStorage.getItem('taxzilla_just_logged_in');
      if (justLoggedIn === 'true') {
        sessionStorage.removeItem('taxzilla_just_logged_in');
        navigate('/home', { replace: true });
        return;
      }

      // If already authenticated and landing on login or root
      if (location.pathname === '/login' || location.pathname === '/') {
        if (isDev) {
          navigate('/developer/dashboard', { replace: true });
          return;
        }
        if (isOwner) {
          navigate('/owner/dashboard', { replace: true });
          return;
        }
        if (isSuper) {
          navigate('/super-admin/dashboard', { replace: true });
          return;
        }
        if (isAdmin) {
          navigate('/admin-console', { replace: true });
          return;
        }
        navigate('/home', { replace: true });
        return;
      }

      if (
        location.pathname === '/admin-login' ||
        location.pathname === '/admin/login' ||
        location.pathname === '/admin-panel' ||
        location.pathname === '/owner-login' ||
        location.pathname === '/developer-login'
      ) {
        if (isDev) {
          navigate('/developer/dashboard', { replace: true });
        } else if (isOwner) {
          navigate('/owner/dashboard', { replace: true });
        } else if (isSuper) {
          navigate('/super-admin/dashboard', { replace: true });
        } else if (isAdmin) {
          navigate('/admin-console', { replace: true });
        } else {
          navigate('/home', { replace: true });
        }
        return;
      }

      // Check on initial application mount / page reload
      if (!hasCheckedReloadRef.current) {
        hasCheckedReloadRef.current = true;
        try {
          sessionStorage.removeItem('taxzilla_was_reloaded');
        } catch { }
      }
    }
  }, [isAuthenticated, location.pathname, navigate]);

  if (isInitializing) {
    return <TaxzillaLoader message="Initializing Taxzilla..." fullScreen={true} />;
  }

  // Standalone public auth routes (Setup Password, Reset Password, Forgot Password)
  // These MUST always render clean and full-screen without app shell (no Header, no Sidebar),
  // even if an existing session or token was present in localStorage.
  const isStandaloneAuthRoute =
    location.pathname === '/setup' ||
    location.pathname === '/setup-password' ||
    location.pathname === '/set-password' ||
    location.pathname === '/reset-password' ||
    location.pathname === '/forgot-password' ||
    location.pathname === '/suspended-support';

  if (isStandaloneAuthRoute) {
    return (
      <ErrorBoundary
        key={location.pathname}
        resetKey={location.pathname}
        onBackToHome={() => navigate('/login')}
        onGoBack={() => {
          if (window.history.length > 1) {
            navigate(-1);
          } else {
            navigate('/login');
          }
        }}
      >
        <Routes>
          <Route path="/forgot-password" element={<Suspense fallback={<ViewLoadingFallback />}><ForgotPasswordPage /></Suspense>} />
          <Route path="/suspended-support" element={<Suspense fallback={<ViewLoadingFallback />}><SuspendedSupportPortalView /></Suspense>} />
          <Route path="/reset-password" element={<Suspense fallback={<ViewLoadingFallback />}><ResetPasswordPage /></Suspense>} />
          <Route path="/setup" element={<Suspense fallback={<ViewLoadingFallback />}><SetupPasswordPage /></Suspense>} />
          <Route path="/setup-password" element={<Suspense fallback={<ViewLoadingFallback />}><SetupPasswordPage /></Suspense>} />
          <Route path="/set-password" element={<Suspense fallback={<ViewLoadingFallback />}><SetupPasswordPage /></Suspense>} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </ErrorBoundary>
    );
  }

  // Standalone public legal routes (Terms of Service, Privacy Policy)
  // These MUST always render clean and full-screen with dedicated LegalHeader and LegalFooter,
  // without the app sidebar/shell, whether the visitor is unauthenticated or logged-in.
  const isLegalRoute =
    location.pathname === '/terms-of-service' ||
    location.pathname === '/terms' ||
    location.pathname === '/privacy-policy' ||
    location.pathname === '/privacy';

  if (isLegalRoute) {
    const isAuthedLegal = Boolean(isAuthenticated && authStore.isAuthenticated());
    return (
      <ErrorBoundary
        key={location.pathname}
        resetKey={location.pathname}
        onBackToHome={() => navigate(isAuthedLegal ? '/home' : '/login')}
        onGoBack={() => {
          if (window.history.length > 1) {
            navigate(-1);
          } else {
            navigate(isAuthedLegal ? '/home' : '/login');
          }
        }}
      >
        <Routes>
          <Route
            path="/terms-of-service"
            element={
              <Suspense fallback={<ViewLoadingFallback />}>
                <TermsOfServiceView />
              </Suspense>
            }
          />
          <Route path="/terms" element={<Navigate to="/terms-of-service" replace />} />
          <Route
            path="/privacy-policy"
            element={
              <Suspense fallback={<ViewLoadingFallback />}>
                <PrivacyPolicyView />
              </Suspense>
            }
          />
          <Route path="/privacy" element={<Navigate to="/privacy-policy" replace />} />
          <Route path="*" element={<Navigate to="/terms-of-service" replace />} />
        </Routes>
      </ErrorBoundary>
    );
  }

  // If user is not authenticated or has no valid token, direct to LoginPage
  const isAuthed = Boolean(isAuthenticated && authStore.isAuthenticated());
  if (!isAuthed) {
    return (
      <ErrorBoundary
        key={location.pathname}
        resetKey={location.pathname}
        onBackToHome={() => navigate('/login')}
        onGoBack={() => {
          if (window.history.length > 1) {
            navigate(-1);
          } else {
            navigate('/login');
          }
        }}
      >
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route
            path="/login"
            element={
              <LoginPage
                onLoginSuccess={(loggedInUser) => {
                  const home = recordLoginAndResolveHome(loggedInUser);
                  setIsAuthenticated(true);
                  analyzeAndSyncAllPlacesFromSessionStorage().catch(() => { });
                  navigate(home, { replace: true });
                }}
              />
            }
          />
          <Route path="/developer/login" element={<Suspense fallback={<ViewLoadingFallback />}><DeveloperLoginView /></Suspense>} />
          <Route path="/developer-login" element={<Navigate to="/developer/login" replace />} />
          <Route path="/owner-login" element={<Navigate to="/login" replace />} />
          <Route path="/admin-login" element={<Navigate to="/login" replace />} />
          <Route path="/admin/login" element={<Navigate to="/login" replace />} />
          <Route
            path="/signup"
            element={<Navigate to="/login" state={{ notice: 'Accounts are created by your administrator' }} replace />}
          />
          <Route
            path="/register"
            element={<Navigate to="/login" state={{ notice: 'Accounts are created by your administrator' }} replace />}
          />
          <Route path="/forgot-password" element={<Suspense fallback={<ViewLoadingFallback />}><ForgotPasswordPage /></Suspense>} />
          <Route path="/suspended-support" element={<Suspense fallback={<ViewLoadingFallback />}><SuspendedSupportPortalView /></Suspense>} />
          <Route path="/reset-password" element={<Suspense fallback={<ViewLoadingFallback />}><ResetPasswordPage /></Suspense>} />
          <Route path="/setup" element={<Suspense fallback={<ViewLoadingFallback />}><SetupPasswordPage /></Suspense>} />
          <Route path="/setup-password" element={<Suspense fallback={<ViewLoadingFallback />}><SetupPasswordPage /></Suspense>} />
          <Route path="/set-password" element={<Suspense fallback={<ViewLoadingFallback />}><SetupPasswordPage /></Suspense>} />
          <Route path="/terms-of-service" element={<Suspense fallback={<ViewLoadingFallback />}><TermsOfServiceView /></Suspense>} />
          <Route path="/terms" element={<Navigate to="/terms-of-service" replace />} />
          <Route path="/privacy-policy" element={<Suspense fallback={<ViewLoadingFallback />}><PrivacyPolicyView /></Suspense>} />
          <Route path="/privacy" element={<Navigate to="/privacy-policy" replace />} />
          <Route path="/404" element={<ErrorPageView />} />
          <Route path="/error" element={<ErrorPageView type="error" />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
        <BackendConnectionIndicator />
      </ErrorBoundary>
    );
  }

  // Active route id for navigation highlights
  const activeRoute = location.pathname.replace(/^\//, '') || 'home';

  return (
    <PreviewProvider>
      <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-100 font-sans relative">
        <BackendConnectionIndicator />
        <SystemStatusBanner />
        {/* Full-screen blocker for suspended organizations / users */}
        {isSuspended && (
          <div className="fixed inset-0 z-50 bg-slate-900/90 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="max-w-md w-full bg-white rounded-2xl p-8 text-center shadow-2xl border border-red-200 space-y-4">
              <div className="w-16 h-16 bg-red-100 text-red-600 rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                <ShieldAlert className="w-10 h-10 stroke-[2.2]" />
              </div>
              <div>
                <h2 className="text-xl font-black text-slate-900">
                  {orgStatus === 'SUSPENDED' ? 'Organization Suspended' : 'Account Suspended'}
                </h2>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  {orgStatus === 'SUSPENDED'
                    ? (auth?.organization?.suspendedReason ? `Reason: ${auth.organization.suspendedReason}. ` : '') + 'This organization has been suspended by the platform administrator. Access to records is restricted.'
                    : 'Your user account has been suspended by your organization administrator.'}
                </p>
              </div>
              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  onClick={() => navigate('/suspended-support', { state: { email: auth?.user?.email || '' } })}
                  className="w-full py-2.5 px-4 bg-[#753C8D] hover:bg-[#602e75] text-white font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Raise Support Query
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 7-Day Free Trial Countdown Banner */}
        {auth?.isTrialActive && !auth?.isDeveloper && !auth?.isOwner && (
          <TrialStatusBanner
            daysRemaining={auth?.trialDaysRemaining ?? daysLeft ?? 0}
            canPurchase={auth?.isSuperAdmin || auth?.accountType === 'SUPER_ADMIN'}
            onUpgrade={() => navigate(auth?.isSuperAdmin || auth?.accountType === 'SUPER_ADMIN' ? '/super-admin/plans' : '/plans')}
          />
        )}

        {/* Persistent Top Subscription / Trial Expired Notification */}
        {auth?.isTrialExpired && !auth?.isDeveloper && !auth?.isOwner ? (
          <TrialExpiredBanner
            canPurchase={auth?.isSuperAdmin || auth?.accountType === 'SUPER_ADMIN'}
            onPurchase={() => navigate(auth?.isSuperAdmin || auth?.accountType === 'SUPER_ADMIN' ? '/super-admin/plans' : '/plans')}
          />
        ) : (auth?.isPlanExpired || isExpired) && !auth?.isDeveloper && !auth?.isOwner && !location.pathname.startsWith('/super-admin') && (
          <div
            className="bg-slate-900 border-b border-slate-800 text-slate-100 text-xs font-medium px-4 py-2.5 flex items-center justify-between gap-3 shadow-sm shrink-0 z-30"
            data-testid="plan-expired-banner"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">
                Your subscription plan has expired. Your account is currently in <strong className="text-amber-300 font-bold">Read-Only Mode</strong>. Renew your plan to restore full access.
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                const target = auth?.isSuperAdmin || auth?.accountType === 'SUPER_ADMIN' ? '/super-admin/plans' : '/plans';
                navigate(target);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold transition shadow-xs cursor-pointer shrink-0 inline-flex items-center gap-1.5 active:scale-95"
              data-testid="renew-plan-top-btn"
            >
              <span>Renew Plan</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Expiring Soon Warning Banner (< 7 days) */}
        {isExpiringSoon &&
          !auth?.isDeveloper &&
          !auth?.isOwner &&
          !auth?.isSuperAdmin &&
          auth?.accountType !== 'SUPER_ADMIN' &&
          !auth?.isTrialActive &&
          !location.pathname.startsWith('/super-admin') &&
          !location.pathname.startsWith('/developer') &&
          !location.pathname.startsWith('/owner') && (
          <div className="bg-amber-500 text-slate-950 text-xs font-bold px-4 py-2 text-center flex items-center justify-center gap-2 shadow-sm shrink-0 z-30">
            <AlertTriangle className="w-4 h-4 shrink-0 text-slate-950" />
            <span>
              Your organization subscription expires in{' '}
              {isSubDayExpiry(expiryTarget, effectiveDaysLeft) ? (
                <LiveExpiryCountdown target={expiryTarget} daysRemaining={effectiveDaysLeft} expiredLabel="Expired" />
              ) : (
                `${effectiveDaysLeft} day${effectiveDaysLeft === 1 ? '' : 's'}`
              )}
              . Please contact your administrator or Taxzilla to renew.
            </span>
          </div>
        )}

        {/* Real-time Dynamic Page Authority Revocation Alert */}
        {authorityNotice && (
          <div className="fixed top-4 right-4 z-50 max-w-md bg-amber-600 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-top-4 duration-200 border border-amber-500">
            <Lock className="w-5 h-5 shrink-0 text-white" />
            <div className="flex-1 text-xs font-bold leading-snug">
              {authorityNotice}
            </div>
            <button
              type="button"
              onClick={() => setAuthorityNotice(null)}
              className="text-white hover:text-amber-200 font-bold text-xs cursor-pointer ml-1"
            >
              ✕
            </button>
          </div>
        )}

        {/* Top Header (hidden on isolated /developer portal and /owner panel) */}
        {!location.pathname.startsWith('/developer') && !location.pathname.startsWith('/owner') && (
          <TopHeader
            onLogout={handleLogout}
            onNavigate={(route) => {
              const target = route.startsWith('/') ? route : `/${route}`;
              navigate(target);
            }}
          />
        )}

        {/* Global Broadcast Announcements Banner (Visible across all staff terminals & pages) */}
        {!location.pathname.startsWith('/developer') && !location.pathname.startsWith('/owner') && <BroadcastAnnouncementBanner />}

        {/* Main Layout Container with Sidebar & React Router View Content */}
        <div className="flex flex-1 overflow-hidden relative min-h-0">
          {/* Left Sidebar */}
          {!location.pathname.startsWith('/developer') && !location.pathname.startsWith('/owner') && (
            <Sidebar
              activeRoute={activeRoute}
              setActiveRoute={(route) => {
                const target = route.startsWith('/') ? route : `/${route}`;
                navigate(target);
              }}
            />
          )}

          {/* Dynamic Route View Content managed by React Router with Error Boundary */}
          <main className={`flex-1 flex flex-col w-full min-w-0 min-h-0 ${location.pathname.startsWith('/developer') || location.pathname.startsWith('/owner') ? 'overflow-hidden' : 'overflow-y-auto'}`}>
            {/* Compact Module-Level Read-Only Notification */}
            {(auth?.isPlanExpired || auth?.isReadOnlyMode || isExpired) && !auth?.isDeveloper && !auth?.isOwner && location.pathname !== '/plans' && location.pathname !== '/super-admin/plans' && location.pathname !== '/super-admin/subscription/billing' && location.pathname !== '/home' && (
              <ReadOnlyModeBanner
                onUpgrade={() => {
                  const target = auth?.isSuperAdmin || auth?.accountType === 'SUPER_ADMIN' ? '/super-admin/plans' : '/plans';
                  navigate(target);
                }}
              />
            )}
            {isHistoricalReadOnly && selectedFinancialYear && !location.pathname.startsWith('/developer') && !location.pathname.startsWith('/owner') && (
              <div
                role="status"
                data-testid="historical-fy-readonly-banner"
                className="bg-purple-50 border-b border-purple-200 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800 shrink-0 z-20"
              >
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#753c8d] text-white font-bold text-[10px] uppercase">
                    {selectedFinancialYear.status}
                  </span>
                  <span>
                    Viewing historical <strong>{selectedFinancialYear.label}</strong> ({selectedFinancialYear.startDate} to {selectedFinancialYear.endDate}) in <strong>Read-Only Mode</strong>. Previous invoices, GST, stock, and reports remain accessible for viewing and export.
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {location.pathname !== '/close-financial-year' && (
                    <button
                      type="button"
                      data-taxzilla-allow-readonly="true"
                      onClick={() => navigate('/close-financial-year')}
                      className="px-2.5 py-1 rounded border border-[#753c8d]/30 bg-white text-[#753c8d] font-bold hover:bg-purple-100 cursor-pointer"
                    >
                      Manage FY
                    </button>
                  )}
                  <button
                    type="button"
                    data-taxzilla-allow-readonly="true"
                    onClick={returnToActiveFinancialYear}
                    className="px-3 py-1 rounded bg-[#753c8d] hover:bg-[#632d78] text-white font-bold cursor-pointer"
                  >
                    Return to Active FY
                  </button>
                </div>
              </div>
            )}
            <ErrorBoundary
              resetKey={location.pathname}
              onBackToHome={() => {
                if (location.pathname === '/home') {
                  window.location.reload();
                } else {
                  navigate('/home');
                }
              }}
              onGoBack={() => {
                if (window.history.length > 1) {
                  navigate(-1);
                } else {
                  navigate('/home');
                }
              }}
            >
              <SubscriptionAccessGuard>
                <ReadOnlyPageGuard
                  customReadOnlyMessage={
                    isHistoricalReadOnly && selectedFinancialYear && !auth?.isReadOnlyMode && !auth?.isPlanExpired && !isExpired
                      ? `Historical ${selectedFinancialYear.label} is Closed (Read-Only). Switch back to the Active Financial Year or reopen it with Owner approval.`
                      : undefined
                  }
                  isReadOnlyOverride={
                    (Boolean(auth?.isReadOnlyMode || auth?.isPlanExpired || isExpired) &&
                    !auth?.isDeveloper &&
                    !auth?.isOwner &&
                    !location.pathname.startsWith('/plans') &&
                    !location.pathname.startsWith('/super-admin/plans') &&
                    !location.pathname.startsWith('/super-admin/subscription/billing') &&
                    !location.pathname.startsWith('/account-security') &&
                    !location.pathname.startsWith('/developer') &&
                    !location.pathname.startsWith('/owner')) ||
                    (Boolean(isHistoricalReadOnly) &&
                    !location.pathname.startsWith('/close-financial-year') &&
                    !location.pathname.startsWith('/developer') &&
                    !location.pathname.startsWith('/owner'))
                  }
                >
                  <Suspense fallback={<ViewLoadingFallback />}>
                    {(() => {
                      const routesEl = (
                        <Routes>
                      {/* Redirects & Error Pages */}
                      <Route path="/" element={<RoleBasedRedirect />} />
                      <Route path="/login" element={<RoleBasedRedirect />} />
                      <Route path="/signup" element={<RoleBasedRedirect />} />
                      <Route path="/register" element={<RoleBasedRedirect />} />
                      <Route path="/signout" element={<Suspense fallback={<ViewLoadingFallback />}><SignOutPage /></Suspense>} />
                      <Route path="/logout" element={<Suspense fallback={<ViewLoadingFallback />}><SignOutPage /></Suspense>} />
                      <Route path="/reset-password" element={<Suspense fallback={<ViewLoadingFallback />}><ResetPasswordPage /></Suspense>} />
                      <Route path="/terms-of-service" element={<Suspense fallback={<ViewLoadingFallback />}><TermsOfServiceView /></Suspense>} />
                      <Route path="/terms" element={<Navigate to="/terms-of-service" replace />} />
                      <Route path="/privacy-policy" element={<Suspense fallback={<ViewLoadingFallback />}><PrivacyPolicyView /></Suspense>} />
                      <Route path="/privacy" element={<Navigate to="/privacy-policy" replace />} />
                      <Route path="/404" element={<ErrorPageView />} />
                      <Route path="/error" element={<ErrorPageView type="error" />} />
                      <Route path="/dashboard" element={<RoleBasedRedirect />} />

                      {/* 1. Home & Graph */}
                      <Route
                        path="/home"
                        element={
                          authStore.getToken() && (auth?.isDeveloper || authStore.isDeveloper?.()) ? (
                            <Navigate to="/developer/dashboard" replace />
                          ) : authStore.getToken() && (auth?.isOwner || authStore.isOwner?.()) ? (
                            <Navigate to="/owner/dashboard" replace />
                          ) : authStore.getToken() && (auth?.accountType === 'SUPER_ADMIN' || authStore.getAccountType?.() === 'SUPER_ADMIN' || authStore.getUser()?.accountType === 'SUPER_ADMIN') ? (
                            <Navigate to="/super-admin/dashboard" replace />
                          ) : (
                            <PageAuthorityGuard pageId="home" pageTitle="Dashboard">
                              <Suspense fallback={<ViewLoadingFallback />}>
                                <DashboardPage
                                  onNavigateToSale={() => handleNavigateToCreateSale(null)}
                                  onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                                  onNavigateToRoute={(r) => navigate(r.startsWith('/') ? r : `/${r}`)}
                                />
                              </Suspense>
                            </PageAuthorityGuard>
                          )
                        }
                      />
                      <Route
                        path="/sales-graph"
                        element={
                          <PageAuthorityGuard pageId="sale.sales-graph" pageTitle="Sales Graph">
                            <SalesGraphView
                              onNavigateToSale={() => handleNavigateToCreateSale(null)}
                              onNavigateToCreateSale={handleNavigateToCreateSale}
                              onNavigateToPurchase={() => handleNavigateToCreatePurchase(null)}
                              onNavigateToCreatePurchase={handleNavigateToCreatePurchase}
                              onNavigateToInvoice={(inv) => handleNavigateToCreateSale(inv)}
                              onNavigateToRoute={(r) => navigate(r.startsWith('/') ? r : `/${r}`)}
                              onNavigateToSettings={(tab) => {
                                if (tab) {
                                  try {
                                    sessionStorage.setItem('taxzilla_active_settings_tab', String(tab).toUpperCase());  
                                  } catch { }
                                }
                                navigate('/settings');
                              }}
                            />
                          </PageAuthorityGuard>
                        }
                      />
                      {/* 2. Parties Module */}
                      <Route
                        path="/parties"
                        element={
                          <PartiesRouteWrapper
                            subRoute="parties"
                            onNavigateToCreateSale={() => handleNavigateToCreateSale(null)}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            navigateToReport={navigateToReport}
                          />
                        }
                      />
                      <Route
                        path="/party-details"
                        element={
                          <PartiesRouteWrapper
                            subRoute="party-details"
                            onNavigateToCreateSale={() => handleNavigateToCreateSale(null)}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            navigateToReport={navigateToReport}
                          />
                        }
                      />
                      <Route
                        path="/loyalty-points"
                        element={
                          <PartiesRouteWrapper
                            subRoute="loyalty-points"
                            onNavigateToCreateSale={() => handleNavigateToCreateSale(null)}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            navigateToReport={navigateToReport}
                          />
                        }
                      />
                      <Route
                        path="/whatsapp-connect"
                        element={
                          <PartiesRouteWrapper
                            subRoute="whatsapp-connect"
                            onNavigateToCreateSale={() => handleNavigateToCreateSale(null)}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            navigateToReport={navigateToReport}
                          />
                        }
                      />
                      <Route
                        path="/taxzilla-network"
                        element={
                          <PartiesRouteWrapper
                            subRoute="taxzilla-network"
                            onNavigateToCreateSale={() => handleNavigateToCreateSale(null)}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            navigateToReport={navigateToReport}
                          />
                        }
                      />
                      <Route
                        path="/import-parties"
                        element={
                          <PageAuthorityGuard pageId="parties" pageTitle="Import Parties">
                            <ImportPartiesView onNavigateBack={() => navigate('/parties')} />
                          </PageAuthorityGuard>
                        }
                      />

                      {/* 3. Items Module */}
                      <Route
                        path="/items"
                        element={
                          <ItemsRouteWrapper
                            activeSubRoute="items"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                          />
                        }
                      />
                      <Route
                        path="/godown-management"
                        element={
                          <ItemsRouteWrapper
                            activeSubRoute="godown-management"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                          />
                        }
                      />
                      <Route
                        path="/item-categories"
                        element={
                          <ItemsRouteWrapper
                            activeSubRoute="item-categories"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                          />
                        }
                      />
                      <Route
                        path="/item-units"
                        element={
                          <ItemsRouteWrapper
                            activeSubRoute="item-units"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                          />
                        }
                      />
                      <Route
                        path="/import-items"
                        element={
                          <PageAuthorityGuard pageId="items" pageTitle="Import Items">
                            <ImportItemsView onNavigateBack={() => navigate('/home')} />
                          </PageAuthorityGuard>
                        }
                      />

                      {/* 4. Document Creation Screens */}
                      <Route
                        path="/create-sale"
                        element={
                          <FreshDocumentRoute key={location.key} editData={location.state?.editData} reset={() => salesStorage.clearSaleInvoiceDraftTabs()}>
                            <PageAuthorityGuard pageId="sale.create-sale" pageTitle="Create Sale Invoice" permission={location.state?.editData?.id ? 'sales.edit' : 'sales.create'}>
                              <DocumentHydrationGate editData={location.state?.editData} routeType="SALE_INVOICE">
                                {(hydratedEditData) => (
                              <CreateSaleInvoiceFull
                                editInvoiceData={hydratedEditData}
                                onClose={() => {
                                  navigate('/sale-invoices');
                                }}
                                onSave={handleSaveSaleInvoice}
                              />
                                )}
                              </DocumentHydrationGate>
                            </PageAuthorityGuard>
                          </FreshDocumentRoute>
                        }
                      />
                      <Route
                        path="/create-proforma"
                        element={
                          <FreshDocumentRoute key={location.key} editData={location.state?.editData} reset={() => salesStorage.clearProformaDraftTabs()}>
                            <PageAuthorityGuard pageId="sale.proforma-invoice" pageTitle="Proforma Invoice" permission={location.state?.editData?.id ? 'sales.edit' : 'sales.create'}>
                              <DocumentHydrationGate editData={location.state?.editData} routeType="PROFORMA">
                                {(hydratedEditData) => (
                              <CreateProformaInvoiceFull
                                editData={hydratedEditData}
                                onClose={() => {
                                  navigate('/proforma-invoice');
                                }}
                                onSave={() => {
                                  navigate('/proforma-invoice');
                                }}
                              />
                                )}
                              </DocumentHydrationGate>
                            </PageAuthorityGuard>
                          </FreshDocumentRoute>
                        }
                      />
                      <Route
                        path="/create-credit-note"
                        element={
                          <FreshDocumentRoute key={location.key} editData={location.state?.editData} reset={() => salesStorage.clearCreditNoteDraftTabs()}>
                            <PageAuthorityGuard pageId="sale.sale-return" pageTitle="Credit Note (Sale Return)" permission={location.state?.editData?.id ? 'sales.edit' : 'sales.create'}>
                              <DocumentHydrationGate editData={location.state?.editData} routeType="SALE_RETURN">
                                {(hydratedEditData) => (
                              <CreateCreditNoteFull
                                mode="sale-return"
                                editData={hydratedEditData}
                                onClose={() => {
                                  navigate('/sale-return');
                                }}
                                onSave={() => {
                                  navigate('/sale-return');
                                }}
                              />
                                )}
                              </DocumentHydrationGate>
                            </PageAuthorityGuard>
                          </FreshDocumentRoute>
                        }
                      />
                      <Route
                        path="/create-debit-note"
                        element={
                          <FreshDocumentRoute key={location.key} editData={location.state?.editData} reset={() => salesStorage.clearDebitNoteDraftTabs()}>
                            <PageAuthorityGuard pageId="purchase.purchase-return" pageTitle="Debit Note (Purchase Return)" permission={location.state?.editData?.id ? 'purchase.edit' : 'purchase.create'}>
                              <DocumentHydrationGate editData={location.state?.editData} routeType="PURCHASE_RETURN">
                                {(hydratedEditData) => (
                              <CreateCreditNoteFull
                                mode="purchase-return"
                                editData={hydratedEditData}
                                onClose={() => {
                                  navigate('/purchase-return');
                                }}
                                onSave={() => {
                                  navigate('/purchase-return');
                                }}
                              />
                                )}
                              </DocumentHydrationGate>
                            </PageAuthorityGuard>
                          </FreshDocumentRoute>
                        }
                      />
                      <Route
                        path="/create-delivery-challan"
                        element={
                          <FreshDocumentRoute key={location.key} editData={location.state?.editData} reset={() => salesStorage.clearDeliveryChallanDraftTabs()}>
                            <PageAuthorityGuard pageId="sale.delivery-challan" pageTitle="Delivery Challan" permission={location.state?.editData?.id ? 'sales.edit' : 'sales.create'}>
                              <DocumentHydrationGate editData={location.state?.editData} routeType="DELIVERY_CHALLAN">
                                {(hydratedEditData) => (
                              <CreateDeliveryChallanFull
                                editData={hydratedEditData}
                                onClose={() => {
                                  navigate('/delivery-challan');
                                }}
                                onSave={() => {
                                  navigate('/delivery-challan');
                                }}
                              />
                                )}
                              </DocumentHydrationGate>
                            </PageAuthorityGuard>
                          </FreshDocumentRoute>
                        }
                      />
                      <Route
                        path="/create-estimate"
                        element={
                          <FreshDocumentRoute key={location.key} editData={location.state?.editData} reset={() => salesStorage.clearEstimateDraftTabs()}>
                            <PageAuthorityGuard pageId="sale.estimate-quotation" pageTitle="Estimate / Quotation" permission={location.state?.editData?.id ? 'sales.edit' : 'sales.create'}>
                              <DocumentHydrationGate editData={location.state?.editData} routeType="ESTIMATE">
                                {(hydratedEditData) => (
                              <CreateEstimateFull
                                editData={hydratedEditData}
                                onClose={() => {
                                  navigate('/estimate-quotation');
                                }}
                                onSave={() => {
                                  navigate('/estimate-quotation');
                                }}
                              />
                                )}
                              </DocumentHydrationGate>
                            </PageAuthorityGuard>
                          </FreshDocumentRoute>
                        }
                      />
                      <Route
                        path="/create-sale-order"
                        element={
                          <FreshDocumentRoute key={location.key} editData={location.state?.editData} reset={() => salesStorage.clearSaleOrderDraftTabs()}>
                            <PageAuthorityGuard pageId="sale.sale-order" pageTitle="Sale Order" permission={location.state?.editData?.id ? 'sales.edit' : 'sales.create'}>
                              <DocumentHydrationGate editData={location.state?.editData} routeType="SALE_ORDER">
                                {(hydratedEditData) => (
                              <CreateSaleOrderFull
                                editData={hydratedEditData}
                                onClose={() => {
                                  navigate('/sale-order');
                                }}
                                onSave={() => {
                                  navigate('/sale-order');
                                }}
                              />
                                )}
                              </DocumentHydrationGate>
                            </PageAuthorityGuard>
                          </FreshDocumentRoute>
                        }
                      />

                      <Route
                        path="/create-purchase"
                        element={
                          <FreshDocumentRoute key={location.key} editData={location.state?.editData} reset={() => { salesStorage.clearPurchaseDraftTabs(); salesStorage.clearActiveEditPurchase(); }}>
                            <PageAuthorityGuard pageId="purchase.purchase-bills" pageTitle="Purchase Bill" permission={location.state?.editData?.id ? 'purchase.edit' : 'purchase.create'}>
                              <DocumentHydrationGate editData={location.state?.editData} routeType="PURCHASE_BILL">
                                {(hydratedEditData) => (
                              <CreatePurchaseBillFull
                                editData={hydratedEditData}
                                onClose={() => {
                                  salesStorage.clearActiveEditPurchase();
                                  navigate('/purchase-bills');
                                }}
                                onSave={() => {
                                  salesStorage.clearActiveEditPurchase();
                                  navigate('/purchase-bills');
                                }}
                              />
                                )}
                              </DocumentHydrationGate>
                            </PageAuthorityGuard>
                          </FreshDocumentRoute>
                        }
                      />

                      <Route
                        path="/create-purchase-order"
                        element={
                          <FreshDocumentRoute key={location.key} editData={location.state?.editData} reset={() => { salesStorage.clearPurchaseOrderDraftTabs(); salesStorage.clearActiveEditPurchaseOrder(); }}>
                            <PageAuthorityGuard pageId="purchase.purchase-order" pageTitle="Purchase Order" permission={location.state?.editData?.id ? 'purchase.edit' : 'purchase.create'}>
                              <DocumentHydrationGate editData={location.state?.editData} routeType="PURCHASE_ORDER">
                                {(hydratedEditData) => (
                              <CreatePurchaseOrderFull
                                editData={hydratedEditData}
                                onClose={() => {
                                  salesStorage.clearActiveEditPurchaseOrder();
                                  navigate('/purchase-order');
                                }}
                                onSave={() => {
                                  salesStorage.clearActiveEditPurchaseOrder();
                                  navigate('/purchase-order');
                                }}
                              />
                                )}
                              </DocumentHydrationGate>
                            </PageAuthorityGuard>
                          </FreshDocumentRoute>
                        }
                      />
                      <Route
                        path="/create-payment-out"
                        element={
                          <PageAuthorityGuard pageId="purchase.payment-out" pageTitle="Payment Out" permission={location.state?.editData?.id ? 'accounting.edit' : 'accounting.create'}>
                            <CreatePaymentOutModal
                              isOpen={true}
                              editData={editingPaymentOutData || location.state?.editData}
                              onClose={() => {
                                setEditingPaymentOutData(null);
                                navigate('/payment-out');
                              }}
                              onSave={() => {
                                setEditingPaymentOutData(null);
                                navigate('/payment-out');
                              }}
                            />
                          </PageAuthorityGuard>
                        }
                      />

                      <Route
                        path="/create-expense"
                        element={
                          <PageAuthorityGuard pageId="purchase.expenses" pageTitle="Record Expense" permission={location.state?.editData?.id ? 'purchase.edit' : 'purchase.create'}>
                            <AddExpenseFullPage
                              editData={editingExpenseData || location.state?.editData}
                              onClose={() => {
                                setEditingExpenseData(null);
                                navigate('/expenses');
                              }}
                              onSave={(expenseData) => {
                                if (expenseData) {
                                  salesStorage.saveExpense(expenseData);
                                }
                                setEditingExpenseData(null);
                                navigate('/expenses');
                              }}
                            />
                          </PageAuthorityGuard>
                        }
                      />
                      <Route path="/add-expense" element={<Navigate to="/create-expense" replace />} />

                      {/* 5. Sale Subpages */}
                      <Route path="/sale" element={<Navigate to="/sale-invoices" replace />} />
                      <Route
                        path="/sale-invoices"
                        element={
                          <SaleRouteWrapper
                            subRoute="sale-invoices"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            onNavigateToCreateEstimate={handleNavigateToCreateEstimate}
                            onNavigateToCreateProforma={handleNavigateToCreateProforma}
                            onNavigateToCreateCreditNote={handleNavigateToCreateCreditNote}
                            onNavigateToCreateDeliveryChallan={handleNavigateToCreateDeliveryChallan}
                            onNavigateToCreateSaleOrder={handleNavigateToCreateSaleOrder}
                            transactions={saleTransactions}
                          />
                        }
                      />
                      <Route
                        path="/estimate-quotation"
                        element={
                          <SaleRouteWrapper
                            subRoute="estimate-quotation"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            onNavigateToCreateEstimate={handleNavigateToCreateEstimate}
                            onNavigateToCreateProforma={handleNavigateToCreateProforma}
                            onNavigateToCreateCreditNote={handleNavigateToCreateCreditNote}
                            onNavigateToCreateDeliveryChallan={handleNavigateToCreateDeliveryChallan}
                            onNavigateToCreateSaleOrder={handleNavigateToCreateSaleOrder}
                            transactions={saleTransactions}
                          />
                        }
                      />
                      <Route
                        path="/proforma-invoice"
                        element={
                          <SaleRouteWrapper
                            subRoute="proforma-invoice"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            onNavigateToCreateEstimate={handleNavigateToCreateEstimate}
                            onNavigateToCreateProforma={handleNavigateToCreateProforma}
                            onNavigateToCreateCreditNote={handleNavigateToCreateCreditNote}
                            onNavigateToCreateDeliveryChallan={handleNavigateToCreateDeliveryChallan}
                            onNavigateToCreateSaleOrder={handleNavigateToCreateSaleOrder}
                            transactions={saleTransactions}
                          />
                        }
                      />
                      <Route
                        path="/payment-in"
                        element={
                          <SaleRouteWrapper
                            subRoute="payment-in"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            onNavigateToCreateEstimate={handleNavigateToCreateEstimate}
                            onNavigateToCreateProforma={handleNavigateToCreateProforma}
                            onNavigateToCreateCreditNote={handleNavigateToCreateCreditNote}
                            onNavigateToCreateDeliveryChallan={handleNavigateToCreateDeliveryChallan}
                            onNavigateToCreateSaleOrder={handleNavigateToCreateSaleOrder}
                            transactions={saleTransactions}
                          />
                        }
                      />
                      <Route
                        path="/sale-order"
                        element={
                          <SaleRouteWrapper
                            subRoute="sale-order"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            onNavigateToCreateEstimate={handleNavigateToCreateEstimate}
                            onNavigateToCreateProforma={handleNavigateToCreateProforma}
                            onNavigateToCreateCreditNote={handleNavigateToCreateCreditNote}
                            onNavigateToCreateDeliveryChallan={handleNavigateToCreateDeliveryChallan}
                            onNavigateToCreateSaleOrder={handleNavigateToCreateSaleOrder}
                            transactions={saleTransactions}
                          />
                        }
                      />
                      <Route
                        path="/delivery-challan"
                        element={
                          <SaleRouteWrapper
                            subRoute="delivery-challan"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            onNavigateToCreateEstimate={handleNavigateToCreateEstimate}
                            onNavigateToCreateProforma={handleNavigateToCreateProforma}
                            onNavigateToCreateCreditNote={handleNavigateToCreateCreditNote}
                            onNavigateToCreateDeliveryChallan={handleNavigateToCreateDeliveryChallan}
                            onNavigateToCreateSaleOrder={handleNavigateToCreateSaleOrder}
                            transactions={saleTransactions}
                          />
                        }
                      />
                      <Route
                        path="/sale-return"
                        element={
                          <SaleRouteWrapper
                            subRoute="sale-return"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            onNavigateToCreateEstimate={handleNavigateToCreateEstimate}
                            onNavigateToCreateProforma={handleNavigateToCreateProforma}
                            onNavigateToCreateCreditNote={handleNavigateToCreateCreditNote}
                            onNavigateToCreateDeliveryChallan={handleNavigateToCreateDeliveryChallan}
                            onNavigateToCreateSaleOrder={handleNavigateToCreateSaleOrder}
                            transactions={saleTransactions}
                          />
                        }
                      />
                      <Route
                        path="/taxzilla-pos"
                        element={
                          <SaleRouteWrapper
                            subRoute="taxzilla-pos"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            onNavigateToCreateEstimate={handleNavigateToCreateEstimate}
                            onNavigateToCreateProforma={handleNavigateToCreateProforma}
                            onNavigateToCreateCreditNote={handleNavigateToCreateCreditNote}
                            onNavigateToCreateDeliveryChallan={handleNavigateToCreateDeliveryChallan}
                            onNavigateToCreateSaleOrder={handleNavigateToCreateSaleOrder}
                            transactions={saleTransactions}
                          />
                        }
                      />
                      <Route
                        path="/job-work-out"
                        element={
                          <SaleRouteWrapper
                            subRoute="job-work-out"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            onNavigateToCreateEstimate={handleNavigateToCreateEstimate}
                            onNavigateToCreateProforma={handleNavigateToCreateProforma}
                            onNavigateToCreateCreditNote={handleNavigateToCreateCreditNote}
                            onNavigateToCreateDeliveryChallan={handleNavigateToCreateDeliveryChallan}
                            onNavigateToCreateSaleOrder={handleNavigateToCreateSaleOrder}
                            transactions={saleTransactions}
                          />
                        }
                      />
                      <Route
                        path="/create-job-work-out"
                        element={<Navigate to="/job-work-out?create=true" replace />}
                      />
                      <Route
                        path="/gst-model-documents"
                        element={
                          <SaleRouteWrapper
                            subRoute="gst-model-documents"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            onNavigateToCreateEstimate={handleNavigateToCreateEstimate}
                            onNavigateToCreateProforma={handleNavigateToCreateProforma}
                            onNavigateToCreateCreditNote={handleNavigateToCreateCreditNote}
                            onNavigateToCreateDeliveryChallan={handleNavigateToCreateDeliveryChallan}
                            onNavigateToCreateSaleOrder={handleNavigateToCreateSaleOrder}
                            transactions={saleTransactions}
                          />
                        }
                      />
                      <Route
                        path="/sale-model-documents"
                        element={<Navigate to="/gst-model-documents" replace />}
                      />
                      <Route
                        path="/invoice-models"
                        element={<Navigate to="/gst-model-documents" replace />}
                      />

                      {/* 6. Purchase & Expense Module */}
                      <Route path="/purchase" element={<Navigate to="/purchase-bills" replace />} />
                      <Route
                        path="/purchase-bills"
                        element={
                          <PurchaseRouteWrapper
                            subRoute="purchase-bills"
                            onNavigateToCreatePurchase={handleNavigateToCreatePurchase}
                            onNavigateToCreateCreditNote={handleNavigateToCreateCreditNote}
                            onNavigateToCreatePaymentOut={handleNavigateToCreatePaymentOut}
                            onNavigateToAddExpense={handleNavigateToAddExpense}
                          />
                        }
                      />
                      <Route
                        path="/payment-out"
                        element={
                          <PurchaseRouteWrapper
                            subRoute="payment-out"
                            onNavigateToCreatePurchase={handleNavigateToCreatePurchase}
                            onNavigateToCreateCreditNote={handleNavigateToCreateCreditNote}
                            onNavigateToCreatePaymentOut={handleNavigateToCreatePaymentOut}
                            onNavigateToAddExpense={handleNavigateToAddExpense}
                          />
                        }
                      />
                      <Route
                        path="/expenses"
                        element={
                          <PurchaseRouteWrapper
                            subRoute="expenses"
                            onNavigateToCreatePurchase={handleNavigateToCreatePurchase}
                            onNavigateToCreateCreditNote={handleNavigateToCreateCreditNote}
                            onNavigateToCreatePaymentOut={handleNavigateToCreatePaymentOut}
                            onNavigateToAddExpense={handleNavigateToAddExpense}
                          />
                        }
                      />
                      <Route
                        path="/purchase-order"
                        element={
                          <PurchaseRouteWrapper
                            subRoute="purchase-order"
                            onNavigateToCreatePurchase={handleNavigateToCreatePurchase}
                            onNavigateToCreatePO={handleNavigateToCreatePurchaseOrder}
                            onNavigateToCreateCreditNote={handleNavigateToCreateCreditNote}
                            onNavigateToCreatePaymentOut={handleNavigateToCreatePaymentOut}
                            onNavigateToAddExpense={handleNavigateToAddExpense}
                          />
                        }
                      />
                      <Route
                        path="/purchase-return"
                        element={
                          <PurchaseRouteWrapper
                            subRoute="purchase-return"
                            onNavigateToCreatePurchase={handleNavigateToCreatePurchase}
                            onNavigateToCreateDebitNote={handleNavigateToCreateDebitNote}
                            onNavigateToCreateCreditNote={handleNavigateToCreateCreditNote}
                            onNavigateToCreatePaymentOut={handleNavigateToCreatePaymentOut}
                            onNavigateToAddExpense={handleNavigateToAddExpense}
                          />
                        }
                      />

                      {/* 7. Cash & Bank Module */}
                      <Route path="/cashBank" element={<Navigate to="/bank-accounts" replace />} />
                      <Route path="/cash-bank" element={<Navigate to="/bank-accounts" replace />} />
                      <Route
                        path="/bank-accounts"
                        element={
                          <CashBankRouteWrapper
                            subRoute="bank-accounts"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                          />
                        }
                      />
                      <Route
                        path="/cash-in-hand"
                        element={
                          <CashBankRouteWrapper
                            subRoute="cash-in-hand"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                          />
                        }
                      />
                      <Route
                        path="/cheques"
                        element={
                          <CashBankRouteWrapper
                            subRoute="cheques"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                          />
                        }
                      />
                      <Route
                        path="/loan-accounts"
                        element={
                          <CashBankRouteWrapper
                            subRoute="loan-accounts"
                            onNavigateToCreateSale={handleNavigateToCreateSale}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                          />
                        }
                      />

                      {/* 8. Accounting Module */}
                      <Route path="/accounting" element={<Navigate to="/journal-entries" replace />} />
                      <Route
                        path="/journal-entries"
                        element={
                          <AccountingRouteWrapper
                            subRoute="journal-entries"
                            onNavigateToCreateSale={() => handleNavigateToCreateSale(null)}
                          />
                        }
                      />
                      <Route
                        path="/chart-of-accounts"
                        element={
                          <AccountingRouteWrapper
                            subRoute="chart-of-accounts"
                            onNavigateToCreateSale={() => handleNavigateToCreateSale(null)}
                          />
                        }
                      />
                      <Route
                        path="/account-statements"
                        element={
                          <AccountingRouteWrapper
                            subRoute="account-statements"
                            onNavigateToCreateSale={() => handleNavigateToCreateSale(null)}
                          />
                        }
                      />

                      {/* 9. Reports Catalog */}
                      <Route
                        path="/reports"
                        element={
                          <ReportsRouteWrapper
                            onNavigateToCreateSale={() => handleNavigateToCreateSale(null)}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                          />
                        }
                      />
                      <Route
                        path="/reports/:reportId"
                        element={
                          <ReportsRouteWrapper
                            onNavigateToCreateSale={() => handleNavigateToCreateSale(null)}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                          />
                        }
                      />
                      {[
                        'sale', 'purchase', 'day-book', 'all-transactions', 'profit-and-loss', 'balance-sheet',
                        'trial-balance', 'party-statement', 'all-parties', 'gstr-1', 'gstr-2', 'gstr-3b', 'gstr-9',
                        'stock-summary', 'bank-statement', 'expense', 'cash-flow', 'bill-wise-profit', 'sale-aging',
                        'party-wise-profit-loss', 'party-report-by-item', 'sale-purchase-by-party',
                        'sale-purchase-by-party-group', 'sale-summary-by-hsn', 'sac-report', 'item-serial-report',
                        'item-batch-report', 'item-report-by-party', 'item-wise-profit-and-loss',
                        'item-category-wise-profit-and-loss', 'low-stock-summary', 'stock-detail', 'item-detail',
                        'sale-purchase-report-by-item-category', 'stock-summary-report-by-item-category',
                        'item-wise-discount', 'manufacturing-report', 'consumption-report', 'stock-transfer-report',
                        'discount-report', 'gst-report', 'gst-rate-report', 'form-27eq', 'tcs-receivable',
                        'tds-payable', 'tds-receivable', 'expense-category-report', 'expense-item-report',
                        'sale-orders', 'sale-order-item', 'loan-statement'
                      ].map((repId) => (
                        // Old flat report URLs keep working and land on the report's canonical page.
                        <Route key={repId} path={`/report-${repId}`} element={<Navigate to={`/reports/${repId}`} replace />} />
                      ))}

                      {/* 10. Sync, Share & Backup Module */}
                      <Route
                        path="/sync"
                        element={<SyncRouteWrapper subRoute="sync-share" onNavigateToSale={() => handleNavigateToCreateSale(null)} />}
                      />
                      <Route
                        path="/sync-share"
                        element={<SyncRouteWrapper subRoute="sync-share" onNavigateToSale={() => handleNavigateToCreateSale(null)} />}
                      />
                      <Route
                        path="/auto-backup"
                        element={<SyncRouteWrapper subRoute="auto-backup" onNavigateToSale={() => handleNavigateToCreateSale(null)} />}
                      />
                      <Route
                        path="/backup-computer"
                        element={<SyncRouteWrapper subRoute="backup-computer" onNavigateToSale={() => handleNavigateToCreateSale(null)} />}
                      />
                      <Route
                        path="/backup-drive"
                        element={<SyncRouteWrapper subRoute="backup-drive" onNavigateToSale={() => handleNavigateToCreateSale(null)} />}
                      />
                      <Route
                        path="/restore-backup"
                        element={<SyncRouteWrapper subRoute="restore-backup" onNavigateToSale={() => handleNavigateToCreateSale(null)} />}
                      />

                      {/* 11. Utilities Module */}
                      <Route
                        path="/utilities"
                        element={
                          <UtilitiesRouteWrapper
                            subRoute="utilities"
                            onNavigateBack={() => navigate('/parties')}
                            onNavigateToCreateSale={() => handleNavigateToCreateSale(null)}
                            onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                          />
                        }
                      />
                      {[
                        'setup-business', 'accountant-access', 'barcode-generator', 'update-items-bulk',
                        'track-salesmen', 'exports-tally', 'export-items', 'verify-data', 'recycle-bin', 'close-financial-year'
                      ].map((utilRoute) => (
                        <Route
                          key={utilRoute}
                          path={`/${utilRoute}`}
                          element={
                            <UtilitiesRouteWrapper
                              subRoute={utilRoute}
                              onNavigateBack={() => navigate('/parties')}
                              onNavigateToCreateSale={() => handleNavigateToCreateSale(null)}
                              onNavigateToCreatePurchase={() => handleNavigateToCreatePurchase(null)}
                            />
                          }
                        />
                      ))}

                      {/* 12. Settings & Profile */}
                      <Route
                        path="/settings"
                        element={
                          <PageAuthorityGuard pageId="settings" pageTitle="Settings & Profile">
                            <SettingsView onNavigateToEditProfile={() => navigate('/edit-profile')} />
                          </PageAuthorityGuard>
                        }
                      />
                      <Route
                        path="/profile"
                        element={
                          <PageAuthorityGuard pageId="settings" pageTitle="Settings & Profile">
                            <EditProfileView onNavigateBack={() => navigate('/home')} />
                          </PageAuthorityGuard>
                        }
                      />
                      <Route
                        path="/edit-profile"
                        element={
                          <PageAuthorityGuard pageId="settings" pageTitle="Settings & Profile">
                            <EditProfileView onNavigateBack={() => navigate('/home')} />
                          </PageAuthorityGuard>
                        }
                      />

                      {/* Invoice Templates Gallery & Visual Designer */}
                      <Route
                        path="/templates"
                        element={
                          <RequirePermission permission="TEMPLATE_VIEW" fallbackRoute="/home">
                            <Suspense fallback={<ViewLoadingFallback />}>
                              <InvoiceTemplateGallery />
                            </Suspense>
                          </RequirePermission>
                        }
                      />
                      <Route
                        path="/templates/:id/designer"
                        element={
                          <RequirePermission permission="TEMPLATE_CUSTOMIZE" fallbackRoute="/templates">
                            <Suspense fallback={<ViewLoadingFallback />}>
                              <InvoiceTemplateDesigner />
                            </Suspense>
                          </RequirePermission>
                        }
                      />
                      <Route
                        path="/templates/designer"
                        element={
                          <RequirePermission permission="TEMPLATE_CUSTOMIZE" fallbackRoute="/templates">
                            <Suspense fallback={<ViewLoadingFallback />}>
                              <InvoiceTemplateDesigner />
                            </Suspense>
                          </RequirePermission>
                        }
                      />

                      {/* 13. Plans & Pricing */}
                      <Route
                        path="/plans"
                        element={
                          auth?.isSuperAdmin || auth?.accountType === 'SUPER_ADMIN' ? (
                            <Navigate to="/super-admin/plans" replace />
                          ) : (
                            <PageAuthorityGuard pageId="plans" pageTitle="Plans & Billing">
                              <BillingView />
                            </PageAuthorityGuard>
                          )
                        }
                      />
                      <Route
                        path="/admin/billing"
                        element={
                          <PageAuthorityGuard pageId="plans" pageTitle="Platform Billing">
                            <BillingView />
                          </PageAuthorityGuard>
                        }
                      />

                      {/* 14. Admin Console & User Provisioning */}
                      <Route path="/admin" element={<Navigate to="/admin-console" replace />} />
                      <Route path="/admin-login" element={<Navigate to="/admin-console" replace />} />
                      <Route path="/admin/login" element={<Navigate to="/admin-console" replace />} />
                      <Route path="/admin-panel" element={<Navigate to="/admin-console" replace />} />
                      <Route path="/admin-console" element={<AdminRouteWrapper onNavigateToRoute={(r) => navigate('/' + r)} />} />
                      <Route path="/admin-console/reports" element={<AdminReportsView />} />
                      <Route path="/admin-console/support" element={<RequireRole roles={['ADMIN']} redirectTo="/support"><SupportDeskRoute /></RequireRole>} />
                      <Route path="/users" element={<Navigate to="/admin-console" replace />} />
                      <Route path="/user-management" element={<Navigate to="/admin-console" replace />} />
                      <Route path="/setup" element={<SetupPasswordPage />} />
                      <Route path="/setup-password" element={<SetupPasswordPage />} />
                      <Route path="/set-password" element={<SetupPasswordPage />} />

                      {/* Role-Based Issue Reporting (Level 1 User -> Admin) */}
                      <Route path="/issue-reports" element={<UserReportsView />} />
                      <Route path="/support/reports" element={<UserReportsView />} />
                      {/* Hierarchical support desk: every role can raise and follow its own requests here */}
                      <Route path="/support" element={<SupportCenter panel="requester" />} />

                      {/* 15. Super Admin Platform Management (Lazy Loaded, Protected) */}
                      <Route path="/super-admin" element={<SuperAdminLayout />}>
                        <Route index element={<Navigate to="dashboard" replace />} />
                        <Route path="dashboard" element={<SuperAdminDashboardView />} />
                        <Route path="admins" element={<RequirePermission code="org.view"><AdminListView /></RequirePermission>} />
                        <Route path="admins/:orgId" element={<RequirePermission code="org.view"><AdminListView /></RequirePermission>} />
                        <Route path="reports" element={<Navigate to="/super-admin/support" replace />} />
                        <Route path="plans" element={<RequirePermission code="plan.view"><PlansSubscriptionsView /></RequirePermission>} />
                        <Route path="payments" element={<RequireRole roles={['OWNER']} redirectTo="/super-admin/plans"><PlatformPaymentsView /></RequireRole>} />
                        <Route path="platform-billing" element={<RequireRole roles={['OWNER']} redirectTo="/super-admin/plans"><PlatformBillingView /></RequireRole>} />
                        <Route path="users" element={<RequirePermission code="org.view"><GlobalUsersView /></RequirePermission>} />
                        <Route path="support" element={<RequirePermission code="support.manage"><SupportDeskRoute legacyHref="/super-admin/support/legacy" /></RequirePermission>} />
                        <Route path="support/legacy" element={<RequirePermission code="support.manage"><CustomerSupportView /></RequirePermission>} />
                        <Route path="audit-logs" element={<RequirePermission code="audit.view"><GlobalAuditLogsView /></RequirePermission>} />
                        <Route path="communications" element={<RequirePermission code="announcement.send"><CommunicationCenterView /></RequirePermission>} />
                        <Route path="communication" element={<RequirePermission code="announcement.send"><CommunicationCenterView /></RequirePermission>} />
                        <Route path="analytics" element={<RequirePermission code="analytics.view"><PlatformAnalyticsView /></RequirePermission>} />
                        <Route path="help" element={<HelpDocumentationView />} />
                        <Route path="account" element={<SuperAdminAccountView />} />
                        <Route path="hierarchy" element={<RoleHierarchyGovernanceView />} />
                        <Route path="settings/payment-gateway" element={<SuperAdminPaymentGatewayView />} />
                        <Route path="subscription/billing" element={<Navigate to="/super-admin/plans" replace />} />
                      </Route>

                      {/* 16. Isolated Developer Portal Route Tree (No links from normal app) */}
                      <Route path="/developer/login" element={<DeveloperLoginView />} />
                      <Route path="/developer" element={<DeveloperLayout />}>
                        <Route index element={<Navigate to="dashboard" replace />} />
                        <Route path="dashboard" element={<DeveloperDashboardView />} />
                        <Route path="owners" element={<DeveloperOwnersView />} />
                        <Route path="account-tree" element={<DeveloperAccountTreeView />} />
                        <Route path="ip-allowlist" element={<DeveloperIpAllowlistView />} />
                        <Route path="health" element={<DeveloperHealthView />} />
                        <Route path="health/:serviceId" element={<DeveloperHealthView />} />
                        <Route path="logs" element={<DeveloperLogsView />} />
                        <Route path="jobs" element={<DeveloperJobsView />} />
                        <Route path="alerts" element={<DeveloperAlertsView />} />
                        <Route path="tenants" element={<DeveloperTenantsView />} />
                        <Route path="backups" element={<DeveloperBackupsView />} />
                        <Route path="integrity" element={<DeveloperIntegrityView />} />
                        <Route path="data-explorer" element={<DeveloperDataExplorerView />} />
                        <Route path="api-explorer" element={<RequirePermission code="api_explorer:view"><ApiExplorerView /></RequirePermission>} />
                        <Route path="plans" element={<RequirePermission code="plan.view"><OwnerPlansView /></RequirePermission>} />
                        <Route path="flags" element={<DeveloperFeatureFlagsView />} />
                        <Route path="controls" element={<DeveloperEmergencyControlsView />} />
                        <Route path="sidebar-access" element={<SidebarAccessControlView />} />
                        <Route path="templates" element={<OwnerPermissionTemplatesView />} />
                        <Route path="invoice-templates" element={<OwnerInvoiceTemplatesPreview isDev={true} />} />
                        <Route path="permission-matrix" element={<OwnerPermissionMatrixView />} />
                        <Route path="reports" element={<CustomerSupportView />} />
                        <Route path="support" element={<SupportDeskRoute legacyHref="/developer/reports" />} />
                        <Route path="help" element={<HelpDocumentationView />} />
                        <Route path="email-management" element={<DeveloperEmailManagementView />} />
                        <Route path="settings" element={<DeveloperSettingsView />} />
                        <Route path="settings/print" element={<DeveloperSettingsView />} />
                        <Route path="print-settings" element={<Navigate to="/developer/settings/print" replace />} />
                      </Route>

                      {/* 17. Owner (Super Super Admin) Panel Route Tree */}
                      <Route path="/owner" element={<OwnerLayout />}>
                        <Route index element={<Navigate to="dashboard" replace />} />
                        <Route path="dashboard" element={<OwnerDashboardView />} />
                        <Route path="email-management" element={<OwnerEmailManagementView />} />
                        <Route path="super-admins" element={<OwnerSuperAdminsView />} />
                        <Route path="reassign-admins" element={<OwnerAdminReassignmentView />} />
                        <Route path="sidebar-access" element={<SidebarAccessControlView />} />
                        <Route path="templates" element={<OwnerPermissionTemplatesView />} />
                        <Route path="invoice-templates" element={<OwnerInvoiceTemplatesPreview isDev={false} />} />
                        <Route path="permission-matrix" element={<OwnerPermissionMatrixView />} />
                        <Route path="plans" element={<RequirePermission code="plan.view"><OwnerPlansView /></RequirePermission>} />
                        <Route path="billing" element={<RequirePermission code="billing.view"><PlatformBillingView /></RequirePermission>} />
                        <Route path="payments" element={<RequirePermission code="billing.view"><PlatformPaymentsView /></RequirePermission>} />
                        <Route path="analytics" element={<RequirePermission code="analytics.view"><OwnerAnalyticsView /></RequirePermission>} />
                        <Route path="settings" element={<RequirePermission code="settings.platform.edit"><OwnerSettingsView /></RequirePermission>} />
                        <Route path="settings/print" element={<RequirePermission code="settings.platform.edit"><OwnerSettingsView initialTab="print" /></RequirePermission>} />
                        <Route path="print-settings" element={<Navigate to="/owner/settings/print" replace />} />
                        <Route path="communications" element={<RequirePermission code="announcement.send"><CommunicationCenterView /></RequirePermission>} />
                        <Route path="communication" element={<RequirePermission code="announcement.send"><CommunicationCenterView /></RequirePermission>} />
                        <Route path="support" element={<RequirePermission code="support.manage"><SupportDeskRoute legacyHref="/owner/support/legacy" /></RequirePermission>} />
                        <Route path="support/legacy" element={<RequirePermission code="support.manage"><CustomerSupportView /></RequirePermission>} />
                        <Route path="help" element={<RequirePermission code="support.manage"><HelpDocumentationView /></RequirePermission>} />
                        <Route path="coupons" element={<RequirePermission code="plan.view"><OwnerCouponsView /></RequirePermission>} />
                        <Route path="notifications" element={<OwnerNotificationsView />} />
                        <Route path="scheduled-jobs" element={<RequirePermission code="jobs.view"><OwnerScheduledJobsView /></RequirePermission>} />
                        <Route path="audit" element={<RequirePermission code="audit.view_developer"><OwnerAuditTrailView /></RequirePermission>} />
                        <Route path="developer-activity" element={<RequirePermission code="audit.view_developer"><OwnerDeveloperActivityView /></RequirePermission>} />
                        <Route path="api-explorer" element={<RequirePermission code="api_explorer:view"><ApiExplorerView /></RequirePermission>} />
                        <Route path="admin-ownership" element={<RequirePermission code="org.view"><OwnerAdminOwnershipView /></RequirePermission>} />
                        <Route path="super-admin-activity" element={<RequirePermission code="audit.view"><OwnerSuperAdminActivityView /></RequirePermission>} />
                        <Route path="menu-catalog" element={<RequirePermission code="menu.catalog.edit"><OwnerMenuCatalogView /></RequirePermission>} />
                        <Route path="menu-control" element={<RequirePermission code="menu.catalog.edit"><OwnerMenuCatalogView /></RequirePermission>} />
                        <Route path="account" element={<OwnerAccountSecurityView />} />
                        <Route path="payment-gateway" element={<OwnerPlatformPaymentGatewayView />} />
                      </Route>

                      {/* Public Maintenance Screen */}
                      <Route path="/maintenance" element={<MaintenancePageView />} />

                      {/* Fallback 404 Error Page */}
                      <Route path="*" element={<ErrorPageView />} />
                        </Routes>
                      );
                      return isPerfMonitorEnabled() ? (
                        <Profiler id={`route:${location.pathname}`} onRender={onRouteProfilerRender}>
                          {routesEl}
                        </Profiler>
                      ) : (
                        routesEl
                      );
                    })()}
                  </Suspense>
                </ReadOnlyPageGuard>
              </SubscriptionAccessGuard>
            </ErrorBoundary>
          </main>
        </div>

        {/* Global Sign Out Confirmation Modal */}
        <DocumentNumberNotice />
        <UnsavedWorkGuard />
        <SignOutConfirmModal
          isOpen={showSignOutConfirm}
          onConfirm={handleConfirmLogout}
          onCancel={() => setShowSignOutConfirm(false)}
          isLoggingOut={isLoggingOut}
        />
      </div>
    </PreviewProvider>
  );
}
