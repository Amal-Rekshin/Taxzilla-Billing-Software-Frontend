import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Clock, LifeBuoy, Paperclip, Plus, RefreshCw, Search, X } from 'lucide-react';
import api from '../../services/api';
import SupportTicketDetail from './SupportTicketDetail';
import {
  LEVEL_LABEL, PANEL_TABS, PANEL_TITLE, PRIORITIES, PRIORITY_META, ROLE_LABEL, STATUS_META, errorText, fmtDateTime,
} from './supportMeta';

const PAGE_SIZE = 20;

function Badge({ meta, value }) {
  const m = meta[value] || { label: value || '—', badge: 'bg-slate-100 text-slate-600 border-slate-200' };
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${m.badge}`}>{m.label}</span>;
}

/** Raise a request. The server picks the first handler from the org hierarchy; nothing here chooses a recipient. */
function CreateRequestModal({ onClose, onCreated }) {
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({ category: '', subject: '', description: '', priority: 'MEDIUM' });
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    api.supportDesk.categories()
      .then((list) => {
        if (!alive) return;
        setCategories(list || []);
        setForm((f) => ({ ...f, category: f.category || list?.[0]?.code || '' }));
      })
      .catch((err) => alive && setError(errorText(err, 'Could not load categories.')));
    return () => { alive = false; };
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const created = await api.supportDesk.create({ ...form, subject: form.subject.trim(), description: form.description.trim(), files });
      onCreated(created);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const valid = form.category && form.subject.trim().length >= 3 && form.description.trim().length >= 5;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="New support request">
      <form onSubmit={submit} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">New support request</h3>
          <button type="button" onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Close"><X size={16} /></button>
        </div>
        <p className="mb-4 text-xs text-slate-500">Your request goes to the person who manages your account first and moves up the support chain if it needs to. You can follow every step here.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-600">Category *
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
              {categories.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-slate-600">Priority
            <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm">
              {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}
            </select>
          </label>
        </div>
        <label className="mt-3 block text-xs font-medium text-slate-600">Subject *
          <input value={form.subject} maxLength={255} onChange={(e) => setForm({ ...form, subject: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm" placeholder="Short summary" />
        </label>
        <label className="mt-3 block text-xs font-medium text-slate-600">Description *
          <textarea value={form.description} maxLength={20000} rows={6} onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm" placeholder="What happened, what you expected, and steps to reproduce" />
        </label>
        <label className="mt-3 inline-flex cursor-pointer items-center gap-1 text-xs text-slate-600">
          <Paperclip size={13} />{files.length ? `${files.length} file(s) attached` : 'Attach screenshots or files (up to 5)'}
          <input type="file" multiple className="hidden" accept="image/*,.pdf,.txt,.csv,.xlsx,.xls,.doc,.docx,.log"
            onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 5))} />
        </label>
        {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700" role="alert">{error}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">Cancel</button>
          <button type="submit" disabled={busy || !valid}
            className="rounded-lg bg-[#753C8D] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#62307a] disabled:opacity-50">
            {busy ? 'Submitting…' : 'Submit request'}
          </button>
        </div>
      </form>
    </div>
  );
}

/**
 * The support desk for one role. `panel`: 'requester' | 'admin' | 'super-admin' | 'owner' | 'developer'.
 * The list is scoped by the server for the caller's role; the 'mine' tab lists the caller's own raised requests.
 * `?ticket=<id>` (used by notification links) opens that request.
 */
export default function SupportCenter({ panel = 'requester', embedded = false, canRaise = true, legacyHref }) {
  const tabs = PANEL_TABS[panel] || PANEL_TABS.requester;
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState(tabs[0].id);
  const [filters, setFilters] = useState({ q: '', status: '', priority: '', overdue: false });
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState({ content: [], totalElements: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const selected = searchParams.get('ticket');

  const params = useMemo(() => ({
    tab: tab === 'mine' ? undefined : tab,
    status: filters.status,
    priority: filters.priority,
    overdue: filters.overdue || undefined,
    q: query,
    page,
    size: PAGE_SIZE,
  }), [panel, tab, filters.status, filters.priority, filters.overdue, query, page]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = panel === 'requester' || tab === 'mine'
        ? await api.supportDesk.my(params)
        : await api.supportDesk.queue(panel, params);
      setData(res || { content: [], totalElements: 0, totalPages: 0 });
    } catch (err) {
      setError(errorText(err, 'Could not load support requests.'));
    } finally {
      setLoading(false);
    }
  }, [panel, tab, params]);

  useEffect(() => { load(); }, [load]);

  // Debounced search box -> query
  useEffect(() => {
    const t = setTimeout(() => { setQuery(filters.q.trim()); setPage(0); }, 350);
    return () => clearTimeout(t);
  }, [filters.q]);

  const open = (id) => {
    const next = new URLSearchParams(searchParams);
    if (id) next.set('ticket', id); else next.delete('ticket');
    setSearchParams(next, { replace: !id });
  };

  const rows = data.content || [];

  return (
    <div className={embedded ? '' : 'p-4 sm:p-6'}>
      {!embedded && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <LifeBuoy className="text-[#753C8D]" size={22} />
            <div>
              <h1 className="text-xl font-semibold text-slate-900">{PANEL_TITLE[panel]}</h1>
              <p className="text-xs text-slate-500">
                {panel === 'requester' ? 'Raise a request and follow it until it is resolved.' : 'Requests routed to you through the support hierarchy.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {legacyHref && (
              <Link to={legacyHref} className="text-xs text-slate-500 underline hover:text-[#753C8D]">Suspension appeals (classic helpdesk)</Link>
            )}
            <button type="button" onClick={load} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-50" aria-label="Refresh">
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />Refresh
            </button>
            {canRaise && panel !== 'developer' && (
              <button type="button" onClick={() => setCreating(true)} className="inline-flex items-center gap-1 rounded-lg bg-[#753C8D] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#62307a]">
                <Plus size={14} />{panel === 'requester' ? 'New request' : 'Raise to my manager'}
              </button>
            )}
          </div>
        </div>
      )}

      <div className="mb-3 flex gap-1 overflow-x-auto border-b border-slate-200">
        {tabs.map((t) => (
          <button key={t.id} type="button" onClick={() => { setTab(t.id); setPage(0); }}
            className={`whitespace-nowrap px-3 py-2 text-sm ${tab === t.id ? 'border-b-2 border-[#753C8D] font-medium text-[#753C8D]' : 'text-slate-500 hover:text-slate-700'}`}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search size={14} className="absolute left-2 top-2.5 text-slate-400" />
          <input value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })} placeholder="Search number or subject"
            className="w-full rounded-lg border border-slate-300 py-1.5 pl-7 pr-2 text-sm" />
        </div>
        <select value={filters.status} onChange={(e) => { setFilters({ ...filters, status: e.target.value }); setPage(0); }}
          className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" aria-label="Status filter">
          <option value="">All statuses</option>
          {Object.entries(STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <select value={filters.priority} onChange={(e) => { setFilters({ ...filters, priority: e.target.value }); setPage(0); }}
          className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" aria-label="Priority filter">
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_META[p].label}</option>)}
        </select>
        {panel !== 'requester' && (
          <label className="inline-flex items-center gap-1 text-sm text-slate-600">
            <input type="checkbox" checked={filters.overdue} onChange={(e) => { setFilters({ ...filters, overdue: e.target.checked }); setPage(0); }} />
            Overdue only
          </label>
        )}
      </div>

      {error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading && rows.length === 0 ? (
          <div className="flex items-center justify-center p-10 text-sm text-slate-500"><RefreshCw size={16} className="mr-2 animate-spin" />Loading…</div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No requests here.</div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => open(r.id)}
                  className={`flex w-full flex-col gap-1 px-4 py-3 text-left hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between ${selected === r.id ? 'bg-purple-50/60' : ''}`}>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-700">{r.ticketNumber}</span>
                      <Badge meta={STATUS_META} value={r.status} />
                      <Badge meta={PRIORITY_META} value={r.priority} />
                      {r.overdue && <span className="inline-flex items-center gap-0.5 text-rose-600"><Clock size={11} />Overdue</span>}
                      {r.fallbackRouted && panel !== 'requester' && <span className="inline-flex items-center gap-0.5 text-amber-600"><AlertTriangle size={11} />Fallback</span>}
                      {r.unread > 0 && <span className="rounded-full bg-[#753C8D] px-1.5 text-[10px] font-semibold text-white">{r.unread} new</span>}
                    </div>
                    <p className="mt-0.5 truncate text-sm font-medium text-slate-900">{r.subject}</p>
                    <p className="truncate text-xs text-slate-500">
                      {r.categoryLabel}
                      {panel !== 'requester' && <> · {r.requesterName} ({ROLE_LABEL[r.requesterRole] || r.requesterRole})</>}
                      {panel === 'developer' && r.organizationName && <> · {r.organizationName}</>}
                    </p>
                  </div>
                  <div className="shrink-0 text-left text-xs text-slate-500 sm:text-right">
                    <p>With <b className="text-slate-700">{LEVEL_LABEL[r.escalationLevel] || '—'}</b>{r.assigneeName ? ` · ${r.assigneeName}` : ''}</p>
                    <p>{fmtDateTime(r.lastActivityAt || r.updatedAt || r.createdAt)}</p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {data.totalPages > 1 && (
        <div className="mt-3 flex items-center justify-between text-sm text-slate-600">
          <span>{data.totalElements} requests</span>
          <div className="flex gap-2">
            <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)} className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40">Previous</button>
            <span className="px-1 py-1">Page {page + 1} of {data.totalPages}</span>
            <button type="button" disabled={page + 1 >= data.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40">Next</button>
          </div>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onClick={() => open(null)} role="presentation">
          <div className="h-full w-full max-w-3xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Support request">
            <SupportTicketDetail key={selected} id={selected} panel={tab === 'mine' ? 'requester' : panel} onClose={() => open(null)} onChanged={load} />
          </div>
        </div>
      )}

      {creating && (
        <CreateRequestModal
          onClose={() => setCreating(false)}
          onCreated={(created) => {
            setCreating(false);
            if (panel !== 'requester') setTab('mine');
            load();
            const id = created?.request?.id;
            if (id) open(id);
          }}
        />
      )}
    </div>
  );
}
