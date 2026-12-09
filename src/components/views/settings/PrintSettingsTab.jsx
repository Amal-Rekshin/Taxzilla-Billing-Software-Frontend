import { Building2, FileSpreadsheet, FileText, Globe, Layers, Printer, RotateCcw, Save, ShieldCheck } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { defaultTemplatesList } from '../../../assets/Templates';
import { useAuth } from '../../../context/AuthContext';
import { DEFAULT_THERMAL_SETTINGS, getThermalSettings } from '../../../documents/thermalSettings';
import api, { authStore } from '../../../services/api';
import { ALL_CUSTOMIZABLE_COLUMNS, getDefaultColumnsForDocType } from '../../../utils/documentDataService';
import printResolver, {
  ALL_PRINTABLE_DOCUMENTS,
  computePrintDraftDiff,
  DEFAULT_GLOBAL_PRINT_CONFIG,
  deepMerge,
  getCachedPrintBundle,
  hydratePrintBundle,
  PRINT_SETTINGS_SECTIONS,
  resetPrintCustomization,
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

function detectRoleScope(explicitScope, auth) {
  if (explicitScope && explicitScope !== 'AUTO') return explicitScope;
  const user = auth?.user || authStore.getUser?.() || {};
  const type = String(auth?.accountType || user?.accountType || '').toUpperCase();
  if (auth?.isDeveloper || authStore.isDeveloper?.() || type === 'DEVELOPER') return 'PLATFORM';
  if (auth?.isOwner || authStore.isOwner?.() || type === 'OWNER') return 'OWNER';
  return 'USER';
}

function snapshotFromBundle(bundle, targetFirmId) {
  if (bundle?.regular) {
    return {
      regular: {
        global: deepMerge(DEFAULT_GLOBAL_PRINT_CONFIG, bundle.regular.global || {}),
        overrides: bundle.regular.overrides || {},
      },
      thermal: {
        ...DEFAULT_THERMAL_SETTINGS,
        ...(bundle.thermal || {}),
      },
    };
  }
  return {
    regular: printResolver.getPrintDocument(targetFirmId),
    thermal: {
      ...getThermalSettings(targetFirmId),
      makeThermalDefault: settingsStorage.getSetting('printerType', 'REGULAR') === 'THERMAL',
    },
  };
}

export default function PrintSettingsTab({
  roleScope: propRoleScope = 'AUTO',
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
  const auth = useAuth();
  const roleScope = useMemo(() => detectRoleScope(propRoleScope, auth), [propRoleScope, auth]);

  // Which settings are shown. The printer used for printing is chosen in the thermal settings (Make Thermal Printer Default).
  const [printerType, setPrinterType] = useState(() => propPrinterType || settingsStorage.getSetting('printerType', 'REGULAR'));

  // Mode: 'GLOBAL' | 'OVERRIDE'
  const [configMode, setConfigMode] = useState('GLOBAL');
  // Selected Document Type for Override or Preview
  const [selectedDocType, setSelectedDocType] = useState('sale');
  // Active Section from the 12 sections
  const [activeSection, setActiveSection] = useState('general');

  // Owner-only: optional target firm selector ('' = Owner Default across all their firms)
  const [ownerFirms, setOwnerFirms] = useState([]);
  const [selectedOwnerFirmId, setSelectedOwnerFirmId] = useState('');

  const [firmId, setFirmId] = useState(() => getActiveFirmId());
  const activeTargetFirmId = roleScope === 'OWNER' ? (selectedOwnerFirmId || null) : (roleScope === 'PLATFORM' ? null : firmId);
  const effectiveScope = roleScope === 'OWNER' && selectedOwnerFirmId ? 'FIRM' : roleScope;

  const [serverBundle, setServerBundle] = useState(() =>
    getCachedPrintBundle(effectiveScope, activeTargetFirmId)
  );
  const [saved, setSaved] = useState(() =>
    snapshotFromBundle(getCachedPrintBundle(effectiveScope, activeTargetFirmId), firmId)
  );
  const [draft, setDraft] = useState(saved);
  const [isLoadingBundle, setIsLoadingBundle] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [errors, setErrors] = useState([]);
  const diff = useMemo(() => computePrintDraftDiff(saved, draft), [saved, draft]);
  const isDirty = diff.isDirty;
  const dirtyRef = useRef(false);

  useEffect(() => {
    dirtyRef.current = isDirty;
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  const applyBundleSnapshot = useCallback((bundle, nextFirmId) => {
    setServerBundle(bundle || null);
    const snap = snapshotFromBundle(bundle, nextFirmId);
    setSaved(snap);
    setDraft(snap);
    setErrors([]);
  }, []);

  // Load Owner's firms list for the Firm/Scope selector when in Owner Panel
  useEffect(() => {
    if (roleScope !== 'OWNER' || !authStore?.getToken?.()) return undefined;
    let cancelled = false;
    api.printSettings?.owner?.getFirms?.()
      .then((list) => {
        if (!cancelled && Array.isArray(list)) setOwnerFirms(list);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [roleScope]);

  // Hydrate resolved print bundle from server (Developer -> Owner -> Firm -> User)
  const loadFromServer = useCallback(async ({ force = true } = {}) => {
    const nextFirmId = getActiveFirmId();
    setFirmId(nextFirmId);
    const target = roleScope === 'OWNER' ? (selectedOwnerFirmId || null) : (roleScope === 'PLATFORM' ? null : nextFirmId);
    const scopeToFetch = roleScope === 'OWNER' && selectedOwnerFirmId ? 'FIRM' : roleScope;
    const token = authStore?.getToken?.();
    if (!token) {
      applyBundleSnapshot(getCachedPrintBundle(scopeToFetch, target), nextFirmId);
      return;
    }
    setIsLoadingBundle(true);
    try {
      const bundle = await hydratePrintBundle({ roleScope, firmId: target, force });
      if (!dirtyRef.current) {
        applyBundleSnapshot(bundle, nextFirmId);
      }
    } finally {
      setIsLoadingBundle(false);
    }
  }, [roleScope, selectedOwnerFirmId, applyBundleSnapshot]);

  useEffect(() => {
    loadFromServer({ force: true });
  }, [loadFromServer]);

  useEffect(() => {
    // Another firm: its own settings are loaded and unsaved changes of the previous firm are dropped.
    const load = () => {
      dirtyRef.current = false;
      loadFromServer({ force: true });
    };
    // The server copy of this firm's settings arrived: unsaved changes stay.
    const refresh = (e) => {
      const ns = e?.detail?.ns;
      if (ns && ns !== '*' && ns !== 'print' && ns !== 'thermal') return;
      if (!dirtyRef.current) {
        const target = roleScope === 'OWNER' ? (selectedOwnerFirmId || null) : (roleScope === 'PLATFORM' ? null : getActiveFirmId());
        const scopeToFetch = roleScope === 'OWNER' && selectedOwnerFirmId ? 'FIRM' : roleScope;
        applyBundleSnapshot(getCachedPrintBundle(scopeToFetch, target), getActiveFirmId());
      }
    };
    window.addEventListener('taxzilla_settings_ns_updated', refresh);
    window.addEventListener('taxzilla_active_firm_changed', load);
    return () => {
      window.removeEventListener('taxzilla_settings_ns_updated', refresh);
      window.removeEventListener('taxzilla_active_firm_changed', load);
    };
  }, [loadFromServer, applyBundleSnapshot, roleScope, selectedOwnerFirmId]);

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

  const handleResetScopeToDefault = async () => {
    if (isResetting || isSaving) return;
    const confirmMsg =
      roleScope === 'PLATFORM'
        ? 'Reset Platform Default print settings? This will remove all Developer platform customizations and restore the original system defaults.'
        : roleScope === 'OWNER'
        ? selectedOwnerFirmId
          ? 'Reset this firm’s default print settings? This will remove firm-specific customizations and restore the inherited Owner / Developer default.'
          : 'Reset Owner Default print settings? This will remove your Owner customizations and restore the Developer platform default.'
        : 'Reset My Customization? This will remove only your personal print overrides and restore the inherited Firm / Owner default.';

    if (!window.confirm(confirmMsg)) return;

    setIsResetting(true);
    setErrors([]);
    try {
      const nextBundle = await resetPrintCustomization({
        roleScope,
        targetFirmId: selectedOwnerFirmId || null,
        firmId,
      });
      if (nextBundle) {
        applyBundleSnapshot(nextBundle, firmId);
      } else {
        await loadFromServer({ force: true });
      }
      if (roleScope === 'OWNER') {
        api.printSettings?.owner?.getFirms?.().then((list) => Array.isArray(list) && setOwnerFirms(list)).catch(() => {});
      }
      showNotification(
        roleScope === 'PLATFORM'
          ? 'Platform defaults restored to original system defaults.'
          : roleScope === 'OWNER'
          ? 'Firm defaults restored to inherited Developer defaults.'
          : 'Your personal customization was removed and the inherited template has been restored.'
      );
    } catch (err) {
      setErrors([err?.message || 'Could not reset print settings.']);
    } finally {
      setIsResetting(false);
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
      const inherited = serverBundle?.inheritedRegular || serverBundle?.inheritedThermal
        ? { regular: serverBundle.inheritedRegular, thermal: serverBundle.inheritedThermal }
        : null;
      const res = await savePrintConfigurationBulk(saved, draft, firmId, {
        roleScope,
        targetFirmId: selectedOwnerFirmId || null,
        inherited,
      });
      const updatedBundle = res?.serverRes?.bundle
        ? getCachedPrintBundle(effectiveScope, activeTargetFirmId) || serverBundle
        : getCachedPrintBundle(effectiveScope, activeTargetFirmId);
      if (updatedBundle?.regular) {
        applyBundleSnapshot(updatedBundle, firmId);
      } else {
        const snap = snapshotFromBundle(null, firmId);
        setSaved(snap);
        setDraft(snap);
      }
      if (roleScope === 'OWNER') {
        api.printSettings?.owner?.getFirms?.().then((list) => Array.isArray(list) && setOwnerFirms(list)).catch(() => {});
      }
      showNotification(
        roleScope === 'PLATFORM'
          ? 'Platform default print settings saved. New firms and accounts inherit these defaults.'
          : roleScope === 'OWNER'
          ? 'Firm default print settings saved. All authorized users in scope inherit them.'
          : 'Your personal print customization has been saved. Every preview, print, and PDF now uses it.'
      );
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

  const scopeMeta = useMemo(() => {
    if (roleScope === 'PLATFORM') {
      return {
        title: 'Platform Default (Developer)',
        subtitle: 'Initial defaults inherited by all Owners, new firms, and accounts.',
        resetLabel: 'Reset Platform Default',
        badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      };
    }
    if (roleScope === 'OWNER') {
      return {
        title: selectedOwnerFirmId ? 'Firm Default (Owner)' : 'Owner Default (All My Firms)',
        subtitle: selectedOwnerFirmId
          ? 'Customizes defaults for the selected firm only; inherits Developer & Owner defaults.'
          : 'Inherits Developer platform defaults; applies to all firms under your ownership.',
        resetLabel: 'Reset Firm Default',
        badgeClass: 'border-purple-200 bg-purple-50 text-[#753C8D]',
      };
    }
    return {
      title: 'My Print Customization',
      subtitle: 'Inherits Owner / Firm default. Your changes apply only to your account.',
      resetLabel: 'Reset My Customization',
      badgeClass: 'border-sky-200 bg-sky-50 text-sky-800',
    };
  }, [roleScope, selectedOwnerFirmId]);

  const activeSourceLabel = useMemo(() => {
    const src = serverBundle?.sources?.[configMode === 'GLOBAL' ? 'global' : selectedDocType] || serverBundle?.sources?.global;
    if (!src) return null;
    if (src === 'USER') return 'Source: Your Customization';
    if (src === 'FIRM') return 'Source: Firm Default';
    if (src === 'OWNER') return 'Source: Owner Default';
    if (src === 'PLATFORM') return 'Source: Developer Platform Default';
    return 'Source: System Default';
  }, [serverBundle, configMode, selectedDocType]);

  return (
    <div className="@container/print flex flex-col gap-4 text-slate-900">
      {/* ─── Role Scope & Inheritance Banner ─────────────────────────────── */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${scopeMeta.badgeClass}`}>
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{scopeMeta.title}</span>
          </span>
          {activeSourceLabel && (
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
              <Layers className="h-3 w-3" aria-hidden="true" />
              <span>{activeSourceLabel}</span>
            </span>
          )}
          <span className="text-xs text-slate-500">{scopeMeta.subtitle}</span>
          {isLoadingBundle && <span className="text-[11px] font-medium text-slate-400">Syncing…</span>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {roleScope === 'OWNER' && (
            <div className="flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <SettingsSelect
                aria-label="Target firm scope"
                value={selectedOwnerFirmId}
                onChange={(e) => {
                  if (isDirty && !window.confirm('Discard unsaved print changes and switch target firm?')) return;
                  dirtyRef.current = false;
                  setSelectedOwnerFirmId(e.target.value);
                }}
                className="max-w-[16rem]"
              >
                <option value="">Owner Default (All My Firms)</option>
                {ownerFirms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}{f.organizationName ? ` (${f.organizationName})` : ''}{f.hasFirmOverride ? ' • Customized' : ''}
                  </option>
                ))}
              </SettingsSelect>
            </div>
          )}

          <SettingsButton
            size="sm"
            variant="danger"
            icon={RotateCcw}
            onClick={handleResetScopeToDefault}
            disabled={isResetting || isSaving}
            title={scopeMeta.resetLabel}
          >
            {isResetting ? 'Resetting...' : scopeMeta.resetLabel}
          </SettingsButton>
        </div>
      </div>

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
              {activeSection === 'layout' && <DocumentLayoutSection config={currentEditingConfig} onChange={handleConfigChange} templatesList={templatesList} />}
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
          <div className="min-w-0 @4xl/print:h-[82vh] @4xl/print:max-h-[82vh]">
            <PrintDocumentPreview
              draft={draft.regular}
              selectedDocType={selectedDocType}
              onSelectDocType={setSelectedDocType}
              showNotification={showNotification}
              useSampleOnly={roleScope !== 'USER'}
            />
          </div>
        </div>
      )}
    </div>
  );
}
