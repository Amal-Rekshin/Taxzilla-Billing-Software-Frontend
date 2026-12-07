import { ChevronDown, ChevronRight, Folder, FolderOpen, Layers, Lock, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

const METHOD_COLORS_DARK = {
  GET: 'bg-blue-950/80 text-blue-400 border-blue-500/30',
  POST: 'bg-emerald-950/80 text-emerald-400 border-emerald-500/30',
  PUT: 'bg-amber-950/80 text-amber-400 border-amber-500/30',
  DELETE: 'bg-rose-950/80 text-rose-400 border-rose-500/30',
  PATCH: 'bg-purple-950/80 text-purple-400 border-purple-500/30',
  HEAD: 'bg-slate-800 text-slate-300 border-slate-700',
  OPTIONS: 'bg-slate-800 text-slate-300 border-slate-700',
};

const METHOD_COLORS_LIGHT = {
  GET: 'bg-blue-50 text-blue-700 border-blue-200',
  POST: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PUT: 'bg-amber-50 text-amber-700 border-amber-200',
  DELETE: 'bg-rose-50 text-rose-700 border-rose-200',
  PATCH: 'bg-purple-50 text-purple-700 border-purple-200',
  HEAD: 'bg-slate-100 text-slate-700 border-slate-200',
  OPTIONS: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function EndpointSidebar({
  categories = [],
  endpoints = [],
  selectedEndpointId,
  onSelectEndpoint,
  isLoading = false,
  isDark = true,
}) {
  const [search, setSearch] = useState('');
  const [collapsedCategories, setCollapsedCategories] = useState({});

  const toggleCategory = (catName) => {
    setCollapsedCategories((prev) => ({
      ...prev,
      [catName]: !prev[catName],
    }));
  };

  // Group endpoints by category and apply search filter
  const groupedEndpoints = useMemo(() => {
    const s = search.trim().toLowerCase();
    const map = new Map();

    // Initialize all known categories
    categories.forEach((cat) => {
      map.set(cat.name, []);
    });

    endpoints.forEach((ep) => {
      const cat = ep.category || 'General';
      if (!map.has(cat)) {
        map.set(cat, []);
      }

      if (!s) {
        map.get(cat).push(ep);
      } else {
        const matchesName = ep.name?.toLowerCase().includes(s);
        const matchesPath = ep.path?.toLowerCase().includes(s);
        const matchesMethod = ep.method?.toLowerCase().includes(s);
        const matchesCat = cat.toLowerCase().includes(s);

        if (matchesName || matchesPath || matchesMethod || matchesCat) {
          map.get(cat).push(ep);
        }
      }
    });

    // Remove empty categories when searching
    if (s) {
      for (const [key, list] of map.entries()) {
        if (list.length === 0) {
          map.delete(key);
        }
      }
    }

    return map;
  }, [categories, endpoints, search]);

  const totalVisibleCount = useMemo(() => {
    let count = 0;
    for (const list of groupedEndpoints.values()) {
      count += list.length;
    }
    return count;
  }, [groupedEndpoints]);

  const methodColors = isDark ? METHOD_COLORS_DARK : METHOD_COLORS_LIGHT;

  return (
    <div className={`flex flex-col h-full rounded-2xl overflow-hidden border ${
      isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
    }`}>
      {/* Search Header */}
      <div className={`p-3 border-b space-y-2 ${
        isDark ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-slate-50/70'
      }`}>
        <div className="flex items-center justify-between text-xs">
          <span className={`font-bold flex items-center gap-1.5 ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
            <Layers className="w-4 h-4 text-emerald-500" /> Endpoint Registry
          </span>
          <span className={`text-[11px] font-mono px-2 py-0.5 rounded-full border ${
            isDark ? 'bg-slate-800 text-slate-400 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200'
          }`}>
            {totalVisibleCount}
          </span>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Filter by name, path or method..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`w-full pl-8 pr-3 py-1.5 rounded-xl border text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
              isDark
                ? 'bg-slate-900 border-slate-800 text-slate-200 placeholder-slate-500'
                : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400 focus:border-emerald-500'
            }`}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className={`absolute right-2.5 top-2 text-[10px] ${isDark ? 'text-slate-400 hover:text-white' : 'text-slate-400 hover:text-slate-700'}`}
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* Category Accordion & Endpoints */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5 text-xs">
        {isLoading && (
          <div className="p-4 text-center text-slate-500 text-xs animate-pulse">
            Loading registry endpoints...
          </div>
        )}

        {!isLoading && groupedEndpoints.size === 0 && (
          <div className="p-4 text-center text-slate-500 text-xs">
            No endpoints matched your filter.
          </div>
        )}

        {!isLoading &&
          Array.from(groupedEndpoints.entries()).map(([catName, eps]) => {
            const isCollapsed = !search && Boolean(collapsedCategories[catName]);
            return (
              <div key={catName} className={`rounded-xl overflow-hidden border ${
                isDark ? 'border-slate-800/60 bg-slate-950/30' : 'border-slate-200 bg-white'
              }`}>
                {/* Category Header */}
                <button
                  type="button"
                  onClick={() => toggleCategory(catName)}
                  className={`w-full px-2.5 py-1.5 flex items-center justify-between text-left transition group cursor-pointer ${
                    isDark ? 'hover:bg-slate-800/60' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isCollapsed ? (
                      <ChevronRight className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-slate-500 group-hover:text-slate-300' : 'text-slate-400 group-hover:text-slate-600'}`} />
                    ) : (
                      <ChevronDown className={`w-3.5 h-3.5 shrink-0 ${isDark ? 'text-slate-500 group-hover:text-slate-300' : 'text-slate-400 group-hover:text-slate-600'}`} />
                    )}
                    {isCollapsed ? (
                      <Folder className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : (
                      <FolderOpen className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    )}
                    <span className={`font-bold truncate text-[11px] ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>{catName}</span>
                  </div>

                  <span className={`text-[10px] font-mono px-1.5 py-0.2 rounded ${
                    isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'
                  }`}>
                    {eps.length}
                  </span>
                </button>

                {/* Endpoints in Category */}
                {!isCollapsed && (
                  <div className={`p-1 space-y-0.5 border-t ${
                    isDark ? 'border-slate-800/40 bg-slate-900/40' : 'border-slate-100 bg-slate-50/60'
                  }`}>
                    {eps.map((ep) => {
                      const isSelected = selectedEndpointId === ep.id;
                      const badgeClass = methodColors[ep.method] || (isDark ? 'bg-slate-800 text-slate-300 border-slate-700' : 'bg-slate-100 text-slate-700 border-slate-200');

                      return (
                        <button
                          key={ep.id}
                          type="button"
                          onClick={() => onSelectEndpoint?.(ep)}
                          className={`w-full px-2 py-1.5 rounded-lg flex items-center justify-between text-left transition cursor-pointer ${
                            isSelected
                              ? isDark
                                ? 'bg-emerald-950/80 border border-emerald-500/40 text-white shadow-xs'
                                : 'bg-emerald-50 border border-emerald-300 text-emerald-950 font-semibold shadow-xs'
                              : isDark
                              ? 'hover:bg-slate-800/70 text-slate-400 hover:text-slate-200'
                              : 'hover:bg-slate-100 text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <span
                              className={`text-[9px] font-black px-1.5 py-0.5 rounded border uppercase shrink-0 font-mono ${badgeClass}`}
                            >
                              {ep.method}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className={`truncate font-medium text-[11px] ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                                {ep.name || ep.path}
                              </div>
                              <div className="truncate font-mono text-[10px] text-slate-500">
                                {ep.path}
                              </div>
                            </div>
                          </div>

                          {ep.authRequired && (
                            <Lock className="w-2.5 h-2.5 text-slate-400 shrink-0 ml-1" title="Auth required" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
      </div>
    </div>
  );
}
