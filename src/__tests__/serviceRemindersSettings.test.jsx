import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ServiceRemindersSettingsTab from '../components/views/settings/ServiceRemindersSettingsTab';
import settingsStorage from '../utils/settingsStorage';
import salesStorage from '../utils/salesStorage';

const isoDaysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

describe('Service Reminders Settings Reflection Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    settingsStorage.resetSettings();
    // Reminders are derived from real sale invoices: due = invoice date + interval (90 days).
    vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
      { id: 'inv-1', docNo: 'INV-1', rawDate: isoDaysAgo(87), partyName: 'Apex Global Logistics', phoneNo: '9876543210', items: [{ item: 'Vehicle Fleet Maintenance AMC' }] },
      { id: 'inv-2', docNo: 'INV-2', rawDate: isoDaysAgo(95), partyName: 'Horizon Retailers', phoneNo: '9840112233', items: [{ item: 'RO Water Purifier Membrane Service' }] },
      { id: 'inv-3', docNo: 'INV-3', rawDate: isoDaysAgo(10), partyName: 'Far Future Corp', phoneNo: '9000000000', items: [{ item: 'Not due yet' }] },
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. Default Service Reminders settings are properly initialized in settingsStorage', () => {
    expect(settingsStorage.getSetting('enableServiceReminders')).toBe(true);
    expect(settingsStorage.getSetting('reminderIntervalDays')).toBe(90);
    expect(settingsStorage.getSetting('reminderAdvanceDays')).toBe(7);
    expect(settingsStorage.getSetting('reminderChannel')).toBe('whatsapp');
    expect(settingsStorage.getSetting('reminderTemplate')).toContain('Dear {party_name}');
    expect(settingsStorage.getSetting('reminderTemplate')).toContain('{item_name}');
    expect(settingsStorage.getSetting('reminderTemplate')).toContain('{due_date}');
  });

  it('2. Service reminder aliases sync bidirectionally', () => {
    settingsStorage.updateSetting('serviceRemindersEnabled', false);
    expect(settingsStorage.getSetting('enableServiceReminders')).toBe(false);
    expect(settingsStorage.getSetting('serviceRemindersEnabled')).toBe(false);

    settingsStorage.updateSetting('serviceIntervalDays', 180);
    expect(settingsStorage.getSetting('reminderIntervalDays')).toBe(180);
    expect(settingsStorage.getSetting('serviceIntervalDays')).toBe(180);

    settingsStorage.updateSetting('serviceAdvanceDays', 14);
    expect(settingsStorage.getSetting('reminderAdvanceDays')).toBe(14);
    expect(settingsStorage.getSetting('serviceAdvanceDays')).toBe(14);

    settingsStorage.updateSetting('serviceReminderChannel', 'email');
    expect(settingsStorage.getSetting('reminderChannel')).toBe('email');
    expect(settingsStorage.getSetting('serviceReminderChannel')).toBe('email');

    settingsStorage.updateSetting(
      'serviceReminderTemplate',
      'Hello {party_name}, your {item_name} maintenance is due on {due_date}.'
    );
    expect(settingsStorage.getSetting('reminderTemplate')).toContain('Hello {party_name}');
  });

  it('3. ServiceRemindersSettingsTab renders active state with banner, cards, preview, and scheduled table', () => {
    const settingsState = {
      ...settingsStorage.getSettings(),
      enableServiceReminders: true,
      reminderIntervalDays: 90,
      reminderAdvanceDays: 7,
      reminderChannel: 'email',
      reminderTemplate:
        'Dear {party_name}, your service for {item_name} is due on {due_date}. Please contact Taxzilla at {phone}.',
    };

    const html = renderToString(
      <ServiceRemindersSettingsTab
        settingsState={settingsState}
        handleCheckboxChange={() => {}}
        handleValueChange={() => {}}
        showNotification={() => {}}
        InfoTag={() => <span>i</span>}
      />
    );

    // Header & Banner
    expect(html).toContain('Automated Service Reminders');
    expect(html).toContain('Reminders Active');
    expect(html).toContain('Retain 35% More Customers with Proactive Reminders');

    // Left Card
    expect(html).toContain('Interval &amp; Delivery Channels');
    expect(html).toContain('Default Service Interval');
    expect(html).toContain('Every 90 Days (Quarterly Maintenance)');
    expect(html).toContain('Send Advance Notice Before Due Date');
    expect(html).toContain('Days prior to service due date');
    expect(html).toContain('Preferred Dispatch Channel');
    expect(html).toContain('WhatsApp');
    expect(html).toContain('SMS');
    expect(html).toContain('Email');
    expect(html).toContain('Save Reminder Rules');

    // Right Card & Live Preview
    expect(html).toContain('Message Template &amp; WhatsApp Preview');
    expect(html).toContain('Custom Message Template');
    expect(html).toContain('{party_name}');
    expect(html).toContain('{item_name}');
    expect(html).toContain('{due_date}');
    expect(html).toContain('{phone}');
    expect(html).toContain('Live Message Preview');
    expect(html).toContain('Channel:');
    expect(html).toContain('EMAIL');
    expect(html).toContain('Customer Name');
    expect(html).toContain('10/11/2026');

    // Bottom Scheduled Reminders Table
    expect(html).toContain('Upcoming Service Reminders');
    expect(html).toContain('Parties Queued');
    expect(html).toContain('Party Name');
    expect(html).toContain('Service Description');
    expect(html).toContain('Service Due Date');
    expect(html).toContain('Apex Global Logistics');
    expect(html).toContain('Vehicle Fleet Maintenance AMC');
    expect(html).toContain('Horizon Retailers');
    expect(html).not.toContain('Far Future Corp');
    expect(html).toContain('SCHEDULED');
    expect(html).toContain('PENDING');
    expect(html).toContain('Send Now');
  });

  it('4. ServiceRemindersSettingsTab renders paused state when disabled', () => {
    const settingsState = {
      ...settingsStorage.getSettings(),
      enableServiceReminders: false,
    };

    const html = renderToString(
      <ServiceRemindersSettingsTab
        settingsState={settingsState}
        handleCheckboxChange={() => {}}
        handleValueChange={() => {}}
        showNotification={() => {}}
        InfoTag={() => <span>i</span>}
      />
    );

    expect(html).toContain('Enable Reminders');
    expect(html).toContain('Service Reminders are Paused');
    expect(html).toContain('Turn On Service Reminders');
  });
});