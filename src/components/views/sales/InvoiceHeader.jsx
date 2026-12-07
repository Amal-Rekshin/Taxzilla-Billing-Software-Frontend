import { ChevronDown, Plus } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { useIndianStates } from '../../../data/taxRates';
import settingsStorage from '../../../utils/settingsStorage';
import { formatPhoneInput, getPhoneMaxLength } from '../../../utils/validationUtils';
import AppDatePicker from '../../common/AppDatePicker';
import DocumentNumberHint from '../../common/DocumentNumberHint';
import { usePartySelectPopup } from '../../common/MasterSelectPopup';
import { SUPPLY_TYPES } from '../../../utils/documentExtras';

export default function InvoiceHeader({
  currentTab = {},
  saleType,
  updateCurrentTab,
  isWholesale,
  setIsWholesale,
  godown,
  handleGodownChange,
  godowns = [],
  partySearch,
  handlePartySearchChange,
  showPartyDropdown,
  setShowPartyDropdown,
  partyDropdownRef,
  handleAddNewCustomer,
  filteredParties = [],
  handleSelectParty,
  billingName,
  setBillingName,
  billingAddress,
  setBillingAddress,
  shippingAddress,
  setShippingAddress,
  phoneNo,
  setPhoneNo,
  poNo,
  setPoNo,
  poDate,
  setPoDate,
  invoiceNo,
  setInvoiceNo,
  numberIsAuto = false,
  invoiceDate,
  setInvoiceDate,
  invoiceTime,
  setInvoiceTime,
  paymentTerms,
  setPaymentTerms,
  dueDate,
  setDueDate,
  stateOfSupply,
  setStateOfSupply,
  supplyWarning = '',
  finalTotal = 0,
}) {
  const { states } = useIndianStates();
  const { openPartyPopup, partyPopup } = usePartySelectPopup({
    partyType: 'CUSTOMER',
    onSelect: handleSelectParty,
    onCreateNew: handleAddNewCustomer,
  });

  const [settings, setSettings] = useState(() => settingsStorage.getSettings());
  useEffect(() => {
    return settingsStorage.subscribe((updated) => setSettings((prev) => ({ ...prev, ...updated })));
  }, []);

  const currentGodownName = (godown || 'Main Godown').replace(/^Godown:\s*/i, '').trim();

  const renderedGodowns = React.useMemo(() => {
    let list = Array.isArray(godowns) && godowns.length > 0 ? godowns : [];
    if (list.length === 0) {
      list = [{ id: 'default-main-godown', name: 'Main Godown' }];
    }
    const cleanList = list.map((g, idx) => {
      const name = (typeof g === 'string' ? g : (g?.name || 'Main Godown')).replace(/^Godown:\s*/i, '').trim();
      const id = (typeof g === 'object' && g?.id) ? g.id : `gdn-${idx}-${name}`;
      return { id, name };
    });

    if (currentGodownName && !cleanList.some((g) => g.name.toLowerCase() === currentGodownName.toLowerCase())) {
      cleanList.unshift({ id: `gdn-selected-${currentGodownName}`, name: currentGodownName });
    }
    return cleanList;
  }, [godowns, currentGodownName]);
  return (
    <>
      {/* 2. MAIN TOOLBAR: Sale Title, Credit/Cash Toggle, Wholesale check, Godown */}
      <div className="h-12 bg-white border-b border-slate-200 flex items-center justify-between px-4">
        <div className="flex items-center gap-6">
          <span className="text-base font-extrabold text-slate-900 tracking-tight">
            Sale
          </span>

          {/* Credit / Cash Toggle */}
          <div className="flex items-center bg-slate-200 p-0.5 rounded-full text-[11px] font-bold">
            <button
              type="button"
              onClick={() => {
                updateCurrentTab({
                  saleType: 'Credit',
                });
              }}
              className={`px-3 py-1 rounded-full transition-all cursor-pointer ${
                saleType === 'Credit'
                  ? 'bg-[#753c8d] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Credit
            </button>
            <button
              type="button"
              onClick={() => {
                updateCurrentTab({
                  saleType: 'Cash',
                  paymentType: 'Cash',
                  isReceivedChecked: true,
                  receivedAmount: finalTotal ? finalTotal.toFixed(2) : '0.00',
                });
              }}
              className={`px-3 py-1 rounded-full transition-all cursor-pointer ${
                saleType === 'Cash'
                  ? 'bg-[#85c041] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Cash
            </button>
          </div>

          {/* Wholesale checkbox */}
          {settings.wholesalePrice !== false && (settings.showWholesalePriceToggle !== false && settings.showWholesaleToggle !== false) && (
            <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={isWholesale}
                onChange={(e) => setIsWholesale(e.target.checked)}
                className="w-4 h-4 text-sky-600 rounded border-slate-300 accent-sky-600"
              />
              <span>Sell in Wholesale price</span>
            </label>
          )}
        </div>

        {/* Godown Selector */}
        <div className="flex items-center gap-2">
          <div className="relative">
            <select
              value={currentGodownName}
              onChange={(e) => handleGodownChange(e.target.value)}
              className="bg-white border border-slate-300 rounded px-3 py-1 pr-8 font-semibold text-slate-700 appearance-none outline-none cursor-pointer text-xs"
            >
              {renderedGodowns.map((g) => (
                <option key={g.id || g.name} value={g.name}>
                  Godown: {g.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-2 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* UPPER FORM GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Box 1: Party Search & Billing/Shipping Address */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div ref={partyDropdownRef} className="relative">
              <div className="relative flex items-center">
                <input
                  type="text"
                  placeholder={saleType === 'Credit' ? "Search by Name/Phone *" : "Search by Name/Phone"}
                  data-party-field="customer"
                  aria-required="true"
                  value={partySearch}
                  onFocus={() => setShowPartyDropdown(true)}
                  onClick={() => setShowPartyDropdown(true)}
                  onChange={(e) => handlePartySearchChange(e.target.value)}
                  onDoubleClick={() => {
                    setShowPartyDropdown(false);
                    openPartyPopup();
                  }}
                  title="Double-click to search customers"
                  aria-label="Customer"
                  className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs font-semibold outline-none focus:border-sky-500 pr-8"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowPartyDropdown((prev) => !prev);
                  }}
                  className="absolute right-2 top-2.5 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>

              {/* Party Search Dropdown Popover */}
              {showPartyDropdown && (
                <div className="absolute left-0 top-full mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-xl z-50 p-2 text-xs">
                  {!settingsStorage.getSetting('blockNewPartiesTxn', false) ? (
                    <button
                      type="button"
                      onClick={handleAddNewCustomer}
                      className="flex items-center gap-1.5 text-sky-600 hover:text-sky-700 font-bold mb-2 cursor-pointer w-full text-left p-1 rounded hover:bg-sky-50 transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{partySearch && partySearch.trim() ? `Add "${partySearch.trim()}" as Customer` : 'Add Customer'}</span>
                    </button>
                  ) : (
                    <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-1 rounded mb-2 font-medium">
                      Adding new parties from transaction form is disabled in Settings.
                    </div>
                  )}
                  <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
                    {filteredParties.length === 0 ? (
                      <div className="py-2.5 px-2 text-slate-400 text-center text-[11px] italic">
                        No matching parties found
                      </div>
                    ) : (
                      filteredParties.map((p) => (
                        <div
                          key={p.id || p.name}
                          onClick={() => handleSelectParty(p)}
                          className="py-1.5 px-2 hover:bg-sky-50 flex items-center justify-between cursor-pointer rounded transition"
                        >
                          <div>
                            <div className="font-extrabold text-slate-800">{p.name}</div>
                            <div className="text-[10px] text-slate-400">{p.phone && p.phone !== '-' ? p.phone : 'No phone'}</div>
                          </div>
                          <div className="text-right font-bold text-slate-600">
                            {p.balance ? (String(p.balance).startsWith('₹') ? p.balance : `₹ ${p.balance}`) : '₹ 0.00'}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Billing Name (controlled by Transaction Settings) */}
            {settings.billingNameParties && (
              <input
                type="text"
                placeholder="Billing Name(Optional)"
                value={billingName}
                onChange={(e) => setBillingName(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs outline-none focus:border-sky-500 font-medium"
              />
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <textarea
              placeholder="Billing Address"
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
              rows={3}
              className="w-full bg-white border border-slate-300 rounded p-2 text-xs outline-none focus:border-sky-500 resize-none font-medium"
            />
            <textarea
              placeholder="Shipping Address"
              value={shippingAddress}
              onChange={(e) => setShippingAddress(e.target.value)}
              rows={3}
              className="w-full bg-white border border-slate-300 rounded p-2 text-xs outline-none focus:border-sky-500 resize-none font-medium"
            />
          </div>
        </div>

        {/* Box 2: Phone, PO details, E-way bill */}
        <div className="space-y-3">
          <input
            type="text"
            inputMode="tel"
            placeholder="+91 Phone No. (or 10 digits)"
            value={phoneNo}
            maxLength={getPhoneMaxLength(phoneNo)}
            onChange={(e) => setPhoneNo(formatPhoneInput(e.target.value))}
            className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs outline-none focus:border-sky-500 font-medium"
          />

          {/* Customer PO Details (controlled by Transaction Settings) */}
          {settings.customersPoDetails && (
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="PO No."
                value={poNo}
                onChange={(e) => setPoNo(e.target.value)}
                className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs outline-none focus:border-sky-500 font-medium"
              />
              <div className="border border-slate-300 rounded bg-white px-2.5 py-1.5 flex items-center justify-between focus-within:border-sky-500 hover:border-slate-400 transition min-h-[34px]">
                <span className="text-[11px] text-slate-500 font-medium shrink-0 mr-1">PO Date:</span>
                <AppDatePicker
                  value={poDate}
                  onChange={(d) => setPoDate(d)}
                  outputFormat="YYYY-MM-DD"
                  align="right"
                  placeholder="Select Date"
                  className="font-medium text-slate-800 text-xs w-full"
                />
              </div>
            </div>
          )}

          {/* E-way Bill No (controlled by Transaction Settings) */}
          {settings.ewayBillNo && (
            <input
              type="text"
              placeholder="E-way Bill No."
              value={currentTab.ewayBillNo || ''}
              onChange={(e) => updateCurrentTab && updateCurrentTab({ ewayBillNo: e.target.value })}
              className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs outline-none focus:border-sky-500 font-medium"
            />
          )}

          {/* GST supply type: exports, SEZ and deemed exports have their own rows in the GST returns */}
          {settings.enableGst !== false && (
            <label className="flex items-center justify-between border border-slate-300 rounded bg-white px-2.5 py-1.5 text-xs">
              <span className="text-[11px] text-slate-500 font-medium mr-1">Supply type:</span>
              <select
                aria-label="Supply type"
                value={currentTab.supplyType || ''}
                onChange={(e) => updateCurrentTab && updateCurrentTab({ supplyType: e.target.value })}
                className="bg-transparent text-right font-medium text-slate-800 outline-none cursor-pointer"
              >
                {SUPPLY_TYPES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </label>
          )}

          {/* Additional Field 1 (controlled by Settings drawer) */}
          {settings.additionalField1Enabled && (
            <input
              type="text"
              placeholder={settings.additionalField1Text || 'Additional Field 1'}
              value={currentTab.additionalField1 || ''}
              onChange={(e) => updateCurrentTab && updateCurrentTab({ additionalField1: e.target.value })}
              className="w-full bg-white border border-slate-300 rounded px-3 py-2 text-xs outline-none focus:border-sky-500 font-medium"
            />
          )}

          {/* Date Field 2 (controlled by Settings drawer) */}
          {settings.dateField2Enabled && (
            <div className="border border-slate-300 rounded bg-white px-2.5 py-1.5 flex items-center justify-between focus-within:border-sky-500 hover:border-slate-400 transition min-h-[34px]">
              <span className="text-[11px] text-slate-500 font-medium shrink-0 mr-1">
                {(settings.dateField2Text || 'Date Field 2')}:
              </span>
              <AppDatePicker
                value={currentTab.dateField2}
                onChange={(d) => updateCurrentTab && updateCurrentTab({ dateField2: d })}
                outputFormat={settings.dateFormat === 'dd/mm/yy' ? 'DD/MM/YYYY' : settings.dateFormat === 'mm/dd/yy' ? 'MM/DD/YYYY' : 'YYYY-MM-DD'}
                align="right"
                placeholder="Select Date"
                className="font-medium text-slate-800 text-xs w-full"
              />
            </div>
          )}
        </div>

        {/* Box 3: Invoice Meta */}
        <div className="space-y-2.5 text-right font-medium text-slate-600 pl-4">
          {settings.invoiceBillNo !== false && (
            <div className="flex items-center justify-between">
              <span className="text-slate-500 inline-flex items-center">
                Invoice Number
                <DocumentNumberHint auto={numberIsAuto} />
              </span>
              <div className="flex items-center gap-1 justify-end">
                {settings.salePrefix && (
                  <span className="text-xs font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded border border-sky-200 shadow-2xs">
                    {settings.prefixes?.sale || 'INV'}-
                  </span>
                )}
                <input
                  type="text"
                  aria-label="Invoice Number"
                  value={invoiceNo || ''}
                  onChange={(e) => setInvoiceNo(e.target.value)}
                  className="w-32 bg-transparent text-right font-bold text-slate-900 outline-none border-b border-dashed border-slate-300 focus:border-sky-500"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-slate-500">Invoice Date</span>
            <AppDatePicker
              value={invoiceDate}
              onChange={(d) => setInvoiceDate(d)}
              outputFormat="YYYY-MM-DD"
              align="right"
              className="text-right font-bold text-slate-900 text-xs"
            />
          </div>

          {/* Add Time on Transactions (controlled by Transaction Settings) */}
          {settings.addTimeOnTxn !== false && (
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Time</span>
              <input
                type="time"
                value={invoiceTime}
                onChange={(e) => setInvoiceTime(e.target.value)}
                className="bg-transparent text-right font-bold text-slate-900 outline-none cursor-pointer"
              />
            </div>
          )}

          {/* Due Dates and Payment Terms (controlled by Transaction Settings & Settings Drawer) */}
          {Boolean(settings.dueDatesPaymentTerms ?? settings.dueDatesAndPaymentTerms) && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Payment Terms</span>
                <select
                  value={paymentTerms || settings.defaultPaymentTerm || 'Due on Receipt'}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="bg-white border border-slate-300 rounded px-2 py-0.5 text-xs outline-none text-slate-800 font-semibold cursor-pointer"
                >
                  {(settings.paymentTermsList || ['Due on Receipt', 'Net 7', 'Net 15', 'Net 30']).map((term) => (
                    <option key={term} value={term}>
                      {term}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-slate-500">Due Date</span>
                <AppDatePicker
                  value={dueDate}
                  onChange={(d) => setDueDate(d)}
                  outputFormat="YYYY-MM-DD"
                  align="right"
                  className="text-right font-bold text-slate-900 text-xs"
                />
              </div>
            </>
          )}

          <div className="flex items-center justify-between pt-1">
            <span className="text-slate-500">State of supply</span>
            <select
              value={stateOfSupply}
              onChange={(e) => setStateOfSupply(e.target.value)}
              className="bg-white border border-slate-300 rounded px-2 py-1 text-xs outline-none text-slate-700 font-semibold cursor-pointer"
            >
              <option value="">Select</option>
              {states.map((st) => {
                const code = st.code || '';
                const name = st.name || st;
                const label = code ? `${code} - ${name}` : name;
                return (
                  <option key={code || name} value={name}>
                    {label}
                  </option>
                );
              })}
            </select>
          </div>
          {supplyWarning && (
            <p data-testid="supply-warning" role="alert" className="text-[11px] font-semibold text-amber-600 text-right leading-snug">
              {supplyWarning}
            </p>
          )}
        </div>
      </div>
      {partyPopup}
    </>
  );
}
