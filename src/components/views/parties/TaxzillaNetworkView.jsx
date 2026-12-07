import { ArrowRight, Globe, Share2, ShieldCheck, Sparkles } from "lucide-react";
import TopNavbar from "../../common/TopNavbar";
import PageSectionHeader from '../../common/PageSectionHeader';

export default function TaxzillaNetworkView({ onNavigateToSale, onNavigateToCreatePurchase }) {
  return (
    <div className="flex flex-col h-full bg-slate-50">
      <TopNavbar
        showSearch={false}
        showAddSale={false}
        showAddPurchase={false}
        rightActions={
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold px-2.5 py-1 bg-purple-50 text-purple-700 rounded-full border border-purple-200">
              Network Beta
            </span>
          </div>
        }
      />

      <div className="px-3 sm:px-6 pt-3 shrink-0">
        <PageSectionHeader
          icon={Globe}
          title="Taxzilla Network"
          description="Connect with other businesses on Taxzilla to exchange invoices and orders directly."
        />
      </div>

      <div className="flex-1 overflow-y-auto p-8 flex items-center justify-center">
        <div className="max-w-xl w-full bg-white rounded-2xl border border-slate-200/90 shadow-sm p-8 text-center space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center mx-auto shadow-inner">
            <Globe className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-bold text-slate-800 tracking-tight">
              Taxzilla Business Network
            </h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              Connect seamlessly with verified suppliers, distributors, and buyers across the nationwide Taxzilla ecosystem. Exchange e-invoices, auto-reconcile ledgers, and build trusted trade credit.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left pt-2">
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <div className="text-xs font-bold text-slate-800">Verified Parties</div>
              <div className="text-[11px] text-slate-500">GSTIN verified counterparties</div>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
              <Share2 className="w-4 h-4 text-blue-600" />
              <div className="text-xs font-bold text-slate-800">Instant Sync</div>
              <div className="text-[11px] text-slate-500">Real-time ledger matching</div>
            </div>
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
              <Sparkles className="w-4 h-4 text-purple-600" />
              <div className="text-xs font-bold text-slate-800">Credit Score</div>
              <div className="text-[11px] text-slate-500">Faster trade financing</div>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
            >
              <span>Join Network Waitlist</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
