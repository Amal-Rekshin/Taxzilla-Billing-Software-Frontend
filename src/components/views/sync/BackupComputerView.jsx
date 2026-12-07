import { CheckCircle2, Crown, Download, HardDrive } from 'lucide-react';
import React, { useState } from 'react';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function BackupComputerView({ onNavigateToSale, onNavigateToPurchase }) {
  const [backupNotice, setBackupNotice] = useState('');
  const [backupFolder, setBackupFolder] = useState('C:\\TaxzillaBackups\\2026');

  const handleDownloadBackup = () => {
    const backupContent = {
      backupType: 'Local Computer Backup',
      timestamp: new Date().toISOString(),
      firm: 'Taxzilla Taxzilla Enterprise',
      version: '2026.1'
    };

    const blob = new Blob([JSON.stringify(backupContent, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Taxzilla_Computer_Backup_${new Date().toISOString().slice(0, 10)}.taxzilla`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setBackupNotice('Backup file (.taxzilla) downloaded successfully to your computer!');
    setTimeout(() => setBackupNotice(''), 4000);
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
        icon={HardDrive}
        title="Backup To Computer"
        badge={<>
          <Crown className="w-4 h-4 text-amber-500 fill-amber-400" aria-label="Premium feature" />
        </>}
        description="Download a complete backup of your data to this computer."
      />
      </div>

      {/* Main Content Area */}
      <div className="flex-1 p-6 max-w-full mx-auto w-full space-y-6">
        
        {backupNotice && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs rounded-lg flex items-center gap-2 shadow-2xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{backupNotice}</span>
          </div>
        )}

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs space-y-6">
          <div className="flex items-center gap-3 border-b border-slate-150 pb-4">
            <div className="w-10 h-10 rounded-full bg-sky-100 text-sky-600 flex items-center justify-center font-bold">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800">Local Disk Backup</h3>
              <p className="text-xs text-slate-500">Export a complete copy of your invoices, parties, and stock items to your PC hard drive.</p>
            </div>
          </div>

          <div className="space-y-2 text-xs font-semibold text-slate-700">
            <label className="block text-slate-600 font-bold">Default Destination Folder</label>
            <div className="flex gap-3">
              <input
                type="text"
                value={backupFolder}
                onChange={(e) => setBackupFolder(e.target.value)}
                className="flex-1 px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs font-mono text-slate-800 focus:outline-none"
              />
              <button className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition cursor-pointer">
                Change Folder
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-150 flex justify-end">
            <button
              onClick={handleDownloadBackup}
              className="px-6 py-2.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-full shadow-md transition flex items-center gap-2 cursor-pointer active:scale-95"
            >
              <Download className="w-4 h-4" /> Save Local Backup File
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
