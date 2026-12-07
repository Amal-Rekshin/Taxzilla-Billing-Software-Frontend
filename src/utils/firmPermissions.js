/**
 * Per-firm permissions of User accounts (mirrors FirmPermissionCatalog on the backend, which enforces them).
 * A User can hold different permissions in each assigned firm; Admins and platform roles are not restricted.
 */
import { MENU_KEY_MAP } from '../config/menuCatalog';

/** Fallback catalog (the Users screen loads the authoritative one from /api/org/permission-catalog). */
export const PERMISSION_MODULES = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    actions: ['view', 'sales', 'purchases', 'receivables', 'payables', 'cash', 'stock', 'transactions', 'profit', 'gst', 'charts', 'plan'],
  },
  { key: 'sales', label: 'Sales', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'purchase', label: 'Purchase', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'inventory', label: 'Inventory', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'parties', label: 'Customers & Suppliers', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'accounting', label: 'Accounting', actions: ['view', 'create', 'edit', 'delete'] },
  { key: 'reports', label: 'Reports', actions: ['view', 'export'] },
  { key: 'settings', label: 'Settings', actions: ['view', 'manage'] },
];

export const ALL_PERMISSIONS = PERMISSION_MODULES.flatMap((m) => m.actions.map((a) => `${m.key}.${a}`));

/** Ready-made sets offered in the Users screen. */
export const PERMISSION_PRESETS = {
  full: { label: 'Full access', permissions: ALL_PERMISSIONS },
  viewOnly: {
    label: 'View only',
    permissions: PERMISSION_MODULES.map((m) => `${m.key}.view`),
  },
  salesStaff: {
    label: 'Sales staff',
    permissions: ['sales.view', 'sales.create', 'sales.edit', 'parties.view', 'parties.create', 'inventory.view'],
  },
  accountant: {
    label: 'Accountant',
    permissions: [
      'sales.view', 'purchase.view', 'purchase.create', 'purchase.edit', 'parties.view',
      'accounting.view', 'accounting.create', 'accounting.edit', 'reports.view', 'reports.export',
    ],
  },
};

/** Adds the implied "view" of a module when any other action of it is granted; keeps catalog order. */
export function normalizePermissions(perms) {
  const set = new Set();
  (perms || []).forEach((p) => {
    if (!ALL_PERMISSIONS.includes(p)) return;
    set.add(p);
    set.add(`${p.split('.')[0]}.view`);
  });
  return ALL_PERMISSIONS.filter((p) => set.has(p));
}

/** Menu key (most specific first) → permission it needs in the active firm. */
const MENU_PERMISSIONS = [
  ['sale.payment-in', 'accounting.view'],
  ['purchase.payment-out', 'accounting.view'],
  ['sale', 'sales.view'],
  ['purchase', 'purchase.view'],
  ['items', 'inventory.view'],
  ['parties', 'parties.view'],
  ['cashBank', 'accounting.view'],
  ['accounting', 'accounting.view'],
  ['reports', 'reports.view'],
  ['settings', 'settings.view'],
];

/** Permission a menu key / page id needs, or null when it is not firm-restricted. */
export function permissionForMenuKey(key) {
  if (!key) return null;
  const clean = key.startsWith('/') ? key.slice(1) : key;
  const mapped = MENU_KEY_MAP.get(clean) || MENU_KEY_MAP.get(clean.toLowerCase());
  const full = mapped?.fullKey || clean;
  for (const [prefix, perm] of MENU_PERMISSIONS) {
    if (full === prefix || full.startsWith(`${prefix}.`)) return perm;
  }
  return null;
}

/** Human text for a permission key, e.g. "sales.create" → "Sales: Create". */
export function describePermission(perm) {
  const [mod, action] = String(perm || '').split('.');
  const m = PERMISSION_MODULES.find((x) => x.key === mod);
  const a = action ? action.charAt(0).toUpperCase() + action.slice(1) : '';
  return m ? `${m.label}: ${a}` : perm;
}
