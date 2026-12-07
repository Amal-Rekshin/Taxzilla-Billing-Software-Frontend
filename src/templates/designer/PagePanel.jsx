import React from 'react';
import { ALLOWED_FONTS, ALLOWED_LAYOUTS, ALLOWED_PAPER_SIZES } from '../templateCatalog';

export default function PagePanel({ config = {}, onChange }) {
  const currentLayout = config.layout || 'classic';
  const currentPaper = config.paperSize || 'A4';
  const currentFont = config.fontFamily || 'Inter';

  const handleUpdate = (key, value) => {
    onChange({
      ...config,
      [key]: value,
    });
  };

  const layoutDescriptions = {
    classic: 'Standard balanced business layout with clean borders and comprehensive details',
    minimal: 'Airy, borderless design focusing purely on clean typography and whitespace',
    bold: 'High-impact corporate executive styling with strong header accents and prominent totals',
    elegant: 'Sophisticated editorial look with refined serif typography and delicate dividers',
    grid: 'Boxed grid structure with clear borders for engineering, technical, and manufacturing billing',
    stripe: 'Zebra alternating shaded rows for rapid ledger scanning and long item lists',
    compact: 'Space-efficient half-page layout formatted specifically for standard A5 stationery',
    thermal: 'Single-column roll receipt layout optimized for 80mm and 58mm thermal printers',
  };

  const paperDescriptions = {
    A4: 'Standard 210 x 297 mm international document paper',
    A5: 'Compact 148 x 210 mm half-sheet stationery',
    THERMAL_80MM: 'Standard 3-inch (80mm) POS receipt roll',
    THERMAL_58MM: 'Compact 2-inch (58mm) mobile/bluetooth printer roll',
  };

  return (
    <div className="space-y-5">
      {/* 1. Layout Family */}
      <div className="space-y-2">
        <label className="text-xs font-bold text-slate-800 block">Layout Family</label>
        <div className="grid grid-cols-2 gap-2">
          {ALLOWED_LAYOUTS.map((lay) => (
            <button
              key={lay}
              type="button"
              onClick={() => handleUpdate('layout', lay)}
              className={`text-left p-2.5 rounded-lg border transition cursor-pointer ${
                currentLayout.toLowerCase() === lay
                  ? 'bg-purple-50/70 border-purple-500 ring-1 ring-purple-500 shadow-2xs'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="text-xs font-bold capitalize text-slate-900">{lay}</div>
              <div className="text-[10px] text-slate-500 mt-0.5 line-clamp-2 leading-tight">
                {layoutDescriptions[lay]}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 2. Paper Size */}
      <div className="space-y-2 pt-2 border-t border-slate-200">
        <label className="text-xs font-bold text-slate-800 block">Paper Size</label>
        <div className="space-y-1.5">
          {ALLOWED_PAPER_SIZES.map((paper) => (
            <div
              key={paper}
              onClick={() => handleUpdate('paperSize', paper)}
              className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition ${
                currentPaper === paper
                  ? 'bg-purple-50/70 border-purple-500 ring-1 ring-purple-500'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div>
                <span className="text-xs font-bold text-slate-900">{paper}</span>
                <p className="text-[10px] text-slate-500">{paperDescriptions[paper]}</p>
              </div>
              <div
                className={`w-4 h-4 rounded-full border flex items-center justify-center ${
                  currentPaper === paper
                    ? 'border-purple-600 bg-purple-600'
                    : 'border-slate-300 bg-white'
                }`}
              >
                {currentPaper === paper && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Typography Font Family */}
      <div className="space-y-2 pt-2 border-t border-slate-200">
        <label className="text-xs font-bold text-slate-800 block">Document Typography</label>
        <div className="grid grid-cols-1 gap-2">
          {ALLOWED_FONTS.map((font) => (
            <button
              key={font}
              type="button"
              onClick={() => handleUpdate('fontFamily', font)}
              style={{ fontFamily: font }}
              className={`flex items-center justify-between p-2.5 rounded-lg border transition cursor-pointer ${
                currentFont === font
                  ? 'bg-purple-50/70 border-purple-500 ring-1 ring-purple-500 shadow-2xs'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <span className="text-sm font-semibold text-slate-900">{font}</span>
              <span className="text-xs text-slate-400 font-mono">Aa Bb ₹ 123</span>
            </button>
          ))}
        </div>
      </div>

      {/* 4. Save Ink / Eco Mode */}
      <div className="space-y-2 pt-2 border-t border-slate-200">
        <label
          onClick={() => handleUpdate('saveInk', !config.saveInk)}
          className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-white hover:border-slate-300 cursor-pointer transition select-none shadow-2xs"
        >
          <div className="pr-2">
            <div className="text-xs font-bold text-slate-900">Save Ink (Eco Mode)</div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Replaces colored backgrounds with white and black ink lines to save printer cartridges.
            </div>
          </div>
          <div
            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
              config.saveInk ? 'bg-purple-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                config.saveInk ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </div>
        </label>
      </div>
    </div>
  );
}
