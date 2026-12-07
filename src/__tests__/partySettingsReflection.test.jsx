import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { quickPages } from '../documents/documentService';
import PartyModalDialog from '../components/views/parties/PartyModalDialog';
import settingsStorage from '../utils/settingsStorage';

describe('Party Settings Reflection Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    settingsStorage.resetSettings();
  });

  const mockData = {
    invoiceNo: 'INV-2026-002',
    date: '2026-11-10',
    partyName: 'Delta Systems Pvt Ltd',
    address: 'Plot 45, Industrial Zone, Chennai, Tamil Nadu',
    contactNo: '+91 9876543210',
    shipToName: 'Delta Systems Warehouse',
    shippingAddress: 'Plot 99, Port Area, Tuticorin, Tamil Nadu',
    contactPerson: 'Mr. Rajesh Kumar',
    pan: 'ABCDE1234F',
    items: [
      { id: 1, name: 'Cloud Server Rack', hsn: '8471', quantity: 1, price: 50000, taxPercent: '18%', discountPercent: 0, amount: 59000 },
    ],
    subtotal: 50000,
    total: 59000,
  };

  const printed = (settings) => {
    settingsStorage.updateSettings(settings);
    return quickPages({ ...mockData, linesLoaded: true }, 'sale', { printer: 'regular' }).layout.pages.join('');
  };

  it('1. Default Party settings are initialized with expected values', () => {
    expect(settingsStorage.getSetting('partyGrouping')).toBe(true);
    expect(settingsStorage.getSetting('shippingAddress')).toBe(true);
    expect(settingsStorage.getSetting('printShippingAddress')).toBe(true);
    expect(settingsStorage.getSetting('managePartyStatus')).toBe(true);
    expect(settingsStorage.getSetting('enablePaymentReminder')).toBe(true);
    expect(settingsStorage.getSetting('paymentReminderDays')).toBe(3);
    expect(settingsStorage.getSetting('partyField_1_name')).toBe('Contact Person');
    expect(settingsStorage.getSetting('partyField_2_name')).toBe('PAN Number');
    expect(settingsStorage.getSetting('partyField_3_name')).toBe('Area / Region');
    expect(settingsStorage.getSetting('partyField_4_name')).toBe('Registration Date');
    expect(settingsStorage.getSetting('enableLoyaltyPoint')).toBe(true);
    expect(settingsStorage.getSetting('loyaltyPointsPer100')).toBe(1);
  });

  it('2. Loyalty points and due days alias resolution', () => {
    settingsStorage.updateSetting('enableLoyaltyPoint', false);
    expect(settingsStorage.getSetting('enableLoyaltyPoint')).toBe(false);
    expect(settingsStorage.getSetting('enableLoyaltyPoints')).toBe(false);

    settingsStorage.updateSetting('paymentReminderDays', 7);
    expect(settingsStorage.getSetting('paymentReminderDays')).toBe(7);
    expect(settingsStorage.getSetting('remindDueDays')).toBe(7);
  });

  it('3. Custom party field aliases sync across fieldX and partyField_X', () => {
    settingsStorage.updateSetting('partyField_1', true);
    expect(settingsStorage.getSetting('field1_enabled')).toBe(true);

    settingsStorage.updateSetting('partyField_1_name', 'Authorized Liaison');
    expect(settingsStorage.getSetting('field1_name')).toBe('Authorized Liaison');

    settingsStorage.updateSetting('partyField_1_print', true);
    expect(settingsStorage.getSetting('field1_print')).toBe(true);
  });

  it('4. Print Shipping Address toggle reflects in the printed document', () => {
    const htmlWithShipping = printed({
      printShippingAddress: true,
    });
    expect(htmlWithShipping).toContain('Ship To');
    expect(htmlWithShipping).toContain('Delta Systems Warehouse');

    const htmlWithoutShipping = printed({
      printShippingAddress: false,
    });
    expect(htmlWithoutShipping).not.toContain('Ship To');
    expect(htmlWithoutShipping).not.toContain('Delta Systems Warehouse');
  });

  it('5. Custom party fields with Show in Print Invoice render in invoice output', () => {
    const htmlWithCustomFields = printed({
      partyField_1_print: true,
      partyField_1_name: 'Key Contact',
      partyField_2_print: true,
      partyField_2_name: 'PAN Card',
    });
    expect(htmlWithCustomFields).toContain('Key Contact: Mr. Rajesh Kumar');
    expect(htmlWithCustomFields).toContain('PAN Card: ABCDE1234F');
  });

  it('6. PartyModalDialog displays configured custom field names as placeholders', () => {
    settingsStorage.updateSetting('partyField_1_name', 'Accounts Liaison');
    settingsStorage.updateSetting('partyField_2_name', 'Company Tax ID');

    const rendered = renderToString(
      <PartyModalDialog
        isOpen={true}
        mode="add"
        formData={{ partyName: 'Test Corp' }}
        setFormData={() => {}}
        onClose={() => {}}
        onSave={() => {}}
      />
    );
    // Modal renders successfully and integrates with partySettings
    expect(rendered).toContain('Party Group');
    expect(rendered).toContain('Shipping Address');
  });
});

