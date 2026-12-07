import { Info, Link2, ListChecks, Mail, MessageCircle, MessageSquareText, Paperclip, Send, Users } from 'lucide-react';
import React, { useState } from 'react';
import { normalizeMessageChannel } from '../../../utils/documentShare';
import {
  SettingsButton,
  SettingsCheckbox,
  SettingsInput,
  SettingsNotice,
  SettingsRow,
  SettingsRows,
  SettingsSectionCard,
  SettingsSelect,
  SettingsTextarea,
  SettingsToggleRow,
} from './ui/SettingsUI';

const DEFAULT_TXN_CONFIGS = {
  'Sales Transaction': {
    defaultHeader: 'Greetings from {firm_name}',
    defaultFooter: 'Thank you for doing business with us.',
    attachment: 'Tax Invoice PDF Attached',
    docName: 'Invoice',
    sampleRows: [
      { label: 'Invoice Amount', value: '₹ 7,490.00' },
      { label: 'Received', value: '₹ 3,000.00' },
      { label: 'Balance Due', value: '₹ 4,490.00' },
    ],
    currentBalance: '₹ 4,490.00',
    webLinkPrefix: 'View Invoice',
    webLink: 'View Invoice: [Secure document link]',
    paymentLink: 'Pay Online (UPI): https://taxzilla.in/pay/inv-7490',
  },
  'Purchase Transaction': {
    defaultHeader: 'Purchase order placed with {firm_name}',
    defaultFooter: 'Please dispatch with original tax invoice.',
    attachment: 'Purchase Order PDF Attached',
    docName: 'Purchase Bill',
    sampleRows: [
      { label: 'Bill Amount', value: '₹ 14,250.00' },
      { label: 'Paid', value: '₹ 5,000.00' },
      { label: 'Balance Due', value: '₹ 9,250.00' },
    ],
    currentBalance: '₹ 9,250.00',
    webLinkPrefix: 'View Bill',
    webLink: 'View Bill: [Secure document link]',
    paymentLink: null,
  },
  'Payment In Receipt': {
    defaultHeader: 'Receipt of payment acknowledged by {firm_name}',
    defaultFooter: 'Thank you for your timely payment!',
    attachment: 'Payment Receipt PDF Attached',
    docName: 'Payment Receipt',
    sampleRows: [
      { label: 'Amount Received', value: '₹ 3,000.00' },
      { label: 'Payment Mode', value: 'UPI / Online' },
      { label: 'Balance Due', value: '₹ 4,490.00' },
    ],
    currentBalance: '₹ 4,490.00',
    webLinkPrefix: 'View Receipt',
    webLink: 'View Receipt: [Secure document link]',
    paymentLink: null,
  },
};


export default function TransactionMessageSettingsTab({
  settingsState = {},
  handleCheckboxChange,
  handleValueChange,
  showNotification,
  InfoTag,
}) {
  // 'email' or 'whatsapp'; the retired SMS gateway value ('taxzilla') opened WhatsApp, so it reads as WhatsApp.
  const currentMsgType = normalizeMessageChannel(settingsState.messageType);
  const [selectedTxnType, setSelectedTxnType] = useState('Sales Transaction');
  const templates = settingsState.txnMsgTemplates || {};
  const currentConfig = DEFAULT_TXN_CONFIGS[selectedTxnType] || DEFAULT_TXN_CONFIGS['Sales Transaction'];

  // Current header and footer template for the active transaction type
  const currentHeader =
    templates[selectedTxnType]?.header ??
    (selectedTxnType === 'Sales Transaction'
      ? (settingsState.txnMsgHeader || currentConfig.defaultHeader)
      : currentConfig.defaultHeader);

  const currentFooter =
    templates[selectedTxnType]?.footer ??
    (selectedTxnType === 'Sales Transaction'
      ? (settingsState.txnMsgFooter || currentConfig.defaultFooter)
      : currentConfig.defaultFooter);

  const handleSaveTemplate = (newHeader, newFooter) => {
    const updated = {
      ...templates,
      [selectedTxnType]: {
        header: newHeader,
        footer: newFooter,
      },
    };
    if (handleValueChange) {
      handleValueChange('txnMsgTemplates', updated);
      if (selectedTxnType === 'Sales Transaction') {
        handleValueChange('txnMsgHeader', newHeader);
        handleValueChange('txnMsgFooter', newFooter);
      }
    }
  };

  const handleSaveHeader = (val) => {
    handleSaveTemplate(val, currentFooter);
  };

  const handleSaveFooter = (val) => {
    handleSaveTemplate(currentHeader, val);
  };

  const handleResetTemplate = () => {
    handleSaveTemplate(currentConfig.defaultHeader, currentConfig.defaultFooter);
    showNotification?.(`Reset template for ${selectedTxnType} to default`);
  };

  const autoTypes = [
    'Sales',
    'Purchase',
    'Sales Return',
    'Purchase Return',
    'Payment In',
    'Payment Out',
    'Sale Order',
    'Purchase Order',
    'Estimate',
    'Proforma Invoice',
    'Delivery Challan',
    'Cancelled Invoice',
  ];

  const isAutoTypeChecked = (type) => {
    const key = `autoMsg_${type}`;
    if (settingsState[key] !== undefined) return Boolean(settingsState[key]);
    return type !== 'Purchase';
  };

  const showBalance = Boolean(settingsState.partyCurrentBalInMsg);
  const showWebLink = Boolean(settingsState.webInvoiceLinkInMsg ?? true);
  const showPayLink = Boolean(settingsState.sendPaymentLinkInMsg ?? true) && Boolean(currentConfig.paymentLink);

  const toggle = (key, label, defaultOn, extra = {}) => (
    <SettingsToggleRow key={key} label={label} checked={settingsState[key] ?? defaultOn} onChange={() => handleCheckboxChange(key)} {...extra} />
  );

  const previewBody = (
    <>
      <p>{currentHeader}</p>
      <div className="space-y-0.5 py-0.5 font-mono text-[11px] text-slate-800">
        {currentConfig.sampleRows.map((r, i) => (
          <div key={i}>
            {r.label}: {r.value}
          </div>
        ))}
        {showBalance && <div className="font-bold text-amber-800">Current Balance: {currentConfig.currentBalance}</div>}
        {showPayLink && <div className="font-bold text-blue-700">{currentConfig.paymentLink}</div>}
        {showWebLink && currentConfig.webLink && <div className="text-blue-600 underline">{currentConfig.webLink}</div>}
      </div>
      <p className="pt-1">{currentFooter}</p>
    </>
  );

  const channels = [
    {
      id: 'email',
      label: 'Send via Email',
      description: "Share documents using the party's registered email address.",
      msg: 'Preferred channel set to Email',
      icon: Mail,
      iconClass: 'text-sky-600',
    },
    {
      id: 'whatsapp',
      label: 'Send via WhatsApp',
      description: "Share documents using the party's registered mobile number.",
      msg: 'Preferred channel set to WhatsApp',
      icon: MessageCircle,
      iconClass: 'text-green-600',
    },
  ];

  return (
    <div className="@container/tm font-sans">
      <div className="grid grid-cols-1 items-start gap-4 @4xl/tm:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        {/* Left: controls */}
        <div className="flex min-w-0 flex-col gap-4">
          <SettingsSectionCard icon={Send} title="Transaction Message Settings" description="Messages and reminders sent to parties when you save documents.">
            <div className="grid grid-cols-1 gap-2 @xl/tm:grid-cols-2" role="radiogroup" aria-label="Message dispatch channel">
              {channels.map((ch) => {
                const on = currentMsgType === ch.id;
                const Icon = ch.icon;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => handleValueChange && handleValueChange('messageType', ch.id, ch.msg)}
                    data-testid={`message-channel-${ch.id}`}
                    className={`flex min-h-11 items-start gap-2.5 rounded-xl border px-3 py-2 text-left text-[13px] font-medium transition cursor-pointer ${
                      on ? 'border-theme-purple bg-brand-purple-bg/60 text-theme-purple' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-theme-purple' : 'border-slate-300'}`} aria-hidden="true">
                      {on && <span className="h-2 w-2 rounded-full bg-theme-purple" />}
                    </span>
                    <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${ch.iconClass}`} aria-hidden="true" />
                    <span>
                      <span className="block">{ch.label}</span>
                      <span className="block text-[11px] font-normal leading-4 text-slate-500">{ch.description}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {/* What the chosen channel does when a document is shared (Share ▸ Email / WhatsApp on any document). */}
            <div className="mt-3" data-testid="message-channel-info">
              {currentMsgType === 'email' ? (
                <SettingsNotice tone="info" icon={Info}>
                  Documents are emailed by Taxzilla&apos;s email service to the email address saved on the party, with a secure link to the
                  PDF (valid for 30 days). The sender and whether these emails are allowed follow your administrator&apos;s email settings.
                  The share window shows the delivery status: Pending, Sent or Failed. A party without a valid email address is pointed out
                  so you can update it.
                </SettingsNotice>
              ) : (
                <SettingsNotice tone="info" icon={Info}>
                  WhatsApp opens with the mobile number saved on the party (91 is added to a 10-digit Indian number) and the message filled
                  in, including a secure link to the PDF. You press Send in WhatsApp; Taxzilla cannot confirm that the message was delivered.
                </SettingsNotice>
              )}
            </div>
          </SettingsSectionCard>

          <SettingsSectionCard icon={Users} title="Message Recipient Settings:" flush>
            <SettingsRows>
              {toggle('sendMsgToParty', 'Send Message to Party', true)}
              {toggle(
                'sendTxnUpdateMsg',
                <>
                  Send Transaction Update Message <span className="font-bold text-rose-500" aria-hidden="true">*</span>
                </>,
                false,
              )}
              {toggle('sendMsgCopyToSelf', 'Send Message Copy to Self', false)}
              {toggle('autoShareInvoicesTaxzilla', 'Auto Share Invoices on Taxzilla Network', false)}
            </SettingsRows>
          </SettingsSectionCard>

          <SettingsSectionCard icon={Link2} title="Message Content &amp; Links:" flush>
            <SettingsRows>
              {toggle('partyCurrentBalInMsg', 'Party Current Balance in Message', false)}
              {toggle('webInvoiceLinkInMsg', 'Web Invoice Link in Message', true)}
              {toggle('sendPaymentLinkInMsg', 'Include UPI / NetBanking Payment Link', true)}
            </SettingsRows>
          </SettingsSectionCard>

          <SettingsSectionCard icon={ListChecks} title="Send Automatic Message for:" description="Document types that send a message when saved.">
            <div className="grid grid-cols-1 gap-x-4 min-[400px]:grid-cols-2 @2xl/tm:grid-cols-3">
              {autoTypes.map((type) => (
                <SettingsCheckbox key={type} label={type} checked={isAutoTypeChecked(type)} onChange={() => handleCheckboxChange(`autoMsg_${type}`)} />
              ))}
            </div>
          </SettingsSectionCard>
        </div>

        {/* Right: template editor and live preview */}
        <div className="min-w-0 @4xl/tm:sticky @4xl/tm:top-4">
          <SettingsSectionCard
            icon={MessageSquareText}
            title="Edit Message Template"
            actions={
              <SettingsButton size="sm" variant="ghost" className="text-theme-purple" onClick={handleResetTemplate} title="Reset to recommended default template">
                Reset Default
              </SettingsButton>
            }
          >
            <div className="space-y-3">
              <SettingsRow
                className="py-0"
                label="Transaction Type :"
                htmlFor="tz-tm-type"
                control={
                  <SettingsSelect id="tz-tm-type" value={selectedTxnType} onChange={(e) => setSelectedTxnType(e.target.value)} className="w-48">
                    <option value="Sales Transaction">Sales Transaction</option>
                    <option value="Purchase Transaction">Purchase Transaction</option>
                    <option value="Payment In Receipt">Payment In Receipt</option>
                  </SettingsSelect>
                }
              />

              <div className="space-y-2.5 rounded-xl border border-slate-200 p-3">
                <SettingsTextarea
                  aria-label="Message header"
                  rows={2}
                  value={currentHeader}
                  onChange={(e) => handleSaveHeader(e.target.value)}
                  placeholder="Header greeting..."
                  className="min-h-0 resize-none"
                />
                <div className="space-y-1 rounded-lg border border-slate-200/70 bg-slate-50 p-2.5 font-mono text-[11px] text-slate-600">
                  {currentConfig.sampleRows.map((r, i) => (
                    <p key={i}>
                      {r.label}: {r.value}
                    </p>
                  ))}
                </div>
                <SettingsInput
                  type="text"
                  aria-label="Message footer"
                  placeholder="Footer / Sign-off"
                  value={currentFooter}
                  onChange={(e) => handleSaveFooter(e.target.value)}
                  className="border-dashed"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  {currentMsgType === 'whatsapp' ? 'WhatsApp Preview' : 'Email Preview'}
                </span>
              </div>

              {currentMsgType === 'whatsapp' ? (
                <div className="space-y-2 rounded-xl border border-brand-green-border bg-brand-green-bg p-3.5 text-xs text-slate-800">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-green-800">
                    <Paperclip className="h-3.5 w-3.5" aria-hidden="true" /> {currentConfig.docName} PDF via a secure link (WhatsApp links cannot attach files)
                  </div>
                  <div className="space-y-1 whitespace-pre-line font-medium leading-snug text-slate-900">{previewBody}</div>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-sky-200 bg-sky-50 p-3.5 text-xs text-slate-800" data-testid="email-preview">
                  <div className="border-b border-sky-200/60 pb-1.5 text-[11px] text-sky-900">
                    <div><span className="font-semibold">To:</span> the party&apos;s registered email address</div>
                    <div><span className="font-semibold">Subject:</span> {currentConfig.docName} {'{number}'} from {'{firm_name}'}</div>
                  </div>
                  <div className="space-y-1 whitespace-pre-line font-medium leading-snug text-slate-900">{previewBody}</div>
                  <div className="flex items-center gap-1.5 border-t border-sky-200/60 pt-1 text-[10px] text-slate-500">
                    <Paperclip className="h-3 w-3" aria-hidden="true" /> {currentConfig.docName} PDF via a secure link
                  </div>
                </div>
              )}
            </div>
          </SettingsSectionCard>
        </div>
      </div>
    </div>
  );
}
