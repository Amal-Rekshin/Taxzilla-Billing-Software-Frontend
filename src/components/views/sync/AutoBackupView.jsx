import { CheckCircle2, Clock, Crown, RefreshCw, ShieldCheck, CloudUpload } from 'lucide-react';
import React, { useState } from 'react';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function AutoBackupView({ onNavigateToSale, onNavigateToPurchase }) {
  const [autoBackupEnabled, setAutoBackupEnabled] = useState(true);
  const [frequency, setFrequency] = useState('Daily');
  const [lastBackupTime, setLastBackupTime] = useState('10/10/2026, 05:30 PM');
  const [notice, setNotice] = useState('');

  const handleBackupNow = () => {
    const timeStr = new Date().toLocaleString('en-IN', { hour12: true });
    setLastBackupTime(timeStr);
    setNotice('Automatic Cloud Backup successfully created!');
    setTimeout(() => setNotice(''), 4000);
  };

  return (
    <div className="flex-1 bg-slate-100/60 font-sans flex flex-col min-h-full">
      {/* Top Controls Header Bar */}
      <TopNavbar
        onNavigateToSale={onNavigateToSale}
        onNavigateToPurchase={onNavigateToPurchase}
      />

      {/* Sub Title Bar */}
      <div className="px-3 sm:px-6 pt-3 shrink-0">
      <PageSectionHeader
        icon={CloudUpload}
        title="Auto Backup"
        badge={<>
          <Crown className="w-4 h-4 text-amber-500 fill-amber-400" aria-label="Premium feature" />
        </>}
        description="Back up your data automatically on a schedule."
      />
      </div>

      {/* Body Content */}
      <div className="flex-1 p-6 max-w-full mx-auto w-full space-y-6">
        
        {notice && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs rounded-lg flex items-center gap-2 shadow-2xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}

        {/* Auto Backup Card */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-6">
          <div className="flex justify-between items-center border-b border-slate-150 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center font-bold">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800">Automatic Cloud Backup</h3>
                <p className="text-xs text-slate-500">Keep your billing data safe by scheduling automatic backups.</p>
              </div>
            </div>

            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={autoBackupEnabled}
                onChange={(e) => setAutoBackupEnabled(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs font-semibold text-slate-700">
            <div className="space-y-2">
              <label className="block text-slate-600 font-bold">Backup Schedule Frequency</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
              >
                <option value="Daily">Daily Backup (Recommended)</option>
                <option value="Weekly">Weekly Backup</option>
                <option value="Monthly">Monthly Backup</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="block text-slate-600 font-bold">Last Backup Status</label>
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between text-slate-800">
                <span className="flex items-center gap-1.5 font-bold">
                  <Clock className="w-3.5 h-3.5 text-slate-400" /> {lastBackupTime}
                </span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">SUCCESS</span>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-150 flex justify-end">
            <button
              onClick={handleBackupNow}
              className="px-6 py-2.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-full shadow-md transition flex items-center gap-2 cursor-pointer active:scale-95"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Backup Now
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
