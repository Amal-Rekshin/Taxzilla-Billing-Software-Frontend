import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, ChevronLeft, ChevronRight, RefreshCw, XCircle } from 'lucide-react';
import { useState } from 'react';
import api from '../../services/api';

export default function LoginHistoryTable({ failedOnly = false }) {
  const [page, setPage] = useState(0);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['security', failedOnly ? 'failedLogins' : 'loginHistory', page],
    queryFn: () =>
      failedOnly
        ? api.security.failedLogins({ page, size: 25 })
        : api.security.loginHistory({ page, size: 25 }),
  });

  const rows = data?.content || [];
  const totalPages = data?.totalPages || 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col flex-1 min-h-0 overflow-hidden">
      <div className="p-3.5 border-b border-slate-200 flex items-center justify-between">
        <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider">
          {failedOnly ? 'Failed Login Attempts' : 'Login History'}
        </h3>
        <button
          type="button"
          onClick={() => refetch()}
          aria-label="Refresh login history"
          className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      <div className="overflow-auto flex-1">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] font-bold border-b border-slate-200 sticky top-0">
            <tr>
              <th className="py-3 px-4">Time</th>
              <th className="py-3 px-4">Email</th>
              <th className="py-3 px-4">Outcome</th>
              <th className="py-3 px-4">IP Address</th>
              <th className="py-3 px-4">Failure Reason</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr><td colSpan={5} className="py-10 text-center text-slate-400">Loading login history...</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={5} className="py-10 text-center text-slate-400">No login records found.</td></tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                    {row.createdAt ? new Date(row.createdAt).toLocaleString() : '—'}
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-900">{row.email || '—'}</td>
                  <td className="py-3 px-4">
                    {row.success ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3" /> SUCCESS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full text-[10px] font-bold">
                        <XCircle className="w-3 h-3" /> FAILED
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-[11px] text-slate-600">{row.ip || '—'}</td>
                  <td className="py-3 px-4 text-slate-600">{row.failureReason || '—'}</td>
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

