import {
  BookOpen,
  Calendar,
  Lock,
  ShieldCheck,
  Sliders
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import {
  SettingsActionButtons,
  SettingsButton,
  SettingsCardGrid,
  SettingsInput,
  SettingsModal,
  SettingsNotice,
  SettingsRow,
  SettingsRows,
  SettingsSectionCard,
  SettingsSelect,
  SettingsToggleRow,
} from './ui/SettingsUI';

export default function AccountingSettingsTab({
  settingsState,
  handleCheckboxChange,
  handleValueChange,
  showNotification,
  InfoTag,
}) {
  const [isLockModalOpen, setIsLockModalOpen] = useState(false);
  const [lockDateInput, setLockDateInput] = useState(settingsState.periodLockDate);

  useEffect(() => {
    if (settingsState.periodLockDate) {
      setLockDateInput(settingsState.periodLockDate);
    }
  }, [settingsState.periodLockDate]);

  const handleSavePeriodLock = (e) => {
    e.preventDefault();
    if (handleValueChange) {
      handleValueChange('periodLockDate', lockDateInput);
      handleValueChange('lockAccountingPeriod', true, `Books locked prior to ${lockDateInput}`);
    }
    if (showNotification) {
      showNotification(`Books locked prior to ${lockDateInput}`);
    }
    setIsLockModalOpen(false);
  };

  const toggle = (key, label, description) => (
    <SettingsToggleRow
      key={key}
      label={label}
      description={description}
      checked={settingsState[key] ?? true}
      onChange={() => handleCheckboxChange(key)}
    />
  );
  const basis = settingsState.accountingBasis || 'Accrual';

  return (
    <div className="font-sans">
      {/* <SettingsNotice
        tone="success"
        icon={ShieldCheck}
        title="General Ledger &amp; Accounting Controls"x x 
        className="mb-4"
      >
        Configure double-entry accounting rules, financial periods, ledger posting, and period locking.
        <span className="mt-1.5 flex w-fit rounded-full border border-brand-green-border bg-white px-2.5 py-0.5 text-[11px] font-semibold text-green-800">Double-Entry Compliant</span>
      </SettingsNotice> */}

      <SettingsCardGrid>
        {/* Core accounting modules */}
        <SettingsSectionCard icon={BookOpen} title="Core Modules &amp; Ledgers" description="Accounting features available in this firm." flush>
          <SettingsRows>
            {toggle('enableAccountingModule', 'Enable Accounting Module', <>Activates General Ledger, Trial Balance, Profit &amp; Loss, and Balance Sheet.</>)}
            {toggle('allowJournalEntries', 'Allow Journal Entries (JV)', <>Record manual multi-line debit &amp; credit adjustments and depreciation entries.</>)}
            {toggle('chartOfAccountsEnabled', 'Chart of Accounts Master', 'Hierarchical account coding across Assets, Liabilities, Equity, Income, and Expenses.')}
            {toggle('autoPostToLedger', 'Auto-Post Invoices to General Ledger', <>Automatically generates double-entry vouchers upon saving Sales &amp; Purchase bills.</>)}
          </SettingsRows>
        </SettingsSectionCard>

        {/* Financial year & period rules */}
        <SettingsSectionCard icon={Calendar} title="Financial Year &amp; Closing Rules" description="Year boundaries, revenue recognition and period locking." flush>
          <SettingsRows>
            <div className="tz-row space-y-1.5 py-3">
              <label htmlFor="tz-fy-start" className="block text-[13px] font-medium text-slate-800">
                Financial Year Begins On
              </label>
              <SettingsSelect
                id="tz-fy-start"
                wrapperClassName="w-full"
                value={settingsState.financialYearStart}
                onChange={(e) => {
                  if (handleValueChange) {
                    handleValueChange('financialYearStart', e.target.value, 'Financial year cycle updated');
                  }
                }}
              >
                <option value="01/04">01/04 - 1st April (India Statutory FY: Apr - Mar)</option>
                <option value="01/01">01/01 - 1st January (Calendar Year: Jan - Dec)</option>
                <option value="01/07">01/07 - 1st July (Australian / US FY: Jul - Jun)</option>
                <option value="01/10">01/10 - 1st October (Fiscal Year: Oct - Sep)</option>
              </SettingsSelect>
            </div>

            <div className="tz-row space-y-1.5 py-3">
              <span className="block text-[13px] font-medium text-slate-800" id="tz-acct-basis">
                Accounting Method / Basis
              </span>
              <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2" role="radiogroup" aria-labelledby="tz-acct-basis">
                {[
                  { value: 'Accrual', title: 'Accrual Basis', text: 'Revenue earned when billed', msg: 'Accounting basis set to Accrual Basis' },
                  { value: 'Cash', title: 'Cash Basis', text: 'Revenue recognized on cash', msg: 'Accounting basis set to Cash Basis' },
                ].map((opt) => {
                  const on = opt.value === 'Cash' ? settingsState.accountingBasis === 'Cash' : basis === 'Accrual';
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => handleValueChange && handleValueChange('accountingBasis', opt.value, opt.msg)}
                      className={`flex flex-col gap-0.5 rounded-xl border p-3 text-left transition cursor-pointer ${
                        on ? 'border-theme-purple bg-brand-purple-bg/60' : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span className={`text-[13px] font-semibold ${on ? 'text-theme-purple' : 'text-slate-800'}`}>{opt.title}</span>
                      <span className="text-xs text-slate-500">{opt.text}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <SettingsRow
              label="Lock Prior Period Books"
              description={
                settingsState.lockAccountingPeriod && settingsState.periodLockDate
                  ? `Locked prior to ${settingsState.periodLockDate}`
                  : 'Prevent retroactive voucher modifications'
              }
              control={
                <SettingsButton
                  size="sm"
                  variant={settingsState.lockAccountingPeriod ? 'danger' : 'secondary'}
                  icon={Lock}
                  onClick={() => setIsLockModalOpen(true)}
                >
                  {settingsState.lockAccountingPeriod ? 'Change Lock' : 'Lock Date'}
                </SettingsButton>
              }
            />
          </SettingsRows>
        </SettingsSectionCard>

        {/* Round-off ledger */}
        <SettingsSectionCard
          icon={Sliders}
          title="Invoice Round-Off Ledger Account"
          description="Fractional paise discrepancies on invoices will automatically balance to this nominal account."
          className="@3xl/cards:col-span-2"
        >
          <SettingsSelect
            aria-label="Invoice Round-Off Ledger Account"
            wrapperClassName="w-full sm:w-80"
            value={settingsState.roundOffLedger || 'Round Off Expense / Income'}
            onChange={(e) => {
              if (handleValueChange) {
                handleValueChange('roundOffLedger', e.target.value, 'Round-off ledger updated');
              }
            }}
          >
            <option value="Round Off Expense / Income">4050 - Round Off Expense / Income</option>
            <option value="Indirect Expenses - General">5010 - Indirect Expenses</option>
            <option value="Miscellaneous Revenue">3080 - Miscellaneous Revenue</option>
          </SettingsSelect>
        </SettingsSectionCard>
      </SettingsCardGrid>

      {/* Modal: Period Lock */}
      {isLockModalOpen && (
        <SettingsModal
          icon={Lock}
          title="Lock Accounting Period"
          description="Transactions dated on or before this lock date cannot be added, edited, or deleted without administrative override."
          size="sm"
          onClose={() => setIsLockModalOpen(false)}
        >
          <form onSubmit={handleSavePeriodLock} className="space-y-4">
            <div>
              <label htmlFor="tz-lock-date" className="mb-1 block text-xs font-medium text-slate-700">
                Lock Books Prior To Date
              </label>
              <SettingsInput id="tz-lock-date" type="text" placeholder="DD/MM/YYYY" required value={lockDateInput} onChange={(e) => setLockDateInput(e.target.value)} />
            </div>
            <SettingsActionButtons
              onCancel={() => setIsLockModalOpen(false)}
              saveType="submit"
              saveLabel="Apply Lock"
              extra={
                settingsState.lockAccountingPeriod ? (
                  <SettingsButton
                    variant="danger"
                    onClick={() => {
                      if (handleValueChange) {
                        handleValueChange('lockAccountingPeriod', false, 'Accounting lock removed');
                      }
                      setIsLockModalOpen(false);
                    }}
                  >
                    Unlock Books
                  </SettingsButton>
                ) : null
              }
            />
          </form>
        </SettingsModal>
      )}
    </div>
  );
}
