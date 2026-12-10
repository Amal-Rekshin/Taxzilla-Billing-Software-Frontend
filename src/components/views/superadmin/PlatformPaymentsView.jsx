import {
  AlertTriangle,
  CheckCircle,
  Clock,
  CreditCard,
  Download,
  Filter,
  IndianRupee,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  X
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../../services/api';
import { usePermission } from '../../auth/PermissionGuards';
import SearchableOrgSelect from '../../common/SearchableOrgSelect';
import { printPaymentReceipt } from '../../../templates/paymentReceiptPrint';
import { paymentModeLabel } from '../../../utils/paymentModes';
import PageSectionHeader from '../../common/PageSectionHeader';
import { errorUnlessExpected } from '../../../utils/logger';

export default function PlatformPaymentsView({ embedded = false, refreshKey = 0, onMutated = null }) {
  const isOwner = typeof window !== 'undefined' && window.location.pathname.startsWith('/owner');
  const [payments, setPayments] = useState([]);
  const [stats, setStats] = useState(null);
  const [creditNotes, setCreditNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = searchParams.get('status') || 'ALL';
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  // Sync state if query param changes externally
  useEffect(() => {
    const urlStatus = searchParams.get('status');
    if (urlStatus && urlStatus !== statusFilter) {
      setStatusFilter(urlStatus);
      setPage(0);
    }
  }, [searchParams]);

  const handleStatusChange = (val) => {
    setStatusFilter(val);
    setPage(0);
    if (val && val !== 'ALL') {
      setSearchParams({ status: val });
    } else {
      setSearchParams({});
    }
  };

  const canEditBilling = usePermission('billing.edit');

  // Offline Payment Modal
  const [offlineModalOpen, setOfflineModalOpen] = useState(false);
  const [modalError, setModalError] = useState(null);
  const [refundError, setRefundError] = useState(null);
  const [successNotice, setSuccessNotice] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [plans, setPlans] = useState([]);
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

  // Refund Modal
  const [refundModal, setRefundModal] = useState({
    open: false,
    payment: null,
    amount: '',
    reason: '',
    superAdminPassword: '',
  });

  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const paymentsApi = isOwner && api.owner?.billing?.payments ? api.owner.billing.payments : api.super.billing.payments;
      const creditNotesApi = isOwner && api.owner?.billing?.creditNotes ? api.owner.billing.creditNotes : api.super.billing.creditNotes;
      const plansPromise = isOwner && api.owner?.plans?.list
        ? api.owner.plans.list().catch(() => api.super.billing.plans.list().catch(() => []))
        : api.super.billing.plans.list().catch(() => []);
      const superAdminsPromise = isOwner && api.owner?.superAdmins?.list
        ? api.owner.superAdmins.list({ size: 100, unpaged: true }).catch(() => ({ items: [] }))
        : Promise.resolve({ items: [] });

      const [statsData, paymentsData, adminsData, saData, plansData, creditNotesData] = await Promise.all([
        paymentsApi.stats().catch(() => null),
        paymentsApi.list({ status: statusFilter, page, size: 20 }),
        api.super.admins.list({ size: 100 }).catch(() => ({ content: [] })),
        superAdminsPromise,
        plansPromise,
        creditNotesApi.list().catch(() => []),
      ]);

      const saItems = Array.isArray(saData?.items) ? saData.items : (Array.isArray(saData) ? saData : []);
      const orgItems = Array.isArray(adminsData) ? adminsData : (adminsData?.content || []);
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

      setStats(statsData);
      setPayments(paymentsData?.content || (Array.isArray(paymentsData) ? paymentsData : []));
      setTotalPages(paymentsData?.totalPages || 1);
      setAdmins(mergedTargets);
      setPlans((Array.isArray(plansData) ? plansData : (plansData?.content || [])).filter((p) => p.status !== 'ARCHIVED'));
      setCreditNotes(Array.isArray(creditNotesData) ? creditNotesData : (creditNotesData?.content || []));
    } catch (err) {
      errorUnlessExpected('Failed to load payments:', err);
      setError(err?.message || 'Failed to load payments');
    } finally {
      setLoading(false);
    }
  }, [isOwner, statusFilter, page, refreshKey]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle Verify Payment
  const handleVerify = async (paymentId) => {
    try {
      await api.super.billing.payments.verify(paymentId);
      setSuccessNotice('Payment verified and activated successfully.');
      setTimeout(() => setSuccessNotice(null), 5000);
      await loadData();
      if (typeof onMutated === 'function') onMutated();
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Verification failed');
    }
  };

  // Handle Download Invoice PDF
  const handleDownloadInvoice = async (invoiceId, invoiceNo) => {
    try {
      const downloadPdf = isOwner && api.owner?.billing?.invoices?.downloadPdf
        ? api.owner.billing.invoices.downloadPdf
        : api.super.billing.invoices.downloadPdf;
      const blob = await downloadPdf(invoiceId);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Invoice-${invoiceNo || invoiceId}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      console.error('Invoice download error:', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to download invoice PDF');
    }
  };

  // Handle Record Offline Payment
  const handleRecordOffline = async (e) => {
    e.preventDefault();
    setModalError(null);
    const rawOrgId = offlineForm.organizationId || offlineForm.orgId;
    if (!rawOrgId) {
      setModalError('Please select a target organization.');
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
      setModalError('Please select a plan.');
      return;
    }
    if (!offlineForm.amount || Number(offlineForm.amount) <= 0) {
      setModalError('Please enter a valid received amount.');
      return;
    }
    if (!offlineForm.paymentReference?.trim()) {
      setModalError('Please enter a transaction reference or cheque number.');
      return;
    }
    if (!offlineForm.superAdminPassword) {
      setModalError('Step-up password is required to record offline revenue.');
      return;
    }

    try {
      setSubmitting(true);
      // Obtain step-up token
      const stepUpRes = await api.auth.stepUp(offlineForm.superAdminPassword);
      const stepUpToken = stepUpRes?.stepUpToken || stepUpRes?.token;

      const idempotencyKey = `offline-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

      const selectedPlan = plans.find((pl) => pl.id === offlineForm.planId);
      const planVersionId = selectedPlan?.versionId || selectedPlan?.latestVersion?.id || null;

      const payload = {
        ...(matchedAdmin?.targetType === 'SUPER_ADMIN' ? { userId: matchedAdmin.userId } : {}),
        orgId,
        organizationId: matchedAdmin?.targetType === 'SUPER_ADMIN' && matchedAdmin.orgId === matchedAdmin.userId ? null : orgId,
        planId: offlineForm.planId,
        planVersionId: planVersionId,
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
      await recordFn(payload, stepUpToken, idempotencyKey);
      setOfflineModalOpen(false);
      setModalError(null);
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
      setSuccessNotice('Offline payment recorded successfully. Invoice generated.');
      setTimeout(() => setSuccessNotice(null), 5000);
      await loadData();
      if (typeof onMutated === 'function') onMutated();
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to record offline payment';
      setModalError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  // Handle Refund
  const handleProcessRefund = async (e) => {
    e.preventDefault();
    setRefundError(null);
    if (!refundModal.amount || Number(refundModal.amount) <= 0) {
      setRefundError('Refund amount must be greater than zero.');
      return;
    }
    if (!refundModal.reason?.trim()) {
      setRefundError('A written reason is required to process refund.');
      return;
    }
    if (!refundModal.superAdminPassword) {
      setRefundError('Step-up password is required to process refunds.');
      return;
    }

    try {
      setSubmitting(true);
      const stepUpRes = await api.auth.stepUp(refundModal.superAdminPassword);
      const stepUpToken = stepUpRes?.stepUpToken || stepUpRes?.token;

      const idempotencyKey = `refund-${refundModal.payment.id}-${Date.now()}`;

      const payload = {
        amount: Number(refundModal.amount),
        reason: refundModal.reason,
      };

      const refundFn = isOwner && api.owner?.billing?.payments?.refund
        ? api.owner.billing.payments.refund
        : api.super.billing.payments.refund;
      await refundFn(refundModal.payment.id, payload, stepUpToken, idempotencyKey);
      setRefundModal({ open: false, payment: null, amount: '', reason: '', superAdminPassword: '' });
      setRefundError(null);
      setSuccessNotice('Refund processed successfully. Credit note generated.');
      setTimeout(() => setSuccessNotice(null), 5000);
      await loadData();
      if (typeof onMutated === 'function') onMutated();
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to process refund';
      setRefundError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  // Calculate accurate live metrics with fallbacks
  const effectiveStats = useMemo(() => {
    const backendGross = Number(stats?.totalRevenue ?? stats?.grossInvoiced ?? 0);
    const backendRefunds = Number(stats?.totalRefunded ?? stats?.refundTotal ?? stats?.creditNotesIssued ?? 0);

    const validPayments = (payments || []).filter((p) =>
      ['SUCCESS', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(p.status)
    );
    const tableGross = validPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const tableRefunds = (creditNotes || []).reduce(
      (sum, cn) => sum + Number(cn.total ?? cn.totalAmount ?? 0),
      0
    );

    const gross = backendGross > 0 ? backendGross : tableGross;
    const refunds = Math.max(backendRefunds, tableRefunds);
    const net = gross - refunds;

    return {
      totalRevenue: gross,
      netRevenue: net,
      totalRefunded: refunds,
      refundTotal: refunds,
      successRate: stats?.successRate ?? null,
      pendingPayments: stats?.pendingPayments ?? stats?.pendingCount ?? (payments || []).filter(p => p.status === 'PENDING' || p.status === 'CREATED').length,
    };
  }, [stats, payments, creditNotes]);

  return (
    <div className="space-y-4">
      {/* Header - shown only when viewed as a standalone page */}
      {!embedded && (
        <PageSectionHeader
          icon={IndianRupee}
          title="Platform Payments &amp; Revenue"
          description="Track gateway transactions, record offline bank transfers with step-up auth, and manage GST refunds."
          actions={<>
            <button
              type="button"
              onClick={loadData}
              className="p-2 sm:p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition cursor-pointer shadow-2xs"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#753C8D]' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setOfflineModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#753C8D] hover:bg-[#602e75] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              <span>Record Offline Payment</span>
            </button>
          </>}
        />
      )}

      {successNotice && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{successNotice}</span>
          </div>
          <button type="button" onClick={() => setSuccessNotice(null)} className="text-emerald-600 hover:text-emerald-800 font-bold cursor-pointer">✕</button>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Metric Cards - full 5-card grid when standalone, compact operational strip when embedded */}
      {!embedded ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Gross Revenue</div>
            <div className="text-xl font-black text-slate-900 mt-1">₹{Number(effectiveStats.totalRevenue || 0).toLocaleString('en-IN')}</div>
            <div className="text-[10px] text-emerald-600 font-semibold mt-0.5">All time transactions</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Net Platform Revenue</div>
            <div className="text-xl font-black text-purple-700 mt-1">₹{Number(effectiveStats.netRevenue || 0).toLocaleString('en-IN')}</div>
            <div className="text-[10px] text-slate-400 font-semibold mt-0.5">Gross minus refunds</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Refunds</div>
            <div className="text-xl font-black text-rose-600 mt-1">₹{Number(effectiveStats.totalRefunded || effectiveStats.refundTotal || 0).toLocaleString('en-IN')}</div>
            <div className="text-[10px] text-slate-400 font-semibold mt-0.5">Credit notes issued</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Gateway Success Rate</div>
            <div className="text-xl font-black text-slate-900 mt-1">{effectiveStats.successRate == null ? '-' : `${effectiveStats.successRate}%`}</div>
            <div className="text-[10px] text-emerald-600 font-semibold mt-0.5">Webhook verified</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Pending Orders</div>
            <div className="text-xl font-black text-amber-600 mt-1">{effectiveStats.pendingPayments || 0}</div>
            <div className="text-[10px] text-slate-400 font-semibold mt-0.5">Awaiting completion</div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Gateway Success Rate</div>
              <div className="text-lg font-black text-slate-900 mt-0.5">{effectiveStats.successRate == null ? '-' : `${effectiveStats.successRate}%`}</div>
            </div>
            <span className="text-[10px] text-emerald-700 font-bold bg-[#85C041]/15 border border-[#85C041]/30 px-2 py-0.5 rounded-full">
              Webhook Verified
            </span>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Pending Orders</div>
              <div className="text-lg font-black text-amber-600 mt-0.5">{effectiveStats.pendingPayments || 0}</div>
            </div>
            <span className="text-[10px] text-amber-700 font-bold bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
              Awaiting Completion
            </span>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Recorded Transactions</div>
              <div className="text-lg font-black text-[#753C8D] mt-0.5">{payments?.length || 0}</div>
            </div>
            <span className="text-[10px] text-[#753C8D] font-bold bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-full">
              Audit Logged
            </span>
          </div>
        </div>
      )}

      {/* Filter bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <span className="text-xs font-bold text-slate-700">Filter Status:</span>
          <select
            value={statusFilter}
            onChange={(e) => handleStatusChange(e.target.value)}
            className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-700 focus:outline-none"
          >
            <option value="ALL">All Payments</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="PENDING">PENDING</option>
            <option value="FAILED">FAILED</option>
            <option value="REFUNDED">REFUNDED</option>
            <option value="PARTIALLY_REFUNDED">PARTIALLY REFUNDED</option>
          </select>
        </div>

        <div className="text-xs text-slate-400 font-medium">Page {page + 1} of {totalPages || 1}</div>
      </div>

      {/* Failed Payments Alert Banner */}
      {statusFilter === 'FAILED' && (
        <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 flex items-center gap-3 text-xs text-rose-800 shadow-xs">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          <div>
            <span className="font-bold">Failed Payments View Active:</span> Showing transactions that encountered gateway errors, card declines, or technical failures. Review errors and assist tenant admins with payment recovery.
          </div>
        </div>
      )}

      {/* Payments Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <th className="py-3 px-4">Transaction / Order</th>
                <th className="py-3 px-4">Organization</th>
                <th className="py-3 px-4">Cycle, Source & Method</th>
                <th className="py-3 px-4">Amount & Taxes</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => {
                const isSuccess = p.status === 'SUCCESS';
                const isPending = p.status === 'PENDING';
                const isPartiallyRefunded = p.status === 'PARTIALLY_REFUNDED';
                const isRefunded = p.status === 'REFUNDED';

                return (
                  <tr key={p.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3 px-4 font-mono">
                      <div className="font-bold text-slate-900">{p.gatewayOrderId || p.id?.substring(0, 8)}</div>
                      <div className="text-[10px] text-slate-400">{p.gatewayPaymentId || p.bankReference || 'N/A'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-800">{p.orgName || p.organizationName || 'Tenant Org'}</div>
                      <div className="text-[10px] text-slate-400 font-mono">{p.orgCode}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-600">
                      <div className="font-semibold text-slate-900">
                        {p.planName ? `${p.planName} · ` : ''}{p.billingCycle}
                      </div>
                      <span className="inline-block text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-mono mt-0.5">
                        {p.source}
                      </span>
                      {p.method && (
                        <span className="inline-block ml-1 text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-mono mt-0.5">
                          {paymentModeLabel(p.method, p.method)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-black text-sm text-slate-900">₹{Number(p.amount || 0).toLocaleString()}</div>
                      <div className="text-[10px] text-slate-400">
                        Base: ₹{p.taxableAmount || 0} + Tax: ₹{p.taxAmount ?? p.totalTax ?? 0}
                        {Number(p.discountAmount || 0) > 0 && <> − Disc: ₹{p.discountAmount}</>}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          isSuccess
                            ? 'bg-emerald-50 text-emerald-700'
                            : isPending
                            ? 'bg-amber-50 text-amber-700'
                            : isRefunded || isPartiallyRefunded
                            ? 'bg-purple-50 text-purple-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {isSuccess && <CheckCircle className="w-3 h-3" />}
                        {isPending && <Clock className="w-3 h-3" />}
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                      {p.paidAt ? new Date(p.paidAt).toLocaleDateString() : new Date(p.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => printPaymentReceipt(p)}
                        title={`Print Payment Statement for ${p.orgName || p.gatewayOrderId || ''}`}
                        className="px-2 py-1 text-xs font-bold text-[#753C8D] hover:bg-purple-50 border border-purple-200 rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Printer className="w-3 h-3" />
                        <span>Statement</span>
                      </button>
                      {p.invoiceId && (
                        <button
                          type="button"
                          onClick={() => handleDownloadInvoice(p.invoiceId, p.invoiceNo)}
                          title={`Download Invoice ${p.invoiceNo || ''}`}
                          className="px-2 py-1 text-xs font-bold text-indigo-600 hover:bg-indigo-50 border border-indigo-200 rounded-lg transition inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>PDF</span>
                        </button>
                      )}
                      {isPending && (
                        <button
                          type="button"
                          onClick={() => handleVerify(p.id)}
                          className="px-2.5 py-1 text-xs font-bold text-amber-700 hover:bg-amber-50 border border-amber-300 rounded-lg transition"
                        >
                          Verify
                        </button>
                      )}
                      {(isSuccess || isPartiallyRefunded) && canEditBilling && (
                        <button
                          type="button"
                          onClick={() => {
                            const maxRefund = Number(p.amount) - Number(p.refundedAmount || 0);
                            setRefundModal({
                              open: true,
                              payment: p,
                              amount: maxRefund,
                              reason: '',
                              superAdminPassword: '',
                            });
                          }}
                          className="px-2.5 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-lg transition"
                        >
                          Refund
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {payments.length === 0 && (
                <tr>
                  <td colSpan="7" className="py-8 text-center text-slate-400">
                    No payment records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="p-3 border-t border-slate-200 flex justify-between items-center text-xs">
            <button
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="px-3 py-1 border rounded-lg disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-slate-500">Page {page + 1} of {totalPages}</span>
            <button
              disabled={page >= totalPages - 1}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 border rounded-lg disabled:opacity-50"
            >
              Next
            </button>
          </div>
        )}
      </div>

      {/* RECORD OFFLINE PAYMENT MODAL */}
      {offlineModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <form
            onSubmit={handleRecordOffline}
            className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-purple-600" />
                <h3 className="text-base font-black text-slate-900">Record Offline Payment</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOfflineModalOpen(false);
                  setModalError(null);
                }}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-rose-800 text-xs font-semibold">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{modalError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setModalError(null)}
                  className="text-rose-500 hover:text-rose-800 ml-2 font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            <div className="space-y-3">
              {/* Target Super Admin / Organization Searchable Dropdown */}
              <SearchableOrgSelect
                label="Target Super Admin / Organization"
                required={true}
                value={offlineForm.organizationId}
                onChange={(newOrgId) =>
                  setOfflineForm({ ...offlineForm, organizationId: newOrgId })
                }
                admins={admins}
                placeholder="Select a Super Admin or organization..."
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Plan *</label>
                  <select
                    required
                    value={offlineForm.planId}
                    onChange={(e) => {
                      const p = plans.find((pl) => pl.id === e.target.value);
                      const priceYearly = p?.priceYearly ?? p?.latestVersion?.priceYearly;
                      const priceMonthly = p?.priceMonthly ?? p?.latestVersion?.priceMonthly;
                      const price = offlineForm.billingCycle === 'YEARLY' ? priceYearly : priceMonthly;
                      const selectedTarget = admins.find((a) => (a.orgId || a.id) === offlineForm.organizationId || a.userId === offlineForm.organizationId);
                      const total = price
                        ? (selectedTarget?.targetType === 'SUPER_ADMIN' ? Number(price) : Number(price) * 1.18).toFixed(2)
                        : '';
                      setOfflineForm({ ...offlineForm, planId: e.target.value, amount: total });
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="">Select Plan...</option>
                    {plans.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Billing Cycle</label>
                  <select
                    value={offlineForm.billingCycle}
                    onChange={(e) => {
                      const cycle = e.target.value;
                      const p = plans.find((pl) => pl.id === offlineForm.planId);
                      const priceYearly = p?.priceYearly ?? p?.latestVersion?.priceYearly;
                      const priceMonthly = p?.priceMonthly ?? p?.latestVersion?.priceMonthly;
                      const price = cycle === 'YEARLY' ? priceYearly : priceMonthly;
                      const selectedTarget = admins.find((a) => (a.orgId || a.id) === offlineForm.organizationId || a.userId === offlineForm.organizationId);
                      const total = price
                        ? (selectedTarget?.targetType === 'SUPER_ADMIN' ? Number(price) : Number(price) * 1.18).toFixed(2)
                        : offlineForm.amount;
                      setOfflineForm({ ...offlineForm, billingCycle: cycle, amount: total });
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="MONTHLY">MONTHLY</option>
                    <option value="YEARLY">YEARLY</option>
                    <option value="MANUAL">MANUAL</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Exact Amount Received (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="e.g. 5898.82"
                    value={offlineForm.amount}
                    onChange={(e) => setOfflineForm({ ...offlineForm, amount: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono font-bold"
                  />
                  <span className="text-[10px] text-slate-400">Negotiated custom amount or standard plan total</span>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Payment Method</label>
                  <select
                    value={offlineForm.paymentMethod}
                    onChange={(e) => setOfflineForm({ ...offlineForm, paymentMethod: e.target.value })}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="BANK_TRANSFER">Bank NEFT/RTGS/IMPS</option>
                    <option value="CHEQUE">Cheque / Demand Draft</option>
                    <option value="UPI">Direct UPI Transfer</option>
                    <option value="CASH">Cash Deposit</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">UTR / Cheque / Transaction Ref *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. UTR1283918239 or CHQ#83921"
                  value={offlineForm.paymentReference}
                  onChange={(e) => setOfflineForm({ ...offlineForm, paymentReference: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Internal Notes</label>
                <textarea
                  rows="2"
                  placeholder="Reason for offline recording or customer payment details"
                  value={offlineForm.notes}
                  onChange={(e) => setOfflineForm({ ...offlineForm, notes: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              {/* Step Up Password Field */}
              <div className="pt-2 border-t border-slate-200">
                <div className="flex items-center gap-1 text-purple-700 text-xs font-bold mb-1">
                  <ShieldAlert className="w-4 h-4" />
                  <span>Step-Up Authentication Required</span>
                </div>
                <input
                  type="password"
                  required
                  placeholder="Enter your Super Admin password"
                  value={offlineForm.superAdminPassword}
                  onChange={(e) => setOfflineForm({ ...offlineForm, superAdminPassword: e.target.value })}
                  className="w-full px-3 py-2 text-xs border border-purple-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={() => setOfflineModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-lg shadow"
              >
                {submitting ? 'Recording...' : 'Confirm Offline Payment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REFUND MODAL */}
      {refundModal.open && refundModal.payment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <form
            onSubmit={handleProcessRefund}
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2 text-rose-600">
                <RotateCcw className="w-5 h-5" />
                <h3 className="text-base font-black text-slate-900">Issue Payment Refund</h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRefundModal({ open: false, payment: null, amount: '', reason: '', superAdminPassword: '' });
                  setRefundError(null);
                }}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {refundError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between text-rose-800 text-xs font-semibold">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{refundError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setRefundError(null)}
                  className="text-rose-500 hover:text-rose-800 ml-2 font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            <div className="p-3 bg-slate-50 rounded-xl space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Original Total:</span>
                <span className="font-bold text-slate-900">₹{refundModal.payment.amount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Already Refunded:</span>
                <span className="font-bold text-rose-600">₹{refundModal.payment.refundedAmount || 0}</span>
              </div>
              <div className="flex justify-between border-t pt-1 font-bold">
                <span className="text-slate-700">Max Refundable:</span>
                <span className="text-slate-900">
                  ₹{(Number(refundModal.payment.amount) - Number(refundModal.payment.refundedAmount || 0)).toFixed(2)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Refund Amount (₹) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                max={Number(refundModal.payment.amount) - Number(refundModal.payment.refundedAmount || 0)}
                required
                value={refundModal.amount}
                onChange={(e) => setRefundModal({ ...refundModal, amount: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Reason for Refund *</label>
              <textarea
                rows="2"
                required
                placeholder="e.g. Service cancellation within 7 days"
                value={refundModal.reason}
                onChange={(e) => setRefundModal({ ...refundModal, reason: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="p-3 bg-purple-50 rounded-xl text-[11px] text-purple-800 leading-relaxed">
              Note: Issuing a refund automatically creates a GST compliant Credit Note (e.g. <span className="font-mono font-bold">TZ-CN/...</span>) with proportional CGST, SGST, or IGST reversal.
            </div>

            {/* Step Up Password Field */}
            <div className="pt-2 border-t border-slate-200">
              <label className="block text-xs font-bold text-slate-700 mb-1">Super Admin Step-Up Password *</label>
              <input
                type="password"
                required
                placeholder="Enter Super Admin password"
                value={refundModal.superAdminPassword}
                onChange={(e) => setRefundModal({ ...refundModal, superAdminPassword: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-purple-300 rounded-lg focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t">
              <button
                type="button"
                onClick={() => setRefundModal({ open: false, payment: null, amount: '', reason: '', superAdminPassword: '' })}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow"
              >
                {submitting ? 'Processing...' : 'Process Refund & Credit Note'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
   
}

