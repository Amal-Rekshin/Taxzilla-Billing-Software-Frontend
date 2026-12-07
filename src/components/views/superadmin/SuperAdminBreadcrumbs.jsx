import {
  Activity,
  BarChart3,
  BookOpen,
  Building,
  ChevronRight,
  Database,
  FileSpreadsheet,
  FileText,
  Headphones,
  IndianRupee,
  Layers,
  LayoutDashboard,
  Megaphone,
  Package,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sliders,
  UserCheck,
  Users
} from 'lucide-react';
import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import PlatformStatusPill from './PlatformStatusPill';

const ROUTE_CONFIG = {
  dashboard: { label: 'Dashboard', icon: LayoutDashboard, category: 'Core' },
  admins: { label: 'Organization & Admins', icon: Building, category: 'Tenants' },
  plans: { label: 'Plans & Entitlements', icon: Package, category: 'Commercial' },
  payments: { label: 'Platform Payments', icon: IndianRupee, category: 'Commercial' },
  'platform-billing': { label: 'Platform Billing & Invoices', icon: FileSpreadsheet, category: 'Commercial' },
  users: { label: 'Global Users Directory', icon: Users, category: 'Core' },
  analytics: { label: 'Platform Analytics', icon: BarChart3, category: 'Operations' },
  explorer: { label: 'Tenant Data Explorer', icon: Layers, category: 'Operations' },
  system: { label: 'System Monitoring & Health', icon: Activity, category: 'Operations' },
  backups: { label: 'Database Backups', icon: Database, category: 'Operations' },
  support: { label: 'Support Ticket Inbox', icon: Headphones, category: 'Support' },
  'audit-logs': { label: 'Audit Trail & Compliance', icon: FileText, category: 'Operations' },
  'menu-control': { label: 'Global Menu Permissions', icon: Sliders, category: 'Configuration' },
  communications: { label: 'Broadcast Communications', icon: Megaphone, category: 'Configuration' },
  settings: { label: 'Platform Security & Settings', icon: Settings, category: 'Configuration' },
  help: { label: 'Runbooks & Documentation', icon: BookOpen, category: 'Documentation' },
  account: { label: 'Super Admin Account', icon: UserCheck, category: 'Account' },
  hierarchy: { label: 'Role Hierarchy & Governance', icon: ShieldCheck, category: 'Governance' },
};

export default function SuperAdminBreadcrumbs({
  customCrumbs = null,
  activeEntityName = null,
  activeEntityCode = null,
  onRefresh = null,
  rightActions = null,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;

  // Split path: /super-admin/admins/123 -> ['super-admin', 'admins', '123']
  const segments = pathname.replace(/^\//, '').split('/');
  const subSection = segments[1] || 'dashboard';
  const detailId = segments[2];

  const sectionConfig = ROUTE_CONFIG[subSection] || {
    label: subSection.charAt(0).toUpperCase() + subSection.slice(1),
    icon: ShieldCheck,
    category: 'Console',
  };

  const SectionIcon = sectionConfig.icon;

  return (
    <div className="bg-white border-b border-slate-200/80 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
      {/* Breadcrumb Trail */}
      <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-1.5 text-xs">
        {/* Root: Super Admin */}
        <Link
          to="/super-admin/dashboard"
          className="flex items-center gap-1.5 text-slate-500 hover:text-purple-700 font-semibold transition px-2 py-1 rounded-md hover:bg-slate-100"
        >
          <ShieldCheck className="w-4 h-4 text-purple-600" />
          <span>Super Admin</span>
        </Link>

        {/* Separator */}
        <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />

        {/* Category Badge (optional context) */}
        {sectionConfig.category && (
          <span className="hidden md:inline-flex items-center text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-slate-50 border border-slate-200/60 px-1.5 py-0.5 rounded">
            {sectionConfig.category}
          </span>
        )}

        {/* Sub-Section */}
        <Link
          to={`/super-admin/${subSection}`}
          className={`flex items-center gap-1.5 font-semibold transition px-2 py-1 rounded-md ${
            detailId || activeEntityName
              ? 'text-slate-500 hover:text-purple-700 hover:bg-slate-100'
              : 'text-purple-900 bg-purple-50 font-bold'
          }`}
        >
          <SectionIcon className="w-3.5 h-3.5 text-purple-600 shrink-0" />
          <span>{sectionConfig.label}</span>
        </Link>

        {/* Entity / Detail Level */}
        {(detailId || activeEntityName) && (
          <>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
            <div className="flex items-center gap-1.5 px-2 py-1 bg-purple-100/70 text-purple-900 rounded-md font-bold">
              {activeEntityCode && (
                <span className="font-mono text-[10px] px-1.5 py-0.2 bg-white text-purple-700 rounded border border-purple-200">
                  {activeEntityCode}
                </span>
              )}
              <span className="max-w-[200px] sm:max-w-xs truncate">
                {activeEntityName || detailId}
              </span>
            </div>
          </>
        )}
      </nav>

      {/* Right-Hand Quick Status & Context Actions */}
      <div className="flex items-center gap-2">
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="flex items-center gap-1 text-slate-500 hover:text-slate-800 text-xs px-2 py-1 rounded hover:bg-slate-100 transition cursor-pointer"
            title="Refresh current view"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        )}

        <PlatformStatusPill />

        {rightActions}
      </div>
    </div>
  );
}

