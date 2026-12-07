import { useQuery } from '@tanstack/react-query';
import {
  Briefcase,
  Building,
  Calendar,
  Check,
  Copy,
  Database,
  Eye,
  Layers,
  Package,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  User,
  Users as UsersIcon,
  X
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import api from '../../../services/api';
import SearchableOrgSelect from '../../common/SearchableOrgSelect';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function DataExplorerView() {
  // Cascading Scope State
  const [selectedOrgId, setSelectedOrgId] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedFirmId, setSelectedFirmId] = useState('');

  // Active module tab
  const [activeTab, setActiveTab] = useState('sales'); // 'sales' | 'parties' | 'items'

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Keyset pagination state
  const [cursor, setCursor] = useState(null);
  const [cursorHistory, setCursorHistory] = useState([]);

  // Read-only document viewer modal
  const [viewingDoc, setViewingDoc] = useState(null);
  const [copiedDocId, setCopiedDocId] = useState(null);

  // Debounce search 300ms
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(searchQuery);
      setCursor(null);
      setCursorHistory([]);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // 1. Scope Option Queries (On-demand)
  const { data: adminsData } = useQuery({
    queryKey: ['explorerAdmins'],
    queryFn: () => api.super.admins.list({ size: 100 }),
    staleTime: 300000,
  });
  const admins = adminsData?.content || [];

  const { data: usersData } = useQuery({
    queryKey: ['explorerUsers', selectedOrgId],
    queryFn: () => (selectedOrgId ? api.super.admins.getUsers(selectedOrgId, { size: 100 }) : { content: [] }),
    enabled: Boolean(selectedOrgId),
    staleTime: 60000,
  });
  const orgUsers = usersData?.content || [];

  const { data: firmsData } = useQuery({
    queryKey: ['explorerFirms', selectedOrgId],
    queryFn: () => (selectedOrgId ? api.super.admins.getFirms(selectedOrgId) : []),
    enabled: Boolean(selectedOrgId),
    staleTime: 60000,
  });
  const orgFirms = firmsData || [];

  // 2. Query Data Explorer Records (Paged, 25 per page)
  const queryParams = {
    orgId: selectedOrgId || undefined,
    userId: selectedUserId || undefined,
    firmId: selectedFirmId || undefined,
    from: fromDate || undefined,
    to: toDate || undefined,
    q: debouncedQuery || undefined,
    size: 25,
    cursor: cursor || undefined,
  };

  const {
    data: recordsData,
    isLoading,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ['explorerData', activeTab, queryParams],
    queryFn: async () => {
      if (activeTab === 'sales') return api.super.dataExplorer.querySales(queryParams);
      if (activeTab === 'parties') return api.super.dataExplorer.queryParties(queryParams);
      if (activeTab === 'items') return api.super.dataExplorer.queryItems(queryParams);
      return { items: [], hasMore: false, totalCount: '0' };
    },
    staleTime: 30000,
  });

  const items = recordsData?.items || [];
  const nextCursor = recordsData?.nextCursor;
  const hasMore = recordsData?.hasMore;
  const totalCount = recordsData?.totalCount || '0';

  const handleNextPage = () => {
    if (nextCursor) {
      setCursorHistory((prev) => [...prev, cursor]);
      setCursor(nextCursor);
    }
  };

  const handlePrevPage = () => {
    if (cursorHistory.length > 0) {
      const prevCursor = cursorHistory[cursorHistory.length - 1];
      setCursorHistory((prev) => prev.slice(0, -1));
      setCursor(prevCursor);
    }
  };

  const handleResetFilters = () => {
    setSelectedOrgId('');
    setSelectedUserId('');
    setSelectedFirmId('');
    setSearchQuery('');
    setDebouncedQuery('');
    setFromDate('');
    setToDate('');
    setCursor(null);
    setCursorHistory([]);
  };

  const copyToClipboard = (text, id) => {
    navigator.clipboard.writeText(text);
    setCopiedDocId(id);
    setTimeout(() => setCopiedDocId(null), 2000);
  };

  const isEditingAsSuperAdmin = Boolean(selectedOrgId && selectedFirmId);
  const currentOrg = admins.find((a) => a.orgId === selectedOrgId);
  const hasActiveFilters = Boolean(selectedOrgId || selectedUserId || selectedFirmId || searchQuery || fromDate || toDate);

  return (
    <div className="w-full flex-1 flex flex-col min-h-0 space-y-4 font-sans">
      {/* Top Header */}
      <PageSectionHeader
        icon={Layers}
        title="Platform Data Explorer"
        badge={<>
              {isEditingAsSuperAdmin && (
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                  <ShieldAlert className="w-3 h-3 text-amber-600" /> Scoped Write Authority
                </span>
              )}
        </>}
        description="Perform multi-tenant record discovery across all business spaces, firms, and users with zero client-side bulk downloads."
        actions={<>
          {hasActiveFilters && (
            <button
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 bg-white hover:bg-slate-50 rounded-xl text-slate-600 text-xs font-semibold shadow-xs transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
              <span>Reset Filters</span>
            </button>
          )}
          <button
            onClick={() => refetch()}
            className="p-2 sm:p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition cursor-pointer shadow-2xs"
            title="Refresh records"
          >
            <RefreshCw className={`w-4 h-4 text-slate-500 ${isFetching ? 'animate-spin text-[#753C8D]' : ''}`} />
          </button>
        </>}
        className="shrink-0"
      />

      {/* KPI Metric Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 shrink-0">
        {/* Metric 1: Active Tab */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Exploring Entity</span>
            <span className="text-base font-black text-slate-900 capitalize">
              {activeTab === 'sales' ? 'Sales Invoices' : activeTab === 'parties' ? 'Parties Master' : 'Items & Inventory'}
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600">
            {activeTab === 'sales' ? (
              <Receipt className="w-4 h-4" />
            ) : activeTab === 'parties' ? (
              <UsersIcon className="w-4 h-4" />
            ) : (
              <Package className="w-4 h-4" />
            )}
          </div>
        </div>

        {/* Metric 2: Record Count */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Scope Records</span>
            <div className="flex items-baseline gap-1.5">
              <span className="text-xl font-black text-slate-900 font-mono">{totalCount}</span>
              <span className="text-[10px] text-slate-500 font-medium">in current query</span>
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600">
            <Database className="w-4 h-4" />
          </div>
        </div>

        {/* Metric 3: Scope Organization */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Target Tenant</span>
            <span className="text-xs font-bold text-slate-900 truncate block">
              {currentOrg ? `${currentOrg.orgCode} — ${currentOrg.orgName}` : 'All Organizations (Global)'}
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
            <Building className="w-4 h-4" />
          </div>
        </div>

        {/* Metric 4: Query Mode */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Query Execution</span>
            <span className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span> Indexed Keyset
            </span>
          </div>
          <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600">
            <Sparkles className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* UNIFIED FILTER & CASCADING SCOPE BAR */}
      <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-xs space-y-3 shrink-0">
        {/* Tier 1: Module Tabs, Search & Date Pickers */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Module Switcher Tabs */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl shrink-0">
            <button
              onClick={() => {
                setActiveTab('sales');
                setCursor(null);
                setCursorHistory([]);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                activeTab === 'sales' ? 'bg-white text-purple-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Sales Invoices</span>
            </button>
            <button
              onClick={() => {
                setActiveTab('parties');
                setCursor(null);
                setCursorHistory([]);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                activeTab === 'parties' ? 'bg-white text-purple-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UsersIcon className="w-3.5 h-3.5" />
              <span>Parties Master</span>
            </button>
            <button
              onClick={() => {
                setActiveTab('items');
                setCursor(null);
                setCursorHistory([]);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition cursor-pointer ${
                activeTab === 'items' ? 'bg-white text-purple-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Items & Inventory</span>
            </button>
          </div>

          {/* Search Input */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${activeTab === 'sales' ? 'sales' : activeTab === 'parties' ? 'parties' : 'items'} across spaces...`}
              className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white transition"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Optional Date Range Filters */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setCursor(null);
                  setCursorHistory([]);
                }}
                className="bg-transparent text-slate-700 text-xs focus:outline-none font-medium cursor-pointer"
                title="From Date"
              />
              <span className="text-slate-300 font-bold">—</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setCursor(null);
                  setCursorHistory([]);
                }}
                className="bg-transparent text-slate-700 text-xs focus:outline-none font-medium cursor-pointer"
                title="To Date"
              />
            </div>
          </div>
        </div>

        {/* Tier 2: Cascading Multi-Tenant Scope Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 border-t border-slate-100">
          {/* Admin / Organization Scope Searchable Dropdown */}
          <div>
            <SearchableOrgSelect
              label="Organization Space"
              allowAll={true}
              allLabel="All Organizations (Global Scope)"
              value={selectedOrgId}
              onChange={(newOrgId) => {
                setSelectedOrgId(newOrgId);
                setSelectedUserId('');
                setSelectedFirmId('');
                setCursor(null);
                setCursorHistory([]);
              }}
              admins={admins}
              placeholder="All Organizations (Global Scope)"
            />
          </div>

          {/* User Select (Cascading) */}
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1 flex items-center gap-1">
              <User className="w-3 h-3 text-blue-600" /> Created By User
            </label>
            <select
              disabled={!selectedOrgId}
              value={selectedUserId}
              onChange={(e) => {
                setSelectedUserId(e.target.value);
                setCursor(null);
                setCursorHistory([]);
              }}
              className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-semibold text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-purple-500 transition cursor-pointer"
            >
              <option value="">All Users in Space</option>
              {orgUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
          </div>

          {/* Firm Select (Cascading) */}
          <div>
            <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1 flex items-center gap-1">
              <Briefcase className="w-3 h-3 text-emerald-600" /> Operating Firm
            </label>
            <select
              disabled={!selectedOrgId}
              value={selectedFirmId}
              onChange={(e) => {
                setSelectedFirmId(e.target.value);
                setCursor(null);
                setCursorHistory([]);
              }}
              className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl bg-slate-50 font-semibold text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-purple-500 transition cursor-pointer"
            >
              <option value="">All Space Firms</option>
              {orgFirms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.gstin || 'No GSTIN'})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* DATA TABLE (FULL-WIDTH & FULL-HEIGHT CONTAINER) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs flex flex-col flex-1 min-h-[460px] overflow-hidden">
        {isLoading ? (
          <div className="flex-1 py-24 flex flex-col items-center justify-center gap-3">
            <div className="w-9 h-9 border-3 border-purple-600 border-t-transparent rounded-full animate-spin" />
            <span className="text-xs font-semibold text-slate-500">Discovering multi-tenant records...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="flex-1 py-20 flex flex-col items-center justify-center text-center p-6">
            <div className="w-14 h-14 rounded-2xl bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-400 mb-3">
              <Layers className="w-7 h-7" />
            </div>
            <h3 className="text-sm font-bold text-slate-800">No matching records found</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">
              No data matches your current scope filters or search criteria. Try widening your organization scope or clearing search terms.
            </p>
            {hasActiveFilters && (
              <button
                onClick={handleResetFilters}
                className="mt-4 px-3.5 py-1.5 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 rounded-xl border border-purple-200 transition cursor-pointer"
              >
                Clear Scope Filters
              </button>
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-x-auto overflow-y-auto min-h-0">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-xs z-10 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                {activeTab === 'sales' && (
                  <tr>
                    <th className="py-3 px-4">Doc #</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Party</th>
                    <th className="py-3 px-4">Total</th>
                    <th className="py-3 px-4">Balance</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Organization</th>
                    <th className="py-3 px-4">Operating Firm</th>
                    <th className="py-3 px-4">Created By</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                )}
                {activeTab === 'parties' && (
                  <tr>
                    <th className="py-3 px-4">Party Name</th>
                    <th className="py-3 px-4">Phone</th>
                    <th className="py-3 px-4">GSTIN</th>
                    <th className="py-3 px-4">State</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Organization</th>
                    <th className="py-3 px-4">Firm</th>
                    <th className="py-3 px-4">Created By</th>
                  </tr>
                )}
                {activeTab === 'items' && (
                  <tr>
                    <th className="py-3 px-4">Item Name</th>
                    <th className="py-3 px-4">HSN/SAC</th>
                    <th className="py-3 px-4">Sale Price</th>
                    <th className="py-3 px-4">Stock</th>
                    <th className="py-3 px-4">Unit</th>
                    <th className="py-3 px-4">Organization</th>
                    <th className="py-3 px-4">Firm</th>
                    <th className="py-3 px-4">Created By</th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {items.map((row) => (
                  <tr key={row.id} className="hover:bg-purple-50/30 transition-colors">
                    {activeTab === 'sales' && (
                      <>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                              {row.docNo}
                            </span>
                            <button
                              onClick={() => copyToClipboard(row.docNo, row.id)}
                              className="text-slate-400 hover:text-purple-600 cursor-pointer"
                              title="Copy doc number"
                            >
                              {copiedDocId === row.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600">{row.date}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900">{row.partyName}</td>
                        <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                          ₹{Number(row.total || 0).toFixed(2)}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                          ₹{Number(row.balance || 0).toFixed(2)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide uppercase ${
                              row.status === 'PAID'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="text-purple-700 font-semibold bg-purple-50 px-2 py-0.5 rounded-md border border-purple-100">
                            {row.orgName}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600">{row.firmName}</td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-500 font-mono text-[11px]">{row.createdByName}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            onClick={() => setViewingDoc(row)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-slate-500 hover:text-purple-700 hover:bg-purple-50 rounded-lg transition border border-transparent hover:border-purple-200 cursor-pointer"
                            title="Read-only document inspection"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span className="text-[11px] font-semibold">Inspect</span>
                          </button>
                        </td>
                      </>
                    )}
                    {activeTab === 'parties' && (
                      <>
                        <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">{row.name}</td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600">{row.phone || '—'}</td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap text-slate-800">
                          {row.gstin ? (
                            <span className="bg-slate-100 px-2 py-0.5 rounded text-[11px]">{row.gstin}</span>
                          ) : (
                            <span className="text-slate-400">Unregistered</span>
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600">{row.state || '—'}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            {row.type}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="text-purple-700 font-semibold bg-purple-50 px-2 py-0.5 rounded-md border border-purple-100">
                            {row.orgName}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600">{row.firmName}</td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-500 font-mono text-[11px]">{row.createdByName}</td>
                      </>
                    )}
                    {activeTab === 'items' && (
                      <>
                        <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">{row.name}</td>
                        <td className="py-3 px-4 font-mono whitespace-nowrap text-slate-600">{row.hsn || '—'}</td>
                        <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                          ₹{Number(row.salePrice || 0).toFixed(2)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded font-mono font-bold text-[11px] ${
                              Number(row.stock || 0) <= 0
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {row.stock}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600">{row.unit}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="text-purple-700 font-semibold bg-purple-50 px-2 py-0.5 rounded-md border border-purple-100">
                            {row.orgName}
                          </span>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-600">{row.firmName}</td>
                        <td className="py-3 px-4 whitespace-nowrap text-slate-500 font-mono text-[11px]">{row.createdByName}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Keyset Pagination Controls (Sticky Footer) */}
        <div className="px-4 py-3 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-50/95 shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>
              Showing <span className="font-bold text-slate-800 font-mono">{items.length}</span> records on current keyset cursor
            </span>
            {isFetching && <RefreshCw className="w-3 h-3 text-purple-600 animate-spin" />}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrevPage}
              disabled={cursorHistory.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs transition cursor-pointer"
            >
              <span>← Previous</span>
            </button>
            <button
              onClick={handleNextPage}
              disabled={!hasMore}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed shadow-2xs transition cursor-pointer"
            >
              <span>Next →</span>
            </button>
          </div>
        </div>
      </div>

      {/* Read-Only Document Viewer Modal */}
      {viewingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center border border-purple-100">
                  <Eye className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">Read-Only Document Inspector</h3>
                  <span className="text-[10px] text-slate-400 font-mono">ID: {viewingDoc.id}</span>
                </div>
              </div>
              <button
                onClick={() => setViewingDoc(null)}
                className="text-slate-400 hover:text-slate-600 font-bold p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-100">
                <div>
                  <span className="text-slate-400 font-semibold block uppercase text-[10px]">Document Number</span>
                  <span className="font-mono font-bold text-slate-900 text-sm">{viewingDoc.docNo}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block uppercase text-[10px]">Invoice Date</span>
                  <span className="font-bold text-slate-800">{viewingDoc.date}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block uppercase text-[10px]">Party Name</span>
                  <span className="font-bold text-slate-800">{viewingDoc.partyName}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block uppercase text-[10px]">Total Amount</span>
                  <span className="font-mono font-bold text-purple-700 text-sm">
                    ₹{Number(viewingDoc.total || 0).toFixed(2)}
                  </span>
                </div>
              </div>

              <div className="p-3 bg-purple-50/50 rounded-xl border border-purple-100 space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">Tenant Space:</span>
                  <span className="font-bold text-purple-900">{viewingDoc.orgName}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">Firm Entity:</span>
                  <span className="font-semibold text-slate-800">{viewingDoc.firmName}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500 font-medium">Created By User:</span>
                  <span className="font-semibold text-slate-800 font-mono text-[11px]">{viewingDoc.createdByName}</span>
                </div>
                <div className="flex justify-between items-center text-xs pt-1 border-t border-purple-100/60">
                  <span className="text-slate-500 font-medium">Payment Status:</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      viewingDoc.status === 'PAID' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {viewingDoc.status}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setViewingDoc(null)}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-slate-900 hover:bg-slate-800 text-white cursor-pointer shadow-xs transition"
              >
                Close Viewer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
