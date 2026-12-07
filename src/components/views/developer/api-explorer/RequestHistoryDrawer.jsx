import {
  Clock,
  Eye,
  RefreshCw,
  RotateCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';

export default function RequestHistoryDrawer({
  historyItems = [],
  isLoading = false,
  onInspect,
  onRerun,
  onClearHistory,
  isClearing = false,
  onRefresh,
  isDark = true,
}) {
  const [filterEnv, setFilterEnv] = useState('ALL');
  const [search, setSearch] = useState('');

  const filteredItems = historyItems.filter((item) => {
    if (filterEnv !== 'ALL') {
      const matchEnv = item.environmentType === filterEnv || (filterEnv === 'DEMO' && item.isDemo);
      if (!matchEnv) return false;
    }
    if (search.trim()) {
      const s = search.trim().toLowerCase();
      return (
        item.path?.toLowerCase().includes(s) ||
        item.method?.toLowerCase().includes(s) ||
        String(item.responseStatus || '').includes(s)
      );
    }
    return true;
  });

  const getStatusBadge = (s) => {
    if (!s) return isDark ? 'bg-slate-800 text-slate-400 border-slate-700' : 'bg-slate-100 text-slate-600 border-slate-200';
    if (s >= 200 && s < 300) return isDark ? 'bg-emerald-950 text-emerald-400 border-emerald-600/30' : 'bg-emerald-50 text-emerald-800 border-emerald-300 font-bold';
    if (s >= 400 && s < 500) return isDark ? 'bg-amber-950 text-amber-400 border-amber-600/30' : 'bg-amber-50 text-amber-800 border-amber-300 font-bold';
    return isDark ? 'bg-rose-950 text-rose-400 border-rose-600/30' : 'bg-rose-50 text-rose-800 border-rose-300 font-bold';
  };

  return (
    <div className={`rounded-2xl border p-4 space-y-4 text-xs ${
      isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-white border-slate-200 text-slate-700 shadow-xs'
    }`}>
      {/* Header & Actions */}
      <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b ${
        isDark ? 'border-slate-800' : 'border-slate-200'
      }`}>
        <div>
          <h2 className={`text-sm font-bold flex items-center gap-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
            <Clock className="w-4 h-4 text-emerald-500" />
            Request Execution History
            <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full ${
              isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'
            }`}>
              {filteredItems.length} records
            </span>
          </h2>
          <p className={`text-[11px] mt-0.5 flex items-center gap-1 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            Immutable request telemetry. Sensitive headers and credentials are deep-redacted.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className={`p-1.5 rounded-lg transition ${
                isDark ? 'bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900'
              }`}
              title="Refresh History"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          )}

          {onClearHistory && (
            <button
              type="button"
              disabled={isClearing || historyItems.length === 0}
              onClick={onClearHistory}
              className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50 ${
                isDark
                  ? 'bg-slate-800 hover:bg-rose-950/80 hover:text-rose-300 hover:border-rose-600/40 border-slate-700 text-slate-300'
                  : 'bg-white hover:bg-rose-50 hover:text-rose-600 hover:border-rose-300 border-slate-200 text-slate-700 shadow-xs'
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear History</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search path, status, or method..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`w-full pl-8 pr-3 py-1.5 rounded-xl border text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
              isDark
                ? 'bg-slate-950 border-slate-800 text-white placeholder-slate-600'
                : 'bg-white border-slate-200 text-slate-900 placeholder-slate-400 focus:border-emerald-500'
            }`}
          />
        </div>

        <div className={`flex rounded-xl p-0.5 text-[11px] border ${
          isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
        }`}>
          {['ALL', 'LOCAL', 'PRODUCTION', 'DEMO'].map((env) => (
            <button
              key={env}
              type="button"
              onClick={() => setFilterEnv(env)}
              className={`px-2.5 py-1 rounded-lg font-bold transition ${
                filterEnv === env
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {env}
            </button>
          ))}
        </div>
      </div>

      {/* History Items List */}
      <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
        {isLoading && (
          <div className="p-8 text-center text-slate-500 animate-pulse">Loading execution history...</div>
        )}

        {!isLoading && filteredItems.length === 0 && (
          <div className="p-8 text-center text-slate-500">
            No execution history found matching your filters.
          </div>
        )}

        {!isLoading &&
          filteredItems.map((item) => (
            <div
              key={item.id}
              className={`p-3 rounded-xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 group ${
                isDark ? 'bg-slate-950 border-slate-800 hover:border-slate-700' : 'bg-slate-50 border-slate-200 hover:border-slate-300'
              }`}
            >
              {/* Left: Method, Path, Status */}
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span
                  className={`text-[9px] font-black uppercase font-mono px-2 py-0.5 rounded border shrink-0 ${
                    item.method === 'GET'
                      ? isDark ? 'bg-blue-950 text-blue-400 border-blue-600/30' : 'bg-blue-50 text-blue-700 border-blue-200'
                      : item.method === 'POST'
                      ? isDark ? 'bg-emerald-950 text-emerald-400 border-emerald-600/30' : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : item.method === 'PUT'
                      ? isDark ? 'bg-amber-950 text-amber-400 border-amber-600/30' : 'bg-amber-50 text-amber-700 border-amber-200'
                      : item.method === 'DELETE'
                      ? isDark ? 'bg-rose-950 text-rose-400 border-rose-600/30' : 'bg-rose-50 text-rose-700 border-rose-200'
                      : isDark ? 'bg-purple-950 text-purple-400 border-purple-600/30' : 'bg-purple-50 text-purple-700 border-purple-200'
                  }`}
                >
                  {item.method}
                </span>

                <div className="min-w-0 flex-1">
                  <div className={`font-mono text-xs truncate select-all ${isDark ? 'text-white' : 'text-slate-900 font-bold'}`}>{item.path}</div>
                  <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5">
                    <span>{item.createdAt ? new Date(item.createdAt).toLocaleTimeString() : ''}</span>
                    <span>•</span>
                    <span>{item.durationMs ?? 0} ms</span>
                    <span>•</span>
                    <span className={`font-semibold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                      {item.environmentName || item.environmentType}
                    </span>
                    {(item.isDemo ?? item.demo) && (
                      <span className="px-1.5 py-0.2 rounded bg-amber-950 text-amber-400 border border-amber-600/30 font-bold">
                        DEMO
                      </span>
                    )}
                    {(item.isProduction ?? item.production) && (
                      <span className="px-1.5 py-0.2 rounded bg-rose-950 text-rose-400 border border-rose-600/30 font-bold">
                        PROD
                      </span>
                    )}
                  </div>
                </div>

                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border shrink-0 ${getStatusBadge(
                    item.responseStatus
                  )}`}
                >
                  {item.responseStatus ?? 'ERR'}
                </span>
              </div>

              {/* Right: Actions */}
              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => onInspect?.(item)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition ${
                    isDark
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-xs'
                  }`}
                  title="Load into Request Builder"
                >
                  <Eye className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Inspect</span>
                </button>

                <button
                  type="button"
                  onClick={() => onRerun?.(item)}
                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1 transition ${
                    isDark
                      ? 'bg-emerald-950/80 hover:bg-emerald-900 border-emerald-600/40 text-emerald-200'
                      : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-800 shadow-xs'
                  }`}
                  title="Execute Request Again"
                >
                  <RotateCw className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Re-run</span>
                </button>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
