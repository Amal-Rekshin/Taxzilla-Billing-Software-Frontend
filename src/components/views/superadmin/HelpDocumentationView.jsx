import {
  Archive,
  ArchiveRestore,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  Eye,
  History,
  Plus,
  Printer,
  RefreshCw,
  Search,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import dummyArticlesJson from '../../../data/dummyHelpArticles.json';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';
import RunbookDetailViewer from './runbooks/RunbookDetailViewer';
import RunbookEditorModal from './runbooks/RunbookEditorModal';
import RunbooksOverviewDashboard from './runbooks/RunbooksOverviewDashboard';
import RunbookVersionHistoryModal from './runbooks/RunbookVersionHistoryModal';
import {
  getCategoryLabel,
  getEffectiveStatus,
  getStatusMeta,
  NAVIGATION_TABS,
  resolveRunbookPermissions,
  RUNBOOK_CATEGORIES,
  RUNBOOK_STATUS_META,
} from './runbooks/runbookConstants';
import { exportRunbookToPdf, printRunbookDocument } from './runbooks/runbookPdfExport';

const PAGE_SIZE = 8;

function computeLocalDashboard(runbooks, permissions) {
  const visible = runbooks.filter((rb) => {
    if (permissions.isGlobalEditor) return true;
    if (rb.scopeType === 'SUPER_ADMIN') {
      return !permissions.userId || !rb.ownerSuperAdminId || String(rb.ownerSuperAdminId) === permissions.userId;
    }
    return getEffectiveStatus(rb) === 'PUBLISHED';
  });

  const active = visible.filter((rb) => getEffectiveStatus(rb) !== 'ARCHIVED');
  const recentCutoff = Date.now() - 14 * 24 * 60 * 60 * 1000;
  const categoryCounts = {};
  RUNBOOK_CATEGORIES.forEach((c) => {
    categoryCounts[c.id] = 0;
  });
  active.forEach((rb) => {
    const key = String(rb.category || '').toUpperCase();
    if (categoryCounts[key] !== undefined) categoryCounts[key] += 1;
  });

  return {
    summary: {
      totalRunbooks: active.length,
      publishedRunbooks: active.filter((r) => getEffectiveStatus(r) === 'PUBLISHED').length,
      draftRunbooks: active.filter((r) => getEffectiveStatus(r) === 'DRAFT').length,
      inReviewRunbooks: active.filter((r) => getEffectiveStatus(r) === 'IN_REVIEW').length,
      archivedRunbooks: visible.filter((r) => getEffectiveStatus(r) === 'ARCHIVED').length,
      categoryCount: RUNBOOK_CATEGORIES.length,
      recentlyUpdatedCount: active.filter((r) => r.updatedAt && new Date(r.updatedAt).getTime() >= recentCutoff).length,
      pendingReviewsCount: active.filter((r) => ['DRAFT', 'IN_REVIEW'].includes(getEffectiveStatus(r))).length,
    },
    categoryCounts,
    recentlyUpdated: [...active]
      .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))
      .slice(0, 6),
    frequentlyUsed: [...active]
      .filter((r) => getEffectiveStatus(r) === 'PUBLISHED')
      .sort((a, b) => Number(b.usageCount || 0) - Number(a.usageCount || 0))
      .slice(0, 6),
    recentlyAdded: [...active]
      .sort((a, b) => new Date(b.createdAt || b.updatedAt || 0) - new Date(a.createdAt || a.updatedAt || 0))
      .slice(0, 6),
    pendingReviews: active
      .filter((r) => ['DRAFT', 'IN_REVIEW'].includes(getEffectiveStatus(r)))
      .slice(0, 6),
  };
}

export default function HelpDocumentationView() {
  const { user } = useAuth();
  const location = useLocation();
  const permissions = useMemo(() => resolveRunbookPermissions(user), [user]);
  const isDark =
    location.pathname.startsWith('/developer') ||
    Boolean(
      permissions.isDeveloper &&
      !location.pathname.startsWith('/owner') &&
      !location.pathname.startsWith('/super-admin')
    );

  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('slug') || params.get('q')) return 'ALL';
    return 'OVERVIEW';
  });
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [authorFilter, setAuthorFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('default');
  const [searchQuery, setSearchQuery] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('q') || '';
  });
  const [page, setPage] = useState(0);

  const [allRunbooks, setAllRunbooks] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [selectedRunbook, setSelectedRunbook] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);
  const [busyAction, setBusyAction] = useState(false);

  // Local fallback memory store for offline/mocked sessions
  const [localOverrides, setLocalOverrides] = useState({});
  const [localVersions, setLocalVersions] = useState({});

  // Modals
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [isEditingExisting, setIsEditingExisting] = useState(false);
  const [editorTarget, setEditorTarget] = useState(null);
  const [editorError, setEditorError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const [versionModalOpen, setVersionModalOpen] = useState(false);
  const [versionTarget, setVersionTarget] = useState(null);
  const [versionsList, setVersionsList] = useState([]);
  const [versionsLoading, setVersionsLoading] = useState(false);

  const loadRunbooks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [backendList, backendDash] = await Promise.all([
        api.super.help.listArticles({ includeArchived: true }).catch(() => null),
        typeof api.super.help.getDashboard === 'function'
          ? api.super.help.getDashboard().catch(() => null)
          : Promise.resolve(null),
      ]);

      const usingBackend = Array.isArray(backendList) && backendList.length > 0;
      let merged = [];

      if (usingBackend) {
        merged = backendList.map((item) => localOverrides[item.slug]?.data || item);
      } else {
        const base = Array.isArray(dummyArticlesJson) ? dummyArticlesJson : [];
        const overrideMap = { ...localOverrides };
        merged = base
          .filter((item) => !overrideMap[item.slug]?.deleted)
          .map((item) => overrideMap[item.slug]?.data || item);

        Object.entries(overrideMap).forEach(([slugKey, entry]) => {
          if (!entry.deleted && entry.data && !merged.some((m) => m.slug === slugKey)) {
            merged.push(entry.data);
          }
        });
      }

      setAllRunbooks(merged);
      setDashboard(backendDash || computeLocalDashboard(merged, permissions));

      const params = new URLSearchParams(window.location.search);
      const urlSlug = params.get('slug');
      if (urlSlug) {
        const found = merged.find((r) => r.slug === urlSlug);
        if (found) {
          setSelectedRunbook(found);
          setActiveTab(found.category || 'ALL');
          return;
        }
      }

      if (selectedRunbook) {
        const refreshed = merged.find((r) => r.slug === selectedRunbook.slug);
        setSelectedRunbook(refreshed || null);
      }
    } catch (err) {
      setError(err?.message || 'Failed to load operational runbooks.');
    } finally {
      setLoading(false);
    }
  }, [localOverrides, permissions]);

  useEffect(() => {
    loadRunbooks();
  }, [loadRunbooks]);

  useEffect(() => {
    setPage(0);
  }, [activeTab, statusFilter, authorFilter, sortBy, searchQuery]);

  const visibleByRole = useMemo(() => {
    return allRunbooks.filter((rb) => {
      if (permissions.isGlobalEditor) return true;
      if (permissions.isSuperAdmin) {
        if (String(rb.scopeType || '').toUpperCase() === 'SUPER_ADMIN') {
          return !permissions.userId || !rb.ownerSuperAdminId || String(rb.ownerSuperAdminId) === permissions.userId;
        }
        return getEffectiveStatus(rb) === 'PUBLISHED';
      }
      return false;
    });
  }, [allRunbooks, permissions]);

  const distinctAuthors = useMemo(() => {
    const set = new Set();
    visibleByRole.forEach((r) => {
      if (r.authorName) set.add(r.authorName);
    });
    return Array.from(set).sort();
  }, [visibleByRole]);

  const filteredRunbooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = visibleByRole.filter((rb) => {
      const effStatus = getEffectiveStatus(rb);

      if (activeTab === 'ARCHIVE') {
        if (effStatus !== 'ARCHIVED') return false;
      } else {
        if (statusFilter === 'ARCHIVED') {
          if (effStatus !== 'ARCHIVED') return false;
        } else if (effStatus === 'ARCHIVED') {
          return false;
        }
        if (activeTab !== 'OVERVIEW' && activeTab !== 'ALL') {
          if (String(rb.category || '').toUpperCase() !== activeTab) return false;
        }
        if (statusFilter !== 'ALL' && statusFilter !== 'ARCHIVED' && effStatus !== statusFilter) {
          return false;
        }
      }

      if (authorFilter !== 'ALL' && rb.authorName !== authorFilter) {
        return false;
      }

      if (q) {
        const haystack = [
          rb.title,
          rb.referenceId,
          rb.category,
          getCategoryLabel(rb.category),
          rb.purpose,
          rb.whenToUse,
          rb.applicationModule,
          rb.tags,
          rb.bodyMarkdown,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    const sorted = [...list];
    if (sortBy === 'updatedAt') {
      sorted.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
    } else if (sortBy === 'usageCount') {
      sorted.sort((a, b) => Number(b.usageCount || 0) - Number(a.usageCount || 0));
    } else if (sortBy === 'title') {
      sorted.sort((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
    } else {
      sorted.sort((a, b) => Number(a.sortOrder || 99) - Number(b.sortOrder || 99));
    }
    return sorted;
  }, [visibleByRole, activeTab, statusFilter, authorFilter, sortBy, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRunbooks.length / PAGE_SIZE));
  const pagedRunbooks = useMemo(() => {
    const start = page * PAGE_SIZE;
    return filteredRunbooks.slice(start, start + PAGE_SIZE);
  }, [filteredRunbooks, page]);

  const effectiveDashboard = useMemo(
    () => dashboard || computeLocalDashboard(visibleByRole, permissions),
    [dashboard, visibleByRole, permissions]
  );

  const handleSelectRunbook = async (rb) => {
    setSelectedRunbook(rb);
    if (activeTab === 'OVERVIEW') {
      setActiveTab(rb.category || 'ALL');
    }
    if (rb?.slug && typeof api.super.help.recordView === 'function') {
      api.super.help.recordView(rb.slug).then((updated) => {
        if (updated?.slug) {
          setSelectedRunbook(updated);
        }
      }).catch(() => {});
    }
  };

  const openCreateModal = () => {
    setIsEditingExisting(false);
    setEditorTarget(null);
    setEditorError(null);
    setIsEditorOpen(true);
  };

  const openEditModal = (rb) => {
    if (!permissions.canEditRunbook(rb)) return;
    setIsEditingExisting(true);
    setEditorTarget(rb);
    setEditorError(null);
    setIsEditorOpen(true);
  };

  const handleSaveRunbook = async (payload) => {
    setIsSaving(true);
    setEditorError(null);
    try {
      let saved = null;
      try {
        if (isEditingExisting) {
          saved = await api.super.help.updateArticle(payload.slug, payload);
        } else {
          saved = await api.super.help.createArticle(payload);
        }
      } catch (backendErr) {
        if (backendErr?.status === 403) {
          setEditorError(backendErr.message || 'You are not authorized for this operation.');
          setIsSaving(false);
          return;
        }
        const now = new Date().toISOString();
        const prevVersion = isEditingExisting ? Number(editorTarget?.versionNumber || 1) : 0;
        const nextVersion = prevVersion + 1;
        saved = {
          ...(editorTarget || {}),
          ...payload,
          id: editorTarget?.id || `rb-local-${Date.now()}`,
          referenceId: editorTarget?.referenceId || payload.referenceId || `RB-OPS-${String(Date.now()).slice(-3)}`,
          authorName: editorTarget?.authorName || user?.name || user?.email || 'Platform Operator',
          authorRole: permissions.role || 'SUPER_ADMIN',
          scopeType: permissions.isGlobalEditor ? (editorTarget?.scopeType || 'GLOBAL') : 'SUPER_ADMIN',
          ownerSuperAdminId: permissions.isGlobalEditor ? null : permissions.userId,
          versionNumber: nextVersion,
          createdAt: editorTarget?.createdAt || now,
          updatedAt: now,
        };
        setLocalVersions((prev) => ({
          ...prev,
          [saved.slug]: [
            {
              id: `ver-${Date.now()}`,
              versionNumber: nextVersion,
              previousVersion: prevVersion || null,
              title: saved.title,
              category: saved.category,
              status: saved.status,
              bodyMarkdown: saved.bodyMarkdown,
              changeSummary: payload.changeSummary,
              updatedByName: saved.authorName,
              updatedAt: now,
            },
            ...(prev[saved.slug] || []),
          ],
        }));
      }

      if (saved) {
        setLocalOverrides((prev) => ({
          ...prev,
          [saved.slug]: { data: saved, deleted: false },
        }));
        setSelectedRunbook(saved);
        setNotice(`Saved "${saved.title}" (${getEffectiveStatus(saved)} • v${saved.versionNumber || 1}).`);
      }

      setIsEditorOpen(false);
      await loadRunbooks();
    } catch (err) {
      setEditorError(err?.message || 'Failed to save runbook.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangeStatus = async (rb, targetStatus) => {
    if (!rb) return;
    setBusyAction(true);
    setNotice(null);
    try {
      let updated = null;
      try {
        updated = await api.super.help.changeStatus(
          rb.slug,
          targetStatus,
          `Status changed to ${targetStatus}`
        );
      } catch (backendErr) {
        if (backendErr?.status === 403) {
          setError(backendErr.message || 'Insufficient permission for status change.');
          return;
        }
        updated = {
          ...rb,
          status: targetStatus,
          published: targetStatus === 'PUBLISHED',
          versionNumber: Number(rb.versionNumber || 1) + 1,
          updatedAt: new Date().toISOString(),
        };
      }
      if (updated) {
        setLocalOverrides((prev) => ({
          ...prev,
          [rb.slug]: { data: updated, deleted: false },
        }));
        setSelectedRunbook(updated);
        setNotice(`Runbook "${updated.title}" moved to ${RUNBOOK_STATUS_META[targetStatus]?.label || targetStatus}.`);
      }
      await loadRunbooks();
    } finally {
      setBusyAction(false);
    }
  };

  const handleDuplicate = async (rb) => {
    if (!rb) return;
    setBusyAction(true);
    try {
      let copy = null;
      try {
        copy = await api.super.help.duplicateArticle(rb.slug);
      } catch {
        const now = new Date().toISOString();
        copy = {
          ...rb,
          id: `rb-copy-${Date.now()}`,
          slug: `${rb.slug}-copy-${String(Date.now()).slice(-4)}`,
          referenceId: `${rb.referenceId || 'RB-OPS'}-C${String(Date.now()).slice(-2)}`,
          title: `${rb.title} (Copy)`,
          status: 'DRAFT',
          published: false,
          versionNumber: 1,
          scopeType: permissions.isGlobalEditor ? rb.scopeType : 'SUPER_ADMIN',
          ownerSuperAdminId: permissions.isGlobalEditor ? null : permissions.userId,
          createdAt: now,
          updatedAt: now,
        };
      }
      if (copy) {
        setLocalOverrides((prev) => ({
          ...prev,
          [copy.slug]: { data: copy, deleted: false },
        }));
        setSelectedRunbook(copy);
        setActiveTab(copy.category || 'ALL');
        setNotice(`Created draft duplicate "${copy.title}".`);
      }
      await loadRunbooks();
    } finally {
      setBusyAction(false);
    }
  };

  const handleOpenVersions = async (rb) => {
    if (!rb) return;
    setVersionTarget(rb);
    setVersionModalOpen(true);
    setVersionsLoading(true);
    try {
      const serverVersions =
        typeof api.super.help.getVersions === 'function'
          ? await api.super.help.getVersions(rb.slug).catch(() => null)
          : null;
      if (Array.isArray(serverVersions) && serverVersions.length > 0) {
        setVersionsList(serverVersions);
      } else {
        setVersionsList(
          localVersions[rb.slug] || [
            {
              id: `ver-cur-${rb.slug}`,
              versionNumber: rb.versionNumber || 1,
              previousVersion: null,
              title: rb.title,
              category: rb.category,
              status: getEffectiveStatus(rb),
              bodyMarkdown: rb.bodyMarkdown,
              changeSummary: 'Current version baseline',
              updatedByName: rb.authorName || 'Platform Operations',
              updatedAt: rb.updatedAt,
            },
          ]
        );
      }
    } finally {
      setVersionsLoading(false);
    }
  };

  const handleRestoreVersion = async (slug, versionNumber) => {
    setBusyAction(true);
    try {
      let restored = null;
      if (typeof api.super.help.restoreVersion === 'function') {
        restored = await api.super.help.restoreVersion(slug, versionNumber);
      }
      if (restored) {
        setLocalOverrides((prev) => ({
          ...prev,
          [slug]: { data: restored, deleted: false },
        }));
        setSelectedRunbook(restored);
        setNotice(`Restored "${restored.title}" from v${versionNumber} as v${restored.versionNumber}.`);
      }
      setVersionModalOpen(false);
      await loadRunbooks();
    } catch (err) {
      setError(err?.message || 'Unable to restore version.');
    } finally {
      setBusyAction(false);
    }
  };

  const surfaceCardClass = isDark
    ? 'bg-slate-900 border-slate-800 shadow-none'
    : 'bg-white border-slate-200 shadow-2xs';
  const inputFieldClass = isDark
    ? 'rounded-xl border border-slate-700 bg-slate-950 text-xs text-slate-100 placeholder-slate-500 focus:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-purple-500/30 focus:border-[#753C8D]'
    : 'rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-[#753C8D]';
  const selectFieldClass = isDark
    ? 'w-full px-3 py-2 rounded-xl border border-slate-700 bg-slate-950 text-xs text-slate-200 font-semibold disabled:opacity-60'
    : 'w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-700 font-semibold disabled:opacity-60';

  return (
    <div className={`flex-1 w-full space-y-5 font-sans ${isDark ? 'text-slate-100' : ''}`}>
      <PageSectionHeader
        tone={isDark ? 'dark' : 'light'}
        icon={BookOpen}
        title="Application Operations Runbooks &amp; Docs"
        badge={
          <>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                isDark
                  ? 'bg-[#753C8D]/25 text-purple-200 border-[#753C8D]/50'
                  : 'bg-purple-50 text-[#753C8D] border-purple-200'
              }`}
            >
              Super Admin Runbooks
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                isDark
                  ? 'bg-[#85C041]/15 text-[#9ee056] border-[#85C041]/30'
                  : 'bg-[#85C041]/15 text-[#548021] border-[#85C041]/30'
              }`}
            >
              Application Workflows Only
            </span>
          </>
        }
        description="Standardized business procedures for managing organizations, users, firms, subscriptions, billing, reports, helpdesk tickets, and audit records."
        actions={
          <>
            <button
              type="button"
              onClick={loadRunbooks}
              className={`p-2 sm:p-2.5 rounded-xl border transition cursor-pointer shadow-2xs ${
                isDark
                  ? 'border-slate-700 bg-slate-950 hover:bg-slate-800 text-slate-300 hover:text-white'
                  : 'border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900'
              }`}
              title="Refresh runbooks"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#753C8D]' : ''}`} />
            </button>

            {permissions.canCreate && (
              <button
                type="button"
                onClick={openCreateModal}
                className="flex items-center gap-2 px-4 py-2 bg-[#753C8D] hover:bg-[#602e75] text-white font-semibold text-xs rounded-xl shadow-xs hover:shadow transition cursor-pointer"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Create Runbook</span>
              </button>
            )}
          </>
        }
      />

      {notice && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            isDark
              ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className={`hover:underline cursor-pointer ${isDark ? 'text-emerald-300' : 'text-emerald-700'}`}
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            isDark
              ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className={`hover:underline cursor-pointer ${isDark ? 'text-rose-300' : 'text-rose-700'}`}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className={`p-3 rounded-2xl border flex items-center gap-1.5 overflow-x-auto ${surfaceCardClass}`}>
        {NAVIGATION_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              activeTab === tab.id
                ? 'bg-[#753C8D] text-white shadow-2xs'
                : isDark
                  ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Application Search & Filters */}
      {activeTab !== 'OVERVIEW' && (
        <div className={`p-4 rounded-2xl border grid grid-cols-1 md:grid-cols-12 gap-3 items-center ${surfaceCardClass}`}>
          <div className="relative md:col-span-5">
            <Search className={`w-3.5 h-3.5 absolute left-3 top-2.5 ${isDark ? 'text-slate-500' : 'text-slate-400'}`} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search titles, reference ID, module, tags, or descriptions..."
              className={`w-full pl-9 pr-3 py-2 ${inputFieldClass}`}
            />
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by status"
              value={activeTab === 'ARCHIVE' ? 'ARCHIVED' : statusFilter}
              disabled={activeTab === 'ARCHIVE'}
              onChange={(e) => setStatusFilter(e.target.value)}
              className={selectFieldClass}
            >
              <option value="ALL">Status: All Active</option>
              <option value="PUBLISHED">Published</option>
              <option value="IN_REVIEW">In Review</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by author"
              value={authorFilter}
              onChange={(e) => setAuthorFilter(e.target.value)}
              className={selectFieldClass}
            >
              <option value="ALL">Author: Everyone</option>
              {distinctAuthors.map((author) => (
                <option key={author} value={author}>
                  {author}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Sort runbooks"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className={selectFieldClass}
            >
              <option value="default">Sort: Operational Order</option>
              <option value="updatedAt">Sort: Last Updated</option>
              <option value="usageCount">Sort: Most Frequently Used</option>
              <option value="title">Sort: Title (A - Z)</option>
            </select>
          </div>
        </div>
      )}

      {/* Overview Dashboard OR Table + Viewer */}
      {activeTab === 'OVERVIEW' ? (
        <RunbooksOverviewDashboard
          dashboard={effectiveDashboard}
          isDark={isDark}
          onSelectRunbook={handleSelectRunbook}
          onSelectCategory={(cat) => setActiveTab(cat)}
        />
      ) : (
        <div className="space-y-5">
          {/* Runbooks Table */}
          <div
            className={`rounded-2xl border overflow-hidden ${
              isDark ? 'bg-slate-900 border-slate-800 shadow-none' : 'bg-white border-slate-200 shadow-xs'
            }`}
          >
            <div
              className={`px-4 py-3 border-b flex items-center justify-between ${
                isDark ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <span className={`text-xs font-bold ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                {NAVIGATION_TABS.find((t) => t.id === activeTab)?.label || 'Runbooks'} Directory
              </span>
              <span className={`text-[11px] font-semibold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                {filteredRunbooks.length} operational {filteredRunbooks.length === 1 ? 'procedure' : 'procedures'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className={`border-b text-[11px] font-bold uppercase tracking-wider ${
                      isDark
                        ? 'bg-slate-950/80 border-slate-800 text-slate-400'
                        : 'bg-slate-50/70 border-slate-200 text-slate-500'
                    }`}
                  >
                    <th className="py-3 px-3">Reference ID</th>
                    <th className="py-3 px-3">Runbook Title</th>
                    <th className="py-3 px-3">Category</th>
                    <th className="py-3 px-3">Application Module</th>
                    <th className="py-3 px-3">Author</th>
                    <th className="py-3 px-3">Last Updated</th>
                    <th className="py-3 px-3">Version</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${isDark ? 'divide-slate-800' : 'divide-slate-100'}`}>
                  {loading ? (
                    <tr>
                      <td colSpan={9} className={`py-10 text-center ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                        Loading operational runbooks...
                      </td>
                    </tr>
                  ) : pagedRunbooks.length === 0 ? (
                    <tr>
                      <td colSpan={9} className={`py-10 text-center ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                        No matching operational runbooks found.
                      </td>
                    </tr>
                  ) : (
                    pagedRunbooks.map((rb) => {
                      const effStatus = getEffectiveStatus(rb);
                      const statusMeta = getStatusMeta(effStatus, isDark);
                      const isSelected = selectedRunbook?.slug === rb.slug;
                      const canEdit = permissions.canEditRunbook(rb);
                      const canArchive = permissions.canArchiveRunbook(rb);
                      return (
                        <tr
                          key={rb.slug || rb.id}
                          onClick={() => handleSelectRunbook(rb)}
                          className={`transition cursor-pointer ${
                            isSelected
                              ? isDark
                                ? 'bg-[#753C8D]/20'
                                : 'bg-purple-50/60'
                              : isDark
                                ? 'hover:bg-slate-800/60'
                                : 'hover:bg-slate-50/80'
                          }`}
                        >
                          <td
                            className={`py-3 px-3 font-mono font-bold whitespace-nowrap ${
                              isDark ? 'text-purple-300' : 'text-[#753C8D]'
                            }`}
                          >
                            {rb.referenceId || 'RB-OPS'}
                          </td>
                          <td className={`py-3 px-3 font-bold max-w-xs ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                            <div className="truncate">{rb.title}</div>
                          </td>
                          <td className={`py-3 px-3 whitespace-nowrap ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                            {getCategoryLabel(rb.category)}
                          </td>
                          <td className={`py-3 px-3 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                            {rb.applicationModule || 'Application Operations'}
                          </td>
                          <td className={`py-3 px-3 whitespace-nowrap ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                            {rb.authorName || 'Platform Ops'}
                          </td>
                          <td className={`py-3 px-3 whitespace-nowrap ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                            {rb.updatedAt ? new Date(rb.updatedAt).toLocaleDateString() : '-'}
                          </td>
                          <td className={`py-3 px-3 font-mono whitespace-nowrap ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                            v{rb.versionNumber || 1}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusMeta.badgeClass}`}>
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleSelectRunbook(rb)}
                                className={`p-1.5 rounded-lg cursor-pointer ${
                                  isDark ? 'hover:bg-[#753C8D]/30 text-purple-300' : 'hover:bg-purple-100 text-[#753C8D]'
                                }`}
                                title="View Runbook"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              {canEdit && (
                                <button
                                  type="button"
                                  onClick={() => openEditModal(rb)}
                                  className={`p-1.5 rounded-lg cursor-pointer ${
                                    isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
                                  }`}
                                  title="Edit Runbook"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {permissions.canCreate && (
                                <button
                                  type="button"
                                  onClick={() => handleDuplicate(rb)}
                                  className={`p-1.5 rounded-lg cursor-pointer ${
                                    isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
                                  }`}
                                  title="Duplicate Runbook"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleOpenVersions(rb)}
                                className={`p-1.5 rounded-lg cursor-pointer ${
                                  isDark ? 'hover:bg-slate-800 text-indigo-400' : 'hover:bg-slate-100 text-indigo-600'
                                }`}
                                title="Version History"
                              >
                                <History className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => printRunbookDocument(rb)}
                                className={`p-1.5 rounded-lg cursor-pointer ${
                                  isDark ? 'hover:bg-slate-800 text-slate-300' : 'hover:bg-slate-100 text-slate-700'
                                }`}
                                title="Print Runbook"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => exportRunbookToPdf(rb)}
                                className={`p-1.5 rounded-lg cursor-pointer ${
                                  isDark ? 'hover:bg-slate-800 text-purple-300' : 'hover:bg-slate-100 text-[#753C8D]'
                                }`}
                                title="Export PDF"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              {canArchive && (
                                effStatus === 'ARCHIVED' ? (
                                  <button
                                    type="button"
                                    onClick={() => handleChangeStatus(rb, 'DRAFT')}
                                    className={`p-1.5 rounded-lg cursor-pointer ${
                                      isDark ? 'hover:bg-emerald-950/60 text-emerald-400' : 'hover:bg-emerald-50 text-emerald-700'
                                    }`}
                                    title="Restore Runbook"
                                  >
                                    <ArchiveRestore className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleChangeStatus(rb, 'ARCHIVED')}
                                    className={`p-1.5 rounded-lg cursor-pointer ${
                                      isDark ? 'hover:bg-rose-950/60 text-rose-400' : 'hover:bg-rose-50 text-rose-600'
                                    }`}
                                    title="Archive Runbook"
                                  >
                                    <Archive className="w-3.5 h-3.5" />
                                  </button>
                                )
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {filteredRunbooks.length > PAGE_SIZE && (
              <div
                className={`px-4 py-3 border-t flex items-center justify-between text-xs ${
                  isDark
                    ? 'bg-slate-950/60 border-slate-800 text-slate-300'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <span>
                  Page <strong>{page + 1}</strong> of <strong>{totalPages}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={page === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border disabled:opacity-40 cursor-pointer ${
                      isDark
                        ? 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200'
                        : 'border-slate-200 bg-white hover:bg-slate-100'
                    }`}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Prev
                  </button>
                  <button
                    type="button"
                    disabled={page + 1 >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border disabled:opacity-40 cursor-pointer ${
                      isDark
                        ? 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200'
                        : 'border-slate-200 bg-white hover:bg-slate-100'
                    }`}
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 18-Point Runbook Detail Viewer */}
          <RunbookDetailViewer
            runbook={selectedRunbook || pagedRunbooks[0] || null}
            permissions={permissions}
            isDark={isDark}
            onEdit={openEditModal}
            onDuplicate={handleDuplicate}
            onOpenVersions={handleOpenVersions}
            onPrint={printRunbookDocument}
            onExportPdf={exportRunbookToPdf}
            onChangeStatus={handleChangeStatus}
            busyAction={busyAction}
          />
        </div>
      )}

      {/* Editor Modal */}
      <RunbookEditorModal
        isOpen={isEditorOpen}
        isEditingExisting={isEditingExisting}
        initialRunbook={editorTarget}
        permissions={permissions}
        isDark={isDark}
        isSaving={isSaving}
        error={editorError}
        onClose={() => setIsEditorOpen(false)}
        onSave={handleSaveRunbook}
      />

      {/* Version History & Compare Modal */}
      <RunbookVersionHistoryModal
        isOpen={versionModalOpen}
        runbook={versionTarget}
        versions={versionsList}
        loading={versionsLoading}
        canRestore={permissions.canEditRunbook(versionTarget)}
        busyRestore={busyAction}
        isDark={isDark}
        onClose={() => setVersionModalOpen(false)}
        onRestoreVersion={handleRestoreVersion}
      />
    </div>
  );
}
