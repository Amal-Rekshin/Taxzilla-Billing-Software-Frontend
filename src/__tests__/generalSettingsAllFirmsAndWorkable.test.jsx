import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GeneralSettingsTab from '../components/views/settings/GeneralSettingsTab';
import * as AuthContextModule from '../context/AuthContext';
import api from '../services/api';
import settingsStorage from '../utils/settingsStorage';
import * as zoomUtils from '../utils/zoomUtils';

describe('GeneralSettingsTab - All Firms and Workable Settings Suite', () => {
  let queryClient;
  let container;
  let root;
  let mockSettingsState;
  let mockHandleCheckboxChange;
  let mockHandleValueChange;
  let mockSetSettingsState;
  let mockShowNotification;
  let mockSwitchFirm;
  let mockRefreshMe;

  const FIRM_1 = {
    id: 'firm-corp-1',
    name: 'Taxzilla Accounts & Billing',
    gstin: '33AAAAA0000A1Z5',
    isDefault: true,
    status: 'ACTIVE',
  };

  const FIRM_2 = {
    id: 'firm-corp-2',
    name: 'Taxzilla Retail & Supermarket',
    gstin: '33BBBBB1111B2Z6',
    isDefault: false,
    status: 'ACTIVE',
  };

  const FIRM_3 = {
    id: 'firm-corp-3',
    name: 'Taxzilla Wholesale Logistics',
    gstin: '33CCCCC2222C3Z7',
    isDefault: false,
    status: 'ACTIVE',
  };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();

    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    mockSettingsState = {
      enablePasscode: false,
      currency: '₹',
      decimalPlaces: 2,
      gstinNumber: true,
      stopSaleNegativeStock: false,
      blockNewItemsTxn: false,
      blockNewPartiesTxn: false,
      estimateQuotation: true,
      proformaInvoice: true,
      salePurchaseOrder: true,
      otherIncome: false,
      deliveryChallan: true,
      goodsReturnDeliveryChallan: true,
      printAmountDeliveryChallan: false,
      multiFirmEnabled: true,
      activeFirm: 'Taxzilla Accounts & Billing',
      godownManagement: true,
      autoBackup: true,
      lastBackup: '20/11/2026 | 11:30 AM',
      auditTrail: true,
      zoomLevel: '100%',
    };

    mockHandleCheckboxChange = vi.fn();
    mockHandleValueChange = vi.fn();
    mockSetSettingsState = vi.fn();
    mockShowNotification = vi.fn();
    mockSwitchFirm = vi.fn().mockResolvedValue(true);
    mockRefreshMe = vi.fn().mockResolvedValue(true);

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      firms: [FIRM_1, FIRM_2, FIRM_3],
      activeFirm: FIRM_1,
      switchFirm: mockSwitchFirm,
      refreshMe: mockRefreshMe,
    });

    vi.spyOn(api.firms, 'list').mockResolvedValue([FIRM_1, FIRM_2, FIRM_3]);
    vi.spyOn(api.firms, 'switch').mockResolvedValue({ success: true });
    vi.spyOn(zoomUtils, 'applyAppZoom').mockImplementation(() => {});

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root.unmount();
      });
    }
    if (container && container.parentNode) {
      container.parentNode.removeChild(container);
    }
    vi.restoreAllMocks();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('1. Renders ALL firms in the Multi Firm section with active states and badges', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <GeneralSettingsTab
              settingsState={mockSettingsState}
              handleCheckboxChange={mockHandleCheckboxChange}
              handleValueChange={mockHandleValueChange}
              setSettingsState={mockSetSettingsState}
              showNotification={mockShowNotification}
            />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    // Verify all 3 firms are rendered
    expect(container.textContent).toContain('Taxzilla Accounts & Billing');
    expect(container.textContent).toContain('Taxzilla Retail & Supermarket');
    expect(container.textContent).toContain('Taxzilla Wholesale Logistics');

    // Verify DEFAULT badge is shown for primary firm
    expect(container.textContent).toContain('DEFAULT');
    expect(container.textContent).toContain('Primary Active Workspace');

    // Verify GSTIN numbers are shown for additional firms
    expect(container.textContent).toContain('GSTIN: 33BBBBB1111B2Z6');
    expect(container.textContent).toContain('GSTIN: 33CCCCC2222C3Z7');

    // Verify "+ Add / Manage Additional Firms" button is rendered
    expect(container.textContent).toContain('Add / Manage Additional Firms');
  });

  it('2. Clicking another firm card switches the active workspace smoothly', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <GeneralSettingsTab
              settingsState={mockSettingsState}
              handleCheckboxChange={mockHandleCheckboxChange}
              handleValueChange={mockHandleValueChange}
              setSettingsState={mockSetSettingsState}
              showNotification={mockShowNotification}
            />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    // Find the firm card for FIRM_2
    const secondFirmTitle = Array.from(container.querySelectorAll('span')).find((el) =>
      el.textContent.includes('Taxzilla Retail & Supermarket')
    );
    expect(secondFirmTitle).toBeDefined();

    // Click the card
    const card = secondFirmTitle.closest('div.rounded-xl') || secondFirmTitle;
    await act(async () => {
      card.click();
    });

    expect(mockSwitchFirm).toHaveBeenCalledWith(FIRM_2);
    expect(mockHandleValueChange).toHaveBeenCalledWith(
      'activeFirm',
      'Taxzilla Retail & Supermarket',
      expect.stringContaining('Taxzilla Retail & Supermarket')
    );
  });

  it('3. All application checkboxes and selectors trigger change handlers', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <GeneralSettingsTab
              settingsState={mockSettingsState}
              handleCheckboxChange={mockHandleCheckboxChange}
              handleValueChange={mockHandleValueChange}
              setSettingsState={mockSetSettingsState}
              showNotification={mockShowNotification}
            />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    // Change currency selector
    const currencySelect = container.querySelector('select');
    expect(currencySelect).not.toBeNull();
    await act(async () => {
      currencySelect.value = '$';
      currencySelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(mockHandleValueChange).toHaveBeenCalledWith('currency', '$', expect.any(String));

    // Decimal places stepper up
    const stepUpBtn = container.querySelector('button .lucide-chevron-up')?.closest('button');
    expect(stepUpBtn).toBeDefined();
    await act(async () => {
      stepUpBtn.click();
    });
    expect(mockHandleValueChange).toHaveBeenCalledWith('decimalPlaces', 3, expect.any(String));

    // Decimal places stepper down
    const stepDownBtn = container.querySelector('button .lucide-chevron-down')?.closest('button');
    expect(stepDownBtn).toBeDefined();
    await act(async () => {
      stepDownBtn.click();
    });
    expect(mockHandleValueChange).toHaveBeenCalledWith('decimalPlaces', 1, expect.any(String));

    // Checkboxes test: Stop Sale on Negative Stock
    const stopSaleLabel = Array.from(container.querySelectorAll('label')).find((l) =>
      l.textContent.includes('Stop Sale on Negative Stock')
    );
    expect(stopSaleLabel).toBeDefined();
    const stopSaleInput = stopSaleLabel.querySelector('input');
    await act(async () => {
      stopSaleInput.click();
    });
    expect(mockHandleCheckboxChange).toHaveBeenCalledWith('stopSaleNegativeStock');

    // Estimate / Quotation toggle
    const estimateLabel = Array.from(container.querySelectorAll('label')).find((l) =>
      l.textContent.includes('Estimate/Quotation')
    );
    expect(estimateLabel).toBeDefined();
    const estimateInput = estimateLabel.querySelector('input');
    await act(async () => {
      estimateInput.click();
    });
    expect(mockHandleCheckboxChange).toHaveBeenCalledWith('estimateQuotation');
  });

  it('4. Backup Now exports firm settings snapshot and updates last backup timestamp', async () => {
    // Mock URL and createElement for download anchor
    const originalCreateObjectURL = window.URL.createObjectURL;
    const originalRevokeObjectURL = window.URL.revokeObjectURL;
    window.URL.createObjectURL = vi.fn().mockReturnValue('blob:http://localhost/backup-123');
    window.URL.revokeObjectURL = vi.fn();

    vi.spyOn(settingsStorage, 'exportFirmSnapshot').mockReturnValue({
      app: { currency: '₹' },
      print: { themeColor: '#753C8D' },
    });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <GeneralSettingsTab
              settingsState={mockSettingsState}
              handleCheckboxChange={mockHandleCheckboxChange}
              handleValueChange={mockHandleValueChange}
              setSettingsState={mockSetSettingsState}
              showNotification={mockShowNotification}
            />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    const backupBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Backup Now')
    );
    expect(backupBtn).toBeDefined();

    await act(async () => {
      backupBtn.click();
    });

    expect(window.URL.createObjectURL).toHaveBeenCalled();
    expect(mockHandleValueChange).toHaveBeenCalledWith(
      'lastBackup',
      expect.stringContaining('|'),
      expect.stringContaining('exported successfully')
    );

    window.URL.createObjectURL = originalCreateObjectURL;
    window.URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('5. Screen zoom slider and Apply button scale display and save setting', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={queryClient}>
            <GeneralSettingsTab
              settingsState={mockSettingsState}
              handleCheckboxChange={mockHandleCheckboxChange}
              handleValueChange={mockHandleValueChange}
              setSettingsState={mockSetSettingsState}
              showNotification={mockShowNotification}
            />
          </QueryClientProvider>
        </MemoryRouter>
      );
    });

    // Click 110% tick
    const tick110 = Array.from(container.querySelectorAll('span')).find(
      (s) => s.textContent === '110%'
    );
    expect(tick110).toBeDefined();

    await act(async () => {
      tick110.click();
    });

    // Click Apply button
    const applyBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent === 'Apply'
    );
    expect(applyBtn).toBeDefined();

    await act(async () => {
      applyBtn.click();
    });

    expect(zoomUtils.applyAppZoom).toHaveBeenCalledWith('110%');
    expect(mockHandleValueChange).toHaveBeenCalledWith(
      'zoomLevel',
      '110%',
      'Applied 110% Screen Scale'
    );
  });
});
