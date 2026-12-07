import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, RefreshCw, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import api from '../../services/api';

const EVENT_TYPES = [
  '',
  'LOCKOUT',
  'NEW_IP',
  'STEP_UP_FAILED',
  'IP_BLOCKED',
  'PERMISSION_DENIED',
  'ROLE_CHANGED',
  'TEMPLATE_CHANGED',
];

export default function SecurityEventsTable() {
  const [type, setType] = useState('');
  const [page, setPage] = useState(0);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['security', 'events', type, page],
    queryFn: () => api.security.events({ type: type || undefined, page, size: 25 }),
  });

  const rows = data?.content || [];
  const totalPages = data?.totalPages || 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="p-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-600" />
          <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">Security Events</h3>
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="security-event-type" className="sr-only">Filter by event type</label>
          <select
            id="security-event-type"
            value={type}
            onChange={(e) => { setType(e.target.value); setPage(0); }}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            {EVENT_TYPES.map((t) => (
              <option key={t || 'ALL'} value={t}>
                {t || 'All Event Types'}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => refetch()}
            aria-label="Refresh security events"
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="overflow-auto flex-1">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 sticky top-0">
            <tr>
              <th className="py-3 px-4">Time</th>
              <th className="py-3 px-4">Event Type</th>
              <th className="py-3 px-4">IP Address</th>
              <th className="py-3 px-4">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={4} className="py-10 text-center text-slate-400">Loading security events...</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={4} className="py-10 text-center text-slate-400">No security events found.</td></tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                    {row.createdAt ? new Date(row.createdAt).toLocaleString() : '—'}
                  </td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                      {row.type}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-600">{row.ip || '—'}</td>
                  <td className="py-3 px-4 text-slate-700">{row.details || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <div className="p-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>Page {page + 1} of {totalPages}</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
              aria-label="Previous page"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="p-1.5 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
              aria-label="Next page"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

