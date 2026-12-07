// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api, { authStore } from '../services/api';
import accountsStorage from '../utils/accountsStorage';
import partiesStorage from '../utils/partiesStorage';
import salesStorage, { mapFrontendVoucherToBackend } from '../utils/salesStorage';
import InvoiceSummary from '../components/views/sales/InvoiceSummary';
import PurchaseBillsView from '../components/views/purchases/PurchaseBillsView';
import CreatePaymentInModal from '../components/views/sales/CreatePaymentInModal';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
  });
};

describe('Cheque payment creation & propagation flows', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    vi.restoreAllMocks();
    vi.spyOn(authStore, 'getToken').mockReturnValue('test-token');
    vi.spyOn(authStore, 'getBusinessId').mockReturnValue('11111111-1111-4111-8111-111111111111');
    vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
    vi.spyOn(authStore, 'hasBusiness').mockReturnValue(true);
    accountsStorage.saveAccounts([
      { id: 'aaaa1111-1111-4111-8111-aaaaaaaaaaaa', name: 'HDFC Current', type: 'BANK', currentBalance: 5000 },
      { id: 'bbbb2222-2222-4222-8222-bbbbbbbbbbbb', name: 'Cash in Hand', type: 'CASH', currentBalance: 2000 },
    ]);
    partiesStorage.saveParties([
      { id: 'cccc3333-3333-4333-8333-cccccccccccc', name: 'Acme Vendor', type: 'VENDOR', balance: '0' },
      { id: 'dddd4444-4444-4444-8444-dddddddddddd', name: 'Guna Traders', type: 'CUSTOMER', balance: '0' },
    ]);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('mapFrontendVoucherToBackend sends receivedNow.mode=CHEQUE and cheque reference', () => {
    const payload = mapFrontendVoucherToBackend({
      partyId: 'dddd4444-4444-4444-8444-dddddddddddd',
      partyName: 'Guna Traders',
      date: '01/12/2026',
      docNo: 'INV-0010',
      paymentType: 'Cheque',
      chequeRefNo: 'CHQ-554433',
      received: 1500,
      rows: [{ item: 'Service', qty: 1, pricePerUnit: 1500 }],
    });

    expect(payload.paymentMode).toBe('CHEQUE');
    expect(payload.receivedNow).toEqual(
      expect.objectContaining({
        amount: 1500,
        mode: 'CHEQUE',
        reference: 'CHQ-554433',
      })
    );
  });

  it('InvoiceSummary auto-enables Received when Payment Type changes to Cheque', async () => {
    const updateCurrentTab = vi.fn();
    const setPaymentType = vi.fn();

    await act(async () => {
      root.render(
        <InvoiceSummary
          currentTab={{
            id: 'tab-1',
            rows: [{ item: 'Consulting', qty: 1, pricePerUnit: 1000 }],
            saleType: 'Credit',
          }}
          updateCurrentTab={updateCurrentTab}
          settings={{ linkPaymentsInvoices: true }}
          saleType="Credit"
          paymentType="Cash"
          setPaymentType={setPaymentType}
          chequeRefNo=""
          setChequeRefNo={vi.fn()}
          showTermsInput={false}
          setShowTermsInput={vi.fn()}
          terms=""
          setTerms={vi.fn()}
          showDescInput={false}
          setShowDescInput={vi.fn()}
          description=""
          setDescription={vi.fn()}
          uploadedImages={[]}
          imageInputRef={{ current: null }}
          handleImageUpload={vi.fn()}
          uploadedDocs={[]}
          docInputRef={{ current: null }}
          handleDocUpload={vi.fn()}
          overallDiscountPercent=""
          handleOverallDiscountPercentChange={vi.fn()}
          overallDiscountAmount=""
          handleOverallDiscountAmountChange={vi.fn()}
          subtotalSum={1000}
          overallTaxType="None"
          setOverallTaxType={vi.fn()}
          overallTaxAmount={0}
          isRoundOff={false}
          setIsRoundOff={vi.fn()}
          finalTotal={1000}
          rawTotal={1000}
          isReceivedChecked={false}
          receivedAmount=""
          effectiveReceived={0}
          effectiveBalance={1000}
          billingName="Guna Traders"
          partySearch="Guna Traders"
          phoneNo=""
          billingAddress=""
          shippingAddress=""
          stateOfSupply="Karnataka"
          invoiceNo="INV-0011"
          invoiceDate="2026-12-01"
          dueDate="2026-12-01"
          invoiceTime="10:00 AM"
          priceTaxType="Without Tax"
          finalDiscount={0}
          onClose={vi.fn()}
        />
      );
    });
    await flush();

    const select = [...container.querySelectorAll('select')].find((el) =>
      [...el.options].some((o) => o.value === 'Cheque')
    );
    expect(select).toBeTruthy();

    await act(async () => {
      select.value = 'Cheque';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(updateCurrentTab).toHaveBeenCalledWith({
      paymentType: 'Cheque',
      isReceivedChecked: true,
      receivedAmount: '',
    });
  });

  it('PurchaseBillsView Confirm & Record persists Cheque payment to backend', async () => {
    const billId = 'eeee5555-5555-4555-8555-eeeeeeeeeeee';
    const partyId = 'cccc3333-3333-4333-8333-cccccccccccc';
    salesStorage.setPurchaseBills([
      {
        id: billId,
        billNumber: 'PUR-0042',
        billNo: 'PUR-0042',
        partyId,
        partyName: 'Acme Vendor',
        date: '01/12/2026',
        total: 2500,
        receivedPaid: 0,
        balance: 2500,
        status: 'Unpaid',
        paymentType: 'Credit',
      },
    ]);

    const createPaymentSpy = vi.spyOn(api.payments, 'create').mockResolvedValue({ id: 'ffff6666-6666-4666-8666-ffffffffffff' });
    vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue([]);
    vi.spyOn(accountsStorage, 'syncFromBackend').mockResolvedValue([]);

    await act(async () => {
      root.render(<PurchaseBillsView onNavigateToCreatePurchase={() => {}} />);
    });
    await flush();

    const rowEl = [...container.querySelectorAll('tbody tr')].find((tr) =>
      (tr.textContent || '').includes('PUR-0042')
    );
    expect(rowEl).toBeTruthy();
    const actionBtn = rowEl.querySelector('button[title="More Actions"]');
    expect(actionBtn).toBeTruthy();
    await act(async () => {
      actionBtn.click();
    });
    await flush();

    const payMenuItem = [...document.querySelectorAll('button')].find((b) =>
      (b.textContent || '').includes('Receive Payment')
    );
    expect(payMenuItem).toBeTruthy();
    await act(async () => {
      payMenuItem.click();
    });
    await flush();

    const modeSelect = [...document.querySelectorAll('select')].find((s) =>
      [...s.options].some((o) => o.value === 'Cheque')
    );
    expect(modeSelect).toBeTruthy();

    await act(async () => {
      modeSelect.value = 'Cheque';
      modeSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flush();

    const chqInput = document.querySelector('input[placeholder="e.g. CHQ-982341"]');
    expect(chqInput).toBeTruthy();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(chqInput, 'CHQ-771122');
      chqInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const confirmBtn = [...document.querySelectorAll('button')].find((b) =>
      (b.textContent || '').includes('Confirm & Record')
    );
    expect(confirmBtn).toBeTruthy();
    await act(async () => {
      confirmBtn.click();
    });
    await flush();

    expect(createPaymentSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        direction: 'OUT',
        partyId,
        mode: 'CHEQUE',
        amount: 2500,
        allocations: [{ transactionId: billId, amount: 2500 }],
      })
    );
    expect(createPaymentSpy.mock.calls[0][0].reference).toContain('CHQ-771122');
  });

  it('CreatePaymentInModal split payment with Cash + Cheque sends a CHEQUE payment to backend', async () => {
    const createPaySpy = vi.spyOn(api.payments, 'create').mockResolvedValue({
      id: '99999999-9999-4999-8999-999999999999',
      accountId: 'aaaa1111-1111-4111-8111-aaaaaaaaaaaa',
    });
    vi.spyOn(accountsStorage, 'syncFromBackend').mockResolvedValue([]);
    vi.spyOn(partiesStorage, 'syncFromBackend').mockResolvedValue([]);
    vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue([]);

    await act(async () => {
      root.render(
        <CreatePaymentInModal
          onClose={vi.fn()}
          onSave={vi.fn()}
          editData={{
            partyName: 'Guna Traders',
            paymentSplits: [
              { id: 1, type: 'Cash', amount: '400' },
              { id: 2, type: 'Cheque', amount: '600' },
            ],
            referenceNo: 'CHQ-880011',
          }}
        />
      );
    });
    await flush();

    const saveBtn = [...container.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Save');
    expect(saveBtn).toBeTruthy();

    await act(async () => {
      saveBtn.click();
    });
    await flush();

    expect(createPaySpy).toHaveBeenCalledTimes(2);
    expect(createPaySpy).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ direction: 'IN', mode: 'CASH', amount: 400 })
    );
    expect(createPaySpy).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ direction: 'IN', mode: 'CHEQUE', amount: 600 })
    );
  });
});
