/**
 * Documents WITH their item lines, for reports.
 *
 * The normal lists (salesStorage) carry no lines: the server leaves them out unless `includeLines=true`. A report that
 * reads `inv.items` from those lists therefore shows nothing. Reports use this loader instead: it reads every page of
 * the active firm's documents with lines, through the same API client, mappers and permissions as the lists.
 */
import { useEffect, useMemo, useState } from 'react';
import api from '../services/api';
import { fetchAllPages } from './paginationUtils';
import salesStorage, { mapBackendTransactionToFrontend } from './salesStorage';

const SOURCES = {
  invoices: { fetch: (q) => api.sales.listInvoices(q), local: () => salesStorage.getSaleInvoices?.() },
  estimates: { fetch: (q) => api.sales.listEstimates(q), local: () => salesStorage.getEstimates?.() },
  saleOrders: { fetch: (q) => api.sales.listOrders(q), local: () => salesStorage.getSaleOrders?.() },
  deliveryChallans: { fetch: (q) => api.sales.listChallans(q), local: () => salesStorage.getDeliveryChallans?.() },
  saleReturns: { fetch: (q) => api.sales.listReturns(q), local: () => salesStorage.getSaleReturns?.() },
  purchaseBills: { fetch: (q) => api.purchases.listBills(q), local: () => salesStorage.getPurchaseBills?.() },
  purchaseReturns: { fetch: (q) => api.purchases.listReturns(q), local: () => salesStorage.getPurchaseReturns?.() },
};

const hasLines = (doc) => ['items', 'rows', 'lines'].some((k) => Array.isArray(doc?.[k]) && doc[k].length > 0);

/** The stored rows, each replaced by its loaded version (same id); loaded documents not in the store are added. */
export function mergeWithLines(localDocs, loadedDocs) {
  if (!Array.isArray(loadedDocs)) return localDocs || [];
  const loaded = new Map(loadedDocs.map((d) => [String(d.id), d]));
  const merged = (localDocs || []).map((doc) => {
    const full = loaded.get(String(doc?.id));
    if (!full) return doc;
    loaded.delete(String(doc.id));
    return hasLines(doc) && !hasLines(full) ? doc : { ...doc, ...full };
  });
  return [...merged, ...loaded.values()];
}

/**
 * @param {string[]} keys  collections to load (see SOURCES)
 * @returns {Record<string, Array>}  documents per key; the stored rows until the server answers (or if it fails)
 */
export default function useDocumentsWithLines(keys) {
  const signature = keys.join(',');
  const [loaded, setLoaded] = useState({});
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    let timer = null;
    const load = async () => {
      const names = signature.split(',');
      const results = await Promise.allSettled(names.map((k) => fetchAllPages(SOURCES[k].fetch, { includeLines: true })));
      if (!alive) return;
      const next = {};
      results.forEach((r, i) => {
        if (r.status === 'fulfilled' && Array.isArray(r.value)) next[names[i]] = r.value.map(mapBackendTransactionToFrontend).filter(Boolean);
      });
      setLoaded(next);
    };
    const schedule = () => {
      setTick((t) => t + 1);
      clearTimeout(timer);
      timer = setTimeout(load, 250); // one reload for a burst of updates
    };
    const onFirmChanged = () => {
      setLoaded({}); // never show the previous firm's documents
      schedule();
    };
    load();
    window.addEventListener(salesStorage.EVENT_NAME, schedule);
    window.addEventListener('taxzilla_active_firm_changed', onFirmChanged);
    return () => {
      alive = false;
      clearTimeout(timer);
      window.removeEventListener(salesStorage.EVENT_NAME, schedule);
      window.removeEventListener('taxzilla_active_firm_changed', onFirmChanged);
    };
  }, [signature]);

  return useMemo(() => {
    const out = {};
    signature.split(',').forEach((k) => {
      out[k] = mergeWithLines(SOURCES[k].local() || [], loaded[k]);
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, loaded, tick]);
}

const isCancelled = (doc) => /^cancel/i.test(String(doc?.status || ''));

/** One entry per item line: what was sold / bought / returned, when, to whom, and for how much. Cancelled documents are left out. */
export function itemMovements(docs) {
  const groups = [
    ['Sale', docs.invoices, 'out'],
    ['Sale Return', docs.saleReturns, 'in'],
    ['Purchase', docs.purchaseBills, 'in'],
    ['Purchase Return', docs.purchaseReturns, 'out'],
  ];
  const out = [];
  groups.forEach(([type, list, direction]) => {
    (list || []).forEach((doc) => {
      if (isCancelled(doc)) return;
      (doc.items || doc.rows || doc.lines || []).forEach((r) => {
        const qty = Number(r.qty ?? r.quantity ?? 0) || 0;
        const price = Number(r.rate ?? r.price ?? 0) || 0;
        out.push({
          type,
          direction,
          itemId: r.itemId ? String(r.itemId) : '',
          itemName: String(r.name || r.itemName || r.item || '').trim(),
          date: doc.date,
          party: doc.partyName || doc.party || '',
          docNo: doc.docNo || doc.invoiceNo || '',
          qty,
          price,
          amount: Number(r.total ?? r.amount ?? r.lineTotal ?? 0) || qty * price,
          taxable: Number(r.taxableAmount || 0) || qty * price,
          tax: Number(r.taxAmount || 0),
          discount: Number(r.discountAmount || 0),
        });
      });
    });
  });
  return out;
}

/** Finds the movements of a product (by id, or by name for lines saved without one). */
export function movementsByProduct(movements) {
  const byId = new Map();
  const byName = new Map();
  movements.forEach((m) => {
    const key = m.itemId || null;
    const map = key ? byId : byName;
    const k = key || m.itemName.toLowerCase();
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(m);
  });
  return (product) => [
    ...(byId.get(String(product?.id)) || []),
    ...(byName.get(String(product?.name || '').trim().toLowerCase()) || []),
  ];
}
