import {
  AlertTriangle,
  Check,
  Lock,
  RefreshCw,
  ShieldCheck,
  CreditCard
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import PageSectionHeader from '../common/PageSectionHeader';

export default function PlansView() {
  const [sub, setSub] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadSubscription = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.subscriptions.getInherited();
      setSub(data);
    } catch (err) {
      console.error('Failed to load inherited subscription:', err);
      setError(err?.response?.data?.message || err?.message || 'Unable to retrieve subscription details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubscription();
  }, []);

  const isExpired = sub?.isExpired || sub?.status === 'EXPIRED';

  return (
    <div className="flex-1 bg-slate-50 p-4 sm:p-6 lg:p-8 overflow-y-auto space-y-6 font-sans">
      {/* Title */}
      <PageSectionHeader
        icon={CreditCard}
        title="Organization Subscription"
        badge={<>
            <span
              className={`text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase ${
                isExpired
                  ? 'bg-rose-100 text-rose-700'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              {isExpired ? 'Expired (Read-Only)' : 'Active (Inherited)'}
            </span>
        </>}
        description="View active plan details, validity, and features inherited from your organization."
        actions={<>
        <button
          type="button"
          onClick={loadSubscription}
          className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition cursor-pointer self-start sm:self-auto"
          title="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#753C8D]' : ''}`} />
        </button>
        </>}
        className="mx-auto"
      />

      {error && (
        <div className="max-w-4xl mx-auto p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Status Card */}
      <div className="max-w-4xl mx-auto bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-slate-100">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-50 text-[#753C8D] text-xs font-bold border border-purple-100">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Master Subscription Inheritance</span>
            </div>
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">
              {sub?.planName || 'Enterprise Master License'}
            </h2>
            <p className="text-xs text-slate-500 max-w-xl">
              Governed by Super Admin ({sub?.superAdminEmail || 'Admin'}). All permissions and quotas are provisioned automatically.
            </p>
          </div>

          <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 min-w-[200px] text-right space-y-1">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Remaining Validity</div>
            <div className="text-2xl font-black text-slate-900">
              {sub?.daysRemaining ?? 30} <span className="text-xs font-normal text-slate-500">days</span>
            </div>
            <div className="text-[11px] text-slate-500">
              {sub?.currentPeriodEnd ? `Valid until ${new Date(sub.currentPeriodEnd).toLocaleDateString()}` : 'Active'}
            </div>
          </div>
        </div>

        {/* Informational Policy Banner */}
        <div className="bg-purple-50/70 border border-purple-200/70 rounded-2xl p-4 text-xs text-purple-900 flex items-start gap-3">
          <Lock className="w-4 h-4 text-[#753C8D] shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <span className="font-bold">Managed Centrally</span>
            <p className="text-purple-700 leading-relaxed text-[11px]">
              Your account inherits full access from your organization's Master Subscription. Subscription renewals, billing, and tier upgrades are managed centrally by your administrator.
            </p>
          </div>
        </div>

        {/* Accessible Capabilities */}
        <div className="space-y-3 pt-2">
          <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Available Features</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700">
            {[
              'Create & manage GST sales invoices and vouchers',
              'Record purchase bills, debit and credit notes',
              'Manage party ledgers and payment receipts',
              'Item catalog with pricing and tax rate rules',
              'Inventory tracking and stock adjustments',
              'Daybook and sales reporting',
            ].map((feature, idx) => (
              <div key={idx} className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{feature}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}