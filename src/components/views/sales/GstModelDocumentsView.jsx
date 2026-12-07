import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  Columns as ColumnsIcon,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Layout,
  Palette,
  Printer,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  X
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import salesStorage from '../../../utils/salesStorage';
import useFirmFilter from '../../../hooks/useFirmFilter';
import { useFirmScopedRecords } from '../../../hooks/useFirmScopedCollection';
import useOtherFirmGuard from '../../../hooks/useOtherFirmGuard';
import FirmFilter, { FirmFilterStatus } from '../../common/FirmFilter';
import DocumentPages from '../../../documents/DocumentPages';
import { downloadDocumentPdf, loadDocument, printDocument, printDocuments } from '../../../documents/documentService';
import { loadDocConfig, resetDocConfig, saveDocConfig } from '../../../utils/gstDocumentConfig';
import {
  COLOR_FIELDS,
  deleteCustomThemePreset,
  DOC_TYPE_CONFIG,
  getDefaultColumnsForDocType,
  getDefaultThemeForDocType,
  getRecordsForDocType,
  getSavedThemePresets,
  PREDEFINED_PALETTES,
  saveCustomThemePreset,
} from '../../../utils/documentDataService';

/** salesStorage collections behind the seven GST model documents (firm-filtered record pickers). */
const GST_DOC_SOURCE_KEYS = ['invoices', 'estimates', 'proformas', 'paymentsIn', 'saleOrders', 'deliveryChallans', 'saleReturns'];

/** One document: the same pages Print and PDF produce, with the firm's saved print settings. */
function DocumentSection({ docKey, record, revision }) {
  const [state, setState] = useState({});

  useEffect(() => {
    if (!record) return undefined;
    let cancelled = false;
    loadDocument(record, docKey)
      .then((loaded) => !cancelled && setState({ record, loaded }))
      .catch((error) => !cancelled && setState({ record, error }));
    return () => {
      cancelled = true;
    };
  }, [record, docKey]);

  if (!record) return null;
  const ready = state.record === record;
  return (
    <section className="doc-model-item max-w-[1050px] mx-auto mb-4" id={`d-${docKey}`} aria-label={DOC_TYPE_CONFIG[docKey].tab}>
      {!ready && <p role="status" className="text-sm text-slate-500 p-6 text-center">Loading the document…</p>}
      {ready && state.error && <p role="alert" className="text-sm text-rose-700 p-6 text-center bg-white rounded-lg border border-slate-200">{state.error.message}</p>}
      {ready && state.loaded && <DocumentPages record={state.loaded} type={docKey} printer="regular" revision={revision} />}
    </section>
  );
}

// ─── Unified Customization Modal (Columns + 13 Theme Colors + Presets) ──────
function UnifiedCustomizationModal(props) {
  // Closed: render nothing. The body mounts fresh on open, so its hooks never change order.
  if (!props.isOpen) return null;
  return <UnifiedCustomizationModalBody {...props} />;
}

function UnifiedCustomizationModalBody({
  onClose,
  docType,
  docConfig,
  initialTab = 'columns',
  onSave,
  onReset,
  onApplyThemeToOther,
}) {
  const config = DOC_TYPE_CONFIG[docType] || {};
  const [activeTab, setActiveTab] = useState(initialTab); // 'columns' | 'theme'

  // Columns state
  const [columns, setColumns] = useState(() => {
    return docConfig?.columns || getDefaultColumnsForDocType(docType);
  });

  // Theme state (13 colors)
  const [theme, setTheme] = useState(() => {
    return docConfig?.theme || getDefaultThemeForDocType(docType);
  });

  const [customThemeName, setCustomThemeName] = useState('');
  const [targetApplyDocType, setTargetApplyDocType] = useState('all');
  const [savedPresets, setSavedPresets] = useState(() => getSavedThemePresets());
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setColumns(docConfig?.columns || getDefaultColumnsForDocType(docType));
    setTheme(docConfig?.theme || getDefaultThemeForDocType(docType));
  }, [docConfig, docType]);

  // Columns actions
  const handleToggleColumn = (key) => {
    setColumns((prev) =>
      prev.map((c) => (c.key === key ? { ...c, visible: !c.visible } : c))
    );
  };

  const handleMoveColumn = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= columns.length) return;
    const next = [...columns];
    const temp = next[index];
    next[index] = next[target];
    next[target] = temp;
    setColumns(next);
  };

  const handleColumnLabelChange = (key, val) => {
    setColumns((prev) =>
      prev.map((c) => (c.key === key ? { ...c, label: val } : c))
    );
  };

  const handleColumnWidthChange = (key, val) => {
    setColumns((prev) =>
      prev.map((c) => (c.key === key ? { ...c, width: val } : c))
    );
  };

  const handleColumnAlignChange = (key, val) => {
    setColumns((prev) =>
      prev.map((c) => (c.key === key ? { ...c, align: val } : c))
    );
  };

  // Color change handler
  const handleColorChange = (key, hex) => {
    setTheme((prev) => ({
      ...prev,
      [key]: hex,
    }));
  };

  // Predefined palette click
  const handleSelectPalette = (paletteKey) => {
    const p = PREDEFINED_PALETTES[paletteKey];
    if (p) {
      setTheme({ ...p });
    }
  };

  // Save custom theme preset
  const handleSaveCustomPreset = () => {
    const name = customThemeName.trim() || `Custom ${config.tab || docType} Theme`;
    const newPreset = {
      ...theme,
      id: `custom-${Date.now()}`,
      name,
    };
    const updated = saveCustomThemePreset(newPreset);
    setSavedPresets(updated);
    setCustomThemeName('');
  };

  const handleDeleteCustomPreset = (presetId) => {
    const updated = deleteCustomThemePreset(presetId);
    setSavedPresets(updated);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const updatedConfig = {
        ...(docConfig || {}),
        columns,
        theme,
      };
      await onSave(docType, updatedConfig);
      onClose();
    } catch {
      // Already reported; the window stays open with the changes.
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async () => {
    if (activeTab === 'columns') {
      setColumns(getDefaultColumnsForDocType(docType));
    } else {
      setTheme(getDefaultThemeForDocType(docType));
    }
  };

  const handleApplyToOther = async () => {
    if (onApplyThemeToOther) {
      await onApplyThemeToOther(theme, targetApplyDocType).catch(() => {});
    }
  };

  const visibleCount = columns.filter((c) => c.visible).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col border border-slate-200 overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#753C8D]/10 rounded-lg text-[#753C8D]">
              {activeTab === 'columns' ? <ColumnsIcon className="w-5 h-5" /> : <Palette className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800">
                Customization Studio — {config.tab || docType}
              </h3>
              <p className="text-xs text-slate-500">
                Independent configuration for this document type. Changes reflect immediately in live preview.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Tab switch buttons */}
            <div className="flex items-center bg-slate-200/80 p-0.5 rounded-lg text-xs font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('columns')}
                className={`px-3 py-1 rounded-md transition cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'columns'
                    ? 'bg-white text-slate-900 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ColumnsIcon className="w-3.5 h-3.5 text-[#753C8D]" />
                <span>Columns (24)</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('theme')}
                className={`px-3 py-1 rounded-md transition cursor-pointer flex items-center gap-1.5 ${
                  activeTab === 'theme'
                    ? 'bg-white text-slate-900 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Palette className="w-3.5 h-3.5 text-[#85C041]" />
                <span>Colors & Theme (13)</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-200 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'columns' ? (
            /* ─── Columns Customization Tab ─── */
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500 pb-1 border-b border-slate-100">
                <span className="font-semibold text-slate-700">
                  {visibleCount} of {columns.length} columns visible
                </span>
                <button
                  type="button"
                  onClick={handleReset}
                  className="text-[#753C8D] hover:underline flex items-center gap-1 font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Restore Default Columns
                </button>
              </div>

              <div className="space-y-2">
                {columns.map((col, idx) => (
                  <div
                    key={col.key}
                    className={`p-3 rounded-lg border flex flex-wrap sm:flex-nowrap items-center gap-3 transition ${
                      col.visible
                        ? 'bg-white border-slate-300 shadow-2xs'
                        : 'bg-slate-50/80 border-dashed border-slate-200 opacity-60'
                    }`}
                  >
                    {/* Reorder Buttons */}
                    <div className="flex flex-col gap-0.5">
                      <button
                        type="button"
                        onClick={() => handleMoveColumn(idx, -1)}
                        disabled={idx === 0}
                        className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveColumn(idx, 1)}
                        disabled={idx === columns.length - 1}
                        className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-20 cursor-pointer"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Show/Hide Toggle */}
                    <button
                      type="button"
                      onClick={() => handleToggleColumn(col.key)}
                      className={`p-1.5 rounded-lg border cursor-pointer transition ${
                        col.visible
                          ? 'bg-purple-50 text-[#753C8D] border-purple-200'
                          : 'bg-slate-100 text-slate-400 border-slate-200'
                      }`}
                      title={col.visible ? 'Hide column' : 'Show column'}
                    >
                      {col.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>

                    {/* Editable Label */}
                    <div className="flex-1 min-w-[140px]">
                      <label className="block text-[10px] font-bold text-slate-400 uppercase">
                        Column Header
                      </label>
                      <input
                        type="text"
                        value={col.label}
                        onChange={(e) => handleColumnLabelChange(col.key, e.target.value)}
                        className="w-full text-xs font-semibold text-slate-800 bg-transparent border-b border-slate-300 focus:border-[#753C8D] outline-none py-0.5"
                      />
                    </div>

                    {/* Width Picker */}
                    <div className="w-20">
                      <label className="block text-[10px] font-bold text-slate-400 uppercase">
                        Width
                      </label>
                      <input
                        type="text"
                        value={col.width || ''}
                        onChange={(e) => handleColumnWidthChange(col.key, e.target.value)}
                        placeholder="10%"
                        className="w-full text-xs text-slate-700 border border-slate-300 rounded px-1.5 py-0.5 focus:border-[#753C8D] outline-none"
                      />
                    </div>

                    {/* Alignment */}
                    <div className="w-24">
                      <label className="block text-[10px] font-bold text-slate-400 uppercase">
                        Align
                      </label>
                      <select
                        value={col.align || 'left'}
                        onChange={(e) => handleColumnAlignChange(col.key, e.target.value)}
                        className="w-full text-xs text-slate-700 border border-slate-300 rounded px-1.5 py-0.5 focus:border-[#753C8D] outline-none"
                      >
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* ─── Colors & Theme Customization Tab (13 Options) ─── */
            <div className="space-y-5">
              {/* Predefined Palettes Selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#753C8D]" />
                    Predefined Professional Palettes
                  </h4>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="text-xs text-[#753C8D] hover:underline flex items-center gap-1 font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore Default Palette
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                  {Object.entries(PREDEFINED_PALETTES).map(([pKey, pal]) => {
                    const isSelected = theme.primary === pal.primary && theme.tableHeaderBg === pal.tableHeaderBg;
                    return (
                      <button
                        key={pKey}
                        type="button"
                        onClick={() => handleSelectPalette(pKey)}
                        className={`p-2 rounded-lg border text-left transition cursor-pointer flex flex-col gap-1.5 ${
                          isSelected
                            ? 'border-[#753C8D] bg-purple-50/50 ring-2 ring-[#753C8D]/20 shadow-xs'
                            : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {/* Swatches pill */}
                        <div className="flex items-center gap-1 h-4 rounded overflow-hidden border border-slate-200">
                          <span className="flex-1 h-full" style={{ backgroundColor: pal.primary }}></span>
                          <span className="flex-1 h-full" style={{ backgroundColor: pal.tableHeaderBg }}></span>
                          <span className="flex-1 h-full" style={{ backgroundColor: pal.accent }}></span>
                        </div>
                        <div className="text-[11px] font-bold text-slate-800 truncate">
                          {pal.name}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 13 Individual Color Customizers */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Custom Colors (13 Document Elements)
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {COLOR_FIELDS.map((field) => {
                    const val = theme[field.key] || '#111111';
                    return (
                      <div
                        key={field.key}
                        className="p-2.5 rounded-lg border border-slate-200 bg-white hover:border-slate-300 transition flex items-center justify-between gap-2 shadow-2xs"
                      >
                        <div className="min-w-0 flex-1">
                          <label className="block text-xs font-bold text-slate-800 truncate" title={field.description}>
                            {field.label}
                          </label>
                          <span className="block text-[10px] text-slate-400 truncate">
                            {field.description}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {/* Native color picker box */}
                          <div className="relative w-7 h-7 rounded border border-slate-300 overflow-hidden cursor-pointer shadow-2xs">
                            <input
                              type="color"
                              value={val.startsWith('#') ? val : '#111111'}
                              onChange={(e) => handleColorChange(field.key, e.target.value)}
                              className="absolute -top-2 -left-2 w-12 h-12 cursor-pointer border-0"
                            />
                          </div>

                          {/* Hex text input */}
                          <input
                            type="text"
                            value={val}
                            onChange={(e) => handleColorChange(field.key, e.target.value)}
                            maxLength={7}
                            className="w-18 text-[11px] font-mono text-slate-800 border border-slate-300 rounded px-1.5 py-1 focus:border-[#753C8D] outline-none uppercase"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Theme Presets Management & Cross-Document Application */}
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Custom Theme Name (e.g. Modern Navy)"
                      value={customThemeName}
                      onChange={(e) => setCustomThemeName(e.target.value)}
                      className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800 outline-none focus:border-[#753C8D] w-56"
                    />
                    <button
                      type="button"
                      onClick={handleSaveCustomPreset}
                      className="text-xs font-bold px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg shadow-2xs transition cursor-pointer flex items-center gap-1"
                    >
                      <Save className="w-3.5 h-3.5 text-[#753C8D]" />
                      <span>Save as Theme Preset</span>
                    </button>
                  </div>

                  {/* Apply theme to another document type */}
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 font-medium">Apply theme to:</span>
                    <select
                      value={targetApplyDocType}
                      onChange={(e) => setTargetApplyDocType(e.target.value)}
                      className="text-xs border border-slate-300 rounded-lg px-2 py-1.5 bg-white text-slate-700 outline-none"
                    >
                      <option value="all">All 7 Documents</option>
                      {Object.keys(DOC_TYPE_CONFIG).filter(k => k !== docType).map((k) => (
                        <option key={k} value={k}>
                          {DOC_TYPE_CONFIG[k].tab}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleApplyToOther}
                      className="text-xs font-bold px-2.5 py-1.5 bg-[#753C8D]/10 hover:bg-[#753C8D]/20 text-[#753C8D] rounded-lg transition cursor-pointer flex items-center gap-1"
                      title="Apply this color theme to other documents"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Apply</span>
                    </button>
                  </div>
                </div>

                {/* Saved User Theme Presets */}
                {savedPresets.length > 0 && (
                  <div className="pt-2 border-t border-slate-200">
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                      Your Saved Custom Presets
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {savedPresets.map((sp) => (
                        <div
                          key={sp.id}
                          className="inline-flex items-center gap-1.5 bg-white border border-slate-200 rounded-full px-2.5 py-1 text-xs"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full inline-block"
                            style={{ backgroundColor: sp.primary }}
                          ></span>
                          <button
                            type="button"
                            onClick={() => setTheme({ ...sp })}
                            className="font-medium text-slate-700 hover:text-[#753C8D] cursor-pointer"
                          >
                            {sp.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomPreset(sp.id)}
                            className="text-slate-400 hover:text-rose-500 ml-1 cursor-pointer"
                            title="Delete custom preset"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            Changes are saved to your account and persistent across sessions.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-bold text-slate-600 hover:text-slate-800 rounded-lg border border-slate-300 hover:bg-slate-100 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="px-4 py-1.5 text-xs font-bold text-white bg-[#753C8D] hover:bg-[#602F75] rounded-lg shadow-xs transition flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save Configuration'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Record Selector Dropdown ───────────────────────────────────────────────
function RecordSelector({ records, selectedId, onChange, label }) {
  if (!records || records.length === 0) return null;

  return (
    <div className="inline-flex items-center gap-1.5 text-xs">
      <span className="text-slate-400 font-semibold select-none">{label}:</span>
      <div className="relative">
        <select
          value={selectedId || ''}
          onChange={(e) => onChange(e.target.value)}
          className="appearance-none bg-white border border-slate-300 rounded-lg px-2.5 py-1 pr-6 text-xs font-medium text-slate-700 cursor-pointer hover:border-slate-400 focus:outline-none focus:ring-1 focus:ring-[#753C8D] focus:border-[#753C8D]"
        >
          {records.map((r, idx) => {
            const docNo = r.docNo || r.invoiceNo || r.invoiceNum || r.estimateNo || r.orderNo || r.challanNo || r.refNo || `Record ${idx + 1}`;
            const party = r.partyName || r.party || r.customerName || 'No party';
            const total = Number(r.total || r.grandTotal || 0);
            return (
              <option key={r.id || idx} value={r.id || idx}>
                {docNo} — {party} — ₹{total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </option>
            );
          })}
        </select>
        <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
      </div>
    </div>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────────
export default function GstModelDocumentsView() {
  const navigate = useNavigate();
  const [selectedFilter, setSelectedFilter] = useState('all');
  const [selectedRecords, setSelectedRecords] = useState({});
  const [docConfigs, setDocConfigs] = useState({});
  const [customizingDocType, setCustomizingDocType] = useState(null);
  const [customizingTab, setCustomizingTab] = useState('columns'); // 'columns' | 'theme'
  const [revision, setRevision] = useState(0); // changes with the print settings or the firm

  // Firm filter (shared by the Sales pages): which firm's documents the record pickers offer. The active firm (default)
  // reads salesStorage; All Firms / another firm loads that scope from the server. Previews always use the active
  // firm's letterhead and print settings, so a record of another firm is previewed after switching to that firm.
  const firmFilter = useFirmFilter('sales');
  const scopedDocs = useFirmScopedRecords(firmFilter.scope, GST_DOC_SOURCE_KEYS);
  const { guard: guardFirm, dialog: firmSwitchDialog, isOtherFirmRow } = useOtherFirmGuard();

  // Load records for each document type (with model fallback)
  const allRecords = useMemo(() => {
    const scopedRows = (key) => scopedDocs.records.filter((r) => r.sourceKey === key);
    const source = firmFilter.scope
      ? {
          getSaleInvoices: () => scopedRows('invoices'),
          getEstimates: () => scopedRows('estimates'),
          getProformas: () => scopedRows('proformas'),
          getPaymentsIn: () => scopedRows('paymentsIn'),
          getSaleOrders: () => scopedRows('saleOrders'),
          getDeliveryChallans: () => scopedRows('deliveryChallans'),
          getSaleReturns: () => scopedRows('saleReturns'),
        }
      : salesStorage;
    const result = {};
    Object.keys(DOC_TYPE_CONFIG).forEach((key) => {
      const rows = getRecordsForDocType(key, source);
      // Prefer the active firm's documents first, so the default preview matches the letterhead shown.
      result[key] = firmFilter.scope ? [...rows].sort((a, b) => Number(isOtherFirmRow(a)) - Number(isOtherFirmRow(b))) : rows;
    });
    return result;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, firmFilter.scope, scopedDocs.records]);

  // Settings saved anywhere (or another firm) are shown at once.
  useEffect(() => {
    const bump = () => setRevision((r) => r + 1);
    const events = ['taxzilla_print_config_changed', 'taxzilla_settings_ns_updated', 'taxzilla_active_firm_changed'];
    events.forEach((e) => window.addEventListener(e, bump));
    return () => events.forEach((e) => window.removeEventListener(e, bump));
  }, []);

  // Columns & colours of each document type
  useEffect(() => {
    let isMounted = true;
    Promise.all(Object.keys(DOC_TYPE_CONFIG).map(async (key) => [key, await loadDocConfig(key)]))
      .then((entries) => isMounted && setDocConfigs(Object.fromEntries(entries)));
    return () => { isMounted = false; };
  }, [revision]);

  // Initialize selected records to first record of each type
  useEffect(() => {
    const initial = {};
    Object.keys(allRecords).forEach((key) => {
      const records = allRecords[key];
      if (records.length > 0 && !selectedRecords[key]) {
        initial[key] = records[0].id || 0;
      }
    });
    if (Object.keys(initial).length > 0) {
      setSelectedRecords((prev) => ({ ...prev, ...initial }));
    }
  }, [allRecords]);

  const handleRecordChange = useCallback((docType, id) => {
    const record = (allRecords[docType] || []).find((r) => String(r.id) === String(id));
    guardFirm(record, () => setSelectedRecords((prev) => ({ ...prev, [docType]: id })));
  }, [allRecords, guardFirm]);

  const getSelectedRecord = useCallback((docType) => {
    const records = allRecords[docType] || [];
    if (records.length === 0) return null;
    const selectedId = selectedRecords[docType];
    if (selectedId != null) {
      const found = records.find((r) => (r.id || 0) === selectedId || String(r.id) === String(selectedId));
      if (found) return found;
    }
    return records[0];
  }, [allRecords, selectedRecords]);

  const runSave = useCallback(async (action) => {
    try {
      await action();
    } catch (err) {
      alert(err?.message || 'The settings could not be saved.');
      throw err;
    }
  }, []);

  const handleSaveConfig = useCallback((docType, newConfig) => runSave(() => saveDocConfig(docType, newConfig)), [runSave]);

  const handleResetConfig = useCallback((docType) => runSave(() => resetDocConfig(docType)), [runSave]);

  const handleApplyThemeToOther = useCallback((theme, target) => runSave(async () => {
    const keys = target === 'all' ? Object.keys(DOC_TYPE_CONFIG) : [target].filter((k) => DOC_TYPE_CONFIG[k]);
    for (const k of keys) await saveDocConfig(k, { theme });
  }), [runSave]);

  const entryOf = (k) => ({ record: getSelectedRecord(k), type: k });

  const handlePrintAll = () => printDocuments(Object.keys(DOC_TYPE_CONFIG).map(entryOf).filter((e) => e.record), 'sale', { printer: 'regular' });

  const handlePrintSingle = (k) => {
    const { record } = entryOf(k);
    if (record) printDocument(record, k, { printer: 'regular', direct: true });
  };

  const handleDownloadPdf = (k) => {
    const { record } = entryOf(k);
    if (record) downloadDocumentPdf(record, k);
  };

  const visibleDocKeys = useMemo(() => {
    if (selectedFilter === 'all') return Object.keys(DOC_TYPE_CONFIG);
    return [selectedFilter];
  }, [selectedFilter]);

  const activeDocTypeForCustomization = selectedFilter === 'all' ? 'sale' : selectedFilter;
  const currentTheme = docConfigs[activeDocTypeForCustomization]?.theme || getDefaultThemeForDocType(activeDocTypeForCustomization);

  return (
    <div className="gst-model-documents-root min-h-screen bg-[#f3f3f1] text-[#111] font-sans">
      {/* ─── Sticky Action Bar ─── */}
      <header className="bar sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-300 px-4 py-3 shadow-xs">
        <div className="max-w-[1920px] w-full mx-auto flex flex-col gap-2.5">
          {/* Top Row: Back button & Direct PDF print buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/sale-invoices')}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition cursor-pointer"
                title="Return to Sales Invoices"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Sales Invoices</span>
              </button>
              <span className="text-slate-300">|</span>
              <span className="text-xs font-black uppercase tracking-wider text-[#753C8D] flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-[#85C041]" />
                GST Model Documents (Sales Section)
              </span>
            </div>

            {/* Print Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePrintAll}
                className="text-xs font-bold px-3 py-1.5 bg-[#111] hover:bg-black text-white rounded-md border border-[#111] shadow-2xs transition cursor-pointer flex items-center gap-1.5"
                title="Print all 7 documents"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>All 7 documents</span>
              </button>

              {Object.keys(DOC_TYPE_CONFIG).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => handleDownloadPdf(k)}
                  className="text-xs font-semibold px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 rounded-md border border-slate-300 shadow-2xs transition cursor-pointer flex items-center gap-1"
                  title={`Download ${DOC_TYPE_CONFIG[k].tab} PDF`}
                >
                  <span>{DOC_TYPE_CONFIG[k].tab} PDF</span>
                </button>
              ))}
            </div>
          </div>

          {/* Sub Row 1: Document Viewer Filter Tabs & Customization Controls */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto pt-1 border-t border-slate-100 text-xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              {firmSwitchDialog}
              <FirmFilterStatus loading={firmFilter.scope ? scopedDocs.loading : false} error={firmFilter.scope ? scopedDocs.error : null} />
              <span className="text-slate-400 font-semibold mr-1 ml-1 select-none">View:</span>
              <button
                type="button"
                onClick={() => setSelectedFilter('all')}
                className={`px-3 py-1 rounded-full font-bold transition cursor-pointer whitespace-nowrap ${
                  selectedFilter === 'all'
                    ? 'bg-[#753C8D] text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All 7 Documents
              </button>
              {Object.keys(DOC_TYPE_CONFIG).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSelectedFilter(k)}
                  className={`px-3 py-1 rounded-full font-medium transition cursor-pointer whitespace-nowrap ${
                    selectedFilter === k
                      ? 'bg-[#753C8D] text-white font-bold shadow-2xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {DOC_TYPE_CONFIG[k].tab}
                </button>
              ))}
            </div>

            {/* Layout & Customization Controls */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setCustomizingDocType(activeDocTypeForCustomization);
                  setCustomizingTab('columns');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold text-[#753C8D] bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg transition cursor-pointer"
                title="Customize table columns for this document type"
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Customize Columns</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setCustomizingDocType(activeDocTypeForCustomization);
                  setCustomizingTab('theme');
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition cursor-pointer"
                title="Customize colors and theme for this document type"
              >
                <span
                  className="w-3 h-3 rounded-full inline-block border border-slate-300 shrink-0 shadow-2xs"
                  style={{ backgroundColor: currentTheme.primary }}
                ></span>
                <Palette className="w-3.5 h-3.5 text-[#753C8D]" />
                <span>Colors & Theme</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/settings?tab=print')}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition cursor-pointer"
                title="Paper size, orientation and all other print settings"
              >
                <Layout className="w-3.5 h-3.5 text-slate-400" />
                <span>Print Settings</span>
              </button>
            </div>
          </div>

          {/* Sub Row 2: Record Selector for Active Document Type */}
          {selectedFilter !== 'all' && (allRecords[selectedFilter] || []).length > 0 && (
            <div className="flex items-center justify-between gap-3 pt-1 border-t border-slate-100">
              <RecordSelector
                records={allRecords[selectedFilter]}
                selectedId={selectedRecords[selectedFilter]}
                onChange={(id) => handleRecordChange(selectedFilter, id)}
                label={`Select ${DOC_TYPE_CONFIG[selectedFilter]?.tab || 'Record'}`}
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintSingle(selectedFilter)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 px-2.5 py-1 rounded-md transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(selectedFilter)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 px-2.5 py-1 rounded-md transition cursor-pointer"
                  title="Download PDF"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* ─── Documents Container ─── */}
      <main id="docs" className="p-3 sm:p-4 md:p-6 max-w-[1920px] w-full mx-auto">
        {visibleDocKeys.map((k) => {
          const record = getSelectedRecord(k);
          return (
            <DocumentSection key={`${k}-${record?.id || 0}`} docKey={k} record={record} revision={revision} />
          );
        })}
      </main>

      {/* ─── Unified Columns & 13 Color Theme Customization Modal ─── */}
      <UnifiedCustomizationModal
        isOpen={Boolean(customizingDocType)}
        onClose={() => setCustomizingDocType(null)}
        docType={customizingDocType}
        docConfig={docConfigs[customizingDocType]}
        initialTab={customizingTab}
        onSave={handleSaveConfig}
        onReset={handleResetConfig}
        onApplyThemeToOther={handleApplyThemeToOther}
      />
    </div>
  );
}
