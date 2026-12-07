import { History, Loader2, RefreshCw, X } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { fetchSettingsHistory } from '../../../services/settingsApi';

const NAMESPACE_LABELS = {
  app: 'Settings',
  print: 'Print layout',
  thermal: 'Thermal printer',
  pos: 'POS',
  service_reminders: 'Service reminders',
  security: 'Security',
};

const ACTION_LABELS = {
  UPDATED: 'Changed',
  REMOVED: 'Reset to default',
  RESET: 'Reset section to defaults',
  PASSCODE_SET: 'Settings passcode set',
  PASSCODE_CLEARED: 'Settings passcode removed',
};

/** "printCompanyLogo" → "Print company logo"; "global.header.showLogo" → "Global › header › show logo". */
export function humanizeKey(key) {
  if (!key) return '';
  return key
    .split('.')
    .map((part) => part.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase())
    .join(' › ')
    .replace(/^./, (c) => c.toUpperCase());
}

/** Short display of a stored value (summaries for images/large values come from the server). */
export function displayValue(value) {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'On' : 'Off';
  if (typeof value === 'object' && !Array.isArray(value) && value.summary) return value.summary;
  if (Array.isArray(value)) return `${value.length} item${value.length === 1 ? '' : 's'}`;
  if (typeof value === 'object') return 'Updated';
  const s = String(value);
  return s.length > 80 ? `${s.slice(0, 77)}…` : s || '(empty)';
}

const formatWhen = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

/**
 * Who changed which firm setting, from what to what, and when (GET /api/firm-settings/audit-logs).
 * Only the active firm's history is ever returned; the server takes the firm from the verified session.
 */
export default function SettingsHistoryDialog({ open, onClose, firmId }) {
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(0);
  const [last, setLast] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(
    async (nextPage) => {
      setLoading(true);
      setError('');
      try {
        const res = await fetchSettingsHistory({ firmId, page: nextPage, size: 50 });
        const content = Array.isArray(res?.content) ? res.content : [];
        setRows((prev) => (nextPage === 0 ? content : [...prev, ...content]));
        setPage(nextPage);
        setLast(res?.last !== false);
      } catch (err) {
        setError(err?.status === 403 ? 'You do not have access to the settings history.' : err?.message || 'Could not load the history.');
      } finally {
        setLoading(false);
      }
    },
    [firmId]
  );

  useEffect(() => {
    if (open) load(0);
  }, [open, load]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const settingName = (r) => (r.key ? humanizeKey(r.key) : NAMESPACE_LABELS[r.namespace] || r.namespace);
  const changeText = (r) =>
    r.action === 'UPDATED' ? (
      <span>
        <span className="text-slate-400 line-through">{displayValue(r.oldValue)}</span>
        <span className="mx-1 text-slate-400">→</span>
        <span className="font-semibold">{displayValue(r.newValue)}</span>
      </span>
    ) : (
      <span className="font-semibold">{ACTION_LABELS[r.action] || r.action}</span>
    );

  return (
    <div className="fixed inset-0 z-[9999] flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-history-title"
        className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white font-sans shadow-2xl sm:max-h-[80vh] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h2 id="settings-history-title" className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-purple-bg text-theme-purple" aria-hidden="true">
              <History className="h-4 w-4" />
            </span>
            Settings change history
          </h2>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => load(0)} title="Refresh" aria-label="Refresh" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button type="button" onClick={onClose} title="Close" aria-label="Close" className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {error && <p role="alert" className="m-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
          {!error && !loading && rows.length === 0 && (
            <p className="p-8 text-center text-xs text-slate-500">No settings have been changed for this firm yet.</p>
          )}
          {rows.length > 0 && (
            // One table; below 640px each row is shown as a stacked entry (no sideways scrolling on phones).
            <table className="block w-full text-left text-xs sm:table">
              <thead className="sticky top-0 hidden bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 sm:table-header-group">
                <tr>
                  <th className="px-4 py-2 font-semibold">When</th>
                  <th className="px-4 py-2 font-semibold">Who</th>
                  <th className="px-4 py-2 font-semibold">Setting</th>
                  <th className="px-4 py-2 font-semibold">Change</th>
                </tr>
              </thead>
              <tbody className="block divide-y divide-slate-100 sm:table-row-group">
                {rows.map((r) => (
                  <tr key={r.id} className="grid grid-cols-[1fr_auto] gap-x-3 px-4 py-3 align-top sm:table-row sm:p-0">
                    <td className="col-start-2 row-start-1 whitespace-nowrap text-[11px] text-slate-400 sm:px-4 sm:py-2 sm:text-xs sm:text-slate-500">{formatWhen(r.changedAt)}</td>
                    <td className="col-span-2 row-start-3 text-[11px] text-slate-500 sm:px-4 sm:py-2 sm:text-xs sm:text-slate-700">{r.changedByName || 'Unknown user'}</td>
                    <td className="col-start-1 row-start-1 sm:px-4 sm:py-2">
                      <div className="font-semibold text-slate-800">{settingName(r)}</div>
                      <div className="hidden text-[11px] text-slate-400 sm:block">{NAMESPACE_LABELS[r.namespace] || r.namespace}</div>
                    </td>
                    <td className="col-span-2 row-start-2 py-0.5 text-slate-700 sm:px-4 sm:py-2">{changeText(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-5 py-2.5 text-[11px] text-slate-500">
          <span>Newest first. Logos and signatures are shown by size only.</span>
          {!last && (
            <button
              type="button"
              disabled={loading}
              onClick={() => load(page + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
            >
              {loading && <Loader2 className="h-3 w-3 animate-spin" />} Load older
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
