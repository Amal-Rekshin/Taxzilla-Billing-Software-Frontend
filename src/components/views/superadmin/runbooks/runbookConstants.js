export const RUNBOOK_CATEGORIES = [
  { id: 'ORGANIZATION_MANAGEMENT', label: 'Organization Management', shortLabel: 'Organizations', prefix: 'ORG', defaultModule: 'Organization & Admins' },
  { id: 'USER_MANAGEMENT', label: 'User Management', shortLabel: 'Users & Access', prefix: 'USR', defaultModule: 'My Users & Role Permissions' },
  { id: 'FIRM_BRANCH_MANAGEMENT', label: 'Firm & Branch Management', shortLabel: 'Firms & Branches', prefix: 'FRM', defaultModule: 'Set Up My Business & Firms' },
  { id: 'SUBSCRIPTION_MANAGEMENT', label: 'Subscription Management', shortLabel: 'Subscriptions', prefix: 'SUB', defaultModule: 'Plans & Subscriptions' },
  { id: 'PAYMENTS_BILLING', label: 'Payments & Billing', shortLabel: 'Payments & Billing', prefix: 'PAY', defaultModule: 'Platform Payments & Billing' },
  { id: 'APPLICATION_FEATURES', label: 'Application Features', shortLabel: 'Features & Branding', prefix: 'APP', defaultModule: 'Sidebar Access & Platform Settings' },
  { id: 'REPORTS_SHARING', label: 'Reports & Sharing', shortLabel: 'Reports & Sharing', prefix: 'RPT', defaultModule: 'Reports & Accountant Access' },
  { id: 'HELPDESK_SUPPORT', label: 'Helpdesk & Support', shortLabel: 'Helpdesk', prefix: 'SUP', defaultModule: 'Helpdesk Tickets' },
  { id: 'COMMUNICATION', label: 'Communication', shortLabel: 'Communication', prefix: 'COM', defaultModule: 'Communication Center' },
  { id: 'ACCOUNT_MANAGEMENT', label: 'Account Management', shortLabel: 'Account & Profile', prefix: 'ACC', defaultModule: 'My Account' },
  { id: 'AUDIT_OPERATIONS', label: 'Audit & Operations', shortLabel: 'Audit & Operations', prefix: 'AUD', defaultModule: 'Audit Trail' },
];

export const NAVIGATION_TABS = [
  { id: 'OVERVIEW', label: 'Overview' },
  { id: 'ALL', label: 'All Runbooks' },
  ...RUNBOOK_CATEGORIES.map((c) => ({ id: c.id, label: c.label })),
  { id: 'ARCHIVE', label: 'Archive' },
];

export const RUNBOOK_STATUS_META = {
  PUBLISHED: {
    label: 'Published',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    darkBadgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  IN_REVIEW: {
    label: 'In Review',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    darkBadgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  DRAFT: {
    label: 'Draft',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    darkBadgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
  },
  ARCHIVED: {
    label: 'Archived',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
    darkBadgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
};

export function getStatusMeta(status, isDark = false) {
  const meta = RUNBOOK_STATUS_META[status] || RUNBOOK_STATUS_META.DRAFT;
  return {
    ...meta,
    badgeClass: isDark ? meta.darkBadgeClass : meta.badgeClass,
  };
}

export const TAXZILLA_APP_MODULES = [
  { label: 'Organization & Admins', route: '/super-admin/admins' },
  { label: 'My Users', route: '/super-admin/users' },
  { label: 'Plans & Subscriptions', route: '/super-admin/plans' },
  { label: 'Platform Payments & Revenue', route: '/super-admin/payments' },
  { label: 'Platform Billing & Invoices', route: '/super-admin/platform-billing' },
  { label: 'Helpdesk Tickets', route: '/super-admin/support' },
  { label: 'Communication Center', route: '/super-admin/communications' },
  { label: 'Platform Analytics', route: '/super-admin/analytics' },
  { label: 'Audit Trail', route: '/super-admin/audit-logs' },
  { label: 'My Account', route: '/super-admin/account' },
  { label: 'Accountant Access (Shared Reports)', route: '/accountant-access' },
  { label: 'Set Up My Business', route: '/setup-business' },
  { label: 'Admin Console', route: '/admin-console' },
];

export function getCategoryLabel(categoryId) {
  const found = RUNBOOK_CATEGORIES.find((c) => c.id === String(categoryId || '').toUpperCase());
  return found ? found.label : (categoryId || 'Application Operations');
}

export function getEffectiveStatus(runbook) {
  const s = String(runbook?.status || '').toUpperCase();
  if (RUNBOOK_STATUS_META[s]) return s;
  return runbook?.published === false ? 'DRAFT' : 'PUBLISHED';
}

export function normalizeSafeUrl(rawUrl) {
  if (!rawUrl) return null;
  const val = String(rawUrl).trim();
  if (val.startsWith('/') && !val.startsWith('//')) return val;
  if (/^https?:\/\//i.test(val)) return val;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(val)) return val;
  return null;
}

export function parseRelatedModules(raw) {
  if (!raw) return [];
  return String(raw)
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const routeMatch = part.match(/\(([^)]+)\)/);
      const route = routeMatch ? routeMatch[1].trim() : null;
      const safeRoute = route && route.startsWith('/') && !route.startsWith('//') ? route : null;
      const label = part.replace(/\([^)]*\)/g, '').trim();
      return { label: label || part, route: safeRoute };
    });
}

export function parseAttachments(rawJson) {
  if (!rawJson) return [];
  try {
    const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => ({
        title: String(item?.title || 'Application Screenshot').trim(),
        url: normalizeSafeUrl(item?.url),
        caption: String(item?.caption || '').trim(),
      }))
      .filter((item) => Boolean(item.url));
  } catch {
    return [];
  }
}

export function resolveRunbookPermissions(user) {
  const rawRole = String(user?.accountType || user?.role || '').replace(/^ROLE_/, '').toUpperCase();
  const userId = user?.id ? String(user.id) : null;
  const isDeveloper = rawRole === 'DEVELOPER';
  const isOwner = rawRole === 'OWNER';
  const isSuperAdmin = rawRole === 'SUPER_ADMIN';
  const isGlobalEditor = isDeveloper || isOwner;

  const canCreate = isGlobalEditor || isSuperAdmin;
  const canApproveAndPublish = isGlobalEditor;

  const canEditRunbook = (runbook) => {
    if (!runbook) return false;
    if (isGlobalEditor) return true;
    if (!isSuperAdmin) return false;
    const isScoped = String(runbook.scopeType || '').toUpperCase() === 'SUPER_ADMIN';
    if (!isScoped) return false;
    return !runbook.ownerSuperAdminId || !userId || String(runbook.ownerSuperAdminId) === userId;
  };

  const canArchiveRunbook = (runbook) => canEditRunbook(runbook);

  return {
    role: rawRole,
    userId,
    isDeveloper,
    isOwner,
    isSuperAdmin,
    isGlobalEditor,
    canCreate,
    canApproveAndPublish,
    canEditRunbook,
    canArchiveRunbook,
  };
}
