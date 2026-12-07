import api from '../services/api';
import { formatDateDisplay } from './dateUtils';
import { actionBlockReason, isCancelledInvoice, rowMenu } from './invoiceActionGuards';
import salesStorage from './salesStorage';

const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export const isUuid = (val) => UUID_RE.test(String(val || '').trim());

const num = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const cleaned = String(v ?? '').replace(/[^\d.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Normalizes any displayed or raw transaction type in the Parties ledger into a canonical enum.
 */
export function canonicalPartyTxnType(txnOrType) {
  const candidates = typeof txnOrType === 'object' && txnOrType !== null
    ? [txnOrType.rawType, txnOrType.backendType, txnOrType.rawTxn?.rawType, txnOrType.rawTxn?.type, txnOrType.type, txnOrType.transaction]
    : [txnOrType];

  for (const raw of candidates) {
    if (!raw) continue;
    const upper = String(raw).trim().toUpperCase();
    const compact = upper.replace(/[-_\s]+/g, ' ');

    if (upper === 'SALE_INVOICE' || compact === 'SALE' || compact === 'SALE INVOICE' || compact === 'SALE[CANCELLED]' || compact === 'SALE (E INVOICE)' || compact === 'SALE (REPEATING)' || compact === 'SALE FA' || compact === 'SALE FA (E INVOICE)' || compact === 'POS') {
      return 'SALE_INVOICE';
    }
    if (upper === 'SALE_RETURN' || compact === 'SALE RETURN' || compact === 'CREDIT NOTE' || compact === 'CREDIT NOTE (E INVOICE)') {
      return 'SALE_RETURN';
    }
    if (upper === 'PAYMENT_IN' || compact === 'PAYMENT IN') {
      return 'PAYMENT_IN';
    }
    if (upper === 'ESTIMATE' || compact === 'ESTIMATE' || compact === 'QUOTATION' || compact === 'ESTIMATE/QUOTATION') {
      return 'ESTIMATE';
    }
    if (upper === 'SALE_ORDER' || compact === 'SALE ORDER') {
      return 'SALE_ORDER';
    }
    if (upper === 'DELIVERY_CHALLAN' || compact === 'DELIVERY CHALLAN' || compact === 'CHALLAN') {
      return 'DELIVERY_CHALLAN';
    }
    if (upper === 'PROFORMA' || upper === 'PROFORMA_INVOICE' || compact === 'PROFORMA' || compact === 'PROFORMA INVOICE') {
      return 'PROFORMA';
    }
    if (upper === 'JOB_WORK_OUT' || compact === 'JOB WORK OUT' || compact === 'JOBWORK') {
      return 'JOB_WORK_OUT';
    }
    if (upper === 'PURCHASE_BILL' || compact === 'PURCHASE' || compact === 'PURCHASE BILL' || compact === 'BILL' || compact === 'PURCHASE FA' || compact === 'PURCHASE (JOB WORK)') {
      return 'PURCHASE_BILL';
    }
    if (upper === 'PURCHASE_ORDER' || compact === 'PURCHASE ORDER') {
      return 'PURCHASE_ORDER';
    }
    if (upper === 'PURCHASE_RETURN' || compact === 'PURCHASE RETURN' || compact === 'DEBIT NOTE') {
      return 'PURCHASE_RETURN';
    }
    if (upper === 'PAYMENT_OUT' || compact === 'PAYMENT OUT') {
      return 'PAYMENT_OUT';
    }
    if (upper === 'EXPENSE' || compact === 'EXPENSE') {
      return 'EXPENSE';
    }
  }
  return 'UNKNOWN';
}

const TXN_TYPE_METADATA = {
  SALE_INVOICE: {
    docType: 'sale',
    documentApiType: 'sale-invoice',
    supportsPdf: true,
    isPurchaseSide: false,
    route: '/create-sale',
    cancelLabel: 'Cancel Invoice',
    permissions: { view: 'sales.view', create: 'sales.create', edit: 'sales.edit', delete: 'sales.delete' },
  },
  SALE_RETURN: {
    docType: 'sale-return',
    documentApiType: 'sale-return',
    supportsPdf: true,
    isPurchaseSide: false,
    route: '/create-credit-note',
    cancelLabel: null,
    permissions: { view: 'sales.view', create: 'sales.create', edit: 'sales.edit', delete: 'sales.delete' },
  },
  PAYMENT_IN: {
    docType: 'payment-in',
    documentApiType: 'payment-in',
    supportsPdf: true,
    isPurchaseSide: false,
    route: null, // Handled via CreatePaymentInModal
    cancelLabel: null,
    permissions: { view: 'accounting.view', create: 'accounting.create', edit: 'accounting.edit', delete: 'accounting.delete' },
  },
  ESTIMATE: {
    docType: 'estimate',
    documentApiType: 'estimate',
    supportsPdf: true,
    isPurchaseSide: false,
    route: '/create-estimate',
    cancelLabel: null,
    permissions: { view: 'sales.view', create: 'sales.create', edit: 'sales.edit', delete: 'sales.delete' },
  },
  SALE_ORDER: {
    docType: 'sale-order',
    documentApiType: 'sale-order',
    supportsPdf: true,
    isPurchaseSide: false,
    route: '/create-sale-order',
    cancelLabel: null,
    permissions: { view: 'sales.view', create: 'sales.create', edit: 'sales.edit', delete: 'sales.delete' },
  },
  DELIVERY_CHALLAN: {
    docType: 'challan',
    documentApiType: 'delivery-challan',
    supportsPdf: true,
    isPurchaseSide: false,
    route: '/create-delivery-challan',
    cancelLabel: 'Cancel Challan',
    permissions: { view: 'sales.view', create: 'sales.create', edit: 'sales.edit', delete: 'sales.delete' },
  },
  PROFORMA: {
    docType: 'proforma',
    documentApiType: 'proforma',
    supportsPdf: true,
    isPurchaseSide: false,
    route: '/create-proforma',
    cancelLabel: 'Cancel Proforma',
    permissions: { view: 'sales.view', create: 'sales.create', edit: 'sales.edit', delete: 'sales.delete' },
  },
  JOB_WORK_OUT: {
    docType: 'jobwork',
    documentApiType: 'job-work-out',
    supportsPdf: false,
    isPurchaseSide: false,
    route: '/job-work-out',
    cancelLabel: null,
    permissions: { view: 'sales.view', create: 'sales.create', edit: 'sales.edit', delete: 'sales.delete' },
  },
  PURCHASE_BILL: {
    docType: 'purchase',
    documentApiType: 'purchase-bill',
    supportsPdf: true,
    isPurchaseSide: true,
    route: '/create-purchase',
    cancelLabel: 'Cancel Bill',
    permissions: { view: 'purchase.view', create: 'purchase.create', edit: 'purchase.edit', delete: 'purchase.delete' },
  },
  PURCHASE_ORDER: {
    docType: 'purchase-order',
    documentApiType: 'purchase-order',
    supportsPdf: true,
    isPurchaseSide: true,
    route: '/create-purchase-order',
    cancelLabel: null,
    permissions: { view: 'purchase.view', create: 'purchase.create', edit: 'purchase.edit', delete: 'purchase.delete' },
  },
  PURCHASE_RETURN: {
    docType: 'purchase-return',
    documentApiType: 'purchase-return',
    supportsPdf: true,
    isPurchaseSide: true,
    route: '/create-debit-note',
    cancelLabel: null,
    permissions: { view: 'purchase.view', create: 'purchase.create', edit: 'purchase.edit', delete: 'purchase.delete' },
  },
  PAYMENT_OUT: {
    docType: 'payment-out',
    documentApiType: 'payment-out',
    supportsPdf: true,
    isPurchaseSide: true,
    route: '/create-payment-out',
    cancelLabel: null,
    permissions: { view: 'accounting.view', create: 'accounting.create', edit: 'accounting.edit', delete: 'accounting.delete' },
  },
  EXPENSE: {
    docType: 'expense',
    documentApiType: 'expense',
    supportsPdf: false,
    isPurchaseSide: true,
    route: '/create-expense',
    cancelLabel: null,
    permissions: { view: 'purchase.view', create: 'purchase.create', edit: 'purchase.edit', delete: 'purchase.delete' },
  },
};

export function getTxnMetadata(canonicalType) {
  return TXN_TYPE_METADATA[canonicalType] || {
    docType: 'sale',
    documentApiType: 'transaction',
    supportsPdf: false,
    isPurchaseSide: false,
    route: null,
    cancelLabel: null,
    permissions: { view: 'sales.view', create: 'sales.create', edit: 'sales.edit', delete: 'sales.delete' },
  };
}

/**
 * Builds complete, unambiguous transaction identification context for row actions.
 * Always preserves ID, canonicalType, rawType, partyId, businessId, branchId, and allowedActions.
 */
export function buildPartyRowContext(txn, selectedParty = null) {
  const raw = txn?.rawTxn && typeof txn.rawTxn === 'object' ? txn.rawTxn : (txn || {});
  const canonicalType = canonicalPartyTxnType(txn);
  const meta = getTxnMetadata(canonicalType);
  const id = raw.id ?? txn?.id;
  const docNo = raw.jobNo || raw.docNo || raw.invoiceNo || raw.billNumber || raw.billNo || raw.orderNo || raw.poNo
    || raw.estimateNo || raw.challanNo || raw.proformaNo || raw.returnNo || raw.receiptNo || raw.refNo || txn?.number || `TX-${id}`;

  const totalNum = num(
    raw.total !== undefined ? raw.total
      : (raw.grandTotal !== undefined ? raw.grandTotal
        : (raw.totalCost !== undefined ? raw.totalCost
          : (raw.amount !== undefined ? raw.amount : txn?.rawTotal)))
  );
  const paidNum = num(raw.paidAmount ?? raw.received ?? raw.receivedPaid ?? raw.paid ?? 0);
  const balNum = raw.balance !== undefined
    ? num(raw.balance)
    : (raw.balanceUnused !== undefined ? num(raw.balanceUnused) : (txn?.rawBalance ?? Math.max(0, totalNum - paidNum)));

  const partyId = raw.partyId || txn?.partyId || selectedParty?.id || null;
  const partyName = raw.partyName || raw.party || raw.customerName || selectedParty?.name || '';
  const partyGstin = raw.gstin || selectedParty?.gstin || '';
  const businessId = raw.businessId || txn?.businessId || null;
  const branchId = raw.branchId || txn?.branchId || null;
  const status = raw.status || txn?.status || (balNum === 0 && totalNum > 0 ? 'Paid' : 'Unpaid');

  return {
    ...raw,
    id,
    number: docNo,
    docNo,
    type: txn?.type || raw.type || meta.docType,
    rawType: raw.rawType || canonicalType,
    canonicalType,
    docType: meta.docType,
    documentApiType: meta.documentApiType,
    meta,
    party: partyName,
    partyName,
    partyId,
    gstin: partyGstin,
    phone: raw.phone || raw.phoneNo || selectedParty?.phone || '',
    shippingAddress: raw.shippingAddress || selectedParty?.shippingAddress || '',
    billingAddress: raw.billingAddress || selectedParty?.billingAddress || '',
    businessId,
    branchId,
    date: raw.date || raw.invoiceDate || txn?.date || '',
    dueDate: raw.dueDate || raw.deliveryDate || txn?.dueDate || '',
    total: totalNum,
    grandTotal: totalNum,
    received: paidNum,
    paidAmount: paidNum,
    receivedPaid: paidNum,
    balance: balNum,
    status,
    irn: raw.irn || null,
    allowedActions: raw.allowedActions || txn?.allowedActions || null,
  };
}

const hasPerm = (permissions, key) => {
  if (!key) return true;
  if (!permissions || !(permissions instanceof Set)) return true;
  return permissions.has(key);
};

/**
 * Returns { customMenuItems, hiddenActions, disabledActions } for CommonTableRowActions
 * based strictly on transaction type, status, dependencies, and user permissions.
 */
export function buildPartyRowMenuConfig({
  rowContext,
  permissions = null,
  handlers = {},
  isBusy = false,
  eInvoiceEnabled = false,
}) {
  const { canonicalType, status, balance, paidAmount, irn, gstin, partyId, meta } = rowContext;
  const lowerStatus = String(status || '').trim().toLowerCase();
  const isCancelled = lowerStatus === 'cancelled' || lowerStatus === 'canceled';
  const isConverted = lowerStatus === 'converted' || lowerStatus === 'completed';
  const savedOnServer = isUuid(rowContext.id);

  const canCreate = hasPerm(permissions, meta.permissions.create);
  const canEdit = hasPerm(permissions, meta.permissions.edit);
  const canDelete = hasPerm(permissions, meta.permissions.delete);
  const canPayInOrOut = hasPerm(permissions, 'accounting.create');

  // 1. Sale Invoice follows server InvoiceActionPolicy when present, plus client-side parity fallback.
  if (canonicalType === 'SALE_INVOICE') {
    let hiddenActions = [];
    let disabledActions = {};
    if (rowContext.allowedActions) {
      ({ hidden: hiddenActions, disabled: disabledActions } = rowMenu(rowContext));
    } else {
      const hasValidGstin = Boolean(partyId) && GSTIN_RE.test(String(gstin || '').trim().toUpperCase());
      const isPos = String(rowContext.docNo || '').toUpperCase().startsWith('POS');
      if (isCancelled || irn || !hasValidGstin || isPos) hiddenActions.push('Generate e-Invoice');
      else if (!eInvoiceEnabled) disabledActions['Generate e-Invoice'] = 'e-Invoice integration not configured';

      if (isCancelled || balance <= 0 || !canPayInOrOut) hiddenActions.push('Receive Payment');
      else if (!partyId) disabledActions['Receive Payment'] = 'Link a party to this invoice to record a payment';

      if (isCancelled || !canCreate) hiddenActions.push('Convert To Return');
      if (isCancelled) hiddenActions.push('Preview Delivery Challan', 'Share');
      if (isCancelled || !canEdit) hiddenActions.push('Cancel Invoice');
      else if (paidAmount > 0) disabledActions['Cancel Invoice'] = 'Payments are recorded against this invoice. Reverse those payments first';
      if (!canDelete) hiddenActions.push('Delete');
      else if (isCancelled || paidAmount > 0 || irn) {
        disabledActions.Delete = isCancelled ? 'Cancelled invoices are kept for the record' : 'Paid invoices cannot be deleted. Cancel instead after reversing the payments';
      }
      if (!canCreate) hiddenActions.push('Duplicate');
      if (!savedOnServer) {
        hiddenActions.push('Open PDF', 'View History');
      }
    }

    if (!canEdit && !disabledActions['View/Edit']) {
      // View/Edit stays clickable in view-only mode.
    }
    if (isBusy) {
      for (const label of ['Receive Payment', 'Cancel Invoice', 'Delete']) {
        disabledActions[label] = 'Working…';
      }
    }
    return { customMenuItems: [], hiddenActions, disabledActions };
  }

  // 2. All other transaction types use explicit, type-accurate menu items.
  const disabledActions = {};
  const hiddenActions = [];
  const items = [];

  items.push({
    label: 'View/Edit',
    action: () => handlers.onViewEdit?.(rowContext),
  });

  if (canonicalType === 'PURCHASE_BILL') {
    if (!isCancelled && balance > 0 && canPayInOrOut) {
      items.push({
        label: 'Record Payment',
        action: () => handlers.onRecordPurchasePayment?.(rowContext),
      });
    }
  }

  if (canonicalType === 'ESTIMATE' || canonicalType === 'SALE_ORDER' || canonicalType === 'DELIVERY_CHALLAN' || canonicalType === 'PROFORMA') {
    if (canCreate && !isCancelled) {
      if (isConverted) {
        disabledActions['Convert to Sale Invoice'] = 'Already converted to a Sale Invoice';
      }
      items.push({
        label: 'Convert to Sale Invoice',
        action: () => handlers.onConvertToSale?.(rowContext),
      });
    }
  }

  if (canonicalType === 'PURCHASE_ORDER' && canCreate && !isCancelled) {
    if (isConverted) {
      disabledActions['Convert to Purchase Bill'] = 'Already converted to a Purchase Bill';
    }
    items.push({
      label: 'Convert to Purchase Bill',
      action: () => handlers.onConvertToBill?.(rowContext),
    });
  }

  if ((canonicalType === 'SALE_ORDER' || canonicalType === 'DELIVERY_CHALLAN' || canonicalType === 'JOB_WORK_OUT') && !isCancelled) {
    items.push({
      label: 'Preview Delivery Challan',
      action: () => handlers.onPreviewDeliveryChallan?.(rowContext),
    });
  }

  if (meta.cancelLabel && !isCancelled && canEdit) {
    if (canonicalType === 'PURCHASE_BILL' && paidAmount > 0) {
      disabledActions[meta.cancelLabel] = 'Payments are recorded against this bill. Reverse those payments first';
    }
    items.push({
      label: meta.cancelLabel,
      action: () => handlers.onCancelInvoice?.(rowContext),
    });
  }

  if (canDelete) {
    if (canonicalType === 'PURCHASE_BILL' && (paidAmount > 0 || isCancelled)) {
      disabledActions.Delete = isCancelled
        ? 'Cancelled purchase bills are kept for the record'
        : 'Paid purchase bills cannot be deleted. Reverse those payments first';
    }
    items.push({
      label: 'Delete',
      action: () => handlers.onDelete?.(rowContext),
    });
  }

  if (canCreate) {
    items.push({
      label: 'Duplicate',
      action: () => handlers.onDuplicate?.(rowContext),
    });
  }

  if (meta.supportsPdf) {
    if (!savedOnServer) {
      disabledActions['Open PDF'] = 'Save this transaction to generate a PDF';
    }
    items.push({
      label: 'Open PDF',
      action: () => handlers.onOpenPdf?.(rowContext),
    });
  }

  items.push({
    label: 'Preview',
    action: () => handlers.onPreview?.(rowContext),
  });

  items.push({
    label: 'Print',
    action: () => handlers.onPrint?.(rowContext),
  });

  if (!savedOnServer) {
    disabledActions['View History'] = 'No server activity history recorded yet';
  }
  items.push({
    label: 'View History',
    action: () => handlers.onViewHistory?.(rowContext),
  });

  if (isBusy) {
    for (const label of ['Record Payment', meta.cancelLabel, 'Delete'].filter(Boolean)) {
      disabledActions[label] = 'Working…';
    }
  }

  return { customMenuItems: items, hiddenActions, disabledActions };
}

/**
 * Checks whether a Sale Invoice action is blocked by server policy before calling an endpoint.
 */
export function getSaleInvoiceActionBlock(rowContext, policyKey) {
  if (rowContext?.canonicalType !== 'SALE_INVOICE') return null;
  if (!rowContext?.allowedActions) {
    if (isCancelledInvoice(rowContext) && ['RECEIVE_PAYMENT', 'CONVERT_TO_RETURN', 'CANCEL', 'DELETE'].includes(policyKey)) {
      return 'Cancelled invoices cannot perform this action.';
    }
    return null;
  }
  return actionBlockReason(rowContext, policyKey);
}

/**
 * Prepares a clean duplicate payload that never reuses the original document ID, document number,
 * e-Invoice IRN, or payment records.
 */
export function buildDuplicatePayload(sourceDoc, canonicalType) {
  const today = formatDateDisplay(new Date());
  const totalNum = num(sourceDoc?.total ?? sourceDoc?.grandTotal ?? sourceDoc?.totalCost ?? 0);
  const {
    id: _id,
    tempId: _tempId,
    originalRecordId: _origId,
    version: _version,
    allowedActions: _allowedActions,
    irn: _irn,
    ackNo: _ackNo,
    ackDate: _ackDate,
    einvoiceStatus: _einvoiceStatus,
    docNo: _docNo,
    number: _number,
    invoiceNo: _invoiceNo,
    invoiceNum: _invoiceNum,
    billNo: _billNo,
    billNumber: _billNumber,
    orderNo: _orderNo,
    poNo: _poNo,
    estimateNo: _estimateNo,
    challanNo: _challanNo,
    proformaNo: _proformaNo,
    proformaInvoiceNo: _proformaInvoiceNo,
    returnNo: _returnNo,
    receiptNo: _receiptNo,
    refNo: _refNo,
    jobNo: _jobNo,
    allocations: _allocations,
    linkedInvoices: _linkedInvoices,
    ...rest
  } = sourceDoc || {};

  const isPurchase = canonicalType === 'PURCHASE_BILL';
  const isStandalonePayment = canonicalType === 'PAYMENT_IN' || canonicalType === 'PAYMENT_OUT';
  return {
    ...rest,
    id: undefined,
    tempId: undefined,
    originalRecordId: undefined,
    isDuplicate: true,
    isConversion: isPurchase ? true : false,
    sourceDocType: null,
    sourceDocId: null,
    sourceInvoiceId: null,
    originalInvoiceId: null,
    convertedFromId: null,
    duplicateOf: sourceDoc?.docNo || sourceDoc?.number || sourceDoc?.id,
    duplicateSourceId: sourceDoc?.id,
    date: today,
    rawDate: undefined,
    dueDate: today,
    invoiceDate: today,
    status: canonicalType === 'PURCHASE_ORDER' || canonicalType === 'SALE_ORDER' ? 'Open'
      : (canonicalType === 'JOB_WORK_OUT' ? 'In Progress'
        : (canonicalType === 'PAYMENT_IN' ? 'Received' : (canonicalType === 'PAYMENT_OUT' ? 'Paid' : 'Unpaid'))),
    received: isStandalonePayment ? totalNum : 0,
    receivedPaid: isStandalonePayment ? totalNum : 0,
    paidAmount: isStandalonePayment ? totalNum : 0,
    paid: isStandalonePayment ? totalNum : 0,
    receivedAmount: isStandalonePayment ? totalNum : undefined,
    advance: 0,
    balance: isStandalonePayment ? 0 : totalNum,
    isEInvoiced: false,
    linesLoaded: Boolean(sourceDoc?.linesLoaded || (Array.isArray(sourceDoc?.items) && sourceDoc.items.length > 0) || (Array.isArray(sourceDoc?.rows) && sourceDoc.rows.length > 0)),
  };
}

/**
 * Cancels a transaction via its real backend endpoint and throws cleanly if refused.
 */
export async function cancelPartyTransactionApi(rowContext) {
  const { id, canonicalType } = rowContext;
  if (isUuid(id)) {
    switch (canonicalType) {
      case 'SALE_INVOICE':
        await api.sales.cancelInvoice(id);
        return;
      case 'DELIVERY_CHALLAN':
        await api.sales.cancelChallan(id);
        return;
      case 'PROFORMA':
        await api.sales.cancelProforma(id);
        return;
      case 'PURCHASE_BILL':
        await api.purchases.cancelBill(id);
        return;
      default:
        throw new Error(`Cancel is not supported for ${rowContext.type}.`);
    }
  }
  // Unsaved local fallback
  if (canonicalType === 'PURCHASE_BILL') {
    salesStorage.cancelPurchaseBill(id);
  } else if (canonicalType === 'SALE_INVOICE') {
    salesStorage.cancelSaleInvoice(id);
  }
}

/**
 * Deletes a transaction via its exact backend API endpoint (never silently swallowing 409/403).
 */
export async function deletePartyTransactionApi(rowContext) {
  const { id, canonicalType } = rowContext;
  if (isUuid(id)) {
    switch (canonicalType) {
      case 'SALE_INVOICE':
        await api.sales.deleteInvoice(id);
        return;
      case 'ESTIMATE':
        await api.sales.deleteEstimate(id);
        return;
      case 'SALE_ORDER':
        await api.sales.deleteOrder(id);
        return;
      case 'DELIVERY_CHALLAN':
        await api.sales.deleteChallan(id);
        return;
      case 'SALE_RETURN':
        await api.sales.deleteReturn(id);
        return;
      case 'PROFORMA':
        await api.sales.deleteProforma(id);
        return;
      case 'PURCHASE_BILL':
        await api.purchases.deleteBill(id);
        return;
      case 'PURCHASE_ORDER':
        await api.purchases.deleteOrder(id);
        return;
      case 'PURCHASE_RETURN':
        await api.purchases.deleteReturn(id);
        return;
      case 'PAYMENT_IN':
      case 'PAYMENT_OUT':
        await api.payments.delete(id);
        return;
      case 'JOB_WORK_OUT':
        await api.jobWorkOut.delete(id);
        return;
      case 'EXPENSE':
        await api.expenses.delete(id);
        return;
      default:
        throw new Error(`Delete is not supported for ${rowContext.type}.`);
    }
  }

  // Local draft fallback (no backend UUID yet)
  switch (canonicalType) {
    case 'SALE_INVOICE': salesStorage.deleteSaleInvoice(id); break;
    case 'ESTIMATE': salesStorage.deleteEstimate(id); break;
    case 'SALE_ORDER': salesStorage.deleteSaleOrder(id); break;
    case 'DELIVERY_CHALLAN': salesStorage.deleteDeliveryChallan(id); break;
    case 'SALE_RETURN': salesStorage.deleteSaleReturn(id); break;
    case 'PROFORMA': salesStorage.deleteProforma(id); break;
    case 'PURCHASE_BILL': salesStorage.deletePurchaseBill(id); break;
    case 'PURCHASE_ORDER': salesStorage.deletePurchaseOrder(id); break;
    case 'PURCHASE_RETURN': salesStorage.deletePurchaseReturn(id); break;
    case 'PAYMENT_IN': salesStorage.deletePaymentIn(id); break;
    case 'PAYMENT_OUT': salesStorage.deletePaymentOut(id); break;
    case 'JOB_WORK_OUT': salesStorage.deleteJobWorkOut(id); break;
    case 'EXPENSE': salesStorage.deleteExpense(id); break;
    default: break;
  }
}

/**
 * Fetches full transaction record for View/Edit, Duplicate, Preview, or Convert when list row lacks line items.
 */
export async function loadFullPartyTransaction(rowContext) {
  if (!isUuid(rowContext?.id)) return rowContext;
  if (rowContext.canonicalType === 'PAYMENT_IN' || rowContext.canonicalType === 'PAYMENT_OUT') {
    const p = await api.payments.get(rowContext.id);
    const amt = Number(p?.amount ?? rowContext.total ?? 0);
    const allocMap = Array.isArray(p?.allocations)
      ? Object.fromEntries(p.allocations.filter((a) => a?.transactionId).map((a) => [a.transactionId, a.amount]))
      : (rowContext.allocations || {});
    return {
      ...rowContext,
      ...p,
      date: rowContext.date || p?.date,
      amount: amt,
      total: amt,
      receivedAmount: amt,
      paidAmount: amt,
      receivedPaid: amt,
      receiptNo: rowContext.receiptNo || rowContext.docNo || p?.paymentNumber || p?.reference || '',
      paymentType: rowContext.paymentType || p?.mode || 'Cash',
      paymentMode: rowContext.paymentMode || p?.mode || 'Cash',
      referenceNo: rowContext.referenceNo || p?.reference || '',
      description: rowContext.description || p?.notes || '',
      allocations: allocMap,
    };
  }
  if (rowContext.canonicalType === 'JOB_WORK_OUT') {
    const jw = await api.jobWorkOut.get(rowContext.id);
    return { ...rowContext, ...jw };
  }
  if (rowContext.canonicalType === 'EXPENSE') {
    const exp = await api.expenses.get(rowContext.id);
    return { ...rowContext, ...exp };
  }
  if (!salesStorage.needsFullDocument(rowContext)) return rowContext;
  const docType = salesStorage.resolveDocumentType(rowContext.canonicalType);
  if (!docType) return rowContext;
  const full = await salesStorage.fetchFullDocument(docType, rowContext.id);
  return { ...rowContext, ...full, canonicalType: rowContext.canonicalType, docType: rowContext.docType };
}
