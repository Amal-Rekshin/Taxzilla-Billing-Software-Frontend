import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  CreditCard,
  DollarSignIcon,
  FileBarChart,
  Home,
  Landmark,
  LayoutDashboard,
  LifeBuoy,
  Lock,
  LogOut,
  Package,
  Palette,
  PanelLeftClose,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Tag,
  Users,
  Wrench,
  X
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
// Portal logo: the signed-in account's Super Admin logo, else the default Taxzilla logo (never a device-wide setting).
import PortalLogo from "./branding/PortalLogo";
import { useAuth } from '../context/AuthContext';
import { authStore } from '../services/api';
import businessProfileService from '../utils/businessProfile';
import { isAdminEmail } from '../utils/envUsers';
import settingsStorage from '../utils/settingsStorage';
import { prefetchRoute } from '../utils/routePrefetch';

export default function Sidebar({ activeRoute: propActiveRoute, setActiveRoute: propSetActiveRoute, appSettings: propAppSettings }) {
  const navigate = useNavigate();
  const location = useLocation();
  const currentPath = location.pathname.replace(/^\//, '') || 'home';
  const activeRoute = propActiveRoute || currentPath;
  const currentSearch = location.search || '';

  // Does a route target (optionally with "?key=value" query) match the current location?
  const routeTargetMatches = (target, activePath) => {
    const [tPathRaw, tQuery] = String(target || '').split('?');
    const tPath = tPathRaw.replace(/^\//, '');
    if (!tPath) return false;
    if (tQuery) {
      if (activePath !== tPath) return false;
      const current = new URLSearchParams(currentSearch);
      return [...new URLSearchParams(tQuery)].every(([k, v]) => current.get(k) === v);
    }
    return activePath === tPath || activePath.startsWith(tPath + '/');
  };

  // Sub-item active check. Several sub-items may share a path (e.g. Chart of Accounts,
  // Other Income and Fixed Assets) and differ only by query; a query-specific sibling
  // that matches wins, so only one item is highlighted at a time.
  const isSubItemActive = (sub, siblings = []) => {
    const activePath = (activeRoute || '').replace(/^\//, '');
    const target = sub.targetRoute || sub.id;
    if (String(target).includes('?')) return routeTargetMatches(target, activePath);
    if (sub.id !== activeRoute && !routeTargetMatches(target, activePath)) return false;
    return !siblings.some(
      (other) => other !== sub && String(other.targetRoute || '').includes('?') && routeTargetMatches(other.targetRoute, activePath)
    );
  };

  const setActiveRoute = (routeId) => {
    if (propSetActiveRoute) propSetActiveRoute(routeId);
    const targetPath = routeId.startsWith('/') ? routeId : `/${routeId}`;
    navigate(targetPath);
    setMobileOpen(false);
  };

  // Mobile drawer open state
  const [mobileOpen, setMobileOpen] = useState(false);

  // Collapsed / minimized sidebar state (persisted in localStorage, defaults to false)
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try {
      const saved = localStorage.getItem('taxzilla_sidebar_collapsed');
      if (saved !== null) return saved === 'true';
    } catch  {}
    return false;
  });

  useEffect(() => {
    try {
      localStorage.setItem('taxzilla_sidebar_collapsed', String(isCollapsed));
    } catch  {}
  }, [isCollapsed]);

  // On mobile drawer, sidebar is NEVER collapsed. isCollapsed only controls desktop sidebar.
  const isEffectiveCollapsed = Boolean(isCollapsed && !mobileOpen);

  // Reactive application settings (reflects General Settings toggles live)
  const [appSettingsState, setAppSettingsState] = useState(() => settingsStorage.getSettings());

  useEffect(() => {
    const unsub = settingsStorage.subscribe((updated) => {
      if (updated) setAppSettingsState(updated);
    });
    return unsub;
  }, []);

  const appSettings = {
    ...appSettingsState,
    ...(propAppSettings || {}),
  };

  useEffect(() => {
    const handleToggle = () => setMobileOpen((prev) => !prev);
    const handleClose = () => setMobileOpen(false);

    window.addEventListener('taxzilla_toggle_mobile_sidebar', handleToggle);
    window.addEventListener('taxzilla_close_mobile_sidebar', handleClose);
    return () => {
      window.removeEventListener('taxzilla_toggle_mobile_sidebar', handleToggle);
      window.removeEventListener('taxzilla_close_mobile_sidebar', handleClose);
    };
  }, []);

  // Auto-close mobile drawer on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Single active expanded category key so only ONE section is open at a time (null on home)
  const [expandedCategory, setExpandedCategory] = useState(null);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [searchModalQuery, setSearchModalQuery] = useState('');

  // Dynamic flyout positioning & max height to ensure popup never overflows screen and is scrollable
  const [flyoutPlacement, setFlyoutPlacement] = useState({});
  const [activeFlyoutId, setActiveFlyoutId] = useState(null);
  const flyoutTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (flyoutTimerRef.current) {
        clearTimeout(flyoutTimerRef.current);
      }
    };
  }, []);

  const handleFlyoutMouseEnter = (itemId, e) => {
    if (!isEffectiveCollapsed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const spaceBelow = viewportHeight - rect.top;
    const spaceAbove = rect.bottom;

    // Open upward only when there is very little space below and more space above
    const openUpward = spaceBelow < 240 && spaceAbove > spaceBelow;

    // Available height in chosen direction with 16px safety buffer from screen edge
    const maxAvailableHeight = openUpward
      ? Math.max(180, spaceAbove - 16)
      : Math.max(180, spaceBelow - 16);

    setFlyoutPlacement((prev) => ({
      ...prev,
      [itemId]: {
        openUpward,
        left: `${Math.round(rect.right) + 4}px`,
        top: openUpward ? 'auto' : `${Math.max(12, Math.round(rect.top))}px`,
        bottom: openUpward ? `${Math.max(12, Math.round(viewportHeight - rect.bottom))}px` : 'auto',
        maxHeight: `${Math.min(maxAvailableHeight, 520)}px`,
      },
    }));
  };

  const handleItemMouseEnter = (itemId, e) => {
    if (!isEffectiveCollapsed) return;
    if (flyoutTimerRef.current) {
      clearTimeout(flyoutTimerRef.current);
      flyoutTimerRef.current = null;
    }
    handleFlyoutMouseEnter(itemId, e);
    setActiveFlyoutId(itemId);
  };

  const handleItemMouseLeave = () => {
    if (!isEffectiveCollapsed) return;
    if (flyoutTimerRef.current) clearTimeout(flyoutTimerRef.current);
    flyoutTimerRef.current = setTimeout(() => {
      setActiveFlyoutId(null);
    }, 250);
  };

  const handleFlyoutContainerMouseEnter = () => {
    if (flyoutTimerRef.current) {
      clearTimeout(flyoutTimerRef.current);
      flyoutTimerRef.current = null;
    }
  };

  // Business profile loaded from businessProfileService
  const [profileName, setProfileName] = useState(() => {
    return businessProfileService.getProfile()?.businessName || 'Taxzilla Accounts';
  });

  const [profileLogo, setProfileLogo] = useState(() => {
    return businessProfileService.getProfile()?.logoImage || null;
  });

  const [platformBrand, setPlatformBrand] = useState(() => {
    try {
      const saved = localStorage.getItem('taxzilla_platform_settings');
      if (saved) {
        // The logo is never read from here: it is device-wide and would show one hierarchy's logo to another.
        const { logoUrl: _ignoredLogo, platformLogo: _ignoredPlatformLogo, ...rest } = JSON.parse(saved);
        return rest;
      }
    } catch {}
    return { name: 'Taxzilla', avatarUrl: null, roleTitle: 'Platform Super Admin', userName: 'Rekx Technologies' };
  });

  const [userAvatar, setUserAvatar] = useState(() => {
    try {
      const saved = localStorage.getItem('taxzilla_platform_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.avatarUrl) return parsed.avatarUrl;
      }
    } catch {}
    return null;
  });

  useEffect(() => {
    const handleBrandingSync = (e) => {
      const data = e?.detail;
      if (data) {
        setPlatformBrand((prev) => ({
          ...prev,
          name: data.platformName || data.name || prev.name,
          avatarUrl: data.avatarUrl !== undefined ? data.avatarUrl : prev.avatarUrl,
          roleTitle: data.roleTitle !== undefined ? data.roleTitle : prev.roleTitle,
          userName: data.userName !== undefined ? data.userName : prev.userName,
        }));
        if (data.avatarUrl !== undefined) {
          setUserAvatar(data.avatarUrl);
        }
      }
    };
    window.addEventListener('taxzilla_branding_updated', handleBrandingSync);
    return () => window.removeEventListener('taxzilla_branding_updated', handleBrandingSync);
  }, []);

  const auth = useAuth();
  const currentUser = auth.user || {};

  useEffect(() => {
    const handleProfileSync = (e) => {
      const data = e?.detail || businessProfileService.getProfile();
      if (data?.businessName) setProfileName(data.businessName);
      if (data?.logoImage !== undefined) setProfileLogo(data.logoImage);
      if (data?.avatarUrl !== undefined) setUserAvatar(data.avatarUrl);
      if (data?.userName) {
        setPlatformBrand((prev) => ({ ...prev, userName: data.userName }));
      }
      if (data?.roleTitle) {
        setPlatformBrand((prev) => ({ ...prev, roleTitle: data.roleTitle }));
      }
      setAppSettingsState(settingsStorage.getSettings());
    };

    window.addEventListener('storage', handleProfileSync);
    window.addEventListener('taxzilla-profile-updated', handleProfileSync);
    window.addEventListener('taxzilla_active_firm_changed', handleProfileSync);
    window.addEventListener('taxzilla_user_session_switched', handleProfileSync);
    window.addEventListener('taxzilla_auth_changed', handleProfileSync);
    return () => {
      window.removeEventListener('storage', handleProfileSync);
      window.removeEventListener('taxzilla-profile-updated', handleProfileSync);
      window.removeEventListener('taxzilla_active_firm_changed', handleProfileSync);
      window.removeEventListener('taxzilla_user_session_switched', handleProfileSync);
      window.removeEventListener('taxzilla_auth_changed', handleProfileSync);
    };
  }, []);

    // Role & menu authority checking via AuthContext and cached store
    const isSuperAdmin = Boolean(auth?.isSuperAdmin || authStore.isSuperAdmin?.());
    const storedUser = auth?.user || authStore.getUser();
    const isAdmin = !isSuperAdmin && Boolean(
      (auth ? auth.isAdmin : false) ||
      authStore.isAdmin?.() ||
      storedUser?.accountType === 'ADMIN' ||
      storedUser?.role === 'ROLE_ADMIN' ||
      storedUser?.role === 'ADMIN' ||
      storedUser?.roleName === 'ADMIN' ||
      isAdminEmail(storedUser?.email)
    );
    const hasMenuAccess = auth?.hasMenuAccess || (() => false);
    const isPlanExpired = Boolean(auth?.isPlanExpired || auth?.isReadOnlyMode);

    const displayName = isSuperAdmin
      ? (currentUser.name || platformBrand?.userName || 'Rekx Technologies')
      : (currentUser.name || profileName || 'Taxzilla User');

    const displayRole = isSuperAdmin
      ? (platformBrand?.roleTitle || 'Platform Super Admin')
      : (isAdmin ? 'Admin' : 'Staff / User');

    const displayAvatar = userAvatar || (isSuperAdmin ? platformBrand?.avatarUrl : profileLogo);
    const displayInitial = (displayName || 'U').charAt(0).toUpperCase();

    const navItems = [
      isSuperAdmin
        ? { id: 'super-admin-dashboard', label: 'Dashboard', icon: LayoutDashboard, targetRoute: 'super-admin/dashboard' }
        : { id: 'home', label: 'Home', icon: Home, targetRoute: 'home' },
      {
        id: 'parties',
        label: 'Parties',
        icon: Users,
        hasSub: true,
        subItems: [
          { id: 'party-details', label: 'Party Details', hasPlus: true },
          { id: 'loyalty-points', label: 'Loyalty Points' },
          { id: 'whatsapp-connect', label: 'Whatsapp Connect' },
          { id: 'taxzilla-network', label: 'Taxzilla Network' },
        ]
      },
      {
        id: 'items',
        label: 'Items',
        icon: Package,
        hasSub: true,
        hasPlus: false,
        subItems: [
          { id: 'items', label: 'Item Details', hasPlus: true },
          { id: 'godown-management', label: 'Godown Management' },
        ]
      },
      {
        id: 'sale',
        label: 'Sale',
        icon: Tag,
        hasSub: true,
        subItems: [
          { id: 'sale-invoices', label: 'Sale Invoices', hasPlus: true },
          { id: 'create-sale', label: 'Create Sale' },
          { id: 'estimate-quotation', label: 'Estimate/ Quotation', hasPlus: true },
          { id: 'proforma-invoice', label: 'Proforma Invoice', hasPlus: true },
          { id: 'payment-in', label: 'Payment-In', hasPlus: true },
          { id: 'sale-order', label: 'Sale Order', hasPlus: true },
          { id: 'delivery-challan', label: 'Delivery Challan', hasPlus: true },
          { id: 'sale-return', label: 'Sale Return/ Credit Note', hasPlus: true },
          { id: 'taxzilla-pos', label: 'Taxzilla POS' },
          { id: 'job-work-out', label: 'Job Work Out (Challan)', hasPlus: true },
          // { id: 'gst-model-documents', label: 'GST Model Documents' },
          { id: 'sales-graph', label: 'Sales Graph' },
        ]
      },
      {
        id: 'purchase',
        label: 'Purchase & Expense',
        icon: ShoppingCart,
        hasSub: true,
        subItems: [
          { id: 'purchase-bills', label: 'Purchase Bills', hasPlus: true },
          { id: 'payment-out', label: 'Payment-Out', hasPlus: true },
          { id: 'expenses', label: 'Expenses', hasPlus: true },
          { id: 'purchase-order', label: 'Purchase Order', hasPlus: true },
          { id: 'purchase-return', label: 'Purchase Return/ Dr. Note', hasPlus: true },
        ]
      },

      {
        id: 'cashBank',
        label: 'Cash & Bank',
        icon: Landmark,
        hasSub: true,
        subItems: [
          { id: 'bank-accounts', label: 'Bank Accounts', hasPlus: true },
          { id: 'cash-in-hand', label: 'Cash In Hand', hasPlus: true },
          { id: 'cheques', label: 'Cheques' },
          { id: 'loan-accounts', label: 'Loan Accounts', hasPlus: true },
        ]
      },
      {
        id: 'accounting',
        label: 'Accounting',
        icon: DollarSignIcon,
        hasSub: true,
        subItems: [
          { id: 'journal-entries', label: 'Journal Entries', hasPlus: true },
          { id: 'chart-of-accounts', label: 'Chart of Accounts', hasPlus: true },
          { id: 'account-statements', label: 'Account Statements' },
          ...(appSettings?.otherIncome ? [{ id: 'other-income', label: 'Other Income', targetRoute: 'chart-of-accounts?group=other-income', hasPlus: true }] : []),
        ]
      },
      {
        id: 'reports',
        label: 'Reports',
        icon: FileBarChart,
        hasSub: true,
        subItems: [
          { id: 'report-sale', label: 'Transaction Reports' },
          { id: 'report-party-statement', label: 'Party Reports' },
          { id: 'report-gstr-1', label: 'GST Reports' },
          { id: 'report-stock-summary', label: 'Item / Stock Reports' },
          { id: 'report-bank-statement', label: 'Business Status' },
          { id: 'report-gst-report', label: 'Taxes' },
          { id: 'report-expense', label: 'Expense Reports' },
          { id: 'report-sale-orders', label: 'Sale Order Reports' },
          { id: 'report-loan-statement', label: 'Loan Accounts' },
        ],
      },
      {
        id: 'sync',
        label: 'Sync, Share & Backup',
        icon: RefreshCw,
        hasSub: true,
        subItems: [
          { id: 'sync-share', label: 'Sync & Share' },
          { id: 'auto-backup', label: 'Auto Backup' },
          { id: 'backup-computer', label: 'Backup To Computer' },
          { id: 'backup-drive', label: 'Backup To Drive' },
          { id: 'restore-backup', label: 'Restore Backup' },
        ]
      },
      {
        id: 'utilities',
        label: 'Utilities',
        icon: Wrench,
        hasSub: true,
        subItems: [
          { id: 'import-items', label: 'Import Items' },
          { id: 'setup-business', label: 'Set Up My Business' },
          { id: 'accountant-access', label: 'Accountant Access' },
          { id: 'barcode-generator', label: 'Barcode Generator' },
          { id: 'update-items-bulk', label: 'Update Items In Bulk' },
          { id: 'import-parties', label: 'Import Parties' },
          { id: 'track-salesmen', label: 'Track Your Salesmen' },
          { id: 'exports-tally', label: 'Exports To Tally' },
          { id: 'export-items', label: 'Export Items' },
          { id: 'verify-data', label: 'Verify My Data' },
          { id: 'recycle-bin', label: 'Recycle Bin' },
          { id: 'close-financial-year', label: 'Close Financial Year' },
        ]
      },
      ...(isSuperAdmin ? [{
        id: 'super-admin-config',
        label: 'Super Admin Config',
        icon: ShieldCheck,
        hasSub: true,
        subItems: [
          { id: 'sa-admins', label: 'Organization & Admins', targetRoute: 'super-admin/admins', requiredPermission: 'org.view' },
          { id: 'sa-users', label: 'My Users', targetRoute: 'super-admin/users', requiredPermission: 'org.view' },
          { id: 'sa-support', label: 'Helpdesk Tickets', targetRoute: 'super-admin/support', requiredPermission: 'support.manage' },
          { id: 'sa-plans', label: 'Plans & Pricing', targetRoute: 'super-admin/plans', requiredPermission: 'plan.view' },
          { id: 'sa-payment-gateway', label: 'Payment Gateway', targetRoute: 'super-admin/settings/payment-gateway' },
          { id: 'sa-analytics', label: 'Analytics', targetRoute: 'super-admin/analytics', requiredPermission: 'analytics.view' },
          { id: 'sa-audit-logs', label: 'Audit Trail', targetRoute: 'super-admin/audit-logs', requiredPermission: 'audit.view' },
          { id: 'sa-communications', label: 'Communications', targetRoute: 'super-admin/communications', requiredPermission: 'announcement.send' },
          { id: 'sa-help', label: 'Runbooks & Docs', targetRoute: 'super-admin/help' },
          { id: 'sa-account', label: 'My Account', targetRoute: 'super-admin/account' },
        ],
      }] : []),
      ...(isAdmin ? [
        { id: 'admin-console', label: 'Admin Console', icon: ShieldCheck, targetRoute: 'admin-console' },
        { id: 'admin-reports', label: 'Organization Reports', icon: ShieldAlert, targetRoute: 'admin-console/reports' },
        { id: 'admin-support', label: 'Support Desk', icon: LifeBuoy, targetRoute: 'admin-console/support' }
      ] : []),
      ...(!isAdmin && !isSuperAdmin ? [
        { id: 'issue-reports', label: 'Issue Reports', icon: AlertCircle, targetRoute: 'issue-reports' },
        { id: 'support-desk', label: 'Support', icon: LifeBuoy, targetRoute: 'support' }
      ] : []),
      { id: 'templates', label: 'Invoice Templates', icon: Palette, targetRoute: 'templates' },
      { id: 'plans', label: 'Plans & Pricing', icon: CreditCard },
      { id: 'settings', label: 'Settings', icon: Settings },
    ];

    const filteredNavItems = navItems
      .map((item) => {
        // 1. Super Admin / Platform module: strictly for platform roles, with sub-items filtered by permissionCodes
        if (item.id === 'super-admin' || item.id === 'super-admin-config' || item.id === 'super-admin-dashboard') {
          if (!isSuperAdmin) return null;
          if (item.id === 'super-admin-config') {
            if (!hasMenuAccess('super-admin-config')) return null;
            if (Array.isArray(item.subItems)) {
              const allowedSubs = item.subItems.filter(
                (sub) =>
                  (hasMenuAccess(`super-admin-config.${sub.id}`) || hasMenuAccess(sub.id)) &&
                  (!sub.requiredPermission || (auth?.hasPermission ? auth.hasPermission(sub.requiredPermission) : false))
              );
              return allowedSubs.length > 0 ? { ...item, subItems: allowedSubs } : null;
            }
          }
          return item;
        }

        // 2. Admin Console & Reports: strictly for Organization Admin (never for regular User / employee)
        if (item.id === 'admin-console' || item.id === 'admin' || item.id === 'adminPanel' || item.id === 'admin-reports') {
          if (!isAdmin) return null;
          return hasMenuAccess(item.id) ? item : null;
        }

        // 2.0 Support Desk (hierarchical support): follows the Organization Reports switch for Admins and the
        // Issue Reports switch for Users / Employees
        if (item.id === 'admin-support') {
          if (!isAdmin) return null;
          return hasMenuAccess('admin-reports') ? item : null;
        }
        if (item.id === 'support-desk') {
          if (isAdmin || isSuperAdmin) return null;
          return hasMenuAccess('issue-reports') ? item : null;
        }

        // 2.1 Issue Reports: for regular Users / Employees
        if (item.id === 'issue-reports') {
          if (isAdmin || isSuperAdmin) return null;
          return hasMenuAccess('issue-reports') ? item : null;
        }

        // 4. Plans & Pricing: check role menu authority (Super Admin uses Plans & Pricing under Super Admin Config)
        if (item.id === 'plans') {
          if (isSuperAdmin) return null;
          return hasMenuAccess('plans') ? item : null;
        }

        // 5. Home: always accessible to authenticated users
        if (item.id === 'home') {
          return item;
        }

        // 6. Settings: check menu access
        if (item.id === 'settings') {
          return hasMenuAccess('settings') ? item : null;
        }

        // Invoice Templates: check TEMPLATE_VIEW permission
        if (item.id === 'templates') {
          return typeof auth?.hasPermission === 'function' ? (auth.hasPermission('TEMPLATE_VIEW') ? item : null) : item;
        }

        // 7. Categories with subItems: filter subItems by role menu authority & General Settings feature toggles
        if (item.subItems && item.subItems.length > 0) {
          if (item.id === 'accounting' && appSettings?.enableAccountingModule === false) {
            return null;
          }

          const allowedSubs = item.subItems.filter((sub) => {
            // Feature toggles from General Settings & Accounting Settings:
            if (item.id === 'accounting' && appSettings?.enableAccountingModule === false) return false;
            if (sub.id === 'journal-entries' && appSettings?.allowJournalEntries === false) return false;
            if (sub.id === 'chart-of-accounts' && appSettings?.chartOfAccountsEnabled === false) return false;
            if (sub.id === 'godown-management' && appSettings?.godownManagement === false) return false;
            if (sub.id === 'estimate-quotation' && appSettings?.estimateQuotation === false) return false;
            if (sub.id === 'proforma-invoice' && appSettings?.proformaInvoice === false) return false;
            if ((sub.id === 'sale-order' || sub.id === 'purchase-order') && appSettings?.salePurchaseOrder === false) return false;
            if (sub.id === 'delivery-challan' && appSettings?.deliveryChallan === false) return false;

            // Each submenu follows its own switch in the global Sidebar Access Control configuration.
            // ('Item Details' is listed under the id 'items' but its catalog key is 'items.item-details'.)
            const catalogKey = item.id === 'items' && sub.id === 'items' ? 'items.item-details' : `${item.id}.${sub.id}`;
            return hasMenuAccess(catalogKey);
          });

          // The server drops submenus whose parent menu is off, so a group with no allowed submenu is hidden.
          if (allowedSubs.length === 0) {
            return null;
          }

          return {
            ...item,
            subItems: allowedSubs,
          };
        }

        // 9. Generic category/item: hide if unauthorized
        if (!hasMenuAccess(item.id)) {
          return null;
        }

        return item;
      })
      .filter(Boolean);

    // Global list of authorized pages and sub-pages for searching
    const allSearchableItems = filteredNavItems.flatMap((item) => {
      if (item.subItems && item.subItems.length > 0) {
        return item.subItems.map((sub) => ({
          id: sub.targetRoute || sub.id,
          label: sub.label,
          category: item.label,
          icon: item.icon,
          isSub: true,
        }));
      }
      return [{
        id: item.targetRoute || item.id,
        label: item.label,
        category: item.label,
        icon: item.icon,
        isSub: false,
      }];
    });

    // Hotkey support for search modal (Cmd/Ctrl + K or Cmd/Ctrl + F)
    useEffect(() => {
      const handleKeyDown = (e) => {
        if ((e.metaKey || e.ctrlKey) && (e.key === "f" || e.key === "k")) {
          e.preventDefault();
          setIsSearchModalOpen((prev) => !prev);
        } else if (e.key === "Escape") {
          setIsSearchModalOpen(false);
        }
      };
      window.addEventListener("keydown", handleKeyDown);
      return () => window.removeEventListener("keydown", handleKeyDown);
    }, []);

    // Auto-expand category if activeRoute belongs to it (also on first render, so a
    // refresh or deep link opens the section that contains the current page)
    const [prevActiveRoute, setPrevActiveRoute] = useState(null);
    if (prevActiveRoute !== activeRoute) {
      setPrevActiveRoute(activeRoute);
      if (activeRoute === 'home' || activeRoute === 'super-admin/dashboard' || activeRoute === 'dashboard') {
        setExpandedCategory(null);
      } else {
        const parent = filteredNavItems.find((item) =>
          item.subItems?.some((sub) => isSubItemActive(sub, item.subItems))
        );
        if (parent) {
          setExpandedCategory(parent.id);
        }
      }
    }

    const handleCategoryClick = (item) => {
      if (isEffectiveCollapsed) {
        setIsCollapsed(false);
        setActiveFlyoutId(null);
      }     
      if (item.hasSub) {
        // Toggle the dropdown accordion without automatically navigating to the first sub-item
        setExpandedCategory((prev) => (prev === item.id ? null : item.id));
      } else {
        setActiveRoute(item.targetRoute || item.id);
      }
    };

    const modalQuery = searchModalQuery.trim().toLowerCase();
    const searchResults = modalQuery
      ? allSearchableItems.filter(
          (it) =>
            it.label.toLowerCase().includes(modalQuery) ||
            it.category.toLowerCase().includes(modalQuery)
        )
      : [];


  return (
    <>
      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-40 md:hidden animate-in fade-in duration-200"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`no-print bg-[#f0f1f3] text-slate-700 flex flex-col h-full select-none font-sans border-r border-slate-200/80 transition-all duration-300 ease-in-out z-40 md:z-30 fixed md:static inset-y-0 left-0 ${
          mobileOpen ? 'translate-x-0 shadow-2xl w-64' : '-translate-x-full md:translate-x-0'
        } ${isEffectiveCollapsed ? 'md:w-[72px]' : 'md:w-64'} w-64`}
      >
        {/* Top Header with Brand Logo & Collapse Toggle */}
        <div className="px-3 py-3 flex items-center justify-between border-b border-slate-200/70 mb-1">
          <div className="w-full flex items-center justify-between">
            {isEffectiveCollapsed ? (
              <div className="w-full flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setIsCollapsed(false)}
                  className="p-1.5 rounded-xl bg-white shadow-2xs hover:shadow-sm border border-slate-200/80 transition-all cursor-pointer flex items-center justify-center mx-auto"
                  title="Expand sidebar"
                >
                  <PortalLogo variant="compact" alt="Logo" className="w-8 h-8 object-contain rounded-lg mix-blend-multiply" />
                </button>
              </div>
            ) : (
              <div className="flex items-center justify-between w-full">
                <button
                  type="button"
                  onClick={() => {
                    setActiveRoute('home');
                  }}
                  className="flex-1 flex items-center justify-center gap-2 px-2 py-1 rounded-xl bg-white/80 hover:bg-white border border-slate-200/80 shadow-2xs transition-all cursor-pointer group text-left overflow-hidden mr-2"
                  title="Go to Home"
                >
                  <PortalLogo
                    variant="full"
                    alt={platformBrand.name || 'Logo'}
                    className="h-8 w-auto min-w-[96px] max-w-full object-contain mix-blend-multiply transition-transform group-hover:scale-[1.02]"
                  />
                </button>
                {/* Desktop Collapse Button */}
                <button
                  type="button"
                  onClick={() => setIsCollapsed(true)}
                  className="hidden md:flex p-1.5 text-slate-400 hover:text-slate-700 hover:bg-white rounded-lg border border-transparent hover:border-slate-200/60 transition cursor-pointer"
                  title="Collapse sidebar"
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
                {/* Mobile Drawer Close Button */}
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  className="md:hidden p-1.5 text-slate-400 hover:text-slate-700 hover:bg-white rounded-lg transition cursor-pointer ml-1"
                  title="Close Menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>
        </div>
      
      {/* Sidebar Search Button (Triggers Global Command Modal) */}
      <div className="px-3 pb-2">
        {isEffectiveCollapsed ? (
          <button
            type="button"
            onClick={() => setIsSearchModalOpen(true)}
            className="w-full flex items-center justify-center p-2 rounded-xl bg-white/80 hover:bg-white border border-slate-200/80 text-slate-500 hover:text-slate-800 shadow-2xs transition cursor-pointer"
            title="Search (Cmd+F / Cmd+K)"
          >
            <Search className="w-4 h-4 text-slate-500" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setIsSearchModalOpen(true)}
            className="w-full flex items-center justify-between bg-white/80 hover:bg-white rounded-xl border border-slate-200/80 text-xs px-3 py-2 text-slate-400 hover:text-slate-600 shadow-2xs transition cursor-pointer text-left group"
          >
            <div className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 shrink-0" />
              <span className="truncate text-slate-400 group-hover:text-slate-600 text-xs">Open Anything...</span>
            </div>
            <kbd className="hidden sm:inline-flex items-center text-[10px] font-semibold text-slate-400 bg-slate-100 border border-slate-200/80 rounded px-1.5 py-0.5">
              ⌘F
            </kbd>
          </button>
        )}
      </div>

      {/* Main Navigation Links */}
      <nav className="flex-1 px-3 py-2 space-y-1 text-xs overflow-y-auto overflow-x-hidden [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
        {filteredNavItems.map((item, idx) => {
          const Icon = item.icon;
          const cleanActive = (activeRoute || '').replace(/^\//, '');
          const isItemActive =
            activeRoute === item.targetRoute ||
            activeRoute === item.id ||
            cleanActive === (item.targetRoute || '').replace(/^\//, '') ||
            (item.subItems && item.subItems.some((sub) => isSubItemActive(sub, item.subItems)));
          const isExpanded = expandedCategory === item.id && !isEffectiveCollapsed;

          const isLowerHalf = idx > filteredNavItems.length / 2;
          const placement = flyoutPlacement[item.id];
          const isFlyoutOpen = isEffectiveCollapsed && activeFlyoutId === item.id;

          return (
            <div
              key={item.id}
              className="w-full relative group"
              onMouseEnter={(e) => handleItemMouseEnter(item.id, e)}
              onMouseLeave={handleItemMouseLeave}
            >
              {/* Category / Main Item Row */}
              <button
                type="button"
                onPointerEnter={() => prefetchRoute(item.targetRoute || item.id)}
                onFocus={() => prefetchRoute(item.targetRoute || item.id)}
                onClick={() => handleCategoryClick(item)}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition-all duration-150 cursor-pointer ${isEffectiveCollapsed ? 'justify-center px-2' : ''
                  } ${isItemActive && !item.hasSub
                    ? 'bg-white text-slate-900 font-extrabold shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/50 font-semibold'
                  }`}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 shrink-0 transition-colors ${isItemActive ? 'text-slate-900' : 'text-slate-500'
                      }`}
                  />
                  {!isEffectiveCollapsed && (
                    <span className="text-[13px] tracking-tight">{item.label}</span>
                  )}
                </div>

                {!isEffectiveCollapsed && item.hasSub && (
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${isExpanded ? 'rotate-180 text-slate-700' : ''
                      }`}
                  />
                )}
              </button>

              {/* Hover flyout menu when isEffectiveCollapsed: portaled to body so it aligns directly beside the hovered item */}
              {isEffectiveCollapsed && isFlyoutOpen && typeof document !== 'undefined' && createPortal(
                <div
                  onMouseEnter={handleFlyoutContainerMouseEnter}
                  onMouseLeave={handleItemMouseLeave}
                  className="flex flex-col fixed pl-2 z-[9999] pointer-events-auto before:absolute before:-left-4 before:top-0 before:bottom-0 before:w-6 before:content-['']"
                  style={{
                    left: placement?.left || '64px',
                    top: placement?.top || (isLowerHalf ? 'auto' : '80px'),
                    bottom: placement?.bottom || (isLowerHalf ? '24px' : 'auto'),
                  }}
                >
                  <div
                    className="min-w-[210px] max-w-[260px] bg-white rounded-xl shadow-2xl border border-slate-200/90 py-1.5 px-1.5 animate-in fade-in duration-100 flex flex-col overflow-hidden"
                    style={{ maxHeight: placement?.maxHeight || 'min(480px, calc(100vh - 40px))' }}
                  >
                  {item.subItems && item.subItems.length > 0 ? (
                    <>
                      <div className="px-2.5 py-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider border-b border-slate-100 mb-1 flex items-center gap-1.5 shrink-0 bg-white select-none">
                        <Icon className="w-3.5 h-3.5 text-slate-500" />
                        <span>{item.label}</span>
                      </div>
                      <div
                        className="space-y-0.5 overflow-y-auto overscroll-contain flex-1 pr-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                        tabIndex={0}
                      >
                        {item.subItems.map((sub) => {
                          const isSubActive = isSubItemActive(sub, item.subItems);
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => {
                                setActiveRoute(sub.targetRoute || sub.id);
                                setActiveFlyoutId(null);
                              }}
                              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer text-left ${isSubActive
                                ? 'bg-slate-100 text-slate-900 font-bold'
                                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50 font-medium'
                                }`}
                            >
                              <span className="truncate">{sub.label}</span>
                              {sub.badge && (
                                <span
                                  className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded leading-none shrink-0 ${sub.badgeColor || 'bg-slate-200 text-slate-700'
                                    }`}
                                >
                                  {sub.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveRoute(item.targetRoute || item.id);
                        setActiveFlyoutId(null);
                      }}
                      className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer text-left transition ${isItemActive
                        ? 'bg-slate-100 text-slate-900 font-bold'
                        : 'text-slate-700 hover:text-slate-900 hover:bg-slate-50'
                        }`}
                    >
                      <Icon className="w-3.5 h-3.5 text-slate-500" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  )}
                  </div>
                </div>,
                document.body
              )}

              {/* Tree Branch Curving Sub-menu */}
              {item.hasSub && isExpanded && !isEffectiveCollapsed && (
                <div className="relative pl-7 pr-1 py-1 space-y-1">
                  {/* Left Continuous Vertical Spine Guide */}
                  <div className="absolute left-[22px] top-2 bottom-4 w-[1px] bg-slate-300/80 pointer-events-none" />

                  {item.subItems.map((sub) => {
                    const isSubActive = isSubItemActive(sub, item.subItems);

                    return (
                      <div key={sub.id} className="relative flex items-center">
                        {/* Tree Branch Curved Connector Line */}
                        <svg
                          className="absolute left-[-6px] w-4 h-6 text-slate-300 pointer-events-none"
                          viewBox="0 0 16 24"
                          fill="none"
                        >
                          <path
                            d="M0 0 V12 Q0 18 8 18 H14"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                        </svg>

                        {/* Subitem Button */}
                        <button
                          type="button"
                          onPointerEnter={() => prefetchRoute(sub.targetRoute || sub.id)}
                          onFocus={() => prefetchRoute(sub.targetRoute || sub.id)}
                          onClick={() => setActiveRoute(sub.targetRoute || sub.id)}
                          className={`w-full flex items-center justify-between pl-3 pr-3 py-2 rounded-xl transition-all duration-150 cursor-pointer ml-1 ${isSubActive
                            ? 'bg-white text-slate-900 font-extrabold shadow-sm'
                            : 'text-slate-500 hover:text-slate-800 hover:bg-white/40 font-medium'
                            }`}
                        >
                          <span className="text-xs truncate tracking-tight">
                            {sub.label}
                          </span>

                          <div className="flex items-center gap-1">
                            {/* Optional Number Badges (e.g. orange "3" or green "8") */}
                            {sub.badge && (
                              <span
                                className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded-md leading-none shadow-2xs shrink-0 ${sub.badgeColor || 'bg-slate-200 text-slate-700'
                                  }`}
                              >
                                {sub.badge}
                              </span>
                            )}

                            {sub.hasPlus && (
                              <span
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isPlanExpired) {
                                    window.dispatchEvent(
                                      new CustomEvent('taxzilla:show_read_only_alert', {
                                        detail: { message: 'Your subscription has expired. Renew your plan to perform this action.' },
                                      })
                                    );
                                    return;
                                  }
                                  if (sub.id === 'estimate-quotation') setActiveRoute('create-estimate');
                                  else if (sub.id === 'sale-invoices') setActiveRoute('create-sale');
                                  else if (sub.id === 'proforma-invoice') setActiveRoute('create-proforma');
                                  else if (sub.id === 'sale-order') setActiveRoute('create-sale-order');
                                  else if (sub.id === 'delivery-challan') setActiveRoute('create-delivery-challan');
                                  else if (sub.id === 'sale-return') setActiveRoute('create-credit-note');
                                  else if (sub.id === 'purchase-bills') setActiveRoute('create-purchase');
                                  else if (sub.id === 'payment-out') setActiveRoute('create-payment-out');
                                  else if (sub.id === 'expenses') setActiveRoute('create-expense');
                                  else if (sub.id === 'purchase-order') setActiveRoute('create-purchase-order');
                                  else if (sub.id === 'purchase-return') setActiveRoute('create-debit-note');
                                  else if (sub.id === 'job-work-out') {
                                    setActiveRoute('job-work-out?create=true');
                                    window.dispatchEvent(new CustomEvent('taxzilla_open_create_job_work_out'));
                                  }
                                  else if (sub.id === 'payment-in') {
                                    setActiveRoute('payment-in?create=true');
                                    window.dispatchEvent(new CustomEvent('taxzilla_open_create_payment_in'));
                                  }
                                  else if (sub.id === 'bank-accounts') {
                                    setActiveRoute('bank-accounts?create=true');
                                    window.dispatchEvent(new CustomEvent('taxzilla_open_create_bank_account'));
                                  }
                                  else if (sub.id === 'cash-in-hand') {
                                    setActiveRoute('cash-in-hand?create=true');
                                    window.dispatchEvent(new CustomEvent('taxzilla_open_create_cash_in_hand'));
                                  }
                                  else if (sub.id === 'loan-accounts') {
                                    setActiveRoute('loan-accounts?create=true');
                                    window.dispatchEvent(new CustomEvent('taxzilla_open_create_loan_account'));
                                  }
                                  else setActiveRoute(sub.targetRoute || sub.id);
                                }}
                                className={`w-4 h-4 rounded-full flex items-center justify-center transition ${
                                  isPlanExpired
                                    ? 'opacity-40 cursor-not-allowed text-slate-300'
                                    : 'text-slate-400 hover:text-[#753c8d] hover:bg-slate-100 cursor-pointer'
                                }`}
                                title={isPlanExpired ? 'Your subscription has expired. Renew your plan to perform this action.' : `Add ${sub.label}`}
                              >
                                <Plus className="w-3 h-3 stroke-[2.5]" />
                              </span>
                            )}
                          </div>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom Profile / Account Pill Card */}
      <div className="p-3 border-t border-slate-200/80 bg-[#f0f1f3] shrink-0 space-y-2">
        {isPlanExpired && !isEffectiveCollapsed && (
          <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold space-y-1.5" data-testid="sidebar-plan-expired">
            <div className="flex items-center justify-between font-bold">
              <div className="flex items-center gap-1.5 text-amber-800">
                <Lock className="w-3.5 h-3.5 text-amber-700" />
                <span>Read-Only Mode</span>
              </div>
            </div>
            <p className="text-[10px] text-amber-700 leading-tight">Subscription expired. Modifications are disabled.</p>
            <button
              type="button"
              onClick={() => {
                const plansRoute = isSuperAdmin ? 'super-admin/plans' : 'plans';
                setActiveRoute(plansRoute);
              }}
              className="w-full py-1 px-2 rounded-lg bg-[#753C8D] hover:bg-[#602e75] text-white text-[11px] font-bold shadow-xs transition cursor-pointer text-center"
            >
              Renew Plan
            </button>
          </div>
        )}
        {!isEffectiveCollapsed ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveRoute(isSuperAdmin ? 'super-admin/account' : 'edit-profile');
              }}
              className="flex-1 flex items-center justify-between px-2.5 py-2 rounded-xl bg-white/70 hover:bg-white transition-colors text-xs text-slate-800 font-semibold shadow-2xs cursor-pointer border border-slate-200/60 overflow-hidden"
            >
              <div className="flex items-center gap-2 truncate">
                {displayAvatar ? (
                  <img
                    src={displayAvatar}
                    alt="User Profile"
                    className="w-6 h-6 rounded-full object-cover shrink-0 border border-slate-200"
                  />
                ) : (
                  <div className="w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center text-[10px] font-black shrink-0">
                    {displayInitial}
                  </div>
                )}
                <div className="flex flex-col text-left truncate">
                  <span className="text-xs font-bold text-slate-900 truncate">
                    {displayName}
                  </span>
                  <span className="text-[10px] text-slate-400 capitalize font-medium">
                    {displayRole}
                  </span>
                </div>
              </div>
              <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('taxzilla_request_logout'))}
              data-testid="sidebar-signout-btn"
              className="p-2 rounded-xl bg-white/70 hover:bg-red-50 hover:text-red-600 border border-slate-200/60 text-slate-400 transition cursor-pointer shrink-0 shadow-2xs"
              title="Sign out / Switch account"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="space-y-1.5 flex flex-col items-center">
            <button
              type="button"
              onClick={() => setActiveRoute(isSuperAdmin ? 'super-admin/account' : 'edit-profile')}
              className="w-full flex items-center justify-center p-2 rounded-xl bg-white/80 hover:bg-white shadow-2xs text-slate-800 cursor-pointer"
              title={displayName}
            >
              {displayAvatar ? (
                <img
                  src={displayAvatar}
                  alt="User Profile"
                  className="w-6 h-6 rounded-full object-cover border border-slate-200"
                />
              ) : (
                <div className="w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center text-[10px] font-black">
                  {displayInitial}
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('taxzilla_request_logout'))}
              data-testid="sidebar-signout-btn-collapsed"
              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
              title="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Global Search Dialog Modal (Rendered in document.body via Portal) */}
      {isSearchModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-start justify-center pt-24 pb-8 px-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150">
          {/* Backdrop click to dismiss */}
          <div
            className="fixed inset-0"
            onClick={() => setIsSearchModalOpen(false)}
          />

          {/* Modal Container */}
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10 flex flex-col max-h-[75vh]">
            {/* Search Input Bar */}
            <div className="p-4 border-b border-slate-100 flex items-center gap-3">
              <div className="flex-1 flex items-center gap-2.5 px-3.5 py-2.5 bg-slate-50 border border-indigo-200 rounded-xl focus-within:ring-2 focus-within:ring-indigo-100 focus-within:bg-white focus-within:border-indigo-500 transition">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={searchModalQuery}
                  onChange={(e) => setSearchModalQuery(e.target.value)}
                  placeholder="Search pages, invoices, items, reports, settings..."
                  className="w-full bg-transparent outline-none text-sm text-slate-800 placeholder-slate-400 font-medium"
                />
                {searchModalQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchModalQuery("")}
                    className="text-slate-400 hover:text-slate-600 text-sm px-1 font-semibold"
                  >
                    ×
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsSearchModalOpen(false)}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                title="Close"
              >
                <span className="text-xl leading-none font-light">×</span>
              </button>
            </div>

            {/* Results / Suggestions List */}
            <div className="overflow-y-auto p-3 space-y-4 max-h-[420px]">
              {modalQuery ? (
                <div>
                  <div className="px-2 pb-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Search Results ({searchResults.length})
                  </div>
                  {searchResults.length > 0 ? (
                    <div className="space-y-1">
                      {searchResults.map((item) => {
                        const Icon = item.icon || LayoutDashboard;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setActiveRoute(item.id);
                              setIsSearchModalOpen(false);
                            }}
                            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-indigo-50/50 text-left transition cursor-pointer group border border-transparent hover:border-indigo-100"
                          >
                            <div className="flex items-center gap-3 truncate">
                              <div className="p-2 rounded-lg bg-slate-100 text-slate-600 group-hover:bg-indigo-600 group-hover:text-white transition">
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="flex flex-col truncate">
                                <span className="text-xs font-semibold text-slate-800 group-hover:text-indigo-950">
                                  {item.label}
                                </span>
                                {item.isSub && (
                                  <span className="text-[10px] text-slate-400">
                                    in {item.category}
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className="text-[11px] text-slate-400 font-medium group-hover:text-indigo-600">
                              Go →
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-8 text-xs text-slate-400">
                      No matches found for "{searchModalQuery}"
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* Suggested Pages */}
                  <div>
                    <div className="px-2 pb-1.5 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                      Suggested Pages
                    </div>
                    <div className="space-y-1">
                      {[
                        { id: "home", label: "Dashboard / Home" },
                        { id: "sale-invoices", label: "Sale Invoices" },
                        { id: "items", label: "Items & Inventory" },
                        { id: "parties", label: "Parties (Customers & Suppliers)" },
                        { id: "reports", label: "Reports & GST" },
                        { id: "settings", label: "Settings" },
                      ].map((sugg) => (
                        <button
                          key={sugg.id}
                          type="button"
                          onClick={() => {
                            setActiveRoute(sugg.id);
                            setIsSearchModalOpen(false);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-slate-50 text-left text-xs font-semibold text-slate-700 hover:text-slate-900 transition cursor-pointer"
                        >
                          <span>{sugg.label}</span>
                          <span className="text-[10px] text-slate-400 font-normal">Jump</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
      </aside>
    </>
  );
}
