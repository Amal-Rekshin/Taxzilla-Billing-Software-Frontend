import {
  AlertCircle,
  ChevronRight,
  Clock,
  FileText,
  MessageSquare,
  Paperclip,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  X,
  LifeBuoy
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../../context/AuthContext';
import api from '../../../services/api';
import PageSectionHeader from '../../common/PageSectionHeader';
import { errorUnlessExpected } from '../../../utils/logger';

const CATEGORIES = [
  { value: 'TECHNICAL_ISSUE', label: 'Technical Issue' },
  { value: 'APPLICATION_BUG', label: 'Application Bug' },
  { value: 'BILLING_ISSUE', label: 'Billing Issue' },
  { value: 'USER_ACCOUNT_ISSUE', label: 'User Account Issue' },
  { value: 'DATA_INCONSISTENCY', label: 'Data Inconsistency' },
  { value: 'SECURITY_CONCERN', label: 'Security Concern' },
  { value: 'FEATURE_REQUEST', label: 'Feature Request' },
  { value: 'OTHER', label: 'Other' },
];

const PRIORITIES = [
  { value: 'LOW', label: 'Low', badge: 'bg-slate-100 text-slate-700 border-slate-200' },
  { value: 'MEDIUM', label: 'Medium', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  { value: 'HIGH', label: 'High', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  { value: 'CRITICAL', label: 'Critical', badge: 'bg-rose-50 text-rose-700 border-rose-200 font-semibold' },
  { value: 'URGENT', label: 'Critical', badge: 'bg-rose-50 text-rose-700 border-rose-200 font-semibold' },
];

const STATUS_CONFIG = {
  OPEN: { label: 'Open', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  SUBMITTED: { label: 'Open', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  UNDER_REVIEW: { label: 'Under Review', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  ACKNOWLEDGED: { label: 'Under Review', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  IN_PROGRESS: { label: 'In Progress', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  WAITING_FOR_INFO: { label: 'Waiting for Info', badge: 'bg-purple-50 text-purple-700 border-purple-200' },
  RESOLVED: { label: 'Resolved', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CLOSED: { label: 'Closed', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
  REJECTED: { label: 'Rejected', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
};

export default function UserReportsView() {
  const { user } = useAuth();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Submit Modal state
  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState('TECHNICAL_ISSUE');
  const [formPriority, setFormPriority] = useState('MEDIUM');
  const [formDescription, setFormDescription] = useState('');
  const [formFiles, setFormFiles] = useState([]);
  const [submitError, setSubmitError] = useState(null);

  // Detail Drawer state
  const [activeReport, setActiveReport] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [replyMessage, setReplyMessage] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const fetchReports = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.reports.myReports({
        status: statusFilter || undefined,
        category: categoryFilter || undefined,
        search: searchQuery || undefined,
        size: 50,
      });
      const list = Array.isArray(res?.content) ? res.content : Array.isArray(res) ? res : [];
      setReports(list);
    } catch (err) {
      errorUnlessExpected('Failed to load user reports:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter, searchQuery]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const openDetailDrawer = async (reportId) => {
    try {
      setLoadingDetail(true);
      const detail = await api.reports.getById(reportId);
      setActiveReport(detail);
    } catch (err) {
      alert('Could not open report details: ' + (err.message || 'Unauthorized'));
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    if (!formTitle.trim() || !formDescription.trim()) {
      setSubmitError('Title and description are required.');
      return;
    }
    try {
      setSubmitting(true);
      setSubmitError(null);
      await api.reports.create(
        {
          title: formTitle.trim(),
          category: formCategory,
          priority: formPriority,
          description: formDescription.trim(),
        },
        formFiles
      );
      // Reset form & close
      setFormTitle('');
      setFormDescription('');
      setFormFiles([]);
      setIsSubmitModalOpen(false);
      fetchReports();
    } catch (err) {
      setSubmitError(err.message || 'Failed to submit report');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!replyMessage.trim() || !activeReport?.id) return;
    try {
      setSendingReply(true);
      const newResponse = await api.reports.addResponse(activeReport.id, {
        message: replyMessage.trim(),
        isInternalNote: false,
      });
      setReplyMessage('');
      setActiveReport((prev) => ({
        ...prev,
        responses: [...(prev.responses || []), newResponse],
      }));
    } catch (err) {
      alert('Failed to send reply: ' + (err.message || 'Error'));
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/60 p-4 space-y-6">
      {/* Top Banner & Header */}
      <PageSectionHeader
        icon={LifeBuoy}
        title="Issue Reports & Help Desk"
        description="Submit and track issues directly with your assigned firm administrator."
        actions={(
          <>  
            <button
              type="button"
              onClick={() => fetchReports()}
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition border border-slate-200 cursor-pointer"
              title="Refresh reports"
              aria-label="Refresh reports"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setIsSubmitModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 bg-[#753C8D] hover:bg-[#633277] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Submit New Report
            </button>
          </>
        )}
      />

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search report number, title..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg outline-none focus:border-[#753C8D] focus:ring-1 focus:ring-[#753C8D]/20"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="text-xs border border-slate-200 rounded-lg px-3 py-1.5 outline-none focus:border-[#753C8D] text-slate-700 bg-white"
        >
          <option value="">All Statuses</option>
          {Object.entries(STATUS_CONFIG).map(([k, v]) => (
            <option key={k} value={k}>
              {v.label}
            </option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="text-xs border border-slate-200 rounded-lg px-3 py-1.5 outline-none focus:border-[#753C8D] text-slate-700 bg-white"
        >
          <option value="">All Categories</option>
          {CATEGORIES.map((cat) => (
            <option key={cat.value} value={cat.value}>
              {cat.label}
            </option>
          ))}
        </select>
      </div>

      {/* Reports Table / Card List */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#753C8D]" />
            Loading your submitted reports...
          </div>
        ) : reports.length === 0 ? (
          <div className="p-16 text-center">
            <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-700">No reports found</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              You haven't submitted any reports yet or none match your filters.
            </p>
            <button
              onClick={() => setIsSubmitModalOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#753C8D] text-white text-xs font-medium rounded-lg hover:bg-[#633277] transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Submit your first report
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[11px] tracking-wider">
                  <th className="py-3 px-4">Report No</th>
                  <th className="py-3 px-4">Title & Category</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Responses</th>
                  <th className="py-3 px-4">Submitted At</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reports.map((r) => {
                  const statusObj = STATUS_CONFIG[r.status] || { label: r.status, badge: 'bg-slate-100 text-slate-700' };
                  const priorityObj = PRIORITIES.find((p) => p.value === r.priority) || { label: r.priority, badge: 'bg-slate-100 text-slate-700' };
                  return (
                    <tr
                      key={r.id}
                      onClick={() => openDetailDrawer(r.id)}
                      className="hover:bg-slate-50/80 cursor-pointer transition"
                    >
                      <td className="py-3.5 px-4 font-mono font-medium text-[#753C8D]">
                        {r.reportNumber}
                      </td>
                      <td className="py-3.5 px-4 max-w-md">
                        <div className="font-semibold text-slate-900 truncate">{r.title}</div>
                        <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                          <span>{CATEGORIES.find((c) => c.value === r.category)?.label || r.category}</span>
                          {r.attachmentCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-slate-400">
                              <Paperclip className="w-3 h-3" />
                              {r.attachmentCount}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] border ${priorityObj.badge}`}>
                          {priorityObj.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-medium border ${statusObj.badge}`}>
                          {statusObj.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                          {r.responseCount || 0}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                        {r.createdAt ? new Date(r.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '-'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openDetailDrawer(r.id);
                          }}
                          className="text-[#753C8D] hover:text-[#633277] font-semibold text-xs inline-flex items-center gap-0.5"
                        >
                          View <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* SUBMIT REPORT MODAL */}
      {isSubmitModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-white">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#753C8D]/10 text-[#753C8D] flex items-center justify-center font-bold">
                  <Plus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Submit New Issue Report</h3>
                  <p className="text-[11px] text-slate-500">Your report will be automatically escalated to your Firm Admin.</p>
                </div>
              </div>
              <button
                onClick={() => setIsSubmitModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReport} className="p-6 space-y-4 text-xs">
              {submitError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Informational Banner */}
              <div className="bg-[#753C8D]/5 border border-[#753C8D]/20 rounded-xl p-3 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#753C8D] shrink-0 mt-0.5" />
                <div className="text-[11px] text-slate-700 leading-relaxed">
                  <strong>Automatic Hierarchical Routing:</strong> As a registered user, this report is securely routed exclusively to your firm administrator ({user?.organizationName || 'Assigned Organization Admin'}).
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Report Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sales Invoice #SI-042 calculation mismatch"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#753C8D] focus:ring-1 focus:ring-[#753C8D]/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Category <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#753C8D] bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Priority</label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value)}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#753C8D] bg-white"
                  >
                    {PRIORITIES.filter(p => p.value !== 'URGENT').map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Description <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  placeholder="Provide comprehensive details, steps to reproduce, or notes..."
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#753C8D] focus:ring-1 focus:ring-[#753C8D]/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Attachments (Screenshots, PDFs, Logs)</label>
                <input
                  type="file"
                  multiple
                  onChange={(e) => setFormFiles(Array.from(e.target.files || []))}
                  className="w-full border border-slate-200 border-dashed rounded-xl p-3 text-xs text-slate-500 file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-[#753C8D]/10 file:text-[#753C8D] hover:file:bg-[#753C8D]/20 cursor-pointer"
                />
                {formFiles.length > 0 && (
                  <div className="mt-2 text-[11px] text-slate-500">
                    Selected {formFiles.length} file(s): {formFiles.map((f) => f.name).join(', ')}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsSubmitModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex items-center gap-1.5 px-5 py-2 bg-[#753C8D] hover:bg-[#633277] text-white font-semibold rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      Submit Report
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REPORT DETAIL DRAWER */}
      {activeReport && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex justify-end">
          <div className="bg-white w-full max-w-2xl h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-200">
            {/* Drawer Header */}
            <div className="p-6 border-b border-slate-100 flex items-start justify-between bg-slate-50/50">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#753C8D]">{activeReport.reportNumber}</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold border ${STATUS_CONFIG[activeReport.status]?.badge || 'bg-slate-100'}`}>
                    {STATUS_CONFIG[activeReport.status]?.label || activeReport.status}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-md font-medium border bg-slate-100 text-slate-700">
                    {activeReport.priority}
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900">{activeReport.title}</h2>
                <p className="text-xs text-slate-500">
                  Category: <strong>{CATEGORIES.find((c) => c.value === activeReport.category)?.label || activeReport.category}</strong> • Submitted {new Date(activeReport.createdAt).toLocaleString()}
                </p>
              </div>
              <button
                onClick={() => setActiveReport(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-200/50 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
              {/* Description Block */}
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4">
                <h4 className="font-semibold text-slate-700 mb-1">Issue Description</h4>
                <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">{activeReport.description}</p>
              </div>

              {/* Attachments Section */}
              {activeReport.attachments && activeReport.attachments.length > 0 && (
                <div>
                  <h4 className="font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-slate-400" />
                    Attached Files ({activeReport.attachments.length})
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {activeReport.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 bg-white hover:border-[#753C8D]/40 transition"
                      >
                        <div className="truncate mr-2">
                          <p className="font-medium text-slate-800 truncate">{att.fileName}</p>
                          <p className="text-[10px] text-slate-400">{(att.fileSize / 1024).toFixed(1)} KB</p>
                        </div>
                        <a
                          href={`${api.defaults?.baseURL || ''}/api/reports/${activeReport.id}/attachments/${att.id}/download`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-1 text-[11px] font-semibold text-[#753C8D] hover:bg-[#753C8D]/10 rounded"
                        >
                          Download
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Status History Timeline */}
              {activeReport.statusHistories && activeReport.statusHistories.length > 0 && (
                <div>
                  <h4 className="font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    Status History
                  </h4>
                  <div className="space-y-2 border-l-2 border-slate-200 ml-2 pl-4 py-1">
                    {activeReport.statusHistories.map((h) => (
                      <div key={h.id} className="relative">
                        <div className="absolute -left-[21px] top-1 w-2.5 h-2.5 rounded-full bg-[#753C8D]" />
                        <div className="flex items-baseline gap-2">
                          <span className="font-semibold text-slate-800">{h.newStatus}</span>
                          <span className="text-[10px] text-slate-400">
                            {new Date(h.createdAt).toLocaleDateString()} {new Date(h.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        {h.remarks && <p className="text-slate-600 mt-0.5 italic text-[11px]">"{h.remarks}"</p>}
                        <p className="text-[10px] text-slate-400">Updated by {h.updatedByName || h.updatedByRole}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Conversation Thread */}
              <div>
                <h4 className="font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                  Conversation Thread
                </h4>
                <div className="space-y-3">
                  {(!activeReport.responses || activeReport.responses.length === 0) ? (
                    <p className="text-slate-400 italic">No responses yet. Your firm admin will review this report shortly.</p>
                  ) : (
                    activeReport.responses.map((resp) => {
                      const isMe = resp.responderId === user?.id;
                      return (
                        <div
                          key={resp.id}
                          className={`p-3.5 rounded-xl border leading-relaxed ${isMe
                              ? 'bg-purple-50/60 border-purple-200 ml-6 text-slate-800'
                              : 'bg-slate-50 border-slate-200 mr-6 text-slate-800'
                            }`}
                        >
                          <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1">
                            <span className="font-bold text-slate-700">
                              {resp.responderName} ({resp.responderRole})
                            </span>
                            <span>{new Date(resp.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                          <p className="whitespace-pre-wrap">{resp.message}</p>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* Reply Input Footer */}
            <form onSubmit={handleSendReply} className="p-4 border-t border-slate-200 bg-white flex items-center gap-2">
              <input
                type="text"
                placeholder="Type a response or provide additional info..."
                value={replyMessage}
                onChange={(e) => setReplyMessage(e.target.value)}
                className="flex-1 border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-800 outline-none focus:border-[#753C8D]"
              />
              <button
                type="submit"
                disabled={sendingReply || !replyMessage.trim()}
                className="flex items-center gap-1 px-4 py-2.5 bg-[#753C8D] hover:bg-[#633277] text-white text-xs font-semibold rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer"
              >
                {sendingReply ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                Send
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

