import React from 'react';
import { SECTION_CATALOG } from '../templateCatalog';

export default function SectionsPanel({ sections = {}, onChange }) {
  const handleToggle = (key) => {
    onChange({
      ...sections,
      [key]: sections[key] === false ? true : false,
    });
  };

  return (
    <div className="space-y-4">
      <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
        <h3 className="text-xs font-bold text-slate-800">Invoice Sections</h3>
        <p className="text-[11px] text-slate-500">
          Control which functional blocks and panels appear on the printed bill
        </p>
      </div>

      <div className="space-y-2">
        {SECTION_CATALOG.map((sec) => {
          const isEnabled = sections[sec.key] !== false;
          return (
            <div
              key={sec.key}
              onClick={() => handleToggle(sec.key)}
              className={`flex items-center justify-between p-3 rounded-lg border cursor-pointer transition select-none ${
                isEnabled
                  ? 'bg-white border-slate-200 shadow-2xs hover:border-purple-300'
                  : 'bg-slate-50/70 border-dashed border-slate-200 opacity-60 hover:opacity-100'
              }`}
            >
              <div className="flex-1 pr-3">
                <div className="text-xs font-bold text-slate-800">{sec.label}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{sec.description}</div>
              </div>

              {/* iOS style toggle */}
              <div
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  isEnabled ? 'bg-purple-600' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                    isEnabled ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
