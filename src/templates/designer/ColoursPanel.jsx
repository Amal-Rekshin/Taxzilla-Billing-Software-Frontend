import { AlertTriangle, CheckCircle2, Palette, Sparkles } from 'lucide-react';
import React, { useState } from 'react';
import { DEFAULT_PALETTES } from '../templateCatalog';
import { checkColorContrast, generatePaletteFromBase } from './colorPaletteGenerator';

export default function ColoursPanel({ colors = {}, onChange }) {
  const [baseHex, setBaseHex] = useState(colors.primary || '#753C8D');
  const contrastCheck = checkColorContrast(colors);

  const handleApplyBase = () => {
    const generated = generatePaletteFromBase(baseHex);
    onChange(generated);
  };

  const handleColorChange = (key, val) => {
    onChange({
      ...colors,
      [key]: val,
    });
  };

  const handlePresetSelect = (presetKey) => {
    const pal = DEFAULT_PALETTES[presetKey];
    if (pal) {
      setBaseHex(pal.primary);
      onChange(pal);
    }
  };

  const colorFields = [
    { key: 'primary', label: 'Primary Brand Color', desc: 'Titles, borders, and brand accents' },
    { key: 'secondary', label: 'Secondary Dark Accent', desc: 'Subheadings and darkened borders' },
    { key: 'headerBg', label: 'Table Header Background', desc: 'Background color of items table header' },
    { key: 'headerText', label: 'Table Header Text', desc: 'Text color inside table headers' },
    { key: 'accent', label: 'Accent / Tint Fill', desc: 'Background for meta boxes and totals' },
    { key: 'text', label: 'Primary Body Text', desc: 'Standard invoice body and item text' },
    { key: 'border', label: 'Grid / Line Divider', desc: 'Borders between cells and sections' },
  ];

  return (
    <div className="space-y-5">
      {/* 1. Palette from one base color generator */}
      <div className="bg-gradient-to-r from-purple-50 to-indigo-50 p-4 rounded-xl border border-purple-200 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-purple-700" />
          <h3 className="text-xs font-bold text-purple-950">Harmonious Palette Generator</h3>
        </div>
        <p className="text-[11px] text-purple-900/80 leading-relaxed">
          Pick your core brand color and generate a complete, balanced 7-color palette with automatic luminance tuning.
        </p>

        <div className="flex items-center gap-2 pt-1">
          <input
            type="color"
            value={baseHex}
            onChange={(e) => setBaseHex(e.target.value.toUpperCase())}
            className="w-10 h-9 rounded cursor-pointer border border-purple-300 p-0.5 bg-white"
          />
          <input
            type="text"
            value={baseHex}
            onChange={(e) => setBaseHex(e.target.value.toUpperCase())}
            className="w-28 text-xs font-mono font-bold text-slate-800 bg-white rounded-lg px-2.5 py-2 border border-purple-200 outline-none"
            placeholder="#753C8D"
          />
          <button
            type="button"
            onClick={handleApplyBase}
            className="px-3 py-2 bg-purple-700 hover:bg-purple-800 text-white rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Generate Palette</span>
          </button>
        </div>

        {/* Quick presets */}
        <div className="pt-2 border-t border-purple-200/60">
          <span className="text-[10px] font-bold uppercase tracking-wider text-purple-900/60 block mb-1.5">
            Quick Curated Palettes:
          </span>
          <div className="flex flex-wrap gap-2">
            {Object.entries(DEFAULT_PALETTES).map(([key, pal]) => (
              <button
                key={key}
                type="button"
                onClick={() => handlePresetSelect(key)}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-purple-200 hover:border-purple-400 text-xs font-medium cursor-pointer shadow-2xs"
              >
                <span className="w-3 h-3 rounded-full" style={{ backgroundColor: pal.primary }}></span>
                <span className="capitalize text-slate-700">{key}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2. WCAG Contrast Status & Warnings */}
      {contrastCheck.warnings.length > 0 ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-amber-800 font-bold text-xs">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Contrast Warnings (WCAG 2.1 AA)</span>
          </div>
          <ul className="space-y-1 text-[11px] text-amber-900 list-disc list-inside">
            {contrastCheck.warnings.map((w, idx) => (
              <li key={idx}>{w.message}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 flex items-center gap-2 text-emerald-800 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>High readability: All color combinations meet WCAG AA contrast standards.</span>
        </div>
      )}

      {/* 3. Detailed Color Sliders / Pickers */}
      <div className="space-y-2.5 pt-2">
        <h4 className="text-xs font-bold text-slate-800">Custom Color Overrides</h4>
        {colorFields.map((field) => (
          <div
            key={field.key}
            className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 bg-white shadow-2xs"
          >
            <div>
              <div className="text-xs font-bold text-slate-800">{field.label}</div>
              <div className="text-[10px] text-slate-500">{field.desc}</div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={colors[field.key] || '#000000'}
                onChange={(e) => handleColorChange(field.key, e.target.value.toUpperCase())}
                className="w-8 h-8 rounded cursor-pointer border border-slate-300 p-0.5 bg-white"
              />
              <input
                type="text"
                value={colors[field.key] || ''}
                onChange={(e) => handleColorChange(field.key, e.target.value.toUpperCase())}
                className="w-20 text-xs font-mono font-bold text-slate-700 bg-slate-50 rounded px-2 py-1 border border-slate-200 text-center uppercase"
                placeholder="#000000"
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
