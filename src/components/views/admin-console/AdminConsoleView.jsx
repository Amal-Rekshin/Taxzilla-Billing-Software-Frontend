import { Activity, Building2, Shield, UserCog, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import { ModuleReadOnlyBanner } from '../../common/ReadOnlyNotice';
import ActivityTab from './ActivityTab';
import FirmsTab from './FirmsTab';
import MyAccountTab from './MyAccountTab';
import UsersTab from './UsersTab';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function AdminConsoleView() {
  const auth = useAuth();
  const { organization, isPlanExpired } = auth || {};

  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('tab');
    return tab === 'requests' ? 'firms' : tab || 'users';
  });

  const [orgFirms, setOrgFirms] = useState([]);
  const [usersCount, setUsersCount] = useState(0);

  const fetchConsoleMeta = useCallback(async () => {
    try {
      const [firmsRes, usersRes] = await Promise.all([
        api.org.firms.list().catch(() => []),
        api.org.users.list({ page: 0, size: 100 }).catch(() => null),
      ]);
      setOrgFirms(firmsRes || []);
      const activeUsers = (usersRes?.content || []).filter(
        (u) => u.status !== 'DELETED' && u.accountType !== 'SUPER_ADMIN' && u.role !== 'ROLE_SUPER_ADMIN'
      );
      setUsersCount(activeUsers.length);
    } catch (err) {
      console.warn('[AdminConsoleView] Error loading meta:', err);
    }
  }, []);

  useEffect(() => {
    fetchConsoleMeta();
  }, [fetchConsoleMeta]);

  // Synchronize activeTab with URL
  const handleTabChange = (tab) => {
    setActiveTab(tab);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', tab);
    window.history.replaceState({}, '', url.toString());
  };

  const tabs = [
    {
      id: 'users',
      label: 'Users',
      icon: Users,
      count: usersCount > 0 ? usersCount : null,
    },
    {
      id: 'firms',
      label: 'Firms',
      icon: Building2,
      count: orgFirms.length > 0 ? orgFirms.length : null,
    },
    { id: 'activity', label: 'Activity', icon: Activity },
    { id: 'account', label: 'My Account', icon: UserCog },
  ];

  const handleKeyDown = (e, index) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const nextTab = tabs[(index + 1) % tabs.length];
      handleTabChange(nextTab.id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prevTab = tabs[(index - 1 + tabs.length) % tabs.length];
      handleTabChange(prevTab.id);
    } else if (e.key === 'Home') {
      e.preventDefault();
      handleTabChange(tabs[0].id);
    } else if (e.key === 'End') {
      e.preventDefault();
      handleTabChange(tabs[tabs.length - 1].id);
    }
  };

  return (
    <div className="w-full flex-1 min-h-0 p-4 sm:p-6 lg:p-8 space-y-4 sm:space-y-5 flex flex-col">
      <ModuleReadOnlyBanner className="rounded-xl" />
      {/* 1. Page Header Card */}
      <PageSectionHeader
        icon={Shield}
        title="Admin Console"
        description="Manage your workspace users, firms and security policies"
        actions={<>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-50 border border-slate-200/80 rounded-lg text-xs font-mono font-bold text-slate-700 shadow-2xs">
            <span className="w-2 h-2 rounded-full bg-[#85C041] animate-pulse" />
            <span>Org: {organization?.orgCode || 'ORG-XXXX'}</span>
          </span>
          <span className="inline-flex items-center gap-1 px-3 py-1 bg-[#753C8D]/10 border border-[#753C8D]/20 rounded-lg text-xs font-bold text-[#753C8D] shadow-2xs">
            {organization?.name || 'Workspace'}
          </span>
        </>}
        className="shrink-0"
      />

      {/* 2. Modern Segmented Sub-Navigation Bar (Enhanced UX) */}
      <div className="bg-white p-2 rounded-2xl border border-slate-200/90 shadow-2xs shrink-0">
        <nav
          role="tablist"
          aria-label="Admin Console Sub Navigation"
          className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map((tab, idx) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                role="tab"
                id={`admin-tab-${tab.id}`}
                aria-selected={isActive}
                aria-controls={`admin-panel-${tab.id}`}
                tabIndex={isActive ? 0 : -1}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                onKeyDown={(e) => handleKeyDown(e, idx)}
                className={`group flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all duration-150 whitespace-nowrap cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#753C8D] focus-visible:ring-offset-2 ${
                  isActive
                    ? 'bg-[#753C8D] text-white shadow-xs'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200/70 active:scale-[0.98]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 transition-colors ${
                    isActive ? 'text-white' : 'text-slate-500 group-hover:text-slate-800'
                  }`}
                />
                <span>{tab.label}</span>

                {tab.badge !== null && tab.badge !== undefined && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold transition-colors ${
                      isActive
                        ? 'bg-white/20 text-white border border-white/30'
                        : 'bg-[#85C041] text-white shadow-xs'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}

                {tab.count !== null && tab.count !== undefined && !tab.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold transition-colors ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* 3. Tab Panels */}
      <div
        role="tabpanel"
        id={`admin-panel-${activeTab}`}
        aria-labelledby={`admin-tab-${activeTab}`}
        className="w-full flex-1 min-h-0 focus:outline-none"
      >
        {activeTab === 'users' && (
          <UsersTab
            organization={organization}
            orgFirms={orgFirms}
          />
        )}

        {activeTab === 'firms' && (
          <FirmsTab
            organization={organization}
            firms={orgFirms}
            onRefreshFirms={fetchConsoleMeta}
          />
        )}

        {activeTab === 'activity' && <ActivityTab />}

        {activeTab === 'account' && <MyAccountTab />}
      </div>
    </div>
  );
}
