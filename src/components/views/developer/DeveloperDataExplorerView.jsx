import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  Play,
  Save,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
  X
} from 'lucide-react';
import { useState } from 'react';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function DeveloperDataExplorerView() {
  const queryClient = useQueryClient();
  const [sql, setSql] = useState('SELECT id, name, status, org_code, max_firms, max_users, created_at FROM organizations LIMIT 25');
  const [unmask, setUnmask] = useState(false);
  const [reason, setReason] = useState('');
  const [queryName, setQueryName] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [selectedCell, setSelectedCell] = useState(null); // { column, value, rowIndex }
  const [copiedCell, setCopiedCell] = useState(false);
  const [copiedQuery, setCopiedQuery] = useState(false);

  const { data: savedData, isLoading: savedLoading } = useQuery({
    queryKey: ['dev', 'data-explorer', 'saved-queries'],
    queryFn: () => api.dev.dataExplorer.savedQueries(),
  });

  const savedQueries = Array.isArray(savedData) ? savedData : savedData?.items || [];

  const handleRunQuery = async (e) => {
    if (e) e.preventDefault();
    setError(null);
    if (unmask && !reason.trim()) {
      setError('A written reason is required to unmask sensitive fields.');
      return;
    }
    setIsExecuting(true);
    try {
      const res = await api.dev.dataExplorer.query({ sql, unmask, reason: reason.trim() });
      setResult(res);
    } catch (err) {
      setError(err?.message || 'Query execution failed.');
    } finally {
      setIsExecuting(false);
    }
  };

  const handleSaveQuery = async () => {
    if (!queryName.trim() || !sql.trim()) return;
    setError(null);
    try {
      await api.dev.dataExplorer.saveQuery({ name: queryName.trim(), sql });
      setQueryName('');
      queryClient.invalidateQueries({ queryKey: ['dev', 'data-explorer', 'saved-queries'] });
    } catch (err) {
      setError(err?.message || 'Failed to save query.');
    }
  };

  const handleDeleteQuery = async (id) => {
    try {
      await api.dev.dataExplorer.deleteSavedQuery(id);
      queryClient.invalidateQueries({ queryKey: ['dev', 'data-explorer', 'saved-queries'] });
    } catch (err) {
      setError(err?.message || 'Failed to delete saved query.');
    }
  };

  const exportCsv = () => {
    if (!result || !result.rows || result.rows.length === 0) return;
    const cols = result.columns || Object.keys(result.rows[0]);
    const header = cols.join(',');
    const csvRows = result.rows.map((row) =>
      cols
        .map((col) => {
          const val = row[col] === null || row[col] === undefined ? '' : String(row[col]);
          return `"${val.replace(/"/g, '""')}"`;
        })
        .join(',')
    );
    const blob = new Blob([header + '\n' + csvRows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `taxzilla_query_export_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sampleQueries = [
    {
      name: 'Active Orgs (SELECT)',
      sql: 'SELECT id, org_code, name, status, max_firms, max_users, created_at FROM organizations WHERE status = \'ACTIVE\' ORDER BY created_at DESC LIMIT 25',
    },
    {
      name: 'System Users by Role (SELECT)',
      sql: 'SELECT id, email, role, account_type, status, last_login_at, created_at FROM users ORDER BY created_at DESC LIMIT 25',
    },
    {
      name: 'Audit Trail Events (SELECT)',
      sql: 'SELECT id, actor_role, action, target_type, target_id, ip_address, status, occurred_at FROM audit_logs ORDER BY occurred_at DESC LIMIT 25',
    },
    {
      name: 'Delete User by ID (DELETE)',
      sql: 'DELETE FROM users WHERE id = \'3bc2a296-dfba-4524-b97e-31b028804b4f\'',
    },
    {
      name: 'Update Org Status (UPDATE)',
      sql: 'UPDATE organizations SET status = \'ACTIVE\' WHERE org_code = \'ORG_CODE\'',
    },
    {
      name: 'Scheduled Job States',
      sql: 'SELECT job_name, schedule, paused, updated_at FROM job_schedule_states ORDER BY job_name ASC',
    },
  ];

  const columns = result?.columns || [];
  const rows = result?.rows || [];

  return (
    <div className="space-y-6 animate-in fade-in">
      {/* Top Header */}
      <PageSectionHeader
        icon={Database}
        title="Read-Only SQL Data Explorer & Database Action Console"
        badge={<>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-500/30 text-emerald-400">
              All Database Actions Enabled
            </span>
        </>}
        description="Execute any query or database action (SELECT, INSERT, UPDATE, DELETE, DDL). Sensitive fields (phone, GSTIN, bank account) are masked by default."
        tone="dark"
        actions={<>
          {rows.length > 0 && (
            <button
              type="button"
              onClick={exportCsv}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shadow-sm"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" /> Export CSV
            </button>
          )}
        </>}
      />

      {/* Top Telemetry KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Query Engine</span>
            <Database className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="mt-2 text-xl font-black text-white">PostgreSQL Read / Write</div>
          <p className="mt-1 text-[11px] text-slate-500">All database actions enabled</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Result / Affected Rows</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-400">
            {result?.rowCount ?? rows.length}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {result?.type === 'UPDATE' ? 'Rows modified by action' : 'Max limit 500 rows per query'}
          </p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>PII Masking Status</span>
            <ShieldCheck className="w-4 h-4 text-purple-400" />
          </div>
          <div className="mt-2 text-xl font-black text-white">
            {unmask ? 'Audited Unmasked' : 'Masked (Default)'}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Phone, GSTIN, accounts protected</p>
        </div>

        <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 font-bold">
            <span>Saved Queries</span>
            <FileSpreadsheet className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-white">{savedQueries.length}</div>
          <p className="mt-1 text-[11px] text-slate-500">Quick template presets</p>
        </div>
      </div>

      {result?.message && (
        <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            <span className="font-semibold">{result.message}</span>
          </div>
          <span className="text-[10px] uppercase font-bold text-emerald-400 bg-emerald-950 px-2 py-0.5 rounded border border-emerald-500/30">
            Database Action Success
          </span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
          <button type="button" onClick={() => setError(null)} className="text-rose-300 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Grid: SQL Editor (Left) & Saved Queries (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-3 space-y-4">
          <form onSubmit={handleRunQuery} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
                <Terminal className="w-4 h-4 text-indigo-400" /> SQL Query & Action Editor
              </span>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500">Templates:</span>
                {sampleQueries.map((sq) => (
                  <button
                    key={sq.name}
                    type="button"
                    onClick={() => setSql(sq.sql)}
                    className="px-2 py-0.5 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-medium text-slate-300 cursor-pointer transition"
                  >
                    {sq.name}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={5}
              value={sql}
              onChange={(e) => setSql(e.target.value)}
              className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-800 font-mono text-xs text-emerald-300 placeholder-slate-600 focus:outline-none focus:border-indigo-500 leading-relaxed"
              placeholder="Enter any SQL command: SELECT * FROM table... or DELETE FROM table WHERE... or UPDATE table SET..."
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-800">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={unmask}
                    onChange={(e) => setUnmask(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-950 text-indigo-600 focus:ring-0"
                  />
                  Unmask PII (Audited)
                </label>
                {unmask && (
                  <input
                    type="text"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Written reason for unmasking..."
                    className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                    required
                  />
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={queryName}
                  onChange={(e) => setQueryName(e.target.value)}
                  placeholder="Save as template name..."
                  className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={handleSaveQuery}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
                >
                  <Save className="w-3.5 h-3.5 text-indigo-400" /> Save
                </button>
                <button
                  type="submit"
                  disabled={isExecuting}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shadow-lg disabled:opacity-50"
                >
                  <Play className={`w-3.5 h-3.5 ${isExecuting ? 'animate-spin' : ''}`} />
                  {isExecuting ? 'Executing...' : 'Run Query / Action'}
                </button>
              </div>
            </div>
          </form>

          {/* Results Table */}
          {result && (
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
              <div className="px-4 py-3 border-b border-slate-800 text-xs text-slate-400 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-indigo-400" />
                  <span className="font-bold text-white">
                    {result.rowCount ?? rows.length} row(s) returned {result.truncated ? '(truncated at 500)' : ''}
                  </span>
                  <span className="text-[11px] text-slate-500 ml-1">
                    (Click any cell to inspect full unmasked content)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                      result.masked
                        ? 'bg-slate-800 text-slate-300 border-slate-700'
                        : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                    }`}
                  >
                    {result.masked ? 'Masked' : 'Unmasked (Audited)'}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto max-h-[500px]">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px] tracking-wider sticky top-0 z-10 border-b border-slate-800">
                    <tr>
                      {columns.map((col) => (
                        <th key={col} className="px-4 py-2.5 font-bold whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={columns.length || 1} className="p-8 text-center text-slate-500">
                          Query returned 0 rows.
                        </td>
                      </tr>
                    ) : (
                      rows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-800/60 transition cursor-pointer">
                          {columns.map((col) => {
                            const val = row[col];
                            return (
                              <td
                                key={col}
                                onClick={() => setSelectedCell({ column: col, value: val, rowIndex: idx })}
                                className="px-4 py-2 text-slate-300 font-mono text-[11px] max-w-xs truncate hover:text-white transition"
                                title="Click to inspect"
                              >
                                {val === null || val === undefined ? (
                                  <span className="text-slate-600 italic">NULL</span>
                                ) : (
                                  String(val)
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Saved Queries */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-4 shadow-xl">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <FileSpreadsheet className="w-3.5 h-3.5 text-indigo-400" />
              Saved Templates
            </h2>
            <span className="text-[11px] text-slate-500">{savedQueries.length} templates</span>
          </div>

          {savedQueries.length === 0 ? (
            <div className="text-xs text-slate-500 py-6 text-center">
              No custom saved queries yet. Type a query and click Save above.
            </div>
          ) : (
            <ul className="space-y-2 max-h-[500px] overflow-y-auto">
              {savedQueries.map((sq) => (
                <li
                  key={sq.id}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800/80 hover:border-slate-700 transition flex items-center justify-between gap-2"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSql(sq.sqlText || sq.sql || '');
                      handleRunQuery();
                    }}
                    className="text-left text-xs font-bold text-white hover:text-indigo-300 truncate cursor-pointer flex-1"
                  >
                    {sq.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteQuery(sq.id)}
                    className="p-1 rounded text-slate-500 hover:text-rose-400 cursor-pointer transition"
                    aria-label={`Delete ${sq.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Selected Cell Detail Modal */}
      {selectedCell && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Cell Value Inspector"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in"
          onClick={() => setSelectedCell(null)}
        >
          <div
            className="w-full max-w-lg bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl p-6 text-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">Field Value Inspector</h3>
                <span className="text-xs font-mono text-indigo-400 mt-0.5 block">
                  Column: {selectedCell.column} (Row #{selectedCell.rowIndex + 1})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">Raw Value</span>
              <pre className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-emerald-300 overflow-x-auto max-h-60 select-all leading-relaxed whitespace-pre-wrap break-all">
                {selectedCell.value === null || selectedCell.value === undefined
                  ? 'NULL'
                  : typeof selectedCell.value === 'object'
                  ? JSON.stringify(selectedCell.value, null, 2)
                  : String(selectedCell.value)}
              </pre>
            </div>

            <div className="flex justify-between items-center pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(String(selectedCell.value));
                  setCopiedCell(true);
                  setTimeout(() => setCopiedCell(false), 2000);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition shadow-sm"
              >
                {copiedCell ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCell ? 'Copied' : 'Copy Value'}
              </button>
              <button
                type="button"
                onClick={() => setSelectedCell(null)}
                className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer transition"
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
