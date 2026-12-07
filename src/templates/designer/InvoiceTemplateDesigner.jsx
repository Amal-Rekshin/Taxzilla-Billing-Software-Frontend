import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Check,
  Columns as ColumnsIcon,
  Copy,
  FileText,
  Layers,
  Palette,
  Printer,
  RotateCcw,
  Save,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import UniversalInvoiceRenderer, { printTemplateSample } from '../UniversalInvoiceRenderer';
import { applyTemplateToFirm } from '../templateConfig';
import { CLASSIC_PRESET, PRESET_TEMPLATES } from '../presets';
import { generateSampleInvoice } from '../sampleInvoice';
import ColoursPanel from './ColoursPanel';
import ColumnsPanel from './ColumnsPanel';
import PagePanel from './PagePanel';
import SectionsPanel from './SectionsPanel';

export default function InvoiceTemplateDesigner() {
  const navigate = useNavigate();
  const location = useLocation();
  const { id: routeTemplateId } = useParams();
  const { hasPermission, user } = useAuth();

  const canCustomize = hasPermission('TEMPLATE_CUSTOMIZE');
  const canManageFirm = hasPermission('TEMPLATE_MANAGE_FIRM');

  // Load baseline template
  const initialTemplate = useMemo(() => {
    if (location.state?.template) return location.state.template;
    if (routeTemplateId) {
      const match = PRESET_TEMPLATES.find((p) => p.presetKey === routeTemplateId || p.id === routeTemplateId);
      if (match) return match;
    }
    return CLASSIC_PRESET;
  }, [location.state, routeTemplateId]);

  const [templateRecord, setTemplateRecord] = useState(initialTemplate);
  const [templateName, setTemplateName] = useState(initialTemplate.name || 'Custom Invoice Template');
  const [activeTab, setActiveTab] = useState('columns'); // 'columns' | 'sections' | 'colours' | 'page'

  // Editable config state
  const [config, setConfig] = useState(() => {
    return initialTemplate.configJson || initialTemplate;
  });

  const [savedBaseline, setSavedBaseline] = useState(() => JSON.stringify(config));

  // Preview options
  const [isInterstate, setIsInterstate] = useState(false);
  const [previewItemCount, setPreviewItemCount] = useState(3);
  const [toastMessage, setToastMessage] = useState(null);
  const [conflictModalOpen, setConflictModalOpen] = useState(false);
  const [saveAsModalOpen, setSaveAsModalOpen] = useState(false);
  const [saveAsName, setSaveAsName] = useState('');

  const isDirty = useMemo(() => {
    return JSON.stringify(config) !== savedBaseline || templateName !== (templateRecord.name || '');
  }, [config, savedBaseline, templateName, templateRecord.name]);

  const triggerToast = (msg, type = 'success') => {
    setToastMessage({ text: msg, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Fetch full template record if routed by ID
  useEffect(() => {
    if (!routeTemplateId || routeTemplateId.startsWith('preset-')) return;
    let isMounted = true;
    async function loadTemplate() {
      try {
        const fetched = await api.invoiceTemplates.get(routeTemplateId);
        if (!isMounted) return;
        setTemplateRecord(fetched);
        setTemplateName(fetched.name);
        const cfg = fetched.configJson || fetched;
        setConfig(cfg);
        setSavedBaseline(JSON.stringify(cfg));
      } catch (err) {
        console.warn('Failed loading template record:', err);
      }
    }
    loadTemplate();
    return () => { isMounted = false; };
  }, [routeTemplateId]);

  // Unsaved changes beforeunload prompt
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Sample invoice for live preview
  const liveSampleInvoice = useMemo(() => {
    return generateSampleInvoice(previewItemCount, isInterstate);
  }, [previewItemCount, isInterstate]);

  // Actions
  const handleSave = async () => {
    if (!canCustomize) {
      triggerToast('Permission TEMPLATE_CUSTOMIZE required to save templates', 'error');
      return;
    }

    const isSystemPreset = templateRecord.isSystem || templateRecord.presetKey || !templateRecord.userId;

    if (isSystemPreset) {
      // Prompt user to save as a personal copy
      setSaveAsName(`${templateName} (My Copy)`);
      setSaveAsModalOpen(true);
      return;
    }

    try {
      const payload = {
        name: templateName,
        description: templateRecord.description || 'Custom personal invoice template',
        configJson: config,
        version: templateRecord.version || 0,
      };

      const updated = await api.invoiceTemplates.update(templateRecord.id, payload);
      setTemplateRecord(updated);
      setSavedBaseline(JSON.stringify(config));
      triggerToast('Template changes saved successfully!');
    } catch (err) {
      if (err.status === 409) {
        setConflictModalOpen(true);
      } else {
        triggerToast(err.message || 'Failed to save template', 'error');
      }
    }
  };

  const handleSaveAsNew = async () => {
    if (!saveAsName.trim()) return;
    try {
      const payload = {
        name: saveAsName.trim(),
        description: `Customized based on ${templateRecord.name || 'preset'}`,
        configJson: config,
        presetKey: templateRecord.presetKey || null,
      };

      const created = await api.invoiceTemplates.create(payload);
      setTemplateRecord(created);
      setTemplateName(created.name);
      setSavedBaseline(JSON.stringify(config));
      setSaveAsModalOpen(false);
      triggerToast('New personal template created successfully!');
    } catch (err) {
      triggerToast(err.message || 'Failed creating new template', 'error');
    }
  };

  const handleReset = () => {
    const original = JSON.parse(savedBaseline);
    setConfig(original);
    triggerToast('Reverted all changes to baseline');
  };

  // Saved into the firm's print settings (Settings → Print), which every preview, print and PDF uses.
  const handleSetFirmDefault = async () => {
    if (!canManageFirm) {
      triggerToast('Permission TEMPLATE_MANAGE_FIRM required to set firm default', 'error');
      return;
    }
    if (!window.confirm("Use this template for this firm's sales invoices? Columns, colours and layout of the sales invoice are replaced in Settings → Print.")) return;
    try {
      await applyTemplateToFirm(config);
      if (templateRecord.id && !String(templateRecord.id).startsWith('preset-')) {
        await api.invoiceTemplates.setFirmDefault(templateRecord.id).catch(() => {});
      }
      triggerToast("This template is now used for this firm's sales invoices.");
    } catch (err) {
      triggerToast(err.message || 'The template could not be applied', 'error');
    }
  };

  const handleBack = () => {
    if (isDirty) {
      if (window.confirm('You have unsaved template edits. Are you sure you want to discard them?')) {
        navigate('/templates');
      }
    } else {
      navigate('/templates');
    }
  };

  return (
    <div className="flex flex-col h-screen bg-slate-100 overflow-hidden text-slate-800">
      {/* 1. Designer Top Navigation Bar */}
      <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between shrink-0 shadow-2xs z-30">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBack}
            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
            title="Back to Template Gallery"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div>
            <input
              type="text"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              className="text-base font-bold text-slate-900 bg-transparent hover:bg-slate-50 focus:bg-white rounded px-2 py-0.5 border border-transparent hover:border-slate-300 focus:border-purple-500 outline-none transition"
            />
            <div className="flex items-center gap-2 px-2 text-[11px] text-slate-400">
              <span>{templateRecord.isSystem || templateRecord.presetKey ? 'System Preset' : 'Personal Copy'}</span>
              <span>•</span>
              <span>Layout: {config.layout}</span>
              <span>•</span>
              <span>Paper: {config.paperSize}</span>
              {isDirty && <span className="text-amber-600 font-semibold">• Unsaved Changes</span>}
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {/* Print Preview test */}
          <button
            type="button"
            onClick={() => printTemplateSample(liveSampleInvoice, config)}
            className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
            title="Open browser print preview with current template styles"
          >
            <Printer className="w-3.5 h-3.5 text-slate-500" />
            <span>Print Test</span>
          </button>

          {/* Reset */}
          <button
            type="button"
            onClick={handleReset}
            disabled={!isDirty}
            className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          {/* Save as New */}
          {canCustomize && (
            <button
              type="button"
              onClick={() => {
                setSaveAsName(`${templateName} (Copy)`);
                setSaveAsModalOpen(true);
              }}
              className="px-3 py-1.5 rounded-lg border border-purple-200 bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Save As New</span>
            </button>
          )}

          {/* Save */}
          {canCustomize && (
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-1.5 rounded-lg bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shadow-xs active:scale-95"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Changes</span>
            </button>
          )}

          {/* Set Defaults */}
          <div className="h-5 w-px bg-slate-300 mx-1" />

          {canManageFirm && (
            <button
              type="button"
              onClick={handleSetFirmDefault}
              className="px-3 py-1.5 rounded-lg border border-slate-300 hover:border-indigo-400 text-slate-700 hover:text-indigo-700 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              title="Use this template for this firm's sales invoices"
            >
              <Building2 className="w-3.5 h-3.5 text-indigo-600" />
              <span>Use for Firm</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. Designer Body: Sidebar Panels + Live Preview */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Control Sidebar */}
        <aside className="w-96 bg-white border-r border-slate-200 flex flex-col shrink-0 overflow-hidden shadow-xs">
          {/* Tab Selector */}
          <div className="flex border-b border-slate-200 bg-slate-50 p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('columns')}
              className={`flex-1 py-2 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'columns'
                  ? 'bg-white text-purple-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ColumnsIcon className="w-3.5 h-3.5" />
              <span>Columns</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('sections')}
              className={`flex-1 py-2 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'sections'
                  ? 'bg-white text-purple-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Sections</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('colours')}
              className={`flex-1 py-2 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'colours'
                  ? 'bg-white text-purple-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Colours</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('page')}
              className={`flex-1 py-2 rounded-md text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                activeTab === 'page'
                  ? 'bg-white text-purple-700 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Page</span>
            </button>
          </div>

          {/* Active Panel Content */}
          <div className="flex-1 overflow-y-auto p-4">
            {activeTab === 'columns' && (
              <ColumnsPanel
                columns={config.columns || []}
                onChange={(updatedCols) => setConfig({ ...config, columns: updatedCols })}
              />
            )}
            {activeTab === 'sections' && (
              <SectionsPanel
                sections={config.sections || {}}
                onChange={(updatedSecs) => setConfig({ ...config, sections: updatedSecs })}
              />
            )}
            {activeTab === 'colours' && (
              <ColoursPanel
                colors={config.colors || {}}
                onChange={(updatedColors) => setConfig({ ...config, colors: updatedColors })}
              />
            )}
            {activeTab === 'page' && (
              <PagePanel
                config={config}
                onChange={(updatedConfig) => setConfig(updatedConfig)}
              />
            )}
          </div>
        </aside>

        {/* Right Live Preview Area */}
        <main className="flex-1 flex flex-col overflow-hidden bg-slate-200">
          {/* Live Preview Controls Header */}
          <div className="bg-slate-100 border-b border-slate-300 px-6 py-2.5 flex items-center justify-between shrink-0 shadow-2xs text-xs">
            <div className="flex items-center gap-4">
              <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                Interactive GST &amp; Data Switches:
              </span>

              {/* 1. GST Intra vs Inter switch */}
              <div className="flex items-center bg-white rounded-lg p-0.5 border border-slate-300 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setIsInterstate(false)}
                  className={`px-3 py-1 rounded-md transition font-bold cursor-pointer ${
                    !isInterstate
                      ? 'bg-purple-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                  }`}
                >
                  Intra-state (CGST + SGST)
                </button>
                <button
                  type="button"
                  onClick={() => setIsInterstate(true)}
                  className={`px-3 py-1 rounded-md transition font-bold cursor-pointer ${
                    isInterstate
                      ? 'bg-purple-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                  }`}
                >
                  Inter-state (IGST)
                </button>
              </div>

              {/* 2. Items Count Switch */}
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-500 font-semibold">Sample Items:</span>
                <div className="flex bg-white rounded-lg p-0.5 border border-slate-300 shadow-2xs">
                  {[1, 3, 12, 40].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setPreviewItemCount(cnt)}
                      className={`px-2.5 py-1 rounded-md text-xs font-bold transition cursor-pointer ${
                        previewItemCount === cnt
                          ? 'bg-slate-800 text-white'
                          : 'text-slate-600 hover:text-slate-950 hover:bg-slate-100'
                      }`}
                    >
                      {cnt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="text-[11px] text-slate-500 font-medium">
              Live Scaled Rendering Preview
            </div>
          </div>

          {/* Scrollable Viewport with Renderer */}
          <div className="flex-1 overflow-y-auto overflow-x-auto p-8 flex justify-center items-start">
            <div className="shadow-2xl rounded-lg bg-white my-4">
              <UniversalInvoiceRenderer
                invoice={liveSampleInvoice}
                config={config}
              />
            </div>
          </div>
        </main>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-2.5 rounded-xl shadow-xl border text-xs font-bold flex items-center gap-2 animate-in slide-in-from-bottom duration-200 ${
            toastMessage.type === 'error'
              ? 'bg-rose-50 text-rose-800 border-rose-300'
              : 'bg-emerald-50 text-emerald-800 border-emerald-300'
          }`}
        >
          {toastMessage.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-600" />
          ) : (
            <Check className="w-4 h-4 text-emerald-600" />
          )}
          <span>{toastMessage.text}</span>
        </div>
      )}

      {/* Save As New Modal */}
      {saveAsModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 animate-in zoom-in-95 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Save As New Personal Template</h3>
            <p className="text-xs text-slate-500">
              Save your customizations as a distinct personal copy. Only you can view or edit this copy.
            </p>
            <input
              type="text"
              value={saveAsName}
              onChange={(e) => setSaveAsName(e.target.value)}
              className="w-full text-xs font-semibold px-3 py-2 rounded-lg border border-slate-300 focus:border-purple-600 outline-none"
              placeholder="e.g. Minimalist Clean B2B"
              autoFocus
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSaveAsModalOpen(false)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveAsNew}
                className="px-4 py-1.5 rounded-lg bg-purple-700 text-white text-xs font-bold hover:bg-purple-800 cursor-pointer"
              >
                Save Copy
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 409 Conflict Modal */}
      {conflictModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 border border-slate-200 space-y-4 animate-in zoom-in-95">
            <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
              <AlertCircle className="w-5 h-5" />
              <span>Version Conflict Detected (409)</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              This template was modified in another session while you were editing. To prevent losing changes, please reload the latest version or save your current edits as a new copy.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setConflictModalOpen(false);
                  setSaveAsName(`${templateName} (Conflict Backup)`);
                  setSaveAsModalOpen(true);
                }}
                className="px-3 py-1.5 rounded-lg border border-purple-200 text-purple-700 bg-purple-50 hover:bg-purple-100 text-xs font-bold cursor-pointer"
              >
                Save As Backup Copy
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold hover:bg-slate-900 cursor-pointer"
              >
                Reload Latest Version
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
