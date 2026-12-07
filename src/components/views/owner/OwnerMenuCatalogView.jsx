import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  Edit2,
  FolderOpen,
  FolderTree,
  Layers,
  Link as LinkIcon,
  Maximize2,
  Minimize2,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function OwnerMenuCatalogView() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNode, setEditingNode] = useState(null);
  const [deleteConfirmNode, setDeleteConfirmNode] = useState(null);
  const [conflictModalOpen, setConflictModalOpen] = useState(false);
  const [conflictDetails, setConflictDetails] = useState({ key: '', templates: [], users: [], message: '', children: [] });
  const [expandedNodes, setExpandedNodes] = useState(new Set());
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const [form, setForm] = useState({
    key: '',
    parentKey: '',
    label: '',
    sortOrder: 0,
    route: '',
  });

  // 1. Fetch menu catalog
  const { data: catalog = [], isLoading, refetch } = useQuery({
    queryKey: ['owner-menu-catalog'],
    queryFn: async () => {
      const res = await api.owner.menuCatalog.list();
      return Array.isArray(res) ? res : [];
    },
  });

  // Expand all by default when catalog loads
  useEffect(() => {
    if (catalog.length > 0 && expandedNodes.size === 0) {
      const rootKeys = catalog.filter((n) => !n.parentKey).map((n) => n.key);
      setExpandedNodes(new Set(rootKeys));
    }
  }, [catalog]);

  // 2. Save mutation (Create or Update)
  const saveMutation = useMutation({
    mutationFn: async (payload) => {
      if (editingNode) {
        return api.owner.menuCatalog.update(editingNode.key, payload);
      }
      return api.owner.menuCatalog.create(payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner-menu-catalog'] });
      setModalOpen(false);
      setEditingNode(null);
      setFeedback({
        type: 'success',
        message: editingNode ? 'Menu node updated successfully.' : 'Menu node created successfully.',
      });
      setTimeout(() => setFeedback({ type: '', message: '' }), 4000);
    },
    onError: (err) => {
      if (err?.status === 409 && (err?.templates || err?.users || err?.children)) {
        setConflictDetails({
          key: editingNode?.key || form.key,
          templates: err.templates || [],
          users: err.users || [],
          children: err.children || [],
          message: err.message || 'Cannot rename node because it is currently assigned or has sub-routes.',
        });
        setConflictModalOpen(true);
      } else {
        setFeedback({ type: 'error', message: err?.message || 'Failed to save menu node.' });
      }
    },
  });

  // 3. Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (key) => {
      return api.owner.menuCatalog.delete(key);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['owner-menu-catalog'] });
      setDeleteConfirmNode(null);
      setFeedback({ type: 'success', message: 'Menu node deleted successfully.' });
      setTimeout(() => setFeedback({ type: '', message: '' }), 4000);
    },
    onError: (err) => {
      setDeleteConfirmNode(null);
      if (err?.status === 409) {
        setConflictDetails({
          key: err.key || '',
          templates: err.templates || [],
          users: err.users || [],
          children: err.children || [],
          message: err.message || 'Cannot delete menu node because it is currently in use.',
        });
        setConflictModalOpen(true);
      } else {
        setFeedback({ type: 'error', message: err?.message || 'Failed to delete menu node.' });
      }
    },
  });

  // 4. Seed mutation
  const seedMutation = useMutation({
    mutationFn: async () => {
      return api.owner.menuCatalog.seed();
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['owner-menu-catalog'] });
      setFeedback({
        type: 'success',
        message: data?.seededCount > 0
          ? `Successfully seeded ${data.seededCount} standard navigation items into the catalog!`
          : `Menu catalog is already up to date with all standard items.`,
      });
      setTimeout(() => setFeedback({ type: '', message: '' }), 5000);
    },
    onError: (err) => {
      setFeedback({ type: 'error', message: err?.message || 'Failed to seed default catalog.' });
    },
  });

  const rootNodes = catalog.filter((item) => !item.parentKey);
  const childMap = {};
  catalog.forEach((item) => {
    if (item.parentKey) {
      if (!childMap[item.parentKey]) childMap[item.parentKey] = [];
      childMap[item.parentKey].push(item);
    }
  });

  const handleOpenCreate = (parentKey = '') => {
    setEditingNode(null);
    const siblings = parentKey ? childMap[parentKey] || [] : rootNodes;
    const nextSort = siblings.length > 0 ? Math.max(...siblings.map((s) => s.sortOrder || 0)) + 1 : (catalog.length + 1) * 10;
    setForm({
      key: parentKey ? `${parentKey}.` : '',
      parentKey: parentKey || '',
      label: '',
      sortOrder: nextSort,
      route: '',
    });
    setModalOpen(true);
  };

  const handleOpenEdit = (node) => {
    setEditingNode(node);
    setForm({
      key: node.key,
      parentKey: node.parentKey || '',
      label: node.label || '',
      sortOrder: node.sortOrder ?? 0,
      route: node.route || '',
    });
    setModalOpen(true);
  };

  const toggleExpand = (key) => {
    setExpandedNodes((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const expandAll = () => {
    setExpandedNodes(new Set(rootNodes.map((n) => n.key)));
  };

  const collapseAll = () => {
    setExpandedNodes(new Set());
  };

  const filteredNodes = catalog.filter(
    (n) =>
      n.label?.toLowerCase().includes(search.toLowerCase()) ||
      n.key?.toLowerCase().includes(search.toLowerCase()) ||
      n.route?.toLowerCase().includes(search.toLowerCase())
  );

  const subItemsCount = catalog.length - rootNodes.length;

  return (
    <div className="p-8 mx-auto space-y-6">
      {/* Top Header */}
      <PageSectionHeader
        icon={FolderTree}
        title="Global Menu Catalog"
        description="Centrally manage the application menu tree, routes, and hierarchical nodes. Delete and rename protections ensure no broken templates or user access."
        actions={<>
          <button
            type="button"
            onClick={() => seedMutation.mutate()}
            disabled={seedMutation.isPending}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-50"
            title="Populate missing default platform menu nodes"
          >
            <Sparkles className="w-4 h-4 text-[#85C041]" />
            {seedMutation.isPending ? 'Seeding...' : 'Seed Standard Catalog'}
          </button>

          {rootNodes.length > 0 && (
            <>
              {expandedNodes.size === rootNodes.length ? (
                <button
                  type="button"
                  onClick={collapseAll}
                  className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-semibold text-xs transition-all cursor-pointer"
                  title="Collapse all sections"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  Collapse All
                </button>
              ) : (
                <button
                  type="button"
                  onClick={expandAll}
                  className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-semibold text-xs transition-all cursor-pointer"
                  title="Expand all sections"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  Expand All
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => handleOpenCreate('')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white font-bold text-xs shadow-md transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Root Module
          </button>
        </>}
      />

      {/* Feedback banner */}
      {feedback.message && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-sm transition-all ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-[#85C041]/15 border border-[#85C041]/30 text-[#466723]'
          }`}
        >
          <div className="flex items-center gap-3">
            {feedback.type === 'error' ? (
              <AlertTriangle className="w-5 h-5 shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-[#85C041]" />
            )}
            <span className="font-medium">{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback({ type: '', message: '' })}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#753C8D]/10 text-[#753C8D] flex items-center justify-center font-bold">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900">{catalog.length}</div>
            <div className="text-xs font-semibold text-slate-500">Total Catalog Nodes</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#85C041]/15 text-[#548021] flex items-center justify-center font-bold">
            <FolderTree className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900">{rootNodes.length}</div>
            <div className="text-xs font-semibold text-slate-500">Root Modules</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-purple-50 text-[#753C8D] flex items-center justify-center font-bold">
            <Compass className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900">{subItemsCount}</div>
            <div className="text-xs font-semibold text-slate-500">Sub-route Items</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs flex items-center">
          <div className="relative w-full">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Filter by key, label, or route..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-8 py-2.5 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Menu Tree Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Catalog Tree Hierarchy</h2>
            <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
              {search.trim() ? `${filteredNodes.length} matches` : `${rootNodes.length} roots · ${subItemsCount} sub-items`}
            </span>
          </div>
          <span className="text-xs text-slate-400 font-medium hidden sm:inline">Click parent chevron to toggle sub-routes</span>
        </div>

        {isLoading ? (
          <div className="p-16 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-3">
            <div className="w-8 h-8 border-2 border-[#753C8D] border-t-transparent rounded-full animate-spin" />
            <span>Loading menu catalog tree...</span>
          </div>
        ) : catalog.length === 0 ? (
          /* Empty State */
          <div className="p-16 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-purple-50 text-[#753C8D] flex items-center justify-center mx-auto">
              <FolderOpen className="w-8 h-8" />
            </div>
            <div className="max-w-md mx-auto space-y-1">
              <h3 className="text-base font-bold text-slate-800">No Catalog Nodes Present</h3>
              <p className="text-xs text-slate-500">
                The global menu catalog tree is currently unseeded. Initialize the standard 69-node hierarchy covering Sales, Purchases, Accounts, and Reports with one click.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => seedMutation.mutate()}
                disabled={seedMutation.isPending}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4 text-[#85C041]" />
                {seedMutation.isPending ? 'Seeding Catalog...' : 'Seed Standard Menu Catalog'}
              </button>
            </div>
          </div>
        ) : search.trim() ? (
          /* Filtered Flat List */
          <div className="divide-y divide-slate-100">
            {filteredNodes.length === 0 ? (
              <div className="p-12 text-center text-xs text-slate-400">
                No menu items match &quot;{search}&quot;. Try clearing your search filter.
              </div>
            ) : (
              filteredNodes.map((node) => (
                <div key={node.key} className="p-4 flex items-center justify-between hover:bg-slate-50/80 transition-colors">
                  <div className="flex items-center gap-3 flex-wrap">
                    <span className="font-mono text-xs font-bold text-[#753C8D] bg-purple-50 border border-purple-200 px-2 py-0.5 rounded">
                      {node.key}
                    </span>
                    <span className="text-sm font-semibold text-slate-800">{node.label}</span>
                    {node.route && (
                      <span className="text-xs text-slate-400 flex items-center gap-1 font-mono">
                        <LinkIcon className="w-3 h-3 text-slate-400" /> {node.route}
                      </span>
                    )}
                    {node.parentKey ? (
                      <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-mono">
                        Parent: <strong className="text-slate-800">{node.parentKey}</strong>
                      </span>
                    ) : (
                      <span className="text-[10px] bg-[#85C041]/20 text-[#426420] font-bold px-2 py-0.5 rounded">
                        Root Module
                      </span>
                    )}
                    <span className="text-[10px] text-slate-400 font-mono">Order: {node.sortOrder}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(node)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-[#753C8D] hover:bg-purple-50 cursor-pointer"
                      title="Edit node"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteConfirmNode(node)}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                      title="Delete node"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          /* Tree View */
          <div className="divide-y divide-slate-100">
            {rootNodes.map((root) => {
              const children = childMap[root.key] || [];
              const isExpanded = expandedNodes.has(root.key);

              return (
                <div key={root.key} className="group transition-colors">
                  {/* Root Row */}
                  <div className="px-6 py-4 flex items-center justify-between hover:bg-slate-50/80 transition-colors">
                    <div className="flex items-center gap-3">
                      {children.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => toggleExpand(root.key)}
                          className="p-1 rounded-lg text-slate-400 hover:text-[#753C8D] hover:bg-purple-50 transition-colors cursor-pointer"
                          title={isExpanded ? 'Collapse sub-routes' : 'Expand sub-routes'}
                        >
                          {isExpanded ? <ChevronDown className="w-4 h-4 text-[#753C8D]" /> : <ChevronRight className="w-4 h-4 text-slate-400" />}
                        </button>
                      ) : (
                        <div className="w-6" />
                      )}
                      <span className="font-mono text-xs font-bold text-[#753C8D] bg-purple-50 border border-purple-200 px-2.5 py-0.5 rounded-md">
                        {root.key}
                      </span>
                      <span className="text-sm font-bold text-slate-900">{root.label}</span>
                      {root.route && (
                        <span className="text-xs text-slate-400 flex items-center gap-1 font-mono hidden sm:inline-flex">
                          <LinkIcon className="w-3 h-3 text-slate-400" /> {root.route}
                        </span>
                      )}
                      <span className="text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full font-mono">
                        Order #{root.sortOrder}
                      </span>
                      {children.length > 0 && (
                        <span className="text-[11px] font-semibold text-[#578124] bg-[#85C041]/15 px-2.5 py-0.5 rounded-full">
                          {children.length} {children.length === 1 ? 'sub-route' : 'sub-routes'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenCreate(root.key)}
                        title={`Add sub-item under ${root.label}`}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-[#548021] bg-[#85C041]/10 hover:bg-[#85C041]/20 transition-all cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">Add Sub-route</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(root)}
                        title="Edit root module"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#753C8D] hover:bg-purple-50 transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmNode(root)}
                        title="Delete module"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Children Rows */}
                  {isExpanded && children.length > 0 && (
                    <div className="bg-slate-50/50 pl-12 pr-6 py-2.5 border-l-2 border-[#753C8D]/25 ml-9 my-1 space-y-1 rounded-r-xl">
                      {children.map((child) => (
                        <div
                          key={child.key}
                          className="py-2.5 px-3 rounded-xl flex items-center justify-between hover:bg-white hover:shadow-xs border border-transparent hover:border-slate-200 transition-all"
                        >
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-xs font-semibold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded">
                              {child.key}
                            </span>
                            <span className="text-xs font-semibold text-slate-800">{child.label}</span>
                            {child.route && (
                              <span className="text-[11px] text-slate-400 flex items-center gap-1 font-mono">
                                <LinkIcon className="w-2.5 h-2.5" /> {child.route}
                              </span>
                            )}
                            <span className="text-[10px] text-slate-400 font-mono">#{child.sortOrder}</span>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(child)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#753C8D] hover:bg-purple-50 transition-colors cursor-pointer"
                              title="Edit sub-route"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmNode(child)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="Delete sub-route"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit / Create Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#753C8D]/10 text-[#753C8D] flex items-center justify-center font-bold">
                  {editingNode ? <Edit2 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  {editingNode ? `Edit Menu Node: ${editingNode.key}` : 'Create Menu Catalog Node'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Parent Module</label>
                <select
                  value={form.parentKey}
                  onChange={(e) => {
                    const nextParent = e.target.value;
                    let nextKey = form.key;
                    if (!editingNode) {
                      if (nextParent && !nextKey.startsWith(nextParent + '.')) {
                        const baseName = nextKey.includes('.') ? nextKey.split('.').pop() : nextKey;
                        nextKey = `${nextParent}.${baseName}`;
                      } else if (!nextParent && nextKey.includes('.')) {
                        nextKey = nextKey.split('.').pop();
                      }
                    }
                    setForm({ ...form, parentKey: nextParent, key: nextKey });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D] focus:outline-none bg-white"
                >
                  <option value="">(None - Root Module Level)</option>
                  {rootNodes.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label} ({r.key})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1">Select a root module to attach this route, or leave none to make it a top-level module.</p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Unique Key Identifier</label>
                <input
                  type="text"
                  placeholder="e.g. sale.invoices"
                  value={form.key}
                  onChange={(e) => setForm({ ...form, key: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-xs focus:ring-2 focus:ring-[#753C8D] focus:outline-none"
                />
                <p className="text-[11px] text-slate-400 mt-1">Used internally across permission matrices and role assignment catalogs.</p>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Display Label</label>
                <input
                  type="text"
                  placeholder="e.g. Invoices"
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Route Path</label>
                  <input
                    type="text"
                    placeholder="e.g. /invoices"
                    value={form.route}
                    onChange={(e) => setForm({ ...form, route: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-xs focus:ring-2 focus:ring-[#753C8D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Sort Order</label>
                  <input
                    type="number"
                    value={form.sortOrder}
                    onChange={(e) => setForm({ ...form, sortOrder: parseInt(e.target.value, 10) || 0 })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saveMutation.isPending || !form.key.trim() || !form.label.trim()}
                onClick={() => saveMutation.mutate(form)}
                className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white font-bold text-xs shadow-sm cursor-pointer disabled:opacity-50"
              >
                {saveMutation.isPending ? 'Saving...' : editingNode ? 'Update Node' : 'Create Node'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmNode && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Delete Menu Node</h3>
                <p className="text-xs text-rose-600 font-semibold">Irreversible Catalog Action</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to permanently delete <strong className="font-mono text-slate-900">{deleteConfirmNode.key}</strong> ({deleteConfirmNode.label})?
              If this node has sub-routes or is assigned to any permission templates, the deletion will be safely rejected.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmNode(null)}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteConfirmNode.key)}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-sm cursor-pointer disabled:opacity-50"
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Conflict / Protection Modal */}
      {conflictModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-rose-200 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">Action Refused by Platform Rules</h3>
                <p className="text-xs text-rose-600 font-semibold">Node is in active use or has dependent sub-routes</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {conflictDetails.message || `The menu node '${conflictDetails.key}' cannot be deleted or renamed because existing templates, users, or child nodes rely on it.`}
            </p>

            {conflictDetails.children && conflictDetails.children.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Child Nodes under this module:
                </div>
                <div className="max-h-28 overflow-y-auto bg-slate-50 rounded-xl p-2.5 border border-slate-200 space-y-1">
                  {conflictDetails.children.map((ch, i) => (
                    <div key={i} className="text-xs text-slate-700 font-mono flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      {ch}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {conflictDetails.templates && conflictDetails.templates.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Menu Templates using this node:
                </div>
                <div className="max-h-28 overflow-y-auto bg-slate-50 rounded-xl p-2.5 border border-slate-200 space-y-1">
                  {conflictDetails.templates.map((tpl, i) => (
                    <div key={i} className="text-xs text-slate-700 font-semibold flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#753C8D]" />
                      {tpl}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {conflictDetails.users && conflictDetails.users.length > 0 && (
              <div className="space-y-1">
                <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Users assigned this node:
                </div>
                <div className="max-h-28 overflow-y-auto bg-slate-50 rounded-xl p-2.5 border border-slate-200 space-y-1">
                  {conflictDetails.users.map((usr, i) => (
                    <div key={i} className="text-xs text-slate-700 font-mono flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#85C041]" />
                      {usr}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setConflictModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
