import { Building2, Check, ChevronDown, Globe, Loader2, Plus, Search, Settings2, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import api, { authStore } from '../../services/api';
import settingsStorage from '../../utils/settingsStorage';
import FirmManagementModal, { friendlyError } from './FirmManagement';
import { confirmLosingWork } from '../../utils/unsavedForms';

export default function FirmPicker() {
  // firms can be undefined while auth is loading or outside the provider; treat that as no firms.
  const { firms: authFirms, activeFirm, setActiveFirm, switchFirm, isSuperAdmin, isAdmin, isUser } = useAuth();
  const firms = useMemo(() => {
    const raw = Array.isArray(authFirms) ? authFirms : [];
    const seen = new Set();
    return raw.filter((f) => {
      const id = f?.id != null ? String(f.id) : null;
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }, [authFirms]);
  const [isOpen, setIsOpen] = useState(false);
  const [manage, setManage] = useState(null); // null | 'list' | 'create'
  const [switchingId, setSwitchingId] = useState(null);
  const [switchError, setSwitchError] = useState('');
  const [multiFirmEnabled, setMultiFirmEnabled] = useState(() => settingsStorage.getSetting('multiFirmEnabled', true));

  // Hierarchy Accessible Firms for Super Admin (loaded lazily when dropdown opens)
  const [hierarchyGroups, setHierarchyGroups] = useState([]);
  const [loadingHierarchy, setLoadingHierarchy] = useState(false);
  const [hierarchyLoaded, setHierarchyLoaded] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const unsub = settingsStorage.subscribe((updated) => {
      if (updated && updated.multiFirmEnabled !== undefined) {
        setMultiFirmEnabled(updated.multiFirmEnabled);
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!isSuperAdmin) return;
    setHierarchyLoaded(false);
  }, [isSuperAdmin, authFirms]);

  // Fetch accessible hierarchy firms for Super Admin lazily when the dropdown opens
  useEffect(() => {
    if (!isSuperAdmin || !isOpen || hierarchyLoaded) return;
    let cancelled = false;

    const loadHierarchy = async () => {
      setLoadingHierarchy(true);
      try {
        const groups = await api.hierarchy.accessibleFirms();
        if (!cancelled && Array.isArray(groups)) {
          setHierarchyGroups(groups);
          setHierarchyLoaded(true);
        }
      } catch (err) {
        console.warn('[FirmPicker] Failed to load hierarchy firms:', err);
      } finally {
        if (!cancelled) setLoadingHierarchy(false);
      }
    };

    loadHierarchy();
    return () => {
      cancelled = true;
    };
  }, [isSuperAdmin, isOpen, hierarchyLoaded]);

  const canCreateFirms = Boolean(isSuperAdmin || isAdmin || isUser);
  const hasFirms = firms && firms.length > 0;
  const isAllFirmsActive = Boolean(activeFirm?.id === 'ALL' || (!activeFirm && isSuperAdmin));

  const onPickAll = async () => {
    if (!isAllFirmsActive && !(await confirmLosingWork('firm'))) return;
    const allScope = {
      id: 'ALL',
      name: 'All Firms (Hierarchy Consolidated)',
      status: 'ACTIVE',
    };
    setSwitchError('');
    setActiveFirm(allScope);
    authStore.setBusinessId('ALL');
    sessionStorage.setItem('taxzilla_active_firm', JSON.stringify(allScope));
    localStorage.setItem('taxzilla_active_firm', JSON.stringify(allScope));
    window.dispatchEvent(new CustomEvent('taxzilla_active_firm_changed', { detail: { firm: allScope } }));
    setIsOpen(false);
  };

  const onPick = async (firm) => {
    if (String(firm.id) === String(activeFirm?.id)) {
      setIsOpen(false);
      return;
    }
    setSwitchingId(firm.id);
    setSwitchError('');
    try {
      await switchFirm(firm);
      setIsOpen(false);
    } catch (err) {
      if (err?.code !== 'UNSAVED_WORK_KEPT') setSwitchError(friendlyError(err, 'Could not switch firm'));
    } finally {
      setSwitchingId(null);
    }
  };

  // Deduplicate firms across hierarchy groups so each firm appears only once (MY_FIRMS -> ADMIN -> DIRECT_USER)
  const uniqueGroups = useMemo(() => {
    const seen = new Set();
    return hierarchyGroups
      .map((grp) => {
        if (grp.groupType === 'ALL') {
          const allSeen = new Set();
          const uniqueAll = (grp.firms || []).filter((f) => {
            const id = f?.id != null ? String(f.id) : null;
            if (!id || allSeen.has(id)) return false;
            allSeen.add(id);
            return true;
          });
          return { ...grp, firms: uniqueAll };
        }
        const uniqueInGroup = (grp.firms || []).filter((f) => {
          const id = f?.id != null ? String(f.id) : null;
          if (!id || seen.has(id)) return false;
          seen.add(id);
          return true;
        });
        return { ...grp, firms: uniqueInGroup };
      })
      .filter((grp) => grp.groupType === 'ALL' || (grp.firms && grp.firms.length > 0));
  }, [hierarchyGroups]);

  // Filter hierarchy groups by search query
  const filteredGroups = useMemo(() => {
    if (!searchQuery.trim()) return uniqueGroups;
    const q = searchQuery.toLowerCase().trim();
    return uniqueGroups
      .map((grp) => ({
        ...grp,
        firms: (grp.firms || []).filter(
          (f) =>
            (f.name && f.name.toLowerCase().includes(q)) ||
            (f.gstin && f.gstin.toLowerCase().includes(q)) ||
            (f.parentAdminName && f.parentAdminName.toLowerCase().includes(q))
        ),
      }))
      .filter((grp) => grp.groupType === 'ALL' || (grp.firms && grp.firms.length > 0));
  }, [uniqueGroups, searchQuery]);

  // Total count of unique hierarchy firms
  const totalHierarchyFirmsCount = useMemo(() => {
    const allGrp = uniqueGroups.find((g) => g.groupType === 'ALL');
    if (allGrp?.firms?.length) return allGrp.firms.length;
    const uniqueIds = new Set();
    uniqueGroups
      .filter((g) => g.groupType !== 'ALL')
      .forEach((g) => (g.firms || []).forEach((f) => f?.id && uniqueIds.add(String(f.id))));
    return uniqueIds.size || firms.filter((f) => f?.id !== 'ALL').length || 0;
  }, [uniqueGroups, firms]);
  const firmCountLabel = `${totalHierarchyFirmsCount} ${totalHierarchyFirmsCount === 1 ? 'firm' : 'firms'}`;

  return (
    <>
      <div className="relative">
        {isSuperAdmin ? (
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            aria-haspopup="listbox"
            aria-expanded={isOpen}
            className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 bg-purple-50/70 border border-purple-200 hover:border-purple-300 rounded-lg text-xs font-semibold text-purple-900 shadow-2xs transition"
          >
            {isAllFirmsActive ? (
              <Globe className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#753C8D] shrink-0" />
            ) : (
              <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#753C8D] shrink-0" />
            )}
            <span className="max-w-[110px] sm:max-w-[180px] truncate">
              {isAllFirmsActive ? 'All Firms (Consolidated)' : activeFirm?.name || 'Select Firm'}
            </span>
            <span className="hidden sm:inline-flex items-center text-[10px] font-bold text-purple-700 bg-purple-100/80 px-1.5 py-0.2 rounded border border-purple-200">
              {isAllFirmsActive ? 'Hierarchy' : 'Super Admin'}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-purple-500 shrink-0" />
          </button>
        ) : !hasFirms ? (
          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="text-xs text-amber-700 font-medium bg-amber-50 border border-amber-200 px-2 sm:px-2.5 py-1 rounded-lg truncate max-w-[140px] sm:max-w-none">
              <span className="hidden sm:inline">You have no firm yet.</span>
              <span className="sm:hidden">No firm</span>
            </span>
            {canCreateFirms && (
              <button
                type="button"
                onClick={() => setManage('create')}
                className="px-2 sm:px-2.5 py-1 text-xs font-semibold text-white bg-[#753C8D] hover:bg-[#612f75] rounded-lg shadow-xs transition shrink-0"
              >
                Create firm
              </button>
            )}
          </div>
        ) : !multiFirmEnabled ? (
          <div className="flex items-center gap-1.5" title="Single Firm Mode: Multi-Firm switching is disabled in Settings">
            <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 shadow-2xs select-none">
              <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500 shrink-0" />
              <span className="max-w-[90px] sm:max-w-[150px] truncate">{activeFirm?.name || 'Default Firm'}</span>
              <span className="text-[9px] font-bold text-slate-500 bg-white px-1.5 py-0.5 rounded border border-slate-200">Default</span>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            aria-haspopup="listbox"
            aria-expanded={isOpen}
            className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1.5 bg-white border border-slate-200 hover:border-slate-300 rounded-lg text-xs font-semibold text-slate-700 shadow-2xs transition"
          >
            <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-600 shrink-0" />
            <span className="max-w-[90px] sm:max-w-[150px] truncate">{activeFirm?.name || 'Select Firm'}</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </button>
        )}

        {isOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
            <div className="absolute right-0 mt-1.5 w-72 sm:w-80 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50">
              {/* Header */}
              <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-400 tracking-wider">
                    {isSuperAdmin ? 'Hierarchy Data Scope' : 'Your Firms'}
                  </div>
                  {isSuperAdmin && (
                    <div className="text-[10px] text-slate-500 font-medium">
                      Select a firm or view consolidated data across {firmCountLabel}
                    </div>
                  )}
                </div>
                {loadingHierarchy && <Loader2 className="w-3.5 h-3.5 animate-spin text-purple-600" />}
              </div>

              {switchError && (
                <div role="alert" className="mx-2 my-1.5 px-2 py-1.5 text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-md">
                  {switchError}
                </div>
              )}

              {/* Super Admin Scope Selector & Search */}
              {isSuperAdmin && (
                <div className="p-2 border-b border-slate-100 space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      placeholder="Search firms or admins..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-8 pr-2.5 py-1 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[#753C8D] focus:border-[#753C8D]"
                    />
                  </div>

                  {/* Option: All Firms Consolidated */}
                  <button
                    type="button"
                    onClick={onPickAll}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between transition ${
                      isAllFirmsActive
                        ? 'bg-purple-100 text-[#753C8D] font-bold border border-purple-200'
                        : 'bg-purple-50/60 hover:bg-purple-50 text-purple-900 border border-purple-100 font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Globe className="w-4 h-4 text-[#753C8D] shrink-0" />
                      <div>
                        <div className="font-bold">All Firms (Hierarchy Consolidated)</div>
                        <div className="text-[10px] text-purple-700/80 font-normal">
                          Consolidated transactions, sales, items & parties ({firmCountLabel})
                        </div>
                      </div>
                    </div>
                    {isAllFirmsActive && <Check className="w-4 h-4 text-[#753C8D] shrink-0" />}
                  </button>
                </div>
              )}

              {/* List of Firms / Groups */}
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100" role="listbox" aria-label="Firms">
                {isSuperAdmin ? (
                  filteredGroups.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-400">No firms found</div>
                  ) : (
                    filteredGroups
                      .filter((grp) => grp.groupType !== 'ALL')
                      .map((grp, gIdx) => (
                        <div key={gIdx} className="py-1">
                          <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 bg-slate-50/50">
                            {grp.groupType === 'MY_FIRMS' ? (
                              <Building2 className="w-3 h-3 text-[#753C8D]" />
                            ) : grp.groupType === 'ADMIN' ? (
                              <Users className="w-3 h-3 text-blue-600" />
                            ) : (
                              <UserCheck className="w-3 h-3 text-emerald-600" />
                            )}
                            <span>{grp.groupName}</span>
                            <span className="ml-auto text-[9px] text-slate-400 font-normal">({grp.firms.length})</span>
                          </div>
                          {grp.firms.map((firm) => {
                            const isSelected = !isAllFirmsActive && String(activeFirm?.id) === String(firm.id);
                            const inactive = firm.status && String(firm.status).toUpperCase() !== 'ACTIVE';
                            return (
                              <button
                                key={firm.id}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                disabled={inactive || switchingId === firm.id}
                                onClick={() => onPick(firm)}
                                className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between hover:bg-slate-50 transition disabled:opacity-50 disabled:cursor-not-allowed ${
                                  isSelected ? 'bg-purple-50/70 text-[#753C8D] font-bold' : 'text-slate-700'
                                }`}
                              >
                                <div className="truncate pr-2">
                                  <div className="truncate font-semibold">{firm.name}</div>
                                  <div className="text-[10px] text-slate-400 font-normal">
                                    {inactive ? 'Deactivated' : firm.gstin ? `GSTIN: ${firm.gstin}` : 'Unregistered'}
                                    {firm.parentAdminName ? ` • Admin: ${firm.parentAdminName}` : ''}
                                  </div>
                                </div>
                                {switchingId === firm.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#753C8D] flex-shrink-0" />
                                ) : (
                                  isSelected && <Check className="w-3.5 h-3.5 text-[#753C8D] flex-shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      ))
                  )
                ) : (
                  firms.map((firm) => {
                    const isSelected = String(activeFirm?.id) === String(firm.id);
                    const inactive = firm.status && String(firm.status).toUpperCase() !== 'ACTIVE';
                    return (
                      <button
                        key={firm.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        disabled={inactive || switchingId === firm.id}
                        onClick={() => onPick(firm)}
                        className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-slate-50 transition disabled:opacity-50 disabled:cursor-not-allowed ${
                          isSelected ? 'bg-blue-50/60 text-blue-700 font-bold' : 'text-slate-700'
                        }`}
                      >
                        <div className="truncate">
                          <div className="truncate font-semibold">{firm.name}</div>
                          <div className="text-[10px] text-slate-400 font-normal">
                            {inactive ? 'Deactivated' : firm.gstin ? `GSTIN: ${firm.gstin}` : 'Unregistered'}
                          </div>
                        </div>
                        {switchingId === firm.id ? (
                          <Loader2 className="w-4 h-4 animate-spin text-blue-600 flex-shrink-0" />
                        ) : (
                          isSelected && <Check className="w-4 h-4 text-blue-600 flex-shrink-0" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              {canCreateFirms && (
                <div className="border-t border-slate-100 p-1.5 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      setManage('create');
                    }}
                    className="w-full flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#753C8D] hover:bg-[#753C8D]/10 rounded-lg transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create new firm
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      setManage('list');
                    }}
                    className="w-full flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition"
                  >
                    <Settings2 className="w-3.5 h-3.5" />
                    Manage firms
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <FirmManagementModal isOpen={Boolean(manage)} startWithCreate={manage === 'create'} onClose={() => setManage(null)} />
    </>
  );
}
