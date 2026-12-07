/**
 * Read-only data source of the Accountant & CA portal.
 *
 * The portal renders the app's own report pages. Those pages and the data stores behind them load data through
 * `apiRequest`; in portal mode (services/api.js → enterSharedPortalMode) every such call lands here and is answered
 * from the link's snapshot of ONE firm, in the same response shapes as the backend endpoints:
 *   GET  /api/bootstrap, /sales/*, /purchases/*, /payments, /expenses, /parties, /items, /accounts, /godowns, ...
 * Anything else is refused: every non-GET request (nothing can be created, changed or deleted), and any read the
 * snapshot does not contain (the page then falls back exactly as it does when such a call fails in the app).
 */

const DOCUMENT_ENDPOINTS = {
  '/sales/invoices': ['SALE_INVOICE'],
  '/sales/estimates': ['ESTIMATE'],
  '/sales/orders': ['SALE_ORDER'],
  '/sales/challans': ['DELIVERY_CHALLAN'],
  '/sales/delivery-challans': ['DELIVERY_CHALLAN'],
  '/sales/returns': ['SALE_RETURN'],
  '/sales/proformas': ['PROFORMA'],
  '/purchases/bills': ['PURCHASE_BILL'],
  '/purchases/orders': ['PURCHASE_ORDER'],
  '/purchases/returns': ['PURCHASE_RETURN'],
};

export class PortalReadOnlyError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'PortalReadOnlyError';
    this.status = status;
    this.code = status === 403 ? 'READ_ONLY' : 'NOT_SHARED';
    this.isSharedPortal = true;
  }
}

function parse(endpoint) {
  const raw = String(endpoint || '');
  const q = raw.indexOf('?');
  const path = (q >= 0 ? raw.slice(0, q) : raw).replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(q >= 0 ? raw.slice(q + 1) : '');
  return { path: path.replace(/^\/api\/v1(?=\/)/, ''), params };
}

function page(rows, params) {
  const pageNo = Number(params.get('page') || 0);
  const content = pageNo > 0 ? [] : rows;
  return { content, page: pageNo, size: rows.length, totalElements: rows.length, totalPages: 1, last: true };
}

const text = (v) => String(v ?? '').toLowerCase();

function inDateRange(row, params, field = 'date') {
  const from = params.get('fromDate');
  const to = params.get('toDate');
  const d = String(row?.[field] || '').slice(0, 10);
  if (from && d && d < from) return false;
  if (to && d && d > to) return false;
  return true;
}

function filterDocuments(rows, params) {
  const partyId = params.get('partyId');
  const status = params.get('status');
  const search = text(params.get('search'));
  return rows.filter((r) =>
    inDateRange(r, params)
    && (!partyId || String(r.partyId) === partyId)
    && (!status || text(r.status) === text(status))
    && (!search || text(r.number).includes(search) || text(r.partyName).includes(search)));
}

/**
 * @param {object} datasets  the firm's snapshot datasets from GET /api/public/shared-reports/firms/{id}/data
 */
export function createPortalDataSource(datasets = {}) {
  const ds = (key) => (Array.isArray(datasets[key]) ? datasets[key] : []);
  const transactions = ds('transactions');
  const byId = (rows, id) => rows.find((r) => String(r?.id) === String(id));

  function answer(path, params) {
    if (path === '/api/bootstrap') {
      return {
        transactions,
        parties: ds('parties'),
        items: ds('items'),
        accounts: ds('accounts'),
        categories: ds('categories'),
        units: ds('units'),
        godowns: ds('godowns'),
        business: datasets.business || null,
      };
    }
    if (path === '/api/public/health' || path === '/api/system/status') return { status: 'UP' };

    for (const [prefix, types] of Object.entries(DOCUMENT_ENDPOINTS)) {
      if (path === prefix) {
        return page(filterDocuments(transactions.filter((t) => types.includes(String(t.type))), params), params);
      }
      if (path.startsWith(`${prefix}/`)) {
        const id = path.slice(prefix.length + 1);
        if (!/^[0-9a-fA-F-]{36}$/.test(id)) return undefined;
        const doc = byId(transactions, id);
        return doc && types.includes(String(doc.type)) ? doc : undefined;
      }
    }

    switch (path) {
      case '/sales/job-work-outs':
        return page(ds('jobWorkOuts').filter((r) => inDateRange(r, params, 'invoiceDate')), params);
      case '/payments': {
        const direction = params.get('direction');
        const partyId = params.get('partyId');
        return page(ds('payments').filter((p) =>
          (!direction || text(p.direction) === text(direction))
          && (!partyId || String(p.partyId) === partyId)
          && inDateRange(p, params)), params);
      }
      case '/expenses': {
        const categoryId = params.get('categoryId');
        return page(ds('expenses').filter((e) => (!categoryId || String(e.categoryId) === categoryId) && inDateRange(e, params)), params);
      }
      case '/expense-categories':
      case '/expenses/categories':
        return ds('expenseCategories');
      case '/parties': {
        const type = params.get('type');
        const search = text(params.get('search'));
        return page(ds('parties').filter((p) =>
          (!type || text(p.type) === text(type))
          && (!search || text(p.name).includes(search) || text(p.phone).includes(search) || text(p.gstin).includes(search))), params);
      }
      case '/items': {
        const categoryId = params.get('categoryId');
        const lowStockOnly = params.get('lowStockOnly') === 'true';
        const search = text(params.get('search'));
        return page(ds('items').filter((i) =>
          (!categoryId || String(i.categoryId) === categoryId)
          && (!lowStockOnly || Number(i.currentStock || 0) <= Number(i.lowStockAlert || 0))
          && (!search || text(i.name).includes(search) || text(i.itemCode).includes(search))), params);
      }
      case '/categories':
      case '/items/categories':
        return ds('categories');
      case '/units':
      case '/items/units':
        return ds('units');
      case '/accounts':
        return ds('accounts');
      case '/godowns':
        return ds('godowns');
      case '/godowns/transfers':
        return ds('stockTransfers');
      default:
        break;
    }
    const single = path.match(/^\/(parties|items|accounts|godowns|payments|expenses)\/([0-9a-fA-F-]{36})$/);
    if (single) {
      const key = single[1];
      return byId(ds(key), single[2]);
    }
    return undefined;
  }

  return async function portalDataSource(endpoint, options = {}) {
    const method = String(options?.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      throw new PortalReadOnlyError('These reports are read-only. Nothing can be created, changed or deleted here.', 403);
    }
    const { path, params } = parse(endpoint);
    const result = answer(path, params);
    if (result === undefined) {
      throw new PortalReadOnlyError('This information is not part of the shared reports.', 404);
    }
    // Callers may mutate what they receive; never let them change the snapshot itself.
    return typeof structuredClone === 'function' ? structuredClone(result) : JSON.parse(JSON.stringify(result));
  };
}
