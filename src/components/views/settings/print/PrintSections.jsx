import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Check as CheckIcon,
  RotateCcw,
} from 'lucide-react';
import React from 'react';
import { defaultTemplatesList, templateImagesMap } from '../../../../assets/Templates';
import { COLOR_FIELDS, PREDEFINED_PALETTES } from '../../../../utils/documentDataService';
import { formatGstinInput, formatPhoneInput, getPhoneMaxLength, GSTIN_MAX_LENGTH } from '../../../../utils/validationUtils';

const INPUT = 'w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none';

/** Checkbox bound to one print setting that is on until it is switched off. */
function Check({ config, onChange, name, label }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <input
        type="checkbox"
        checked={config[name] !== false}
        onChange={(e) => onChange(name, e.target.checked)}
        className="w-4 h-4 rounded text-theme-purple cursor-pointer"
      />
      <span className="font-semibold text-slate-800">{label}</span>
    </label>
  );
}

/** Text box bound to one print setting. */
function TextField({ config, onChange, name, label, placeholder, rows, maxLength = 500 }) {
  const props = { value: config[name] || '', placeholder, maxLength, 'aria-label': label, className: INPUT, onChange: (e) => onChange(name, e.target.value) };
  return (
    <div>
      <label className="font-semibold text-slate-700 block mb-1">{label}</label>
      {rows ? <textarea rows={rows} {...props} /> : <input type="text" {...props} />}
    </div>
  );
}

/** Number box bound to one print setting. */
function NumberField({ config, onChange, name, label, fallback = 0, min = 0, max, step = 1 }) {
  return (
    <div>
      <label className="font-semibold text-slate-700 block mb-1">{label}</label>
      <input
        type="number"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={config[name] ?? fallback}
        onChange={(e) => onChange(name, e.target.value === '' ? '' : Number(e.target.value))}
        className={INPUT}
      />
    </div>
  );
}

function SelectField({ config, onChange, name, label, fallback, options }) {
  return (
    <div>
      <label className="font-semibold text-slate-700 block mb-1">{label}</label>
      <select aria-label={label} value={config[name] ?? fallback} onChange={(e) => onChange(name, e.target.value)} className={INPUT}>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </div>
  );
}

// ─── 1. General Print Settings Section ──────────────────────────────────────
export function GeneralPrintSection({ config, onChange }) {
  return (
    <div className="space-y-4">
      <div className="border-b border-slate-200 pb-2">
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Default Document Formats & Standards</h4>
        <p className="text-[11px] text-slate-500">Configure global document defaults applied across all printable vouchers</p>
      </div>

      <div className="grid grid-cols-1 @xs/editor:grid-cols-2 gap-4 text-xs">
        <div>
          <label className="font-semibold text-slate-700 block mb-1">Default Page Size</label>
          <select
            value={config.paperSize || 'A4'}
            onChange={(e) => onChange('paperSize', e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
          >
            <option value="A4">A4 (210 x 297 mm)</option>
            <option value="A5">A5 (148 x 210 mm)</option>
            <option value="Letter">US Letter</option>
            <option value="Legal">US Legal</option>
            <option value="Custom">Custom size</option>
          </select>
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Default Orientation</label>
          <select
            value={config.orientation || 'Portrait'}
            onChange={(e) => onChange('orientation', e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
          >
            <option value="Portrait">Portrait</option>
            <option value="Landscape">Landscape</option>
          </select>
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Currency Format</label>
          <select
            value={config.currency || '₹ INR'}
            onChange={(e) => onChange('currency', e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
          >
            <option value="₹ INR">₹ INR (Indian Rupee)</option>
            <option value="$ USD">$ USD (US Dollar)</option>
            <option value="€ EUR">€ EUR (Euro)</option>
            <option value="£ GBP">£ GBP (British Pound)</option>
            <option value="AED">AED (UAE Dirham)</option>
          </select>
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Date Format</label>
          <select
            value={config.dateFormat || 'DD-MM-YYYY'}
            onChange={(e) => onChange('dateFormat', e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
          >
            <option value="DD-MM-YYYY">DD-MM-YYYY (e.g. 20-11-2026)</option>
            <option value="YYYY-MM-DD">YYYY-MM-DD (e.g. 2026-11-20)</option>
            <option value="DD/MM/YYYY">DD/MM/YYYY (e.g. 20/11/2026)</option>
            <option value="MM/DD/YYYY">MM/DD/YYYY (e.g. 11/20/2026)</option>
          </select>
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Numbering System</label>
          <select
            value={config.numberFormat || 'Indian'}
            onChange={(e) => onChange('numberFormat', e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
          >
            <option value="Indian">Indian (Lakhs & Crores - 1,00,000)</option>
            <option value="Western">Western (Thousands & Millions - 100,000)</option>
          </select>
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Decimal Precision</label>
          <select
            value={config.decimalPrecision ?? 2}
            onChange={(e) => onChange('decimalPrecision', Number(e.target.value))}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
          >
            <option value={0}>0 (No decimals: ₹ 1,000)</option>
            <option value={2}>2 (Standard: ₹ 1,000.00)</option>
            <option value={3}>3 (Precision: ₹ 1,000.000)</option>
          </select>
        </div>
      </div>
    </div>
  );
}

// ─── 2. Page Setup Section ──────────────────────────────────────────────────
export function PageSetupSection({ config, onChange }) {
  return (
    <div className="space-y-4">
      <div className="border-b border-slate-200 pb-2">
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Page Margins & Print Geometry</h4>
        <p className="text-[11px] text-slate-500">Fine-tune print margins, headers, and footer page numbering</p>
      </div>

      <div className="grid grid-cols-1 @xs/editor:grid-cols-2 gap-4 text-xs">
        <div>
          <label className="font-semibold text-slate-700 block mb-1">Paper Size</label>
          <select
            value={config.paperSize || 'A4'}
            onChange={(e) => onChange('paperSize', e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-bold outline-none"
          >
            <option value="A4">A4</option>
            <option value="A5">A5</option>
            <option value="Letter">Letter</option>
            <option value="Legal">Legal</option>
            <option value="Custom">Custom size</option>
          </select>
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Orientation</label>
          <select
            value={config.orientation || 'Portrait'}
            onChange={(e) => onChange('orientation', e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-bold outline-none"
          >
            <option value="Portrait">Portrait</option>
            <option value="Landscape">Landscape</option>
          </select>
        </div>
      </div>

      {config.paperSize === 'Custom' && (
        <div className="grid grid-cols-1 @xs/editor:grid-cols-2 gap-4 text-xs">
          <NumberField config={config} onChange={onChange} name="customWidth" label="Paper width (mm)" fallback={210} min={50} max={600} />
          <NumberField config={config} onChange={onChange} name="customHeight" label="Paper height (mm)" fallback={297} min={50} max={900} />
        </div>
      )}

      <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/50 space-y-3">
        <span className="text-xs font-bold text-slate-700 block">Margins (in mm)</span>
        <div className="grid grid-cols-2 @sm/editor:grid-cols-4 gap-2 text-xs">
          <div>
            <label className="text-[10px] text-slate-500 font-semibold block">Top Margin</label>
            <input
              type="number"
              value={config.topMargin ?? 10}
              onChange={(e) => onChange('topMargin', Number(e.target.value))}
              className="w-full border border-slate-300 rounded px-2 py-1 text-center font-bold bg-white"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-500 font-semibold block">Bottom Margin</label>
            <input
              type="number"
              value={config.bottomMargin ?? 10}
              onChange={(e) => onChange('bottomMargin', Number(e.target.value))}
              className="w-full border border-slate-300 rounded px-2 py-1 text-center font-bold bg-white"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-500 font-semibold block">Left Margin</label>
            <input
              type="number"
              value={config.leftMargin ?? 10}
              onChange={(e) => onChange('leftMargin', Number(e.target.value))}
              className="w-full border border-slate-300 rounded px-2 py-1 text-center font-bold bg-white"
            />
          </div>
          <div>
            <label className="text-[10px] text-slate-500 font-semibold block">Right Margin</label>
            <input
              type="number"
              value={config.rightMargin ?? 10}
              onChange={(e) => onChange('rightMargin', Number(e.target.value))}
              className="w-full border border-slate-300 rounded px-2 py-1 text-center font-bold bg-white"
            />
          </div>
        </div>
      </div>

      <div className="space-y-2 text-xs text-slate-700 pt-1">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.showPageNumber !== false}
            onChange={(e) => onChange('showPageNumber', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Print page numbers (Page 1)</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.showTotalPages !== false}
            onChange={(e) => onChange('showTotalPages', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Print total page count (Page 1 of 2)</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.repeatTableHeaders !== false}
            onChange={(e) => onChange('repeatTableHeaders', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Repeat table headers on subsequent pages</span>
        </label>
      </div>
    </div>
  );
}

// ─── 3. Document Layout Section ─────────────────────────────────────────────
export function DocumentLayoutSection({ config, onChange, templatesList = defaultTemplatesList }) {
  const selectedTemplate = config.activeTemplate || 'tally';

  return (
    <div className="space-y-4">
      <div className="border-b border-slate-200 pb-2">
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Template Style &amp; Document Structure</h4>
        <p className="text-[11px] text-slate-500">Choose your invoice layout template and arrange header, party info, and footer</p>
      </div>

      {/* Template Selector */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-bold text-slate-700">Document Template</label>
          <span className="text-[11px] font-semibold text-theme-purple">
            {templatesList.find((t) => t.id === selectedTemplate)?.name || selectedTemplate}
          </span>
        </div>
        <div className="grid grid-cols-2 @sm/editor:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
          {templatesList.map((tmpl) => {
            const isSelected = selectedTemplate === tmpl.id;
            const img = tmpl.image || templateImagesMap[tmpl.id] || templateImagesMap.template1;
            return (
              <button
                key={tmpl.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onChange('activeTemplate', tmpl.id)}
                className={`p-2 border rounded-lg cursor-pointer text-left transition bg-white relative ${
                  isSelected
                    ? 'border-theme-purple ring-2 ring-theme-purple/20 shadow-xs bg-brand-purple-bg/40'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="w-full h-16 bg-slate-100 rounded border border-slate-200 overflow-hidden mb-1.5 flex items-center justify-center relative">
                  <img src={img} alt={tmpl.name} className="w-full h-full object-cover object-top" />
                  {isSelected && (
                    <span className="absolute top-1 right-1 bg-emerald-500 text-white rounded-full p-0.5 shadow-xs">
                      <CheckIcon className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-bold text-slate-800 block truncate">{tmpl.name}</span>
                {tmpl.subtitle && <span className="text-[10px] text-slate-500 block truncate">{tmpl.subtitle}</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 @xs/editor:grid-cols-2 gap-4 text-xs">
        <div>
          <label className="font-semibold text-slate-700 block mb-1">Company Logo Position</label>
          <select
            value={config.logoPosition || 'left'}
            onChange={(e) => onChange('logoPosition', e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
          >
            <option value="left">Left Aligned</option>
            <option value="center">Centered</option>
            <option value="right">Right Aligned</option>
          </select>
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Billing & Shipping Layout</label>
          <select
            value={config.billingShippingLayout || 'side-by-side'}
            onChange={(e) => onChange('billingShippingLayout', e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
          >
            <option value="side-by-side">Side by Side (2 columns)</option>
            <option value="stacked">Stacked Vertically</option>
            <option value="billing-only">Show Billing Only</option>
          </select>
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Document Title Alignment</label>
          <select
            value={config.titleAlignment || 'right'}
            onChange={(e) => onChange('titleAlignment', e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
          >
            <option value="right">Right Aligned</option>
            <option value="center">Centered</option>
            <option value="left">Left Aligned</option>
          </select>
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Section Spacing</label>
          <select
            value={config.sectionSpacing ?? 12}
            onChange={(e) => onChange('sectionSpacing', Number(e.target.value))}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
          >
            <option value={8}>Compact (8px)</option>
            <option value={12}>Standard (12px)</option>
            <option value={18}>Spacious (18px)</option>
          </select>
        </div>
      </div>
    </div>
  );
}

// ─── 4. Column Customization Section ────────────────────────────────────────
export function ColumnCustomizationSection({ config, onChange, onRestoreDefaults }) {
  const columns = config.columns || [];

  const handleToggleColumn = (index) => {
    const next = [...columns];
    next[index] = { ...next[index], visible: !next[index].visible };
    onChange('columns', next);
  };

  const handleLabelChange = (index, val) => {
    const next = [...columns];
    next[index] = { ...next[index], label: val };
    onChange('columns', next);
  };

  const handleWidthChange = (index, val) => {
    const next = [...columns];
    next[index] = { ...next[index], width: val === '' ? '' : `${Math.min(60, Math.max(1, Number(val) || 1))}%` };
    onChange('columns', next);
  };

  const handleAlignChange = (index, align) => {
    const next = [...columns];
    next[index] = { ...next[index], align };
    onChange('columns', next);
  };

  const handleMove = (index, dir) => {
    const target = index + dir;
    if (target < 0 || target >= columns.length) return;
    const next = [...columns];
    const temp = next[index];
    next[index] = next[target];
    next[target] = temp;
    onChange('columns', next);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
        <div>
          <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Product Table Column Customization</h4>
          <p className="text-[11px] text-slate-500">Show, reorder, rename and resize item table columns</p>
        </div>
        {onRestoreDefaults && (
          <button
            type="button"
            onClick={onRestoreDefaults}
            className="flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:text-rose-700 bg-rose-50 px-2 py-1 rounded border border-rose-200 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Restore Defaults</span>
          </button>
        )}
      </div>

      <div className="border border-slate-200 rounded-lg overflow-hidden max-h-[55vh] overflow-y-auto">
        <table className="w-full text-xs">
          <thead className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200 sticky top-0">
            <tr>
              <th className="p-2 text-center w-12">Show</th>
              <th className="p-2 text-left">Column Label</th>
              <th className="p-2 text-center w-20">Width %</th>
              <th className="p-2 text-center w-24">Align</th>
              <th className="p-2 text-center w-20">Reorder</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {columns.map((col, idx) => (
              <tr key={col.key} className={col.visible !== false ? 'bg-white' : 'bg-slate-50/60 opacity-60'}>
                <td className="p-2 text-center">
                  <input
                    type="checkbox"
                    checked={col.visible !== false}
                    onChange={() => handleToggleColumn(idx)}
                    className="w-4 h-4 rounded text-theme-purple cursor-pointer"
                  />
                </td>
                <td className="p-2">
                  <input
                    type="text"
                    value={col.label}
                    onChange={(e) => handleLabelChange(idx, e.target.value)}
                    className="w-full border border-slate-200 rounded px-2 py-1 text-xs font-semibold text-slate-800 bg-white"
                  />
                </td>
                <td className="p-2 text-center">
                  <input
                    type="number"
                    min={1}
                    max={60}
                    aria-label={`Width of ${col.label}`}
                    value={parseFloat(col.width) || ''}
                    onChange={(e) => handleWidthChange(idx, e.target.value)}
                    className="w-14 border border-slate-200 rounded px-1 py-1 text-xs text-center bg-white"
                  />
                </td>
                <td className="p-2 text-center">
                  <div className="inline-flex rounded border border-slate-200 bg-white">
                    <button
                      type="button"
                      onClick={() => handleAlignChange(idx, 'left')}
                      className={`p-1 ${col.align === 'left' ? 'bg-sky-100 text-theme-purple font-bold' : 'text-slate-400'}`}
                      title="Left Align"
                    >
                      <AlignLeft className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAlignChange(idx, 'center')}
                      className={`p-1 ${col.align === 'center' ? 'bg-sky-100 text-theme-purple font-bold' : 'text-slate-400'}`}
                      title="Center Align"
                    >
                      <AlignCenter className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAlignChange(idx, 'right')}
                      className={`p-1 ${col.align === 'right' ? 'bg-sky-100 text-theme-purple font-bold' : 'text-slate-400'}`}
                      title="Right Align"
                    >
                      <AlignRight className="w-3 h-3" />
                    </button>
                  </div>
                </td>
                <td className="p-2 text-center">
                  <div className="inline-flex gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMove(idx, -1)}
                      className="p-1 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                      title="Move Up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === columns.length - 1}
                      onClick={() => handleMove(idx, 1)}
                      className="p-1 rounded hover:bg-slate-200 text-slate-600 disabled:opacity-30 cursor-pointer"
                      title="Move Down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── 5. Color & Theme Section ───────────────────────────────────────────────
export function ColorThemeSection({ config, onChange }) {
  const currentTheme = config.theme || PREDEFINED_PALETTES.default;

  const handleColorChange = (key, val) => {
    onChange('theme', {
      ...currentTheme,
      [key]: val,
    });
  };

  const handleApplyPalette = (palette) => {
    onChange('theme', {
      ...palette,
    });
  };

  return (
    <div className="space-y-4">
      <div className="border-b border-slate-200 pb-2">
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Dynamic 13-Color Document Theme Studio</h4>
        <p className="text-[11px] text-slate-500">Pick predefined brand palettes or customize all 13 color accents</p>
      </div>

      {/* Predefined Palettes Selector */}
      <div>
        <label className="text-xs font-bold text-slate-700 block mb-2">Predefined Professional Palettes</label>
        <div className="grid grid-cols-2 @sm/editor:grid-cols-3 gap-2">
          {Object.values(PREDEFINED_PALETTES).map((p) => {
            const isSelected = currentTheme.primary?.toLowerCase() === p.primary?.toLowerCase();
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => handleApplyPalette(p)}
                className={`p-2 rounded-lg border text-left cursor-pointer transition ${
                  isSelected ? 'border-sky-500 ring-2 ring-sky-200 bg-sky-50/20' : 'border-slate-200 hover:border-slate-300 bg-white'
                }`}
              >
                <div className="flex items-center gap-1.5 mb-1">
                  <span className="w-4 h-4 rounded-full border border-slate-300" style={{ backgroundColor: p.primary }}></span>
                  <span className="w-4 h-4 rounded-full border border-slate-300" style={{ backgroundColor: p.secondary }}></span>
                  <span className="w-4 h-4 rounded-full border border-slate-300" style={{ backgroundColor: p.tableHeaderBg }}></span>
                </div>
                <span className="text-[11px] font-bold text-slate-800 block truncate">{p.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 13 Color Fields Grid */}
      <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/40 space-y-3">
        <span className="text-xs font-bold text-slate-700 block">All 13 Customizable Color Values</span>
        <div className="grid grid-cols-1 @xs/editor:grid-cols-2 gap-3 text-xs max-h-[42vh] overflow-y-auto pr-1">
          {COLOR_FIELDS.map((field) => {
            const val = currentTheme[field.key] || '#000000';
            return (
              <div key={field.key} className="bg-white p-2 rounded border border-slate-200 flex items-center justify-between gap-2">
                <div className="overflow-hidden">
                  <span className="font-semibold text-slate-800 block text-[11px] truncate" title={field.label}>
                    {field.label}
                  </span>
                  <span className="text-[9px] text-slate-400 block truncate">{field.description}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="color"
                    value={val}
                    onChange={(e) => handleColorChange(field.key, e.target.value)}
                    className="w-6 h-6 rounded border border-slate-300 cursor-pointer p-0"
                  />
                  <input
                    type="text"
                    value={val}
                    onChange={(e) => handleColorChange(field.key, e.target.value)}
                    className="w-16 border border-slate-300 rounded px-1.5 py-0.5 text-[10px] font-mono uppercase font-bold text-slate-700"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── 6. Header & Footer Section ─────────────────────────────────────────────
export function HeaderFooterSection({ config, onChange, isGlobal = false }) {
  return (
    <div className="space-y-4">
      <div className="border-b border-slate-200 pb-2">
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Company Identity, Header & Footer</h4>
        <p className="text-[11px] text-slate-500">Configure business information, GSTIN, and custom document titles</p>
      </div>

      <div className="space-y-3 text-xs">
        <div className="grid grid-cols-1 @xs/editor:grid-cols-2 gap-2">
          <Check config={config} onChange={onChange} name="printHeader" label="Print header (company block)" />
          <Check config={config} onChange={onChange} name="printFooter" label="Print footer" />
          <Check config={config} onChange={onChange} name="printCompanyLogo" label="Print company logo" />
          <Check config={config} onChange={onChange} name="printPan" label="Print PAN" />
        </div>

        {/* Company Name */}
        <div className="space-y-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={config.printCompanyName !== false}
              onChange={(e) => onChange('printCompanyName', e.target.checked)}
              className="w-4 h-4 rounded text-theme-purple cursor-pointer"
            />
            <span className="font-semibold text-slate-800">Print Company Name</span>
          </label>
          {config.printCompanyName !== false && (
            <input
              type="text"
              value={config.companyName || ''}
              onChange={(e) => onChange('companyName', e.target.value)}
              placeholder="e.g. ABC Traders Pvt Ltd"
              className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-bold text-slate-800 bg-white"
            />
          )}
        </div>

        {/* Company Address */}
        <div className="space-y-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={config.printAddress !== false}
              onChange={(e) => onChange('printAddress', e.target.checked)}
              className="w-4 h-4 rounded text-theme-purple cursor-pointer"
            />
            <span className="font-semibold text-slate-800">Print Address</span>
          </label>
          {config.printAddress !== false && (
            <textarea
              rows={2}
              value={config.addressText || ''}
              onChange={(e) => onChange('addressText', e.target.value)}
              placeholder="Full address"
              className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-slate-800 bg-white font-medium"
            />
          )}
        </div>

        {/* GSTIN & Phone */}
        <div className="grid grid-cols-1 @xs/editor:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.printGstin !== false}
                onChange={(e) => onChange('printGstin', e.target.checked)}
                className="w-4 h-4 rounded text-theme-purple cursor-pointer"
              />
              <span className="font-semibold text-slate-800">GSTIN on Sale</span>
            </label>
            {config.printGstin !== false && (
              <input
                type="text"
                value={config.gstinText || ''}
                maxLength={GSTIN_MAX_LENGTH}
                onChange={(e) => onChange('gstinText', formatGstinInput(e.target.value))}
                placeholder="15-character GSTIN"
                className="w-full border border-slate-300 rounded px-2 py-1 font-mono uppercase bg-white text-xs font-bold"
              />
            )}
          </div>

          <div className="space-y-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.printPhone !== false}
                onChange={(e) => onChange('printPhone', e.target.checked)}
                className="w-4 h-4 rounded text-theme-purple cursor-pointer"
              />
              <span className="font-semibold text-slate-800">Phone Number</span>
            </label>
            {config.printPhone !== false && (
              <input
                type="text"
                value={config.phoneText || ''}
                maxLength={getPhoneMaxLength(config.phoneText)}
                onChange={(e) => onChange('phoneText', formatPhoneInput(e.target.value))}
                placeholder="Phone number"
                className="w-full border border-slate-300 rounded px-2 py-1 font-bold bg-white text-xs"
              />
            )}
          </div>
        </div>

        {/* Email & Document Title */}
        <div className="grid grid-cols-1 @xs/editor:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={config.printEmail !== false}
                onChange={(e) => onChange('printEmail', e.target.checked)}
                className="w-4 h-4 rounded text-theme-purple cursor-pointer"
              />
              <span className="font-semibold text-slate-800">Email</span>
            </label>
            {config.printEmail !== false && (
              <input
                type="email"
                value={config.emailText || ''}
                onChange={(e) => onChange('emailText', e.target.value)}
                placeholder="billing@company.com"
                className="w-full border border-slate-300 rounded px-2 py-1 bg-white text-xs"
              />
            )}
          </div>

          {isGlobal ? (
            <p className="text-[11px] text-slate-500 self-center">The document title is set per document type: choose Document Override above.</p>
          ) : (
            <div className="space-y-1">
              <label className="font-semibold text-slate-800 block">Custom Document Title</label>
              <input
                type="text"
                value={config.documentTitle || ''}
                onChange={(e) => onChange('documentTitle', e.target.value)}
                placeholder="e.g. Tax Invoice, Commercial Bill"
                className="w-full border border-slate-300 rounded px-2 py-1 font-bold bg-white text-xs text-theme-purple"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 @xs/editor:grid-cols-2 gap-3">
          <TextField config={config} onChange={onChange} name="websiteText" label="Website" placeholder="www.company.com" maxLength={120} />
          {config.printPan !== false && <TextField config={config} onChange={onChange} name="panText" label="PAN" placeholder="10-character PAN" maxLength={10} />}
          <TextField config={config} onChange={onChange} name="documentSubtitle" label="Text under the title" placeholder="e.g. Subject to Chennai jurisdiction" maxLength={120} />
          {config.printFooter !== false && <TextField config={config} onChange={onChange} name="footerText" label="Footer text (every page)" placeholder="e.g. Thank you for your business" maxLength={200} />}
        </div>

        {/* Terms & Conditions */}
        <div className="space-y-1 pt-1">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={config.printTerms !== false}
              onChange={(e) => onChange('printTerms', e.target.checked)}
              className="w-4 h-4 rounded text-theme-purple cursor-pointer"
            />
            <span className="font-semibold text-slate-800">Print Terms & Conditions</span>
          </label>
          {config.printTerms !== false && (
            <textarea
              rows={2}
              value={config.termsText || ''}
              onChange={(e) => onChange('termsText', e.target.value)}
              className="w-full border border-slate-300 rounded px-2.5 py-1.5 text-xs text-slate-800 bg-white"
            />
          )}
        </div>

        <label className="flex items-center gap-2 cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={config.printOriginalDuplicate !== false}
            onChange={(e) => onChange('printOriginalDuplicate', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Print the Original / Duplicate tag</span>
        </label>
      </div>
    </div>
  );
}

// ─── 7. Typography Section ──────────────────────────────────────────────────
export function TypographySection({ config, onChange }) {
  return (
    <div className="space-y-4">
      <div className="border-b border-slate-200 pb-2">
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Typography & Font Sizing</h4>
        <p className="text-[11px] text-slate-500">Select font family and adjust text sizing across sections</p>
      </div>

      <div className="grid grid-cols-1 @xs/editor:grid-cols-2 gap-4 text-xs">
        <div>
          <label className="font-semibold text-slate-700 block mb-1">Font Family</label>
          <select
            value={config.fontFamily || 'Inter, sans-serif'}
            onChange={(e) => onChange('fontFamily', e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-bold outline-none"
          >
            <option value="Inter, sans-serif">Inter (Modern Clean)</option>
            <option value="Roboto, sans-serif">Roboto</option>
            <option value="Arial, sans-serif">Arial</option>
            <option value="Times New Roman, serif">Times New Roman (Classic Serif)</option>
            <option value="Courier New, monospace">Courier (Monospace)</option>
          </select>
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Company Title Size</label>
          <select
            value={config.titleFontSize ?? 18}
            onChange={(e) => onChange('titleFontSize', Number(e.target.value))}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
          >
            <option value={14}>Small (14px)</option>
            <option value={18}>Medium (18px)</option>
            <option value={22}>Large (22px)</option>
            <option value={26}>Extra Large (26px)</option>
          </select>
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Table Content Font Size</label>
          <select
            value={config.tableFontSize ?? 9}
            onChange={(e) => onChange('tableFontSize', Number(e.target.value))}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
          >
            <option value={8}>Very Small (8px)</option>
            <option value={9}>Small (9px)</option>
            <option value={10}>Standard (10px)</option>
            <option value={11}>Large (11px)</option>
          </select>
        </div>

        <NumberField config={config} onChange={onChange} name="sectionTitleFontSize" label="Section title size (px)" fallback={12} min={6} max={20} />
        <NumberField config={config} onChange={onChange} name="bodyFontSize" label="Body text size (px)" fallback={10} min={6} max={20} />
        <NumberField config={config} onChange={onChange} name="footerFontSize" label="Footer text size (px)" fallback={8} min={5} max={16} />

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Line Height</label>
          <select
            value={config.lineHeight || '1.4'}
            onChange={(e) => onChange('lineHeight', e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
          >
            <option value="1.2">Compact (1.2)</option>
            <option value="1.4">Normal (1.4)</option>
            <option value="1.6">Relaxed (1.6)</option>
          </select>
        </div>
      </div>
    </div>
  );
}

// ─── 8. Table Settings Section ──────────────────────────────────────────────
export function TableSettingsSection({ config, onChange }) {
  return (
    <div className="space-y-4">
      <div className="border-b border-slate-200 pb-2">
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Item Table Grid & Row Settings</h4>
        <p className="text-[11px] text-slate-500">Borders, padding, minimum rows, and zebra striping</p>
      </div>

      <div className="grid grid-cols-1 @xs/editor:grid-cols-2 gap-4 text-xs">
        <div>
          <label className="font-semibold text-slate-700 block mb-1">Table Borders</label>
          <select
            value={config.tableBorders || 'all'}
            onChange={(e) => onChange('tableBorders', e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
          >
            <option value="all">All Borders (Grid)</option>
            <option value="horizontal">Horizontal Lines Only</option>
            <option value="outline">Outline Only</option>
            <option value="none">None</option>
          </select>
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Minimum Rows in Table</label>
          <input
            type="number"
            value={config.minRowsItemTable ?? 0}
            onChange={(e) => onChange('minRowsItemTable', Number(e.target.value))}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-bold outline-none"
            placeholder="0 for auto"
          />
        </div>

        <NumberField config={config} onChange={onChange} name="borderThickness" label="Border thickness (px)" fallback={1} min={0} max={4} step={0.5} />
        <SelectField config={config} onChange={onChange} name="cellPadding" label="Row spacing" fallback="standard" options={[['compact', 'Compact'], ['standard', 'Standard'], ['spacious', 'Spacious']]} />
        <SelectField config={config} onChange={onChange} name="numericAlignment" label="Number alignment" fallback="right" options={[['right', 'Right'], ['center', 'Centre'], ['left', 'Left']]} />
      </div>

      <div className="space-y-2 text-xs text-slate-700 pt-1">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.alternateRowBg || false}
            onChange={(e) => onChange('alternateRowBg', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Alternate row background (Zebra striping)</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.expandTable !== false}
            onChange={(e) => onChange('expandTable', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Expand table to full document width</span>
        </label>

        <Check config={config} onChange={onChange} name="textWrapping" label="Wrap long text inside cells" />
      </div>
    </div>
  );
}

// ─── 9. Tax & Totals Section ────────────────────────────────────────────────
export function TaxTotalsSection({ config, onChange }) {
  return (
    <div className="space-y-4">
      <div className="border-b border-slate-200 pb-2">
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Tax Breakdown & Calculation Totals</h4>
        <p className="text-[11px] text-slate-500">Configure visibility of taxable subtotals, GST breakdown, and amount in words</p>
      </div>

      <div className="grid grid-cols-1 @xs/editor:grid-cols-2 gap-3 text-xs text-slate-700">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.showTaxable !== false}
            onChange={(e) => onChange('showTaxable', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Show Taxable Amount</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.showCgst !== false}
            onChange={(e) => onChange('showCgst', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Show CGST</span>
        </label>

        <Check config={config} onChange={onChange} name="showSgst" label="Show SGST" />

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.showIgst !== false}
            onChange={(e) => onChange('showIgst', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Show IGST</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.showDiscount !== false}
            onChange={(e) => onChange('showDiscount', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Show Total Discount</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.showRoundOff !== false}
            onChange={(e) => onChange('showRoundOff', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Show Round Off</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.showReceived !== false}
            onChange={(e) => onChange('showReceived', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Show Received Amount</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.showBalance !== false}
            onChange={(e) => onChange('showBalance', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Show Balance Due</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.amountWithDecimal !== false}
            onChange={(e) => onChange('amountWithDecimal', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Show Amounts with Decimal (.00)</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.showHsnSummary !== false}
            onChange={(e) => onChange('showHsnSummary', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Print HSN-wise GST Summary</span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.showAmountInWords !== false}
            onChange={(e) => onChange('showAmountInWords', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Print Amount in Words</span>
        </label>
      </div>
    </div>
  );
}

// ─── 10. Bank & Payment Section ─────────────────────────────────────────────
export function BankPaymentSection({ config, onChange }) {
  return (
    <div className="space-y-4">
      <div className="border-b border-slate-200 pb-2">
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Bank Accounts & UPI Payment Details</h4>
        <p className="text-[11px] text-slate-500">Configure bank credentials and UPI payment QR code</p>
      </div>

      <div className="space-y-3 text-xs">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.showBankDetails !== false}
            onChange={(e) => onChange('showBankDetails', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Print Bank Details on Invoices</span>
        </label>

        {config.showBankDetails !== false && (
          <div className="grid grid-cols-1 @xs/editor:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Bank Name</label>
              <input
                type="text"
                value={config.bankName || ''}
                onChange={(e) => onChange('bankName', e.target.value)}
                placeholder="e.g. State Bank of India"
                className="w-full border border-slate-300 rounded px-2 py-1 font-bold bg-white"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Account Number</label>
              <input
                type="text"
                value={config.accountNo || ''}
                onChange={(e) => onChange('accountNo', e.target.value)}
                placeholder="Bank account number"
                className="w-full border border-slate-300 rounded px-2 py-1 font-mono font-bold bg-white"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">IFSC Code</label>
              <input
                type="text"
                value={config.ifsc || ''}
                onChange={(e) => onChange('ifsc', e.target.value.toUpperCase())}
                placeholder="e.g. SBIN0001234"
                className="w-full border border-slate-300 rounded px-2 py-1 font-mono uppercase font-bold bg-white"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">UPI ID</label>
              <input
                type="text"
                value={config.upiId || ''}
                onChange={(e) => onChange('upiId', e.target.value)}
                placeholder="e.g. merchant@upi"
                className="w-full border border-slate-300 rounded px-2 py-1 bg-white"
              />
            </div>

            <TextField config={config} onChange={onChange} name="accountHolder" label="Account Holder" placeholder="Name on the account" maxLength={120} />
            <TextField config={config} onChange={onChange} name="branch" label="Branch" placeholder="Bank branch" maxLength={120} />
          </div>
        )}

        <label className="flex items-center gap-2 cursor-pointer pt-2">
          <input
            type="checkbox"
            checked={config.showQrCode !== false}
            onChange={(e) => onChange('showQrCode', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Print UPI Payment QR Code on invoice</span>
        </label>

        <TextField config={config} onChange={onChange} name="paymentInstructions" label="Payment instructions" placeholder="e.g. Please pay by NEFT or scan the QR code" maxLength={200} rows={2} />
      </div>
    </div>
  );
}

// ─── 11. Signature Settings Section ─────────────────────────────────────────
export function SignatureSection({ config, onChange }) {
  return (
    <div className="space-y-4">
      <div className="border-b border-slate-200 pb-2">
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Authorized Signatory & Receiver Blocks</h4>
        <p className="text-[11px] text-slate-500">Configure signature labels, digital signature, and dual signature</p>
      </div>

      <div className="space-y-3 text-xs">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.showAuthorizedSignature !== false}
            onChange={(e) => onChange('showAuthorizedSignature', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Print Authorized Signatory section</span>
        </label>

        {config.showAuthorizedSignature !== false && (
          <div className="grid grid-cols-1 @xs/editor:grid-cols-2 gap-3 pt-1">
            <div>
              <label className="font-semibold text-slate-700 block mb-1">Signature Label Text</label>
              <input
                type="text"
                value={config.signatureLabel || 'Authorised Signatory'}
                onChange={(e) => onChange('signatureLabel', e.target.value)}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-bold text-slate-800 bg-white"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-700 block mb-1">Signature Alignment</label>
              <select
                value={config.signatureAlignment || 'right'}
                onChange={(e) => onChange('signatureAlignment', e.target.value)}
                className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
              >
                <option value="right">Right Aligned</option>
                <option value="left">Left Aligned</option>
                <option value="both">Both (Dual Signature)</option>
              </select>
            </div>
          </div>
        )}

        <label className="flex items-center gap-2 cursor-pointer pt-2">
          <input
            type="checkbox"
            checked={config.showReceiverSignature || false}
            onChange={(e) => onChange('showReceiverSignature', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Show Receiver Signature / Delivered By Block</span>
        </label>

        {config.showReceiverSignature && <TextField config={config} onChange={onChange} name="receiverSignatureLabel" label="Receiver Signature Label" placeholder="Receiver Signature" maxLength={60} />}
      </div>
    </div>
  );
}

// ─── 12. Print Behavior Section ─────────────────────────────────────────────
export function PrintBehaviorSection({ config, onChange }) {
  return (
    <div className="space-y-4">
      <div className="border-b border-slate-200 pb-2">
        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Printing Dialog & PDF Behavior</h4>
        <p className="text-[11px] text-slate-500">Configure dialog execution, PDF top padding, and default actions</p>
      </div>

      <div className="grid grid-cols-1 @xs/editor:grid-cols-2 gap-4 text-xs">
        <div>
          <label className="font-semibold text-slate-700 block mb-1">Default Print Action</label>
          <select
            value={config.defaultAction || 'print'}
            onChange={(e) => onChange('defaultAction', e.target.value)}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 bg-white font-medium outline-none"
          >
            <option value="print">Open Browser Print Dialog</option>
            <option value="download">Directly Download PDF</option>
          </select>
        </div>

        <div>
          <label className="font-semibold text-slate-700 block mb-1">Extra space on Top of PDF (mm)</label>
          <input
            type="number"
            min={0}
            max={100}
            value={config.extraSpacePdf ?? 0}
            onChange={(e) => onChange('extraSpacePdf', e.target.value === '' ? '' : Number(e.target.value))}
            className="w-full border border-slate-300 rounded px-2.5 py-1.5 font-bold bg-white outline-none"
            placeholder="0"
          />
        </div>

        <NumberField config={config} onChange={onChange} name="printCopies" label="Copies printed at once" fallback={1} min={1} max={10} />
      </div>

      <div className="space-y-2 text-xs text-slate-700 pt-2">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={config.autoOpenDialog !== false}
            onChange={(e) => onChange('autoOpenDialog', e.target.checked)}
            className="w-4 h-4 rounded text-theme-purple cursor-pointer"
          />
          <span className="font-semibold text-slate-800">Auto-open print dialog when saving a transaction</span>
        </label>
      </div>
    </div>
  );
}

// ─── 13. Document Templates Section ─────────────────────────────────────────
// export function DocumentTemplatesSection({ config, onChange, templatesList = [] }) {
//   const selectedTemplate = config.activeTemplate || 'tally';

//   return (
//     <div className="space-y-4">
//       <div className="border-b border-slate-200 pb-2">
//         <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Choose Document Layout Template</h4>
//         <p className="text-[11px] text-slate-500">Select active layout style for this document</p>
//       </div>

//       <div className="grid grid-cols-2 @sm/editor:grid-cols-3 gap-3">
//         {templatesList.map((tmpl) => {
//           const isSelected = selectedTemplate === tmpl.id;
//           const img = tmpl.image || templateImagesMap[tmpl.id] || templateImagesMap.template1;
//           return (
//             <div
//               key={tmpl.id}
//               onClick={() => onChange('activeTemplate', tmpl.id)}
//               className={`p-2 border rounded-lg cursor-pointer text-center transition bg-white relative group ${
//                 isSelected ? 'border-sky-500 ring-2 ring-sky-200 shadow-sm bg-sky-50/20' : 'border-slate-300 hover:border-slate-400'
//               }`}
//             >
//               <div className="w-full h-24 bg-slate-100 rounded border overflow-hidden mb-1.5 flex items-center justify-center relative">
//                 <img src={img} alt={tmpl.name} className="w-full h-full object-cover object-top" />
//                 {isSelected && (
//                   <div className="absolute top-1 right-1 bg-emerald-500 text-white rounded-full p-0.5 shadow-sm">
//                     <CheckIcon className="w-3.5 h-3.5" />
//                   </div>
//                 )}
//               </div>
//               <span className="text-xs font-bold text-slate-800 block truncate">{tmpl.name}</span>
//               {tmpl.subtitle && <span className="text-[10px] text-slate-400 block truncate">{tmpl.subtitle}</span>}
//             </div>
//           );
//         })}
//       </div>
//     </div>
//   );
// }

// export default {
//   GeneralPrintSection,
//   PageSetupSection,
//   DocumentLayoutSection,
//   ColumnCustomizationSection,
//   ColorThemeSection,
//   HeaderFooterSection,
//   TypographySection,
//   TableSettingsSection,
//   TaxTotalsSection,
//   BankPaymentSection,
//   SignatureSection,
//   PrintBehaviorSection,
//   DocumentTemplatesSection,
// };
