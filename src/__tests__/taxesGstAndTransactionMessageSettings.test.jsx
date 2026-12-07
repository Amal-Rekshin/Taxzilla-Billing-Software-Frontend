import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TaxesGstSettingsTab from '../components/views/settings/TaxesGstSettingsTab';
import TransactionMessageSettingsTab from '../components/views/settings/TransactionMessageSettingsTab';
import settingsStorage from '../utils/settingsStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('Taxes & GST and Transaction Message Settings Interactive Suite', () => {
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    settingsStorage.resetSettings();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    container = null;
  });

  // Helper component to mount TaxesGstSettingsTab with live settings state
  function TaxesGstHarness() {
    const [settingsState, setSettingsState] = React.useState(() => settingsStorage.getSettings());
    const showNotification = vi.fn();

    const handleCheckboxChange = (key) => {
      const nextVal = !settingsState[key];
      const updated = settingsStorage.updateSetting(key, nextVal);
      setSettingsState({ ...updated });
    };

    const handleValueChange = (key, val) => {
      const updated = settingsStorage.updateSetting(key, val);
      setSettingsState({ ...updated });
    };

    return (
      <TaxesGstSettingsTab
        settingsState={settingsState}
        handleCheckboxChange={handleCheckboxChange}
        handleValueChange={handleValueChange}
        showNotification={showNotification}
        InfoTag={() => <span className="info-icon">ℹ️</span>}
      />
    );
  }

  // Helper component to mount TransactionMessageSettingsTab with live settings state
  function TransactionMessageHarness() {
    const [settingsState, setSettingsState] = React.useState(() => settingsStorage.getSettings());
    const showNotification = vi.fn();

    const handleCheckboxChange = (key) => {
      const nextVal = !settingsState[key];
      const updated = settingsStorage.updateSetting(key, nextVal);
      setSettingsState({ ...updated });
    };

    const handleValueChange = (key, val, msg) => {
      const updated = settingsStorage.updateSetting(key, val);
      setSettingsState({ ...updated });
      if (msg) showNotification(msg);
    };

    return (
      <TransactionMessageSettingsTab
        settingsState={settingsState}
        handleCheckboxChange={handleCheckboxChange}
        handleValueChange={handleValueChange}
        showNotification={showNotification}
        InfoTag={() => <span className="info-icon">ℹ️</span>}
      />
    );
  }

  describe('Taxes & GST Tab', () => {
    it('1. Initial GST checkboxes reflect correct default values', () => {
      act(() => {
        root.render(<TaxesGstHarness />);
      });

      const checkboxes = container.querySelectorAll('input[type="checkbox"]');
      expect(checkboxes.length).toBeGreaterThanOrEqual(8);

      // Check default states
      expect(settingsStorage.getSetting('enableGst')).toBe(true);
      expect(settingsStorage.getSetting('enableHsnSac')).toBe(true);
      expect(settingsStorage.getSetting('additionalCess')).toBe(false);
      expect(settingsStorage.getSetting('reverseCharge')).toBe(false);
      expect(settingsStorage.getSetting('enablePlaceOfSupply')).toBe(true);
      expect(settingsStorage.getSetting('compositeScheme')).toBe(false);
      expect(settingsStorage.getSetting('enableTcs')).toBe(false);
      expect(settingsStorage.getSetting('enableTds')).toBe(false);
    });

    it('2. Checkboxes toggle state and update settingsStorage', () => {
      act(() => {
        root.render(<TaxesGstHarness />);
      });

      // Find Enable GST checkbox and toggle it
      const labels = Array.from(container.querySelectorAll('label'));
      const gstLabel = labels.find((l) => l.textContent.includes('Enable GST'));
      const gstCheckbox = gstLabel.querySelector('input[type="checkbox"]');
      expect(gstCheckbox.checked).toBe(true);

      act(() => {
        gstCheckbox.click();
      });

      expect(settingsStorage.getSetting('enableGst')).toBe(false);
      expect(container.textContent).toContain('GST Disabled');

      // Toggle Composite Scheme
      const compLabel = labels.find((l) => l.textContent.includes('Composite Scheme'));
      const compCheckbox = compLabel.querySelector('input[type="checkbox"]');
      expect(compCheckbox.checked).toBe(false);

      act(() => {
        compCheckbox.click();
      });

      expect(settingsStorage.getSetting('compositeScheme')).toBe(true);
    });

    it('3. Tax List button toggles Tax Rates and Tax Group columns', () => {
      act(() => {
        root.render(<TaxesGstHarness />);
      });

      const buttons = Array.from(container.querySelectorAll('button'));
      const taxListBtn = buttons.find((b) => b.textContent.includes('Tax List >'));
      expect(taxListBtn).toBeTruthy();

      // Initially column is hidden
      expect(container.textContent).not.toContain('Tax Rates');

      // Click to show
      act(() => {
        taxListBtn.click();
      });

      expect(container.textContent).toContain('Tax Rates');
      expect(container.textContent).toContain('Tax Group');
      expect(taxListBtn.textContent).toContain('Hide Tax List <');

      // Click again to hide
      act(() => {
        taxListBtn.click();
      });

      expect(container.textContent).not.toContain('Tax Rates');
    });

    it('4. Can add, edit, and delete tax rates', () => {
      act(() => {
        root.render(<TaxesGstHarness />);
      });

      // Open tax list
      const taxListBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Tax List >')
      );
      act(() => {
        taxListBtn.click();
      });

      // Click Add Tax Rate (+)
      const addRateBtn = container.querySelector('button[title="Add Tax Rate"]');
      expect(addRateBtn).toBeTruthy();

      act(() => {
        addRateBtn.click();
      });

      expect(container.textContent).toContain('Add Tax Rate');

      // Fill in new tax rate
      const nameInput = container.querySelector('input[placeholder="Tax Name"]');
      const rateInput = container.querySelector('input[placeholder="Rate"]');
      const form = nameInput.closest('form');

      act(() => {
        const setVal = (el, v) => {
          const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
          desc.set.call(el, v);
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        };
        setVal(nameInput, 'CustomGST@14%');
        setVal(rateInput, '14');
      });

      act(() => {
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      });

      const storedRates = settingsStorage.getSetting('taxRatesList');
      expect(storedRates.some((r) => r.name === 'CustomGST@14%')).toBe(true);
      expect(container.textContent).toContain('CustomGST@14%');

      // Edit tax rate
      const editBtns = container.querySelectorAll('button[title="Edit Tax Rate"]');
      const lastEditBtn = editBtns[editBtns.length - 1];

      act(() => {
        lastEditBtn.click();
      });

      expect(container.textContent).toContain('Edit Tax Rate');
      const editRateInput = container.querySelector('input[placeholder="Rate"]');
      const editForm = editRateInput.closest('form');

      act(() => {
        const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
        desc.set.call(editRateInput, '14.5');
        editRateInput.dispatchEvent(new Event('input', { bubbles: true }));
        editRateInput.dispatchEvent(new Event('change', { bubbles: true }));
      });

      act(() => {
        editForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      });

      const updatedRates = settingsStorage.getSetting('taxRatesList');
      expect(updatedRates.some((r) => r.rate === '14.5')).toBe(true);

      // Delete tax rate
      const deleteBtns = container.querySelectorAll('button[title="Delete Tax Rate"]');
      const lastDeleteBtn = deleteBtns[deleteBtns.length - 1];

      act(() => {
        lastDeleteBtn.click();
      });

      const afterDeleteRates = settingsStorage.getSetting('taxRatesList');
      expect(afterDeleteRates.some((r) => r.name === 'CustomGST@14%')).toBe(false);
    });

    it('5. The TDS tutorial (removed from the tab) is not offered', () => {
      act(() => {
        root.render(<TaxesGstHarness />);
      });
      expect(container.querySelector('button[title="Watch TDS workflow tutorial video"]')).toBeNull();
      expect(container.textContent).not.toContain('TDS Setup & Workflow Tutorial');
    });
  });

  describe('Transaction Message Tab', () => {
    it('1. Offers exactly two channels, Email and WhatsApp, and switches between them', () => {
      act(() => {
        root.render(<TransactionMessageHarness />);
      });

      const radios = Array.from(container.querySelectorAll('[role="radiogroup"] [role="radio"]'));
      expect(radios.map((b) => b.textContent)).toEqual([
        "Send via EmailShare documents using the party's registered email address.",
        "Send via WhatsAppShare documents using the party's registered mobile number.",
      ]);
      expect(container.textContent).toContain('Transaction Message Settings');
      expect(container.textContent).toContain('Messages and reminders sent to parties when you save documents.');

      // Default is Email
      expect(settingsStorage.getSetting('messageType')).toBe('email');
      expect(radios[0].getAttribute('aria-checked')).toBe('true');
      expect(container.textContent).toContain('Email Preview');
      expect(container.querySelector('[data-testid="message-channel-info"]').textContent).toContain('email address saved on the party');

      // Switch to WhatsApp
      act(() => {
        radios[1].click();
      });

      expect(settingsStorage.getSetting('messageType')).toBe('whatsapp');
      expect(container.textContent).toContain('WhatsApp Preview');
      expect(container.textContent).toContain('Invoice PDF via a secure link');
      expect(container.querySelector('[data-testid="message-channel-info"]').textContent).toContain('cannot confirm that the message was delivered');

      // And back to Email
      act(() => {
        container.querySelector('[data-testid="message-channel-email"]').click();
      });
      expect(settingsStorage.getSetting('messageType')).toBe('email');
    });

    it('2. Switching transaction type updates templates and preview content', () => {
      act(() => {
        root.render(<TransactionMessageHarness />);
      });

      const select = container.querySelector('select');
      expect(select.value).toBe('Sales Transaction');
      expect(container.textContent).toContain('Invoice Amount: ₹ 7,490.00');

      // Switch to Purchase Transaction
      act(() => {
        select.value = 'Purchase Transaction';
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });

      expect(select.value).toBe('Purchase Transaction');
      expect(container.textContent).toContain('Bill Amount: ₹ 14,250.00');

      // Switch to Payment In Receipt
      act(() => {
        select.value = 'Payment In Receipt';
        select.dispatchEvent(new Event('change', { bubbles: true }));
      });

      expect(select.value).toBe('Payment In Receipt');
      expect(container.textContent).toContain('Amount Received: ₹ 3,000.00');
    });

    it('3. Editing header and footer updates templates and can be reset', () => {
      act(() => {
        root.render(<TransactionMessageHarness />);
      });

      const textarea = container.querySelector('textarea');
      const footerInput = container.querySelector('input[placeholder="Footer / Sign-off"]');

      act(() => {
        const textDesc = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value');
        textDesc.set.call(textarea, 'Welcome from Taxzilla');
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        textarea.dispatchEvent(new Event('change', { bubbles: true }));

        const inputDesc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
        inputDesc.set.call(footerInput, 'Best wishes!');
        footerInput.dispatchEvent(new Event('input', { bubbles: true }));
        footerInput.dispatchEvent(new Event('change', { bubbles: true }));
      });

      expect(settingsStorage.getSetting('txnMsgHeader')).toBe('Welcome from Taxzilla');
      expect(settingsStorage.getSetting('txnMsgFooter')).toBe('Best wishes!');
      expect(container.textContent).toContain('Welcome from Taxzilla');
      expect(container.textContent).toContain('Best wishes!');

      // Reset template
      const resetBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Reset Default')
      );
      act(() => {
        resetBtn.click();
      });

      expect(container.textContent).toContain('Greetings from {firm_name}');
      expect(container.textContent).toContain('Thank you for doing business with us.');
    });

    it('4. Message Content & Links checkboxes dynamically update live preview lines', () => {
      act(() => {
        root.render(<TransactionMessageHarness />);
      });

      // partyCurrentBalInMsg is false by default
      expect(container.textContent).not.toContain('Current Balance: ₹ 4,490.00');

      // Toggle partyCurrentBalInMsg
      const labels = Array.from(container.querySelectorAll('label'));
      const balLabel = labels.find((l) => l.textContent.includes('Party Current Balance in Message'));
      const balCheckbox = balLabel.querySelector('input[type="checkbox"]');

      act(() => {
        balCheckbox.click();
      });

      expect(settingsStorage.getSetting('partyCurrentBalInMsg')).toBe(true);
      expect(container.textContent).toContain('Current Balance: ₹ 4,490.00');

      // Payment link is checked by default
      expect(container.textContent).toContain('Pay Online (UPI): https://taxzilla.in/pay/inv-7490');

      // Toggle off payment link
      const payLabel = labels.find((l) => l.textContent.includes('Include UPI / NetBanking Payment Link'));
      const payCheckbox = payLabel.querySelector('input[type="checkbox"]');

      act(() => {
        payCheckbox.click();
      });

      expect(settingsStorage.getSetting('sendPaymentLinkInMsg')).toBe(false);
      expect(container.textContent).not.toContain('Pay Online (UPI): https://taxzilla.in/pay/inv-7490');
    });

    it('5. No SMS gateway, DLT warning or SMS credits remain in this section', () => {
      act(() => {
        root.render(<TransactionMessageHarness />);
      });

      const text = container.textContent;
      expect(text).not.toMatch(/SMS Gateway|DLT|SMS Credit|TX-TAXZIL|Route: TXN|needs setup/);
      expect(text).not.toContain('SMS CREDITS AVAILABLE');
      expect(Array.from(container.querySelectorAll('button')).some((b) => b.textContent === 'Recharge')).toBe(false);
      // No hardcoded document links in the preview.
      expect(text).not.toContain('https://taxzilla.in/v/');
      expect(text).toContain('[Secure document link]');
    });

    it('5b. A stored legacy SMS-gateway choice is shown as WhatsApp', () => {
      settingsStorage.updateSetting('messageType', 'taxzilla');
      act(() => {
        root.render(<TransactionMessageHarness />);
      });
      const wa = container.querySelector('[data-testid="message-channel-whatsapp"]');
      expect(wa.getAttribute('aria-checked')).toBe('true');
      expect(container.textContent).toContain('WhatsApp Preview');
    });

    it('6. Automatic message checkboxes toggle cleanly', () => {
      act(() => {
        root.render(<TransactionMessageHarness />);
      });

      const labels = Array.from(container.querySelectorAll('label'));
      const purchaseLabel = labels.find((l) => l.textContent.trim() === 'Purchase');
      const purchaseCheckbox = purchaseLabel.querySelector('input[type="checkbox"]');

      // Purchase is unchecked by default
      expect(purchaseCheckbox.checked).toBe(false);

      act(() => {
        purchaseCheckbox.click();
      });

      expect(purchaseCheckbox.checked).toBe(true);
      expect(settingsStorage.getSetting('autoMsg_Purchase')).toBe(true);

      // Sales is checked by default
      const salesLabel = labels.find((l) => l.textContent.trim() === 'Sales');
      const salesCheckbox = salesLabel.querySelector('input[type="checkbox"]');
      expect(salesCheckbox.checked).toBe(true);

      act(() => {
        salesCheckbox.click();
      });

      expect(salesCheckbox.checked).toBe(false);
      expect(settingsStorage.getSetting('autoMsg_Sales')).toBe(false);
    });
  });
});
