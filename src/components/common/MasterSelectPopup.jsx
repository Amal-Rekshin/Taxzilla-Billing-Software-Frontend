import { Loader2, Plus, Search, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import settingsStorage from '../../utils/settingsStorage';
import { createPortal } from 'react-dom';
import { backendItemToCatalogItem } from '../../data/catalogItems';
import api, { authStore } from '../../services/api';
import itemsStorage, { mapBackendItemToFrontend } from '../../utils/itemsStorage';
import partiesStorage, { mapBackendPartyToFrontend } from '../../utils/partiesStorage';

/**
 * Double-click selection popup for master records (customers, suppliers, products).
 *
 * Records are always loaded from the backend for the active firm (the API sends X-Business-Id and the server
 * scopes every query to it), page by page. A response that started under another firm is discarded, and the
 * popup closes when the active firm changes.
 */

export const PAGE_SIZE = 25;
const SEARCH_DELAY_MS = 250;

const money = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return '—';
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
const text = (v) => (v === undefined || v === null || v === '' || v === '-' ? '—' : String(v));
const pageContent = (res) => (Array.isArray(res) ? res : res?.content || []);
const hasMorePages = (res, page, got) => {
  if (Array.isArray(res)) return false;
  if (typeof res?.last === 'boolean') return !res.last;
  if (typeof res?.totalPages === 'number') return page + 1 < res.totalPages;
  return got >= PAGE_SIZE;
};

// ─── Data sources ────────────────────────────────────────────────────────────

/** One page of customers or suppliers of the active firm, in the shape the invoice forms use. */
export async function fetchPartyPage({ partyType, search, page }) {
  const res = await api.parties.list({ type: partyType, search: search || undefined, page, size: PAGE_SIZE });
  const rows = pageContent(res).map(mapBackendPartyToFrontend).filter(Boolean);
  return { rows, hasMore: hasMorePages(res, page, rows.length) };
}

/** One page of products/services of the active firm, in the catalog shape the item rows use. */
export async function fetchItemPage({ search, page, godown }) {
  const res = await api.items.list({ search: search || undefined, page, size: PAGE_SIZE });
  const raw = pageContent(res);
  const rows = raw.map((r) => {
    const itm = backendItemToCatalogItem(r, godown);
    return itm ? { ...itm, __front: mapBackendItemToFrontend(r) } : null;
  }).filter(Boolean);
  return { rows, hasMore: hasMorePages(res, page, rows.length) };
}

// ─── Column definitions ──────────────────────────────────────────────────────

const balanceCell = (p) => {
  const n = Number(p.currentBalance ?? p.balance ?? 0);
  if (!n) return <span className="text-slate-500">{money(0)}</span>;
  return (
    <span className={n > 0 ? 'text-emerald-700' : 'text-rose-600'}>
      {money(Math.abs(n))} {n > 0 ? 'Receivable' : 'Payable'}
    </span>
  );
};

export const PARTY_COLUMNS = [
  { key: 'name', label: 'Name', render: (p) => <span className="font-semibold text-slate-800">{p.name}</span> },
  { key: 'phone', label: 'Phone', render: (p) => text(p.phone) },
  { key: 'email', label: 'Email', render: (p) => text(p.email) },
  { key: 'gstin', label: 'GSTIN', render: (p) => text(p.gstin) },
  { key: 'billingAddress', label: 'Billing Address', render: (p) => text(p.billingAddress), wide: true },
  { key: 'shippingAddress', label: 'Shipping Address', render: (p) => text(p.shippingAddress), wide: true },
  { key: 'state', label: 'State', render: (p) => (p.stateCode ? `${text(p.state)} (${p.stateCode})` : text(p.state)) },
  { key: 'balance', label: 'Balance', render: balanceCell, align: 'right' },
];

const discountText = (itm) => {
  const disc = Number(itm.discOnMrp || itm.discMrpSale || 0);
  return disc > 0 ? `${disc}% on MRP` : '—';
};

export const ITEM_COLUMNS = [
  { key: 'name', label: 'Product', render: (i) => <span className="font-semibold text-slate-800">{i.name}</span> },
  { key: 'code', label: 'SKU / Barcode', render: (i) => text(i.itemCode || i.code) },
  { key: 'hsn', label: 'HSN/SAC', render: (i) => text(i.hsnSac || i.hsn) },
  { key: 'category', label: 'Category', render: (i) => text(i.category) },
  { key: 'unit', label: 'Unit', render: (i) => text(i.unit) },
  {
    key: 'stock',
    label: 'Stock',
    align: 'right',
    render: (i) => (i.isService
      ? <span className="text-purple-600">Service</span>
      : <span className={Number(i.stockInGodown ?? i.stock) > 0 ? 'text-emerald-700' : 'text-rose-600'}>{Number(i.stockInGodown ?? i.stock ?? 0)}</span>),
  },
  { key: 'purchasePrice', label: 'Purchase Price', align: 'right', render: (i) => money(i.purchasePrice) },
  { key: 'salePrice', label: 'Sale Price', align: 'right', render: (i) => money(i.salePrice) },
  { key: 'tax', label: 'Tax', render: (i) => (Number(i.taxRate) > 0 ? `GST ${Number(i.taxRate)}%` : 'GST 0%') },
  { key: 'discount', label: 'Discount', render: discountText },
];

// ─── Generic popup ───────────────────────────────────────────────────────────

export default function MasterSelectPopup({
  isOpen,
  title,
  searchPlaceholder = 'Search…',
  initialSearch = '',
  columns,
  fetchPage,
  rowKey = (r) => r.id || r.name,
  onSelect,
  onClose,
  onCreateNew,
  createLabel = 'Create New',
  emptyText = 'No records found.',
}) {
  const [search, setSearch] = useState(initialSearch || '');
  const [rows, setRows] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const requestSeq = useRef(0);
  const searchRef = useRef(null);
  const listRef = useRef(null);

  const load = useCallback(async (query, pageNo, append) => {
    const seq = ++requestSeq.current;
    const firmAtStart = authStore.getBusinessId?.() || null;
    setLoading(true);
    setError('');
    try {
      const res = await fetchPage({ search: query.trim(), page: pageNo });
      if (seq !== requestSeq.current) return;
      if ((authStore.getBusinessId?.() || null) !== firmAtStart) return;
      setRows((prev) => (append ? [...prev, ...res.rows] : res.rows));
      setHasMore(Boolean(res.hasMore));
      setPage(pageNo);
      if (!append) setActiveIndex(0);
    } catch (e) {
      if (seq !== requestSeq.current) return;
      setError(e?.message || 'Could not load records.');
      if (!append) setRows([]);
    } finally {
      if (seq === requestSeq.current) setLoading(false);
    }
  }, [fetchPage]);

  // Reset and load when opened.
  useEffect(() => {
    if (!isOpen) return undefined;
    setSearch(initialSearch || '');
    setRows([]);
    setHasMore(false);
    setActiveIndex(0);
    load(initialSearch || '', 0, false);
    const t = setTimeout(() => searchRef.current?.focus(), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Debounced search.
  const firstSearch = useRef(true);
  useEffect(() => {
    if (!isOpen) {
      firstSearch.current = true;
      return undefined;
    }
    if (firstSearch.current) {
      firstSearch.current = false;
      return undefined;
    }
    const t = setTimeout(() => load(search, 0, false), SEARCH_DELAY_MS);
    return () => clearTimeout(t);
  }, [search, isOpen, load]);

  // A firm switch invalidates everything shown here.
  useEffect(() => {
    if (!isOpen) return undefined;
    const onFirmChange = () => {
      requestSeq.current += 1;
      onClose?.();
    };
    window.addEventListener('taxzilla_active_firm_changed', onFirmChange);
    return () => window.removeEventListener('taxzilla_active_firm_changed', onFirmChange);
  }, [isOpen, onClose]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-row-index="${activeIndex}"]`);
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [activeIndex]);

  const choose = useCallback((record) => {
    if (!record) return;
    onSelect?.(record);
    onClose?.();
  }, [onSelect, onClose]);

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose?.();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, Math.max(rows.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(rows[activeIndex]);
    }
  };

  const gridTemplate = useMemo(
    () => columns.map((c) => (c.wide ? 'minmax(180px, 2fr)' : 'minmax(110px, 1fr)')).join(' '),
    [columns]
  );

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/40 p-3 sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onKeyDown={onKeyDown}
        className="flex max-h-[85vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-xs shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <h2 className="text-sm font-bold text-slate-800">{title}</h2>
          <button
            type="button"
            onClick={() => onClose?.()}
            aria-label="Close"
            className="rounded p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              ref={searchRef}
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full rounded-md border border-slate-300 py-2 pl-8 pr-3 text-xs text-slate-800 outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            />
          </div>
          {loading && <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-label="Loading" />}
        </div>

        <div className="min-h-[200px] flex-1 overflow-auto" ref={listRef} role="listbox" aria-label={title}>
          <div className="min-w-max">
            <div
              className="sticky top-0 z-10 grid gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2 text-[10px] font-bold uppercase tracking-wide text-slate-500"
              style={{ gridTemplateColumns: gridTemplate }}
            >
              {columns.map((c) => (
                <div key={c.key} className={c.align === 'right' ? 'text-right' : ''}>{c.label}</div>
              ))}
            </div>

            {rows.map((r, idx) => (
              <div
                key={`${rowKey(r)}-${idx}`}
                data-row-index={idx}
                role="option"
                aria-selected={idx === activeIndex}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => setActiveIndex(idx)}
                onDoubleClick={() => choose(r)}
                className={`grid cursor-pointer gap-3 border-b border-slate-100 px-4 py-2 text-slate-700 ${
                  idx === activeIndex ? 'bg-blue-50' : 'hover:bg-slate-50'
                }`}
                style={{ gridTemplateColumns: gridTemplate }}
              >
                {columns.map((c) => (
                  <div key={c.key} className={`truncate ${c.align === 'right' ? 'text-right' : ''}`}>
                    {c.render(r)}
                  </div>
                ))}
              </div>
            ))}
          </div>

          {!loading && !error && rows.length === 0 && (
            <div className="px-4 py-10 text-center text-slate-500">
              <p>{search.trim() ? `No matches for “${search.trim()}”.` : emptyText}</p>
              {onCreateNew && (
                <button
                  type="button"
                  onClick={() => onCreateNew(search.trim())}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-sky-50 px-3 py-1.5 font-bold text-sky-700 transition hover:bg-sky-100"
                >
                  <Plus className="h-3.5 w-3.5" /> {createLabel}
                </button>
              )}
            </div>
          )}

          {error && (
            <div role="alert" className="mx-4 my-4 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
              {error}{' '}
              <button type="button" className="font-bold underline" onClick={() => load(search, 0, false)}>
                Retry
              </button>
            </div>
          )}

          {hasMore && !error && (
            <div className="px-4 py-3 text-center">
              <button
                type="button"
                disabled={loading}
                onClick={() => load(search, page + 1, true)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              >
                {loading ? 'Loading…' : 'Load more'}
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5">
          <div className="text-[11px] text-slate-500">↑ ↓ to move · Enter to select · Esc to cancel</div>
          <div className="flex items-center gap-2">
            {onCreateNew && (
              <button
                type="button"
                onClick={() => onCreateNew(search.trim())}
                className="inline-flex items-center gap-1.5 rounded-md border border-sky-200 bg-white px-3 py-1.5 font-bold text-sky-700 transition hover:bg-sky-50"
              >
                <Plus className="h-3.5 w-3.5" /> {createLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => onClose?.()}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!rows[activeIndex]}
              onClick={() => choose(rows[activeIndex])}
              className="rounded-md bg-[#1976d2] px-4 py-1.5 font-bold text-white transition hover:bg-[#1565c0] disabled:opacity-50"
            >
              Select
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ─── Ready-made popups ───────────────────────────────────────────────────────

/** Customer (partyType "CUSTOMER") or supplier ("SUPPLIER") selection. Calls onSelect with the frontend party. */
export function PartySelectPopup({ isOpen, partyType = 'CUSTOMER', initialSearch, onSelect, onClose, onCreateNew }) {
  const isSupplier = partyType === 'SUPPLIER';
  const fetchPage = useCallback((args) => fetchPartyPage({ ...args, partyType }), [partyType]);
  const handleSelect = useCallback((party) => {
    partiesStorage.rememberParty?.(party);
    onSelect?.(party);
  }, [onSelect]);
  return (
    <MasterSelectPopup
      isOpen={isOpen}
      title={isSupplier ? 'Select Supplier' : 'Select Customer'}
      searchPlaceholder={`Search ${isSupplier ? 'suppliers' : 'customers'} by name, phone, GSTIN or email`}
      initialSearch={initialSearch}
      columns={PARTY_COLUMNS}
      fetchPage={fetchPage}
      onSelect={handleSelect}
      onClose={onClose}
      onCreateNew={onCreateNew}
      createLabel={isSupplier ? 'New Supplier' : 'New Customer'}
      emptyText={isSupplier ? 'No suppliers in this firm yet.' : 'No customers in this firm yet.'}
    />
  );
}

/** Product / service selection. Calls onSelect with the catalog item the item rows already understand. */
export function ItemSelectPopup({ isOpen, godown, initialSearch, onSelect, onClose, onCreateNew }) {
  const fetchPage = useCallback((args) => fetchItemPage({ ...args, godown }), [godown]);
  const handleSelect = useCallback((itm) => {
    const { __front, ...catalogItem } = itm;
    if (__front) itemsStorage.rememberItem?.(__front);
    onSelect?.(catalogItem);
  }, [onSelect]);
  return (
    <MasterSelectPopup
      isOpen={isOpen}
      title="Select Product"
      searchPlaceholder="Search products by name, SKU / barcode or HSN"
      initialSearch={initialSearch}
      columns={ITEM_COLUMNS}
      fetchPage={fetchPage}
      onSelect={handleSelect}
      onClose={onClose}
      onCreateNew={onCreateNew}
      createLabel="New Product"
      emptyText="No products in this firm yet."
    />
  );
}

/**
 * Wires the customer/supplier popup to a form's party field:
 * {@code <input onDoubleClick={openPartyPopup} />} and render {@code partyPopup}. The selected party is handed
 * to the form's own select handler, so the form's existing autofill rules apply.
 */
export function usePartySelectPopup({ partyType = 'CUSTOMER', onSelect, onCreateNew }) {
  const [open, setOpen] = useState(false);
  const openPartyPopup = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);
  const canCreate = onCreateNew && !settingsStorage.getSetting('blockNewPartiesTxn', false);
  const partyPopup = (
    <PartySelectPopup
      isOpen={open}
      partyType={partyType}
      onSelect={onSelect}
      onClose={close}
      onCreateNew={canCreate ? (name) => { setOpen(false); onCreateNew(name); } : undefined}
    />
  );
  return { openPartyPopup, partyPopup };
}
