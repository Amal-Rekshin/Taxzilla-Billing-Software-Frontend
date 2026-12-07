import { Calendar, CheckCircle2, Info, X, CalendarCheck } from 'lucide-react';
import React, { useState } from 'react';
import { formatDateDisplay } from '../../../utils/dateUtils';
import TopNavbar from '../../common/TopNavbar';
import PageSectionHeader from '../../common/PageSectionHeader';

export default function CloseFinancialYearView({ onNavigateToCreateSale, onNavigateToCreatePurchase }) {
  const [closingDate, setClosingDate] = useState(() => formatDateDisplay(new Date()));
  const [showPrefixModal, setShowPrefixModal] = useState(false);
  const [showStartFreshModal, setShowStartFreshModal] = useState(false);
  const [showFaqModal, setShowFaqModal] = useState(false);
  const [successNotice, setSuccessNotice] = useState('');

  const [prefixes, setPrefixes] = useState({
    saleInvoice: 'INV-',
    purchaseBill: 'PUR-',
    estimateQuotation: 'EST-',
    paymentIn: 'REC-'
  });

  const handleSavePrefixes = (e) => {
    e.preventDefault();
    setShowPrefixModal(false);
    setSuccessNotice('Transaction prefixes updated successfully for the new financial year!');
    setTimeout(() => setSuccessNotice(''), 4000);
  };

  const handleConfirmStartFresh = () => {
    // Generate backup JSON download
    const backupData = {
      backupDate: new Date().toISOString(),
      closingDate: closingDate,
      firmName: 'Taxzilla Taxzilla Enterprise',
      version: '2026.1'
    };
    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Taxzilla_Financial_Year_Backup_${closingDate.replace(/\//g, '-')}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setShowStartFreshModal(false);
    setSuccessNotice('Financial Year closed & data backed up successfully!');
    setTimeout(() => setSuccessNotice(''), 5000);
  };

  return (
    <div className="flex-1 bg-slate-50/70 flex flex-col font-sans min-h-screen">
      {/* Top Header Bar */}
      <TopNavbar
        onNavigateToSale={onNavigateToCreateSale}
        onNavigateToPurchase={onNavigateToCreatePurchase}
      />

      {/* Title & Subtitle */}
      <div className="px-3 sm:px-8 pt-3 shrink-0">
      <PageSectionHeader
        icon={CalendarCheck}
        title="Close Books"
        description={<>You can select one of the following ways to <span className="font-bold text-slate-800">Close books</span>.</>}
      />
      </div>

      {successNotice && (
        <div className="mx-8 mt-2 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 font-bold text-xs rounded-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{successNotice}</span>
        </div>
      )}

      {/* Main Grid Content */}
      <div className="p-8 space-y-8 max-w-6xl">
        
        {/* Top Two Options Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          
          {/* Card 1: Restart Transaction Numbers */}
          <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-2xs flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <h2 className="text-base font-bold text-slate-900">Restart Transaction Numbers</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Your data remains as it is in your company and only the invoice prefixes are reset for new Financial Year after closing date.
              </p>

              {/* Information Notice Box */}
              <div className="bg-slate-100/90 border border-slate-200 p-3 rounded-md text-[11px] text-slate-700 leading-normal flex items-start gap-2">
                <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  Invoice prefixes cannot start from 0 and special characters (*, #, @, !, &, % etc.) are not allowed.
                </span>
              </div>
            </div>

            <div>
              <button
                onClick={() => setShowPrefixModal(true)}
                className="px-6 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-full shadow-md transition cursor-pointer active:scale-95"
              >
                Change Prefixes
              </button>
            </div>
          </div>

          {/* Card 2: Backup all data and start fresh */}
          <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-2xs flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <h2 className="text-base font-bold text-slate-900">Backup all data and start fresh.</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                All the transaction data upto the closing date will be backed up and removed from company to start all fresh. You can always access your data from the backup.
              </p>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Select Closing Date</label>
                <div className="relative w-48">
                  <input
                    type="text"
                    value={closingDate}
                    onChange={(e) => setClosingDate(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded text-xs font-bold text-slate-800 focus:outline-none focus:border-sky-500"
                  />
                  <Calendar className="w-4 h-4 absolute right-2.5 top-2 text-slate-400 pointer-events-none" />
                </div>
              </div>
            </div>

            <div>
              <button
                onClick={() => setShowStartFreshModal(true)}
                className="px-6 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded-full shadow-md transition cursor-pointer active:scale-95"
              >
                Start Fresh
              </button>
            </div>
          </div>

        </div>

        {/* Bottom Section: YouTube Tutorial Banner */}
        <div className="bg-white rounded-lg border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 font-bold text-slate-800 text-xs">
            Watch how to do Close Books in Taxzilla.
          </div>

          {/* Video Banner Mockup */}
          <div className="relative w-full h-100 bg-rose-50/90 overflow-hidden flex items-center justify-center group cursor-pointer">
            {/* Banner Background Graphic */}
            {/* <div className="absolute inset-0 bg-gradient-to-r from-rose-900 via-rose-800 to-amber-900 opacity-90"></div> */}

              <iframe src="https://www.youtube.com/embed/qxkdmRLxWOw?si=LA6BJmEXgC176xo-" title="YouTube video player" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
              className="w-full h-full" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
            
            {/* <div className="relative z-10 max-w-2xl text-center px-6 space-y-4">
              <div className="inline-flex items-center gap-2 bg-black/40 text-white text-xs px-3 py-1 rounded-full backdrop-blur-xs">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                <span>Taxzilla App - Billing & Invoicing Software</span>
              </div>

              <h3 className="text-3xl font-extrabold text-white tracking-tight drop-shadow-md">
                How To Close<br />
                <span className="text-rose-400">Financial Year 2026</span> In Taxzilla
              </h3>

              <div className="pt-2 flex justify-center">
                <div className="w-16 h-12 bg-rose-600 group-hover:bg-rose-500 rounded-2xl flex items-center justify-center shadow-lg transition-transform duration-200 group-hover:scale-110">
                  <Play className="w-7 h-7 text-white fill-white ml-0.5" />
                </div>
              </div>

              <div className="text-[11px] text-white/80 pt-2 font-medium">
                Watch on <span className="bg-red-600 text-white font-bold px-1.5 py-0.5 rounded text-[10px]">YouTube</span>
              </div>
            </div> */}
          </div>
        </div>

        {/* Footer Link */}
        <div className="text-center pt-2 pb-6">
          <button
            onClick={() => setShowFaqModal(true)}
            className="text-xs font-bold text-sky-600 hover:text-sky-700 hover:underline cursor-pointer"
          >
            Not sure how to close your books? <span className="font-semibold text-slate-700">View Frequent Asked Questions</span>
          </button>
        </div>

      </div>

      {/* Change Prefixes Modal */}
      {showPrefixModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-800">Configure Financial Year Prefixes</h3>
              <button onClick={() => setShowPrefixModal(false)} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>

            <form onSubmit={handleSavePrefixes} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Sale Invoice Prefix</label>
                <input
                  type="text"
                  value={prefixes.saleInvoice}
                  onChange={(e) => setPrefixes({ ...prefixes, saleInvoice: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded font-semibold text-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Purchase Bill Prefix</label>
                <input
                  type="text"
                  value={prefixes.purchaseBill}
                  onChange={(e) => setPrefixes({ ...prefixes, purchaseBill: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded font-semibold text-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Estimate / Quotation Prefix</label>
                <input
                  type="text"
                  value={prefixes.estimateQuotation}
                  onChange={(e) => setPrefixes({ ...prefixes, estimateQuotation: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded font-semibold text-slate-800"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowPrefixModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold rounded shadow-sm"
                >
                  Save Prefixes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Start Fresh Confirmation Modal */}
      {showStartFreshModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-800">Confirm Close Financial Year</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Are you sure you want to close books up to <span className="font-bold text-slate-900">{closingDate}</span>? An automatic backup file will be created and saved to your device.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setShowStartFreshModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmStartFresh}
                className="px-5 py-2 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded shadow-sm"
              >
                Confirm & Start Fresh
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FAQ Modal */}
      {showFaqModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg p-6 space-y-4">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-800">Frequently Asked Questions</h3>
              <button onClick={() => setShowFaqModal(false)} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3 text-xs text-slate-600 max-h-80 overflow-y-auto pr-1">
              <div>
                <h4 className="font-bold text-slate-800">Q: Will my item stock balances reset?</h4>
                <p>No, closing financial year carries forward your current stock balances automatically.</p>
              </div>
              <div>
                <h4 className="font-bold text-slate-800">Q: How can I access previous year's invoices?</h4>
                <p>Previous data is stored safely in your backup file which can be restored anytime from Restore Backup menu.</p>
              </div>
            </div>
            <div className="text-right pt-2 border-t border-slate-200">
              <button onClick={() => setShowFaqModal(false)} className="px-4 py-1.5 bg-[#753c8d] hover:bg-[#632d78] text-white font-bold text-xs rounded cursor-pointer">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
