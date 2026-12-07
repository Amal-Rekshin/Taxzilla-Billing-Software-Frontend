import { BellRing, Gift, ListPlus, MessageSquare, Users } from 'lucide-react';
import React, { useState } from 'react';
import {
  SettingsActionButtons,
  SettingsCardGrid,
  SettingsCheckbox,
  SettingsInput,
  SettingsModal,
  SettingsNavigationRow,
  SettingsRow,
  SettingsRows,
  SettingsSectionCard,
  SettingsTextarea,
  SettingsToggle,
  SettingsToggleRow,
} from './ui/SettingsUI';

const defaultFieldNames = {
  1: 'Contact Person',
  2: 'PAN Number',
  3: 'Area / Region',
  4: 'Registration Date',
};

export default function PartySettingsTab({
  settingsState,
  handleCheckboxChange,
  handleValueChange,
  showNotification,
  InfoTag,
}) {
  const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);
  const [reminderTemplate, setReminderTemplate] = useState(
    settingsState.partyReminderTemplate ||
      'Dear {party_name}, this is a gentle reminder that an outstanding balance of ₹{due_amount} is pending. Kindly clear the dues via UPI or Bank transfer. Thank you, {firm_name}.'
  );

  const handleSaveReminderTemplate = (e) => {
    e.preventDefault();
    if (handleValueChange) {
      handleValueChange('partyReminderTemplate', reminderTemplate, 'Party reminder message saved');
    }
    showNotification?.('Party reminder message saved');
    setIsReminderModalOpen(false);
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

  return (
    <div className="font-sans">
      <SettingsCardGrid>
        {/* Core party settings */}
        <SettingsSectionCard icon={Users} title="Party Master Rules" description="What is captured and printed for every party." flush>
          <SettingsRows>
            {toggle('partyGrouping', 'Party Grouping (Retailer / Wholesaler / Distributor)')}
            {toggle('shippingAddress', 'Shipping Address')}
            {toggle('printShippingAddress', 'Print Shipping Address on Invoices')}
            {toggle('managePartyStatus', 'Manage Party Status (Active / Inactive)')}
          </SettingsRows>
        </SettingsSectionCard>

        {/* Payment reminders */}
        <SettingsSectionCard icon={BellRing} title="Payment Reminders" description="Remind yourself about party payments that fall due." flush>
          <SettingsRows>
            <SettingsToggleRow
              label="Enable Payment Due Reminders"
              checked={settingsState.enablePaymentReminder ?? true}
              onChange={() => handleCheckboxChange('enablePaymentReminder')}
            />
            <SettingsRow
              label="Remind me for payment due in"
              htmlFor="tz-reminder-days"
              control={
                <div className="flex items-center gap-2">
                  <SettingsInput
                    id="tz-reminder-days"
                    type="number"
                    min={1}
                    max={30}
                    value={settingsState.paymentReminderDays || 3}
                    onChange={(e) => handleValueChange && handleValueChange('paymentReminderDays', Number(e.target.value) || 1)}
                    className="w-20 text-center font-semibold"
                  />
                  <span className="text-[13px] text-slate-500">(days)</span>
                </div>
              }
            />
            <div className="tz-row py-2">
              <SettingsNavigationRow
                className="-mx-3"
                icon={MessageSquare}
                label="Customize Reminder Message"
                description="Text sent with payment reminders"
                onClick={() => setIsReminderModalOpen(true)}
              />
            </div>
          </SettingsRows>
        </SettingsSectionCard>

        {/* Additional custom fields */}
        <SettingsSectionCard icon={ListPlus} title="Additional Party Fields" description="Enable and rename custom fields to store company-specific party data.">
          <div className="space-y-2.5">
            {[1, 2, 3, 4].map((num) => {
              const isEnabled = settingsState[`partyField_${num}`] ?? false;
              const fieldName =
                settingsState[`partyField_${num}_name`] !== undefined ? settingsState[`partyField_${num}_name`] : defaultFieldNames[num];
              const printChecked = settingsState[`partyField_${num}_print`] ?? false;

              return (
                <div key={num} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-center gap-3">
                    <SettingsToggle
                      aria-label={`Enable custom field ${num}`}
                      checked={isEnabled}
                      onChange={() => handleCheckboxChange(`partyField_${num}`)}
                    />
                    <SettingsInput
                      type="text"
                      aria-label={`Custom field ${num} name`}
                      value={fieldName}
                      onChange={(e) => handleValueChange && handleValueChange(`partyField_${num}_name`, e.target.value)}
                      placeholder={defaultFieldNames[num]}
                      className="min-w-0 flex-1 font-medium"
                    />
                  </div>
                  <SettingsCheckbox
                    className="mt-2 pl-12"
                    label="Show in Print Invoice"
                    checked={printChecked}
                    onChange={() => handleCheckboxChange(`partyField_${num}_print`)}
                  />
                </div>
              );
            })}
          </div>
        </SettingsSectionCard>

        {/* Loyalty program */}
        <SettingsSectionCard icon={Gift} title="Customer Loyalty Points" description="Reward repeat retail and wholesale customers with points redeemable on future billing vouchers." flush>
          <SettingsRows>
            <SettingsToggleRow
              label="Enable Customer Loyalty Points"
              checked={settingsState.enableLoyaltyPoint ?? true}
              onChange={() => handleCheckboxChange('enableLoyaltyPoint')}
            />
            <SettingsRow
              label="Loyalty Ratio"
              description="Points earned per ₹100 spent"
              htmlFor="tz-loyalty-ratio"
              control={
                <div className="flex items-center gap-2">
                  <span className="text-[13px] text-slate-500">Earn</span>
                  <SettingsInput
                    id="tz-loyalty-ratio"
                    type="number"
                    min={1}
                    value={settingsState.loyaltyPointsPer100 || 1}
                    onChange={(e) => handleValueChange && handleValueChange('loyaltyPointsPer100', Number(e.target.value) || 1)}
                    className="w-20 text-center font-semibold"
                  />
                  <span className="text-[13px] text-slate-500">point(s) per ₹100 spent</span>
                </div>
              }
            />
          </SettingsRows>
        </SettingsSectionCard>
      </SettingsCardGrid>

      {/* Modal: Reminder Message */}
      {isReminderModalOpen && (
        <SettingsModal icon={MessageSquare} title="Customize Payment Reminder" onClose={() => setIsReminderModalOpen(false)}>
          <form onSubmit={handleSaveReminderTemplate} className="space-y-3">
            <label htmlFor="tz-reminder-template" className="block text-xs font-medium text-slate-700">
              Reminder Message Format
            </label>
            <SettingsTextarea
              id="tz-reminder-template"
              rows={4}
              value={reminderTemplate}
              onChange={(e) => setReminderTemplate(e.target.value)}
              className="resize-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {['{party_name}', '{due_amount}', '{firm_name}'].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setReminderTemplate((prev) => prev + ' ' + tag)}
                  className="rounded-md border border-brand-purple-border bg-brand-purple-bg px-2 py-1 font-mono text-[11px] font-semibold text-theme-purple hover:bg-purple-100 cursor-pointer"
                >
                  {tag}
                </button>
              ))}
            </div>
            <SettingsActionButtons onCancel={() => setIsReminderModalOpen(false)} saveType="submit" saveLabel="Save Template" />
          </form>
        </SettingsModal>
      )}
    </div>
  );
}
