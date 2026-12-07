import {
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Grid,
  Key,
  Lock,
  Plus,
  Search,
  Shield,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { countEdits, permissionDrafts } from '../../../features/permissions/permissionDrafts';
import { ConflictNotice, Notices, PendingChangesBar, UnsavedChangesDialog } from '../../../features/permissions/PermissionDraftUi';
import { BUILT_IN_TEMPLATES, usePermissionManagement } from '../../../features/permissions/usePermissionManagement';
import { useUnsavedChangesGuard } from '../../../features/permissions/useUnsavedChangesGuard';
import OwnerInvoiceTemplatesPreview from './OwnerInvoiceTemplatesPreview';
import {
  PERMISSION_LABELS,
  TEMPLATE_DISPLAY_INFO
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

const NEW = 'new';
const isPermissionPage = (path) => /^\/(owner|developer)\/(templates|permission-matrix)$/.test(path);

export default function OwnerPermissionTemplatesView() {
  const location = useLocation();
  const isDev = location.pathname.startsWith('/developer');

  const searchParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const isInvoicesTab =
    searchParams.get('tab') === 'invoices' || location.pathname.includes('invoice-templates');

  // 'new' or a template id. The edits themselves live in the shared draft store, not here.
  const [editorId, setEditorId] = useState(() => (permissionDrafts.get().newTemplate ? NEW : null));
  const [closing, setClosing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [drawerSearch, setDrawerSearch] = useState('');
  const [drawerFilter, setDrawerFilter] = useState('ALL'); // 'ALL' | 'SELECTED'
  const [expandedPills, setExpandedPills] = useState({}); // { [templateId]: boolean }
  const [deleteModal, setDeleteModal] = useState(null); // holds template object to delete

  const {
    allPermissions, templates, savedById, drafts, newTemplate, newTemplateDirty, pendingIds, pendingCount, outdatedIds,
    isLoading, loadError, saving, error, setError, feedback, setFeedback, isTemplateLocked,
    save, createTemplate, deleteTemplate, discardAll, keepMyChanges,
  } = usePermissionManagement({ isDev, enabled: !isInvoicesTab });

  const leaveAllowed = useCallback((path) => !newTemplateDirty && isPermissionPage(path), [newTemplateDirty]);
  const guard = useUnsavedChangesGuard(pendingCount > 0 || newTemplateDirty, leaveAllowed);

  const isNew = editorId === NEW;
  const saved = isNew ? null : savedById.get(editorId);
  let editor = null;
  if (isNew && newTemplate) editor = { id: null, ...newTemplate };
  else if (saved) {
    const view = templates.find((t) => t.id === editorId);
    editor = { id: view.id, name: view.name, description: view.description || '', permissionCodes: view.permissionCodes || [] };
  }
  const editorDirty = isNew ? newTemplateDirty : Boolean(editor && drafts[editorId]);
  const editorEdits = isNew ? 0 : countEdits(drafts[editorId]);
  const editorOutdated = !isNew && outdatedIds.includes(editorId);
  const changedCodes = (!isNew && drafts[editorId]?.codes) || {};

  // Filter templates by main search query
  const filteredTemplates = useMemo(() => {
    if (!searchQuery.trim()) return templates;
    const q = searchQuery.toLowerCase();
    return templates.filter((t) => {
      const info = TEMPLATE_DISPLAY_INFO[t.name] || {};
      return (
        (t.name || '').toLowerCase().includes(q) ||
        (info.displayName || '').toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q) ||
        (info.shortDesc || '').toLowerCase().includes(q) ||
        (t.permissionCodes || []).some((c) => {
          const l = PERMISSION_LABELS[c] || '';
          return c.toLowerCase().includes(q) || l.toLowerCase().includes(q);
        })
      );
    });
  }, [templates, searchQuery]);

  // Pagination state
  const [page, setCurrentPage] = useState(1);
  const itemsPerPage = 12; // reasonable page size
  const totalPages = Math.ceil(filteredTemplates.length / itemsPerPage) || 1;
  const currentPage = Math.min(page, totalPages);
  const paginatedTemplates = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredTemplates.slice(start, start + itemsPerPage);
  }, [filteredTemplates, currentPage]);

  const goToPage = (page) => {
    if (page < 1 || page > totalPages) return;
    setCurrentPage(page);
  };

  // Group all available permissions by area
  const permissionsByArea = useMemo(() => {
    const groups = {};
    for (const perm of allPermissions) {
      const area = perm.area || 'platform';
      if (!groups[area]) groups[area] = [];
      groups[area].push(perm);
    }
    return groups;
  }, [allPermissions]);

  const openEditor = (id, initial) => {
    setError(null);
    setFeedback(null);
    setDrawerSearch('');
    setDrawerFilter('ALL');
    if (id === NEW) permissionDrafts.startNew(initial);
    setEditorId(id);
  };

  const closeEditor = () => {
    if (isNew) permissionDrafts.clearNew();
    setClosing(false);
    setEditorId(null);
  };

  const requestClose = () => {
    if (saving) return;
    if (editorDirty) setClosing(true);
    else closeEditor();
  };

  const saveEditor = async () => {
    const ok = isNew ? await createTemplate() : await save([editorId]);
    if (ok) closeEditor();
    else setClosing(false);
    return ok;
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (editorDirty && !editorOutdated) saveEditor();
  };

  const handleDuplicate = (template) => {
    // Codes the user does not hold cannot be granted, so a copy starts without them.
    const held = new Set(allPermissions.filter((p) => p.ownerHolds).map((p) => p.code));
    openEditor(NEW, {
      name: `${template.name} (Copy)`,
      description: template.description || '',
      permissionCodes: (template.permissionCodes || []).filter((c) => held.has(c)),
    });
  };

  const handleConfirmDelete = async () => {
    if (!deleteModal) return;
    await deleteTemplate(deleteModal);
    setDeleteModal(null);
  };

  const setField = (field, value) => {
    if (isNew) permissionDrafts.editNew({ [field]: value });
    else permissionDrafts.setField(saved, field, value);
  };

  const setCodes = (codes, checked) => {
    if (!isNew) {
      permissionDrafts.setCodes(saved, codes, checked);
      return;
    }
    const next = new Set(newTemplate.permissionCodes);
    codes.forEach((c) => (checked ? next.add(c) : next.delete(c)));
    permissionDrafts.editNew({ permissionCodes: Array.from(next) });
  };

  const toggleCode = (code) => setCodes([code], !editor.permissionCodes.includes(code));

  const toggleAreaAll = (permsInArea, selectAll) =>
    setCodes(permsInArea.filter((p) => p.ownerHolds).map((p) => p.code), selectAll);

  if (isInvoicesTab) {
    return (
      <div className="space-y-6" data-testid="owner-permission-templates-view">
        <OwnerInvoiceTemplatesPreview isDev={isDev} />
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="owner-permission-templates-view">
      {/* Page Header */}
      <PageSectionHeader
            tone={isDev ? 'dark' : 'light'}
            icon={Shield}
            title="Permission Templates"
            description="Build permission bundles for Super Admins. Edits are kept here until you save them. Permissions you do not hold are locked."
            actions={<>
          <Link
            to={isDev ? '/developer/permission-matrix' : '/owner/permission-matrix'}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs ${
              isDev
                ? 'bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700'
                : 'bg-purple-50 hover:bg-purple-100 text-[#753C8D] border-purple-200'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>Open Permission Matrix</span>
          </Link>
          <button
            type="button"
            onClick={() => openEditor(NEW, { name: '', description: '', permissionCodes: [] })}
            className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" /> New Template
          </button>
            </>}
          />

      {!editor && (
        <PendingChangesBar
          isDev={isDev}
          count={pendingCount}
          templateCount={pendingIds.length}
          saving={saving}
          blocked={outdatedIds.length > 0}
          onSave={() => save()}
          onDiscard={discardAll}
        />
      )}
      {!editor && (
        <ConflictNotice
          isDev={isDev}
          names={outdatedIds.filter((id) => savedById.has(id)).map((id) => savedById.get(id).name)}
          deletedCount={outdatedIds.filter((id) => !savedById.has(id)).length}
          onKeep={keepMyChanges}
          onDiscard={discardAll}
        />
      )}

      {/* Search Bar & Template Count */}
      <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-2xl border shadow-xs ${
        isDev ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
      }`}>
        <div className="relative flex-1 max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search templates by name or description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className={`w-full pl-8.5 pr-8 py-1.5 text-xs rounded-xl outline-none focus:ring-1 focus:ring-[#753C8D] focus:border-[#753C8D] ${
              isDev
                ? 'bg-slate-950 border border-slate-700 text-slate-100 placeholder-slate-500'
                : 'bg-slate-50 border border-slate-200 text-slate-800'
            }`}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className={`text-xs font-medium ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>
          Showing <strong className={isDev ? 'text-white' : 'text-slate-900'}>{filteredTemplates.length}</strong> of{' '}
          <strong className={isDev ? 'text-white' : 'text-slate-900'}>{templates.length}</strong> templates
        </div>
      </div>

      {!editor && (
        <Notices
          isDev={isDev}
          feedback={feedback}
          error={error || (loadError ? loadError.message : null)}
          onClearFeedback={() => setFeedback(null)}
          onClearError={() => setError(null)}
        />
      )}

      {/* Templates List */}
      {isLoading ? (
        <div className="p-12 text-center text-xs text-slate-400">Loading permission templates...</div>
      ) : filteredTemplates.length === 0 ? (
        <div className={`p-12 text-center border rounded-2xl space-y-2 ${
          isDev ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}>
          <Shield className={`w-8 h-8 mx-auto ${isDev ? 'text-slate-600' : 'text-slate-300'}`} />
          <div className={`text-sm font-bold ${isDev ? 'text-white' : 'text-slate-700'}`}>
            {searchQuery ? `No templates match "${searchQuery}"` : 'No Permission Templates'}
          </div>
          <p className="text-xs text-slate-400">
            {searchQuery ? 'Try another search keyword or clear the search filter.' : 'Create your first permission bundle for Super Admins.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {paginatedTemplates.map((t) => {
            const permCount = t.permissionCodes?.length || 0;
            const savedName = savedById.get(t.id)?.name || t.name;
            const locked = isTemplateLocked(savedById.get(t.id) || t);
            const userCount = t.userCount ?? 0;
            const isSystemDefault = savedName === 'OWNER_DEFAULT' || locked;
            const lockedHelp = locked ? 'Only a Developer can change this template' : 'Root system template cannot be deleted';
            const isExpanded = !!expandedPills[t.id];
            const codes = t.permissionCodes || [];
            const displayCodes = isExpanded ? codes : codes.slice(0, 8);
            const info = TEMPLATE_DISPLAY_INFO[t.name] || {};
            const friendlyName = info.displayName || t.name;
            const roleBadge = info.roleBadge || (isSystemDefault ? 'Root System' : null);
            const cleanDesc = info.shortDesc || t.description || 'No description provided.';

            return (
              <div
                key={t.id}
                className={`border rounded-2xl p-5 flex flex-col justify-between shadow-xs transition-all space-y-4 ${
                  isDev
                    ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className={`text-sm font-black truncate ${isDev ? 'text-white' : 'text-slate-900'}`}>{friendlyName}</h2>
                        {friendlyName !== t.name && (
                          <span className="text-[10px] font-mono font-medium text-slate-400">
                            ({t.name})
                          </span>
                        )}
                        {roleBadge && (
                          <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                            isDev
                              ? 'bg-purple-900/40 text-purple-300 border-purple-500/30'
                              : 'bg-purple-100 text-[#753C8D] border-purple-200'
                          }`}>
                            {roleBadge}
                          </span>
                        )}
                      </div>
                      <p className={`text-xs mt-1 line-clamp-2 ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>
                        {cleanDesc}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDuplicate(t)}
                        className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                          isDev
                            ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                        }`}
                        aria-label={`Duplicate ${t.name}`}
                        title="Duplicate Template"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditor(t.id)}
                        disabled={locked}
                        className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                          isDev
                            ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                        }`}
                        aria-label={`Edit ${t.name}`}
                        title={locked ? lockedHelp : 'Edit Template'}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {!isSystemDefault ? (
                        <button
                          type="button"
                          onClick={() => setDeleteModal(savedById.get(t.id) || t)}
                          className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                            isDev
                              ? 'bg-rose-950/40 hover:bg-rose-900/50 text-rose-300'
                              : 'bg-rose-50 hover:bg-rose-100 text-rose-600'
                          }`}
                          aria-label={`Delete ${t.name}`}
                          title="Delete Template"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span
                          className={`p-1.5 rounded-lg cursor-not-allowed ${
                            isDev ? 'bg-slate-950 text-slate-600' : 'bg-slate-50 text-slate-300'
                          }`}
                          title={lockedHelp}
                        >
                          <Lock className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Badges: Permissions Count & Super Admins Count */}
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border ${
                      isDev
                        ? 'bg-purple-900/40 text-purple-300 border-purple-500/30'
                        : 'bg-purple-50 text-[#753C8D] border-purple-100'
                    }`}>
                      <Key className="w-3 h-3" />
                      <span>{permCount} permissions</span>
                    </span>
                    {drafts[t.id] && (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full border border-amber-300 bg-amber-50 text-amber-700">
                        {countEdits(drafts[t.id])} unsaved
                      </span>
                    )}
                    <Link
                      to={isDev ? '/developer/owners' : '/owner/super-admins'}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border transition-colors ${
                        userCount > 0
                          ? isDev
                            ? 'bg-emerald-950/40 text-emerald-300 border-emerald-500/30 hover:bg-emerald-900/50'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-100'
                          : isDev
                          ? 'bg-slate-950 text-slate-400 border-slate-800 hover:bg-slate-800'
                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                      title={isDev ? 'View accounts with this template' : 'View Super Admins with this template'}
                    >
                      <Users className="w-3 h-3" />
                      <span>{userCount} Super Admins</span>
                    </Link>
                  </div>
                </div>

                {/* Permission Codes preview container */}
                <div className={`pt-2 border-t ${isDev ? 'border-slate-800' : 'border-slate-100'}`}>
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    <span>Granted Permissions</span>
                    {codes.length > 8 && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedPills((prev) => ({ ...prev, [t.id]: !prev[t.id] }))
                        }
                        className="text-[#85C041] hover:underline cursor-pointer flex items-center gap-0.5 normal-case font-bold"
                      >
                        {isExpanded ? (
                          <>
                            <span>Show less</span>
                            <ChevronUp className="w-3 h-3" />
                          </>
                        ) : (
                          <>
                            <span>+{codes.length - 8} more</span>
                            <ChevronDown className="w-3 h-3" />
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {codes.length === 0 ? (
                      <span className="text-xs text-slate-400 italic">No permission codes selected</span>
                    ) : (
                      displayCodes.map((code) => {
                        const label = PERMISSION_LABELS[code] || code;
                        return (
                          <span
                            key={code}
                            title={code}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium border inline-flex items-center gap-1 ${
                              isDev
                                ? 'bg-slate-950 text-slate-200 border-slate-800'
                                : 'bg-slate-100 text-slate-800 border-slate-200'
                            }`}
                          >
                            <span>{label}</span>
                            {label !== code && (
                              <span className="font-mono text-[9px] text-slate-400">({code})</span>
                            )}
                          </span>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className={`flex items-center justify-center gap-3 text-xs ${isDev ? 'text-slate-300' : 'text-slate-600'}`}>
          <button type="button" onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 1} className="px-3 py-1.5 rounded-xl border border-slate-300 font-semibold cursor-pointer disabled:opacity-40">Previous</button>
          <span>Page {currentPage} of {totalPages}</span>
          <button type="button" onClick={() => goToPage(currentPage + 1)} disabled={currentPage === totalPages} className="px-3 py-1.5 rounded-xl border border-slate-300 font-semibold cursor-pointer disabled:opacity-40">Next</button>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className={`rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 border ${
            isDev ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
          }`}>
            <div className="flex items-center gap-3 text-rose-500">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                isDev ? 'bg-rose-950/40 border-rose-500/30 text-rose-400' : 'bg-rose-50 border-rose-200 text-rose-600'
              }`}>
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className={`text-base font-bold ${isDev ? 'text-white' : 'text-slate-900'}`}>Delete Permission Template</h3>
                <p className={`text-xs ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>This action cannot be undone.</p>
              </div>
            </div>

            <p className={`text-xs leading-normal ${isDev ? 'text-slate-300' : 'text-slate-600'}`}>
              {deleteModal.userCount > 0 ? (
                <><strong>"{deleteModal.name}"</strong> is assigned to {deleteModal.userCount} Super Admin{deleteModal.userCount === 1 ? '' : 's'}. Remove it from all of them before deleting it.</>
              ) : (
                <>Are you sure you want to delete <strong className={isDev ? 'text-white' : 'text-slate-900'}>"{deleteModal.name}"</strong>? It is not assigned to anyone.</>
              )}
            </p>

            <div className={`flex items-center justify-end gap-2 pt-2 border-t ${isDev ? 'border-slate-800' : 'border-slate-100'}`}>
              <button
                type="button"
                onClick={() => setDeleteModal(null)}
                className={`px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                  isDev
                    ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={saving || deleteModal.userCount > 0}
                className="disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer transition-colors shadow-xs"
              >
                {saving ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Template Drawer */}
      {editor && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex justify-end" data-testid="template-editor-drawer">
          <form
            onSubmit={handleSave}
            className={`w-full max-w-xl border-l flex flex-col h-full shadow-2xl ${
              isDev ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            {/* Drawer Header */}
            <div className={`p-5 border-b flex items-center justify-between shrink-0 ${
              isDev ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              <div className="flex items-center gap-2">
                <Shield className={`w-5 h-5 ${isDev ? 'text-[#85C041]' : 'text-[#753C8D]'}`} />
                <h2 className={`text-base font-black ${isDev ? 'text-white' : 'text-slate-900'}`}>
                  {editor.id ? 'Edit Permission Template' : 'Create Permission Template'}
                </h2>
              </div>
              <button
                type="button"
                onClick={requestClose}
                className={`p-1 rounded-lg cursor-pointer ${
                  isDev ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Scrollable Form Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <Notices isDev={isDev} error={error} onClearError={() => setError(null)} />
              {editorOutdated && (
                <ConflictNotice
                  isDev={isDev}
                  names={[saved.name]}
                  deletedCount={0}
                  onKeep={keepMyChanges}
                  onDiscard={() => permissionDrafts.discard([editorId])}
                />
              )}
              <div>
                <label className={`block text-[11px] font-bold mb-1 ${isDev ? 'text-slate-300' : 'text-slate-600'}`}>
                  Template Name *
                </label>
                <input
                  type="text"
                  placeholder="e.g. Finance Admin"
                  value={editor.name}
                  onChange={(e) => setField('name', e.target.value)}
                  disabled={saving || BUILT_IN_TEMPLATES.has(saved?.name)}
                  title={BUILT_IN_TEMPLATES.has(saved?.name) ? 'The name of a built-in template cannot be changed' : undefined}
                  maxLength={120}
                  className={`w-full px-3 py-2 rounded-xl border text-xs focus:ring-1 focus:ring-[#753C8D] focus:outline-hidden ${
                    isDev
                      ? 'bg-slate-950 border-slate-700 text-white placeholder-slate-500'
                      : 'bg-white border-slate-200 text-slate-900'
                  }`}
                  required
                />
              </div>

              <div>
                <label className={`block text-[11px] font-bold mb-1 ${isDev ? 'text-slate-300' : 'text-slate-600'}`}>
                  Description
                </label>
                <input
                  type="text"
                  placeholder="Briefly describe what this template grants..."
                  value={editor.description}
                  onChange={(e) => setField('description', e.target.value)}
                  disabled={saving}
                  className={`w-full px-3 py-2 rounded-xl border text-xs focus:ring-1 focus:ring-[#753C8D] focus:outline-hidden ${
                    isDev
                      ? 'bg-slate-950 border-slate-700 text-white placeholder-slate-500'
                      : 'bg-white border-slate-200 text-slate-900'
                  }`}
                />
              </div>

              {/* Drawer Search & Filter Bar */}
              <div className={`pt-2 border-t space-y-2 ${isDev ? 'border-slate-800' : 'border-slate-100'}`}>
                <div className="flex items-center justify-between">
                  <label className={`text-xs font-bold uppercase tracking-wider ${isDev ? 'text-slate-200' : 'text-slate-800'}`}>
                    Permissions by Area ({editor.permissionCodes.length} selected)
                  </label>
                  <span className={`text-[11px] ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>Unheld codes are disabled</span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      placeholder="Filter permissions by code or description..."
                      value={drawerSearch}
                      onChange={(e) => setDrawerSearch(e.target.value)}
                      className={`w-full pl-8 pr-7 py-1.5 text-xs rounded-xl outline-none focus:ring-1 focus:ring-[#753C8D] focus:border-[#753C8D] ${
                        isDev
                          ? 'bg-slate-950 border border-slate-700 text-slate-100 placeholder-slate-500'
                          : 'bg-slate-50 border border-slate-200 text-slate-800'
                      }`}
                    />
                    {drawerSearch && (
                      <button
                        type="button"
                        onClick={() => setDrawerSearch('')}
                        className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 text-xs"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerFilter((f) => (f === 'ALL' ? 'SELECTED' : 'ALL'))}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer shrink-0 ${
                      drawerFilter === 'SELECTED'
                        ? 'bg-[#753C8D] text-white border-[#753C8D]'
                        : isDev
                        ? 'bg-slate-950 border-slate-700 text-slate-300 hover:bg-slate-800'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {drawerFilter === 'SELECTED' ? 'Show All' : 'Selected Only'}
                  </button>
                </div>
              </div>

              {/* Permission Codes Grouped by Area */}
              <div className="space-y-4">
                {Object.keys(permissionsByArea).length === 0 ? (
                  <div className="text-xs text-slate-400 italic">Loading permissions...</div>
                ) : (
                  Object.entries(permissionsByArea).map(([areaKey, perms]) => {
                    const areaLabel = AREA_LABELS[areaKey] || areaKey.toUpperCase();
                    // Filter perms by drawerSearch and drawerFilter
                    const visiblePerms = perms.filter((p) => {
                      if (drawerFilter === 'SELECTED' && !editor.permissionCodes.includes(p.code)) {
                        return false;
                      }
                      if (!drawerSearch.trim()) return true;
                      const term = drawerSearch.toLowerCase();
                      return (
                        (p.code || '').toLowerCase().includes(term) ||
                        (p.description || '').toLowerCase().includes(term)
                      );
                    });

                    if (visiblePerms.length === 0) return null;

                    const selectableCount = perms.filter((p) => p.ownerHolds).length;
                    const selectedCount = perms.filter((p) => editor.permissionCodes.includes(p.code)).length;

                    return (
                      <div key={areaKey} className={`border rounded-xl overflow-hidden shadow-2xs ${
                        isDev ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-white'
                      }`}>
                        <div className={`px-3.5 py-2 flex items-center justify-between border-b ${
                          isDev ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                        }`}>
                          <div className="flex items-center gap-2">
                            <span className={`text-xs font-bold ${isDev ? 'text-white' : 'text-slate-800'}`}>{areaLabel}</span>
                            <span className={`text-[10px] font-mono font-semibold px-1.5 py-0.2 rounded-full ${
                              isDev ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-700'
                            }`}>
                              {selectedCount} / {selectableCount}
                            </span>
                          </div>
                          {selectableCount > 0 && (
                            <div className="flex items-center gap-2 text-[10px]">
                              <button
                                type="button"
                                onClick={() => toggleAreaAll(perms, true)}
                                className={`font-bold cursor-pointer ${isDev ? 'text-[#85C041] hover:underline' : 'text-[#753C8D] hover:text-[#602e75]'}`}
                              >
                                Select all
                              </button>
                              <span className={isDev ? 'text-slate-600' : 'text-slate-300'}>|</span>
                              <button
                                type="button"
                                onClick={() => toggleAreaAll(perms, false)}
                                className={`font-medium cursor-pointer ${isDev ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-700'}`}
                              >
                                Clear
                              </button>
                            </div>
                          )}
                        </div>

                        <div className={`p-3 grid grid-cols-1 gap-2 max-h-56 overflow-y-auto ${
                          isDev ? 'bg-slate-900' : 'bg-white'
                        }`}>
                          {visiblePerms.map((perm) => {
                            const isChecked = editor.permissionCodes.includes(perm.code);
                            const disabled = !perm.ownerHolds;
                            const isChanged = changedCodes[perm.code] !== undefined;

                            return (
                              <label
                                key={perm.code}
                                className={`flex items-start gap-2.5 p-2 rounded-lg text-xs transition-colors ${
                                  disabled
                                    ? isDev
                                      ? 'bg-slate-950/40 text-slate-500 cursor-not-allowed border border-dashed border-slate-800'
                                      : 'bg-slate-50/60 text-slate-400 cursor-not-allowed border border-dashed border-slate-200'
                                    : isChecked
                                    ? isDev
                                      ? 'bg-[#753C8D]/20 border border-[#753C8D]/40 text-white cursor-pointer'
                                      : 'bg-purple-50/40 border border-purple-100 text-slate-800 cursor-pointer'
                                    : isDev
                                    ? 'hover:bg-slate-800/60 border border-transparent text-slate-200 cursor-pointer'
                                    : 'hover:bg-slate-50 border border-transparent text-slate-700 cursor-pointer'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  disabled={disabled || saving}
                                  checked={isChecked}
                                  onChange={() => toggleCode(perm.code)}
                                  className="mt-0.5 w-4 h-4 rounded text-[#753C8D] border-slate-300 focus:ring-[#753C8D] accent-[#753C8D] cursor-pointer disabled:cursor-not-allowed"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className={`text-xs font-semibold ${isDev ? 'text-white' : 'text-slate-900'}`}>
                                      {PERMISSION_LABELS[perm.code] || perm.code}
                                    </span>
                                    {PERMISSION_LABELS[perm.code] && (
                                      <span className="font-mono text-[10px] text-slate-400">
                                        ({perm.code})
                                      </span>
                                    )}
                                    {isChanged && (
                                      <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded border border-amber-300 bg-amber-50 text-amber-700">
                                        Not saved
                                      </span>
                                    )}
                                    {disabled && (
                                      <span title="You do not hold this permission, so you cannot grant or remove it." className={`text-[10px] px-1.5 py-0.2 rounded border ${
                                        isDev
                                          ? 'text-amber-300 bg-amber-950/40 border-amber-500/30'
                                          : 'text-amber-600 bg-amber-50 border-amber-200'
                                      }`}>
                                        Not held by Owner
                                      </span>
                                    )}
                                  </div>
                                  {perm.description && (
                                    <p className={`text-[11px] mt-0.5 ${isDev ? 'text-slate-400' : 'text-slate-500'}`}>{perm.description}</p>
                                  )}
                                </div>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Drawer Footer */}
            <div className={`p-5 border-t flex items-center justify-end gap-2 shrink-0 ${
              isDev ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
            }`}>
              <button
                type="button"
                onClick={requestClose}
                className={`px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                  isDev
                    ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                }`}
              >
                Cancel
              </button>
              {!isNew && editorDirty && (
                <button
                  type="button"
                  onClick={() => permissionDrafts.discard([editorId])}
                  disabled={saving}
                  className={`px-4 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors disabled:opacity-50 ${
                    isDev
                      ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  Discard Changes
                </button>
              )}
              <button
                type="submit"
                disabled={saving || !editorDirty || editorOutdated}
                className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors shadow-xs"
              >
                {saving ? 'Saving...' : isNew ? 'Create Template' : `Save Changes${editorEdits ? ` (${editorEdits})` : ''}`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Closing the editor with unsaved changes */}
      <UnsavedChangesDialog
        isDev={isDev}
        open={closing}
        saving={saving}
        canSave={!editorOutdated}
        saveLabel={isNew ? 'Create Template' : 'Save Changes'}
        message={isNew ? 'This template has not been created yet.' : `Save the changes to "${saved?.name}" before closing?`}
        onCancel={() => setClosing(false)}
        onDiscard={() => {
          if (!isNew) permissionDrafts.discard([editorId]);
          closeEditor();
        }}
        onSave={saveEditor}
      />

      {/* Leaving the page with unsaved changes */}
      <UnsavedChangesDialog
        isDev={isDev}
        open={guard.blocked}
        saving={saving}
        canSave={outdatedIds.length === 0}
        message="Some permission changes have not been saved. Save before leaving?"
        onCancel={guard.stay}
        onDiscard={() => {
          permissionDrafts.reset();
          guard.leave();
        }}
        onSave={async () => {
          const ok = (!newTemplateDirty || await createTemplate()) && (pendingCount === 0 || await save());
          if (ok) guard.leave();
          else guard.stay();
        }}
      />
    </div>
  );
}