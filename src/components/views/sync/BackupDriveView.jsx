import { CheckCircle2, CloudUpload, Crown, Cloud } from 'lucide-react';
import React, { useState } from 'react';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function BackupDriveView({ onNavigateToSale, onNavigateToPurchase }) {
  const [isDriveConnected, setIsDriveConnected] = useState(true);
  const [driveAccount, setDriveAccount] = useState('alice@example.com');
  const [notice, setNotice] = useState('');

  const handleDriveBackup = () => {
    setNotice('Data synced and backed up to Google Drive successfully!');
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
        icon={Cloud}
        title="Backup To Drive"
        badge={<>
          <Crown className="w-4 h-4 text-amber-500 fill-amber-400" aria-label="Premium feature" />
        </>}
        description="Save backups of your data to your cloud drive."
      />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 p-6 max-w-full mx-auto w-full space-y-6">
        
        {notice && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs rounded-lg flex items-center gap-2 shadow-2xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{notice}</span>
          </div>
        )}

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-6">
          <div className="flex justify-between items-center border-b border-slate-150 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center font-bold">
                <CloudUpload className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800">Google Drive Cloud Link</h3>
                <p className="text-xs text-slate-500">Automatically sync backup copies directly to your personal Google Drive storage.</p>
              </div>
            </div>

            <span className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-xs font-bold">
              CONNECTED
            </span>
          </div>

          <div className="space-y-2 text-xs font-semibold text-slate-700">
            <label className="block text-slate-600 font-bold">Connected Google Account</label>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex justify-between items-center">
              <span className="font-bold text-slate-800">{driveAccount}</span>
              <button className="text-sky-600 hover:underline font-bold">Switch Account</button>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-150 flex justify-end">
            <button
              onClick={handleDriveBackup}
              className="px-6 py-2.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-full shadow-md transition flex items-center gap-2 cursor-pointer active:scale-95"
            >
              <CloudUpload className="w-4 h-4" /> Upload Backup To Drive
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
