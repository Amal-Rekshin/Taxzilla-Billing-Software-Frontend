import { AlertTriangle, CheckCircle2, Printer, Settings } from 'lucide-react';
import { useState } from 'react';
import PageSectionHeader from '../../common/PageSectionHeader';
import PrintSettingsTab from '../settings/PrintSettingsTab';
import '../settings/ui/settings-ui.css';

export default function DeveloperSettingsView() {
  const [activeTab, setActiveTab] = useState('print');
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const showNotification = (message, type = 'success') => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback({ type: '', message: '' }), 5000);
  };

  return (
    <div className="mx-auto space-y-6">
      <PageSectionHeader
        tone="dark"
        icon={Settings}
        title="Platform Print Settings & Defaults"
        description="Configure Level 1 platform default print templates, themes, columns, and layouts inherited by Owners, new firms, and accounts."
      />

      {feedback.message && (
        <div
          role="status"
          className={`p-4 rounded-xl border flex items-center gap-3 text-sm ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertTriangle className="w-5 h-5 shrink-0 text-rose-600" />
          ) : (
            <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
          )}
          <span className="font-semibold">{feedback.message}</span>
        </div>
      )}

      <div className="flex items-center gap-2 border-b border-slate-800 overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('print')}
          className={`flex items-center gap-2 px-5 py-3 text-xs font-bold border-b-2 -mb-px transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'print'
              ? 'border-[#85C041] text-[#85C041] bg-slate-900/80'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Printer className="w-4 h-4" />
          Print
        </button>
      </div>

      {activeTab === 'print' && (
        <div className="tz-settings rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5 text-slate-900">
          <PrintSettingsTab
            roleScope="PLATFORM"
            showNotification={(msg) => showNotification(msg, 'success')}
          />
        </div>
      )}
    </div>
  );
}
