import {
  Grid,
  Layers,
  Lock,
  RefreshCw,
  Search,
  Shield,
  X
} from 'lucide-react';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { countEdits, permissionDrafts } from '../../../features/permissions/permissionDrafts';
import { ConflictNotice, Notices, PendingChangesBar, UnsavedChangesDialog } from '../../../features/permissions/PermissionDraftUi';
import { usePermissionManagement } from '../../../features/permissions/usePermissionManagement';
import { useUnsavedChangesGuard } from '../../../features/permissions/useUnsavedChangesGuard';
import {
  getFriendlyPermissionLabel,
  getFriendlyTemplateName,
} from './templateNamingUtils';
import PageSectionHeader from '../../common/PageSectionHeader';

const AREA_LABELS = {
  platform: 'Platform & Governance',
  billing: 'Billing & Commercial',
  support: 'Support & Announcements',
  audit: 'Audit & Compliance',
  analytics: 'Analytics & Reporting',
  technical: 'Technical & System Operations',
};

const LOCKED_HELP = 'Owner Locked: you do not hold this permission, so you cannot grant or remove it.';
const TEMPLATE_LOCKED_HELP = 'Only a Developer can change this template.';
// Both permission pages show the same draft, so moving between them loses nothing.
const isPermissionPage = (path) => /^\/(owner|developer)\/(templates|permission-matrix)$/.test(path);

/**
 * One permission row. `checked` and `changed` are strings with one character per template, so a row re-renders only
 * when one of its own cells changes.
 */
const MatrixRow = memo(function MatrixRow({ perm, columns, checked, changed, disabled, isDev, onToggle }) {
  return (
    <tr className={`transition-colors ${
      isDev ? 'hover:bg-slate-800/40' : 'hover:bg-purple-50/20'
    }`}>
      <td className={`px-4 py-2.5 border-r ${isDev ? 'border-slate-800/80' : 'border-slate-100'}`}>
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`font-bold text-xs ${isDev ? 'text-white' : 'text-slate-900'}`}>{getFriendlyPermissionLabel(perm.code)}</span>
          <span className="font-mono text-[10px] text-slate-400">({perm.code})</span>
          {!perm.ownerHolds && (
            <span title={LOCKED_HELP} className={`text-[9px] font-semibold px-1.5 py-0.2 rounded border inline-flex items-center gap-0.5 ${
              isDev
                ? 'text-amber-300 bg-amber-950/40 border-amber-500/30'
                : 'text-amber-700 bg-amber-50 border-amber-200'
            }`}>
              <Lock className="w-2.5 h-2.5" />
              <span>Owner Locked</span>
            </span>
          )}
        </div>
        {perm.description && (
          <div className={`text-[11px] mt-0.5 ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>{perm.description}</div>
        )}
      </td>
      {columns.map((col, i) => {
        const isChecked = checked[i] === '1';
        const isChanged = changed[i] === '1';
        const locked = !perm.ownerHolds || col.locked;
        let help;
        if (!perm.ownerHolds) help = LOCKED_HELP;
        else if (col.locked) help = TEMPLATE_LOCKED_HELP;
        else if (isChanged) help = 'Not saved yet';
        return (
          <td
            key={col.id}
            title={help}
            data-changed={isChanged || undefined}
            className={`px-4 py-2.5 text-center border-r last:border-r-0 transition-colors ${
              isDev ? 'border-slate-800/80' : 'border-slate-100'
            } ${isChanged ? 'ring-2 ring-inset ring-amber-400' : ''} ${
              isChecked ? (isDev ? 'bg-[#753C8D]/15' : 'bg-purple-50/40') : ''
            }`}
          >
            <input
              type="checkbox"
              disabled={locked || disabled}
              checked={isChecked}
              onChange={() => onToggle(col.id, perm.code, !isChecked)}
              aria-label={`${col.name} - ${perm.code}`}
              className={`w-4 h-4 rounded text-[#753C8D] ${
                isDev ? 'border-slate-700 bg-slate-950' : 'border-slate-300'
              } focus:ring-[#753C8D] accent-[#753C8D] transition-transform ${
                locked ? 'cursor-not-allowed opacity-25' : 'cursor-pointer hover:scale-110'
              }`}
            />
          </td>
        );
      })}
    </tr>
  );
});

export default function OwnerPermissionMatrixView() {
  const location = useLocation();
  const isDev = location.pathname.startsWith('/developer');

  const [searchTerm, setSearchTerm] = useState('');
  const [activeAreaFilter, setActiveAreaFilter] = useState('ALL');

  const {
    allPermissions, templates, savedById, drafts, newTemplateDirty, pendingIds, pendingCount, outdatedIds,
    isLoading, isFetching, loadError, refetch, saving, error, setError, feedback, setFeedback, isTemplateLocked,
    save, discardAll, keepMyChanges,
  } = usePermissionManagement({ isDev });

  const guard = useUnsavedChangesGuard(pendingCount > 0 || newTemplateDirty, isPermissionPage);
  const deletedIds = outdatedIds.filter((id) => !savedById.has(id));

  // Built from a string so the array changes only when a column really changes; every row depends on it.
  const columnsKey = JSON.stringify(templates.map((t) => {
    const stored = savedById.get(t.id) || t;
    return { id: t.id, name: stored.name, locked: isTemplateLocked(stored) };
  }));
  const columns = useMemo(() => JSON.parse(columnsKey), [columnsKey]);
  const codeSets = useMemo(() => templates.map((t) => new Set(t.permissionCodes || [])), [templates]);

  const savedRef = useRef(savedById);
  useEffect(() => {
    savedRef.current = savedById;
  }, [savedById]);

  // Local only: nothing is sent until Save Changes.
  const handleToggle = useCallback((templateId, code, checked) => {
    const template = savedRef.current.get(templateId);
    if (template) permissionDrafts.setCodes(template, [code], checked);
  }, []);

  const handleSetMany = (templateId, perms, checked) => {
    const template = savedById.get(templateId);
    const codes = perms.filter((p) => p.ownerHolds).map((p) => p.code);
    if (template && codes.length > 0) permissionDrafts.setCodes(template, codes, checked);
  };

  // Filter permissions by search term & active area filter
  const filteredPermissions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allPermissions.filter((perm) => {
      if (activeAreaFilter !== 'ALL' && (perm.area || 'platform') !== activeAreaFilter) return false;
      if (!q) return true;
      return (perm.code || '').toLowerCase().includes(q)
        || (perm.description || '').toLowerCase().includes(q)
        || getFriendlyPermissionLabel(perm.code).toLowerCase().includes(q);
    });
  }, [allPermissions, activeAreaFilter, searchTerm]);

  // Group permissions by functional area
  const groupedPermissions = useMemo(() => {
    const groups = {};
    for (const perm of filteredPermissions) {
      const area = perm.area || 'platform';
      if (!groups[area]) groups[area] = [];
      groups[area].push(perm);
    }
    return groups;
  }, [filteredPermissions]);

  const areaCounts = useMemo(() => {
    const counts = {};
    for (const p of allPermissions) counts[p.area || 'platform'] = (counts[p.area || 'platform'] || 0) + 1;
    return counts;
  }, [allPermissions]);

  const saveAll = () => save();

  return (
    <div className="space-y-5" data-testid="owner-permission-matrix-view">
      {/* Header */}
      <PageSectionHeader
        tone={isDev ? 'dark' : 'light'}
        icon={Grid}
        title="Permission Matrix"
        description="Choose the permissions of each template, then save them together. Permissions you do not hold are locked."
        actions={<>
          <Link
            to={isDev ? '/developer/templates' : '/owner/templates'}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs ${
              isDev
                ? 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
                : 'bg-purple-50 hover:bg-purple-100 text-[#753C8D] border-purple-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Manage Templates ({templates.length})</span>
          </Link>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching || saving}
            className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-2xs transition-colors ${
              isDev
                ? 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin text-[#753C8D]' : ''}`} />
            <span>Refresh</span>
          </button>
        </>}
      />

      <PendingChangesBar
        isDev={isDev}
        count={pendingCount}
        templateCount={pendingIds.length}
        saving={saving}
        blocked={outdatedIds.length > 0}
        onSave={saveAll}
        onDiscard={discardAll}
      />
      <ConflictNotice
        isDev={isDev}
        names={outdatedIds.filter((id) => savedById.has(id)).map((id) => savedById.get(id).name)}
        deletedCount={deletedIds.length}
        onKeep={keepMyChanges}
        onDiscard={discardAll}
      />

      {/* Quick Search & Area Filter Bar */}
      <div className={`border rounded-2xl p-3 shadow-xs space-y-3 ${isDev ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Filter by code or description..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className={`w-full pl-8.5 pr-8 py-1.5 text-xs rounded-xl outline-none focus:ring-1 focus:ring-[#753C8D] focus:border-[#753C8D] ${
                isDev
                  ? 'bg-slate-950 border border-slate-700 text-slate-100 placeholder-slate-500'
                  : 'bg-slate-50 border border-slate-200 text-slate-800'
              }`}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className={`flex items-center gap-3 text-xs font-medium ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>
            <span>
              Showing <strong className={isDev ? 'text-white' : 'text-slate-900'}>{filteredPermissions.length}</strong> of{' '}
              <strong className={isDev ? 'text-white' : 'text-slate-900'}>{allPermissions.length}</strong> codes
            </span>
            <span>•</span>
            <span>
              <strong className={isDev ? 'text-[#85C041]' : 'text-[#753C8D]'}>{templates.length}</strong> templates
            </span>
          </div>
        </div>

        {/* Functional Area Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-0.5 [scrollbar-width:none]">
          <button
            type="button"
            onClick={() => setActiveAreaFilter('ALL')}
            className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
              activeAreaFilter === 'ALL'
                ? 'bg-[#753C8D] text-white shadow-2xs'
                : isDev
                ? 'bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
            }`}
          >
            All Areas ({allPermissions.length})
          </button>
          {Object.entries(AREA_LABELS).map(([key, label]) => {
            const count = areaCounts[key] || 0;
            const isActive = activeAreaFilter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveAreaFilter(key)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#753C8D] text-white shadow-2xs font-bold'
                    : isDev
                    ? 'bg-slate-950 hover:bg-slate-800 text-slate-300 border border-slate-800'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border border-slate-200/60'
                }`}
              >
                {label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      <Notices
        isDev={isDev}
        feedback={feedback}
        error={error || (loadError ? loadError.message : null)}
        onClearFeedback={() => setFeedback(null)}
        onClearError={() => setError(null)}
      />

      {/* Matrix Table */}
      <div className={`border rounded-2xl overflow-hidden shadow-xs ${isDev ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}>
        <div className="overflow-x-auto max-h-[calc(100vh-280px)] overscroll-contain">
          <table className="w-full text-left text-xs border-collapse">
            <thead className={`uppercase text-[10px] font-bold border-b sticky top-0 z-20 shadow-2xs ${
              isDev
                ? 'bg-slate-950 text-slate-300 border-slate-800'
                : 'bg-slate-50 text-slate-700 border-slate-200'
            }`}>
              <tr>
                <th className={`px-4 py-3.5 min-w-[260px] border-r ${
                  isDev ? 'border-slate-800 bg-slate-950 text-white' : 'border-slate-200 bg-slate-50'
                }`}>
                  Permission Code / Description
                </th>
                {templates.map((t) => {
                  const friendly = getFriendlyTemplateName(t.name);
                  return (
                    <th key={t.id} className={`px-4 py-3.5 text-center min-w-[140px] border-r last:border-r-0 ${
                      isDev ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50'
                    }`}>
                      <div className={`font-bold flex flex-col items-center justify-center gap-0.5 ${isDev ? 'text-white' : 'text-slate-900'}`}>
                        <div className="flex items-center gap-1.5">
                          <span>{friendly}</span>
                          {t.name === 'OWNER_DEFAULT' && (
                            <span className={`text-[9px] font-mono px-1 py-0.2 rounded border ${
                              isDev
                                ? 'bg-purple-900/40 text-purple-300 border-purple-500/30'
                                : 'bg-purple-100 text-[#753C8D] border-purple-200'
                            }`}>
                              Root
                            </span>
                          )}
                        </div>
                        {friendly !== t.name && (
                          <span className="text-[9px] font-mono text-slate-400 font-normal">
                            ({t.name})
                          </span>
                        )}
                      </div>
                      <div className={`text-[10px] font-normal lowercase tracking-normal mt-0.5 ${
                        isDev ? 'text-slate-400' : 'text-slate-500'
                      }`}>
                        {(t.permissionCodes || []).length} perms · {t.userCount ?? 0} users
                      </div>
                      {drafts[t.id] && (
                        <div className="text-[10px] font-bold normal-case tracking-normal text-amber-500">
                          {countEdits(drafts[t.id])} unsaved
                        </div>
                      )}
                      {isTemplateLocked(savedById.get(t.id) || t) ? (
                        <div title={TEMPLATE_LOCKED_HELP} className="mt-1 text-[9px] font-semibold text-amber-500 inline-flex items-center gap-0.5">
                          <Lock className="w-2.5 h-2.5" /> Developer only
                        </div>
                      ) : (
                        <div className="mt-1 flex items-center justify-center gap-1.5 text-[9px] font-bold normal-case tracking-normal">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleSetMany(t.id, filteredPermissions, true)}
                            aria-label={`Select all shown permissions for ${t.name}`}
                            title="Select all permissions shown below"
                            className={`cursor-pointer hover:underline disabled:opacity-50 ${isDev ? 'text-[#85C041]' : 'text-[#753C8D]'}`}
                          >
                            Select All
                          </button>
                          <span className="text-slate-400">|</span>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleSetMany(t.id, filteredPermissions, false)}
                            aria-label={`Deselect all shown permissions for ${t.name}`}
                            title="Deselect all permissions shown below"
                            className="cursor-pointer hover:underline disabled:opacity-50 text-slate-400"
                          >
                            Deselect All
                          </button>
                        </div>
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className={`divide-y ${isDev ? 'divide-slate-800' : 'divide-slate-100'}`}>
              {isLoading ? (
                <tr>
                  <td colSpan={Math.max(2, templates.length + 1)} className="px-4 py-16 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="w-5 h-5 animate-spin text-[#753C8D]" />
                      <span className={`text-xs font-semibold ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>Loading permission matrix...</span>
                    </div>
                  </td>
                </tr>
              ) : templates.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(2, templates.length + 1)} className="px-4 py-16 text-center text-slate-400">
                    <Shield className={`w-8 h-8 mx-auto mb-2 ${isDev ? 'text-slate-600' : 'text-slate-300'}`} />
                    <p className={`text-sm font-bold ${isDev ? 'text-white' : 'text-slate-700'}`}>No templates found</p>
                    <p className="text-xs text-slate-400 mt-1">Create your first template to populate columns.</p>
                    <Link
                      to={isDev ? '/developer/templates' : '/owner/templates'}
                      className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#753C8D] text-white text-xs font-bold hover:bg-[#602e75]"
                    >
                      Create Template
                    </Link>
                  </td>
                </tr>
              ) : filteredPermissions.length === 0 ? (
                <tr>
                  <td colSpan={templates.length + 1} className="px-4 py-12 text-center text-slate-400">
                    No permissions match the current search and area filter.
                  </td>
                </tr>
              ) : (
                Object.entries(groupedPermissions).map(([areaKey, perms]) => {
                  const areaTitle = AREA_LABELS[areaKey] || areaKey.toUpperCase();
                  return (
                    <React.Fragment key={areaKey}>
                      {/* Area Section Header Row with Batch Actions */}
                      <tr className={`border-y sticky z-10 ${
                        isDev
                          ? 'bg-slate-950/95 border-slate-800 text-white'
                          : 'bg-slate-100/80 border-slate-200/90 text-slate-800'
                      }`}>
                        <td className={`px-4 py-2.5 font-black text-[11px] uppercase tracking-wider border-r ${
                          isDev ? 'border-slate-800 text-white' : 'border-slate-200 text-slate-800'
                        }`}>
                          <div className="flex items-center gap-2">
                            <Shield className={`w-3.5 h-3.5 ${isDev ? 'text-[#85C041]' : 'text-[#753C8D]'}`} />
                            <span>{areaTitle}</span>
                            <span className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full ${
                              isDev ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-700'
                            }`}>
                              {perms.length}
                            </span>
                          </div>
                        </td>
                        {templates.map((t, i) => {
                          const heldInArea = perms.filter((p) => p.ownerHolds);
                          const allSelected = heldInArea.length > 0 && heldInArea.every((p) => codeSets[i].has(p.code));

                          return (
                            <td key={t.id} className={`px-2 py-1.5 text-center border-r last:border-r-0 ${
                              isDev ? 'border-slate-800' : 'border-slate-200'
                            }`}>
                              {heldInArea.length > 0 && !columns[i]?.locked ? (
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => handleSetMany(t.id, perms, !allSelected)}
                                  aria-label={`${allSelected ? 'Clear' : 'Select all in'} ${areaTitle} for ${t.name}`}
                                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded transition cursor-pointer ${
                                    allSelected
                                      ? isDev
                                        ? 'text-rose-400 hover:bg-rose-950/50'
                                        : 'text-rose-600 hover:bg-rose-50'
                                      : isDev
                                      ? 'text-[#85C041] hover:bg-slate-800'
                                      : 'text-[#753C8D] hover:bg-purple-100/60'
                                  }`}
                                  title={allSelected ? `Clear all in ${areaTitle}` : `Select all held in ${areaTitle}`}
                                >
                                  {allSelected ? 'Clear area' : 'Select all'}
                                </button>
                              ) : (
                                <span className={`text-[9px] italic ${isDev ? 'text-slate-600' : 'text-slate-400'}`}>No access</span>
                              )}
                            </td>
                          );
                        })}
                      </tr>

                      {/* Permission Rows */}
                      {perms.map((perm) => {
                        let checked = '';
                        let changed = '';
                        templates.forEach((t, i) => {
                          checked += codeSets[i].has(perm.code) ? '1' : '0';
                          changed += drafts[t.id]?.codes[perm.code] === undefined ? '0' : '1';
                        });
                        return (
                          <MatrixRow
                            key={perm.code}
                            perm={perm}
                            columns={columns}
                            checked={checked}
                            changed={changed}
                            disabled={saving}
                            isDev={isDev}
                            onToggle={handleToggle}
                          />
                        );
                      })}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <UnsavedChangesDialog
        isDev={isDev}
        open={guard.blocked}
        saving={saving}
        canSave={outdatedIds.length === 0 && !newTemplateDirty}
        message={newTemplateDirty
          ? 'You also have a new template that has not been created. Open Permission Templates to finish it, or discard everything and leave.'
          : `${pendingCount} permission change${pendingCount === 1 ? ' has' : 's have'} not been saved. Save before leaving?`}
        onCancel={guard.stay}
        onDiscard={() => {
          permissionDrafts.reset();
          guard.leave();
        }}
        onSave={async () => {
          if (await save()) guard.leave();
          else guard.stay();
        }}
      />
    </div>
  );
}