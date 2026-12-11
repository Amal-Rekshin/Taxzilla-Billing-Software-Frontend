import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Globe,
  Info,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Sliders,
  Square,
  Users
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

const ROLES = [
  { id: 'SUPER_ADMIN', label: 'Super Admin', description: 'Platform Organization Super Administrators', icon: Shield },
  { id: 'ADMIN', label: 'Admin', description: 'Business & Organization Administrators', icon: Users },
  { id: 'USER', label: 'User', description: 'Standard Staff & Operational Users', icon: Users },
];
  
export default function SidebarAccessControlView() {
  const queryClient = useQueryClient();
  const auth = useAuth();
  const location = useLocation();

  const isOwner = Boolean(auth?.isOwner || auth?.accountType === 'OWNER');
  const isDeveloper = Boolean(auth?.isDeveloper || auth?.accountType === 'DEVELOPER');
  // Developer and Owner both manage the one global configuration (the backend enforces the same rule).
  const canManage = isOwner || isDeveloper;

  // Detect whether view is rendered inside Developer Portal or Owner Panel
  const isDevRoute = location.pathname.startsWith('/developer') || Boolean(isDeveloper && !isOwner);

  const [activeRole, setActiveRole] = useState('SUPER_ADMIN');
  const [expandedGroups, setExpandedGroups] = useState(new Set());
  const [roleConfigs, setRoleConfigs] = useState({});
  const [pendingChanges, setPendingChanges] = useState({});
  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [targetRoleSwitch, setTargetRoleSwitch] = useState(null);

  // 1. Fetch sidebar configurations for all roles
  const { data: serverData, isLoading, isFetching, isError, error: loadError, refetch } = useQuery({
    queryKey: ['sidebar-access-control'],
    queryFn: async () => {
      const res = await api.owner.sidebarAccess.list();
      return res || {};
    },
    staleTime: 30_000,
    // A background refetch re-syncs local state and would discard unsaved toggles.
    refetchOnWindowFocus: false,
  });

  // Synchronize server data into local state
  useEffect(() => {
    if (serverData && typeof serverData === 'object') {
      const parsedConfigs = {};
      for (const roleKey of ['SUPER_ADMIN', 'ADMIN', 'USER']) {
        const roleData = serverData[roleKey];
        const stateMap = {};
        if (roleData && Array.isArray(roleData.items)) {
          const flatten = (items) => {
            for (const item of items) {
              stateMap[item.key] = Boolean(item.enabled);
              if (item.subItems && item.subItems.length > 0) {
                flatten(item.subItems);
              }
            }
          };
          flatten(roleData.items);
        }
        parsedConfigs[roleKey] = stateMap;
      }
      setRoleConfigs(parsedConfigs);
      setPendingChanges({});
    }
  }, [serverData]);

  // Derive dynamic catalog from server response for active role, falling back to static MENU_CATALOG
  const activeRoleItems = useMemo(() => {
    const roleData = serverData?.[activeRole];
    if (roleData && Array.isArray(roleData.items) && roleData.items.length > 0) {
      return roleData.items.map((node) => ({
        key: node.key,
        label: node.label,
        route: node.route,
        sortOrder: node.sortOrder,
        children: (node.subItems || []).map((sub) => ({
          key: sub.key,
          label: sub.label,
          route: sub.route,
          sortOrder: sub.sortOrder,
        })),
      }));
    }
    // Never fall back to a static catalog: saving from a guessed state would overwrite the real configuration.
    return [];
  }, [serverData, activeRole]);

  // Editing needs the stored configuration of the active role to be loaded.
  const canEdit = canManage && !isError && activeRoleItems.length > 0;

  // Expand all parent items by default on initial load
  useEffect(() => {
    if (activeRoleItems.length > 0 && expandedGroups.size === 0) {
      const allParentKeys = activeRoleItems.filter((item) => item.children && item.children.length > 0).map((i) => i.key);
      setExpandedGroups(new Set(allParentKeys));
    }
  }, [activeRoleItems]);

  // Compute current effective state for active role
  const baseState = useMemo(() => {
    return roleConfigs[activeRole] || {};
  }, [roleConfigs, activeRole]);

  const currentState = useMemo(() => {
    const rolePending = pendingChanges[activeRole] || {};
    return { ...baseState, ...rolePending };
  }, [baseState, pendingChanges, activeRole]);

  const hasUnsavedChanges = useMemo(() => {
    const rolePending = pendingChanges[activeRole];
    if (!rolePending) return false;
    for (const key of Object.keys(rolePending)) {
      if (rolePending[key] !== baseState[key]) {
        return true;
      }
    }
    return false;
  }, [pendingChanges, activeRole, baseState]);

  // Window beforeunload warning if unsaved changes exist
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Handle role tab change with unsaved changes prompt
  const handleRoleChange = (roleId) => {
    if (roleId === activeRole) return;
    if (hasUnsavedChanges) {
      setTargetRoleSwitch(roleId);
      setDiscardConfirmOpen(true);
    } else {
      setActiveRole(roleId);
    }
  };

  const confirmDiscardAndSwitch = () => {
    if (targetRoleSwitch) {
      setPendingChanges((prev) => {
        const next = { ...prev };
        delete next[activeRole];
        return next;
      });
      setActiveRole(targetRoleSwitch);
      setTargetRoleSwitch(null);
    }
    setDiscardConfirmOpen(false);
  };

  // Toggle parent menu item
  const handleToggleParent = (parentKey, e) => {
    e?.stopPropagation();
    if (!canEdit) return;

    const currentVal = currentState[parentKey] !== false; // defaults true
    const newVal = !currentVal;

    setPendingChanges((prev) => {
      const roleEdits = { ...(prev[activeRole] || {}) };
      roleEdits[parentKey] = newVal;
      return { ...prev, [activeRole]: roleEdits };
    });
  };

  // Toggle child submenu item
  const handleToggleChild = (childKey, parentKey, e) => {
    e?.stopPropagation();
    if (!canEdit) return;

    // Check parent state
    const parentVal = currentState[parentKey] !== false;
    if (!parentVal) {
      // Submenu cannot be enabled if parent is disabled
      return;
    }

    const currentChildVal = currentState[childKey] !== false;
    const newChildVal = !currentChildVal;

    setPendingChanges((prev) => {
      const roleEdits = { ...(prev[activeRole] || {}) };
      roleEdits[childKey] = newChildVal;
      return { ...prev, [activeRole]: roleEdits };
    });
  };

  // Toggle expand / collapse
  const toggleGroupExpand = (key) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const expandAll = () => {
    const all = activeRoleItems.filter((i) => i.children && i.children.length > 0).map((i) => i.key);
    setExpandedGroups(new Set(all));
  };

  const collapseAll = () => {
    setExpandedGroups(new Set());
  };

  // Select all menus and submenus for active role
  const handleSelectAll = () => {
    if (!canEdit) return;
    const edits = {};
    for (const item of activeRoleItems) {
      edits[item.key] = true;
      if (item.children) {
        for (const child of item.children) {
          edits[child.key] = true;
        }
      }
    }
    setPendingChanges((prev) => ({
      ...prev,
      [activeRole]: edits,
    }));
  };

  // Clear all menus and submenus for active role
  const handleClearAll = () => {
    if (!canEdit) return;
    const edits = {};
    for (const item of activeRoleItems) {
      edits[item.key] = false;
      if (item.children) {
        for (const child of item.children) {
          edits[child.key] = false;
        }
      }
    }
    setPendingChanges((prev) => ({
      ...prev,
      [activeRole]: edits,
    }));
  };

  // Reset unsaved changes
  const handleReset = () => {
    setPendingChanges((prev) => {
      const next = { ...prev };
      delete next[activeRole];
      return next;
    });
  };

  // Save Mutation
  const saveMutation = useMutation({
    mutationFn: async () => {
      const payloadItems = [];
      for (const item of activeRoleItems) {
        payloadItems.push({
          menuKey: item.key,
          parentMenuKey: null,
          enabled: currentState[item.key] !== false,
        });
        if (item.children) {
          for (const child of item.children) {
            payloadItems.push({
              menuKey: child.key,
              parentMenuKey: item.key,
              enabled: currentState[child.key] !== false,
            });
          }
        }
      }
      return api.owner.sidebarAccess.update(activeRole, { items: payloadItems });
    },
    onSuccess: (updatedConfig) => {
      // Show the saved state at once (the response is the role's configuration as stored), then re-read all roles.
      if (updatedConfig && Array.isArray(updatedConfig.items)) {
        queryClient.setQueryData(['sidebar-access-control'], (prev) => ({ ...(prev || {}), [activeRole]: updatedConfig }));
      }
      queryClient.invalidateQueries({ queryKey: ['sidebar-access-control'] });
      // Invalidate current user menu cache and notify all tabs/windows in real time
      window.dispatchEvent(new CustomEvent('taxzilla_menu_access_updated'));
      try {
        localStorage.setItem('taxzilla_menu_sync_event', Date.now().toString());
      } catch {}
      setPendingChanges((prev) => {
        const next = { ...prev };
        delete next[activeRole];
        return next;
      });
      setConfirmSaveOpen(false);
      setFeedback({
        type: 'success',
        message: `Sidebar visibility settings for ${activeRole} saved successfully.`,
      });
      setTimeout(() => setFeedback({ type: '', message: '' }), 5000);
    },
    onError: (err) => {
      setConfirmSaveOpen(false);
      const detail = err?.data?.message || err?.response?.data?.message || err?.message;
      setFeedback({
        type: 'error',
        message: detail
          ? `Failed to save the ${activeRole} configuration: ${detail}`
          : 'Failed to save sidebar configuration. Please try again.',
      });
    },
  });

  return (
    <div className={`max-w-full mx-auto space-y-6 ${isDevRoute ? 'text-slate-100' : 'text-slate-900'}`}>
      {/* Header */}
      <PageSectionHeader
        tone={isDevRoute ? 'dark' : 'light'}
        icon={Sliders}
        title="Sidebar Access Control"
        description="Manage sidebar menu and submenu visibility for customer roles (Super Admin, Admin, and User)."
        actions={<>
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-lg transition disabled:opacity-50 shadow-sm cursor-pointer ${
              isDevRoute
                ? 'text-slate-200 bg-slate-900 border border-slate-700 hover:bg-slate-800 hover:text-white'
                : 'text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#753C8D]/30'
            }`}
            title="Refresh current settings"
          >
            <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin text-[#753C8D]' : ''}`} />
            Refresh
          </button>
        </>}
      />

      {/* Global scope notice */}
      <div className={`p-4 rounded-xl flex items-start gap-3 shadow-sm ${
        isDevRoute
          ? 'bg-slate-900 border border-slate-800 text-slate-300'
          : 'bg-slate-50 border border-slate-200 text-slate-700'
      }`}>
        <Globe className={`w-5 h-5 shrink-0 mt-0.5 ${isDevRoute ? 'text-[#85C041]' : 'text-[#753C8D]'}`} />
        <div className="text-sm">
          <strong className={`font-semibold ${isDevRoute ? 'text-white' : 'text-slate-900'}`}>Global configuration:</strong>{' '}
          these settings apply to every Super Admin, Admin and User account on the platform, existing and new.
          Organizations and individual accounts cannot override them.
        </div>
      </div>

      {/* Feedback Toast Banner */}
      {feedback.message && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-sm transition-all duration-300 shadow-sm ${
            feedback.type === 'success'
              ? isDevRoute
                ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-200'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : isDevRoute
              ? 'bg-rose-950/40 border-rose-500/30 text-rose-200'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'success' ? (
              <CheckCircle2 className={`w-5 h-5 shrink-0 ${isDevRoute ? 'text-emerald-400' : 'text-emerald-600'}`} />
            ) : (
              <AlertTriangle className={`w-5 h-5 shrink-0 ${isDevRoute ? 'text-rose-400' : 'text-rose-600'}`} />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback({ type: '', message: '' })}
            className={`text-sm font-semibold px-2 py-1 cursor-pointer ${isDevRoute ? 'text-slate-400 hover:text-white' : 'text-slate-400 hover:text-slate-600'}`}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Role Selection Tabs */}
      <div className={`rounded-2xl border p-2 shadow-sm ${isDevRoute ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {ROLES.map((role) => {
            const Icon = role.icon;
            const isSelected = activeRole === role.id;
            return (
              <button
                key={role.id}
                onClick={() => handleRoleChange(role.id)}
                className={`flex items-start gap-3.5 p-4 rounded-xl text-left transition-all relative cursor-pointer ${
                  isSelected
                    ? isDevRoute
                      ? 'bg-[#753C8D]/25 border-2 border-[#753C8D] text-white shadow-sm'
                      : 'bg-[#753C8D]/10 border-2 border-[#753C8D] text-slate-900 shadow-sm'
                    : isDevRoute
                    ? 'border-2 border-transparent hover:bg-slate-800/80 text-slate-400'
                    : 'border-2 border-transparent hover:bg-slate-50 text-slate-600'
                }`}
              >
                <div
                  className={`p-2 rounded-lg shrink-0 ${
                    isSelected
                      ? 'bg-[#753C8D] text-white'
                      : isDevRoute
                      ? 'bg-slate-800 text-slate-300'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`font-semibold text-sm leading-tight ${
                      isSelected
                        ? isDevRoute ? 'text-white' : 'text-slate-900'
                        : isDevRoute ? 'text-slate-200' : 'text-slate-900'
                    }`}>
                      {role.label}
                    </span>
                    {isSelected && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#85C041] text-white">
                        Active
                      </span>
                    )}
                  </div>
                  <p className={`text-xs mt-1 line-clamp-1 ${
                    isSelected
                      ? isDevRoute ? 'text-slate-300' : 'text-slate-500'
                      : isDevRoute ? 'text-slate-400' : 'text-slate-500'
                  }`}>
                    {role.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Action Toolbar */}
      <div className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm ${
        isDevRoute ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
      }`}>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleSelectAll}
            disabled={!canEdit || isLoading}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition disabled:opacity-40 cursor-pointer ${
              isDevRoute
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/60'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <CheckSquare className={`w-3.5 h-3.5 ${isDevRoute ? 'text-slate-300' : 'text-slate-600'}`} />
            Select All
          </button>
          <button
            onClick={handleClearAll}
            disabled={!canEdit || isLoading}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition disabled:opacity-40 cursor-pointer ${
              isDevRoute
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/60'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <Square className={`w-3.5 h-3.5 ${isDevRoute ? 'text-slate-300' : 'text-slate-600'}`} />
            Clear All
          </button>
          <span className={`h-4 w-px mx-1 hidden sm:inline ${isDevRoute ? 'bg-slate-800' : 'bg-slate-200'}`} />
          <button
            onClick={expandAll}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition cursor-pointer ${
              isDevRoute
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/60'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <Maximize2 className={`w-3.5 h-3.5 ${isDevRoute ? 'text-slate-300' : 'text-slate-600'}`} />
            Expand All
          </button>
          <button
            onClick={collapseAll}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition cursor-pointer ${
              isDevRoute
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/60'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
            }`}
          >
            <Minimize2 className={`w-3.5 h-3.5 ${isDevRoute ? 'text-slate-300' : 'text-slate-600'}`} />
            Collapse All
          </button>
        </div>

        <div className="flex items-center gap-2.5 ml-auto">
          {hasUnsavedChanges && (
            <span className={`text-xs font-medium flex items-center gap-1.5 px-2.5 py-1 rounded-md border animate-pulse ${
              isDevRoute
                ? 'bg-amber-950/40 text-amber-300 border-amber-500/30'
                : 'bg-amber-50 text-amber-600 border-amber-200'
            }`}>
              <AlertTriangle className="w-3.5 h-3.5" />
              Unsaved changes pending
            </span>
          )}
          <button
            onClick={handleReset}
            disabled={!hasUnsavedChanges || !canEdit}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition disabled:opacity-40 cursor-pointer ${
              isDevRoute
                ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-300'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
          <button
            onClick={() => setConfirmSaveOpen(true)}
            disabled={!hasUnsavedChanges || !canEdit || saveMutation.isPending}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#753C8D] hover:bg-[#622f77] rounded-lg transition shadow-sm disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Save className={`w-3.5 h-3.5 ${saveMutation.isPending ? 'animate-spin' : ''}`} />
            {saveMutation.isPending ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </div>

      {/* Menu Tree List */}
      <div className="space-y-3">
        {isError && !isLoading ? (
          <div className={`rounded-2xl border p-8 text-center shadow-sm ${
            isDevRoute ? 'bg-rose-950/30 border-rose-500/30 text-rose-200' : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}>
            <AlertTriangle className="w-8 h-8 mx-auto mb-3" />
            <p className="text-sm font-medium">
              Could not load the sidebar configuration{loadError?.message ? `: ${loadError.message}` : '.'}
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#753C8D] hover:bg-[#622f77] rounded-lg cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        ) : isLoading ? (
          <div className={`rounded-2xl border p-12 text-center shadow-sm ${
            isDevRoute ? 'bg-slate-900 border-slate-800 text-slate-400' : 'bg-white border-slate-200 text-slate-500'
          }`}>
            <RefreshCw className="w-8 h-8 animate-spin mx-auto text-[#753C8D] mb-3" />
            <p className="text-sm font-medium">Loading menu catalog and saved access matrix...</p>
          </div>
        ) : (
          activeRoleItems.map((group) => {
            const hasChildren = group.children && group.children.length > 0;
            const isGroupExpanded = expandedGroups.has(group.key);
            const isParentEnabled = currentState[group.key] !== false;

            // Count enabled submenus
            const totalSubs = hasChildren ? group.children.length : 0;
            const enabledSubsCount = hasChildren
              ? group.children.filter((sub) => currentState[sub.key] !== false).length
              : 0;

            return (
              <div
                key={group.key}
                className={`rounded-xl border transition-all duration-200 overflow-hidden shadow-sm ${
                  isDevRoute
                    ? isParentEnabled
                      ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
                      : 'bg-slate-900/60 border-slate-800/60 opacity-80'
                    : isParentEnabled
                    ? 'bg-white border-slate-200 hover:border-slate-300'
                    : 'border-slate-200 bg-slate-50/70 opacity-80'
                }`}
              >
                {/* Parent Row */}
                <div
                  onClick={() => hasChildren && toggleGroupExpand(group.key)}
                  className={`flex items-center justify-between p-4 cursor-pointer select-none transition ${
                    isDevRoute
                      ? isParentEnabled
                        ? 'hover:bg-slate-800/60'
                        : 'bg-slate-950/40'
                      : isParentEnabled
                      ? 'hover:bg-slate-50/80'
                      : 'bg-slate-100/60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {hasChildren ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleGroupExpand(group.key);
                        }}
                        className={`p-1 rounded transition cursor-pointer ${
                          isDevRoute ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-200 text-slate-500'
                        }`}
                      >
                        {isGroupExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </button>
                    ) : (
                      <div className="w-6" />
                    )}

                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`font-semibold text-sm tracking-tight ${isDevRoute ? 'text-white' : 'text-slate-900'}`}>
                          {group.label}
                        </span>
                        <code className={`text-[11px] font-mono px-1.5 py-0.5 rounded ${
                          isDevRoute ? 'text-slate-400 bg-slate-950 border border-slate-800' : 'text-slate-400 bg-slate-100'
                        }`}>
                          {group.key}
                        </code>
                        {hasChildren && (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${
                              isParentEnabled && enabledSubsCount > 0
                                ? isDevRoute
                                  ? 'bg-[#85C041]/15 text-[#85C041] border border-[#85C041]/30'
                                  : 'bg-[#85C041]/15 text-[#63932a]'
                                : isDevRoute
                                ? 'bg-slate-800 text-slate-400 border border-slate-700'
                                : 'bg-slate-200 text-slate-600'
                            }`}
                          >
                            {isParentEnabled ? `${enabledSubsCount} / ${totalSubs} enabled` : 'Group Disabled'}
                          </span>
                        )}
                      </div>
                      {group.route && <p className="text-[11px] text-slate-400 mt-0.5">Route: {group.route}</p>}
                    </div>
                  </div>

                  {/* Parent Toggle Switch */}
                  <div className="flex items-center gap-3 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      {isParentEnabled ? (
                        <span className="text-[#85C041]">ON</span>
                      ) : (
                        <span className="text-slate-400">OFF</span>
                      )}
                    </span>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isParentEnabled}
                        disabled={!canEdit}
                        onChange={(e) => handleToggleParent(group.key, e)}
                        className="sr-only peer"
                      />
                      <div className={`w-11 h-6 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#85C041] disabled:opacity-50 ${
                        isDevRoute
                          ? 'bg-slate-800 border border-slate-700 after:border-slate-600'
                          : 'bg-slate-200 after:border-slate-300'
                      }`} />
                    </label>
                  </div>
                </div>

                {/* Submenu Accordion Panel */}
                {hasChildren && isGroupExpanded && (
                  <div className={`border-t p-4 space-y-2 ${
                    isDevRoute ? 'border-slate-800 bg-slate-950/60' : 'border-slate-100 bg-slate-50/50'
                  }`}>
                    {!isParentEnabled && (
                      <div className={`p-3 mb-2 rounded-lg text-xs flex items-center gap-2 ${
                        isDevRoute
                          ? 'bg-amber-950/30 border border-amber-500/30 text-amber-200'
                          : 'bg-amber-50 border border-amber-200 text-amber-900'
                      }`}>
                        <Info className={`w-4 h-4 shrink-0 ${isDevRoute ? 'text-amber-400' : 'text-amber-600'}`} />
                        <span>
                          Parent group is disabled. All submenus are automatically hidden in customer navigation, but their saved
                          preference is preserved when re-enabled.
                        </span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {group.children.map((sub) => {
                        const isSubEnabled = isParentEnabled && currentState[sub.key] !== false;
                        const isLocallyEnabled = currentState[sub.key] !== false;

                        return (
                          <div
                            key={sub.key}
                            onClick={(e) => isParentEnabled && handleToggleChild(sub.key, group.key, e)}
                            className={`flex items-center justify-between p-3 rounded-lg border transition ${
                              isDevRoute
                                ? !isParentEnabled
                                  ? 'bg-slate-900/30 border-slate-800/40 opacity-50 cursor-not-allowed'
                                  : isSubEnabled
                                  ? 'bg-slate-900 border-slate-800 hover:border-slate-700 shadow-2xs cursor-pointer'
                                  : 'bg-slate-900/50 border-slate-800/70 hover:bg-slate-900 cursor-pointer'
                                : !isParentEnabled
                                ? 'bg-slate-100/50 border-slate-200 opacity-60 cursor-not-allowed'
                                : isSubEnabled
                                ? 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs cursor-pointer'
                                : 'bg-white/60 border-slate-200 hover:bg-white cursor-pointer'
                            }`}
                          >
                            <div className="min-w-0 pr-3">
                              <p className={`text-xs font-medium truncate ${
                                isDevRoute
                                  ? isSubEnabled ? 'text-slate-200' : 'text-slate-400'
                                  : 'text-slate-800'
                              }`}>
                                {sub.label}
                              </p>
                              <code className={`text-[10px] font-mono truncate block mt-0.5 ${
                                isDevRoute ? 'text-slate-500' : 'text-slate-400'
                              }`}>
                                {sub.key}
                              </code>
                            </div>

                            <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                              <span className="text-[10px] font-semibold text-slate-400">
                                {isLocallyEnabled ? (
                                  <span className={isParentEnabled ? 'text-[#85C041]' : 'text-slate-400'}>ON</span>
                                ) : (
                                  'OFF'
                                )}
                              </span>
                              <input
                                type="checkbox"
                                checked={isLocallyEnabled}
                                disabled={!canEdit || !isParentEnabled}
                                onChange={(e) => handleToggleChild(sub.key, group.key, e)}
                                className={`w-4 h-4 rounded text-[#85C041] focus:ring-[#85C041] cursor-pointer disabled:opacity-40 ${
                                  isDevRoute ? 'border-slate-700 bg-slate-800' : 'border-slate-300'
                                }`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Confirmation Modal Before Saving */}
      {confirmSaveOpen && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in duration-200 ${
          isDevRoute ? 'bg-slate-950/80' : 'bg-slate-900/40'
        }`}>
          <div className={`rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 border ${
            isDevRoute ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl ${isDevRoute ? 'bg-[#753C8D]/20 text-[#85C041]' : 'bg-[#753C8D]/10 text-[#753C8D]'}`}>
                <Save className="w-6 h-6" />
              </div>
              <div>
                <h3 className={`text-lg font-bold ${isDevRoute ? 'text-white' : 'text-slate-900'}`}>Confirm Save Changes</h3>
                <p className={`text-xs ${isDevRoute ? 'text-slate-400' : 'text-slate-500'}`}>Apply sidebar access matrix for {activeRole}</p>
              </div>
            </div>

            <p className={`text-sm leading-relaxed ${isDevRoute ? 'text-slate-300' : 'text-slate-600'}`}>
              Are you sure you want to update the sidebar menu visibility for <strong>{activeRole}</strong>?
              These changes will immediately govern which sidebar items and backend endpoints are accessible to all users assigned this role.
            </p>

            <div className={`flex items-center justify-end gap-3 pt-3 border-t ${isDevRoute ? 'border-slate-800' : 'border-slate-100'}`}>
              <button
                type="button"
                onClick={() => setConfirmSaveOpen(false)}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition cursor-pointer ${
                  isDevRoute ? 'bg-slate-800 hover:bg-slate-700 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => saveMutation.mutate()}
                disabled={saveMutation.isPending}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#753C8D] hover:bg-[#622f77] rounded-lg transition shadow-sm disabled:opacity-50 cursor-pointer"
              >
                {saveMutation.isPending ? 'Saving...' : 'Yes, Save Configuration'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Discard Confirmation Modal When Switching Tabs */}
      {discardConfirmOpen && (
        <div className={`fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs animate-in fade-in duration-200 ${
          isDevRoute ? 'bg-slate-950/80' : 'bg-slate-900/40'
        }`}>
          <div className={`rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 border ${
            isDevRoute ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div className="flex items-center gap-3">
              <div className={`p-2.5 rounded-xl border ${
                isDevRoute
                  ? 'bg-amber-950/50 text-amber-400 border-amber-500/30'
                  : 'bg-amber-50 text-amber-600 border-amber-200'
              }`}>
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className={`text-lg font-bold ${isDevRoute ? 'text-white' : 'text-slate-900'}`}>Unsaved Changes</h3>
                <p className={`text-xs ${isDevRoute ? 'text-slate-400' : 'text-slate-500'}`}>You have unsaved changes for {activeRole}</p>
              </div>
            </div>

            <p className={`text-sm leading-relaxed ${isDevRoute ? 'text-slate-300' : 'text-slate-600'}`}>
              You have modified menu visibility settings for <strong>{activeRole}</strong> that have not been saved.
              Switching tabs will discard these pending changes. Do you wish to proceed?
            </p>

            <div className={`flex items-center justify-end gap-3 pt-3 border-t ${isDevRoute ? 'border-slate-800' : 'border-slate-100'}`}>
              <button
                type="button"
                onClick={() => {
                  setDiscardConfirmOpen(false);
                  setTargetRoleSwitch(null);
                }}
                className={`px-4 py-2 text-sm font-medium rounded-lg transition cursor-pointer ${
                  isDevRoute ? 'bg-slate-800 hover:bg-slate-700 text-slate-200' : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={confirmDiscardAndSwitch}
                className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition shadow-sm cursor-pointer"
              >
                Discard & Switch
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
