import {
  AlertCircle,
  ArrowUpRight,
  ChevronRight,
  Clock,
  FileText,
  Lock,
  MessageSquare,
  Paperclip,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  X
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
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
  UNDER_REVIEW: { label: 'Under Review', badge: 'bg-purple-50 text-[#753C8D] border-purple-200' },
  ACKNOWLEDGED: { label: 'Under Review', badge: 'bg-purple-50 text-[#753C8D] border-purple-200' },
  IN_PROGRESS: { label: 'In Progress', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  WAITING_FOR_INFO: { label: 'Waiting for Info', badge: 'bg-purple-50 text-purple-700 border-purple-200' },
  RESOLVED: { label: 'Resolved', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  CLOSED: { label: 'Closed', badge: 'bg-slate-100 text-slate-600 border-slate-200' },
  REJECTED: { label: 'Rejected', badge: 'bg-rose-50 text-rose-700 border-rose-200' },
};

const STATUS_OPTIONS = [
  { value: 'OPEN', label: 'Open' },
  { value: 'UNDER_REVIEW', label: 'Under Review' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'WAITING_FOR_INFO', label: 'Waiting for Info' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'REJECTED', label: 'Rejected' },
];

export default function AdminReportsView() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('user_reports'); // 'user_reports' | 'my_escalations'
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Escalation Modal to Super Admin
  const [isEscalateModalOpen, setIsEscalateModalOpen] = useState(false);
  const [escalating, setEscalating] = useState(false);
  const [escTitle, setEscTitle] = useState('');
  const [escCategory, setEscCategory] = useState('TECHNICAL_ISSUE');
  const [escPriority, setEscPriority] = useState('HIGH');
  const [escDescription, setEscDescription] = useState('');
  const [escFiles, setEscFiles] = useState([]);
  const [escError, setEscError] = useState(null);

  // Detail Drawer state
  const [activeReport, setActiveReport] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [replyMessage, setReplyMessage] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);

  // Status update modal / controls
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [targetStatus, setTargetStatus] = useState('IN_PROGRESS');
  const [statusRemarks, setStatusRemarks] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const fetchReports = useCallback(async () => {
    try {
      setLoading(true);
      if (activeTab === 'user_reports') {
        const res = await api.adminReports.list({
          status: statusFilter || undefined,
          category: categoryFilter || undefined,
          search: searchQuery || undefined,
          size: 50,
        });
        const list = Array.isArray(res?.content) ? res.content : Array.isArray(res) ? res : [];
        setReports(list);
      } else {
        const res = await api.adminReports.myEscalations({
          status: statusFilter || undefined,
          size: 50,
        });
        const list = Array.isArray(res?.content) ? res.content : Array.isArray(res) ? res : [];
        setReports(list);
      }
    } catch (err) {
      errorUnlessExpected('Failed to load admin reports:', err);
    } finally {
      setLoading(false);
    }
  }, [activeTab, statusFilter, categoryFilter, searchQuery]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  const openDetailDrawer = async (reportId) => {
    try {
      setLoadingDetail(true);
      const detail = await api.adminReports.getById(reportId);
      setActiveReport(detail);
      setTargetStatus(detail.status);
    } catch (err) {
      alert('Could not open report details: ' + (err.message || 'Access Denied'));
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!activeReport?.id) return;
    try {
      setUpdatingStatus(true);
      const updated = await api.adminReports.updateStatus(activeReport.id, {
        status: targetStatus,
        remarks: statusRemarks.trim() || undefined,
      });
      setActiveReport(updated);
      setIsStatusModalOpen(false);
      setStatusRemarks('');
      fetchReports();
    } catch (err) {
      alert('Failed to update status: ' + (err.message || 'Error'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSendResponse = async (e) => {
    e.preventDefault();
    if (!replyMessage.trim() || !activeReport?.id) return;
    try {
      setSendingReply(true);
      const newResponse = await api.adminReports.addResponse(activeReport.id, {
        message: replyMessage.trim(),
        isInternalNote,
      });
      setReplyMessage('');
      setIsInternalNote(false);
      setActiveReport((prev) => ({
        ...prev,
        responses: [...(prev.responses || []), newResponse],
      }));
    } catch (err) {
      alert('Failed to send response: ' + (err.message || 'Error'));
    } finally {
      setSendingReply(false);
    }
  };

  const handleEscalateToSuperAdmin = async (e) => {
    e.preventDefault();
    if (!escTitle.trim() || !escDescription.trim()) {
      setEscError('Title and description are required.');
      return;
    }
    try {
      setEscalating(true);
      setEscError(null);
      await api.adminReports.submitEscalation(
        {
          title: escTitle.trim(),
          category: escCategory,
          priority: escPriority,
          description: escDescription.trim(),
        },
        escFiles
      );
      setEscTitle('');
      setEscDescription('');
      setEscFiles([]);
      setIsEscalateModalOpen(false);
      if (activeTab === 'my_escalations') {
        fetchReports();
      } else {
        setActiveTab('my_escalations');
      }
    } catch (err) {
      setEscError(err.message || 'Failed to escalate to Super Admin');
    } finally {
      setEscalating(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/60 p-6 space-y-6">
      {/* Top Banner & Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs">
        <PageSectionHeader
          icon={ShieldCheck}
          title="Organization Reports & Issues"
          description="Manage reports from users within your organization or escalate platform-level issues to Super Admin."
        />

        <div className="flex items-center gap-3">
          <button
            onClick={() => fetchReports()}
            className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition border border-slate-200"
            title="Refresh reports"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={() => setIsEscalateModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-[#85C041] hover:bg-[#72a637] text-white text-xs font-semibold rounded-xl shadow-xs transition cursor-pointer"
          >
            <ArrowUpRight className="w-4 h-4" />
            Report to Super Admin
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('user_reports')}
          className={`pb-3 px-4 text-xs font-semibold transition border-b-2 cursor-pointer ${
            activeTab === 'user_reports'
              ? 'border-[#753C8D] text-[#753C8D]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          User Reports (Organization Level)
        </button>
        <button
          onClick={() => setActiveTab('my_escalations')}
          className={`pb-3 px-4 text-xs font-semibold transition border-b-2 cursor-pointer ${
            activeTab === 'my_escalations'
              ? 'border-[#753C8D] text-[#753C8D]'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          My Escalations to Super Admin
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search report number, title, reporter name..."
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

        {activeTab === 'user_reports' && (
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
        )}
      </div>

      {/* Reports Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#753C8D]" />
            Loading reports...
          </div>
        ) : reports.length === 0 ? (
          <div className="p-16 text-center">
            <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-700">No reports found</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              {activeTab === 'user_reports'
                ? 'No user reports have been submitted under your organization.'
                : "You haven't escalated any reports to Super Admin yet."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600 font-semibold uppercase text-[11px] tracking-wider">
                  <th className="py-3 px-4">Report No</th>
                  <th className="py-3 px-4">Title & Category</th>
                  <th className="py-3 px-4">Reporter</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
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
                      <td className="py-3.5 px-4 max-w-xs truncate">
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
                        <div className="font-medium text-slate-800">{r.reporterName || 'Unknown User'}</div>
                        <div className="text-[10px] text-slate-400">{r.reporterRole}</div>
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
                          Review <ChevronRight className="w-3.5 h-3.5" />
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

      {/* DETAIL DRAWER */}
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
                  Reporter: <strong>{activeReport.reporterName}</strong> ({activeReport.reporterEmail || activeReport.reporterRole}) • {new Date(activeReport.createdAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {activeTab === 'user_reports' && (
                  <button
                    onClick={() => setIsStatusModalOpen(true)}
                    className="px-3 py-1.5 bg-[#753C8D] hover:bg-[#633277] text-white text-xs font-semibold rounded-lg shadow-xs transition cursor-pointer"
                  >
                    Change Status
                  </button>
                )}
                <button
                  onClick={() => setActiveReport(null)}
                  className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-200/50 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Drawer Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
              {/* Description Block */}
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4">
                <h4 className="font-semibold text-slate-700 mb-1">Report Description</h4>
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
                    Lifecycle & Status History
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
                  Conversation & Internal Notes
                </h4>
                <div className="space-y-3">
                  {(!activeReport.responses || activeReport.responses.length === 0) ? (
                    <p className="text-slate-400 italic">No responses posted yet.</p>
                  ) : (
                    activeReport.responses.map((resp) => {
                      const isInternal = resp.isInternalNote;
                      return (
                        <div
                          key={resp.id}
                          className={`p-3.5 rounded-xl border leading-relaxed ${
                            isInternal
                              ? 'bg-amber-50/80 border-amber-200 text-amber-900'
                              : 'bg-slate-50 border-slate-200 text-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] text-slate-500 mb-1">
                            <span className="font-bold flex items-center gap-1">
                              {isInternal && <Lock className="w-3 h-3 text-amber-600" />}
                              {resp.responderName} ({resp.responderRole})
                              {isInternal && <span className="text-amber-700 font-semibold">[Internal Note]</span>}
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

            {/* Response Footer */}
            <form onSubmit={handleSendResponse} className="p-4 border-t border-slate-200 bg-white space-y-2">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isInternalNote}
                    onChange={(e) => setIsInternalNote(e.target.checked)}
                    className="rounded text-[#753C8D] focus:ring-[#753C8D]"
                  />
                  <span>Mark as internal note (hidden from user)</span>
                </label>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  placeholder={isInternalNote ? 'Add internal notes for admins...' : 'Reply to user...'}
                  value={replyMessage}
                  onChange={(e) => setReplyMessage(e.target.value)}
                  className="flex-1 border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-800 outline-none focus:border-[#753C8D]"
                />
                <button
                  type="submit"
                  disabled={sendingReply || !replyMessage.trim()}
                  className={`flex items-center gap-1 px-4 py-2.5 text-white text-xs font-semibold rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer ${
                    isInternalNote ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#753C8D] hover:bg-[#633277]'
                  }`}
                >
                  {sendingReply ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  {isInternalNote ? 'Add Note' : 'Reply'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CHANGE STATUS MODAL */}
      {isStatusModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">Update Report Status</h3>
              <button onClick={() => setIsStatusModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateStatus} className="p-6 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Lifecycle Status</label>
                <select
                  value={targetStatus}
                  onChange={(e) => setTargetStatus(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#753C8D] bg-white font-medium"
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Remarks / Note to User</label>
                <textarea
                  rows={3}
                  placeholder="Explain reason for status change (optional)..."
                  value={statusRemarks}
                  onChange={(e) => setStatusRemarks(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#753C8D]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsStatusModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={updatingStatus}
                  className="px-5 py-2 bg-[#753C8D] hover:bg-[#633277] text-white font-semibold rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer"
                >
                  {updatingStatus ? 'Updating...' : 'Save Status'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ESCALATE TO SUPER ADMIN MODAL */}
      {isEscalateModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-white">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#85C041]/10 text-[#85C041] flex items-center justify-center font-bold">
                  <ArrowUpRight className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Escalate Report to Super Admin</h3>
                  <p className="text-[11px] text-slate-500">Level 2 escalation directly to platform leadership.</p>
                </div>
              </div>
              <button onClick={() => setIsEscalateModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEscalateToSuperAdmin} className="p-6 space-y-4 text-xs">
              {escError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{escError}</span>
                </div>
              )}

              <div className="bg-[#85C041]/10 border border-[#85C041]/30 rounded-xl p-3 flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#85C041] shrink-0 mt-0.5" />
                <div className="text-[11px] text-slate-700 leading-relaxed">
                  <strong>Direct Escalation:</strong> This report is visible only to Super Administrators and yourself. Other firm admins and users will not have access.
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Escalation Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Platform API Gateway failure during GST e-way generation"
                  value={escTitle}
                  onChange={(e) => setEscTitle(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#753C8D]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={escCategory}
                    onChange={(e) => setEscCategory(e.target.value)}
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
                    value={escPriority}
                    onChange={(e) => setEscPriority(e.target.value)}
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
                  placeholder="Provide technical error stack traces, firm identifiers, or logs..."
                  value={escDescription}
                  onChange={(e) => setEscDescription(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#753C8D]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Attachments</label>
                <input
                  type="file"
                  multiple
                  onChange={(e) => setEscFiles(Array.from(e.target.files || []))}
                  className="w-full border border-slate-200 border-dashed rounded-xl p-3 text-xs text-slate-500 file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-[#85C041]/10 file:text-[#85C041] hover:file:bg-[#85C041]/20 cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsEscalateModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={escalating}
                  className="flex items-center gap-1.5 px-5 py-2 bg-[#85C041] hover:bg-[#72a637] text-white font-semibold rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer"
                >
                  {escalating ? 'Escalating...' : 'Submit to Super Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

