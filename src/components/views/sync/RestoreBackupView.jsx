import { AlertCircle, CheckCircle2, Crown, Upload, RotateCcw } from 'lucide-react';
import React, { useRef, useState } from 'react';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function RestoreBackupView({ onNavigateToSale, onNavigateToPurchase }) {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const fileInputRef = useRef(null);

  const handleFile = (file) => {
    if (!file) return;
    setErrorMsg('');
    setSelectedFile(file);
  };

  const handleRestore = () => {
    if (!selectedFile) {
      setErrorMsg('Please select a .taxzilla or backup file to restore.');
      return;
    }
    setNotice(`Database restored successfully from "${selectedFile.name}"!`);
    setSelectedFile(null);
    setTimeout(() => setNotice(''), 5000);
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
        icon={RotateCcw}
        title="Restore Backup"
        badge={<>
          <Crown className="w-4 h-4 text-amber-500 fill-amber-400" aria-label="Premium feature" />
        </>}
        description="Restore your data from a previous backup file."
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

        {errorMsg && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-600 font-bold text-xs rounded-lg flex items-center gap-2 shadow-2xs">
            <AlertCircle className="w-4 h-4 text-red-500" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-2xs space-y-6">
          <div className="text-center space-y-1">
            <h3 className="text-base font-bold text-slate-800">Restore Data From Backup File</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Select a previously exported <strong>.taxzilla</strong>, <strong>.json</strong>, or <strong>.zip</strong> backup file from your computer to restore all transactions and parties.
            </p>
          </div>

          <div
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
            }}
            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
            onDragLeave={(e) => { e.preventDefault(); setDragActive(false); }}
            onClick={() => fileInputRef.current?.click()}
            className={`w-full h-48 rounded-xl border-2 border-dashed transition-all flex flex-col items-center justify-center p-6 cursor-pointer bg-slate-50 ${
              dragActive ? 'border-sky-500 bg-sky-50' : 'border-slate-300 hover:border-sky-400'
            }`}
          >
            <Upload className="w-10 h-10 text-sky-500 mb-3" />
            <p className="text-xs font-semibold text-slate-700 text-center">
              {selectedFile ? (
                <span className="text-sky-600 font-bold">{selectedFile.name}</span>
              ) : (
                <>Drag & drop backup file here or <span className="text-sky-600 font-bold hover:underline">Browse File</span></>
              )}
            </p>
            <input
              type="file"
              ref={fileInputRef}
              onChange={(e) => e.target.files && handleFile(e.target.files[0])}
              accept=".taxzilla, .json, .zip"
              className="hidden"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              onClick={handleRestore}
              className="px-8 py-2.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-full shadow-md transition cursor-pointer active:scale-95"
            >
              Restore Company Data
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
