import { Activity, AlertTriangle, CheckCircle, Clock, Network, RefreshCw } from 'lucide-react';

/**
 * Top Telemetry KPI Cards bound to GET /api/dev/api-explorer/stats (D3).
 * Supports Real / Demo / All scoping.
 */
export default function ApiExplorerStatsCards({
  stats,
  isLoading,
  isError,
  onRetry,
  scope = 'REAL',
  onScopeChange,
  isDark = true,
}) {
  const totalEndpoints = stats?.totalEndpoints ?? 0;
  const totalRequests = stats?.totalRequests ?? 0;
  const successful = stats?.successfulRequests ?? 0;
  const failed = stats?.failedRequests ?? 0;
  const avgDuration = stats?.avgResponseTimeMs != null ? Number(stats.avgResponseTimeMs).toFixed(1) : '0.0';

  const successRate = totalRequests > 0 ? ((successful / totalRequests) * 100).toFixed(1) : '100.0';

  return (
    <div className="space-y-3">
      {/* Scope Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>Metrics Scope:</span>
          <div className={`inline-flex rounded-xl p-1 text-xs ${
            isDark ? 'bg-slate-900 border border-slate-800' : 'bg-white border border-slate-200 shadow-xs'
          }`}>
            {['REAL', 'DEMO', 'ALL'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => onScopeChange?.(s)}
                className={`px-3 py-1 rounded-lg font-bold transition ${
                  scope === s
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : isDark
                    ? 'text-slate-400 hover:text-slate-200'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {s === 'REAL' ? 'Real Traffic' : s === 'DEMO' ? 'Demo Mode' : 'All Requests'}
              </button>
            ))}
          </div>
        </div>

        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            disabled={isLoading}
            className={`self-start sm:self-auto px-2.5 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition disabled:opacity-50 ${
              isDark
                ? 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-300'
                : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700 shadow-xs'
            }`}
          >
            <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin text-emerald-500' : ''}`} />
            Refresh Telemetry
          </button>
        )}
      </div>

      {/* Error Banner */}
      {isError && (
        <div className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
          isDark ? 'bg-rose-950/60 border-rose-800 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-700'
        }`}>
          <div className="flex items-center gap-2">
            <AlertTriangle className={`w-4 h-4 shrink-0 ${isDark ? 'text-rose-400' : 'text-rose-600'}`} />
            <span>Failed to load API Explorer metrics.</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className={`font-bold underline ${isDark ? 'hover:text-white' : 'hover:text-rose-900'}`}
          >
            Retry
          </button>
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Card 1: Total Endpoints */}
        <div className={`rounded-2xl border p-4 transition ${
          isDark
            ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
            : 'bg-white border-slate-200 hover:border-slate-300 shadow-xs'
        }`}>
          <div className="flex items-center justify-between text-xs font-bold text-slate-400">
            <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Available Endpoints</span>
            <Network className="w-4 h-4 text-emerald-500" />
          </div>
          <div className={`mt-2 text-2xl font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {isLoading ? <div className={`h-7 w-16 rounded animate-pulse ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} /> : totalEndpoints}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Live Spring controllers indexed</p>
        </div>

        {/* Card 2: Total Requests */}
        <div className={`rounded-2xl border p-4 transition ${
          isDark
            ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
            : 'bg-white border-slate-200 hover:border-slate-300 shadow-xs'
        }`}>
          <div className="flex items-center justify-between text-xs font-bold text-slate-400">
            <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Requests Executed</span>
            <Activity className="w-4 h-4 text-cyan-400" />
          </div>
          <div className={`mt-2 text-2xl font-black ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {isLoading ? <div className={`h-7 w-20 rounded animate-pulse ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} /> : totalRequests}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {scope === 'DEMO' ? 'In-memory simulated calls' : 'Organization gateway traffic'}
          </p>
        </div>

        {/* Card 3: Success Rate */}
        <div className={`rounded-2xl border p-4 transition ${
          isDark
            ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
            : 'bg-white border-slate-200 hover:border-slate-300 shadow-xs'
        }`}>
          <div className="flex items-center justify-between text-xs font-bold text-slate-400">
            <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Success Rate</span>
            <CheckCircle className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-500 flex items-baseline gap-1.5">
            {isLoading ? (
              <div className={`h-7 w-20 rounded animate-pulse ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
            ) : (
              <>
                <span>{successRate}%</span>
                <span className={`text-xs font-normal ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  ({successful} OK / {failed} Fail)
                </span>
              </>
            )}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">HTTP status &lt; 400 responses</p>
        </div>

        {/* Card 4: Average Latency */}
        <div className={`rounded-2xl border p-4 transition ${
          isDark
            ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
            : 'bg-white border-slate-200 hover:border-slate-300 shadow-xs'
        }`}>
          <div className="flex items-center justify-between text-xs font-bold text-slate-400">
            <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>Avg Response Time</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <div className={`mt-2 text-2xl font-black flex items-baseline gap-1 ${isDark ? 'text-white' : 'text-slate-900'}`}>
            {isLoading ? (
              <div className={`h-7 w-20 rounded animate-pulse ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
            ) : (
              <>
                <span>{avgDuration}</span>
                <span className={`text-xs font-normal ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>ms</span>
              </>
            )}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Gateway-to-upstream latency</p>
        </div>
      </div>
    </div>
  );
}
