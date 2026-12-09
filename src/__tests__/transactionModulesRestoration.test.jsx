// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authStore } from '../services/api';
import { MENU_CATALOG, MENU_KEY_MAP } from '../config/menuCatalog';
import PurchaseSubView from '../components/views/PurchaseSubView';
import CreatePurchaseBillFull from '../components/views/purchases/CreatePurchaseBillFull';
import CreateCreditNoteFull from '../components/views/sales/CreateCreditNoteFull';
import salesStorage from '../utils/salesStorage';
import itemsStorage from '../utils/itemsStorage';
import partiesStorage from '../utils/partiesStorage';
import ProductsTabSection from '../components/views/items/ProductsTabSection';
import { backendConnectivityManager, CONNECTIVITY_STATUS } from '../services/backendConnectivityManager';
import { PreviewProvider } from '../context/PreviewContext';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', email: 'superadmin@test.com', accountType: 'SUPER_ADMIN' },
    activeFirm: { id: '11111111-1111-1111-1111-111111111111', name: 'Main Firm' },
    firms: [{ id: '11111111-1111-1111-1111-111111111111', name: 'Main Firm' }],
    isDeveloper: false,
    isOwner: false,
    isSuperAdmin: true,
    isAdmin: false,
    isUser: false,
    hasMenuAccess: () => true,
    hasFirmPermission: () => true,
    hasPermission: () => true,
  }),
}));

describe('Transaction Modules Restoration & Role Sync', () => {
  let container;
  let root;

  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it('1. authStore.shouldSkipFirmSync distinguishes platform governance (Developer/Owner) vs tenant SUPER_ADMIN', () => {
    vi.spyOn(authStore, 'getAccountType').mockReturnValue('SUPER_ADMIN');
    vi.spyOn(authStore, 'getUser').mockReturnValue({ accountType: 'SUPER_ADMIN', role: 'ROLE_SUPER_ADMIN' });
    expect(authStore.shouldSkipFirmSync()).toBe(false);

    authStore.getAccountType.mockReturnValue('OWNER');
    authStore.getUser.mockReturnValue({ accountType: 'OWNER', role: 'ROLE_OWNER' });
    expect(authStore.shouldSkipFirmSync()).toBe(true);

    sessionStorage.setItem('taxzilla_view_as_session_id', '22222222-2222-2222-2222-222222222222');
    expect(authStore.shouldSkipFirmSync()).toBe(false);

    sessionStorage.clear();
    authStore.getAccountType.mockReturnValue('DEVELOPER');
    authStore.getUser.mockReturnValue({ accountType: 'DEVELOPER', role: 'ROLE_DEVELOPER' });
    expect(authStore.shouldSkipFirmSync()).toBe(true);
  });

  // GST Model Documents was taken out of the Sale menu (its catalog entry is commented out in menuCatalog.js since the
  // first commit); the page stays reachable at /gst-model-documents. The test followed the earlier menu.
  it('2. Menu catalog: create-debit-note alias; GST Model Documents not in the Sale menu', () => {
    const saleNode = MENU_CATALOG.find((m) => m.key === 'sale');
    expect(saleNode?.children?.length).toBeGreaterThan(0);
    expect(saleNode?.children?.some((c) => c.key === 'sale.gst-model-documents')).toBe(false);
    expect(MENU_KEY_MAP.get('create-debit-note')).toEqual({
      fullKey: 'purchase.purchase-return',
      parentKey: 'purchase',
    });
    expect(MENU_KEY_MAP.has('gst-model-documents')).toBe(false);
  });

  it('3. PurchaseSubView renders Purchase Return / Dr. Note with Debit Note actions instead of Sale Return', async () => {
    const sampleReturn = {
      id: '33333333-3333-3333-3333-333333333333',
      refNo: 'DN-0001',
      date: '01/12/2026',
      partyName: 'Supplier One',
      categoryName: 'Purchase Return',
      type: 'Debit Note',
      total: 500,
      receivedPaid: 500,
      balance: 0,
      status: 'Paid',
    };
    vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue(undefined);
    vi.spyOn(salesStorage, 'getPurchaseReturns').mockReturnValue([sampleReturn]);
    const onCreateDebitNote = vi.fn();

    await act(async () => {
      root.render(
        <PreviewProvider>
          <PurchaseSubView
            subRoute="purchase-return"
            onNavigateToCreateDebitNote={onCreateDebitNote}
          />
        </PreviewProvider>
      );
    });

    await vi.waitFor(() => {
      expect(container.textContent).toContain('Purchase Return / Dr. Note');
    }, { timeout: 3000 });
    expect(container.textContent).toContain('Add Debit Note');
    expect(container.textContent).toContain('DN-0001');
    expect(container.textContent).toContain('Supplier One');

    const addBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Add Debit Note')
    );
    expect(addBtn).toBeTruthy();
    await act(async () => {
      addBtn.click();
    });
    expect(onCreateDebitNote).toHaveBeenCalledTimes(1);
  });

  it('4. CreateCreditNoteFull in purchase-return mode saves Debit Note via savePurchaseReturn', async () => {
    vi.spyOn(partiesStorage, 'getParties').mockReturnValue([
      { id: '44444444-4444-4444-4444-444444444444', name: 'Metro Suppliers', phone: '9876543210', state: 'Karnataka' },
    ]);
    const savePrSpy = vi.spyOn(salesStorage, 'savePurchaseReturn').mockResolvedValue([]);
    const onSave = vi.fn();

    await act(async () => {
      root.render(
        <CreateCreditNoteFull
          mode="purchase-return"
          onSave={onSave}
          onClose={() => {}}
        />
      );
    });

    expect(container.textContent).toContain('Debit Note');
    const partyInput = container.querySelector('input[aria-label="Supplier"]');
    expect(partyInput).toBeTruthy();

    await act(async () => {
      partyInput.click();
    });
    await act(async () => {
      const option = Array.from(container.querySelectorAll('div.cursor-pointer')).find(
        (d) => d.textContent.includes('Metro Suppliers') && d.textContent.includes('9876543210')
      );
      expect(option).toBeTruthy();
      option.click();
    });

    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Save');
    await act(async () => {
      saveBtn.click();
    });

    await vi.waitFor(() => {
      expect(savePrSpy).toHaveBeenCalledTimes(1);
    });
    expect(savePrSpy.mock.calls[0][0].type).toBe('Debit Note');
    expect(savePrSpy.mock.calls[0][0].partyId).toBe('44444444-4444-4444-4444-444444444444');
  });

  it('5. CreatePurchaseBillFull captures billingAddress, shippingAddress, paidAmount, and defaults Credit bills to Unpaid', async () => {
    vi.spyOn(partiesStorage, 'getParties').mockReturnValue([
      {
        id: '55555555-5555-5555-5555-555555555555',
        name: 'Alpha Traders',
        phone: '9988776655',
        state: 'Karnataka',
        billingAddress: '12 MG Road, Bengaluru',
        shippingAddress: '45 Indiranagar, Bengaluru',
      },
    ]);
    const saveBillSpy = vi.spyOn(salesStorage, 'savePurchaseBill').mockResolvedValue([]);
    const onSave = vi.fn();

    await act(async () => {
      root.render(
        <CreatePurchaseBillFull
          onSave={onSave}
          onClose={() => {}}
        />
      );
    });

    const supplierInput = container.querySelector('input[aria-label="Supplier"]');
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    await act(async () => {
      setter.call(supplierInput, 'Alpha Traders');
      supplierInput.dispatchEvent(new Event('input', { bubbles: true }));
      supplierInput.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const billingBox = container.querySelector('textarea[aria-label="Billing Address"]');
    const shippingBox = container.querySelector('textarea[aria-label="Shipping Address"]');
    expect(billingBox.value).toBe('12 MG Road, Bengaluru');
    expect(shippingBox.value).toBe('45 Indiranagar, Bengaluru');

    const creditBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Mark as Credit')
    );
    await act(async () => {
      creditBtn.click();
    });

    const saveBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.trim() === 'Save');
    await act(async () => {
      saveBtn.click();
    });

    expect(saveBillSpy).toHaveBeenCalledTimes(1);
    const saved = saveBillSpy.mock.calls[0][0];
    expect(saved.paymentType).toBe('Credit');
    expect(saved.status).toBe('Unpaid');
    expect(saved.paidAmount).toBe(0);
    expect(saved.billingAddress).toBe('12 MG Road, Bengaluru');
    expect(saved.shippingAddress).toBe('45 Indiranagar, Bengaluru');
  });

  it('6. ProductsTabSection keeps prior-month Opening Stock and stock movements visible after backend history loads', async () => {
    const product = {
      id: '66666666-6666-6666-6666-666666666666',
      name: 'COOKIES',
      code: '47506392431',
      unit: 'NOS',
      category: 'General',
      openingStock: 20,
      qty: 20,
      stock: 20,
      purchasePrice: 35,
      salePrice: 45,
      salesPrice: 45,
      createdAt: '2026-11-15T10:00:00Z',
    };
    const backendHistory = [
      {
        id: '77777777-7777-7777-7777-777777777777',
        type: 'Opening Stock',
        refNo: 'OPN-001',
        name: 'Opening Stock',
        date: '2026-11-15',
        qty: 20,
        price: '₹ 35.00',
        status: 'Completed',
        godown: 'Main Godown',
      },
    ];
    vi.spyOn(itemsStorage, 'fetchStockHistory').mockResolvedValue(backendHistory);
    vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([]);
    vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([]);
    vi.spyOn(salesStorage, 'getDeliveryChallans').mockReturnValue([]);
    vi.spyOn(salesStorage, 'getSaleReturns').mockReturnValue([]);

    await act(async () => {
      root.render(
        <ProductsTabSection
          products={[product]}
          setProducts={() => {}}
          selectedProductId={product.id}
          setSelectedProductId={() => {}}
          transactions={{ [product.id]: backendHistory }}
          handleOpenAddProduct={() => {}}
          handleOpenEditProduct={() => {}}
          handleDeleteProduct={() => {}}
          setModalType={() => {}}
          dropdownOpenId={null}
          setDropdownOpenId={() => {}}
        />
      );
    });

    expect(container.textContent).toContain('OPN-001');
    expect(container.textContent).toContain('Total In: 20');
    expect(container.textContent).toContain('Closing Stock: 20');
    expect(container.textContent).not.toContain('No transactions found for this item');
  });

  it('7. backendConnectivityManager initial startup probe stays CONNECTING until first result without flashing restored banner', async () => {
    backendConnectivityManager.destroy();
    global.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: 'UP' }) });
    const reconnectedSpy = vi.fn();
    window.addEventListener('taxzilla:backend_reconnected', reconnectedSpy);

    const p = backendConnectivityManager.checkHealthNow({ initial: true });
    expect(backendConnectivityManager.getStatus()).toBe(CONNECTIVITY_STATUS.CONNECTING);
    await p;
    expect(backendConnectivityManager.getStatus()).toBe(CONNECTIVITY_STATUS.CONNECTED);
    expect(reconnectedSpy).not.toHaveBeenCalled();

    window.removeEventListener('taxzilla:backend_reconnected', reconnectedSpy);
    backendConnectivityManager.destroy();
  });

  it('8. JobWorkOutView displays single JOB-001 prefix without duplicating JOB-JOB-001', async () => {
    const { default: JobWorkOutView } = await import('../components/views/sales/JobWorkOutView');
    const apiModule = await import('../services/api');
    vi.spyOn(apiModule.api.jobWorkOut, 'list').mockResolvedValue([]);
    vi.spyOn(apiModule.api.jobWorkOut, 'getNextNumber').mockResolvedValue('JOB-001');

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/sales/job-work-out?create=true']}>
          <JobWorkOutView />
        </MemoryRouter>
      );
    });
    await act(async () => {});
    await act(async () => {});

    expect(container.textContent).toContain('JOB-001');
    expect(container.textContent).not.toContain('JOB-JOB-');

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
