import { FileSpreadsheet, FileText, Globe, Printer, RotateCcw, Save } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { defaultTemplatesList } from '../../../assets/Templates';
import { ALL_CUSTOMIZABLE_COLUMNS, getDefaultColumnsForDocType } from '../../../utils/documentDataService';
import { getThermalSettings } from '../../../documents/thermalSettings';
import printResolver, {
  ALL_PRINTABLE_DOCUMENTS,
  computePrintDraftDiff,
  deepMerge,
  PRINT_SETTINGS_SECTIONS,
  resolveEffectivePrintConfig,
  savePrintConfigurationBulk,
} from '../../../utils/printConfigurationResolver';
import settingsStorage, { getActiveFirmId } from '../../../utils/settingsStorage';
import PrintDocumentPreview from './print/PrintDocumentPreview';
import {
  BankPaymentSection,
  ColorThemeSection,
  ColumnCustomizationSection,
  DocumentLayoutSection,
  GeneralPrintSection,
  HeaderFooterSection,
  PageSetupSection,
  PrintBehaviorSection,
  SignatureSection,
  TableSettingsSection,
  TaxTotalsSection,
  TypographySection,
} from './print/PrintSections';
import ThermalPrintSettings from './ThermalPrintSettings';
import { SettingsButton, SettingsSectionCard, SettingsSelect } from './ui/SettingsUI';

export default function PrintSettingsTab({
  printerType: propPrinterType,
  printSubTab,
  setPrintSubTab,
  templatesList = defaultTemplatesList,
  selectedTemplate = 'tally',
  setSelectedTemplate,
  themeColors = [],
  themeColor = '#753C8D',
  setThemeColor,
  printState = {},
  setPrintState,
  handlePrintStateChange,
  showNotification = () => {},
  InfoTag,
  onDirtyChange,
}) {
  // Which settings are shown. The printer used for printing is chosen in the thermal settings (Make Thermal Printer Default).
  const [printerType, setPrinterType] = useState(() => propPrinterType || settingsStorage.getSetting('printerType', 'REGULAR'));

  // Mode: 'GLOBAL' | 'OVERRIDE'
  const [configMode, setConfigMode] = useState('GLOBAL');
  // Selected Document Type for Override or Preview
  const [selectedDocType, setSelectedDocType] = useState('sale');
  // Active Section from the 14 sections
  const [activeSection, setActiveSection] = useState('general');

  // Centralized draft state for Regular (Global + Overrides) AND Thermal printer.
  // Nothing outside this page sees draft changes until explicit Save Settings.
  const loadSnapshot = (targetFirmId) => ({
    regular: printResolver.getPrintDocument(targetFirmId),
    thermal: {
      ...getThermalSettings(targetFirmId),
      makeThermalDefault: settingsStorage.getSetting('printerType', 'REGULAR') === 'THERMAL',
    },
  });

  const [firmId, setFirmId] = useState(() => getActiveFirmId());
  const [saved, setSaved] = useState(() => loadSnapshot(getActiveFirmId()));
  const [draft, setDraft] = useState(saved);
  const [isSaving, setIsSaving] = useState(false);
  const [errors, setErrors] = useState([]);
  const diff = useMemo(() => computePrintDraftDiff(saved, draft), [saved, draft]);
  const isDirty = diff.isDirty;
  const dirtyRef = useRef(false);
  useEffect(() => {
    dirtyRef.current = isDirty;
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    // Another firm: its own settings are loaded and unsaved changes of the previous firm are dropped.
    const load = () => {
      const nextFirmId = getActiveFirmId();
      const doc = loadSnapshot(nextFirmId);
      setFirmId(nextFirmId);
      setSaved(doc);
      setDraft(doc);
      setErrors([]);
    };
    // The server copy of this firm's settings arrived: unsaved changes stay.
    const refresh = (e) => {
      const ns = e?.detail?.ns;
      if (ns && ns !== '*' && ns !== 'print' && ns !== 'thermal') return;
      if (!dirtyRef.current) load();
    };
    window.addEventListener('taxzilla_settings_ns_updated', refresh);
    window.addEventListener('taxzilla_active_firm_changed', load);
    return () => {
      window.removeEventListener('taxzilla_settings_ns_updated', refresh);
      window.removeEventListener('taxzilla_active_firm_changed', load);
    };
  }, []);

  // Closing or reloading the page with unsaved changes asks first.
  useEffect(() => {
    if (!isDirty) return undefined;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty]);

  const override = draft.regular.overrides?.[selectedDocType];
  const docHasOverride = Boolean(override && Object.keys(override).length);

  // What the controls show: the global settings, or the document type's own settings on top of them.
  const currentEditingConfig = useMemo(() => {
    if (configMode === 'GLOBAL') return draft.regular.global;
    const effective = resolveEffectivePrintConfig(selectedDocType, firmId, draft.regular);
    return { ...deepMerge(draft.regular.global, override || {}), columns: effective.columns, documentTitle: effective.titleOverride };
  }, [configMode, draft.regular, override, selectedDocType, firmId]);

  const handleConfigChange = (key, val) => {
    setErrors([]);
    setDraft((prev) => ({
      ...prev,
      regular:
        configMode === 'GLOBAL'
          ? { ...prev.regular, global: { ...prev.regular.global, [key]: val } }
          : {
              ...prev.regular,
              overrides: {
                ...prev.regular.overrides,
                [selectedDocType]: { ...prev.regular.overrides?.[selectedDocType], [key]: val },
              },
            },
    }));
  };

  const handleThermalChange = (updater) => {
    setErrors([]);
    setDraft((prev) => ({
      ...prev,
      thermal: typeof updater === 'function' ? updater(prev.thermal) : updater,
    }));
  };

  const handleRestoreDefaultColumns = () => {
    if (configMode === 'GLOBAL') handleConfigChange('columns', ALL_CUSTOMIZABLE_COLUMNS);
    else handleConfigChange('columns', getDefaultColumnsForDocType(selectedDocType));
  };

  // The document type uses the global settings again (applied when saved).
  const handleResetDocumentOverride = () => {
    setDraft((prev) => {
      const overrides = { ...prev.regular.overrides };
      delete overrides[selectedDocType];
      return { ...prev, regular: { ...prev.regular, overrides } };
    });
  };

  const handleResetAllOverrides = () => {
    if (window.confirm('Remove the custom overrides of every document type? This is staged locally and applied only when you press Save Settings.')) {
      setDraft((prev) => ({ ...prev, regular: { ...prev.regular, overrides: {} } }));
    }
  };

  const handleDiscard = () => {
    setDraft(saved);
    setErrors([]);
  };

  const handleSave = async () => {
    if (isSaving || !isDirty) return;
    setIsSaving(true);
    setErrors([]);
    try {
      await savePrintConfigurationBulk(saved, draft, firmId);
      const nextSaved = loadSnapshot(firmId);
      setSaved(nextSaved);
      setDraft(nextSaved);
      // The settings page keeps its own copy of some of these values.
      setPrintState?.((prev) => ({ ...prev, ...settingsStorage.getSettings(firmId) }));
      showNotification('Print settings saved. Every preview, print, PDF and email now uses them.');
    } catch (err) {
      setErrors([err?.message || 'The print settings could not be saved.']);
    } finally {
      setIsSaving(false);
    }
  };

  const segment = (active, activeClass = 'bg-white text-theme-purple shadow-[0_1px_2px_rgba(15,23,42,0.08)]') =>
    `inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 text-xs font-semibold transition cursor-pointer ${
      active ? activeClass : 'text-slate-600 hover:text-slate-900'
    }`;
  const activeDocLabel = ALL_PRINTABLE_DOCUMENTS.find((d) => d.key === selectedDocType)?.label || selectedDocType;
  const activeSectionLabel = PRINT_SETTINGS_SECTIONS.find((s) => s.id === activeSection)?.short;

  return (
    <div className="@container/print flex flex-col gap-4">
      {/* ─── Control card: printer type, editing scope, save ─────────────── */}
      <SettingsSectionCard className="no-print" bodyClassName="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Printer type (Regular vs Thermal) */}
          <div className="inline-flex max-w-full overflow-x-auto rounded-lg border border-slate-200 bg-slate-100 p-0.5" role="tablist" aria-label="Printer type">
            <button type="button" role="tab" aria-selected={printerType === 'REGULAR'} onClick={() => setPrinterType('REGULAR')} className={segment(printerType === 'REGULAR')}>
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              REGULAR PRINTER
            </button>
            <button type="button" role="tab" aria-selected={printerType === 'THERMAL'} onClick={() => setPrinterType('THERMAL')} className={segment(printerType === 'THERMAL')}>
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
              THERMAL PRINTER
            </button>
          </div>

          {/* Save / Discard / Reset (Unified Top Toolbar for Regular & Thermal) */}
          <div className="flex flex-wrap items-center gap-2">
            {printerType === 'REGULAR' && (
              <SettingsButton size="sm" variant="ghost" icon={RotateCcw} onClick={handleResetAllOverrides} title="Reset all document overrides across the entire application">
                Reset All Overrides
              </SettingsButton>
            )}
            {isDirty && (
              <span role="status" className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                Unsaved changes ({diff.pendingCount})
              </span>
            )}
            {isDirty && (
              <SettingsButton size="sm" variant="ghost" onClick={handleDiscard} disabled={isSaving}>
                Discard Changes
              </SettingsButton>
            )}
            <SettingsButton size="sm" variant="success" icon={Save} onClick={handleSave} disabled={isSaving || !isDirty}>
              {isSaving ? 'Saving...' : 'Save Settings'}
            </SettingsButton>
          </div>
        </div>

        {errors.length > 0 && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
            {errors.map((e) => <p key={e}>{e}</p>)}
          </div>
        )}

        {/* Two-level configuration: Global defaults vs a document override */}
        {printerType === 'REGULAR' && (
          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5" role="tablist" aria-label="Editing scope">
              <button type="button" role="tab" aria-selected={configMode === 'GLOBAL'} onClick={() => setConfigMode('GLOBAL')} className={segment(configMode === 'GLOBAL')}>
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Global Defaults</span>
              </button>
              <button type="button" role="tab" aria-selected={configMode === 'OVERRIDE'} onClick={() => setConfigMode('OVERRIDE')} className={segment(configMode === 'OVERRIDE')}>
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Document Override</span>
              </button>
            </div>

            {configMode === 'OVERRIDE' && (
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <SettingsSelect aria-label="Document to customise" value={selectedDocType} onChange={(e) => setSelectedDocType(e.target.value)} className="max-w-[16rem]">
                  {ALL_PRINTABLE_DOCUMENTS.map((doc) => (
                    <option key={doc.key} value={doc.key}>
                      {doc.label} ({doc.category})
                    </option>
                  ))}
                </SettingsSelect>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                    docHasOverride ? 'border-brand-purple-border bg-brand-purple-bg text-theme-purple' : 'border-slate-200 bg-slate-100 text-slate-500'
                  }`}
                >
                  {docHasOverride ? 'Customized' : 'Inheriting Global'}
                </span>
                {docHasOverride && (
                  <SettingsButton size="sm" variant="danger" onClick={handleResetDocumentOverride} title="Reset this document to global defaults">
                    Reset Document
                  </SettingsButton>
                )}
              </div>
            )}
          </div>
        )}
      </SettingsSectionCard>

      {/* ─── Thermal or Regular print management ─────────────────────────── */}
      {printerType === 'THERMAL' ? (
        <ThermalPrintSettings
          showNotification={showNotification}
          InfoTag={InfoTag}
          controlledSettings={draft.thermal}
          onControlledChange={handleThermalChange}
          hideSaveControls={true}
        />
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 @4xl/print:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          {/* Section editor */}
          <section className="tz-card flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] no-print @4xl/print:max-h-[82vh]" aria-label="Print settings sections">
            <div className="tz-scroll flex shrink-0 items-center gap-1 overflow-x-auto border-b border-slate-100 p-2" role="tablist" aria-label="Print settings section">
              {PRINT_SETTINGS_SECTIONS.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  role="tab"
                  aria-selected={activeSection === sec.id}
                  onClick={() => setActiveSection(sec.id)}
                  className={`h-8 shrink-0 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold transition cursor-pointer ${
                    activeSection === sec.id ? 'bg-theme-purple text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {sec.short}
                </button>
              ))}
            </div>

            {/* Editing context */}
            <div className={`flex items-center justify-between gap-2 border-b px-4 py-2 text-xs font-medium ${configMode === 'GLOBAL' ? 'border-slate-100 bg-slate-50 text-slate-700' : 'border-brand-purple-border/60 bg-brand-purple-bg text-theme-purple'}`}>
              <span className="flex min-w-0 items-center gap-1.5 truncate">
                {configMode === 'GLOBAL' ? <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                <span className="truncate">{configMode === 'GLOBAL' ? 'Editing: Global Print Defaults' : `Editing Override: ${activeDocLabel}`}</span>
              </span>
              <span className="shrink-0 text-[11px] text-slate-500">Section: {activeSectionLabel}</span>
            </div>

            {/* Section controls */}
            <div className="tz-form tz-scroll @container/editor min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
              {activeSection === 'general' && <GeneralPrintSection config={currentEditingConfig} onChange={handleConfigChange} />}
              {activeSection === 'page_setup' && <PageSetupSection config={currentEditingConfig} onChange={handleConfigChange} />}
              {activeSection === 'layout' && <DocumentLayoutSection config={currentEditingConfig} onChange={handleConfigChange} />}
              {activeSection === 'columns' && (
                <ColumnCustomizationSection config={currentEditingConfig} onChange={handleConfigChange} onRestoreDefaults={handleRestoreDefaultColumns} />
              )}
              {activeSection === 'theme' && <ColorThemeSection config={currentEditingConfig} onChange={handleConfigChange} />}
              {activeSection === 'header_footer' && <HeaderFooterSection isGlobal={configMode === 'GLOBAL'} config={currentEditingConfig} onChange={handleConfigChange} />}
              {activeSection === 'typography' && <TypographySection config={currentEditingConfig} onChange={handleConfigChange} />}
              {activeSection === 'table' && <TableSettingsSection config={currentEditingConfig} onChange={handleConfigChange} />}
              {activeSection === 'tax_totals' && <TaxTotalsSection config={currentEditingConfig} onChange={handleConfigChange} />}
              {activeSection === 'bank_payment' && <BankPaymentSection config={currentEditingConfig} onChange={handleConfigChange} />}
              {activeSection === 'signature' && <SignatureSection config={currentEditingConfig} onChange={handleConfigChange} />}
              {activeSection === 'behavior' && <PrintBehaviorSection config={currentEditingConfig} onChange={handleConfigChange} />}
            </div>
          </section>

          {/* Live document preview */}
          <div className="min-w-0 @4xl/print:max-h-[82vh]">
            <PrintDocumentPreview draft={draft.regular} selectedDocType={selectedDocType} onSelectDocType={setSelectedDocType} showNotification={showNotification} />
          </div>
        </div>
      )}
    </div>
  );
}
