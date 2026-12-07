import { ChevronDown, Eye, Info, Plus, Settings, X } from 'lucide-react';
import { useState } from 'react';
import { useIndianStates } from '../../../data/indianStates';
import settingsStorage from '../../../utils/settingsStorage';
import { formatGstinInput, formatPhoneInput, formatPincodeInput, getPhoneMaxLength, GSTIN_MAX_LENGTH } from '../../../utils/validationUtils';
import { validateGstin } from '../../../utils/gstValidation';
import { getGstStateName } from '../../../utils/gstStates';

export default function PartyModalDialog({
  isOpen,
  mode = 'add', // 'add' | 'edit'
  formData,
  setFormData,
  onClose,
  onSave,
  onDelete,
  onOpenSettings,
}) {
  const { states, getStateCode } = useIndianStates();
  const [activeTab, setActiveTab] = useState('gst-address');
  const [showDetailedBilling, setShowDetailedBilling] = useState(false);
  const [showShippingInput, setShowShippingInput] = useState(false);
  const [detailedBillingForm, setDetailedBillingForm] = useState({
    flat: '',
    street: '',
    pincode: '',
    city: '',
  });

  const partySettings = settingsStorage.getSettings();
  const f1Name = partySettings.partyField_1_name || 'Contact Person';
  const f2Name = partySettings.partyField_2_name || 'PAN Number';
  const f3Name = partySettings.partyField_3_name || 'Area / Region';
  const f4Name = partySettings.partyField_4_name || 'Registration Date';
  // Settings ▸ Party ▸ Additional Fields decides which custom fields the firm uses.
  const showField = (n) => partySettings[`partyField_${n}`] === true || !!formData?.[`additionalField${n}_value`];
  const isPartyGroupingEnabled = partySettings.partyGrouping !== false;
  const isShippingAddressEnabled = partySettings.shippingAddress !== false;

  if (!isOpen || !formData) return null;

  const ensureIsoDate = (val) => {
    if (!val) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(val)) {
      const [d, m, y] = val.split('/');
      return `${y}-${m}-${d}`;
    }
    if (/^\d{2}-\d{2}-\d{4}$/.test(val)) {
      const [d, m, y] = val.split('-');
      return `${y}-${m}-${d}`;
    }
    return '';
  };

  const isEdit = mode === 'edit';

  const handleDetailedAddressChange = (field, value) => {
    const updated = { ...detailedBillingForm, [field]: value };
    setDetailedBillingForm(updated);
    const full = [updated.flat, updated.street, updated.city, updated.pincode].filter(Boolean).join(', ');
    setFormData((prev) => ({ ...prev, billingAddress: full }));
  };

  const handleValidateAndSave = (isSaveAndNew = false) => {
    const gstinCheck = validateGstin(formData?.gstin);
    if (!gstinCheck.valid) {
      alert(`Invalid GSTIN "${formData.gstin}". ${gstinCheck.error}`);
      return;
    }
    onSave?.(isSaveAndNew);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden font-sans animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Top Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-white">
          <h2 className="text-base font-bold text-slate-900">
            {isEdit ? 'Edit Party' : 'Add Party'}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition cursor-pointer"
              title="Party Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 max-h-[calc(85vh-120px)] overflow-y-auto">
          {/* Top Row Inputs: Party Name *, GSTIN, Phone Number */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {/* Party Name */}
            <div className="relative">
              <input
                type="text"
                placeholder="Party Name *"
                value={formData.name || ''}
                onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                className="w-full border rounded-xl px-3 py-2 text-xs text-slate-900 outline-none transition border-slate-300 placeholder:text-slate-400 focus:border-sky-500"
              />
            </div>

            {/* GSTIN */}
            <div className="flex flex-col">
              <div className="relative flex items-center">
                <input
                  type="text"
                  placeholder="15-digit GSTIN"
                  value={formData.gstin || ''}
                  maxLength={GSTIN_MAX_LENGTH}
                  onChange={(e) =>
                    setFormData((prev) => {
                      const gstin = formatGstinInput(e.target.value);
                      const check = validateGstin(gstin);
                      // A valid GSTIN fixes the party's state (its first two digits).
                      return gstin && check.valid && check.stateCode
                        ? { ...prev, gstin, state: getGstStateName(check.stateCode), stateCode: check.stateCode }
                        : { ...prev, gstin };
                    })
                  }
                  className={`w-full border rounded-xl pl-3 pr-7 py-2 text-xs font-mono uppercase outline-none placeholder:text-slate-400 ${
                    !validateGstin(formData.gstin).valid
                      ? 'border-amber-400 focus:border-rose-500 text-slate-900 bg-amber-50/20'
                      : 'border-slate-300 focus:border-sky-500 text-slate-800'
                  }`}
                />
                <Info className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 pointer-events-none" />
              </div>
              {!validateGstin(formData.gstin).valid && (
                <span data-testid="gstin-error" className="text-[10px] text-amber-600 mt-0.5 ml-1">
                  {validateGstin(formData.gstin).error}
                </span>
              )}
            </div>

            {/* Phone Number */}
            <div>
              <input
                type="text"
                inputMode="tel"
                placeholder="+91xxxxxxxxxx / 10-digit Phone"
                value={formData.phone || ''}
                maxLength={getPhoneMaxLength(formData.phone || '')}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, phone: formatPhoneInput(e.target.value) }))
                }
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-500 placeholder:text-slate-400"
              />
            </div>
          </div>

          {/* Second Row: Party Group */}
          {isPartyGroupingEnabled && (
            <div className="w-full md:w-1/3 relative">
              <span className="absolute -top-2 left-2.5 px-1 bg-white text-[10px] text-slate-500 z-10">
                Party Group
              </span>
              <select
                value={formData.partyGroup || 'General'}
                onChange={(e) => setFormData((prev) => ({ ...prev, partyGroup: e.target.value }))}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-500 bg-white cursor-pointer"
              >
                <option value="General">General</option>
                <option value="Retailer">Retailer</option>
                <option value="Wholesaler">Wholesaler</option>
                <option value="Distributor">Distributor</option>
                <option value="Customer">Customer</option>
                <option value="Vendor">Vendor</option>
              </select>
            </div>
          )}

          {/* Tabs Navigation Header */}
          <div className="flex items-center gap-6 border-b border-slate-200 pt-3 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('gst-address')}
              className={`pb-2.5 transition relative cursor-pointer ${
                activeTab === 'gst-address'
                  ? 'text-sky-600 font-bold border-b-2 border-sky-600 -mb-[1px]'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              GST & Address
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('credit-balance')}
              className={`pb-2.5 transition relative cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'credit-balance'
                  ? 'text-sky-600 font-bold border-b-2 border-sky-600 -mb-[1px]'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>Credit & Balance</span>
              <span className="bg-rose-500 text-white text-[9px] font-black px-1.5 py-0.2 rounded">
                New
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('additional-fields')}
              className={`pb-2.5 transition relative cursor-pointer ${
                activeTab === 'additional-fields'
                  ? 'text-sky-600 font-bold border-b-2 border-sky-600 -mb-[1px]'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Additional Fields
            </button>
          </div>

          {/* TAB 1: GST & Address Content */}
          {activeTab === 'gst-address' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              {/* Left Column: GST Type, State, Email */}
              <div className="space-y-3.5">
                <div className="relative">
                  <span className="absolute -top-2 left-2.5 px-1 bg-white text-[10px] text-slate-500 z-10">
                    GST Type
                  </span>
                  <select
                    value={formData.gstType || 'Unregistered/Consumer'}
                    onChange={(e) => setFormData((prev) => ({ ...prev, gstType: e.target.value }))}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-500 bg-white"
                  >
                    <option value="Unregistered/Consumer">Unregistered/Consumer</option>
                    <option value="Registered Regular">Registered Regular</option>
                    <option value="Registered Composition">Registered Composition</option>
                  </select>
                </div>

                <div className="relative">
                  <select
                    value={formData.state || 'State'}
                    onChange={(e) => {
                      const val = e.target.value;
                      const code = getStateCode(val);
                      setFormData((prev) => ({ ...prev, state: val, stateCode: code }));
                    }}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-500 bg-white"
                  >
                    <option value="State">State</option>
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

                <div>
                  <input
                    type="email"
                    placeholder="Email ID"
                    value={formData.email || ''}
                    onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-500 placeholder:text-slate-400"
                  />
                </div>
              </div>

              {/* Right Column: Billing Address & Shipping Address */}
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Billing Address
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Billing Address"
                    value={formData.billingAddress || ''}
                    onChange={(e) => setFormData((prev) => ({ ...prev, billingAddress: e.target.value }))}
                    className="w-full border border-slate-300 rounded-xl p-2.5 text-xs text-slate-800 outline-none focus:border-sky-500 placeholder:text-slate-400 resize-none"
                  />
                  <div className="flex items-center justify-between pt-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setShowDetailedBilling(!showDetailedBilling)}
                      className="text-sky-600 hover:underline flex items-center gap-1 font-medium cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{showDetailedBilling ? 'Hide Detailed Address' : 'Show Detailed Address'}</span>
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setFormData((prev) => ({ ...prev, billingAddress: '' }))}
                        className="px-2.5 py-0.5 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>

                  {/* Expandable Detailed Address Form */}
                  {showDetailedBilling && (
                    <div className="mt-2.5 p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs animate-in fade-in duration-150">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="Flat / Building / House No."
                          value={detailedBillingForm.flat}
                          onChange={(e) => handleDetailedAddressChange('flat', e.target.value)}
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:border-sky-500"
                        />
                        <input
                          type="text"
                          placeholder="Street / Locality"
                          value={detailedBillingForm.street}
                          onChange={(e) => handleDetailedAddressChange('street', e.target.value)}
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:border-sky-500"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="City / Town"
                          value={detailedBillingForm.city}
                          onChange={(e) => handleDetailedAddressChange('city', e.target.value)}
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:border-sky-500"
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="PIN Code"
                          value={detailedBillingForm.pincode}
                          maxLength={6}
                          onChange={(e) =>
                            handleDetailedAddressChange('pincode', formatPincodeInput(e.target.value))
                          }
                          className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:border-sky-500"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {isShippingAddressEnabled && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Shipping Address
                    </label>
                    {!showShippingInput && !formData.shippingAddress ? (
                      <button
                        type="button"
                        onClick={() => setShowShippingInput(true)}
                        className="text-sky-600 hover:text-sky-700 font-semibold text-xs flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add New Address</span>
                      </button>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                            <input
                              type="checkbox"
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setFormData((prev) => ({
                                    ...prev,
                                    shippingAddress: prev.billingAddress,
                                  }));
                                }
                              }}
                              className="w-3.5 h-3.5 rounded text-sky-600 accent-sky-600"
                            />
                            <span>Same as Billing Address</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setShowShippingInput(false);
                              setFormData((prev) => ({ ...prev, shippingAddress: '' }));
                            }}
                            className="text-[11px] text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          placeholder="Enter Shipping Address"
                          value={formData.shippingAddress || ''}
                          onChange={(e) =>
                            setFormData((prev) => ({ ...prev, shippingAddress: e.target.value }))
                          }
                          className="w-full border border-slate-300 rounded-xl p-2 text-xs text-slate-800 outline-none focus:border-sky-500 resize-none"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Credit & Balance Content */}
          {activeTab === 'credit-balance' && (
            <div className="space-y-4 pt-2">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <input
                    type="text"
                    placeholder="Opening Balance"
                    value={formData.openingBalance || ''}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, openingBalance: e.target.value }))
                    }
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-500 placeholder:text-slate-400"
                  />
                </div>
                <div className="relative">
                  <span className="absolute -top-2 left-2.5 px-1 bg-white text-[10px] text-slate-500 z-10">
                    As Of Date
                  </span>
                  <input
                    type="date"
                    value={ensureIsoDate(formData.asOfDate)}
                    onChange={(e) => setFormData((prev) => ({ ...prev, asOfDate: e.target.value }))}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <span>Credit Limit</span>
                  <Info className="w-3.5 h-3.5 text-slate-400" />
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`text-xs ${
                      formData.creditLimitType === 'no-limit'
                        ? 'text-sky-600 font-bold'
                        : 'text-slate-500 font-semibold'
                    }`}
                  >
                    No Limit
                  </span>

                  {/* Toggle Pill switch */}
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        creditLimitType:
                          prev.creditLimitType === 'no-limit' ? 'custom-limit' : 'no-limit',
                      }))
                    }
                    className="w-10 h-5 rounded-full bg-sky-500 p-0.5 transition cursor-pointer relative"
                  >
                    <div
                      className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                        formData.creditLimitType === 'custom-limit'
                          ? 'translate-x-5'
                          : 'translate-x-0'
                      }`}
                    />
                  </button>

                  <span
                    className={`text-xs ${
                      formData.creditLimitType === 'custom-limit'
                        ? 'text-sky-600 font-bold'
                        : 'text-slate-500 font-semibold'
                    }`}
                  >
                    Custom Limit
                  </span>
                </div>

                {formData.creditLimitType === 'custom-limit' && (
                  <div className="pt-2 w-48">
                    <input
                      type="number"
                      placeholder="₹ Enter credit limit"
                      value={formData.creditLimitValue || ''}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, creditLimitValue: e.target.value }))
                      }
                      className="w-full border border-slate-300 rounded-xl px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-sky-500"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: Additional Fields Content */}
          {activeTab === 'additional-fields' && (
            <div className="space-y-3.5 pt-2">
              {![1, 2, 3, 4].some(showField) && (
                <p className="text-xs text-slate-500">
                  No additional fields are enabled. Turn them on in Settings ▸ Party ▸ Additional Fields.
                </p>
              )}
              {/* Field 1 (shown when enabled in Settings ▸ Party, or when this party already has a value) */}
              {showField(1) && (
              <div className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={Boolean(formData.additionalField1_enabled)}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, additionalField1_enabled: e.target.checked }))
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 accent-blue-600 cursor-pointer"
                />
                <input
                  type="text"
                  placeholder={f1Name}
                  value={formData.additionalField1_value || ''}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, additionalField1_value: e.target.value }))
                  }
                  className="w-72 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-sky-500 placeholder:text-slate-400 font-medium"
                />
              </div>
              )}

              {/* Field 2 (shown when enabled in Settings ▸ Party, or when this party already has a value) */}
              {showField(2) && (
              <div className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={Boolean(formData.additionalField2_enabled)}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, additionalField2_enabled: e.target.checked }))
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 accent-blue-600 cursor-pointer"
                />
                <input
                  type="text"
                  placeholder={f2Name}
                  value={formData.additionalField2_value || ''}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, additionalField2_value: e.target.value }))
                  }
                  className="w-72 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-sky-500 placeholder:text-slate-400 font-medium"
                />
              </div>
              )}

              {/* Field 3 (shown when enabled in Settings ▸ Party, or when this party already has a value) */}
              {showField(3) && (
              <div className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={Boolean(formData.additionalField3_enabled)}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, additionalField3_enabled: e.target.checked }))
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 accent-blue-600 cursor-pointer"
                />
                <input
                  type="text"
                  placeholder={f3Name}
                  value={formData.additionalField3_value || ''}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, additionalField3_value: e.target.value }))
                  }
                  className="w-72 border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-sky-500 placeholder:text-slate-400 font-medium"
                />
              </div>
              )}

              {/* Field 4 (shown when enabled in Settings ▸ Party, or when this party already has a value) */}
              {showField(4) && (
              <div className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  checked={Boolean(formData.additionalField4_enabled)}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, additionalField4_enabled: e.target.checked }))
                  }
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 accent-blue-600 cursor-pointer"
                />
                <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden w-72">
                  <input
                    type="text"
                    placeholder={f4Name}
                    value={formData.additionalField4_value || ''}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, additionalField4_value: e.target.value }))
                    }
                    className="flex-1 px-3 py-1.5 text-xs text-slate-800 outline-none placeholder:text-slate-400 font-medium"
                  />
                  <div className="border-l border-slate-300 px-2 py-1.5 text-[11px] text-slate-400 bg-slate-50 flex items-center gap-1 cursor-pointer">
                    <span>dd/mm/yy</span>
                    <ChevronDown className="w-3 h-3 text-slate-400" />
                  </div>
                </div>
              </div>
              )}

            </div>
          )}
        </div>

        {/* Modal Bottom Footer Action Bar */}
        <div className="px-4 sm:px-6 py-3 sm:py-3.5 border-t border-slate-100 bg-white flex flex-wrap sm:flex-nowrap items-center justify-end gap-2 sm:gap-3">
          {isEdit ? (
            <>
              <button
                type="button"
                onClick={() => onDelete?.(formData)}
                className="px-6 py-2 border border-sky-400 text-sky-600 hover:bg-sky-50 font-bold text-xs rounded-lg transition cursor-pointer"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => handleValidateAndSave(false)}
                className="px-6 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold text-xs rounded-lg shadow-sm transition cursor-pointer"
              >
                Update
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => handleValidateAndSave(true)}
                className="px-5 py-2 border border-sky-500 text-sky-600 hover:bg-sky-50 font-bold text-xs rounded-lg transition cursor-pointer"
              >
                Save & New
              </button>
              <button
                type="button"
                onClick={() => handleValidateAndSave(false)}
                className="px-6 py-2 bg-[#0284c7] hover:bg-[#0369a1] text-white font-bold text-xs rounded-lg shadow-sm transition cursor-pointer"
              >
                Save
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
