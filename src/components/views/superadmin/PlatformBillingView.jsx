import {
  AlertTriangle,
  Building,
  Check,
  CheckCircle,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Wallet,
  X
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import api from '../../../services/api';
import SearchableOrgSelect from '../../common/SearchableOrgSelect';
import PlatformPaymentsView from './PlatformPaymentsView';
import PageSectionHeader from '../../common/PageSectionHeader';
import { warnUnlessExpected } from '../../../utils/logger';

export default function PlatformBillingView() {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'payments' ? 'payments' : 'invoices';
  const [activeTab, setActiveTab] = useState(initialTab); // 'invoices' | 'creditNotes' | 'payments'
  const [invoices, setInvoices] = useState([]);
  const [creditNotes, setCreditNotes] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [downloadingId, setDownloadingId] = useState(null);
  const [feedback, setFeedback] = useState({ type: '', message: '' });
  const [paymentsRefreshKey, setPaymentsRefreshKey] = useState(0);

  // Record Offline Payment Modal State
  const [offlineModalOpen, setOfflineModalOpen] = useState(false);
  const [offlineError, setOfflineError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [offlineForm, setOfflineForm] = useState({
    organizationId: '',
    planId: '',
    billingCycle: 'YEARLY',
    amount: '',
    paymentMethod: 'BANK_TRANSFER',
    paymentReference: '',
    notes: '',
    superAdminPassword: '',
  });

  const isOwner = typeof window !== 'undefined' && window.location.pathname.startsWith('/owner');

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const billingInvoicesApi = isOwner ? (api.owner?.billing?.invoices || api.super.billing.invoices) : api.super.billing.invoices;
      const billingCreditNotesApi = isOwner ? (api.owner?.billing?.creditNotes || api.super.billing.creditNotes) : api.super.billing.creditNotes;
      const plansListPromise = (isOwner && api.owner?.plans?.list)
        ? api.owner.plans.list().catch(() => api.super.billing.plans.list().catch(() => []))
        : api.super.billing.plans.list().catch(() => []);
      const superAdminsPromise = (isOwner && api.owner?.superAdmins?.list)
        ? api.owner.superAdmins.list({ size: 100, unpaged: true }).catch(() => ({ items: [] }))
        : Promise.resolve({ items: [] });

      const [invData, cnData, adminsData, saData, plansData] = await Promise.all([
        billingInvoicesApi.list().catch((e) => {
          warnUnlessExpected('Invoices load warning:', e);
          return [];
        }),
        billingCreditNotesApi.list().catch((e) => {
          warnUnlessExpected('Credit notes load warning:', e);
          return [];
        }),
        api.super.admins.list({ size: 100 }).catch(() => ({ content: [] })),
        superAdminsPromise,
        plansListPromise,
      ]);

      const saItems = Array.isArray(saData?.items) ? saData.items : (Array.isArray(saData) ? saData : []);
      const orgItems = Array.isArray(adminsData?.content) ? adminsData.content : (Array.isArray(adminsData) ? adminsData : []);
      const mappedSuperAdmins = saItems.map((sa) => ({
        id: sa.id,
        orgId: sa.organizationId || sa.id,
        userId: sa.id,
        targetType: 'SUPER_ADMIN',
        orgName: sa.name || sa.email || 'Super Admin',
        orgCode: 'SUPER_ADMIN',
        adminName: sa.name,
        adminEmail: sa.email,
      }));
      const seenIds = new Set(mappedSuperAdmins.map((x) => x.orgId));
      const mergedTargets = [
        ...mappedSuperAdmins,
        ...orgItems
          .filter((o) => !seenIds.has(o.orgId || o.id))
          .map((o) => ({ ...o, targetType: 'ORG' })),
      ];

      setInvoices(Array.isArray(invData) ? invData : invData?.content || []);
      setCreditNotes(Array.isArray(cnData) ? cnData : cnData?.content || []);
      setAdmins(mergedTargets);
      setPlans((Array.isArray(plansData) ? plansData : []).filter((p) => p.status !== 'ARCHIVED'));
    } catch (err) {
      console.error('Failed to load platform billing data:', err);
      setError(err?.message || 'Failed to load billing documents');
    } finally {
      setLoading(false);
    }
  }, [isOwner]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDownloadInvoicePdf = async (invoice) => {
    try {
      setDownloadingId(invoice.id);
      const blob = await (isOwner && api.owner?.billing?.invoices
        ? api.owner.billing.invoices.downloadPdf(invoice.id)
        : api.super.billing.invoices.downloadPdf(invoice.id));
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Invoice_${(invoice.invoiceNo || 'taxzilla').replace(/\//g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(err?.response?.data?.message || err?.message || 'Failed to download invoice PDF');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadCreditNotePdf = async (cn) => {
    try {
      setDownloadingId(cn.id);
      const blob = await (isOwner && api.owner?.billing?.creditNotes
        ? api.owner.billing.creditNotes.downloadPdf(cn.id)
        : api.super.billing.creditNotes.downloadPdf(cn.id));
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CreditNote_${(cn.cnNo || 'taxzilla').replace(/\//g, '_')}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(err?.response?.data?.message || err?.message || 'Failed to download credit note PDF');
    } finally {
      setDownloadingId(null);
    }
  };

  // Plan selection auto-calculation
  const handlePlanChange = (planId, cycle = offlineForm.billingCycle) => {
    const selected = plans.find((p) => p.id === planId);
    let amount = offlineForm.amount;
    if (selected) {
      amount = cycle === 'YEARLY'
        ? (selected.priceYearly || selected.yearlyPrice || '')
        : (selected.priceMonthly || selected.monthlyPrice || '');
    }
    setOfflineForm((prev) => ({
      ...prev,
      planId,
      billingCycle: cycle,
      amount: amount ? String(amount) : prev.amount,
    }));
  };

  const handleCycleChange = (cycle) => {
    handlePlanChange(offlineForm.planId, cycle);
  };

  // Handle Record Offline Payment Submit
  const handleRecordOffline = async (e) => {
    e.preventDefault();
    setOfflineError(null);
    const rawOrgId = offlineForm.organizationId;
    if (!rawOrgId) {
      setOfflineError('Please select a target Super Admin or organization.');
      return;
    }
    const matchedAdmin = admins.find(
      (adm) =>
        (adm.orgId || adm.id) === rawOrgId ||
        adm.userId === rawOrgId ||
        adm.orgCode === rawOrgId ||
        `(${adm.orgCode})` === rawOrgId
    );
    const orgId = matchedAdmin?.orgId || matchedAdmin?.id || rawOrgId;

    if (!offlineForm.planId) {
      setOfflineError('Please select a subscription plan.');
      return;
    }
    if (!offlineForm.amount || Number(offlineForm.amount) <= 0) {
      setOfflineError('Please enter a valid received amount.');
      return;
    }
    if (!offlineForm.paymentReference?.trim()) {
      setOfflineError('Please enter a transaction reference or cheque number.');
      return;
    }
    if (!offlineForm.superAdminPassword?.trim()) {
      setOfflineError('Step-up password is required to record offline revenue and issue invoice.');
      return;
    }

    try {
      setSubmitting(true);
      // Obtain step-up token
      const stepUpRes = await api.auth.stepUp(offlineForm.superAdminPassword.trim());
      const stepUpToken = stepUpRes?.stepUpToken || stepUpRes?.token;

      const idempotencyKey = `offline-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

      const selectedPlan = plans.find((pl) => pl.id === offlineForm.planId);
      const planVersionId = selectedPlan?.versionId || selectedPlan?.latestVersion?.id || null;

      const payload = {
        ...(matchedAdmin?.targetType === 'SUPER_ADMIN' ? { userId: matchedAdmin.userId } : {}),
        orgId,
        organizationId: matchedAdmin?.targetType === 'SUPER_ADMIN' && matchedAdmin.orgId === matchedAdmin.userId ? null : orgId,
        planId: offlineForm.planId,
        planVersionId,
        cycle: offlineForm.billingCycle,
        billingCycle: offlineForm.billingCycle,
        amount: Number(offlineForm.amount),
        method: offlineForm.paymentMethod,
        paymentMethod: offlineForm.paymentMethod,
        bankReference: offlineForm.paymentReference,
        paymentReference: offlineForm.paymentReference,
        notes: offlineForm.notes,
      };

      const recordFn = isOwner && api.owner?.billing?.payments?.recordOffline
        ? api.owner.billing.payments.recordOffline
        : api.super.billing.payments.recordOffline;

      const result = await recordFn(payload, stepUpToken, idempotencyKey);
      setOfflineModalOpen(false);
      setOfflineError(null);
      setOfflineForm({
        organizationId: '',
        planId: '',
        billingCycle: 'YEARLY',
        amount: '',
        paymentMethod: 'BANK_TRANSFER',
        paymentReference: '',
        notes: '',
        superAdminPassword: '',
      });

      setFeedback({
        type: 'success',
        message: `Offline payment of ₹${formatCurrency(payload.amount)} recorded successfully! Invoice ${result?.invoiceNo || 'generated'} is now active.`,
      });
      setTimeout(() => setFeedback({ type: '', message: '' }), 6000);

      setPaymentsRefreshKey((k) => k + 1);
      await loadData();
    } catch (err) {
      setOfflineError(err?.response?.data?.message || err?.message || 'Failed to record offline payment');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredInvoices = invoices.filter((inv) => {
    const q = searchQuery.toLowerCase();
    const invNo = (inv.invoiceNo || '').toLowerCase();
    const orgName = (inv.orgName || inv.organizationName || '').toLowerCase();
    const orgCode = (inv.orgCode || '').toLowerCase();
    return invNo.includes(q) || orgName.includes(q) || orgCode.includes(q);
  });

  const filteredCreditNotes = creditNotes.filter((cn) => {
    const q = searchQuery.toLowerCase();
    const cnNo = (cn.cnNo || '').toLowerCase();
    const orgName = (cn.organizationName || cn.orgName || '').toLowerCase();
    const origNo = (cn.invoiceNo || cn.originalInvoiceNo || '').toLowerCase();
    return cnNo.includes(q) || orgName.includes(q) || origNo.includes(q);
  });

  // Calculate summary metrics
  const totalInvoicedAmount = invoices.reduce((sum, inv) => sum + Number(inv.total ?? inv.totalAmount ?? 0), 0);
  const totalTaxAmount = invoices.reduce((sum, inv) => {
    const cgst = Number(inv.cgst || 0);
    const sgst = Number(inv.sgst || 0);
    const igst = Number(inv.igst || 0);
    return sum + cgst + sgst + igst;
  }, 0);
  const totalRefundAmount = creditNotes.reduce((sum, cn) => sum + Number(cn.total ?? cn.totalAmount ?? 0), 0);
  const netRevenue = totalInvoicedAmount - totalRefundAmount;

  const formatCurrency = (val) => {
    return Number(val || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <PageSectionHeader
        icon={FileSpreadsheet}
        title="Platform Invoices &amp; Credit Notes"
        badge={<>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#85C041]/15 text-[#4e7420] border border-[#85C041]/30">
                GST Ready
              </span>
        </>}
        description="Gap-free sequential GST Tax Invoices and Credit Notes issued to tenant organizations."
        actions={<>
          <button
            type="button"
            onClick={() => {
              setOfflineError(null);
              setOfflineModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white shadow-md transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#85C041]" />
            <span>Record Offline Payment &amp; Issue Invoice</span>
          </button>

          <button
            type="button"
            onClick={loadData}
            className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition cursor-pointer shadow-2xs"
            title="Refresh billing documents"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#753C8D]' : ''}`} />
          </button>
        </>}
      />

      {/* Feedback Banner */}
      {feedback.message && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 text-xs font-medium animate-in fade-in ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-[#85C041]/15 border border-[#85C041]/30 text-[#43641e]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {feedback.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <CheckCircle className="w-4 h-4 text-[#85C041] shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback({ type: '', message: '' })}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Invoices</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{invoices.length}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Sequential tax documents</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">Total Invoiced (₹)</div>
          <div className="text-2xl font-black text-emerald-700 mt-1 font-mono">₹{formatCurrency(totalInvoicedAmount)}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Gross subscription revenue</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">GST Collected (₹)</div>
          <div className="text-2xl font-black text-blue-700 mt-1 font-mono">₹{formatCurrency(totalTaxAmount)}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">CGST, SGST &amp; IGST breakdown</div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-[#753C8D] uppercase tracking-wider">Net Realized (₹)</div>
          <div className="text-2xl font-black text-[#753C8D] mt-1 font-mono">₹{formatCurrency(netRevenue)}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">After credit notes &amp; refunds</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 overflow-x-auto pb-px">
        <button
          onClick={() => setActiveTab('invoices')}
          className={`px-5 py-3 text-xs font-bold border-b-2 transition whitespace-nowrap flex items-center gap-2 cursor-pointer ${
            activeTab === 'invoices'
              ? 'border-[#753C8D] text-[#753C8D]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FileText className="w-4 h-4 shrink-0" />
          <span>GST Tax Invoices ({invoices.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('creditNotes')}
          className={`px-5 py-3 text-xs font-bold border-b-2 transition whitespace-nowrap flex items-center gap-2 cursor-pointer ${
            activeTab === 'creditNotes'
              ? 'border-[#753C8D] text-[#753C8D]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <RotateCcw className="w-4 h-4 shrink-0" />
          <span>Credit Notes ({creditNotes.length})</span>
        </button>
        <button
          onClick={() => setActiveTab('payments')}
          className={`px-5 py-3 text-xs font-bold border-b-2 transition whitespace-nowrap flex items-center gap-2 cursor-pointer ${
            activeTab === 'payments'
              ? 'border-[#753C8D] text-[#753C8D]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Wallet className="w-4 h-4 shrink-0" />
          <span>Payments &amp; Refunds</span>
        </button>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1 bg-white border border-rose-200 text-rose-800 rounded-lg hover:bg-rose-100 font-bold transition cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Search Bar */}
      {activeTab !== 'payments' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-3.5 flex items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder={activeTab === 'invoices' ? 'Search invoice number, org code or name...' : 'Search CN number, invoice or org...'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#753C8D]/20 focus:border-[#753C8D] text-slate-800 font-medium"
            />
          </div>
        </div>
      )}

      {/* PAYMENTS & REFUNDS TAB */}
      {activeTab === 'payments' && (
        <div className="mt-2">
          <PlatformPaymentsView
            embedded={true}
            refreshKey={paymentsRefreshKey}
            onMutated={loadData}
          />
        </div>
      )}

      {/* INVOICES TABLE */}
      {activeTab === 'invoices' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">
                  <th className="py-3.5 px-4">Invoice No</th>
                  <th className="py-3.5 px-4">Target Organization</th>
                  <th className="py-3.5 px-4">Issue Date</th>
                  <th className="py-3.5 px-4">Taxable Value</th>
                  <th className="py-3.5 px-4">GST Breakdown</th>
                  <th className="py-3.5 px-4">Total Amount</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right pr-6">PDF Document</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-purple-50/30 transition">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">{inv.invoiceNo}</td>
                    <td className="py-3.5 px-4">
                      {inv.organizationId || inv.orgCode === 'SUPER_ADMIN' ? (
                        <Link
                          to={isOwner ? (inv.orgCode === 'SUPER_ADMIN' ? '/owner/super-admins' : '/owner/admin-ownership') : `/super-admin/admins/${inv.organizationId}`}
                          className="font-bold text-slate-900 hover:text-[#753C8D] hover:underline inline-flex items-center gap-1.5"
                        >
                          <Building className="w-3.5 h-3.5 text-[#753C8D] shrink-0" />
                          <span>{inv.orgName || inv.organizationName || 'Tenant'}</span>
                          {inv.orgCode && (
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-purple-50 text-[#753C8D] font-bold border border-purple-200">
                              {inv.orgCode}
                            </span>
                          )}
                        </Link>
                      ) : (
                        <div className="font-bold text-slate-800">{inv.orgName || inv.organizationName || 'Tenant'}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 font-mono text-[11px]">
                      {inv.issueDate || inv.invoiceDate || '—'}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-700">
                      ₹{formatCurrency(inv.taxableValue ?? inv.subtotal ?? 0)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                      {Number(inv.igst || 0) > 0 ? (
                        <span className="font-mono">IGST: ₹{formatCurrency(inv.igst)}</span>
                      ) : (
                        <span className="font-mono">
                          CGST: ₹{formatCurrency(inv.cgst || 0)} + SGST: ₹{formatCurrency(inv.sgst || 0)}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-black font-mono text-sm text-slate-900">
                      ₹{formatCurrency(inv.total ?? inv.totalAmount ?? 0)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#85C041]/15 text-[#476a21] border border-[#85C041]/30">
                        <CheckCircle className="w-3 h-3 text-[#85C041]" />
                        <span>{inv.status || 'PAID'}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right pr-6">
                      <button
                        type="button"
                        disabled={downloadingId === inv.id}
                        onClick={() => handleDownloadInvoicePdf(inv)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#753C8D] hover:bg-purple-50 border border-purple-200 rounded-xl transition cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{downloadingId === inv.id ? 'Generating...' : 'Download PDF'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredInvoices.length === 0 && (
                  <tr>
                    <td colSpan="8" className="py-16 text-center text-slate-500">
                      <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                      <p className="font-bold text-slate-800 text-sm">No tax invoices found matching your criteria</p>
                      <p className="text-xs text-slate-400 mt-1 mb-5 max-w-md mx-auto">
                        Invoices are generated automatically whenever a tenant pays or an offline payment is recorded.
                      </p>
                      <button
                        type="button"
                        onClick={() => setOfflineModalOpen(true)}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-bold rounded-xl shadow-md transition cursor-pointer"
                      >
                        <Plus className="w-4 h-4 text-[#85C041]" />
                        <span>Record Offline Payment &amp; Issue Invoice</span>
                      </button>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CREDIT NOTES TABLE */}
      {activeTab === 'creditNotes' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider text-[11px] border-b border-slate-200">
                  <th className="py-3.5 px-4">Credit Note No</th>
                  <th className="py-3.5 px-4">Original Invoice</th>
                  <th className="py-3.5 px-4">Reason</th>
                  <th className="py-3.5 px-4">Refund Amount</th>
                  <th className="py-3.5 px-4">Created Date</th>
                  <th className="py-3.5 px-4 text-right pr-6">PDF Document</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCreditNotes.map((cn) => (
                  <tr key={cn.id} className="hover:bg-rose-50/20 transition">
                    <td className="py-3.5 px-4 font-mono font-bold text-rose-700">{cn.cnNo}</td>
                    <td className="py-3.5 px-4 font-mono text-slate-700">{cn.invoiceNo || '—'}</td>
                    <td className="py-3.5 px-4 text-slate-600 text-[11px]">{cn.reason || 'Refund'}</td>
                    <td className="py-3.5 px-4 font-black font-mono text-sm text-rose-600">
                      ₹{formatCurrency(cn.total ?? cn.totalAmount ?? 0)}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                      {cn.createdAt ? new Date(cn.createdAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="py-3.5 px-4 text-right pr-6">
                      <button
                        type="button"
                        disabled={downloadingId === cn.id}
                        onClick={() => handleDownloadCreditNotePdf(cn)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-xl transition cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{downloadingId === cn.id ? 'Generating...' : 'Download PDF'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredCreditNotes.length === 0 && (
                  <tr>
                    <td colSpan="6" className="py-16 text-center text-slate-500">
                      <RotateCcw className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                      <p className="font-bold text-slate-800 text-sm">No credit notes found</p>
                      <p className="text-xs text-slate-400 mt-1">
                        Credit notes are automatically generated when a payment refund is processed from Payments &amp; Refunds.
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Record Offline Payment Modal */}
      {offlineModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-purple-50 text-[#753C8D] flex items-center justify-center font-bold">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">Record Offline Payment &amp; Issue Invoice</h3>
                  <p className="text-[11px] text-slate-500">Creates payment transaction and sequential GST invoice</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOfflineModalOpen(false);
                  setOfflineError(null);
                }}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {offlineError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span className="font-semibold">{offlineError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setOfflineError(null)}
                  className="text-rose-500 hover:text-rose-700 font-bold cursor-pointer"
                >
                  ×
                </button>
              </div>
            )}

            <form onSubmit={handleRecordOffline} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Target Super Admin / Organization *</label>
                <SearchableOrgSelect
                  value={offlineForm.organizationId}
                  onChange={(val) => setOfflineForm({ ...offlineForm, organizationId: val })}
                  admins={admins}
                  placeholder="Search and select Super Admin or tenant organization..."
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Subscription Plan *</label>
                  <select
                    value={offlineForm.planId}
                    onChange={(e) => handlePlanChange(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D] focus:outline-none bg-white font-medium"
                  >
                    <option value="">Select Plan...</option>
                    {plans
                      .filter((pl) => pl.code !== 'free_trial_7d')
                      .map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.name} ({pl.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Billing Cycle *</label>
                  <select
                    value={offlineForm.billingCycle}
                    onChange={(e) => handleCycleChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D] focus:outline-none bg-white font-medium"
                  >
                    <option value="YEARLY">Yearly (Annual)</option>
                    <option value="MONTHLY">Monthly</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Received Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="e.g. 4999.00"
                    value={offlineForm.amount}
                    onChange={(e) => setOfflineForm({ ...offlineForm, amount: e.target.value })}
                    required
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-xs focus:ring-2 focus:ring-[#753C8D] focus:outline-none font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Payment Method *</label>
                  <select
                    value={offlineForm.paymentMethod}
                    onChange={(e) => setOfflineForm({ ...offlineForm, paymentMethod: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D] focus:outline-none bg-white font-medium"
                  >
                    <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS/IMPS)</option>
                    <option value="UPI">UPI Transfer</option>
                    <option value="CHEQUE">Cheque / Demand Draft</option>
                    <option value="CASH">Cash Deposit</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">UTR / Bank Reference / Cheque No *</label>
                <input
                  type="text"
                  placeholder="e.g. UTR123456789 or CHQ-00129"
                  value={offlineForm.paymentReference}
                  onChange={(e) => setOfflineForm({ ...offlineForm, paymentReference: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-mono text-xs focus:ring-2 focus:ring-[#753C8D] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Notes / Description (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Annual renewal processed via branch deposit"
                  value={offlineForm.notes}
                  onChange={(e) => setOfflineForm({ ...offlineForm, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs focus:ring-2 focus:ring-[#753C8D] focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#753C8D]" />
                  <span>Account Step-Up Password *</span>
                </label>
                <input
                  type="password"
                  placeholder="Enter your login password"
                  value={offlineForm.superAdminPassword}
                  onChange={(e) => setOfflineForm({ ...offlineForm, superAdminPassword: e.target.value })}
                  required
                  className="w-full px-3 py-2 rounded-xl border border-purple-200 bg-purple-50/20 text-xs focus:ring-2 focus:ring-[#753C8D] focus:outline-none"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Required by security protocol to authorize state-changing financial transactions.
                </p>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setOfflineModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white font-bold text-xs shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-2"
                >
                  {submitting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Issuing Invoice...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 text-[#85C041]" />
                      <span>Record Payment &amp; Issue Invoice</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
