import { AlertTriangle, CheckCircle2, Palette } from 'lucide-react';
import { useState } from 'react';
import PageSectionHeader from '../../common/PageSectionHeader';
import PrintSettingsTab from '../settings/PrintSettingsTab';
import '../settings/ui/settings-ui.css';

export default function OwnerInvoiceTemplatesPreview({ isDev = false }) {
  const [feedback, setFeedback] = useState({ type: '', message: '' });

  const showNotification = (message, type = 'success') => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback({ type: '', message: '' }), 5000);
  };

  return (
    <div className="space-y-6" data-testid="owner-invoice-templates-preview">
      <PageSectionHeader
        tone={isDev ? 'dark' : 'light'}
        icon={Palette}
        title={isDev ? 'Invoice Preview & Platform Print Defaults' : 'Invoice Preview & Firm Print Defaults'}
        description={
          isDev
            ? 'Manage Level 1 platform default print settings, invoice layouts, columns, themes, and live preview inherited by Owners, new firms, and accounts.'
            : 'Manage Level 2 default invoice layouts, print sections, themes, and live preview across all your firms or per firm.'
        }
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

      <div
        className={`tz-settings rounded-2xl border p-4 sm:p-5 text-slate-900 ${
          isDev ? 'border-slate-800 bg-slate-50' : 'border-slate-200 bg-slate-50'
        }`}
      >
        <PrintSettingsTab
          roleScope={isDev ? 'PLATFORM' : 'OWNER'}
          showNotification={(msg, type = 'success') => showNotification(msg, type)}
        />
      </div>
    </div>
  );
}
