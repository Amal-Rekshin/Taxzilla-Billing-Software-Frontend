import {
  Bell,
  Calendar,
  CheckCircle2,
  Clock,
  Mail,
  MessageSquare,
  Send,
  Sparkles,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { getActiveAccountName } from '../../../utils/settingsStorage';
import settingsStorage from '../../../utils/settingsStorage';
import salesStorage from '../../../utils/salesStorage';
import {
  SettingsActionButtons,
  SettingsButton,
  SettingsCardGrid,
  SettingsInput,
  SettingsNotice,
  SettingsRows,
  SettingsSectionCard,
  SettingsSelect,
  SettingsTextarea,
  SettingsToggleRow,
} from './ui/SettingsUI';
import { buildShareUrl, computeServiceReminders, fillTemplate, openShareUrl } from '../../../utils/messaging';

export default function ServiceRemindersSettingsTab({
  settingsState,
  handleCheckboxChange,
  handleValueChange,
  showNotification,
  InfoTag,
}) {
  const [isEnabled, setIsEnabled] = useState(settingsState.enableServiceReminders ?? true);
  const [intervalDays, setIntervalDays] = useState(settingsState.reminderIntervalDays || 90);
  const [advanceDays, setAdvanceDays] = useState(settingsState.reminderAdvanceDays || 7);
  const [channel, setChannel] = useState(settingsState.reminderChannel || 'email');
  const [templateText, setTemplateText] = useState(
    settingsState.reminderTemplate ||
      'Dear {party_name}, your service for {item_name} is due on {due_date}. Please contact {firm_name} at {phone}.'
  );

  useEffect(() => {
    setIsEnabled(settingsState.enableServiceReminders ?? true);
  }, [settingsState.enableServiceReminders]);

  useEffect(() => {
    if (settingsState.reminderIntervalDays) {
      setIntervalDays(settingsState.reminderIntervalDays);
    }
  }, [settingsState.reminderIntervalDays]);

  useEffect(() => {
    if (settingsState.reminderAdvanceDays) {
      setAdvanceDays(settingsState.reminderAdvanceDays);
    }
  }, [settingsState.reminderAdvanceDays]);

  useEffect(() => {
    if (settingsState.reminderChannel) {
      setChannel(settingsState.reminderChannel);
    }
  }, [settingsState.reminderChannel]);

  useEffect(() => {
    if (settingsState.reminderTemplate) {
      setTemplateText(settingsState.reminderTemplate);
    }
  }, [settingsState.reminderTemplate]);

  // Reminders are computed from this firm's sale invoices; only the dispatched state is stored
  // (per firm, server-backed 'service_reminders' namespace).
  const [dispatched, setDispatched] = useState(() => settingsStorage.getNamespace('service_reminders', {})?.dispatched || {});
  const [invoices, setInvoices] = useState(() => salesStorage.getSaleInvoices() || []);

  useEffect(() => {
    const reloadNs = (e) => {
      const ns = e?.detail?.ns;
      if (ns && ns !== '*' && ns !== 'service_reminders') return;
      setDispatched(settingsStorage.getNamespace('service_reminders', {})?.dispatched || {});
    };
    const reloadSales = () => setInvoices(salesStorage.getSaleInvoices() || []);
    window.addEventListener('taxzilla_settings_ns_updated', reloadNs);
    window.addEventListener('taxzilla_active_firm_changed', reloadNs);
    window.addEventListener('taxzilla_active_firm_changed', reloadSales);
    window.addEventListener('taxzilla_sales_data_updated', reloadSales);
    return () => {
      window.removeEventListener('taxzilla_settings_ns_updated', reloadNs);
      window.removeEventListener('taxzilla_active_firm_changed', reloadNs);
      window.removeEventListener('taxzilla_active_firm_changed', reloadSales);
      window.removeEventListener('taxzilla_sales_data_updated', reloadSales);
    };
  }, []);

  const activeReminders = useMemo(
    () =>
      isEnabled
        ? computeServiceReminders(invoices, { intervalDays: settingsState.reminderIntervalDays, advanceDays: settingsState.reminderAdvanceDays }, dispatched)
        : [],
    [invoices, dispatched, isEnabled, settingsState.reminderIntervalDays, settingsState.reminderAdvanceDays]
  );

  const handleToggleEnable = () => {
    const nextVal = !isEnabled;
    setIsEnabled(nextVal);
    if (handleValueChange) {
      handleValueChange(
        'enableServiceReminders',
        nextVal,
        nextVal ? 'Service Reminders activated' : 'Service Reminders paused'
      );
    }
    if (showNotification) {
      showNotification(nextVal ? 'Service Reminders activated' : 'Service Reminders paused');
    }
  };

  const handleChannelSelect = (chId) => {
    setChannel(chId);
    if (handleValueChange) {
      handleValueChange('reminderChannel', chId);
    }
  };

  const handleSaveConfig = () => {
    const interval = Number(intervalDays);
    const advance = Number(advanceDays);
    if (!Number.isFinite(interval) || interval < 1 || interval > 3650) {
      if (showNotification) showNotification('Service interval must be between 1 and 3650 days');
      return;
    }
    if (!Number.isFinite(advance) || advance < 0 || advance > 365) {
      if (showNotification) showNotification('Advance notice must be between 0 and 365 days');
      return;
    }
    if (!String(templateText || '').trim()) {
      if (showNotification) showNotification('Reminder message cannot be empty');
      return;
    }
    if (handleValueChange) {
      handleValueChange('reminderIntervalDays', Number(intervalDays));
      handleValueChange('reminderAdvanceDays', Number(advanceDays));
      handleValueChange('reminderChannel', channel);
      handleValueChange('reminderTemplate', templateText, 'Service reminder rules saved');
    }
    if (showNotification) {
      showNotification('Service reminder rules saved successfully');
    }
  };

  const firmPhone = settingsState.phoneText || '';
  const firmName = settingsState.companyName || getActiveAccountName();

  const handleTriggerSendNow = (reminder) => {
    const message = fillTemplate(templateText, {
      party_name: reminder.party,
      item_name: reminder.item,
      due_date: reminder.dueDate,
      phone: firmPhone,
      firm_name: firmName,
      invoice_no: reminder.invoiceNo,
    });
    if ((channel === 'whatsapp' || channel === 'sms') && !reminder.contact) {
      if (showNotification) showNotification(`No phone number on invoice for ${reminder.party}`);
      return;
    }
    const url = buildShareUrl(channel, {
      phone: reminder.contact,
      email: reminder.email,
      subject: `Service reminder: ${reminder.item}`,
      message,
    });
    openShareUrl(url);

    const nextDispatched = { ...dispatched, [reminder.key]: new Date().toISOString() };
    setDispatched(nextDispatched);
    const ns = settingsStorage.getNamespace('service_reminders', {}) || {};
    settingsStorage.setNamespace('service_reminders', { ...ns, dispatched: nextDispatched });

    if (showNotification) {
      showNotification(`Service reminder opened for ${reminder.party} via ${(channel || 'whatsapp').toUpperCase()}`);
    }
  };

  const previewRendered = fillTemplate(templateText, {
    party_name: 'Customer Name',
    item_name: 'Item / Service',
    due_date: '10/11/2026',
    phone: firmPhone || '{phone}',
    firm_name: firmName,
    invoice_no: 'INV-001',
  });

  const statusBadge = (r) => {
    const isDispatched = r.status === 'DISPATCHED';
    return (
      <span
        className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
          isDispatched
            ? 'border-brand-green-border bg-brand-green-bg text-green-800'
            : r.status === 'PENDING'
            ? 'border-amber-200 bg-amber-50 text-amber-800'
            : 'border-sky-200 bg-sky-50 text-sky-700'
        }`}
      >
        {isDispatched ? 'SENT' : r.status}
      </span>
    );
  };
  const sendButton = (r) => {
    const isDispatched = r.status === 'DISPATCHED';
    return (
      <SettingsButton
        size="sm"
        variant={isDispatched ? 'secondary' : 'soft'}
        icon={isDispatched ? CheckCircle2 : Send}
        disabled={isDispatched}
        onClick={() => handleTriggerSendNow(r)}
      >
        {isDispatched ? 'Sent' : 'Send Now'}
      </SettingsButton>
    );
  };

  return (
    <div className="flex flex-col gap-4 font-sans">
      {/* Master switch */}
      <SettingsSectionCard icon={Bell} title="Automated Service Reminders" description="Notify customers about upcoming equipment maintenance, warranties, vehicle services, and recurring subscriptions." flush>
        <SettingsRows>
          <SettingsToggleRow
            label={isEnabled ? 'Reminders Active' : 'Enable Reminders'}
            description={isEnabled ? 'Reminders are computed from this firm’s sale invoices.' : 'Reminders are paused for this firm.'}
            checked={isEnabled}
            onChange={handleToggleEnable}
          />
        </SettingsRows>
      </SettingsSectionCard>

      <SettingsNotice tone="neutral" icon={Sparkles} title="Retain 35% More Customers with Proactive Reminders">
        Taxzilla automatically tracks sale dates and notifies parties before their AMC, warranty, or oil change expires.
      </SettingsNotice>

      {isEnabled ? (
        <>
          <SettingsCardGrid>
            {/* Interval & delivery channels */}
            <SettingsSectionCard icon={Clock} title="Interval &amp; Delivery Channels" description="When reminders fall due and how they are sent.">
              <div className="space-y-4">
                <div>
                  <label htmlFor="tz-sr-interval" className="mb-1 block text-[13px] font-medium text-slate-800">
                    Default Service Interval
                  </label>
                  <SettingsSelect id="tz-sr-interval" wrapperClassName="w-full" value={intervalDays} onChange={(e) => setIntervalDays(Number(e.target.value))}>
                    <option value={30}>Every 30 Days (Monthly Service)</option>
                    <option value={60}>Every 60 Days (Bi-Monthly)</option>
                    <option value={90}>Every 90 Days (Quarterly Maintenance)</option>
                    <option value={180}>Every 180 Days (Half-Yearly AMC)</option>
                    <option value={365}>Every 365 Days (Annual Warranty / Renewal)</option>
                  </SettingsSelect>
                </div>

                <div>
                  <label htmlFor="tz-sr-advance" className="mb-1 block text-[13px] font-medium text-slate-800">
                    Send Advance Notice Before Due Date
                  </label>
                  <div className="flex items-center gap-2">
                    <SettingsInput
                      id="tz-sr-advance"
                      type="number"
                      min={1}
                      max={30}
                      value={advanceDays}
                      onChange={(e) => setAdvanceDays(Number(e.target.value) || 1)}
                      className="w-20 text-center font-semibold"
                    />
                    <span className="text-[13px] text-slate-500">Days prior to service due date</span>
                  </div>
                </div>

                <div>
                  <span className="mb-1.5 block text-[13px] font-medium text-slate-800" id="tz-sr-channel">
                    Preferred Dispatch Channel
                  </span>
                  <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="tz-sr-channel">
                    {[
                      { id: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
                      { id: 'sms', label: 'SMS', icon: Send },
                      { id: 'email', label: 'Email', icon: Mail },
                    ].map((ch) => {
                      const Icon = ch.icon;
                      const isSelected = channel === ch.id;
                      return (
                        <button
                          key={ch.id}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => handleChannelSelect(ch.id)}
                          className={`flex h-16 flex-col items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                            isSelected ? 'border-theme-purple bg-brand-purple-bg/60 text-theme-purple' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                          <span>{ch.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <SettingsActionButtons onSave={handleSaveConfig} saveLabel="Save Reminder Rules" />
              </div>
            </SettingsSectionCard>

            {/* Template & preview */}
            <SettingsSectionCard icon={MessageSquare} title="Message Template &amp; WhatsApp Preview" description="Text sent to the customer. Tap a field to insert it.">
              <div className="space-y-3">
                <div>
                  <label htmlFor="tz-sr-template" className="mb-1 block text-[13px] font-medium text-slate-800">
                    Custom Message Template
                  </label>
                  <SettingsTextarea id="tz-sr-template" rows={3} value={templateText} onChange={(e) => setTemplateText(e.target.value)} className="resize-none" />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {['{party_name}', '{item_name}', '{due_date}', '{phone}'].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setTemplateText((prev) => prev + ' ' + tag)}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] font-semibold text-slate-600 transition hover:border-brand-purple-border hover:bg-brand-purple-bg hover:text-theme-purple cursor-pointer"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <span>Live Message Preview</span>
                    <span className="font-mono text-green-800">Channel: {(channel || 'email').toUpperCase()}</span>
                  </div>
                  <div className="rounded-lg border-l-4 border-theme-green bg-white p-3 text-[13px] leading-relaxed text-slate-800">{previewRendered}</div>
                </div>
              </div>
            </SettingsSectionCard>
          </SettingsCardGrid>

          {/* Upcoming reminders */}
          <SettingsSectionCard
            icon={Calendar}
            title={<>Upcoming Service Reminders (due within {Number(advanceDays) || 0} days &amp; overdue)</>}
            actions={<span className="whitespace-nowrap text-xs font-medium text-slate-500">{activeReminders.length} Parties Queued</span>}
            flush
          >
            <div className="@container/rem">
              {activeReminders.length === 0 && <p className="px-5 pb-5 text-[13px] text-slate-500">No service reminders are due right now.</p>}

              {/* Narrow: one card per reminder */}
              {activeReminders.length > 0 && (
                <ul className="divide-y divide-slate-100 border-t border-slate-100 @2xl/rem:hidden">
                  {activeReminders.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-slate-800">{r.party}</p>
                        <p className="truncate text-xs text-slate-500">{r.item}</p>
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-theme-purple">{r.dueDate}</span>
                          {r.contact && <span className="font-mono text-slate-500">{r.contact}</span>}
                          {statusBadge(r)}
                        </p>
                      </div>
                      {sendButton(r)}
                    </li>
                  ))}
                </ul>
              )}

              {/* Wide: table */}
              <div className="hidden overflow-x-auto @2xl/rem:block">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-y border-slate-100 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-2.5">Party Name</th>
                      <th className="px-4 py-2.5">Service Description</th>
                      <th className="px-4 py-2.5">Service Due Date</th>
                      <th className="px-4 py-2.5">Contact</th>
                      <th className="px-4 py-2.5 text-center">Status</th>
                      <th className="px-5 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeReminders.map((r) => (
                      <tr key={r.id} className="transition hover:bg-slate-50/70">
                        <td className="px-5 py-3 text-[13px] font-semibold text-slate-800">{r.party}</td>
                        <td className="px-4 py-3 text-slate-600">{r.item}</td>
                        <td className="px-4 py-3 font-mono font-semibold text-theme-purple">{r.dueDate}</td>
                        <td className="px-4 py-3 font-mono text-slate-500">{r.contact}</td>
                        <td className="px-4 py-3 text-center">{statusBadge(r)}</td>
                        <td className="px-5 py-3 text-right">
                          <div className="flex justify-end">{sendButton(r)}</div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </SettingsSectionCard>
        </>
      ) : (
        <div className="space-y-3 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-purple-bg text-theme-purple">
            <Bell className="h-6 w-6" />
          </div>
          <h4 className="text-sm font-semibold text-slate-800">Service Reminders are Paused</h4>
          <p className="mx-auto max-w-sm text-xs text-slate-500">
            Enable Service Reminders above to automatically send WhatsApp, SMS, or Email alerts to customers before their maintenance dues.
          </p>
          <SettingsButton variant="primary" onClick={handleToggleEnable}>
            Turn On Service Reminders
          </SettingsButton>
        </div>
      )}
    </div>
  );
}
