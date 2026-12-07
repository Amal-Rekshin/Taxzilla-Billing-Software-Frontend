import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import Sidebar from '../components/Sidebar';
import AccountingSettingsTab from '../components/views/settings/AccountingSettingsTab';
import { authStore } from '../services/api';
import settingsStorage from '../utils/settingsStorage';

describe('Accounting Settings Reflection Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    settingsStorage.resetSettings();
    authStore.setUser({
      id: 'super-1',
      accountType: 'SUPER_ADMIN',
      role: 'ROLE_SUPER_ADMIN',
      email: 'admin@taxzilla.in',
    });
  });

  it('1. Default Accounting settings are properly initialized in settingsStorage', () => {
    expect(settingsStorage.getSetting('enableAccountingModule')).toBe(true);
    expect(settingsStorage.getSetting('allowJournalEntries')).toBe(true);
    expect(settingsStorage.getSetting('chartOfAccountsEnabled')).toBe(true);
    expect(settingsStorage.getSetting('autoPostToLedger')).toBe(true);
    expect(settingsStorage.getSetting('financialYearStart')).toBe('01/04');
    expect(settingsStorage.getSetting('accountingBasis')).toBe('Accrual');
    expect(settingsStorage.getSetting('lockAccountingPeriod')).toBe(false);
    expect(settingsStorage.getSetting('roundOffLedger')).toBe('Round Off Expense / Income');
  });

  it('2. Accounting settings persist and update correctly in settingsStorage', () => {
    settingsStorage.updateSetting('enableAccountingModule', false);
    expect(settingsStorage.getSetting('enableAccountingModule')).toBe(false);

    settingsStorage.updateSetting('allowJournalEntries', false);
    expect(settingsStorage.getSetting('allowJournalEntries')).toBe(false);

    settingsStorage.updateSetting('chartOfAccountsEnabled', false);
    expect(settingsStorage.getSetting('chartOfAccountsEnabled')).toBe(false);

    settingsStorage.updateSetting('autoPostToLedger', false);
    expect(settingsStorage.getSetting('autoPostToLedger')).toBe(false);

    settingsStorage.updateSetting('financialYearStart', '01/01');
    expect(settingsStorage.getSetting('financialYearStart')).toBe('01/01');

    settingsStorage.updateSetting('accountingBasis', 'Cash');
    expect(settingsStorage.getSetting('accountingBasis')).toBe('Cash');

    settingsStorage.updateSetting('lockAccountingPeriod', true);
    settingsStorage.updateSetting('periodLockDate', '31/03/2026');
    expect(settingsStorage.getSetting('lockAccountingPeriod')).toBe(true);
    expect(settingsStorage.getSetting('periodLockDate')).toBe('31/03/2026');

    settingsStorage.updateSetting('roundOffLedger', 'Indirect Expenses - General');
    expect(settingsStorage.getSetting('roundOffLedger')).toBe('Indirect Expenses - General');
  });

  it('3. AccountingSettingsTab renders correctly with all sections and controls', () => {
    const settingsState = {
      ...settingsStorage.getSettings(),
      enableAccountingModule: true,
      allowJournalEntries: true,
      chartOfAccountsEnabled: true,
      autoPostToLedger: true,
      financialYearStart: '01/04',
      accountingBasis: 'Accrual',
      lockAccountingPeriod: false,
      periodLockDate: '31/03/2026',
      roundOffLedger: 'Round Off Expense / Income',
    };

    const html = renderToString(
      <AccountingSettingsTab
        settingsState={settingsState}
        handleCheckboxChange={() => {}}
        handleValueChange={() => {}}
        showNotification={() => {}}
        InfoTag={() => <span>i</span>}
      />
    );

    // Header & Compliant badge
    expect(html).toContain('Core Modules &amp; Ledgers');
    // The 'Double-Entry Compliant' intro banner was removed from the tab.

    // Core Modules & Ledgers
    expect(html).toContain('Core Modules &amp; Ledgers');
    expect(html).toContain('Enable Accounting Module');
    expect(html).toContain('Allow Journal Entries (JV)');
    expect(html).toContain('Chart of Accounts Master');
    expect(html).toContain('Auto-Post Invoices to General Ledger');

    // Financial Year & Closing Rules
    expect(html).toContain('Financial Year &amp; Closing Rules');
    expect(html).toContain('Financial Year Begins On');
    expect(html).toContain('Accounting Method / Basis');
    expect(html).toContain('Accrual Basis');
    expect(html).toContain('Cash Basis');
    expect(html).toContain('Lock Prior Period Books');
    expect(html).toContain('Lock Date');

    // Invoice Round-Off Ledger Account
    expect(html).toContain('Invoice Round-Off Ledger Account');
    expect(html).toContain('4050 - Round Off Expense / Income');
  });

  it('4. AccountingSettingsTab renders active lock status when books are locked', () => {
    const settingsState = {
      ...settingsStorage.getSettings(),
      lockAccountingPeriod: true,
      periodLockDate: '31/12/2025',
    };

    const html = renderToString(
      <AccountingSettingsTab
        settingsState={settingsState}
        handleCheckboxChange={() => {}}
        handleValueChange={() => {}}
        showNotification={() => {}}
        InfoTag={() => <span>i</span>}
      />
    );

    expect(html).toContain('Locked prior to 31/12/2025');
    expect(html).toContain('Change Lock');
  });

  it('5. Sidebar reflects Accounting toggles properly', () => {
    // When enableAccountingModule is false, Accounting item is removed
    const sidebarHtmlDisabled = renderToString(
      <MemoryRouter>
        <Sidebar
          activeTab="dashboard"
          setActiveTab={() => {}}
          appSettings={{ enableAccountingModule: false }}
        />
      </MemoryRouter>
    );
    expect(sidebarHtmlDisabled).not.toContain('General Ledger');

    // When enableAccountingModule is true, Accounting appears
    const sidebarHtmlEnabled = renderToString(
      <MemoryRouter>
        <Sidebar
          activeTab="dashboard"
          setActiveTab={() => {}}
          appSettings={{
            enableAccountingModule: true,
            allowJournalEntries: true,
            chartOfAccountsEnabled: true,
          }}
        />
      </MemoryRouter>
    );
    expect(sidebarHtmlEnabled).toContain('Accounting');

    // When allowJournalEntries is false, Journal Entries is hidden
    const sidebarHtmlNoJV = renderToString(
      <MemoryRouter>
        <Sidebar
          activeTab="accounting"
          setActiveTab={() => {}}
          appSettings={{
            enableAccountingModule: true,
            allowJournalEntries: false,
            chartOfAccountsEnabled: true,
          }}
        />
      </MemoryRouter>
    );
    expect(sidebarHtmlNoJV).not.toContain('Journal Entries');

    // When chartOfAccountsEnabled is false, Chart of Accounts is hidden
    const sidebarHtmlNoCOA = renderToString(
      <MemoryRouter>
        <Sidebar
          activeTab="accounting"
          setActiveTab={() => {}}
          appSettings={{
            enableAccountingModule: true,
            allowJournalEntries: true,
            chartOfAccountsEnabled: false,
          }}
        />
      </MemoryRouter>
    );
    expect(sidebarHtmlNoCOA).not.toContain('Chart of Accounts');
  });
});
