import {
  AlertCircle,
  Building2,
  Check,
  Edit3,
  Layers,
  Palette,
  Printer,
  Search,
  Trash2
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import UniversalInvoiceRenderer, { printTemplateSample } from '../UniversalInvoiceRenderer';
import { applyTemplateToFirm } from '../templateConfig';
import { PRESET_TEMPLATES } from '../presets';
import { generateSampleInvoice } from '../sampleInvoice';

export default function InvoiceTemplateGallery() {
  const navigate = useNavigate();
  const { hasPermission, user } = useAuth();

  const canCustomize = hasPermission('TEMPLATE_CUSTOMIZE');
  const canManageFirm = hasPermission('TEMPLATE_MANAGE_FIRM');

  const [templates, setTemplates] = useState([]);
  const [firmDefaultId, setFirmDefaultId] = useState(null);
  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'system' | 'firm' | 'personal'
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState(null);

  const sampleBill = useMemo(() => generateSampleInvoice(3, false), []);

  const triggerToast = (msg, type = 'success') => {
    setToastMessage({ text: msg, type });
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [listRes, firmDefRes] = await Promise.allSettled([
        api.invoiceTemplates.list(),
        api.invoiceTemplates.getFirmDefault(),
      ]);

      if (listRes.status === 'fulfilled' && Array.isArray(listRes.value)) {
        setTemplates(listRes.value.length > 0 ? listRes.value : PRESET_TEMPLATES);
      } else {
        setTemplates(PRESET_TEMPLATES);
      }

      if (firmDefRes.status === 'fulfilled' && firmDefRes.value?.templateId) {
        setFirmDefaultId(firmDefRes.value.templateId);
      }
    } catch (err) {
      console.warn('Error loading gallery data:', err);
      setTemplates(PRESET_TEMPLATES);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Filtered & grouped
  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      const matchesSearch =
        (t.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (t.description || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (t.presetKey || '').toLowerCase().includes(searchQuery.toLowerCase());

      if (!matchesSearch) return false;

      if (activeTab === 'system') {
        return Boolean(t.isSystem || t.presetKey || !t.firmId);
      }
      if (activeTab === 'personal') {
        return Boolean(t.userId && (!user || t.userId === user.id) && !t.isSystem);
      }
      if (activeTab === 'firm') {
        return Boolean(t.firmId && !t.userId && !t.isSystem);
      }
      return true;
    });
  }, [templates, activeTab, searchQuery, user]);

  const handleCustomize = (tpl) => {
    navigate(`/templates/${tpl.presetKey || tpl.id}/designer`, {
      state: { template: tpl },
    });
  };

  // Saved into the firm's print settings (Settings → Print), which every preview, print and PDF uses.
  const handleSetFirmDefault = async (tpl) => {
    if (!canManageFirm) {
      triggerToast('Permission TEMPLATE_MANAGE_FIRM required', 'error');
      return;
    }
    if (!window.confirm(`Use "${tpl.name}" for this firm's sales invoices? Columns, colours and layout of the sales invoice are replaced in Settings → Print.`)) return;
    try {
      await applyTemplateToFirm(tpl);
      if (tpl.id && !String(tpl.id).startsWith('preset-')) {
        await api.invoiceTemplates.setFirmDefault(tpl.id).then(() => setFirmDefaultId(tpl.id)).catch(() => {});
      }
      triggerToast(`"${tpl.name}" is now used for this firm's sales invoices.`);
    } catch (err) {
      triggerToast(err.message || 'The template could not be applied', 'error');
    }
  };

  const handleDelete = async (tpl) => {
    if (tpl.isSystem || tpl.presetKey) {
      triggerToast('System presets cannot be deleted', 'error');
      return;
    }
    if (!window.confirm(`Delete personal template "${tpl.name}"?`)) return;

    try {
      await api.invoiceTemplates.delete(tpl.id);
      setTemplates((prev) => prev.filter((t) => t.id !== tpl.id));
      triggerToast(`Template "${tpl.name}" deleted`);
    } catch (err) {
      triggerToast(err.message || 'Failed deleting template', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-800">
      {/* 1. Header */}
      <header className="bg-white border-b border-slate-200 px-8 py-5 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-purple-700">
              <Palette className="w-5 h-5" />
              <span className="text-xs font-bold uppercase tracking-wider">Document Designer</span>
            </div>
            <h1 className="text-xl font-black text-slate-900 mt-1">
              Invoice Template Gallery
            </h1>
            <p className="text-xs text-slate-500 mt-0.5 max-w-xl">
              Choose from 8 professional layouts, customize columns and brand palettes, or craft personalized templates for your business.
            </p>
          </div>

          {/* Quick Search */}
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search templates, styles..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-purple-600 outline-none transition"
            />
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-2 mt-6 border-b border-slate-200 text-xs font-bold">
          <button
            type="button"
            onClick={() => setActiveTab('all')}
            className={`pb-2.5 px-3 border-b-2 transition cursor-pointer ${
              activeTab === 'all'
                ? 'border-purple-600 text-purple-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            All Templates ({templates.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('system')}
            className={`pb-2.5 px-3 border-b-2 transition cursor-pointer ${
              activeTab === 'system'
                ? 'border-purple-600 text-purple-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            System Presets (8)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('personal')}
            className={`pb-2.5 px-3 border-b-2 transition cursor-pointer ${
              activeTab === 'personal'
                ? 'border-purple-600 text-purple-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            My Personal Copies
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('firm')}
            className={`pb-2.5 px-3 border-b-2 transition cursor-pointer ${
              activeTab === 'firm'
                ? 'border-purple-600 text-purple-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Shared Firm Templates
          </button>
        </div>
      </header>

      {/* 2. Grid of Cards with Live Rendered Thumbnails */}
      <main className="flex-1 p-8 overflow-y-auto">
        {filteredTemplates.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-300">
            <Layers className="w-10 h-10 text-slate-400 mx-auto mb-2 opacity-60" />
            <h3 className="text-sm font-bold text-slate-700">No templates found</h3>
            <p className="text-xs text-slate-500 mt-1">Try refining your search query or reset tab filters</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {filteredTemplates.map((tpl) => {
              const isFirmDef = tpl.id === firmDefaultId || (tpl.presetKey && tpl.presetKey === firmDefaultId);
              const isSystem = tpl.isSystem || tpl.presetKey || !tpl.firmId;
              const config = tpl.configJson || tpl;

              return (
                <div
                  key={tpl.id || tpl.presetKey}
                  className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:shadow-md transition flex flex-col group"
                >
                  {/* Thumbnail Scaled Live Renderer */}
                  <div className="h-64 bg-slate-100 overflow-hidden relative flex items-start justify-center p-3 border-b border-slate-100">
                    <div
                      className="origin-top pointer-events-none select-none transition-transform duration-200 group-hover:scale-[0.31]"
                      style={{ transform: 'scale(0.28)' }}
                    >
                      <UniversalInvoiceRenderer
                        invoice={sampleBill}
                        config={config}
                        scale={1}
                      />
                    </div>

                    {/* Default Badges */}
                    <div className="absolute top-3 left-3 flex flex-col gap-1 z-10">
                      {isFirmDef && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white shadow-xs flex items-center gap-1">
                          <Building2 className="w-2.5 h-2.5" />
                          <span>Firm Default</span>
                        </span>
                      )}
                      {isSystem && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-900/80 text-white backdrop-blur-xs">
                          Preset
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Card Content & Details */}
                  <div className="p-4 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-slate-900 group-hover:text-purple-700 transition">
                          {tpl.name}
                        </h3>
                        <span className="text-[10px] font-mono font-semibold uppercase px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded">
                          {config.paperSize || 'A4'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                        {tpl.description || 'Custom tailored invoice template layout'}
                      </p>
                    </div>

                    {/* Action Bar */}
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1">
                        {canCustomize && (
                          <button
                            type="button"
                            onClick={() => handleCustomize(tpl)}
                            className="px-3 py-1.5 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                            title="Open in visual template designer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Customize</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => printTemplateSample(sampleBill, config)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                          title="Print test document"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1">
                        {!isSystem && (
                          <button
                            type="button"
                            onClick={() => handleDelete(tpl)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                            title="Delete personal copy"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}

                        {canManageFirm && (
                          <button
                            type="button"
                            onClick={() => handleSetFirmDefault(tpl)}
                            className={`p-1.5 rounded-lg transition cursor-pointer ${
                              isFirmDef
                                ? 'text-indigo-600 bg-indigo-50'
                                : 'text-slate-400 hover:text-indigo-600 hover:bg-slate-100'
                            }`}
                            title="Use for this firm's sales invoices"
                          >
                            <Building2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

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
    </div>
  );
}
