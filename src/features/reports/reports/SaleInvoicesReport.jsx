import { AlertTriangle, Building2, CalendarRange } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import api, { authStore } from '../../../services/api';
import { formatDateDisplay } from '../../../utils/dateUtils';
import { formatMoney } from '../../../utils/money';
import partiesStorage from '../../../utils/partiesStorage';
import { useRegisterReportTools, useReportDocumentSource } from '../actions/ReportActionsContext';
import ReportFilterPanel, { ReportDateRangeField, ReportFilterField, ReportSelect } from '../components/ReportFilterPanel';
import { presetRange, validateDateRange } from '../utils/reportPeriod';
import ReportHeader, { ReportContextChip } from '../components/ReportHeader';
import ReportResults from '../components/ReportResults';
import ReportSummaryCards from '../components/ReportSummaryCards';
import useReportTable from '../hooks/useReportTable';
import { exportReportToExcel, safeFileName } from '../utils/reportExport';
import {
  STATUS_OPTIONS,
  applyClientFilters,
  fetchSaleInvoices,
  sortNewestFirst,
  summarize,
  toReportRow,
} from './saleInvoicesData';

const defaultFilters = () => ({
  period: { preset: 'This Month', ...presetRange('This Month') },
  partyId: '',
  status: 'all',
  paymentType: 'all',
  userId: 'all',
});

const STATUS_BADGE = {
  Paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Partial: 'bg-amber-50 text-amber-700 border-amber-200',
  Unpaid: 'bg-slate-100 text-slate-700 border-slate-200',
  Overdue: 'bg-rose-50 text-rose-700 border-rose-200',
  Cancelled: 'bg-slate-50 text-slate-400 border-slate-200 line-through',
  Draft: 'bg-sky-50 text-sky-700 border-sky-200',
  Converted: 'bg-violet-50 text-violet-700 border-violet-200',
};

const StatusBadge = ({ status }) => (
  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${STATUS_BADGE[status] || STATUS_BADGE.Unpaid}`}>
    {status}
  </span>
);

const periodLabel = ({ preset, from, to }) => {
  if (!from && !to) return 'All dates';
  const range = `${from ? formatDateDisplay(from) : '…'} – ${to ? formatDateDisplay(to) : '…'}`;
  return preset && preset !== 'Custom' ? `${preset} (${range})` : range;
};

/**
 * Sale Invoices report — rebuilt on the shared report components.
 * Data and calculations: ./saleInvoicesData.js.
 */
export default function SaleInvoicesReport({ report, headerProps }) {
  const auth = useAuth();
  const activeFirmName = auth?.activeFirm?.name || auth?.activeFirm?.firmName || '';
  const currentUserId = String(auth?.user?.id || authStore.getUser?.()?.id || '');
  const isAdmin = Boolean(auth?.isAdmin || auth?.isSuperAdmin);

  const [draft, setDraft] = useState(defaultFilters);
  const [applied, setApplied] = useState(defaultFilters);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [truncated, setTruncated] = useState(false);
  const [parties, setParties] = useState(() => partiesStorage.getParties() || []);
  const [userNames, setUserNames] = useState({});
  const requestRef = useRef(0);

  const dateError = validateDateRange(draft.period);

  // Server-side filters: period and party. Stale responses (filters changed mid-flight) are dropped.
  const load = useCallback(async (filters) => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const { invoices: list, truncated: cut } = await fetchSaleInvoices({
        from: filters.period.from,
        to: filters.period.to,
        partyId: filters.partyId,
      });
      if (requestId !== requestRef.current) return;
      setInvoices(list);
      setTruncated(cut);
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setInvoices([]);
      setError(
        err?.status === 403
          ? 'You do not have permission to view sale invoices in this firm.'
          : err?.message || 'The server did not respond. Check your connection and try again.'
      );
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(applied);
  }, [applied, load]);

  // Switching the active firm changes the data scope: reload with the same filters (party belongs to the old firm).
  useEffect(() => {
    const onFirmChanged = () => {
      setDraft((d) => ({ ...d, partyId: '' }));
      setApplied((a) => ({ ...a, partyId: '' }));
    };
    window.addEventListener('taxzilla_active_firm_changed', onFirmChanged);
    return () => window.removeEventListener('taxzilla_active_firm_changed', onFirmChanged);
  }, []);

  useEffect(() => partiesStorage.subscribe?.((list) => setParties(list || [])), []);

  // Admins see their Users' invoices too; resolve "created by" names for the user filter (best effort).
  useEffect(() => {
    if (!isAdmin) return undefined;
    let alive = true;
    api.org?.users
      ?.list({ page: 0, size: 100 })
      .then((res) => {
        if (!alive) return;
        const map = {};
        (res?.content || []).forEach((u) => {
          if (u?.id) map[String(u.id)] = u.name || u.email || 'User';
        });
        setUserNames(map);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isAdmin]);

  const allRows = useMemo(() => sortNewestFirst(invoices.map((inv) => toReportRow(inv))), [invoices]);
  const rows = useMemo(() => applyClientFilters(allRows, applied), [allRows, applied]);

  const userLabel = useCallback(
    (id) => {
      if (!id) return 'Unknown';
      if (String(id) === currentUserId) return 'You';
      return userNames[String(id)] || 'Other user';
    },
    [currentUserId, userNames]
  );

  const creatorIds = useMemo(() => Array.from(new Set(allRows.map((r) => r.createdBy).filter(Boolean).map(String))), [allRows]);
  const showUserFilter = isAdmin && creatorIds.length > 1;
  const paymentTypes = useMemo(() => Array.from(new Set(allRows.map((r) => r.paymentType).filter(Boolean))).sort(), [allRows]);

  const columns = useMemo(() => {
    const cols = [
      { key: 'date', label: 'Date', type: 'date', mobile: 'subtitle', minWidth: 100 },
      { key: 'invoiceNo', label: 'Invoice No.', mobile: 'subtitle', minWidth: 110, cellClassName: 'text-slate-900 font-medium' },
      { key: 'partyName', label: 'Party', mobile: 'title', minWidth: 180, cellClassName: 'text-slate-900 font-medium' },
      { key: 'paymentType', label: 'Payment Type', minWidth: 110 },
      { key: 'total', label: 'Amount', type: 'money', mobile: 'amount', minWidth: 120, cellClassName: 'text-slate-900 font-semibold' },
      { key: 'received', label: 'Received', type: 'money', minWidth: 120 },
      { key: 'balance', label: 'Balance', type: 'money', minWidth: 120 },
      { key: 'dueDate', label: 'Due Date', type: 'date', minWidth: 100 },
      { key: 'status', label: 'Status', type: 'status', mobile: 'badge', minWidth: 100, render: (r) => <StatusBadge status={r.status} /> },
    ];
    if (showUserFilter) cols.push({ key: 'createdBy', label: 'Created By', minWidth: 120, value: (r) => userLabel(r.createdBy) });
    return cols;
  }, [showUserFilter, userLabel]);

  const table = useReportTable({
    rows,
    columns,
    searchKeys: ['invoiceNo', 'partyName', 'paymentType', 'status'],
  });

  // Figures cover every row the user is looking at (all pages, after quick search), never only the visible page.
  const figures = useMemo(() => summarize(table.sortedRows), [table.sortedRows]);
  const totals = { total: figures.total, received: figures.received, balance: figures.balance };
  const totalsLabel = figures.cancelledCount > 0 ? 'Total (excl. cancelled)' : 'Total';

  const summaryItems = [
    {
      label: 'Total Sales',
      value: formatMoney(figures.total),
      hint: `${figures.invoiceCount} invoice${figures.invoiceCount === 1 ? '' : 's'}${figures.cancelledCount ? ` · ${figures.cancelledCount} cancelled excluded` : ''}`,
      tone: 'brand',
    },
    { label: 'Received', value: formatMoney(figures.received), tone: 'positive' },
    { label: 'Balance Due', value: formatMoney(figures.balance), tone: figures.balance > 0 ? 'warning' : 'default' },
    {
      label: 'Overdue',
      value: formatMoney(figures.overdueBalance),
      hint: `${figures.overdueCount} invoice${figures.overdueCount === 1 ? '' : 's'} past due date`,
      tone: figures.overdueBalance > 0 ? 'negative' : 'default',
    },
  ];

  const partyOptions = useMemo(
    () => [
      { value: '', label: 'All parties' },
      ...[...parties]
        .filter((p) => p?.id && p?.name)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((p) => ({ value: String(p.id), label: p.name })),
    ],
    [parties]
  );
  const partyName = partyOptions.find((o) => o.value === applied.partyId)?.label;

  const activeCount =
    (applied.period.preset !== 'This Month' ? 1 : 0) +
    (applied.partyId ? 1 : 0) +
    (applied.status !== 'all' ? 1 : 0) +
    (applied.paymentType !== 'all' ? 1 : 0) +
    (applied.userId !== 'all' ? 1 : 0);
  const dirty = JSON.stringify(draft) !== JSON.stringify(applied);

  const generate = () => {
    if (dateError) return;
    // Same filters again = refresh from the server.
    if (!dirty) load(draft);
    else setApplied(draft);
  };
  const clear = () => {
    const d = defaultFilters();
    setDraft(d);
    setApplied(d);
  };

  const exportDoc = () => {
    const meta = [
      ['Firm', activeFirmName || '—'],
      ['Period', periodLabel(applied.period)],
    ];
    if (applied.partyId) meta.push(['Party', partyName || '—']);
    if (applied.status !== 'all') meta.push(['Status', applied.status]);
    if (applied.paymentType !== 'all') meta.push(['Payment type', applied.paymentType]);
    if (applied.userId !== 'all') meta.push(['Created by', userLabel(applied.userId)]);
    if (table.search.trim()) meta.push(['Search', table.search.trim()]);
    if (figures.cancelledCount) meta.push(['Note', 'Cancelled invoices are listed but excluded from totals']);
    return {
      title: report.title,
      fileName: safeFileName(`${report.title} ${applied.period.from || 'start'} to ${applied.period.to || 'today'}`),
      meta,
      summary: summaryItems.map((s) => ({ label: s.label, value: s.value })),
      columns,
      rows: table.sortedRows,
      totals,
    };
  };

  // The report's ⋮ menu (ReportPage) prints and exports these rows: all filtered and sorted rows, not one page.
  useReportDocumentSource(exportDoc);
  useRegisterReportTools({
    onRefresh: () => load(applied),
    onExportExcel: () => exportReportToExcel(exportDoc()),
    excelLabel: 'Download Excel (.xlsx)',
    isLoading: loading,
  });

  const field = (key) => (value) => setDraft((d) => ({ ...d, [key]: value }));

  return (
    <>
      <ReportHeader
        {...headerProps}
        context={
          <>
            <ReportContextChip icon={Building2} title="Reports show the active firm. Switch firms from the firm selector.">
              {activeFirmName || 'Active firm'}
            </ReportContextChip>
            <ReportContextChip icon={CalendarRange}>{periodLabel(applied.period)}</ReportContextChip>
          </>
        }
      />

      <ReportFilterPanel onGenerate={generate} onClear={clear} activeCount={activeCount} dirty={dirty} loading={loading}>
        <ReportDateRangeField idPrefix="sale-report" value={draft.period} onChange={field('period')} error={dateError} />
        <ReportFilterField label="Party" htmlFor="sale-report-party">
          <ReportSelect id="sale-report-party" value={draft.partyId} onChange={field('partyId')} options={partyOptions} />
        </ReportFilterField>
        <ReportFilterField label="Status" htmlFor="sale-report-status">
          <ReportSelect
            id="sale-report-status"
            value={draft.status}
            onChange={field('status')}
            options={[{ value: 'all', label: 'All statuses' }, ...STATUS_OPTIONS.map((s) => ({ value: s, label: s }))]}
          />
        </ReportFilterField>
        <ReportFilterField label="Payment type" htmlFor="sale-report-payment">
          <ReportSelect
            id="sale-report-payment"
            value={draft.paymentType}
            onChange={field('paymentType')}
            options={[{ value: 'all', label: 'All payment types' }, ...paymentTypes.map((p) => ({ value: p, label: p }))]}
          />
        </ReportFilterField>
        {showUserFilter && (
          <ReportFilterField label="Created by" htmlFor="sale-report-user">
            <ReportSelect
              id="sale-report-user"
              value={draft.userId}
              onChange={field('userId')}
              options={[{ value: 'all', label: 'All users' }, ...creatorIds.map((id) => ({ value: id, label: userLabel(id) }))]}
            />
          </ReportFilterField>
        )}
      </ReportFilterPanel>

      {truncated && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-800">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          This period has more invoices than one report can load. Totals cover the first 20,000 invoices only — choose a shorter period.
        </p>
      )}

      <ReportSummaryCards items={summaryItems} loading={loading} />

      <ReportResults
        title="Invoices"
        columns={columns}
        table={table}
        totals={totals}
        totalsLabel={totalsLabel}
        loading={loading}
        error={error}
        onRetry={() => load(applied)}
        emptyTitle="No sale invoices"
        emptyMessage="No sale invoices match these filters. Try another period or clear the filters."
        searchPlaceholder="Search invoice no., party, status"
      />
    </>
  );
}
