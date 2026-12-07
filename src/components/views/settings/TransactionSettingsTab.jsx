import {
  Calendar,
  ChevronDown,
  DollarSign,
  FileText,
  Hash,
  Layers,
  Percent,
  Receipt,
  RotateCcw,
  Save,
  Sparkles,
  Table2,
  Trash2,
  Truck,
  X
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '../../../services/api';
import settingsStorage, { getActiveFirmId } from '../../../utils/settingsStorage';
import {
  SettingsButton,
  SettingsCardGrid,
  SettingsInfo,
  SettingsNavigationRow,
  SettingsRows,
  SettingsSectionCard,
  SettingsSelect,
  SettingsToggleRow,
} from './ui/SettingsUI';

// Prefix Dropdown Component with Preset Options + Custom Input
function PrefixDropdown({ label, value, defaultPrefix = 'INV', onChange, isOpen, onToggle }) {
  const [customVal, setCustomVal] = useState('');
  const [options, setOptions] = useState([
    { text: 'None', badge: null },
    { text: '2026-27', badge: 'MOST USED', badgeColor: 'bg-sky-100 text-theme-purple font-bold' },
    { text: 'FY26-27', badge: 'Financial Year', badgeColor: 'text-slate-400 font-normal' },
    { text: defaultPrefix, badge: `(${defaultPrefix}- default)`, badgeColor: 'text-slate-400 font-normal' },
    { text: 'T', badge: '(Firm initials)', badgeColor: 'text-slate-400 font-normal' },
  ]);

  const handleAddCustom = (e) => {
    e.preventDefault();
    if (customVal.trim()) {
      const trimmed = customVal.trim();
      if (!options.some((o) => o.text.toLowerCase() === trimmed.toLowerCase())) {
        setOptions((prev) => [...prev, { text: trimmed, badge: 'CUSTOM' }]);
      }
      onChange(trimmed);
      setCustomVal('');
      onToggle();
    }
  };

  return (
    <div className="relative">
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      <button
        type="button"
        onClick={onToggle}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`${label} prefix: ${value || defaultPrefix}`}
        className="flex h-9 w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3 text-left text-[13px] font-medium text-slate-800 outline-none transition hover:border-slate-400 focus-visible:border-theme-purple focus-visible:ring-2 focus-visible:ring-theme-purple/15 cursor-pointer"
      >
        <span className="truncate">{value || defaultPrefix}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
      </button>

      {isOpen && (
        <div className="absolute left-0 top-full mt-1 w-64 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 rounded-xl shadow-xl z-50 p-2 space-y-1.5 font-sans animate-in fade-in zoom-in-95">
          <div className="max-h-48 overflow-y-auto space-y-0.5 pr-1">
            {options.map((opt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  onChange(opt.text);
                  onToggle();
                }}
                className={`w-full text-left px-3 py-1.5 rounded-lg flex items-center justify-between text-xs transition cursor-pointer ${
                  value === opt.text
                    ? 'bg-brand-purple-bg font-bold text-theme-purple'
                    : 'hover:bg-slate-50 text-slate-700 font-semibold'
                }`}
              >
                <span className="text-xs font-bold">{opt.text}</span>
                {opt.badge && (
                  <span
                    className={`text-[9px] px-2 py-0.5 rounded-full ${
                      opt.badgeColor || 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {opt.badge}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5">
            <input
              type="text"
              placeholder="e.g. TAX/"
              value={customVal}
              onChange={(e) => setCustomVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddCustom(e);
              }}
              className="flex-1 bg-slate-50 border border-slate-300 rounded-md px-2 py-1 text-xs text-slate-800 outline-none focus:border-theme-purple focus:bg-white"
            />
            <button
              type="button"
              onClick={handleAddCustom}
              className="bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs px-3 py-1 rounded-md shadow-xs transition cursor-pointer"
            >
              ADD
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const DEFAULT_PREFIX_MAP = {
  sale: 'INV',
  creditNote: 'CN',
  saleOrder: 'SO',
  purchaseOrder: 'PO',
  estimate: 'EST',
  proformaInvoice: 'PI',
  deliveryChallan: 'DC',
  paymentIn: 'RCPT',
};

const PREFIX_REGEX = /^[A-Za-z0-9/_-]{1,16}$/;

function validatePrefixValue(raw) {
  const val = String(raw || '').trim();
  if (!val) return 'Prefix cannot be empty.';
  if (/\s/.test(val)) return 'Prefix cannot contain spaces.';
  if (val.length > 16) return 'Prefix cannot exceed 16 characters.';
  if (!PREFIX_REGEX.test(val)) return 'Only letters, digits, /, _, - are allowed.';
  return null;
}

// Tooltip / Interactive Info Popover
export default function TransactionSettingsTab({
  settingsState,
  handleCheckboxChange,
  handleValueChange,
  setSettingsState,
  showNotification,
}) {
  const [activeOpenPrefix, setActiveOpenPrefix] = useState(null);

  // Real multi-firm prefix configuration state (keyed by firm ID, staged locally until explicit Save)
  const [firmsList, setFirmsList] = useState([]);
  const [selectedPrefixFirmId, setSelectedPrefixFirmId] = useState(() => getActiveFirmId());
  const [savedPrefixConfig, setSavedPrefixConfig] = useState(() => ({
    prefixes: { ...DEFAULT_PREFIX_MAP, ...(settingsState.prefixes || {}) },
    autoRenumberAfterDraftDeletion: Boolean(settingsState.autoRenumberAfterDraftDeletion),
  }));
  const [draftPrefixConfig, setDraftPrefixConfig] = useState(savedPrefixConfig);
  const [prefixLoading, setPrefixLoading] = useState(false);
  const [prefixSaving, setPrefixSaving] = useState(false);
  const [prefixError, setPrefixError] = useState('');

  const prefixDirty = useMemo(
    () => JSON.stringify(draftPrefixConfig) !== JSON.stringify(savedPrefixConfig),
    [draftPrefixConfig, savedPrefixConfig]
  );

  const loadFirmPrefixes = useCallback(async (firmId) => {
    if (!firmId) return;
    setPrefixLoading(true);
    setPrefixError('');
    try {
      let appSettings = null;
      if (api?.firmSettings?.getAll) {
        const res = await api.firmSettings.getAll(firmId);
        appSettings = res?.namespaces?.app || res?.app || {};
      } else {
        appSettings = settingsStorage.getSettings(firmId) || {};
      }
      const normalized = {
        prefixes: { ...DEFAULT_PREFIX_MAP, ...(appSettings?.prefixes || {}) },
        autoRenumberAfterDraftDeletion: Boolean(appSettings?.autoRenumberAfterDraftDeletion),
      };
      setSavedPrefixConfig(normalized);
      setDraftPrefixConfig(normalized);
    } catch (err) {
      setPrefixError(err?.message || 'Failed to load firm prefix configuration.');
      const fallback = settingsStorage.getSettings(firmId) || {};
      const normalized = {
        prefixes: { ...DEFAULT_PREFIX_MAP, ...(fallback?.prefixes || {}) },
        autoRenumberAfterDraftDeletion: Boolean(fallback?.autoRenumberAfterDraftDeletion),
      };
      setSavedPrefixConfig(normalized);
      setDraftPrefixConfig(normalized);
    } finally {
      setPrefixLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    const init = async () => {
      try {
        if (api?.firms?.list) {
          const list = await api.firms.list();
          if (mounted && Array.isArray(list) && list.length > 0) {
            setFirmsList(list);
          }
        }
      } catch {}
      if (mounted) {
        loadFirmPrefixes(selectedPrefixFirmId);
      }
    };
    init();
    return () => { mounted = false; };
  }, [loadFirmPrefixes, selectedPrefixFirmId]);

  // Modals state
  const [modalType, setModalType] = useState(null); // 'paymentTerms' | 'termsConditions' | 'additionalFields' | 'transportDetails' | 'additionalCharges' | 'countText'

  // Local Modal Form States
  const [paymentTermsList, setPaymentTermsList] = useState(() =>
    settingsState.paymentTermsList || ['Due on Receipt', 'Net 7', 'Net 15', 'Net 30', 'Net 45', 'Net 60']
  );
  const [defaultTerm, setDefaultTerm] = useState(() =>
    settingsState.defaultPaymentTerm || 'Due on Receipt'
  );
  const [newCustomTerm, setNewCustomTerm] = useState('');

  const [termsText, setTermsText] = useState(() =>
    settingsState.termsAndConditionsText ||
    '1. Goods once sold will not be taken back or exchanged.\n2. All disputes are subject to local jurisdiction only.\n3. Interest @ 18% p.a. will be charged if payment is not made within the due date.'
  );

  const [additionalFieldsList, setAdditionalFieldsList] = useState(() =>
    settingsState.additionalFields || [
      { id: 1, name: 'Delivery Note', enabled: false, print: false },
      { id: 2, name: 'Dispatch Doc No.', enabled: false, print: false },
      { id: 3, name: 'Dispatched through', enabled: false, print: false },
      { id: 4, name: 'Destination', enabled: false, print: false },
      { id: 5, name: 'Carrier / Vehicle No.', enabled: false, print: false },
    ]
  );
  const [newFieldName, setNewFieldName] = useState('');

  const [transportState, setTransportState] = useState(() =>
    settingsState.transportationDetails || {
      enabled: false,
      transporterName: '',
      lrNo: '',
      vehicleNo: '',
      dateOfSupply: '',
    }
  );

  const [chargesList, setChargesList] = useState(() =>
    settingsState.additionalCharges || [
      { id: 1, name: 'Shipping / Freight', defaultAmount: 0, taxPercent: 18, enabled: false },
      { id: 2, name: 'Packaging Charges', defaultAmount: 0, taxPercent: 18, enabled: false },
      { id: 3, name: 'Insurance Charges', defaultAmount: 0, taxPercent: 18, enabled: false },
    ]
  );
  const [newChargeName, setNewChargeName] = useState('');
  const [newChargeTax, setNewChargeTax] = useState(18);

  const [countCustomLabel, setCountCustomLabel] = useState(() =>
    settingsState.countCustomText || 'Count'
  );

  // Sync state if settingsState changes externally
  useEffect(() => {
    if (settingsState.paymentTermsList) setPaymentTermsList(settingsState.paymentTermsList);
    if (settingsState.defaultPaymentTerm) setDefaultTerm(settingsState.defaultPaymentTerm);
    if (settingsState.termsAndConditionsText) setTermsText(settingsState.termsAndConditionsText);
    if (settingsState.additionalFields) setAdditionalFieldsList(settingsState.additionalFields);
    if (settingsState.transportationDetails) setTransportState(settingsState.transportationDetails);
    if (settingsState.additionalCharges) setChargesList(settingsState.additionalCharges);
    if (settingsState.countCustomText) setCountCustomLabel(settingsState.countCustomText);
  }, [settingsState]);

  // Click outside prefix dropdown listener
  const prefixBoxRef = useRef(null);
  useEffect(() => {
    function handleClickOutside(event) {
      if (prefixBoxRef.current && !prefixBoxRef.current.contains(event.target)) {
        setActiveOpenPrefix(null);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Update setting helper that saves to storage and notifies parent
  const updateField = (key, val, msg) => {
    if (handleValueChange) {
      handleValueChange(key, val, msg);
    } else {
      const updated = settingsStorage.updateSetting(key, val);
      if (setSettingsState) setSettingsState(updated);
    }
  };

  const toggleField = (key, msg) => {
    const nextVal = !settingsState[key];
    updateField(key, nextVal, msg);
  };

  // Prefixes map (staged local draft for selectedPrefixFirmId)
  const activePrefixes = draftPrefixConfig.prefixes || DEFAULT_PREFIX_MAP;

  const handlePrefixChange = (voucherType, newPrefix) => {
    const cleaned = String(newPrefix || '').trim();
    const err = validatePrefixValue(cleaned);
    setPrefixError(err || '');
    setDraftPrefixConfig((prev) => ({
      ...prev,
      prefixes: { ...prev.prefixes, [voucherType]: cleaned },
    }));
  };

  const handlePrefixFirmSwitch = (nextFirmId) => {
    if (nextFirmId === selectedPrefixFirmId) return;
    if (prefixDirty && !window.confirm('You have unsaved prefix changes for this firm. Discard them and switch firm?')) {
      return;
    }
    setActiveOpenPrefix(null);
    setSelectedPrefixFirmId(nextFirmId);
  };

  const handleDiscardPrefixes = () => {
    setDraftPrefixConfig(savedPrefixConfig);
    setPrefixError('');
  };

  const handleSavePrefixes = async () => {
    if (prefixSaving || !prefixDirty) return;
    for (const [k, v] of Object.entries(draftPrefixConfig.prefixes || {})) {
      const err = validatePrefixValue(v);
      if (err) {
        setPrefixError(`${k}: ${err}`);
        return;
      }
    }
    setPrefixSaving(true);
    setPrefixError('');
    try {
      const payload = {
        prefixes: draftPrefixConfig.prefixes,
        autoRenumberAfterDraftDeletion: Boolean(draftPrefixConfig.autoRenumberAfterDraftDeletion),
      };
      await api.firmSettings.patch('app', payload, selectedPrefixFirmId);
      if (selectedPrefixFirmId === getActiveFirmId()) {
        settingsStorage.updateSettings(payload);
        setSettingsState?.((prev) => ({ ...prev, ...payload }));
      }
      await loadFirmPrefixes(selectedPrefixFirmId);
      if (showNotification) {
        showNotification('Transaction prefixes saved for selected firm.');
      } else {
        window.dispatchEvent(new CustomEvent('taxzilla_settings_toast', { detail: 'Transaction prefixes saved for selected firm.' }));
      }
    } catch (err) {
      setPrefixError(err?.message || 'Failed to save transaction prefixes.');
    } finally {
      setPrefixSaving(false);
    }
  };

  // Modal Save Handlers
  const savePaymentTerms = () => {
    updateField('paymentTermsList', paymentTermsList);
    updateField('defaultPaymentTerm', defaultTerm, 'Payment terms saved');
    setModalType(null);
  };

  const saveTermsConditions = () => {
    updateField('termsAndConditionsText', termsText, 'Terms & conditions updated');
    setModalType(null);
  };

  const saveAdditionalFields = () => {
    updateField('additionalFields', additionalFieldsList, 'Additional fields configuration saved');
    setModalType(null);
  };

  const saveTransportDetails = () => {
    updateField('transportationDetails', transportState, 'Transportation details saved');
    setModalType(null);
  };

  const saveAdditionalCharges = () => {
    updateField('additionalCharges', chargesList, 'Additional charges saved');
    setModalType(null);
  };

  const saveCountText = () => {
    const clean = countCustomLabel.trim() || 'Count';
    updateField('countCustomText', clean, `Count column label updated to "${clean}"`);
    setModalType(null);
  };

  const isOn = (key, defaultOn) => (defaultOn ? settingsState[key] !== false : !!settingsState[key]);
  const row = ({ key, label, info, msg, defaultOn = false, trailing, children, className, dense }) => (
    <SettingsToggleRow
      key={key}
      label={label}
      info={info ? <SettingsInfo text={info} /> : null}
      checked={isOn(key, defaultOn)}
      onChange={() => toggleField(key, msg)}
      trailing={trailing}
      className={className}
      dense={dense}
    >
      {children}
    </SettingsToggleRow>
  );
  const linkButton = (text, onClick) => (
    <SettingsButton size="sm" variant="ghost" className="text-theme-purple" onClick={onClick}>
      {text}
    </SettingsButton>
  );

  return (
    <div className="font-sans text-xs text-slate-700">
      <SettingsCardGrid>
        {/* ---------------------------------------------------------------- Transaction Header */}
        <SettingsSectionCard icon={FileText} title="Transaction Header" description="Fields shown at the top of sale and purchase documents." flush>
          <SettingsRows>
            {row({ key: 'invoiceBillNo', label: 'Invoice/Bill No.', defaultOn: true, msg: 'Invoice/Bill No. setting updated', info: 'Enable automatic sequential invoice numbering and series tracking on all sales vouchers.' })}
            {row({
              key: 'addTimeOnTxn',
              label: 'Add Time on Transactions',
              defaultOn: true,
              msg: 'Time on transactions setting updated',
              info: 'Record and display the exact creation timestamp alongside the invoice date.',
              children:
                settingsState.addTimeOnTxn !== false
                  ? row({ key: 'printTimeOnInvoices', label: 'Print Time on Invoices', dense: true, msg: 'Print time on invoices updated', info: 'Include the transaction timestamp on printed thermal receipts and A4 PDFs.' })
                  : null,
            })}
            {row({ key: 'cashSaleByDefault', label: 'Cash Sale by default', msg: 'Cash sale default updated', info: 'New sales invoices will open with Cash payment mode pre-selected instead of Credit.' })}
            {row({ key: 'billingNameParties', label: 'Billing Name of Parties', msg: 'Billing name of parties updated', info: 'Display an optional Trade / Legal billing name field separate from the customer contact name.' })}
            {row({ key: 'customersPoDetails', label: 'Customers P.O. Details on Transactions', msg: 'Customer PO details updated', info: 'Capture Customer Purchase Order Number and PO Date on invoices and delivery challans.' })}
          </SettingsRows>
        </SettingsSectionCard>

        {/* ---------------------------------------------------------------- Items Table */}
        <SettingsSectionCard icon={Table2} title="Items Table" description="Columns and helpers in the item lines of a transaction." flush>
          <SettingsRows>
            {row({ key: 'taxOnRatePriceUnit', label: 'Inclusive/Exclusive Tax on Rate(Price/Unit)', defaultOn: true, msg: 'Tax on rate setting updated', info: 'Allows entering item rates either including GST or excluding GST, calculating the reverse automatically.' })}
            {row({ key: 'displayPurchasePriceItems', label: 'Display Purchase Price of Items', defaultOn: true, msg: 'Display purchase price setting updated', info: 'Shows the item purchase cost in the search dropdown to ensure profitable selling prices.' })}
            {row({ key: 'showLast5SalePrice', label: 'Show last 5 Sale Price of Items', msg: 'Last 5 sale price setting updated', info: 'Shows the last 5 rates charged to this party for the selected item during invoice creation.' })}
            {row({ key: 'showLast5PurchasePrice', label: 'Show last 5 Purchase Price of Items', msg: 'Last 5 purchase price setting updated', info: 'Shows the historical purchase costs paid to vendors for the item.' })}
            {row({ key: 'freeItemQuantity', label: 'Free Item Quantity', msg: 'Free item quantity setting updated', info: 'Adds a FREE QTY column in the invoice table for Buy 1 Get 1 or promotional bonus schemes.' })}
            {row({
              key: 'countText',
              label: settingsState.countCustomText || 'Count',
              msg: 'Count column toggle updated',
              info: 'Enable piece-count per package/carton tracking with customizable column naming.',
              trailing: linkButton('Change Text', () => setModalType('countText')),
            })}
          </SettingsRows>
        </SettingsSectionCard>

        {/* ---------------------------------------------------------------- More Transaction Features */}
        <SettingsSectionCard icon={Sparkles} title="More Transaction Features" description="Optional behaviour while creating and settling transactions." flush>
          <SettingsRows>
            {row({ key: 'ewayBillNo', label: 'E-way bill no', msg: 'E-way bill no. setting updated', info: 'Enable E-Way bill number input and QR code verification for consignments over ₹50,000.' })}
            {row({ key: 'quickEntry', label: 'Quick Entry', msg: 'Quick entry setting updated', info: 'Pressing Enter in the item table automatically adds a new blank row for fast POS billing.' })}
            {row({ key: 'doNotShowInvoicePreview', label: 'Do not Show Invoice Preview', msg: 'Invoice preview setting updated', info: 'Skip preview popups and immediately save, print, or download invoices on click.' })}
            {row({ key: 'repeatInvoices', label: 'Repeat Invoices', msg: 'Repeat invoices setting updated', info: 'Schedule recurring invoices (monthly, quarterly, annual) for rent, AMC, or retainers.' })}
            {row({ key: 'enablePasscodeTxnEdit', label: 'Enable Passcode for transaction edit/delete', msg: 'Passcode for transaction edit/delete updated', info: 'Require supervisor security PIN before permitting edits or voids of existing transactions.' })}
            {row({ key: 'discountDuringPayments', label: 'Discount During Payments', msg: 'Discount during payments updated', info: 'Allow applying cash settlement discounts when recording payments received against invoices.' })}
            {row({ key: 'linkPaymentsInvoices', label: 'Link Payments to Invoices', defaultOn: true, msg: 'Link payments to invoices updated', info: 'Reconcile incoming payment receipts against specific outstanding invoices.' })}
            {row({
              key: 'dueDatesPaymentTerms',
              label: 'Due Dates and Payment Terms',
              msg: 'Due dates & payment terms updated',
              info: 'Display payment terms (Net 15, Net 30, etc.) and auto-calculate invoice due dates.',
              trailing: linkButton('Set Payment Terms', () => setModalType('paymentTerms')),
            })}
            {row({ key: 'showProfitSaleInvoice', label: 'Show Profit while making Sale Invoice', msg: 'Show profit on sale invoice updated', info: 'Displays live estimated gross margin percentage and profit pill at the bottom of the invoice creator.' })}
            {row({ key: 'wholesalePrice', label: "Show 'Wholesale Price' toggle on Invoice", defaultOn: true, msg: 'Wholesale price toggle updated', info: 'Allow switching an invoice directly between retail and bulk wholesale price tier.' })}
            {row({
              key: 'termsAndConditions',
              label: 'Terms and Conditions',
              defaultOn: true,
              msg: 'Terms and conditions toggle updated',
              info: 'Print standard business terms, warranty conditions, and return policy on invoices.',
              trailing: linkButton('Set Terms and Conditions', () => setModalType('termsConditions')),
            })}
          </SettingsRows>
        </SettingsSectionCard>

        <div className="flex min-w-0 flex-col gap-4">
          {/* ---------------------------------------------------------------- Taxes, Discount & Totals */}
          <SettingsSectionCard icon={Percent} title="Taxes, Discount & Totals" description="How totals are calculated on a transaction." flush>
            <SettingsRows>
              {row({ key: 'transactionWiseTax', label: 'Transaction wise Tax', defaultOn: true, msg: 'Transaction-wise tax updated', info: 'Allow applying an overall GST rate across the entire invoice subtotal in addition to line item taxes.' })}
              {row({ key: 'transactionWiseDiscount', label: 'Transaction wise Discount', defaultOn: true, msg: 'Transaction-wise discount updated', info: 'Apply an overall discount (fixed amount or percentage) on the entire invoice.' })}
              {row({
                key: 'roundOffTotal',
                label: 'Round Off Total',
                defaultOn: true,
                msg: 'Round off total setting updated',
                info: 'Automatically rounds invoice grand total to eliminate fractions and paise.',
                children:
                  settingsState.roundOffTotal !== false ? (
                    <div className="flex flex-wrap items-center gap-2 py-2">
                      <SettingsSelect
                        aria-label="Rounding direction"
                        value={settingsState.roundNearest || 'Nearest'}
                        onChange={(e) => updateField('roundNearest', e.target.value, `Round mode set to ${e.target.value}`)}
                        className="w-32"
                      >
                        <option value="Nearest">Nearest</option>
                        <option value="Up">Upward</option>
                        <option value="Down">Downward</option>
                      </SettingsSelect>
                      <span className="text-[13px] text-slate-500">To</span>
                      <SettingsSelect
                        aria-label="Round to"
                        value={settingsState.roundTo || '1'}
                        onChange={(e) => updateField('roundTo', e.target.value, `Rounding unit set to ${e.target.value}`)}
                        className="w-20"
                      >
                        <option value="1">1</option>
                        <option value="5">5</option>
                        <option value="10">10</option>
                      </SettingsSelect>
                    </div>
                  ) : null,
              })}
            </SettingsRows>
          </SettingsSectionCard>

          {/* ---------------------------------------------------------------- Billing Type */}
          <SettingsSectionCard icon={Receipt} title="Billing Type" description="Layout used when creating a sale.">
            <div className="grid gap-2" role="radiogroup" aria-label="Billing Type">
              {[
                { value: 'Lite Sale', title: 'Lite Sale', text: 'Fast barcode point-of-sale layout for quick counter checkout.', checked: settingsState.billingType === 'Lite Sale', msg: 'Switched to Lite Sale mode' },
                { value: 'Full Sale', title: 'Full Sale', text: 'Complete multi-tab invoice workflow with full GST and transport details.', checked: settingsState.billingType !== 'Lite Sale', msg: 'Switched to Full Sale mode' },
              ].map((opt) => (
                <label
                  key={opt.value}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                    opt.checked ? 'border-brand-purple-border bg-brand-purple-bg/60' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="billingTypeSetting"
                    checked={opt.checked}
                    onChange={() => updateField('billingType', opt.value, opt.msg)}
                    className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer"
                  />
                  <span>
                    <span className="block text-[13px] font-semibold text-slate-800">{opt.title}</span>
                    <span className="block text-xs leading-5 text-slate-500">{opt.text}</span>
                  </span>
                </label>
              ))}
            </div>
          </SettingsSectionCard>

          {/* ---------------------------------------------------------------- Advanced fields (nested pages) */}
          <SettingsSectionCard icon={Layers} title="Fields & Charges" description="Custom fields, transport details and extra charges on transactions.">
            <div className="-mx-2 space-y-0.5">
              <SettingsNavigationRow icon={Layers} label="Additional Fields" description="Custom fields in invoice headers" onClick={() => setModalType('additionalFields')} />
              <SettingsNavigationRow icon={Truck} label="Transportation Details" description="Transporter and vehicle defaults" onClick={() => setModalType('transportDetails')} />
              <SettingsNavigationRow icon={DollarSign} label="Additional Charges" description="Packing, freight and other charges" onClick={() => setModalType('additionalCharges')} />
            </div>
          </SettingsSectionCard>
        </div>

        {/* ---------------------------------------------------------------- Transaction Prefixes */}
        <SettingsSectionCard icon={Hash} title="Transaction Prefixes & Numbering" description="Prefix added before the number of each document type, and what happens to numbers after a deletion." className="@3xl/cards:col-span-2">
          <div ref={prefixBoxRef} className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="w-full max-w-sm">
                <label htmlFor="tz-prefix-firm" className="mb-1 block text-xs font-medium text-slate-600">
                  Firm
                </label>
                <SettingsSelect
                  id="tz-prefix-firm"
                  wrapperClassName="w-full"
                  value={selectedPrefixFirmId}
                  disabled={prefixLoading || prefixSaving}
                  onChange={(e) => handlePrefixFirmSwitch(e.target.value)}
                >
                  {firmsList.length > 0 ? (
                    firmsList.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name || f.businessName || f.id}
                      </option>
                    ))
                  ) : (
                    <option value={selectedPrefixFirmId}>
                      {settingsState?.activeFirm || 'Active Firm'}
                    </option>
                  )}
                </SettingsSelect>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {prefixDirty && (
                  <span role="status" className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    Unsaved prefix changes
                  </span>
                )}
                {prefixDirty && (
                  <SettingsButton size="sm" variant="ghost" icon={RotateCcw} onClick={handleDiscardPrefixes} disabled={prefixSaving}>
                    Discard
                  </SettingsButton>
                )}
                <SettingsButton size="sm" variant="success" icon={Save} onClick={handleSavePrefixes} disabled={!prefixDirty || prefixSaving || prefixLoading || Boolean(prefixError)}>
                  {prefixSaving ? 'Saving...' : 'Save Prefixes'}
                </SettingsButton>
              </div>
            </div>

            {prefixError && (
              <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {prefixError}
              </div>
            )}

            {prefixLoading ? (
              <div className="py-4 text-xs text-slate-500">Loading firm prefix configuration...</div>
            ) : (
              <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 @3xl/cards:grid-cols-4">
                {[
                  { label: 'Sale', key: 'sale', defaultPrefix: 'INV' },
                  { label: 'Credit Note', key: 'creditNote', defaultPrefix: 'CN' },
                  { label: 'Sale Order', key: 'saleOrder', defaultPrefix: 'SO' },
                  { label: 'Purchase Order', key: 'purchaseOrder', defaultPrefix: 'PO' },
                  { label: 'Estimate', key: 'estimate', defaultPrefix: 'EST' },
                  { label: 'Proforma Invoice', key: 'proformaInvoice', defaultPrefix: 'PI' },
                  { label: 'Delivery Challan', key: 'deliveryChallan', defaultPrefix: 'DC' },
                  { label: 'Payment In', key: 'paymentIn', defaultPrefix: 'RCPT' },
                ].map((item) => (
                  <PrefixDropdown
                    key={item.key}
                    label={item.label}
                    defaultPrefix={item.defaultPrefix}
                    value={activePrefixes[item.key] || item.defaultPrefix}
                    isOpen={activeOpenPrefix === item.key}
                    onToggle={() => setActiveOpenPrefix(activeOpenPrefix === item.key ? null : item.key)}
                    onChange={(newVal) => handlePrefixChange(item.key, newVal)}
                  />
                ))}
              </div>
            )}

            <div className="border-t border-slate-100 pt-2">
              <SettingsToggleRow
                label="Auto-renumber invoices after a draft is deleted"
                info="On: after a draft sale invoice is deleted, later draft invoices in the same series move up to close the gap. If any later invoice was paid, shared, reported or cancelled, the deletion is refused. Off: all other numbers stay as they are. Issued invoices are never renumbered."
                checked={Boolean(draftPrefixConfig.autoRenumberAfterDraftDeletion)}
                onChange={(e) => {
                  const { checked } = e.target;
                  setDraftPrefixConfig((prev) => ({ ...prev, autoRenumberAfterDraftDeletion: checked }));
                }}
              />
            </div>
          </div>
        </SettingsSectionCard>
      </SettingsCardGrid>
      {/* ==================================================================== */}
      {/* MODAL 1: Payment Terms Modal                                         */}
      {/* ==================================================================== */}
      {modalType === 'paymentTerms' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 font-sans">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#753c8d]" />
                <h3 className="font-bold text-sm text-slate-900">Set Payment Terms</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Choose the default payment term and configure available options for invoices.
              </p>

              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {paymentTermsList.map((term, index) => (
                  <div
                    key={index}
                    className={`flex items-center justify-between p-2.5 rounded-xl border transition ${
                      defaultTerm === term
                        ? 'bg-sky-50/60 border-theme-purple'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <label className="flex items-center gap-2.5 cursor-pointer flex-1">
                      <input
                        type="radio"
                        name="defaultTermRadio"
                        checked={defaultTerm === term}
                        onChange={() => setDefaultTerm(term)}
                        className="w-4 h-4 text-theme-purple accent-[#753c8d] cursor-pointer"
                      />
                      <span className="font-bold text-xs text-slate-800">{term}</span>
                      {defaultTerm === term && (
                        <span className="text-[10px] bg-sky-100 text-theme-purple px-2 py-0.5 rounded-full font-bold">
                          DEFAULT
                        </span>
                      )}
                    </label>
                    {term !== 'Due on Receipt' && (
                      <button
                        type="button"
                        onClick={() => {
                          const updated = paymentTermsList.filter((t) => t !== term);
                          setPaymentTermsList(updated);
                          if (defaultTerm === term) setDefaultTerm('Due on Receipt');
                        }}
                        className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                        title="Remove term"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Add Custom Term */}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  placeholder="e.g. Net 45 or 100% Advance"
                  value={newCustomTerm}
                  onChange={(e) => setNewCustomTerm(e.target.value)}
                  className="flex-1 bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-theme-purple focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newCustomTerm.trim()) {
                      const t = newCustomTerm.trim();
                      if (!paymentTermsList.includes(t)) {
                        setPaymentTermsList([...paymentTermsList, t]);
                      }
                      setNewCustomTerm('');
                    }
                  }}
                  className="bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs px-3 py-1.5 rounded-lg shadow-xs cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={savePaymentTerms}
                className="px-4 py-1.5 text-xs font-bold bg-[#753c8d] hover:bg-[#632d78] text-white rounded-lg shadow-xs cursor-pointer transition"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 2: Terms and Conditions Modal                                  */}
      {/* ==================================================================== */}
      {modalType === 'termsConditions' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 font-sans">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#753c8d]" />
                <h3 className="font-bold text-sm text-slate-900">Terms and Conditions</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                These terms will be automatically printed at the bottom of all sales invoices, estimates, and delivery challans.
              </p>

              {/* Preset buttons */}
              <div className="flex flex-wrap gap-1.5">
                <span className="text-[11px] font-bold text-slate-400 self-center mr-1">Presets:</span>
                <button
                  type="button"
                  onClick={() =>
                    setTermsText(
                      '1. Goods once sold will not be taken back or exchanged.\n2. All disputes are subject to local jurisdiction only.\n3. Interest @ 18% p.a. will be charged if payment is not made within the due date.'
                    )
                  }
                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[10px] font-bold text-slate-700 cursor-pointer"
                >
                  Retail & Wholesale
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTermsText(
                      '1. 50% advance along with confirmed purchase order.\n2. Warranty covers manufacturing defects only for 12 months.\n3. Taxes extra as applicable by statutory GST norms.'
                    )
                  }
                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[10px] font-bold text-slate-700 cursor-pointer"
                >
                  Service / AMC
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTermsText(
                      '1. Consignee assumes transit risk unless insured prior to dispatch.\n2. L/R number must accompany all claims.\n3. Subject to state commercial tax regulations.'
                    )
                  }
                  className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded text-[10px] font-bold text-slate-700 cursor-pointer"
                >
                  Logistics & Transport
                </button>
              </div>

              <textarea
                rows={6}
                value={termsText}
                onChange={(e) => setTermsText(e.target.value)}
                placeholder="Enter standard terms & conditions..."
                className="w-full bg-slate-50 border border-slate-300 rounded-xl p-3 text-xs text-slate-800 outline-none focus:border-theme-purple focus:bg-white resize-y font-mono leading-relaxed"
              />
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveTermsConditions}
                className="px-4 py-1.5 text-xs font-bold bg-[#753c8d] hover:bg-[#632d78] text-white rounded-lg shadow-xs cursor-pointer transition"
              >
                Save Terms
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 3: Additional Fields Modal                                     */}
      {/* ==================================================================== */}
      {modalType === 'additionalFields' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 font-sans">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#753c8d]" />
                <h3 className="font-bold text-sm text-slate-900">Additional Fields on Transactions</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Configure custom fields to capture specialized tracking metadata in invoice headers.
              </p>

              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                <div className="grid grid-cols-12 text-[10px] font-bold text-slate-400 uppercase pb-1 border-b border-slate-100">
                  <div className="col-span-6">Field Name</div>
                  <div className="col-span-3 text-center">Show in Form</div>
                  <div className="col-span-3 text-center">Print on PDF</div>
                </div>

                {additionalFieldsList.map((fld) => (
                  <div key={fld.id} className="grid grid-cols-12 items-center gap-2 py-1">
                    <div className="col-span-6">
                      <input
                        type="text"
                        value={fld.name}
                        onChange={(e) => {
                          const updated = additionalFieldsList.map((item) =>
                            item.id === fld.id ? { ...item, name: e.target.value } : item
                          );
                          setAdditionalFieldsList(updated);
                        }}
                        className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-xs text-slate-800 font-semibold outline-none focus:border-theme-purple focus:bg-white"
                      />
                    </div>
                    <div className="col-span-3 text-center">
                      <input
                        type="checkbox"
                        checked={fld.enabled}
                        onChange={(e) => {
                          const updated = additionalFieldsList.map((item) =>
                            item.id === fld.id ? { ...item, enabled: e.target.checked } : item
                          );
                          setAdditionalFieldsList(updated);
                        }}
                        className="w-4 h-4 text-theme-purple rounded border-slate-300 accent-[#753c8d] cursor-pointer"
                      />
                    </div>
                    <div className="col-span-3 text-center">
                      <input
                        type="checkbox"
                        checked={fld.print}
                        onChange={(e) => {
                          const updated = additionalFieldsList.map((item) =>
                            item.id === fld.id ? { ...item, print: e.target.checked } : item
                          );
                          setAdditionalFieldsList(updated);
                        }}
                        className="w-4 h-4 text-theme-purple rounded border-slate-300 accent-[#753c8d] cursor-pointer"
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Add New Field */}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  placeholder="New field name (e.g. Sales Executive)"
                  value={newFieldName}
                  onChange={(e) => setNewFieldName(e.target.value)}
                  className="flex-1 bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-theme-purple focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newFieldName.trim()) {
                      setAdditionalFieldsList([
                        ...additionalFieldsList,
                        { id: Date.now(), name: newFieldName.trim(), enabled: true, print: true },
                      ]);
                      setNewFieldName('');
                    }
                  }}
                  className="bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs px-3 py-1.5 rounded-lg shadow-xs cursor-pointer"
                >
                  Add Field
                </button>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveAdditionalFields}
                className="px-4 py-1.5 text-xs font-bold bg-[#753c8d] hover:bg-[#632d78] text-white rounded-lg shadow-xs cursor-pointer transition"
              >
                Save Fields
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 4: Transportation Details Modal                                */}
      {/* ==================================================================== */}
      {modalType === 'transportDetails' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 font-sans">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#753c8d]" />
                <h3 className="font-bold text-sm text-slate-900">Transportation Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <label className="flex items-center gap-2.5 cursor-pointer p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                <input
                  type="checkbox"
                  checked={transportState.enabled}
                  onChange={(e) => setTransportState({ ...transportState, enabled: e.target.checked })}
                  className="w-4 h-4 text-theme-purple rounded border-slate-300 accent-[#753c8d] cursor-pointer"
                />
                <div>
                  <span className="font-bold text-xs text-slate-800 block">
                    Enable Transport Fields on Invoices
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Captures carrier name, lorry receipt number, and vehicle info.
                  </span>
                </div>
              </label>

              <div className="space-y-3 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Default Transporter Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. VRL Logistics / Blue Dart"
                    value={transportState.transporterName || ''}
                    onChange={(e) =>
                      setTransportState({ ...transportState, transporterName: e.target.value })
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs outline-none focus:border-theme-purple font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Default Vehicle / Truck No.
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. KA-01-AB-1234"
                    value={transportState.vehicleNo || ''}
                    onChange={(e) =>
                      setTransportState({ ...transportState, vehicleNo: e.target.value })
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs outline-none focus:border-theme-purple font-semibold"
                  />
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveTransportDetails}
                className="px-4 py-1.5 text-xs font-bold bg-[#753c8d] hover:bg-[#632d78] text-white rounded-lg shadow-xs cursor-pointer transition"
              >
                Save Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 5: Additional Charges Modal                                    */}
      {/* ==================================================================== */}
      {modalType === 'additionalCharges' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 font-sans">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-[#753c8d]" />
                <h3 className="font-bold text-sm text-slate-900">Additional Charges Configuration</h3>
              </div>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Manage delivery, packaging, and handling charges added to invoice grand totals.
              </p>

              <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                <div className="grid grid-cols-12 text-[10px] font-bold text-slate-400 uppercase pb-1 border-b border-slate-100">
                  <div className="col-span-5">Charge Name</div>
                  <div className="col-span-3 text-center">GST Rate</div>
                  <div className="col-span-2 text-center">Enable</div>
                  <div className="col-span-2 text-center">Action</div>
                </div>

                {chargesList.map((chg) => (
                  <div key={chg.id} className="grid grid-cols-12 items-center gap-2 py-1">
                    <div className="col-span-5">
                      <input
                        type="text"
                        value={chg.name}
                        onChange={(e) => {
                          const updated = chargesList.map((item) =>
                            item.id === chg.id ? { ...item, name: e.target.value } : item
                          );
                          setChargesList(updated);
                        }}
                        className="w-full bg-slate-50 border border-slate-300 rounded px-2.5 py-1 text-xs text-slate-800 font-semibold outline-none focus:border-theme-purple focus:bg-white"
                      />
                    </div>
                    <div className="col-span-3 text-center">
                      <select
                        value={chg.taxPercent}
                        onChange={(e) => {
                          const updated = chargesList.map((item) =>
                            item.id === chg.id ? { ...item, taxPercent: Number(e.target.value) } : item
                          );
                          setChargesList(updated);
                        }}
                        className="bg-white border border-slate-300 rounded px-2 py-1 text-xs font-semibold outline-none cursor-pointer"
                      >
                        <option value={0}>0%</option>
                        <option value={5}>5%</option>
                        <option value={12}>12%</option>
                        <option value={18}>18%</option>
                        <option value={28}>28%</option>
                      </select>
                    </div>
                    <div className="col-span-2 text-center">
                      <input
                        type="checkbox"
                        checked={chg.enabled}
                        onChange={(e) => {
                          const updated = chargesList.map((item) =>
                            item.id === chg.id ? { ...item, enabled: e.target.checked } : item
                          );
                          setChargesList(updated);
                        }}
                        className="w-4 h-4 text-theme-purple rounded border-slate-300 accent-[#753c8d] cursor-pointer"
                      />
                    </div>
                    <div className="col-span-2 text-center">
                      <button
                        type="button"
                        onClick={() => setChargesList(chargesList.filter((c) => c.id !== chg.id))}
                        className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Add New Charge */}
              <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  placeholder="Charge name (e.g. Loading Fee)"
                  value={newChargeName}
                  onChange={(e) => setNewChargeName(e.target.value)}
                  className="flex-1 bg-slate-50 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-theme-purple focus:bg-white"
                />
                <select
                  value={newChargeTax}
                  onChange={(e) => setNewChargeTax(Number(e.target.value))}
                  className="bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs font-semibold"
                >
                  <option value={0}>0%</option>
                  <option value={5}>5%</option>
                  <option value={12}>12%</option>
                  <option value={18}>18%</option>
                  <option value={28}>28%</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (newChargeName.trim()) {
                      setChargesList([
                        ...chargesList,
                        { id: Date.now(), name: newChargeName.trim(), defaultAmount: 0, taxPercent: newChargeTax, enabled: true },
                      ]);
                      setNewChargeName('');
                    }
                  }}
                  className="bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs px-3 py-1.5 rounded-lg shadow-xs cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveAdditionalCharges}
                className="px-4 py-1.5 text-xs font-bold bg-[#753c8d] hover:bg-[#632d78] text-white rounded-lg shadow-xs cursor-pointer transition"
              >
                Save Charges
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 6: Change Text (Count) Modal                                   */}
      {/* ==================================================================== */}
      {modalType === 'countText' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 font-sans">
            <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900">Customize Count Header</h3>
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600">
                Rename the "Count" column header in the items table to match your business terminology.
              </p>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                  Column Header Text
                </label>
                <input
                  type="text"
                  value={countCustomLabel}
                  onChange={(e) => setCountCustomLabel(e.target.value)}
                  placeholder="e.g. Cartons, Pieces, Boxes"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-theme-purple focus:bg-white"
                />
              </div>

              {/* Quick Preset Chips */}
              <div>
                <span className="text-[10px] font-bold text-slate-400 block mb-1.5 uppercase tracking-wider">
                  Quick Presets:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {['Count', 'Cartons', 'Boxes', 'Cases', 'Packs', 'Pieces', 'Units'].map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setCountCustomLabel(chip)}
                      className={`px-2.5 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                        countCustomLabel.toLowerCase() === chip.toLowerCase()
                          ? 'bg-[#753c8d] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalType(null)}
                className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-200/60 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveCountText}
                className="px-4 py-1.5 text-xs font-bold bg-[#753c8d] hover:bg-[#632d78] text-white rounded-lg shadow-xs cursor-pointer transition"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
