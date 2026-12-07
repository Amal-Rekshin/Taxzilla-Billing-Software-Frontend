import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Headphones,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Paperclip,
  Phone,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../../../services/api';

const APPEAL_CATEGORIES = [
  { value: 'SUSPENDED_UNEXPECTEDLY', label: 'Account Suspended Unexpectedly' },
  { value: 'PAYMENT_COMPLETED', label: 'Payment Completed but Account Suspended' },
  { value: 'SUBSCRIPTION_LICENSE', label: 'Subscription / License Issue' },
  { value: 'INCORRECT_SUSPENSION', label: 'Incorrect Suspension' },
  { value: 'ACCOUNT_OWNERSHIP', label: 'Account Ownership Issue' },
  { value: 'REACTIVATION_REQUEST', label: 'Request for Account Reactivation' },
  { value: 'OTHER', label: 'Other' },
];

const STATUS_BADGES = {
  OPEN: { label: 'Open', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  UNDER_REVIEW: { label: 'Under Review', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  IN_PROGRESS: { label: 'In Progress', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  AWAITING_USER_RESPONSE: { label: 'Awaiting User Response', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
  WAITING_ON_CUSTOMER: { label: 'Awaiting User Response', cls: 'bg-purple-50 text-purple-700 border-purple-200' },
  ESCALATED: { label: 'Escalated', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  RESOLVED: { label: 'Resolved', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CLOSED: { label: 'Closed', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export default function SuspendedSupportPortalView() {
  const navigate = useNavigate();
  const location = useLocation();
  const prefilledEmail = location.state?.email || '';

  const [hasToken, setHasToken] = useState(() => Boolean(api.support.suspended.getToken()));

  // OTP Auth flow state
  const [authEmail, setAuthEmail] = useState(prefilledEmail);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authInfoMsg, setAuthInfoMsg] = useState('');

  // Account & Tickets state
  const [accountInfo, setAccountInfo] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [ticketDetail, setTicketDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Raise Query Form state
  const [showQueryForm, setShowQueryForm] = useState(false);
  const [formSubject, setFormSubject] = useState('');
  const [formCategory, setFormCategory] = useState('REACTIVATION_REQUEST');
  const [formIssueType, setFormIssueType] = useState('Account Suspended Unexpectedly');
  const [formDescription, setFormDescription] = useState('');
  const [formContactEmail, setFormContactEmail] = useState('');
  const [formContactPhone, setFormContactPhone] = useState('');
  const [formFiles, setFormFiles] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(null);
  const [submitError, setSubmitError] = useState('');

  // Follow-up reply state
  const [replyBody, setReplyBody] = useState('');
  const [replyFiles, setReplyFiles] = useState([]);
  const [sendingReply, setSendingReply] = useState(false);

  const loadPortalData = useCallback(async () => {
    if (!api.support.suspended.getToken()) {
      setHasToken(false);
      return;
    }
    setLoading(true);
    try {
      const [info, list] = await Promise.all([
        api.support.suspended.accountInfo(),
        api.support.suspended.list(),
      ]);
      setAccountInfo(info);
      setFormContactEmail((prev) => prev || info?.email || '');
      setFormContactPhone((prev) => prev || info?.phone || '');
      const items = Array.isArray(list) ? list : [];
      setTickets(items);
      if (items.length > 0 && !selectedTicketId) {
        setSelectedTicketId(items[0].id);
      }
    } catch (err) {
      if (err?.status === 401 || err?.status === 403) {
        api.support.suspended.clearToken();
        setHasToken(false);
        setAuthError('Your support session expired or your account status changed. Please verify again.');
      }
    } finally {
      setLoading(false);
    }
  }, [selectedTicketId]);

  const loadTicketDetail = useCallback(async (id) => {
    if (!id) return;
    setDetailLoading(true);
    try {
      const detail = await api.support.suspended.get(id);
      setTicketDetail(detail);
    } catch (err) {
      console.warn('Failed to load ticket detail:', err);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasToken) {
      loadPortalData();
    }
  }, [hasToken, loadPortalData]);

  useEffect(() => {
    if (hasToken && selectedTicketId) {
      loadTicketDetail(selectedTicketId);
    }
  }, [hasToken, selectedTicketId, loadTicketDetail]);

  const handleRequestOtp = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthInfoMsg('');
    if (!authEmail.trim()) {
      setAuthError('Please enter your registered Super Admin email.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await api.support.suspended.requestOtp(authEmail.trim());
      setOtpSent(true);
      setAuthInfoMsg(res?.message || 'Verification code sent if a suspended Super Admin account matches this email.');
    } catch (err) {
      setAuthError(err?.message || 'Failed to send verification code.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setAuthError('');
    if (!otpCode.trim()) {
      setAuthError('Please enter the 6-digit verification code.');
      return;
    }
    setAuthLoading(true);
    try {
      const res = await api.support.suspended.verifyOtp(authEmail.trim(), otpCode.trim());
      if (res?.supportToken) {
        setHasToken(true);
        setAccountInfo(res);
        setFormContactEmail(res.email || authEmail.trim());
        setFormContactPhone(res.phone || '');
      }
    } catch (err) {
      setAuthError(err?.message || 'Invalid or expired verification code.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOutSupport = () => {
    api.support.suspended.clearToken();
    setHasToken(false);
    setAccountInfo(null);
    setTickets([]);
    setTicketDetail(null);
    setOtpSent(false);
    setOtpCode('');
  };

  const validateFiles = (files) => {
    if (files.length > 5) {
      alert('Maximum 5 attachments allowed.');
      return false;
    }
    for (const f of files) {
      if (f.size > 5 * 1024 * 1024) {
        alert(`File ${f.name} exceeds 5MB limit.`);
        return false;
      }
    }
    return true;
  };

  const handleSubmitQuery = async (e) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitSuccess(null);
    if (!formSubject.trim() || !formDescription.trim()) {
      setSubmitError('Query Subject and Detailed Description are required.');
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('category', formCategory);
      fd.append('subject', formSubject.trim());
      fd.append('priority', 'HIGH');
      fd.append('message', formDescription.trim());
      fd.append('suspensionIssueType', formIssueType.trim() || formCategory);
      if (formContactEmail.trim()) fd.append('contactEmail', formContactEmail.trim());
      if (formContactPhone.trim()) fd.append('contactPhone', formContactPhone.trim());
      formFiles.forEach((f) => fd.append('attachments', f));

      const created = await api.support.suspended.create(fd);
      const refNo = created?.ticket?.ticketNo;
      setSubmitSuccess({
        message: 'Your support query has been submitted successfully.',
        ticketNo: refNo,
      });
      setFormSubject('');
      setFormDescription('');
      setFormFiles([]);
      setShowQueryForm(false);
      await loadPortalData();
      if (created?.ticket?.id) {
        setSelectedTicketId(created.ticket.id);
        setTicketDetail(created);
      }
    } catch (err) {
      setSubmitError(err?.message || 'Failed to submit support query.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!selectedTicketId || !replyBody.trim()) return;
    setSendingReply(true);
    try {
      const fd = new FormData();
      fd.append('body', replyBody.trim());
      replyFiles.forEach((f) => fd.append('attachments', f));
      await api.support.suspended.addMessage(selectedTicketId, fd);
      setReplyBody('');
      setReplyFiles([]);
      await Promise.all([loadTicketDetail(selectedTicketId), loadPortalData()]);
    } catch (err) {
      alert(err?.message || 'Failed to send reply.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleDownloadAttachment = async (att) => {
    try {
      const blob = await api.support.suspended.downloadAttachment(att.id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = att.fileName || 'attachment';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(err?.message || 'Failed to download attachment.');
    }
  };

  // =====================================
  // RENDER: OTP VERIFICATION SCREEN
  // =====================================
  if (!hasToken) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center items-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
          <div className="bg-gradient-to-r from-[#753C8D] to-[#5d2d73] px-6 py-5 text-white">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-base font-bold leading-tight">Account Suspended Support</h1>
                <p className="text-xs text-purple-100 mt-0.5">
                  Verify your registered Super Admin email to raise or track an appeal.
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-4">
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Normal application modules remain locked while your account is suspended. This verification grants access <strong>only</strong> to the Support & Appeal Portal.
              </span>
            </div>

            {authError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            {authInfoMsg && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authInfoMsg}</span>
              </div>
            )}

            <form onSubmit={otpSent ? handleVerifyOtp : handleRequestOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Registered Super Admin Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    disabled={otpSent}
                    placeholder="admin@company.com"
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-[#753C8D] disabled:bg-slate-100"
                  />
                </div>
              </div>

              {otpSent && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    6-Digit Email Verification Code
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="Enter 6-digit code"
                    className="w-full px-3.5 py-2 text-sm font-mono tracking-widest text-center border border-slate-300 rounded-xl focus:outline-none focus:border-[#753C8D]"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white font-bold text-xs shadow-sm transition cursor-pointer disabled:opacity-60"
              >
                {authLoading
                  ? 'Please wait...'
                  : otpSent
                  ? 'Verify & Open Support Portal'
                  : 'Send Verification Code'}
              </button>

              {otpSent && (
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtpCode('');
                    setAuthInfoMsg('');
                  }}
                  className="w-full text-center text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
                >
                  Use a different email
                </button>
              )}
            </form>

            <div className="pt-3 border-t border-slate-100 flex justify-center">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#753C8D] hover:underline cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Sign In
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =====================================
  // RENDER: SUSPENDED ACCOUNT PORTAL
  // =====================================
  const selectedStatusCfg = STATUS_BADGES[ticketDetail?.ticket?.status] || STATUS_BADGES.OPEN;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Branding Bar */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#753C8D] text-white flex items-center justify-center font-black text-sm">
            TZ
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900">Taxzilla Support & Appeal Portal</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                Account Suspended
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Restricted support-only session · {accountInfo?.email}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowQueryForm(true)}
            className="px-3.5 py-2 rounded-xl bg-[#85C041] hover:bg-[#73aa35] text-white font-bold text-xs inline-flex items-center gap-1.5 shadow-xs transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Raise Support Query</span>
          </button>
          <button
            type="button"
            onClick={handleSignOutSupport}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exit Support</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 space-y-5">
        {/* Account Suspended Status Card */}
        <section className="bg-white rounded-2xl border border-rose-200/80 shadow-xs p-4 sm:p-5">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-slate-900">
                    Your Super Admin Account is Currently Suspended
                  </h2>
                </div>
                <p className="text-xs text-slate-600">
                  Access to billing, invoicing, accounting, and organization modules is disabled until reviewed by Taxzilla Platform Owner or Developer teams.
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-slate-600">
                  {accountInfo?.organizationName && (
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Building2 className="w-3.5 h-3.5 text-[#753C8D]" />
                      {accountInfo.organizationName}
                    </span>
                  )}
                  {accountInfo?.suspendedAt && (
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      Suspended on {new Date(accountInfo.suspendedAt).toLocaleString()}
                    </span>
                  )}
                  {accountInfo?.suspensionReason && (
                    <span className="inline-flex items-center gap-1.5 text-rose-700 font-medium">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      Reason: {accountInfo.suspensionReason}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowQueryForm((v) => !v)}
              className="px-4 py-2.5 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white font-bold text-xs shrink-0 inline-flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Headphones className="w-4 h-4" />
              <span>{showQueryForm ? 'Close Query Form' : 'Raise Support Query'}</span>
            </button>
          </div>
        </section>

        {submitSuccess && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <div className="text-xs text-emerald-900">
                <p className="font-bold">{submitSuccess.message}</p>
                {submitSuccess.ticketNo && (
                  <p className="mt-0.5">
                    Reference Number: <span className="font-mono font-bold">{submitSuccess.ticketNo}</span>
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSubmitSuccess(null)}
              className="text-emerald-700 hover:text-emerald-900 p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Raise Support Query Form */}
        {showQueryForm && (
          <section className="bg-white rounded-2xl border border-purple-200 shadow-sm p-4 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Raise Support Query / Suspension Appeal</h3>
                <p className="text-xs text-slate-500">
                  Your query will be routed directly to both Platform Owner and Developer Support desks.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQueryForm(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {submitError && (
              <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                {submitError}
              </div>
            )}

            <form onSubmit={handleSubmitQuery} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Query Subject *</label>
                <input
                  type="text"
                  required
                  value={formSubject}
                  onChange={(e) => setFormSubject(e.target.value)}
                  placeholder="e.g., Requesting review of unexpected account suspension"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-[#753C8D]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Query Category *</label>
                <select
                  value={formCategory}
                  onChange={(e) => {
                    setFormCategory(e.target.value);
                    const found = APPEAL_CATEGORIES.find((c) => c.value === e.target.value);
                    if (found) setFormIssueType(found.label);
                  }}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-[#753C8D] bg-white"
                >
                  {APPEAL_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Suspension Reason / Issue Type</label>
                <input
                  type="text"
                  value={formIssueType}
                  onChange={(e) => setFormIssueType(e.target.value)}
                  placeholder="Describe issue type"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-[#753C8D]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Contact Email *</label>
                <input
                  type="email"
                  required
                  value={formContactEmail}
                  onChange={(e) => setFormContactEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-[#753C8D]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Contact Phone (optional)</label>
                <input
                  type="text"
                  value={formContactPhone}
                  onChange={(e) => setFormContactPhone(e.target.value)}
                  placeholder="+91 ..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-[#753C8D]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">Detailed Description *</label>
                <textarea
                  rows={4}
                  required
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Provide payment reference numbers, context, or details to help us review your suspension..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-[#753C8D]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Attachment Upload (optional, max 5 files, 5MB each)
                </label>
                <input
                  type="file"
                  multiple
                  onChange={(e) => {
                    const files = Array.from(e.target.files || []);
                    if (validateFiles(files)) setFormFiles(files);
                  }}
                  className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-purple-50 file:text-[#753C8D] hover:file:bg-purple-100 cursor-pointer"
                />
              </div>

              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowQueryForm(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white font-bold text-xs shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Submit Support Query'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* My Support Queries & Conversation History */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Ticket List */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#753C8D]" />
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                  My Support Queries ({tickets.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={loadPortalData}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 cursor-pointer"
                title="Refresh queries"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
              {tickets.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 space-y-2">
                  <p>You have not raised any support queries yet.</p>
                  <button
                    type="button"
                    onClick={() => setShowQueryForm(true)}
                    className="text-[#753C8D] font-bold hover:underline cursor-pointer"
                  >
                    Raise your first support query
                  </button>
                </div>
              ) : (
                tickets.map((t) => {
                  const st = STATUS_BADGES[t.status] || STATUS_BADGES.OPEN;
                  const active = t.id === selectedTicketId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTicketId(t.id)}
                      className={`w-full text-left p-4 transition cursor-pointer ${
                        active ? 'bg-[#f7effa] border-l-4 border-[#753C8D]' : 'hover:bg-slate-50 border-l-4 border-transparent'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-mono text-[11px] font-bold text-[#753C8D]">{t.ticketNo}</span>
                        <div className="flex items-center gap-1.5">
                          {t.unreadForUser > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[#85C041] text-white text-[10px] font-bold">
                              {t.unreadForUser} new
                            </span>
                          )}
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${st.cls}`}>
                            {st.label}
                          </span>
                        </div>
                      </div>
                      <p className="text-xs font-bold text-slate-900 truncate">{t.subject}</p>
                      <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1.5">
                        <Clock className="w-3 h-3" />
                        {t.lastActivityAt ? new Date(t.lastActivityAt).toLocaleString() : ''}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Conversation Thread */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col min-h-[420px]">
            {!selectedTicketId || !ticketDetail?.ticket ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-slate-400">
                <MessageSquare className="w-8 h-8 mb-2 text-slate-300" />
                Select a support query to view replies and submit follow-up messages.
              </div>
            ) : detailLoading ? (
              <div className="flex-1 flex items-center justify-center p-8 text-xs text-slate-500">
                Loading conversation...
              </div>
            ) : (
              <>
                <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-slate-50/60 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-bold text-[#753C8D]">
                        {ticketDetail.ticket.ticketNo}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${selectedStatusCfg.cls}`}>
                        {selectedStatusCfg.label}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 mt-0.5 truncate">
                      {ticketDetail.ticket.subject}
                    </h4>
                  </div>
                </div>

                <div className="flex-1 p-4 sm:p-5 space-y-3 overflow-y-auto max-h-[380px]">
                  {(ticketDetail.messages || []).map((m) => {
                    const isCustomer = m.authorType === 'CUSTOMER';
                    return (
                      <div
                        key={m.id}
                        className={`rounded-xl p-3.5 text-xs space-y-1.5 ${
                          isCustomer
                            ? 'bg-purple-50/70 border border-purple-200/70 ml-4 sm:ml-8'
                            : 'bg-emerald-50/60 border border-emerald-200/70 mr-4 sm:mr-8'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-bold text-slate-800">
                            {isCustomer ? 'You' : m.authorName || 'Taxzilla Support'}
                          </span>
                          <span className="text-slate-400">
                            {m.createdAt ? new Date(m.createdAt).toLocaleString() : ''}
                          </span>
                        </div>
                        <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">{m.body}</p>
                        {m.attachments?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {m.attachments.map((att) => (
                              <button
                                key={att.id}
                                type="button"
                                onClick={() => handleDownloadAttachment(att)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <Download className="w-3 h-3 text-[#753C8D]" />
                                {att.fileName}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <form onSubmit={handleSendReply} className="p-4 border-t border-slate-200 bg-slate-50/50 space-y-2.5">
                  <textarea
                    rows={2}
                    required
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Write a follow-up message to Taxzilla Support..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white focus:outline-none focus:border-[#753C8D]"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer hover:text-[#753C8D]">
                      <Paperclip className="w-3.5 h-3.5" />
                      <span>{replyFiles.length > 0 ? `${replyFiles.length} file(s)` : 'Attach files'}</span>
                      <input
                        type="file"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          const files = Array.from(e.target.files || []);
                          if (validateFiles(files)) setReplyFiles(files);
                        }}
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={sendingReply || !replyBody.trim()}
                      className="px-4 py-2 rounded-xl bg-[#753C8D] hover:bg-[#602e75] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sendingReply ? 'Sending...' : 'Send Reply'}</span>
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
