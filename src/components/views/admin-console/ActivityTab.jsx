import { Activity, Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import api from '../../../services/api';

export default function ActivityTab() {
  const [logs, setLogs] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchLogs = useCallback(async (before = null) => {
    setLoading(true);
    try {
      const res = await api.org.auditLogs.list({
        before: before || undefined,
        q: searchTerm.trim() || undefined,
        limit: 50,
      });
      if (res?.content) {
        const filtered = res.content.filter(
          (item) => item.actorType !== 'SUPER_ADMIN' && !item.actingAsSuperAdmin
        );
        if (before) {
          setLogs((prev) => [...prev, ...filtered]);
        } else {
          setLogs(filtered);
        }
        setNextCursor(res.nextCursor);
        setHasMore(res.hasMore || false);
      }
    } catch (err) {
      console.warn('[ActivityTab] Error fetching audit logs:', err);
    } finally {
      setLoading(false);
    }
  }, [searchTerm]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchLogs();
  };

  return (
    <div className="space-y-4">
      {/* Search Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200">
        <div>
          <h2 className="font-bold text-sm text-slate-800 flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#753C8D]" />
            <span>Organization Activity Trail</span>
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Immutable server audit log of user actions and administrative mutations
          </p>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="Search activity..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] w-52 sm:w-64"
            />
          </div>
          <button
            type="submit"
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition"
          >
            Search
          </button>
        </form>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-[11px] font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 && !loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    No activity logs recorded yet.
                  </td>
                </tr>
              ) : (
                logs.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-4 py-3 text-[11px] text-slate-500 whitespace-nowrap font-mono">
                      {item.createdAt ? new Date(item.createdAt).toLocaleString() : 'N/A'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-700">{item.actorEmail || 'System'}</div>
                      <div className="text-[10px] text-slate-400">{item.actorRole}</div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-block px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {item.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-700 max-w-sm truncate">
                      {item.description || '-'}
                    </td>
                    <td className="px-4 py-3 text-[11px] font-mono text-slate-500">
                      {item.targetType ? `${item.targetType} (${item.targetId || ''})` : '-'}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-400">
                      {item.clientIp || '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Keyset Pagination Load More */}
        {hasMore && (
          <div className="p-3 text-center border-t border-slate-100 bg-slate-50">
            <button
              type="button"
              disabled={loading}
              onClick={() => fetchLogs(nextCursor)}
              className="px-4 py-1.5 text-xs font-semibold text-[#753C8D] hover:text-[#5e2f72] hover:bg-[#753C8D]/10 rounded-xl transition disabled:opacity-50 font-bold"
            >
              {loading ? 'Loading...' : 'Load more logs...'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

