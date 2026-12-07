// Human-friendly naming dictionaries for Permission Templates and System Permission Codes

export const TEMPLATE_DISPLAY_INFO = {
  ADMIN_DEFAULT: {
    displayName: 'Tenant Admin (Business Administrator)',
    roleBadge: 'Level 4 · Business Admin',
    shortDesc: 'Default administration permissions for tenant firms, invoicing, parties, godowns, and stock.',
  },
  DEVELOPER_DEFAULT: {
    displayName: 'Platform Developer (DevOps / Tech)',
    roleBadge: 'Level 1 · System Tech',
    shortDesc: 'Technical platform access: system controls, emergency kill-switches, backups, feature flags, and API keys.',
  },
  OWNER_DEFAULT: {
    displayName: 'Platform Owner (Root Authority)',
    roleBadge: 'Level 2 · Root Owner',
    shortDesc: 'Unrestricted top-level platform governance, super admin oversight, billing plans, and security policy.',
  },
  SUPER_ADMIN_DEFAULT: {
    displayName: 'Super Admin (Operations Manager)',
    roleBadge: 'Level 3 · Operations',
    shortDesc: 'Platform operations management: tenant onboarding, subscription oversight, and customer support coordination.',
  },
  USER_DEFAULT: {
    displayName: 'Staff Operator (Standard User)',
    roleBadge: 'Level 5 · Staff User',
    shortDesc: 'Standard daily business operations: sales invoices, vouchers, payments, items, and day-to-day data entry.',
  },
  Analyst: {
    displayName: 'Data & Analytics Specialist',
    roleBadge: 'BI & Reporting',
    shortDesc: 'Business intelligence: organizational usage analytics, tenant performance reports, and revenue metrics.',
  },
  'Finance Admin': {
    displayName: 'Finance & Billing Manager',
    roleBadge: 'Commercial & Revenue',
    shortDesc: 'Financial and commercial management: subscription plans, platform billing, payment tracking, and analytics.',
  },
  'Sales Admin': {
    displayName: 'Sales & Onboarding Lead',
    roleBadge: 'Sales & Growth',
    shortDesc: 'Client onboarding: tenant space creation, administrator provisioning, pricing tiers, and promotional coupons.',
  },
  'Support Admin': {
    displayName: 'Customer Support Desk Lead',
    roleBadge: 'Support & Helpdesk',
    shortDesc: 'Customer assistance: tenant support desk, ticket resolution, diagnostics, and broadcast announcements.',
  },
};

export const PERMISSION_LABELS = {
  // Organizations & Tenants
  'org.view': 'View Organizations',
  'org.create': 'Create Organizations',
  'org.create_admin': 'Create Tenant Admins',
  'org.suspend': 'Suspend Organizations',
  'org.extend': 'Extend Subscriptions',
  'org.reset_password': 'Reset Admin Passwords',
  'tenant.view_as': 'View-As Tenant',

  // Plans & Pricing
  'plan.view': 'View Plans & Pricing',
  'plan.edit': 'Edit Plans & Pricing',

  // Billing & Commercial
  'billing.view': 'View Billing & Invoices',
  'billing.edit': 'Manage Billing & Invoices',
  'coupon.apply': 'Apply Coupons',
  'coupon.manage': 'Manage Coupons',

  // Analytics & Reporting
  'analytics.view': 'View Analytics & Reports',

  // Support & Communication
  'support.manage': 'Manage Customer Support',
  'announcement.send': 'Broadcast Announcements',

  // Governance & Super Admin
  'super_admin.create': 'Create Super Admins',
  'super_admin.manage': 'Manage Super Admins',
  'owner.create': 'Create Platform Owners',
  'admin.reassign': 'Reassign Admins',
  'ADMIN_REASSIGN': 'Reassign Admins',
  'template.manage': 'Manage Templates',
  'menu.catalog.edit': 'Edit Menu Catalog',
  'settings.platform.edit': 'Platform Settings',

  // Audit & Security
  'audit.view': 'View Audit Trail',
  'audit.view_developer': 'Developer Audit Logs',

  // Technical & Backups
  'backup.view': 'View Backups',
  'backup.run': 'Run Manual Backups',
  'backup.restore': 'Restore Backups',
  'flag.edit': 'Manage Feature Flags',
  'maintenance.toggle': 'Maintenance Mode',
  'readonly.toggle': 'Read-Only Mode',
  'killswitch.use': 'Emergency Kill-Switch',
  'forcelogout.use': 'Force Logout Sessions',
  'integrity.run': 'Run Integrity Checks',
  'jobs.view': 'View Background Jobs',
  'jobs.control': 'Control Background Jobs',

  // Portal & Internal Data
  'PORTAL_DEVELOPER': 'Developer Portal Access',
  'PORTAL_OWNER': 'Owner Panel Access',
  'PORTAL_SUPER_ADMIN': 'Super Admin Console Access',
  'BUSINESS_DATA_READ': 'Read Business Data',
  'BUSINESS_DATA_WRITE': 'Write Business Data',
  'ADMIN_DEFAULT': 'Admin Role Scope',
  'DEVELOPER_DEFAULT': 'Developer Role Scope',
  'OWNER_DEFAULT': 'Owner Role Scope',
  'SUPER_ADMIN_DEFAULT': 'Super Admin Role Scope',
  'USER_DEFAULT': 'User Role Scope',
};

export function getFriendlyTemplateName(name) {
  if (!name) return '';
  return TEMPLATE_DISPLAY_INFO[name]?.displayName || name;
}

export function getFriendlyPermissionLabel(code) {
  if (!code) return '';
  return PERMISSION_LABELS[code] || code;
}
