import {
  AlignLeft,
  Building2,
  Calculator,
  ChevronRight,
  Download,
  Eye,
  LayoutTemplate,
  ListPlus,
  Printer,
  Table2,
  Upload,
  X
} from 'lucide-react';
import { SettingsButton, SettingsSectionCard } from './ui/SettingsUI';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import DocumentPages from '../../../documents/DocumentPages';
import { layoutLoaded, printLayout } from '../../../documents/documentService';
import { DEFAULT_THERMAL_SETTINGS, getThermalSettings } from '../../../documents/thermalSettings';
import { sampleRecord } from './print/previewRecords';
import settingsStorage, { getActiveFirmId } from '../../../utils/settingsStorage';
import { GSTIN_MAX_LENGTH, formatGstinInput, formatPhoneInput, getPhoneMaxLength, isValidGstin } from '../../../utils/validationUtils';

export { DEFAULT_THERMAL_SETTINGS, getThermalSettings };

export default function ThermalPrintSettings({
  showNotification,
  InfoTag: PropInfoTag,
  controlledSettings,
  onControlledChange,
  hideSaveControls = false,
}) {
  // `settings` is the copy being edited: receipts use it after Save (only the preview on this page shows it before).
  const read = () => ({ ...getThermalSettings(), makeThermalDefault: settingsStorage.getSetting('printerType', 'REGULAR') === 'THERMAL' });
  const [saved, setSaved] = useState(read);
  const [localSettings, setLocalSettings] = useState(saved);
  const isControlled = controlledSettings !== undefined && typeof onControlledChange === 'function';
  const settings = isControlled ? controlledSettings : localSettings;
  const setSettings = isControlled ? onControlledChange : setLocalSettings;
  const [firmId, setFirmId] = useState(() => getActiveFirmId());
  const [isSaving, setIsSaving] = useState(false);
  const isDirty = isControlled ? false : JSON.stringify(settings) !== JSON.stringify(saved);
  const sample = useMemo(() => sampleRecord('sale'), []);
  const dirtyRef = useRef(false);
  useEffect(() => {
    dirtyRef.current = isDirty;
  }, [isDirty]);

  const [activeDriverModal, setActiveDriverModal] = useState(null);
  const [isStoreModalOpen, setIsStoreModalOpen] = useState(false);
  const [isTxnNameModalOpen, setIsTxnNameModalOpen] = useState(false);
  const [isLogoModalOpen, setIsLogoModalOpen] = useState(false);
  const logoFileInputRef = useRef(null);

  useEffect(() => {
    // Another firm: its own settings are loaded and unsaved changes of the previous firm are dropped.
    const load = () => {
      const next = read();
      setFirmId(getActiveFirmId());
      setSaved(next);
      setSettings(next);
    };
    // The server copy of this firm's settings arrived: unsaved changes stay.
    const refresh = (e) => {
      const ns = e?.detail?.ns;
      if (ns && ns !== '*' && ns !== 'thermal') return;
      if (!dirtyRef.current) load();
    };
    window.addEventListener('taxzilla_settings_ns_updated', refresh);
    window.addEventListener('taxzilla_active_firm_changed', load);
    return () => {
      window.removeEventListener('taxzilla_settings_ns_updated', refresh);
      window.removeEventListener('taxzilla_active_firm_changed', load);
    };
  }, []);

  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  const updateSetting = (key, value) => setSettings((prev) => ({ ...prev, [key]: value }));
  const toggleSetting = (key) => updateSetting(key, !settings[key]);

  const handleSave = async () => {
    if (firmId !== getActiveFirmId()) return;
    setIsSaving(true);
    try {
      settingsStorage.setNamespace('thermal', settings, firmId);
      settingsStorage.updateSetting('printerType', settings.makeThermalDefault ? 'THERMAL' : 'REGULAR');
      setSaved(settings);
      await settingsStorage.flushNow();
      const sync = settingsStorage.getSyncStatus();
      if (sync?.status === 'error') throw new Error(sync.message || 'The server did not accept the settings.');
      showNotification?.('Thermal print settings saved.');
    } catch (err) {
      showNotification?.(`The thermal print settings could not be saved: ${err?.message || 'unknown error'}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      const dataUrl = uploadEvent.target?.result;
      if (dataUrl) {
        updateSetting('companyLogoUrl', dataUrl);
        updateSetting('printCompanyLogo', true);
        if (showNotification) showNotification('Company logo updated for thermal printer');
        setIsLogoModalOpen(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const LocalInfoTag = ({ text = 'Click for details' }) => (
    <span
      className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-slate-300 text-slate-700 text-[9px] font-bold ml-1.5 cursor-pointer hover:bg-slate-400 select-none"
      title={text}
    >
      i
    </span>
  );

  const CurrentInfoTag = PropInfoTag || LocalInfoTag;

  // Test receipt: the pages of the preview.
  const handlePrintTestReceipt = async () => {
    try {
      const { layout } = await layoutLoaded(sample, 'sale', { printer: 'thermal', thermal: settings });
      await printLayout(layout);
    } catch (err) {
      showNotification?.(`The test receipt could not be printed: ${err?.message || 'unknown error'}`);
    }
  };

  return (
    <div className="grid grid-cols-1 items-start gap-4 font-sans @4xl/print:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      {/* ---------------------------------------------------- */}
      {/* LEFT COLUMN: THERMAL CONTROLS FORM (7 COLS) */}
      {/* ---------------------------------------------------- */}
      <div className="tz-form min-w-0 space-y-4">
        {/* Section: CHANGE LAYOUT */}
        <SettingsSectionCard icon={LayoutTemplate} title="CHANGE LAYOUT" description="Receipt theme used for thermal prints.">

          {/* Themes Carousel */}
          <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none pt-1">
            {[
              { id: 'theme1', label: 'Theme 1', desc: 'Standard Tax' },
              { id: 'theme2', label: 'Theme 2', desc: 'Compact Retail' },
              { id: 'theme3', label: 'Theme 3', desc: 'Restaurant Cafe' },
              { id: 'theme4', label: 'Theme 4', desc: 'Minimalist' }
            ].map((thm) => {
              const isSelected = settings.selectedTheme === thm.id;
              return (
                <button
                  key={thm.id}
                  type="button"
                  onClick={() => updateSetting('selectedTheme', thm.id)}
                  className={`flex flex-col items-center justify-center p-3 rounded-xl border-2 transition cursor-pointer shrink-0 w-24 h-24 ${
                    isSelected
                      ? 'border-theme-purple bg-brand-purple-bg shadow-xs'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  {/* Miniature Thermal Ticket Illustration */}
                  <div className="w-12 h-12 bg-white border border-slate-300 rounded-sm p-1 flex flex-col justify-between shadow-2xs mb-1.5">
                    <div className="space-y-0.5">
                      <div className="w-8 h-1 bg-slate-700 mx-auto rounded-full" />
                      <div className="w-6 h-0.5 bg-slate-300 mx-auto" />
                    </div>
                    <div className="border-t border-dashed border-slate-400 my-0.5" />
                    <div className="space-y-0.5">
                      <div className="w-10 h-0.5 bg-slate-400" />
                      <div className="w-7 h-0.5 bg-slate-400" />
                    </div>
                    <div className="border-t border-dashed border-slate-400 my-0.5" />
                    <div className="w-8 h-1 bg-slate-800 ml-auto rounded-xs" />
                  </div>
                  <span className="text-[11px] font-bold text-slate-700">{thm.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => showNotification?.('More thermal themes coming soon')}
              className="w-8 h-8 rounded-full border border-slate-300 flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition shrink-0 cursor-pointer"
              title="Next Themes"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </SettingsSectionCard>

        <SettingsSectionCard icon={Printer} title="Printer Options" description="Paper size, text, cutter, cash drawer and copies." bodyClassName="space-y-4">
        {/* Checkbox: Make Thermal Printer Default */}
        <div className="pt-1">
          <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-800">
            <input
              type="checkbox"
              checked={settings.makeThermalDefault}
              onChange={() => toggleSetting('makeThermalDefault')}
              className="w-4 h-4 rounded border-slate-300 text-theme-purple accent-[#753c8d] cursor-pointer"
            />
            <span>Make Thermal Printer Default</span>
            <CurrentInfoTag text="Set thermal printer as the default print device for new sales" />
          </label>
        </div>

        {/* Page Size Options */}
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700 w-24">Page Size</span>
            <div className="flex items-center gap-2 flex-wrap">
              {[
                { id: '2_INCH', label: '2 Inch', sub: '58mm' },
                { id: '3_INCH', label: '3 Inch', sub: '68mm' },
                { id: '4_INCH', label: '4 Inch', sub: '88mm' }
              ].map((size) => {
                const isSelected = settings.pageSize === size.id;
                return (
                  <button
                    key={size.id}
                    type="button"
                    onClick={() => updateSetting('pageSize', size.id)}
                    className={`flex flex-col items-center justify-center px-4 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer border ${
                      isSelected
                        ? 'bg-theme-purple text-white border-theme-purple shadow-xs'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span>{size.label}</span>
                    <span className={`text-[10px] font-normal ${isSelected ? 'text-white/80' : 'text-slate-400'}`}>
                      {size.sub}
                    </span>
                  </button>
                );
              })}

              {/* Custom Size Pill */}
              <div
                onClick={() => updateSetting('pageSize', 'CUSTOM')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  settings.pageSize === 'CUSTOM'
                    ? 'bg-theme-purple text-white border-theme-purple shadow-xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span>Custom</span>
                <input
                  type="number"
                  min="20"
                  max="120"
                  value={settings.customChars}
                  onChange={(e) => {
                    e.stopPropagation();
                    updateSetting('customChars', parseInt(e.target.value) || 48);
                  }}
                  className={`w-10 px-1 py-0.5 text-center text-xs font-bold rounded border outline-none ${
                    settings.pageSize === 'CUSTOM'
                      ? 'bg-white text-slate-900 border-white'
                      : 'bg-slate-100 text-slate-800 border-slate-300'
                  }`}
                />
                <span className={`text-[10px] font-normal ${settings.pageSize === 'CUSTOM' ? 'text-white/80' : 'text-slate-400'}`}>
                  (Chars)
                </span>
                <CurrentInfoTag text="Set custom characters per line for special POS printer mechanisms" />
              </div>
            </div>
          </div>
        </div>

        {/* Text Size */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold text-slate-700 w-24">Text Size</span>
          <div className="flex items-center gap-2">
            {['Regular', 'Small'].map((sz) => {
              const isSelected = settings.textSize === sz;
              return (
                <button
                  key={sz}
                  type="button"
                  onClick={() => updateSetting('textSize', sz)}
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer border ${
                    isSelected
                      ? 'bg-theme-purple text-white border-theme-purple shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {sz}
                </button>
              );
            })}
            <CurrentInfoTag text="Adjust receipt typography scale for high-density receipts" />
          </div>
        </div>

        {/* Printing Type */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-5">
          <span className="text-xs font-bold text-slate-700 w-24">Printing Type</span>
          <div className="flex items-center gap-2">
            <select
              value={settings.printingType}
              onChange={(e) => updateSetting('printingType', e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-theme-purple cursor-pointer shadow-2xs"
            >
              <option value="Text Printing">Text Printing</option>
              <option value="Graphic Printing">Graphic Printing</option>
            </select>
            <CurrentInfoTag text="Text printing utilizes ESC/POS native characters for faster printing" />
          </div>
        </div>

        {/* Styling & Hardware Checkboxes */}
        <div className="space-y-3 border-b border-slate-200 pb-5 text-xs text-slate-800">
          <label className="flex items-center gap-2 cursor-pointer font-semibold">
            <input
              type="checkbox"
              checked={settings.useBoldStyling}
              onChange={() => toggleSetting('useBoldStyling')}
              className="w-4 h-4 rounded border-slate-300 text-theme-purple accent-[#753c8d] cursor-pointer"
            />
            <span>Use Text Styling(Bold)</span>
            <CurrentInfoTag text="Applies bold emphasis to header, item names, and grand totals" />
          </label>

          <label className="flex items-center gap-2 cursor-pointer font-semibold">
            <input
              type="checkbox"
              checked={settings.autoCutPaper}
              onChange={() => toggleSetting('autoCutPaper')}
              className="w-4 h-4 rounded border-slate-300 text-theme-purple accent-[#753c8d] cursor-pointer"
            />
            <span>Auto Cut Paper After Printing</span>
            <CurrentInfoTag text="Sends GS V 0 hardware cut command to supported guillotine printers" />
          </label>

          <label className="flex items-center gap-2 cursor-pointer font-semibold">
            <input
              type="checkbox"
              checked={settings.openCashDrawer}
              onChange={() => toggleSetting('openCashDrawer')}
              className="w-4 h-4 rounded border-slate-300 text-theme-purple accent-[#753c8d] cursor-pointer"
            />
            <span>Open Cash Drawer After Printing</span>
            <CurrentInfoTag text="Triggers RJ11 cash drawer kick-out pin on receipt completion" />
          </label>

          <div className="flex items-center gap-3 pt-1">
            <span className="font-semibold text-slate-800 w-44">Extra lines at the end</span>
            <input
              type="number"
              min="0"
              max="15"
              value={settings.extraLinesAtEnd}
              onChange={(e) => updateSetting('extraLinesAtEnd', parseInt(e.target.value) || 0)}
              className="w-14 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-center outline-none focus:border-theme-purple"
            />
            <CurrentInfoTag text="Adds feed lines after the receipt so tear-off does not clip text" />
          </div>

          <div className="flex items-center gap-3">
            <span className="font-semibold text-slate-800 w-44">Number of copies</span>
            <input
              type="number"
              min="1"
              max="5"
              value={settings.numberOfCopies}
              onChange={(e) => updateSetting('numberOfCopies', parseInt(e.target.value) || 1)}
              className="w-14 bg-white border border-slate-300 rounded-lg px-2 py-1 text-xs font-bold text-center outline-none focus:border-theme-purple"
            />
            <CurrentInfoTag text="Number of duplicate slips printed sequentially per transaction" />
          </div>
        </div>
        </SettingsSectionCard>

        {/* ---------------------------------------------------- */}
        {/* SECTION 1: Print Company Info / Header */}
        {/* ---------------------------------------------------- */}
        <SettingsSectionCard icon={Building2} title="Print Company Info / Header" bodyClassName="space-y-3">

          <div className="space-y-3">
            {/* Company Name */}
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={settings.printCompanyName}
                onChange={() => toggleSetting('printCompanyName')}
                className="w-4 h-4 rounded border-slate-300 text-theme-purple accent-[#753c8d] cursor-pointer mt-1"
              />
              <div className="flex-1 relative">
                <span className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-semibold text-slate-400">
                  Company Name
                </span>
                <input
                  type="text"
                  value={settings.companyName}
                  onChange={(e) => updateSetting('companyName', e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-theme-purple"
                />
              </div>
              <CurrentInfoTag text="Print registered firm / store name at the top of the slip" />
            </div>

            {/* Company Logo */}
            <div className="flex items-center gap-3 text-xs">
              <input
                type="checkbox"
                checked={settings.printCompanyLogo}
                onChange={() => toggleSetting('printCompanyLogo')}
                className="w-4 h-4 rounded border-slate-300 text-theme-purple accent-[#753c8d] cursor-pointer"
              />
              <span className="font-semibold text-slate-800">Company Logo</span>
              <button
                type="button"
                onClick={() => setIsLogoModalOpen(true)}
                className="text-theme-purple hover:text-sky-800 font-bold transition cursor-pointer"
              >
                (Change)
              </button>
              <CurrentInfoTag text="Prints monochrome dithered business logo on graphic-enabled thermal printers" />
            </div>

            {/* Address */}
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={settings.printAddress}
                onChange={() => toggleSetting('printAddress')}
                className="w-4 h-4 rounded border-slate-300 text-theme-purple accent-[#753c8d] cursor-pointer mt-1"
              />
              <div className="flex-1 relative">
                <span className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-semibold text-slate-400">
                  Address
                </span>
                <input
                  type="text"
                  placeholder="Street address, city, pincode"
                  value={settings.address}
                  onChange={(e) => updateSetting('address', e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-theme-purple"
                />
              </div>
              <CurrentInfoTag text="Store / shop address printed below company name" />
            </div>

            {/* Email */}
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={settings.printEmail}
                onChange={() => toggleSetting('printEmail')}
                className="w-4 h-4 rounded border-slate-300 text-theme-purple accent-[#753c8d] cursor-pointer mt-1"
              />
              <div className="flex-1 relative">
                <span className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-semibold text-slate-400">
                  Email
                </span>
                <input
                  type="email"
                  value={settings.email}
                  onChange={(e) => updateSetting('email', e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-theme-purple"
                />
              </div>
              <CurrentInfoTag text="Customer support / billing email address" />
            </div>

            {/* Phone Number */}
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={settings.printPhone}
                onChange={() => toggleSetting('printPhone')}
                className="w-4 h-4 rounded border-slate-300 text-theme-purple accent-[#753c8d] cursor-pointer mt-1"
              />
              <div className="flex-1 relative">
                <span className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-semibold text-slate-400">
                  Phone Number
                </span>
                <input
                  type="tel"
                  inputMode="tel"
                  maxLength={getPhoneMaxLength(settings.phone)}
                  value={settings.phone || ''}
                  onChange={(e) => updateSetting('phone', formatPhoneInput(e.target.value))}
                  placeholder="e.g. 9876543210"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-theme-purple font-mono"
                />
              </div>
              <CurrentInfoTag text="Store contact phone / WhatsApp support number" />
            </div>

            {/* GSTIN on Sale */}
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={settings.printGstin}
                onChange={() => toggleSetting('printGstin')}
                className="w-4 h-4 rounded border-slate-300 text-theme-purple accent-[#753c8d] cursor-pointer mt-1"
              />
              <div className="flex-1 relative">
                <span className="absolute -top-2 left-3 bg-white px-1 text-[10px] font-semibold text-slate-400">
                  GSTIN on Sale
                </span>
                <input
                  type="text"
                  value={settings.gstin}
                  maxLength={GSTIN_MAX_LENGTH}
                  onChange={(e) => updateSetting('gstin', formatGstinInput(e.target.value))}
                  placeholder="15-character GSTIN"
                  className={`w-full bg-white border rounded-lg px-3 py-2 text-xs font-semibold outline-none focus:border-theme-purple uppercase font-mono ${
                    settings.gstin && !isValidGstin(settings.gstin)
                      ? 'border-amber-400 bg-amber-50/20 text-slate-900'
                      : 'border-slate-300 text-slate-800'
                  }`}
                />
                {settings.gstin && !isValidGstin(settings.gstin) && (
                  <span className="text-[10px] text-amber-600 mt-1 block">
                    {settings.gstin.length < GSTIN_MAX_LENGTH
                      ? `GSTIN must be 15 characters (${settings.gstin.length}/${GSTIN_MAX_LENGTH})`
                      : 'Invalid GSTIN pattern (e.g. 29AABCU9603R1ZM)'}
                  </span>
                )}
              </div>
              <CurrentInfoTag text="Company 15-digit GST identification number" />
            </div>

            {/* Change Transaction Names link */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setIsTxnNameModalOpen(true)}
                className="text-xs font-bold text-theme-purple hover:text-sky-800 flex items-center gap-1 cursor-pointer"
              >
                <span>Change Transaction Names &gt;</span>
              </button>
            </div>
          </div>
        </SettingsSectionCard>

        {/* ---------------------------------------------------- */}
        {/* SECTION 2: Item table */}
        {/* ---------------------------------------------------- */}
        <SettingsSectionCard icon={Table2} title="Item table" bodyClassName="space-y-3">

          <div className="space-y-2.5 text-xs text-slate-800">
            {[
              { key: 'showSNo', label: 'S.No', desc: 'Serial row number column (#)' },
              { key: 'showHsnSac', label: 'HSN/SAC Code', desc: '4 or 8 digit GST commodity code' },
              { key: 'showUom', label: 'Units of Measurement', desc: 'Item units (e.g. Box, Pcs, Kgs)' },
              { key: 'showMrp', label: 'MRP', desc: 'Maximum Retail Price before item discount' },
              { key: 'showDescription', label: 'Description', desc: 'Secondary product notes and specifications' }
            ].map((col) => (
              <label key={col.key} className="flex items-center gap-2 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={settings[col.key]}
                  onChange={() => toggleSetting(col.key)}
                  className="w-4 h-4 rounded border-slate-300 text-theme-purple accent-[#753c8d] cursor-pointer"
                />
                <span>{col.label}</span>
                <CurrentInfoTag text={col.desc} />
              </label>
            ))}
          </div>
        </SettingsSectionCard>

        {/* ---------------------------------------------------- */}
        {/* SECTION 3: Additional Item Details */}
        {/* ---------------------------------------------------- */}
        <SettingsSectionCard icon={ListPlus} title="Additional Item Details" bodyClassName="space-y-3">

          <div className="space-y-2.5 text-xs text-slate-800">
            {[
              { key: 'showBatchNo', label: 'Batch No.', desc: 'Product lot / manufacturing batch identifier' },
              { key: 'showExpDate', label: 'Exp. Date', desc: 'Product expiry / best before date' },
              { key: 'showMfgDate', label: 'Mfg. Date', desc: 'Manufacturing date of the packaged item' },
              { key: 'showSize', label: 'Size', desc: 'Garment / packaging size (e.g. M, L, XL, 42)' },
              { key: 'showModelNo', label: 'Model No.', desc: 'Electronic / hardware model number' },
              { key: 'showSerialNo', label: 'Serial No.', desc: 'Unique IMEI / item serial tracking number' }
            ].map((col) => (
              <label key={col.key} className="flex items-center gap-2 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={settings[col.key]}
                  onChange={() => toggleSetting(col.key)}
                  className="w-4 h-4 rounded border-slate-300 text-theme-purple accent-[#753c8d] cursor-pointer"
                />
                <span>{col.label}</span>
                <CurrentInfoTag text={col.desc} />
              </label>
            ))}
          </div>
        </SettingsSectionCard>

        {/* ---------------------------------------------------- */}
        {/* SECTION 4: Totals & Taxes */}
        {/* ---------------------------------------------------- */}
        <SettingsSectionCard icon={Calculator} title="Totals &amp; Taxes" bodyClassName="space-y-3">

          <div className="space-y-2.5 text-xs text-slate-800">
            {[
              { key: 'showTotalQuantity', label: 'Total Item Quantity', desc: 'Aggregate count of all items printed in totals' },
              { key: 'amountWithDecimal', label: 'Amount with Decimal e.g. 0.00', desc: 'Formats amounts with two decimal points' },
              { key: 'showReceivedAmount', label: 'Received Amount', desc: 'Cash / payment collected from customer' },
              { key: 'showBalanceAmount', label: 'Balance Amount', desc: 'Remaining unpaid credit balance on receipt' },
              { key: 'showCurrentPartyBalance', label: 'Current Balance of Party', desc: 'Customer total cumulative ledger balance' },
              { key: 'showTaxDetails', label: 'Tax Details', desc: 'CGST, SGST, IGST rate breakdown' },
              { key: 'showYouSaved', label: 'You Saved', desc: 'Customer total savings highlight pill' },
              { key: 'printAmountGrouping', label: 'Print Amount with Grouping', desc: 'Indian currency comma grouping (e.g. 1,00,000)' }
            ].map((col) => (
              <label key={col.key} className="flex items-center gap-2 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={settings[col.key]}
                  onChange={() => toggleSetting(col.key)}
                  className="w-4 h-4 rounded border-slate-300 text-theme-purple accent-[#753c8d] cursor-pointer"
                />
                <span>{col.label}</span>
                <CurrentInfoTag text={col.desc} />
              </label>
            ))}

            {/* Amount in Words */}
            <div className="flex items-center gap-3 pt-2">
              <span className="font-semibold text-slate-800">Amount in Words</span>
              <select
                value={settings.amountInWords}
                onChange={(e) => updateSetting('amountInWords', e.target.value)}
                className="bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-theme-purple cursor-pointer shadow-2xs"
              >
                <option value="Indian">Indian</option>
                <option value="English">English</option>
                <option value="None">None</option>
              </select>
              <CurrentInfoTag text="Converts grand total into words (e.g. Twenty Thousand Rupees Only)" />
            </div>
          </div>
        </SettingsSectionCard>

        {/* ---------------------------------------------------- */}
        {/* SECTION 5: Footer */}
        {/* ---------------------------------------------------- */}
        <SettingsSectionCard icon={AlignLeft} title="Footer" bodyClassName="space-y-3">

          <div className="space-y-3 text-xs text-slate-800">
            <div>
              <label className="flex items-center gap-2 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={settings.printDescription}
                  onChange={() => toggleSetting('printDescription')}
                  className="w-4 h-4 rounded border-slate-300 text-theme-purple accent-[#753c8d] cursor-pointer"
                />
                <span>Print Description</span>
                <CurrentInfoTag text="Prints closing greetings or custom notes at the bottom" />
              </label>
              {settings.printDescription && (
                <div className="pl-6 pt-1.5">
                  <input
                    type="text"
                    value={settings.descriptionText || ''}
                    onChange={(e) => updateSetting('descriptionText', e.target.value)}
                    placeholder="e.g. Thank you for your business! Visit again."
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-theme-purple"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="flex items-center gap-2 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={settings.printTerms}
                  onChange={() => toggleSetting('printTerms')}
                  className="w-4 h-4 rounded border-slate-300 text-theme-purple accent-[#753c8d] cursor-pointer"
                />
                <span>Print Terms and Conditions</span>
                <CurrentInfoTag text="Prints return policy, warranty terms, and legal jurisdiction" />
              </label>
              {settings.printTerms && (
                <div className="pl-6 pt-1.5">
                  <textarea
                    rows={2}
                    value={settings.termsText || ''}
                    onChange={(e) => updateSetting('termsText', e.target.value)}
                    placeholder="Terms and conditions..."
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-theme-purple resize-none"
                  />
                </div>
              )}
            </div>
          </div>
        </SettingsSectionCard>
      </div>

      {/* ---------------------------------------------------- */}
      {/* RIGHT COLUMN: LIVE THERMAL RECEIPT PREVIEW (5 COLS) */}
      {/* ---------------------------------------------------- */}
      <div className="min-w-0 flex flex-col items-center rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] @4xl/print:sticky @4xl/print:top-4">
        {/* Top Preview Action Header */}
        <div className="w-full flex items-center justify-between pb-2 mb-2 border-b border-slate-200 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-slate-700">
            <Eye className="w-3.5 h-3.5 text-theme-purple" />
            <span>Thermal Receipt Preview</span>
          </div>
          <div className="flex items-center gap-2">
          {!hideSaveControls && isDirty && <span role="status" className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Unsaved changes</span>}
          {!hideSaveControls && (
            <>
              <SettingsButton size="sm" variant="ghost" onClick={() => setSettings(saved)} disabled={!isDirty || isSaving}>Discard</SettingsButton>
              <SettingsButton size="sm" variant="success" onClick={handleSave} disabled={!isDirty || isSaving}>{isSaving ? 'Saving...' : 'Save'}</SettingsButton>
            </>
          )}
          <button
            type="button"
            onClick={handlePrintTestReceipt}
            className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs transition cursor-pointer border border-slate-300"
            title="Print test slip"
          >
            <Printer className="w-3 h-3 text-slate-600" />
            <span>Print Test</span>
          </button>
          </div>
        </div>

        {/* The receipt exactly as it is printed */}
        <div className="w-full">
          <DocumentPages record={sample} type="sale" printer="thermal" thermal={settings} />
        </div>
      </div>

      {/* ---------------------------------------------------- */}
      {/* MODAL 1: Quick Driver Setup Modal */}
      {/* ---------------------------------------------------- */}
      {activeDriverModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Printer className="w-4 h-4 text-rose-600" />
                <h4 className="font-bold text-sm text-slate-900">
                  {activeDriverModal.name}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setActiveDriverModal(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-full cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-rose-50 border border-rose-100 rounded-xl space-y-1 text-rose-800">
                <div className="font-bold">Hardware Specifications</div>
                <div>Model ID: {activeDriverModal.id}</div>
                <div>Paper Width: {activeDriverModal.size}</div>
                <div>Interface: High-speed USB + Bluetooth 4.0 / ESC-POS</div>
              </div>

              <div className="space-y-2">
                <h5 className="font-bold text-slate-800">Quick Installation Steps:</h5>
                <ol className="list-decimal list-inside space-y-1.5 text-slate-600 pl-1">
                  <li>Plug in your USB / Bluetooth thermal printer and power it on.</li>
                  <li>Click the driver download button below to save the installation bundle.</li>
                  <li>Run the installer and choose <strong>POS-58</strong> or <strong>POS-80</strong>.</li>
                  <li>Return to Taxzilla and click <strong>Print Test Receipt</strong>.</li>
                </ol>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (showNotification) showNotification(`Downloaded driver bundle for ${activeDriverModal.id}`);
                    setActiveDriverModal(null);
                  }}
                  className="flex-1 bg-rose-600 hover:bg-rose-700 text-white font-bold py-2 rounded-xl text-xs transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Driver Bundle (.zip)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* MODAL 2: Change Transaction Names Modal */}
      {/* ---------------------------------------------------- */}
      {isTxnNameModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-sm w-full overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h4 className="font-bold text-sm text-slate-900">Customize Header Title</h4>
              <button
                type="button"
                onClick={() => setIsTxnNameModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <p className="text-slate-500">
                Choose or enter the title that appears on thermal receipts:
              </p>
              <div className="grid grid-cols-2 gap-2">
                {['Tax Invoice', 'Bill of Supply', 'Cash Receipt', 'Estimate / Slip'].map((title) => (
                  <button
                    key={title}
                    type="button"
                    onClick={() => {
                      updateSetting('transactionName', title);
                      setIsTxnNameModalOpen(false);
                    }}
                    className={`p-2 rounded-lg border text-xs font-bold transition cursor-pointer ${
                      settings.transactionName === title
                        ? 'bg-sky-50 border-theme-purple text-theme-purple'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {title}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------- */}
      {/* MODAL 3: Company Logo Upload Modal                   */}
      {/* ---------------------------------------------------- */}
      {isLogoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-sm w-full overflow-hidden animate-in zoom-in-95 duration-150">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h4 className="font-bold text-sm text-slate-900">Upload Thermal Logo</h4>
              <button
                type="button"
                onClick={() => setIsLogoModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs text-center">
              <input
                type="file"
                ref={logoFileInputRef}
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <div
                onClick={() => logoFileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 rounded-xl p-6 flex flex-col items-center justify-center gap-2 hover:bg-slate-50 transition cursor-pointer"
              >
                {settings.companyLogoUrl ? (
                  <img
                    src={settings.companyLogoUrl}
                    alt="Current Logo"
                    className="w-16 h-16 object-contain mb-1 rounded"
                  />
                ) : (
                  <Upload className="w-8 h-8 text-slate-400" />
                )}
                <span className="font-semibold text-slate-700">Click to choose image (PNG, JPG)</span>
                <span className="text-[10px] text-slate-400">Thermal printers work best with high-contrast logos</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => logoFileInputRef.current?.click()}
                  className="flex-1 bg-theme-purple hover:bg-theme-purple-dark text-white font-bold py-2 rounded-xl text-xs transition cursor-pointer"
                >
                  Choose Image
                </button>
                {settings.companyLogoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      updateSetting('companyLogoUrl', '');
                      if (showNotification) showNotification('Cleared custom thermal logo');
                    }}
                    className="px-3 py-2 border border-slate-300 text-slate-700 font-bold rounded-xl text-xs hover:bg-slate-100 transition cursor-pointer"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    updateSetting('printCompanyLogo', true);
                    if (showNotification) showNotification('Using default logo');
                    setIsLogoModalOpen(false);
                  }}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
