import {
  Check,
  ChevronRight,
  Code,
  Copy,
  ExternalLink,
  Eye,
  Grid3X3,
  Printer,
  RotateCcw,
  Sparkles
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import UniversalInvoiceRenderer, { printTemplateSample } from '../../../templates/UniversalInvoiceRenderer';
import { PRESET_TEMPLATES } from '../../../templates/presets';
import { generateSampleInvoice } from '../../../templates/sampleInvoice';
import {
  ALLOWED_FONTS,
  ALLOWED_PAPER_SIZES,
} from '../../../templates/templateCatalog';

export default function OwnerInvoiceTemplatesPreview({ isDev = false }) {
  const navigate = useNavigate();

  // Selected preset to inspect
  const [selectedPresetKey, setSelectedPresetKey] = useState('classic');
  const [viewMode, setViewMode] = useState('single'); // 'single' | 'gallery'

  // Interactive controls state
  const [isInterstate, setIsInterstate] = useState(false);
  const [itemCount, setItemCount] = useState(3);
  const [scale, setScale] = useState(0.85);
  const [saveInk, setSaveInk] = useState(false);
  const [paperOverride, setPaperOverride] = useState('');
  const [fontOverride, setFontOverride] = useState('');
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  // Active preset template object
  const activePreset = useMemo(() => {
    return PRESET_TEMPLATES.find((p) => p.presetKey === selectedPresetKey) || PRESET_TEMPLATES[0];
  }, [selectedPresetKey]);

  // Dynamic configuration with interactive overrides
  const effectiveConfig = useMemo(() => {
    const base = activePreset.configJson || activePreset;
    return {
      ...base,
      paperSize: paperOverride || base.paperSize || 'A4',
      fontFamily: fontOverride || base.fontFamily || 'Inter',
      saveInk: Boolean(saveInk),
    };
  }, [activePreset, paperOverride, fontOverride, saveInk]);

  // Live sample invoice data
  const sampleInvoice = useMemo(() => {
    return generateSampleInvoice(itemCount, isInterstate);
  }, [itemCount, isInterstate]);

  const handleCopyJson = () => {
    navigator.clipboard.writeText(JSON.stringify(effectiveConfig, null, 2));
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const handlePrint = (configToPrint = effectiveConfig) => {
    printTemplateSample(sampleInvoice, configToPrint);
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Banner & View Mode Toggles */}
      <div
        className={`p-5 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs ${
          isDev
            ? 'bg-slate-900 border-slate-800 text-slate-100'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div>
          <div className={`flex items-center gap-2 font-bold text-xs uppercase tracking-wider ${
            isDev ? 'text-purple-400' : 'text-purple-600'
          }`}>
            <Sparkles className="w-4 h-4" />
            <span>Document Engine Diagnostics</span>
          </div>
          <h2 className="text-lg font-black mt-1">Invoice Templates Preview &amp; Verification</h2>
          <p className={`text-xs mt-0.5 max-w-2xl leading-relaxed ${
            isDev ? 'text-slate-400' : 'text-slate-500'
          }`}>
            Inspect, test-render, and verify all 8 production invoice layouts. Test dynamic GST intra/inter-state column switching, multi-item scaling, paper size constraints, and print fidelity.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start md:self-center">
          {/* View Mode Toggle */}
          <div
            className={`flex items-center p-0.5 rounded-xl border text-xs font-bold ${
              isDev ? 'bg-slate-950 border-slate-700' : 'bg-slate-100 border-slate-200'
            }`}
          >
            <button
              type="button"
              onClick={() => setViewMode('single')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'single'
                  ? 'bg-purple-700 text-white shadow-2xs'
                  : isDev
                  ? 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/70'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Inspector</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('gallery')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                viewMode === 'gallery'
                  ? 'bg-purple-700 text-white shadow-2xs'
                  : isDev
                  ? 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                  : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/70'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              <span>All 8 Grid</span>
            </button>
          </div>

          {/* Test Browser Print */}
          <button
            type="button"
            onClick={() => handlePrint()}
            className="px-3.5 py-1.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs transition cursor-pointer active:scale-95"
            title="Execute browser print dialog with active template styles"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Test</span>
          </button>
        </div>
      </div>

      {/* 2. Interactive Global Test Bar (GST + Data + Eco Mode) */}
      <div
        className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs ${
          isDev
            ? 'bg-slate-900/90 border-slate-800 text-slate-200'
            : 'bg-white border-slate-200 text-slate-700'
        }`}
      >
        <div className="flex flex-wrap items-center gap-4">
          {/* GST Intra / Inter Switch */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              GST Rule:
            </span>
            <div
              className={`flex items-center p-0.5 rounded-lg border font-bold ${
                isDev ? 'bg-slate-950 border-slate-700' : 'bg-slate-100 border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => setIsInterstate(false)}
                className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                  !isInterstate
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : isDev
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                    : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/70'
                }`}
              >
                Intra-state (CGST + SGST)
              </button>
              <button
                type="button"
                onClick={() => setIsInterstate(true)}
                className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                  isInterstate
                    ? 'bg-sky-600 text-white shadow-2xs'
                    : isDev
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                    : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/70'
                }`}
              >
                Inter-state (IGST)
              </button>
            </div>
          </div>

          {/* Item Count Selector */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Sample Items:
            </span>
            <div
              className={`flex items-center p-0.5 rounded-lg border font-bold ${
                isDev ? 'bg-slate-950 border-slate-700' : 'bg-slate-100 border-slate-200'
              }`}
            >
              {[1, 3, 12, 40].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => setItemCount(cnt)}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    itemCount === cnt
                      ? isDev
                        ? 'bg-slate-700 text-white'
                        : 'bg-slate-900 text-white'
                      : isDev
                      ? 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/70'
                  }`}
                >
                  {cnt}
                </button>
              ))}
            </div>
          </div>

          {/* SaveInk Eco Mode */}
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={saveInk}
              onChange={(e) => setSaveInk(e.target.checked)}
              className="rounded text-purple-600 focus:ring-purple-500"
            />
            <span className="font-semibold text-xs">SaveInk Eco Mode</span>
          </label>
        </div>

        {/* Zoom Controls for Single View */}
        {viewMode === 'single' && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Zoom:
            </span>
            <div
              className={`flex items-center p-0.5 rounded-lg border font-bold ${
                isDev ? 'bg-slate-950 border-slate-700' : 'bg-slate-100 border-slate-200'
              }`}
            >
              <button
                type="button"
                onClick={() => setScale(0.65)}
                className={`px-2 py-1 rounded-md text-[11px] transition cursor-pointer ${
                  scale === 0.65
                    ? 'bg-purple-700 text-white'
                    : isDev
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                    : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/70'
                }`}
              >
                65%
              </button>
              <button
                type="button"
                onClick={() => setScale(0.85)}
                className={`px-2 py-1 rounded-md text-[11px] transition cursor-pointer ${
                  scale === 0.85
                    ? 'bg-purple-700 text-white'
                    : isDev
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                    : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/70'
                }`}
              >
                85%
              </button>
              <button
                type="button"
                onClick={() => setScale(1.0)}
                className={`px-2 py-1 rounded-md text-[11px] transition cursor-pointer ${
                  scale === 1.0
                    ? 'bg-purple-700 text-white'
                    : isDev
                    ? 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                    : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/70'
                }`}
              >
                100%
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 3. View Mode: Inspector (Single) vs All 8 Grid */}
      {viewMode === 'single' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Selector & Inspector Sidebar (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            {/* Template Selector Pills */}
            <div
              className={`p-4 rounded-2xl border space-y-3 shadow-xs ${
                isDev ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Select Preset ({PRESET_TEMPLATES.length})
                </h3>
                <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                  isDev ? 'text-purple-400 bg-purple-950/60' : 'text-purple-600 bg-purple-50'
                }`}>
                  System Presets
                </span>
              </div>

              <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
                {PRESET_TEMPLATES.map((tpl) => {
                  const isSelected = tpl.presetKey === selectedPresetKey;
                  return (
                    <button
                      key={tpl.presetKey}
                      type="button"
                      onClick={() => {
                        setSelectedPresetKey(tpl.presetKey);
                        setPaperOverride('');
                        setFontOverride('');
                      }}
                      className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                        isSelected
                          ? isDev
                            ? 'bg-purple-950/70 border-purple-500 text-white shadow-2xs'
                            : 'bg-purple-50 border-purple-500 text-purple-950 shadow-2xs'
                          : isDev
                          ? 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                          : 'bg-slate-50/50 border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: tpl.colors?.primary || '#753C8D' }}
                          />
                          <span className="text-xs font-bold truncate">{tpl.name}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2 font-mono">
                          <span>{tpl.paperSize}</span>
                          <span>•</span>
                          <span>{tpl.fontFamily}</span>
                        </div>
                      </div>
                      <ChevronRight
                        className={`w-4 h-4 shrink-0 transition ${
                          isSelected ? (isDev ? 'text-purple-400 translate-x-0.5' : 'text-purple-600 translate-x-0.5') : 'text-slate-400'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Overrides: Paper Size & Font Family */}
            <div
              className={`p-4 rounded-2xl border space-y-3.5 shadow-xs ${
                isDev ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Test Overrides
                </h3>
                {(paperOverride || fontOverride) && (
                  <button
                    type="button"
                    onClick={() => {
                      setPaperOverride('');
                      setFontOverride('');
                    }}
                    className={`text-[10px] font-bold hover:underline flex items-center gap-1 ${
                      isDev ? 'text-purple-400' : 'text-purple-600'
                    }`}
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                )}
              </div>

              {/* Paper Size Override */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-400">
                  Paper Geometry:
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {ALLOWED_PAPER_SIZES.map((paper) => {
                    const active = (paperOverride || activePreset.paperSize) === paper;
                    return (
                      <button
                        key={paper}
                        type="button"
                        onClick={() => setPaperOverride(paper)}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold border text-center transition cursor-pointer ${
                          active
                            ? 'bg-purple-700 text-white border-purple-700'
                            : isDev
                            ? 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-600'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {paper}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Font Family Override */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-400">
                  Typography Font:
                </label>
                <div className="grid grid-cols-1 gap-1">
                  {ALLOWED_FONTS.map((font) => {
                    const active = (fontOverride || activePreset.fontFamily) === font;
                    return (
                      <button
                        key={font}
                        type="button"
                        onClick={() => setFontOverride(font)}
                        style={{ fontFamily: font }}
                        className={`py-1.5 px-2.5 rounded-lg text-xs font-medium border text-left flex items-center justify-between transition cursor-pointer ${
                          active
                            ? 'bg-purple-700 text-white border-purple-700 font-bold'
                            : isDev
                            ? 'bg-slate-950 border-slate-700 text-slate-300 hover:border-slate-600'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <span>{font}</span>
                        <span className="text-[10px] opacity-70">₹ 1,234.00</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Template JSON Metadata Card */}
            <div
              className={`p-4 rounded-2xl border space-y-3 shadow-xs ${
                isDev ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Preset Configuration
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className={`text-xs hover:underline flex items-center gap-1 font-bold ${
                      isDev ? 'text-purple-400' : 'text-purple-600'
                    }`}
                  >
                    {copiedJson ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedJson ? 'Copied' : 'Copy JSON'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowJsonModal(true)}
                    className={`text-xs flex items-center gap-1 transition ${
                      isDev ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Code className="w-3.5 h-3.5" />
                    <span>Expand</span>
                  </button>
                </div>
              </div>

              <div
                className={`p-3 rounded-xl font-mono text-[11px] leading-relaxed overflow-x-auto max-h-36 ${
                  isDev ? 'bg-slate-950 text-slate-300' : 'bg-slate-50 text-slate-800 border border-slate-200'
                }`}
              >
                <pre>{JSON.stringify(effectiveConfig, null, 2)}</pre>
              </div>

              <button
                type="button"
                onClick={() => navigate(`/templates/${activePreset.presetKey}/designer`)}
                className={`w-full py-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  isDev
                    ? 'border-purple-800 bg-purple-950/40 text-purple-300 hover:bg-purple-900/50'
                    : 'border-purple-300 bg-purple-50/60 text-purple-700 hover:bg-purple-100'
                }`}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in Visual Template Designer</span>
              </button>
            </div>
          </div>

          {/* Right Live Viewport Area (8 cols) */}
          <div className="lg:col-span-8 flex flex-col">
            <div
              className={`p-6 rounded-2xl border flex-1 min-h-[750px] overflow-y-auto overflow-x-auto flex flex-col items-center justify-start shadow-xs ${
                isDev ? 'bg-slate-950 border-slate-800' : 'bg-slate-100/90 border-slate-200'
              }`}
            >
              <div className="text-[11px] font-mono text-slate-400 mb-4 flex items-center gap-2">
                <span>Layout: <strong>{effectiveConfig.layout}</strong></span>
                <span>•</span>
                <span>Paper: <strong>{effectiveConfig.paperSize}</strong></span>
                <span>•</span>
                <span>Font: <strong>{effectiveConfig.fontFamily}</strong></span>
                <span>•</span>
                <span>Scale: <strong>{Math.round(scale * 100)}%</strong></span>
              </div>

              {/* Scaled Invoice Document */}
              <div className="shadow-2xl rounded-xl overflow-hidden my-auto">
                <UniversalInvoiceRenderer
                  invoice={sampleInvoice}
                  config={effectiveConfig}
                  scale={scale}
                />
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* View Mode: All 8 Grid Side-by-Side */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
          {PRESET_TEMPLATES.map((tpl) => {
            const cfg = {
              ...(tpl.configJson || tpl),
              saveInk: Boolean(saveInk),
            };

            return (
              <div
                key={tpl.presetKey}
                className={`rounded-2xl border overflow-hidden shadow-xs hover:shadow-lg transition flex flex-col group ${
                  isDev ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                {/* Scaled Thumbnail Header */}
                <div
                  className={`h-72 overflow-hidden relative flex items-start justify-center p-3 border-b ${
                    isDev ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-100'
                  }`}
                >
                  <div
                    className="origin-top pointer-events-none select-none transition-transform duration-200 group-hover:scale-[1.31]"
                    style={{ transform: 'scale(0.28)' }}
                  >
                    <UniversalInvoiceRenderer
                      invoice={sampleInvoice}
                      config={cfg}
                      scale={1}
                    />
                  </div>

                  <span className="absolute top-3 left-3 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-900/80 text-white backdrop-blur-xs shadow-xs">
                    {cfg.paperSize || 'A4'}
                  </span>
                </div>

                {/* Card Meta & Actions */}
                <div className="p-4 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <h4
                        className={`text-sm font-bold group-hover:text-purple-600 transition ${
                          isDev ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {tpl.name}
                      </h4>
                      <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                        isDev ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'
                      }`}>
                        {tpl.layout}
                      </span>
                    </div>
                    <p className={`text-xs mt-1 line-clamp-2 leading-relaxed ${
                      isDev ? 'text-slate-400' : 'text-slate-500'
                    }`}>
                      {tpl.description}
                    </p>
                  </div>

                  <div className={`mt-4 pt-3 border-t flex items-center justify-between gap-2 ${
                    isDev ? 'border-slate-800' : 'border-slate-100'
                  }`}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPresetKey(tpl.presetKey);
                        setViewMode('single');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition cursor-pointer ${
                        isDev
                          ? 'bg-purple-950/60 hover:bg-purple-900/80 text-purple-300'
                          : 'bg-purple-50 hover:bg-purple-100 text-purple-700'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Inspect</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handlePrint(cfg)}
                      className={`p-1.5 rounded-lg transition cursor-pointer ${
                        isDev
                          ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                          : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                      }`}
                      title="Print test document"
                    >
                      <Printer className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* JSON Expand Modal */}
      {showJsonModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div
            className={`rounded-2xl shadow-2xl max-w-2xl w-full p-6 border space-y-4 animate-in zoom-in-95 ${
              isDev ? 'bg-slate-900 border-slate-800 text-white' : 'bg-white border-slate-200 text-slate-900'
            }`}
          >
            <div className={`flex items-center justify-between pb-3 border-b ${
              isDev ? 'border-slate-800' : 'border-slate-200'
            }`}>
              <div className="flex items-center gap-2">
                <Code className="w-4 h-4 text-purple-600" />
                <h3 className="text-sm font-bold">{activePreset.name} — Full Config JSON</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowJsonModal(false)}
                className={`text-sm font-bold transition ${
                  isDev ? 'text-slate-400 hover:text-white' : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                ✕
              </button>
            </div>

            <div
              className={`p-4 rounded-xl font-mono text-xs leading-relaxed max-h-[500px] overflow-y-auto ${
                isDev ? 'bg-slate-950 text-slate-200' : 'bg-slate-50 text-slate-800 border border-slate-200'
              }`}
            >
              <pre>{JSON.stringify(effectiveConfig, null, 2)}</pre>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleCopyJson}
                className="px-4 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {copiedJson ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedJson ? 'Copied' : 'Copy Config JSON'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
