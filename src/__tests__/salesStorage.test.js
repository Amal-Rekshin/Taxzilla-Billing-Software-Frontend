import { describe, it, expect, beforeEach, beforeAll, vi } from 'vitest';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    default: {
      ...actual.default,
      sales: {
        createInvoice: vi.fn().mockImplementation((payload) => {
          const tot = payload.lines?.reduce((sum, l) => sum + (l.rate * l.quantity), 0) || payload.total || 0;
          return Promise.resolve({ id: 'mock-inv-id', total: tot, balance: tot, ...payload });
        }),
        updateInvoice: vi.fn().mockImplementation((id, payload) => {
          const tot = payload.lines?.reduce((sum, l) => sum + (l.rate * l.quantity), 0) || payload.total || 0;
          return Promise.resolve({ id, total: tot, balance: tot, ...payload });
        }),
        deleteInvoice: vi.fn().mockResolvedValue(true),
        cancelInvoice: vi.fn().mockResolvedValue(true),
        listInvoices: vi.fn().mockResolvedValue({ content: [] }),
        createEstimate: vi.fn().mockImplementation((payload) => {
          const tot = payload.lines?.reduce((sum, l) => sum + (l.rate * l.quantity), 0) || payload.total || 0;
          return Promise.resolve({ id: 'mock-est-id', total: tot, balance: tot, ...payload });
        }),
        updateEstimate: vi.fn().mockImplementation((id, payload) => {
          const tot = payload.lines?.reduce((sum, l) => sum + (l.rate * l.quantity), 0) || payload.total || 0;
          return Promise.resolve({ id, total: tot, balance: tot, ...payload });
        }),
        deleteEstimate: vi.fn().mockResolvedValue(true),
        listEstimates: vi.fn().mockResolvedValue({ content: [] }),
        createOrder: vi.fn().mockImplementation((payload) => Promise.resolve({ id: 'mock-order-id', ...payload })),
        updateOrder: vi.fn().mockImplementation((id, payload) => Promise.resolve({ id, ...payload })),
        deleteOrder: vi.fn().mockResolvedValue(true),
        listOrders: vi.fn().mockResolvedValue({ content: [] }),
        createChallan: vi.fn().mockImplementation((payload) => Promise.resolve({ id: 'mock-challan-id', ...payload })),
        updateChallan: vi.fn().mockImplementation((id, payload) => Promise.resolve({ id, ...payload })),
        deleteChallan: vi.fn().mockResolvedValue(true),
        listChallans: vi.fn().mockResolvedValue({ content: [] }),
      },
      purchases: {
        createBill: vi.fn().mockImplementation((payload) => Promise.resolve({ id: 'mock-bill-id', ...payload })),
        updateBill: vi.fn().mockImplementation((id, payload) => Promise.resolve({ id, ...payload })),
        deleteBill: vi.fn().mockResolvedValue(true),
        listBills: vi.fn().mockResolvedValue({ content: [] }),
        createOrder: vi.fn().mockImplementation((payload) => Promise.resolve({ id: 'mock-porder-id', ...payload })),
        deleteOrder: vi.fn().mockResolvedValue(true),
        deleteReturn: vi.fn().mockResolvedValue(true),
        convertOrderToBill: vi.fn().mockResolvedValue(true),
      },
      payments: {
        create: vi.fn().mockImplementation((payload) => Promise.resolve({ id: 'mock-pay-id', ...payload })),
        delete: vi.fn().mockResolvedValue(true),
        list: vi.fn().mockResolvedValue({ content: [] }),
      },
      expenses: {
        create: vi.fn().mockImplementation((payload) => Promise.resolve({ id: 'mock-exp-id', ...payload })),
        delete: vi.fn().mockResolvedValue(true),
        list: vi.fn().mockResolvedValue({ content: [] }),
      },
    },
    authStore: {
      getToken: vi.fn().mockReturnValue('mock-token'),
      setToken: vi.fn(),
      getBusinessId: vi.fn().mockReturnValue('mock-business-id'),
      setBusinessId: vi.fn(),
      getUser: vi.fn().mockReturnValue({ id: 'mock-user', email: 'admin@taxzilla.in', accountType: 'ADMIN', roleId: 'ROLE_ADMIN' }),
      setUser: vi.fn(),
      clear: vi.fn(),
    },
  };
});

beforeAll(() => {
  if (typeof globalThis.window === 'undefined') {
    globalThis.window = {
      dispatchEvent: () => true,
      addEventListener: () => {},
      removeEventListener: () => {},
    };
  }
  if (typeof globalThis.CustomEvent === 'undefined') {
    globalThis.CustomEvent = class CustomEvent {
      constructor(type, eventInitDict) {
        this.type = type;
        this.detail = eventInitDict?.detail;
      }
    };
  }
  if (typeof globalThis.sessionStorage === 'undefined') {
    let store = {};
    globalThis.sessionStorage = {
      getItem: (key) => store[key] || null,
      setItem: (key, val) => { store[key] = String(val); },
      removeItem: (key) => { delete store[key]; },
      clear: () => { store = {}; },
    };
  }
});

import salesStorage, {
  mapFrontendVoucherToBackend,
  mapBackendTransactionToFrontend,
  cleanNumberStr,
  sanitizeDraftRow,
  sanitizeDraftRows,
  deduplicateRecords,
  getDocumentNumber,
} from '../utils/salesStorage';
import api, { isJwtExpired } from '../services/api';

describe('salesStorage - Job Work Out & KEYS', () => {
  beforeEach(() => {
    salesStorage.setJobWorkOuts([]);
  });

  it('exposes KEYS object with all required sales and purchase keys', () => {
    expect(salesStorage.KEYS).toBeDefined();
    expect(salesStorage.KEYS.JOB_WORK_OUT).toBe('jobWorkOut');
    expect(salesStorage.KEYS.INVOICES).toBe('invoices');
    expect(salesStorage.KEYS.ESTIMATES).toBe('estimates');
    expect(salesStorage.KEYS.PROFORMAS).toBe('proformas');
    expect(salesStorage.KEYS.PAYMENTS_IN).toBe('paymentsIn');
    expect(salesStorage.KEYS.SALE_ORDERS).toBe('saleOrders');
    expect(salesStorage.KEYS.DELIVERY_CHALLANS).toBe('deliveryChallans');
    expect(salesStorage.KEYS.SALE_RETURNS).toBe('saleReturns');
    expect(salesStorage.KEYS.PURCHASE_BILLS).toBe('purchaseBills');
    expect(salesStorage.KEYS.PURCHASE_ORDERS).toBe('purchaseOrders');
    expect(salesStorage.KEYS.PAYMENTS_OUT).toBe('paymentsOut');
    expect(salesStorage.KEYS.EXPENSES).toBe('expenses');
  });

  it('getJobWorkOuts and getJobWorkOut functions exist and return an array', () => {
    expect(typeof salesStorage.getJobWorkOuts).toBe('function');
    expect(typeof salesStorage.getJobWorkOut).toBe('function');
    expect(salesStorage.getJobWorkOuts()).toEqual([]);
    expect(salesStorage.getJobWorkOut()).toEqual([]);
  });

  it('saveJobWorkOut adds new challan and emits update event', () => {
    const dispatchSpy = vi.spyOn(globalThis.window, 'dispatchEvent');

    const newChallan = {
      id: 101,
      partyName: 'ABC Textiles',
      jobNo: 'JW-101',
      finishedGood: 'Processed Cotton',
      grandTotalCost: 5000,
      status: 'In Progress',
    };

    const result = salesStorage.saveJobWorkOut(newChallan);
    expect(result).toHaveLength(1);
    expect(result[0].partyName).toBe('ABC Textiles');
    expect(salesStorage.getJobWorkOuts()).toHaveLength(1);

    expect(dispatchSpy).toHaveBeenCalled();
    const event = dispatchSpy.mock.calls[0][0];
    expect(event.type).toBe('taxzilla_sales_data_updated');
    expect(event.detail.key).toBe('jobWorkOut');

    dispatchSpy.mockRestore();
  });

  it('saveJobWorkOut updates existing challan by id without duplicating', () => {
    salesStorage.saveJobWorkOut({ id: 101, partyName: 'ABC Textiles', status: 'In Progress' });
    salesStorage.saveJobWorkOut({ id: 101, partyName: 'ABC Textiles', status: 'Completed' });

    const current = salesStorage.getJobWorkOuts();
    expect(current).toHaveLength(1);
    expect(current[0].status).toBe('Completed');
  });

  it('deleteJobWorkOut removes challan by id', () => {
    salesStorage.saveJobWorkOut({ id: 101, partyName: 'ABC Textiles' });
    salesStorage.saveJobWorkOut({ id: 102, partyName: 'XYZ Garments' });
    expect(salesStorage.getJobWorkOuts()).toHaveLength(2);

    salesStorage.deleteJobWorkOut(101);
    const remaining = salesStorage.getJobWorkOuts();
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe(102);
  });
});

describe('isJwtExpired helper', () => {
  it('returns true for null, undefined, or empty token', () => {
    expect(isJwtExpired(null)).toBe(true);
    expect(isJwtExpired(undefined)).toBe(true);
    expect(isJwtExpired('')).toBe(true);
  });

  it('returns true for expired token', () => {
    const expiredPayload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 300 })).toString('base64');
    const token = `header.${expiredPayload}.signature`;
    expect(isJwtExpired(token)).toBe(true);
  });

  it('returns false for token expiring well into the future', () => {
    const futurePayload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64');
    const token = `header.${futurePayload}.signature`;
    expect(isJwtExpired(token)).toBe(false);
  });
});

describe('salesStorage - Sale Invoices & DTO Mappers', () => {
  beforeEach(() => {
    salesStorage.setSaleInvoices([]);
  });

  it('mapFrontendVoucherToBackend formats ISO date and sanitizes state code', () => {
    const voucher = {
      date: '24/10/2026',
      dueDate: '30/10/2026',
      party: 'Acme Traders',
      partyId: '77777777-7777-4777-8777-777777777777',
      stateOfSupply: 'Karnataka',
      received: '500',
      paymentMode: 'Cash',
      rows: [
        {
          item: 'Widget Pro',
          qty: 2,
          pricePerUnit: '100',
          taxPercent: 18,
        },
      ],
    };

    const backendReq = mapFrontendVoucherToBackend(voucher);
    expect(backendReq.date).toBe('2026-10-24');
    expect(backendReq.dueDate).toBe('2026-10-30');
    expect(backendReq.placeOfSupplyStateCode).toBe('29');
    expect(backendReq.lines).toHaveLength(1);
    expect(backendReq.lines[0].itemName).toBe('Widget Pro');
    expect(backendReq.lines[0].quantity).toBe(2);
    expect(backendReq.lines[0].rate).toBe(100);
    expect(backendReq.receivedNow).toEqual({ amount: 500, mode: 'CASH' });
  });

  it('mapBackendTransactionToFrontend formats fields for table presentation', () => {
    const backendTx = {
      id: 'c905357b-f478-4ae4-949e-317cdc7fd733',
      prefix: 'INV-',
      number: '001',
      date: '2026-10-24',
      dueDate: '2026-10-30',
      partyName: 'Alpha Corp',
      total: 1180,
      paidAmount: 500,
      balance: 680,
      status: 'PARTIAL',
      lines: [
        {
          id: 'line-1',
          itemName: 'Item A',
          quantity: 2,
          rate: 500,
          taxRate: 18,
          lineTotal: 1180,
        },
      ],
    };

    const frontendInv = mapBackendTransactionToFrontend(backendTx);
    expect(frontendInv.id).toBe('c905357b-f478-4ae4-949e-317cdc7fd733');
    expect(frontendInv.docNo).toBe('INV-001');
    expect(frontendInv.invoiceNum).toBe('001');
    expect(frontendInv.party).toBe('Alpha Corp');
    expect(frontendInv.customerName).toBe('Alpha Corp');
    expect(frontendInv.status).toBe('Partial');
    expect(frontendInv.total).toBe(1180);
    expect(frontendInv.received).toBe(500);
    expect(frontendInv.balance).toBe(680);
    expect(frontendInv.rows).toHaveLength(1);
  });

  it('saveSaleInvoice saves and deduplicates correctly without creating duplicate entries', async () => {
    salesStorage.setSaleInvoices([]);
    const inv1 = {
      id: 'inv-101',
      docNo: 'INV-101',
      party: 'Beta Logistics',
      total: 2500,
      status: 'Unpaid',
    };

    await salesStorage.saveSaleInvoice(inv1);
    expect(salesStorage.getSaleInvoices()).toHaveLength(1);

    // Call save again with same docNo
    await salesStorage.saveSaleInvoice({
      ...inv1,
      total: 2800,
    });

    const list = salesStorage.getSaleInvoices();
    expect(list).toHaveLength(1);
    expect(list[0].total).toBe(2800);
  });

  it('cancelSaleInvoice updates status to Cancelled and zeroes balance', () => {
    salesStorage.setSaleInvoices([
      { id: 'inv-201', docNo: 'INV-201', party: 'Gamma Traders', total: 5000, balance: 5000, status: 'Unpaid' },
    ]);

    const updated = salesStorage.cancelSaleInvoice('inv-201');
    expect(updated).toHaveLength(1);
    expect(updated[0].status).toBe('Cancelled');
    expect(updated[0].balance).toBe(0);
  });

  it('deleteSaleInvoice removes invoice and records it in taxzilla_recycle_bin', () => {
    sessionStorage.clear();
    salesStorage.setSaleInvoices([
      { id: 'inv-301', docNo: 'INV-301', party: 'Delta Corp', total: 4200, status: 'Unpaid' },
      { id: 'inv-302', docNo: 'INV-302', party: 'Epsilon Ltd', total: 1500, status: 'Paid' },
    ]);

    const remaining = salesStorage.deleteSaleInvoice('inv-301');
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe('inv-302');

    const bin = JSON.parse(sessionStorage.getItem('taxzilla_recycle_bin') || '[]');
    expect(bin).toHaveLength(1);
    expect(bin[0].refNo).toBe('INV-301');
    expect(bin[0].txnType).toBe('Sale');
  });

  it('deleteEstimate and deletePurchaseBill remove items and populate recycle bin', () => {
    sessionStorage.clear();
    salesStorage.setEstimates([
      { id: 'est-1', refNo: 'EST-001', partyName: 'Zeta Inc', total: 1200 },
    ]);
    salesStorage.setPurchaseBills([
      { id: 'bill-1', billNo: 'BILL-001', partyName: 'Vendor X', total: 9900 },
    ]);

    const estRemaining = salesStorage.deleteEstimate('est-1');
    expect(estRemaining).toHaveLength(0);

    const billsRemaining = salesStorage.deletePurchaseBill('bill-1');
    expect(billsRemaining).toHaveLength(0);

    const bin = JSON.parse(sessionStorage.getItem('taxzilla_recycle_bin') || '[]');
    expect(bin).toHaveLength(2);
    expect(bin.map(b => b.refNo)).toContain('EST-001');
    expect(bin.map(b => b.refNo)).toContain('BILL-001');
  });

  it('getNextSaleInvoiceNumber correctly calculates next sequential invoice number', () => {
    salesStorage.setSaleInvoices([]);
    expect(salesStorage.getNextSaleInvoiceNumber()).toBe('INV-0001');

    salesStorage.setSaleInvoices([
      { id: '1', docNo: 'INV-0001' },
      { id: '2', docNo: 'INV-0002' },
    ]);
    expect(salesStorage.getNextSaleInvoiceNumber()).toBe('INV-0003');
    expect(salesStorage.getNextSaleInvoiceNumber(1)).toBe('INV-0004');

    // Custom prefix detection
    salesStorage.setSaleInvoices([
      { id: '10', docNo: 'TX-0050' },
    ]);
    expect(salesStorage.getNextSaleInvoiceNumber()).toBe('TX-0051');
  });

  it('mapBackendTransactionToFrontend avoids duplicate prefix when tx.number already has prefix', () => {
    const tx = {
      id: 'tx-uuid-1',
      prefix: 'INV-',
      number: 'INV-0005',
      date: '2026-10-24',
      total: 500,
    };
    const mapped = mapBackendTransactionToFrontend(tx);
    expect(mapped.docNo).toBe('INV-0005');
    expect(mapped.invoiceNo).toBe('INV-0005');
  });

  it('saveSaleInvoice updates existing sale in-place without duplicating', async () => {
    salesStorage.setSaleInvoices([
      {
        id: 'inv-101',
        docNo: 'INV-0001',
        party: 'Ramesh Stores',
        total: 1000,
        status: 'Unpaid',
      },
    ]);

    // User edits the transaction: updates party, total, and status
    await salesStorage.saveSaleInvoice({
      id: 'inv-101',
      docNo: 'INV-0001',
      party: 'Ramesh Stores & Co',
      total: 1500,
      received: 1500,
      balance: 0,
      status: 'Paid',
    });

    const updatedList = salesStorage.getSaleInvoices();
    expect(updatedList).toHaveLength(1);
    expect(updatedList[0].party).toBe('Ramesh Stores & Co');
    expect(updatedList[0].total).toBe(1500);
    expect(updatedList[0].status).toBe('Paid');
  });

  it('saveSaleInvoice updates existing sale when document number is edited using originalRecordId / origDocNo', async () => {
    salesStorage.setSaleInvoices([
      {
        id: 'inv-202',
        docNo: 'INV-0001',
        origDocNo: 'INV-0001',
        party: 'Beta Traders',
        total: 2000,
        status: 'Unpaid',
      },
    ]);

    // User changes document number from INV-0001 to INV-9999
    await salesStorage.saveSaleInvoice({
      id: 'inv-202',
      originalRecordId: 'inv-202',
      origDocNo: 'INV-0001',
      docNo: 'INV-9999',
      party: 'Beta Traders Updated',
      total: 3500,
      status: 'Unpaid',
    });

    const updatedList = salesStorage.getSaleInvoices();
    expect(updatedList).toHaveLength(1);
    expect(updatedList[0].docNo).toBe('INV-9999');
    expect(updatedList[0].party).toBe('Beta Traders Updated');
    expect(updatedList[0].total).toBe(3500);
  });

  it('cleanNumberStr and sanitizeDraftRow strip currency symbols like ₹ and format numbers cleanly', () => {
    expect(cleanNumberStr('₹ 1,500.50')).toBe('1500.50');
    expect(cleanNumberStr('₹ 0.00')).toBe('0.00');
    expect(cleanNumberStr(null)).toBe('');
    expect(cleanNumberStr(250)).toBe('250');

    const sanitized = sanitizeDraftRow({
      id: 1,
      item: 'Laptop Stand',
      pricePerUnit: '₹ 1,200.00',
      qty: '2',
      amount: '₹ 2,400.00',
      taxPercent: '18%',
      discountPercent: '5%',
    });

    expect(sanitized.pricePerUnit).toBe('1200.00');
    expect(sanitized.rate).toBe(1200);
    expect(sanitized.qty).toBe(2);
    expect(sanitized.taxPercent).toBe('18');
    expect(sanitized.discountPercent).toBe('5');
    expect(sanitized.amount).toBe('2400.00');
  });

  it('saveSaleInvoice preserves updated total and balance when roundOff is enabled', async () => {
    salesStorage.setSaleInvoices([]);
    const initialInv = {
      id: 'inv-rek-0006',
      docNo: 'INV-0006',
      party: 'Rek',
      total: 36.75,
      balance: 36.75,
      status: 'Unpaid',
      isRoundOff: false,
    };
    await salesStorage.saveSaleInvoice(initialInv);

    // Edit and save with Round Off applied
    const updatedWithRoundOff = {
      ...initialInv,
      total: 37.00,
      grandTotal: 37.00,
      balance: 37.00,
      isRoundOff: true,
      applyRoundOff: true,
      roundOffAmount: 0.25,
    };
    await salesStorage.saveSaleInvoice(updatedWithRoundOff);

    const list = salesStorage.getSaleInvoices();
    expect(list).toHaveLength(1);
    expect(list[0].total).toBe(37.00);
    expect(list[0].balance).toBe(37.00);
    expect(list[0].isRoundOff).toBe(true);
  });

  it('mapFrontendVoucherToBackend sets applyRoundOff correctly', () => {
    const payload = mapFrontendVoucherToBackend({
      party: 'Rek',
      partyId: '77777777-7777-4777-8777-777777777777',
      isRoundOff: true,
      total: 37.00,
      rows: [{ item: 'Service A', qty: 1, rate: 35, taxRate: 5 }],
    });
    expect(payload.applyRoundOff).toBe(true);

    const payloadOff = mapFrontendVoucherToBackend({
      party: 'Rek',
      partyId: '77777777-7777-4777-8777-777777777777',
      isRoundOff: false,
      total: 36.75,
      rows: [{ item: 'Service A', qty: 1, rate: 35, taxRate: 5 }],
    });
    expect(payloadOff.applyRoundOff).toBe(false);
  });

  it('mapBackendTransactionToFrontend assigns unique row IDs when multiple lines share the same item', () => {
    const backendTx = {
      id: 'tx-unique-rows-test',
      prefix: 'SO-',
      number: '1',
      partyName: 'Rek',
      lines: [
        { id: 'line-uuid-1', itemId: 'item-cake-uuid', itemName: 'CAKE', quantity: 3, rate: 35, lineTotal: 105 },
        { id: 'line-uuid-2', itemId: 'item-cake-uuid', itemName: 'CAKE', quantity: 3, rate: 35, lineTotal: 105 },
      ],
    };
    const mapped = mapBackendTransactionToFrontend(backendTx);
    expect(mapped.rows).toHaveLength(2);
    expect(mapped.rows[0].id).not.toBe(mapped.rows[1].id);
    expect(mapped.rows[0].id).toBe('line-uuid-1');
    expect(mapped.rows[1].id).toBe('line-uuid-2');
    expect(mapped.rows[0].itemId).toBe('item-cake-uuid');
    expect(mapped.rows[1].itemId).toBe('item-cake-uuid');
  });

  it('sanitizeDraftRows guarantees unique row IDs when duplicate row IDs exist in draft/import', () => {
    const duplicateRows = [
      { id: 'cake-item-id', item: 'CAKE', qty: 3, pricePerUnit: '35', count: '19' },
      { id: 'cake-item-id', item: 'CAKE', qty: 3, pricePerUnit: '35', count: '16' },
    ];
    const sanitized = sanitizeDraftRows(duplicateRows);
    expect(sanitized).toHaveLength(2);
    expect(sanitized[0].id).not.toBe(sanitized[1].id);
    expect(sanitized[0].count).toBe('19');
    expect(sanitized[1].count).toBe('16');
  });

  describe('Sale Order sequential numbering', () => {
    it('generates next sequential order number when previous orders exist', () => {
      salesStorage.setSaleOrders([
        { id: 1, orderNo: 'SO- 1', partyName: 'Customer A' },
      ]);

      expect(salesStorage.getNextSaleOrderRawNumber()).toBe('2');
      expect(salesStorage.getNextSaleOrderNumber()).toBe('SO- 002');
      expect(salesStorage.getNextSaleOrderRawNumber(1)).toBe('3');
    });
  });

  describe('Delivery Challan sequential numbering & persistence', () => {
    beforeEach(() => {
      salesStorage.setDeliveryChallans([]);
    });

    it('generates next sequential delivery challan number when previous challans exist', () => {
      salesStorage.setDeliveryChallans([
        { id: 'dc-uuid-1', challanNo: 'DC-0001', partyName: 'Customer Alpha' },
        { id: 'dc-uuid-2', challanNo: 'DC-0002', partyName: 'Customer Beta' },
      ]);

      expect(salesStorage.getNextDeliveryChallanRawNumber()).toBe('3');
      expect(salesStorage.getNextDeliveryChallanNumber()).toBe('DC-0003');
      expect(salesStorage.getNextDeliveryChallanRawNumber(1)).toBe('4');
      expect(salesStorage.getNextDeliveryChallanNumber(1)).toBe('DC-0004');
    });

    it('saveDeliveryChallan creates a new record and invokes api.sales.createChallan', async () => {
      const mockCreated = {
        id: '22222222-2222-2222-2222-222222222222',
        prefix: 'DC-',
        number: '0003',
        type: 'DELIVERY_CHALLAN',
        date: '2026-10-26',
        partyName: 'Test Receiver',
        total: 1500,
        lines: [
          { id: 'line-1', itemName: 'Widget X', quantity: 5, rate: 300, lineTotal: 1500 },
        ],
      };
      const apiSpy = vi.spyOn(api.sales, 'createChallan').mockResolvedValue(mockCreated);

      const saved = await salesStorage.saveDeliveryChallan({
        challanNo: 'DC-0003',
        partyName: 'Test Receiver',
        partyId: '77777777-7777-4777-8777-777777777777',
        date: '26/10/2026',
        rows: [{ item: 'Widget X', qty: 5, pricePerUnit: '300' }],
      });

      expect(apiSpy).toHaveBeenCalledTimes(1);
      const list = salesStorage.getDeliveryChallans();
      expect(list.some((c) => c.id === '22222222-2222-2222-2222-222222222222')).toBe(true);
      expect(saved.id).toBe('22222222-2222-2222-2222-222222222222');
      expect(saved.status).toBe('Delivered');
      apiSpy.mockRestore();
    });

    it('saveDeliveryChallan updates an existing record when originalRecordId matches', async () => {
      const existingId = '33333333-3333-3333-3333-333333333333';
      salesStorage.setDeliveryChallans([
        { id: existingId, challanNo: 'DC-0005', partyName: 'Original Party', total: 500, status: 'Delivered' },
      ]);

      const mockUpdated = {
        id: existingId,
        prefix: 'DC-',
        number: '0005',
        type: 'DELIVERY_CHALLAN',
        date: '2026-10-26',
        partyName: 'Updated Party',
        total: 800,
        lines: [{ id: 'line-1', itemName: 'Widget Y', quantity: 2, rate: 400, lineTotal: 800 }],
      };
      const apiSpy = vi.spyOn(api.sales, 'updateChallan').mockResolvedValue(mockUpdated);

      const saved = await salesStorage.saveDeliveryChallan({
        originalRecordId: existingId,
        challanNo: 'DC-0005',
        partyName: 'Updated Party',
        partyId: '77777777-7777-4777-8777-777777777777',
        rows: [{ item: 'Widget Y', qty: 2, pricePerUnit: '400' }],
      });

      expect(apiSpy).toHaveBeenCalledWith(existingId, expect.anything());
      const list = salesStorage.getDeliveryChallans();
      const updated = list.find((c) => c.id === existingId);
      expect(updated).toBeDefined();
      expect(updated.partyName).toBe('Updated Party');
      apiSpy.mockRestore();
    });

    it('deleteDeliveryChallan removes the record and calls api.sales.deleteChallan', async () => {
      const deleteId = '44444444-4444-4444-4444-444444444444';
      salesStorage.setDeliveryChallans([
        { id: deleteId, challanNo: 'DC-0006', partyName: 'To Delete' },
      ]);

      const deleteSpy = vi.spyOn(api.sales, 'deleteChallan').mockResolvedValue({});
      await salesStorage.deleteDeliveryChallan(deleteId);

      expect(deleteSpy).toHaveBeenCalledWith(deleteId);
      const list = salesStorage.getDeliveryChallans();
      expect(list.some((c) => c.id === deleteId)).toBe(false);
      deleteSpy.mockRestore();
    });
  });

  describe('Sequential Number Generation for Estimates and Proformas', () => {
    it('generates next estimate number and raw number accurately', () => {
      salesStorage.setEstimates([
        { id: 'est-1', refNo: 'EST-001', estimateNumber: '1' },
        { id: 'est-2', refNo: 'EST-002', estimateNumber: '2' },
      ]);

      expect(salesStorage.getNextEstimateNumber()).toBe('EST-003');
      expect(salesStorage.getNextEstimateRawNumber()).toBe('3');
      expect(salesStorage.getNextEstimateNumber(1)).toBe('EST-004');
    });

    it('generates next proforma number and raw number accurately', () => {
      salesStorage.setProformas([
        { id: 'prof-1', proformaNo: 'PI-005', docNo: 'PI-005' },
        { id: 'prof-2', proformaNo: 'PI-006', docNo: 'PI-006' },
      ]);

      expect(salesStorage.getNextProformaNumber()).toBe('PI-007');
      expect(salesStorage.getNextProformaRawNumber()).toBe('7');
      expect(salesStorage.getNextProformaNumber(2)).toBe('PI-009');
    });

    it('generates next pos bill number and saves pos sale record accurately', async () => {
      const billNo = salesStorage.getNextPosBillNumber();
      expect(billNo).toBe('POS-0001');

      const posRecord = {
        billNo,
        customerName: 'Cash Customer',
        billDate: '26/10/2026',
        billTime: '02:45 PM',
        totalAmount: 250,
        amountReceived: 250,
        paymentMode: 'Cash',
        items: [
          {
            id: 1,
            itemName: 'Widget Test',
            itemCode: 'WID-01',
            qty: 2,
            priceWithoutTax: 125,
            total: 250,
          },
        ],
      };

      await salesStorage.savePosSale(posRecord);
      const posSales = salesStorage.getPosSales();
      expect(posSales.length).toBeGreaterThanOrEqual(1);
      expect(posSales[0].billNo).toBe('POS-0001');

      const nextBillNo = salesStorage.getNextPosBillNumber();
      expect(nextBillNo).toBe('POS-0002');
    });

    it('getNextPurchaseBillNumber correctly calculates sequential purchase bill numbers', () => {
      salesStorage.setPurchaseBills([]);
      expect(salesStorage.getNextPurchaseBillNumber()).toBe('PUR-0001');
      expect(salesStorage.getNextPurchaseBillNumber(1)).toBe('PUR-0002');
      expect(salesStorage.getNextPurchaseBillRawNumber()).toBe('1');
      expect(salesStorage.getNextPurchaseBillRawNumber(2)).toBe('3');

      salesStorage.setPurchaseBills([
        { id: '1', billNo: 'PUR-0001' },
        { id: '2', billNo: 'PUR-0002' },
      ]);
      expect(salesStorage.getNextPurchaseBillNumber()).toBe('PUR-0003');
      expect(salesStorage.getNextPurchaseBillNumber(1)).toBe('PUR-0004');
      expect(salesStorage.getNextPurchaseBillRawNumber()).toBe('3');

      // Custom prefix detection e.g. PB-
      salesStorage.setPurchaseBills([
        { id: '10', billNumber: 'PB-0050' },
      ]);
      expect(salesStorage.getNextPurchaseBillNumber()).toBe('PB-0051');
      expect(salesStorage.getNextPurchaseBillNumber(2)).toBe('PB-0053');
    });

    it('deduplicateRecords removes duplicate items by document number across schemas', () => {
      const records = [
        { id: 'uuid-1', refNo: 'EST-001', total: 424.8, partyName: 'Client Rekshin' },
        { id: 'uuid-2', refNo: 'EST-001', total: 424.8, partyName: 'Client Rekshin' },
        { id: 'uuid-3', estimateNo: 'EST-002', total: 100, partyName: 'Party B' },
        { id: 1730000000, docNo: 'EST-002', total: 100, partyName: 'Party B' },
      ];

      const deduped = deduplicateRecords(records);
      expect(deduped.length).toBe(2);
      expect(deduped.map((x) => getDocumentNumber(x))).toEqual(['EST-001', 'EST-002']);
    });

    it('saveEstimate updates existing estimate rather than inserting duplicates when document number matches', async () => {
      salesStorage.setEstimates([]);
      
      const est1 = {
        id: 1730000001,
        refNo: 'EST-001',
        estimateNumber: 'EST-001',
        docNo: 'EST-001',
        total: 424.8,
        partyName: 'Client Rekshin',
      };
      await salesStorage.saveEstimate(est1);

      const est2 = {
        id: 1730000002,
        refNo: 'EST-001',
        estimateNo: 'EST-001',
        docNo: 'EST-001',
        total: 500.0,
        partyName: 'Client Rekshin',
      };
      await salesStorage.saveEstimate(est2);

      const allEstimates = salesStorage.getEstimates();
      expect(allEstimates.length).toBe(1);
      expect(allEstimates[0].refNo).toBe('EST-001');
      expect(allEstimates[0].total).toBe(500.0);
    });
  });
});



