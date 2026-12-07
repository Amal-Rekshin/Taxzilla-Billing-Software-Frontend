import { KeyRound, Search, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import DataPagination from '../../../common/DataPagination';
import api from '../../../../services/api';
import {
  ErrorNotice,
  formatDate,
  inputClass,
  labelClass,
  RoleBadge,
  ROLE_LABELS,
  secondaryButton,
  Spinner,
  STATUS_FILTERS,
  StatusBadge,
  SummaryCards,
} from './shareUi';

const EMPTY_FILTERS = {
  recipient: '', creator: '', role: '', organizationId: '', firmId: '', status: '',
  createdFrom: '', createdTo: '', expiresFrom: '', expiresTo: '',
};

/**
 * Links list with summary cards. scope="mine": the caller's own links. scope="hierarchy": every link created in the
 * caller's hierarchy (Admin: own + their Users'; Super Admin: own + their Admins' + those Admins' Users'), with
 * creator, role, organisation and firm columns and filters. Filtering and paging run on the server.
 */
export default function ShareLinksList({ scope, onOpen, onCreate, refreshKey }) {
  const monitor = scope === 'hierarchy';
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(25);
  const [data, setData] = useState(null);
  const [summary, setSummary] = useState(null);
  const [options, setOptions] = useState({ creators: [], organizations: [], firms: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const request = useRef(0);

  const load = useCallback(async () => {
    const id = ++request.current;
    setLoading(true);
    setError('');
    try {
      const params = { scope, page: page - 1, size };
      Object.entries(applied).forEach(([k, v]) => { if (v) params[k] = v; });
      const [list, cards] = await Promise.all([api.accountantAccess.listLinks(params), api.accountantAccess.summary(scope)]);
      if (id !== request.current) return;
      setData(list);
      setSummary(cards);
    } catch (e) {
      if (id === request.current) setError(e.message || 'Could not load the links.');
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [scope, page, size, applied]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  useEffect(() => {
    if (!monitor) return;
    api.accountantAccess.filters().then(setOptions).catch(() => {});
  }, [monitor]);

  const set = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }));
  const apply = (e) => {
    e?.preventDefault();
    setPage(1);
    setApplied(filters);
  };
  const reset = () => {
    setFilters(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(1);
  };
  const hasFilters = Object.values(applied).some(Boolean);
  const rows = data?.content || [];

  return (
    <div className="space-y-4">
      <SummaryCards summary={summary} loading={loading && !summary} />

      <form onSubmit={apply} className="bg-white border border-slate-200 rounded-xl p-3 sm:p-4 space-y-3" role="search" aria-label="Filter links">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor={`f-recipient-${scope}`} className={labelClass}>Recipient</label>
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input id={`f-recipient-${scope}`} className={`${inputClass} pl-9`} value={filters.recipient} onChange={set('recipient')} placeholder="Name, email or CA firm" />
            </div>
          </div>
          {monitor && (
            <div>
              <label htmlFor="f-creator" className={labelClass}>Created by</label>
              <input id="f-creator" list="f-creator-options" className={inputClass} value={filters.creator} onChange={set('creator')} placeholder="Name or email" />
              <datalist id="f-creator-options">{options.creators.map((c) => <option key={c.id} value={c.name}>{ROLE_LABELS[c.role] || c.role}</option>)}</datalist>
            </div>
          )}
          {monitor && (
            <div>
              <label htmlFor="f-role" className={labelClass}>Creator role</label>
              <select id="f-role" className={inputClass} value={filters.role} onChange={set('role')}>
                <option value="">All roles</option>
                <option value="SUPER_ADMIN">Super Admin</option>
                <option value="ADMIN">Admin</option>
                <option value="USER">User</option>
              </select>
            </div>
          )}
          <div>
            <label htmlFor={`f-status-${scope}`} className={labelClass}>Status</label>
            <select id={`f-status-${scope}`} className={inputClass} value={filters.status} onChange={set('status')}>
              {STATUS_FILTERS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          {monitor && options.organizations.length > 1 && (
            <div>
              <label htmlFor="f-org" className={labelClass}>Organisation</label>
              <select id="f-org" className={inputClass} value={filters.organizationId} onChange={set('organizationId')}>
                <option value="">All organisations</option>
                {options.organizations.map((o) => <option key={o.id} value={o.id}>{o.name || '—'}</option>)}
              </select>
            </div>
          )}
          {monitor && options.firms.length > 1 && (
            <div>
              <label htmlFor="f-firm" className={labelClass}>Firm</label>
              <select id="f-firm" className={inputClass} value={filters.firmId} onChange={set('firmId')}>
                <option value="">All firms</option>
                {options.firms.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>
          )}
          <div>
            <span className={labelClass}>Created between</span>
            <div className="flex gap-2">
              <input aria-label="Created from" type="date" className={inputClass} value={filters.createdFrom} onChange={set('createdFrom')} />
              <input aria-label="Created to" type="date" className={inputClass} value={filters.createdTo} onChange={set('createdTo')} />
            </div>
          </div>
          <div>
            <span className={labelClass}>Expires between</span>
            <div className="flex gap-2">
              <input aria-label="Expires from" type="date" className={inputClass} value={filters.expiresFrom} onChange={set('expiresFrom')} />
              <input aria-label="Expires to" type="date" className={inputClass} value={filters.expiresTo} onChange={set('expiresTo')} />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 justify-end">
          {hasFilters && <button type="button" onClick={reset} className={secondaryButton}><X className="h-4 w-4" />Clear filters</button>}
          <button type="submit" className={secondaryButton}><Search className="h-4 w-4" />Apply</button>
        </div>
      </form>

      <ErrorNotice message={error} onRetry={load} />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading && !data ? <Spinner label="Loading links…" /> : rows.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">{hasFilters ? 'No links match these filters.' : monitor ? 'No links have been created in your hierarchy yet.' : 'You have not shared any reports yet.'}</p>
            {!hasFilters && onCreate && <button type="button" onClick={onCreate} className={secondaryButton}>Create a sharing link</button>}
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th scope="col" className="text-left font-semibold px-4 py-2.5">Recipient</th>
                    <th scope="col" className="text-left font-semibold px-3 py-2.5">CA firm</th>
                    {monitor && <th scope="col" className="text-left font-semibold px-3 py-2.5">Created by</th>}
                    {monitor && <th scope="col" className="text-left font-semibold px-3 py-2.5">Role</th>}
                    {monitor && <th scope="col" className="text-left font-semibold px-3 py-2.5">Organisation</th>}
                    <th scope="col" className="text-left font-semibold px-3 py-2.5">Firm</th>
                    <th scope="col" className="text-right font-semibold px-3 py-2.5">Reports</th>
                    <th scope="col" className="text-left font-semibold px-3 py-2.5">Created</th>
                    <th scope="col" className="text-left font-semibold px-3 py-2.5">Expires</th>
                    <th scope="col" className="text-right font-semibold px-3 py-2.5">Views</th>
                    <th scope="col" className="text-left font-semibold px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((l) => (
                    <tr key={l.id} onClick={() => onOpen(l.id)} className="hover:bg-slate-50 cursor-pointer">
                      <td className="px-4 py-2.5">
                        <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(l.id); }} className="text-left font-semibold text-slate-900 hover:text-theme-purple cursor-pointer">
                          {l.recipientName}
                        </button>
                        <div className="text-[11px] text-slate-500 flex items-center gap-1">{l.recipientEmail}{l.passcodeProtected && <KeyRound aria-label="Passcode protected" className="h-3 w-3 text-slate-400" />}</div>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700">{l.caFirmName || '—'}</td>
                      {monitor && (
                        <td className="px-3 py-2.5">
                          <div className="text-slate-800">{l.creator?.name}{l.own && <span className="ml-1 text-[11px] text-slate-500">(you)</span>}</div>
                          <div className="text-[11px] text-slate-500">{l.creator?.email}</div>
                        </td>
                      )}
                      {monitor && <td className="px-3 py-2.5"><RoleBadge role={l.creator?.role} /></td>}
                      {monitor && <td className="px-3 py-2.5 text-slate-700">{l.organization?.name || '—'}</td>}
                      <td className="px-3 py-2.5 text-slate-700">{l.firm?.name || '—'}{l.firmCount > 1 && <span className="text-[11px] text-slate-500"> +{l.firmCount - 1} more</span>}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{l.reportCount}</td>
                      <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">{formatDate(l.createdAt)}</td>
                      <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">{formatDate(l.expiresAt)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{l.viewCount}{l.maxViews ? ` / ${l.maxViews}` : ''}</td>
                      <td className="px-4 py-2.5"><StatusBadge status={l.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="md:hidden divide-y divide-slate-100">
              {rows.map((l) => (
                <li key={l.id}>
                  <button type="button" onClick={() => onOpen(l.id)} className="w-full text-left px-4 py-3 space-y-1 cursor-pointer">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 truncate">{l.recipientName}</span>
                      <StatusBadge status={l.status} />
                    </div>
                    <div className="text-xs text-slate-500 truncate">{[l.caFirmName, l.firm?.name].filter(Boolean).join(' · ') || l.recipientEmail}</div>
                    {monitor && <div className="text-xs text-slate-600 flex items-center gap-1.5">{l.creator?.name}<RoleBadge role={l.creator?.role} /></div>}
                    <div className="text-xs text-slate-500">{l.reportCount} reports · {l.viewCount}{l.maxViews ? `/${l.maxViews}` : ''} views · expires {formatDate(l.expiresAt)}</div>
                  </button>
                </li>
              ))}
            </ul>
            <DataPagination
              currentPage={page}
              totalPages={Math.max(1, data?.totalPages || 1)}
              pageSize={size}
              totalItems={data?.totalElements || 0}
              onPageChange={setPage}
              onPageSizeChange={(s) => { setSize(s === 'all' ? 100 : Number(s)); setPage(1); }}
              pageSizeOptions={[10, 25, 50, 100]}
              itemName="links"
              isLoading={loading}
            />
          </>
        )}
      </div>
    </div>
  );
}
